import { GoogleGenAI, Type, FunctionCallingConfigMode } from '@google/genai';
import { pedroContext, chatbotInstructions } from '../context/pedro-info.js';
import { setCorsHeaders } from '../lib/cors.js';
import {
  buildEvent, buildUserData, fbcFrom, fbpFrom, isAllowedSourceUrl,
  isConfigured, newEventId, requestContext, sendEvents, splitName,
} from '../lib/meta-capi.js';

const saveLeadDeclaration = {
  name: 'save_lead',
  description: 'Save contact information when a visitor provides their name and email/phone to get in touch with Pedro.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      name:    { type: Type.STRING, description: 'Full name of the person' },
      email:   { type: Type.STRING, description: 'Email address' },
      phone:   { type: Type.STRING, description: 'Phone number' },
      message: { type: Type.STRING, description: 'What they want to discuss or context' },
    },
    required: ['name'],
  },
};

async function saveLeadToSheet(args) {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  if (!webhookUrl) {
    console.error('GOOGLE_SHEETS_WEBHOOK_URL not configured');
    return { success: false, error: 'Webhook not configured' };
  }
  try {
    // Apps Script responde con un 302 al /echo cuando el doPost ya corrió y
    // escribió la fila. No seguimos ese redirect: la página de echo devuelve
    // un status inestable (a veces 405) y genera falsos negativos.
    const res = await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    // 2xx directo o 3xx (redirect al echo) => el doPost se ejecutó.
    const ok = res.ok || (res.status >= 300 && res.status < 400) || res.status === 0;
    return { success: ok };
  } catch (err) {
    console.error('saveLeadToSheet failed', err);
    return { success: false };
  }
}

/**
 * Sends a server-side Lead to Meta once the lead is saved. Returns the
 * event_id so the widget can fire the pixel's Lead with the same id (Meta
 * then keeps one of the two). Returns null when tracking is off. Tracking
 * never breaks the chat: sendEvents() logs errors instead of throwing.
 */
async function trackLead(args, req, tracking) {
  if (!isConfigured()) return null;

  const url = isAllowedSourceUrl(tracking?.url) ? tracking.url : 'https://www.josepedrodiaz.com/';
  const { fn, ln } = splitName(args.name);
  const eventId = newEventId();

  const event = buildEvent({
    name: 'Lead',
    id: eventId,
    sourceUrl: url,
    userData: buildUserData({
      ...requestContext(req),
      em: args.email,
      ph: args.phone,
      fn,
      ln,
      fbp: fbpFrom(tracking?.fbp),
      fbc: fbcFrom(tracking?.fbc, url),
    }),
    customData: { content_name: 'Portfolio chatbot', lead_source: 'ai_chatbot' },
  });

  // Awaited: a Vercel function may be frozen right after it responds.
  // Even if Meta rejects it, return the id so the pixel's Lead still fires.
  await sendEvents([event]);
  return eventId;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
// Secuencia con forma de teléfono: dígitos con + / espacios / ( ) . - de por medio.
const PHONE_REGEX = /\+?\d[\d\s().-]{6,}\d/g;

function textHasPhone(text) {
  // Sacar rangos de años (2015-2023) antes de buscar: en un CV son constantes
  // y se leerían como un número de 8 dígitos.
  const cleaned = text.replace(/\b(19|20)\d{2}\s*[-–—]\s*(19|20)\d{2}\b/g, ' ');
  const candidates = cleaned.match(PHONE_REGEX) || [];
  // Exigir >= 8 dígitos reales evita falsos positivos (montos, años sueltos).
  return candidates.some(c => c.replace(/\D/g, '').length >= 8);
}

function conversationHasContact(message, history) {
  const hasContact = (text) => EMAIL_REGEX.test(text) || textHasPhone(text);
  if (hasContact(message)) return true;
  return history.some(msg => msg.role === 'user' && hasContact(msg.content));
}

const PRIMARY_MODEL = 'gemini-2.5-flash-lite';
// Stable alias, used only on the last retry when the primary is overloaded or
// out of quota — it routes to a current flash model with its own capacity.
const FALLBACK_MODEL = 'gemini-flash-latest';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Gemini free tier throws 503 (model overloaded) and 429 (quota) under load.
// Both are transient, so retry with backoff and fall back to a sturdier model
// on the last attempt instead of surfacing a 500 to the visitor.
async function generateWithRetry(ai, config, { retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const model = attempt === retries ? FALLBACK_MODEL : config.model;
    try {
      return await ai.models.generateContent({ ...config, model });
    } catch (err) {
      lastErr = err;
      const status = err?.status;
      if (status !== 503 && status !== 429) throw err;
      if (attempt < retries) await sleep(500 * (attempt + 1));
    }
  }
  throw lastErr;
}

/**
 * Main chat endpoint handler
 * @param {Request} req - Incoming request
 * @param {Response} res - Response object
 */
export default async function handler(req, res) {
  setCorsHeaders(req, res);
  res.setHeader('Content-Type', 'application/json');

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Only accept POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed',
      message: 'This endpoint only accepts POST requests'
    });
  }

  try {
    const { message, conversationHistory: rawHistory, tracking } = req.body;

    // Validate input
    if (!message || typeof message !== 'string') {
      return res.status(400).json({
        error: 'Invalid input',
        message: 'Please provide a valid message'
      });
    }

    // Validate message length
    if (message.length > 500) {
      return res.status(400).json({
        error: 'Message too long',
        message: 'Please keep your message under 500 characters'
      });
    }

    // Validate and sanitize conversationHistory
    const conversationHistory = (Array.isArray(rawHistory) ? rawHistory : [])
      .filter(msg =>
        msg && typeof msg === 'object'
        && ['user', 'assistant'].includes(msg.role)
        && typeof msg.content === 'string'
        && msg.content.length <= 2000
      )
      .slice(-20)
      .map(({ role, content }) => ({ role, content }));

    // Check if API key is configured
    if (!process.env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY not configured');
      return res.status(500).json({
        error: 'Configuration error',
        message: 'API key not configured. Please contact the administrator.'
      });
    }

    // Initialize the AI client
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const systemPrompt = `${chatbotInstructions}\n\n## Pedro's Information:\n${pedroContext}`;

    // Build structured Content[]
    const contents = [];
    for (const msg of conversationHistory) {
      contents.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      });
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const generateConfig = {
      model: PRIMARY_MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt,
        tools: [{ functionDeclarations: [saveLeadDeclaration] }],
      },
    };

    // Generate response using Gemini
    let response = await generateWithRetry(ai, generateConfig);

    // Fallback: if no function call but conversation has contact info (email or
    // phone), force extraction so we don't drop the lead.
    if (!response.functionCalls?.length && process.env.GOOGLE_SHEETS_WEBHOOK_URL
        && conversationHasContact(message, conversationHistory)) {
      response = await generateWithRetry(ai, {
        ...generateConfig,
        config: {
          ...generateConfig.config,
          toolConfig: {
            functionCallingConfig: {
              mode: FunctionCallingConfigMode.ANY,
              allowedFunctionNames: ['save_lead'],
            },
          },
        },
      });
    }

    let leadEventId = null;

    // Handle function call (from first or fallback attempt)
    if (response.functionCalls?.length > 0) {
      const call = response.functionCalls[0];

      let result = { success: false };
      if (call.name === 'save_lead') {
        result = await saveLeadToSheet(call.args);
        if (result.success) {
          leadEventId = await trackLead(call.args, req, tracking);
        }
      }

      // Send function result back to get final text response
      contents.push(response.candidates[0].content);
      contents.push({
        role: 'user',
        parts: [{ functionResponse: { name: call.name, response: { result } } }],
      });

      response = await generateWithRetry(ai, generateConfig);
    }

    const responseText = response.text;

    // Return the response
    return res.status(200).json({
      success: true,
      response: responseText,
      timestamp: new Date().toISOString(),
      ...(leadEventId ? { lead: { eventId: leadEventId } } : {}),
    });

  } catch (error) {
    console.error('Chat API Error:', error);

    // Handle specific error types
    if (error.message?.includes('API key')) {
      return res.status(500).json({
        error: 'Configuration error',
        message: 'API authentication failed. Please try again later.'
      });
    }

    // 429 quota / 503 overloaded: transient. We already retried; tell the
    // visitor it's a temporary capacity issue so the UI can invite a retry
    // instead of showing a generic failure.
    if (error.status === 429 || error.message?.includes('quota') || error.message?.includes('rate limit')) {
      return res.status(429).json({
        error: 'Rate limit exceeded',
        message: 'The assistant is getting a lot of requests right now. Please try again in a few seconds.',
        retryable: true
      });
    }

    if (error.status === 503) {
      return res.status(503).json({
        error: 'Model overloaded',
        message: 'The assistant is momentarily busy. Please try again in a few seconds.',
        retryable: true
      });
    }

    // Generic error response
    return res.status(500).json({
      error: 'Internal server error',
      message: 'Something went wrong. Please try again later.'
    });
  }
}

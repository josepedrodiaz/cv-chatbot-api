import OpenAI from 'openai';
import { pedroContext, chatbotInstructions } from '../context/pedro-info.js';
import { setCorsHeaders } from '../lib/cors.js';
import {
  buildEvent, buildUserData, fbcFrom, fbpFrom, isAllowedSourceUrl,
  isConfigured, newEventId, requestContext, sendEvents, splitName,
} from '../lib/meta-capi.js';

// Lead capture tool in OpenAI/DeepSeek function-calling format.
const saveLeadDeclaration = {
  type: 'function',
  function: {
    name: 'save_lead',
    description: 'Save contact information when a visitor provides their name and email/phone to get in touch with Pedro.',
    parameters: {
      type: 'object',
      properties: {
        name:    { type: 'string', description: 'Full name of the person' },
        email:   { type: 'string', description: 'Email address' },
        phone:   { type: 'string', description: 'Phone number' },
        message: { type: 'string', description: 'What they want to discuss or context' },
      },
      required: ['name'],
    },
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

const MODEL = 'deepseek-chat';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// DeepSeek throws 429 (rate limit) and 5xx (overloaded) under load, and the
// request can also time out. All of those are transient, so retry with backoff
// and only surface a friendly "try again" to the visitor after the retries.
function isTransientError(err) {
  if (!err) return false;
  // 429 rate limit and 5xx overloaded responses.
  if (err.status === 429) return true;
  if (typeof err.status === 'number' && err.status >= 500 && err.status < 600) return true;
  // OpenAI SDK connection/timeout errors are transient network issues.
  if (/APIConnection(?:Timeout)?Error/i.test(err.name || '')) return true;
  // Walk the cause chain for known transient codes/messages (fetch/undici).
  let node = err;
  while (node) {
    if (node.code && /ETIMEDOUT|ECONNRESET|ECONNREFUSED|ECONNABORTED|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET|UND_ERR_HEADERS_TIMEOUT/.test(node.code)) {
      return true;
    }
    if (node.message && /timeout|timed out|rate limit|too many requests|overloaded|service unavailable|connection error|other side closed/i.test(node.message)) {
      return true;
    }
    node = node.cause;
  }
  return false;
}

async function generateWithRetry(ai, params, { retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await ai.chat.completions.create(params);
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err)) throw err;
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
    if (!process.env.DEEPSEEK_API_KEY) {
      console.error('DEEPSEEK_API_KEY not configured');
      return res.status(500).json({
        error: 'Configuration error',
        message: 'API key not configured. Please contact the administrator.'
      });
    }

    // Initialize the OpenAI-compatible client pointing at DeepSeek.
    const ai = new OpenAI({
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    });

    const systemPrompt = `${chatbotInstructions}\n\n## Pedro's Information:\n${pedroContext}`;

    // Build OpenAI-style messages: system prompt + the conversation history
    // (already role/content) + the latest user message.
    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { role: 'user', content: message },
    ];

    const chatParams = {
      model: MODEL,
      messages,
      tools: [saveLeadDeclaration],
    };

    // Generate response using DeepSeek
    let completion = await generateWithRetry(ai, chatParams);
    let responseMessage = completion.choices[0].message;

    // Fallback: if the model did not call the tool but the conversation has
    // contact info (email/phone), force extraction so we don't drop the lead.
    if (!responseMessage.tool_calls?.length && process.env.GOOGLE_SHEETS_WEBHOOK_URL
        && conversationHasContact(message, conversationHistory)) {
      completion = await generateWithRetry(ai, {
        ...chatParams,
        tool_choice: { type: 'function', function: { name: 'save_lead' } },
      });
      responseMessage = completion.choices[0].message;
    }

    let leadEventId = null;

    // Handle tool call (from first or fallback attempt)
    if (responseMessage.tool_calls?.length > 0) {
      const toolCall = responseMessage.tool_calls[0];

      let callArgs = {};
      try {
        callArgs = JSON.parse(toolCall.function.arguments || '{}');
      } catch (err) {
        console.error('Failed to parse save_lead arguments', err);
      }

      let result = { success: false };
      if (toolCall.function.name === 'save_lead') {
        result = await saveLeadToSheet(callArgs);
        if (result.success) {
          leadEventId = await trackLead(callArgs, req, tracking);
        }
      }

      // Send the tool result back to get the final text response.
      messages.push(responseMessage);
      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      });

      completion = await generateWithRetry(ai, { ...chatParams, messages });
      responseMessage = completion.choices[0].message;
    }

    const responseText = responseMessage.content ?? '';

    // Return the response
    return res.status(200).json({
      success: true,
      response: responseText,
      timestamp: new Date().toISOString(),
      ...(leadEventId ? { lead: { eventId: leadEventId } } : {}),
    });

  } catch (error) {
    console.error('Chat API Error:', error);

    // Invalid API key / auth problems are a configuration issue, not saturation.
    if (error.status === 401 || /api key|authentication|incorrect api key/i.test(error.message || '')) {
      return res.status(500).json({
        error: 'Configuration error',
        message: 'API authentication failed. Please try again later.'
      });
    }

    // 429 / 5xx / timeout: transient saturation. We already retried; tell the
    // visitor it's temporarily busy so the UI can invite a retry instead of
    // showing a generic 500.
    if (isTransientError(error)) {
      return res.status(503).json({
        success: false,
        message: 'The assistant is momentarily busy. Please try again in a few seconds.'
      });
    }

    // Generic error response
    return res.status(500).json({
      error: 'Internal server error',
      message: 'Something went wrong. Please try again later.'
    });
  }
}

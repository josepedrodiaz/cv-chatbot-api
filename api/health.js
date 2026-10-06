import { setCorsHeaders } from '../lib/cors.js';
import { dogmaHash } from '../context/dogma.generated.js';

export default async function handler(req, res) {
  setCorsHeaders(req, res);
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Health only checks that the API key is configured — no network call to the
  // LLM provider, so it doesn't depend on upstream uptime or burn rate limit.
  if (!process.env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY.trim() === '') {
    return res.status(503).json({ ok: false });
  }

  // `context` lo lee scripts/sync-dogma.mjs --status para saber si el dogma cambió desde el último deploy.
  return res.status(200).json({ ok: true, context: dogmaHash });
}

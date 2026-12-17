import { setCorsHeaders } from '../lib/cors.js';
import {
  buildEvent, buildUserData, fbcFrom, fbpFrom, isAllowedSourceUrl,
  isConfigured, requestContext, sanitizeEventId, sendEvents,
} from '../lib/meta-capi.js';

/**
 * POST /api/event  —  browser beacon for low-value events (PageView).
 *
 * The site gives the pixel and this endpoint the same event_id, so Meta keeps
 * one PageView per visit even when an ad blocker drops the pixel.
 *
 * The body arrives as text/plain (navigator.sendBeacon can't send JSON across
 * origins without a preflight), so it is parsed here.
 *
 * Public endpoint: only allowlisted events, only for URLs on the portfolio,
 * and a per-instance rate limit. Leads never come through here; they are sent
 * from /api/chat after the lead is saved.
 */

const ALLOWED_EVENTS = new Set(['PageView', 'ViewContent']);
const LIMIT_PER_MINUTE = 30;
const hits = new Map(); // best effort: resets when the function instance is recycled

function rateLimited(ip) {
  const minute = Math.floor(Date.now() / 60000);
  const key = `${ip}:${minute}`;
  const count = (hits.get(key) ?? 0) + 1;
  hits.set(key, count);
  if (hits.size > 5000) hits.clear();
  return count > LIMIT_PER_MINUTE;
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false, error: 'invalid body' });

  const { event_name: name, event_id: rawId, url, fbp, fbc } = body;

  if (!ALLOWED_EVENTS.has(name)) return res.status(400).json({ ok: false, error: 'event not allowed' });
  if (!isAllowedSourceUrl(url)) return res.status(400).json({ ok: false, error: 'url not allowed' });

  const id = sanitizeEventId(rawId);
  if (!id) return res.status(400).json({ ok: false, error: 'invalid event_id' });

  const context = requestContext(req);
  if (rateLimited(context.client_ip_address ?? 'unknown')) return res.status(429).json({ ok: false });

  if (!isConfigured()) return res.status(202).json({ ok: true, tracked: false });

  const event = buildEvent({
    name,
    id,
    sourceUrl: url,
    userData: buildUserData({ ...context, fbp: fbpFrom(fbp), fbc: fbcFrom(fbc, url) }),
  });

  // Awaited on purpose: a Vercel function may be frozen right after it responds.
  const result = await sendEvents([event]);

  return res.status(202).json({ ok: result.ok, tracked: result.ok });
}

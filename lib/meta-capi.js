/**
 * Meta Conversions API client (server-side events).
 *
 * - Normalizes and SHA-256 hashes customer data the way Meta requires.
 * - Shares event_id with the browser pixel so Meta deduplicates the pair.
 * - No-op when META_PIXEL_ID / META_CAPI_TOKEN are not set, so the chatbot
 *   keeps working in environments without tracking.
 *
 * Env vars:
 *   META_PIXEL_ID          Pixel (dataset) ID
 *   META_CAPI_TOKEN        Conversions API access token (never commit it)
 *   META_TEST_EVENT_CODE   Optional. While set, events show only in Test events.
 *   META_API_VERSION       Optional. Defaults to v26.0.
 */

import { createHash, randomUUID } from 'node:crypto';

export const DEFAULT_API_VERSION = 'v26.0';
const MAX_EVENT_AGE_SECONDS = 7 * 24 * 3600;

// Fields Meta requires hashed vs. fields that must be sent as plain values.
const HASHED = ['em', 'ph', 'fn', 'ln', 'ge', 'db', 'ct', 'st', 'zp', 'country', 'external_id'];
const PLAIN = ['client_ip_address', 'client_user_agent', 'fbc', 'fbp'];

export function normalize(key, value) {
  let v = String(value ?? '').trim();
  switch (key) {
    case 'em':
      return v.toLowerCase();
    case 'ph':
      // Digits only, no leading zeros; the country code must be included.
      return v.replace(/\D+/g, '').replace(/^0+/, '');
    case 'fn':
    case 'ln':
      return v.toLowerCase().replace(/[^\p{L}\p{M}\s]+/gu, '').trim();
    case 'ct':
      return v.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, '');
    case 'st':
    case 'country':
      return v.toLowerCase().replace(/[^a-z]+/g, '');
    case 'zp':
      return v.toLowerCase().replace(/[\s-]+/g, '');
    case 'ge': {
      const first = v.charAt(0).toLowerCase();
      return first === 'f' || first === 'm' ? first : '';
    }
    case 'db': {
      const digits = v.replace(/\D+/g, '');
      return digits.length === 8 ? digits : '';
    }
    default:
      return v;
  }
}

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const isSha256 = (s) => /^[a-f0-9]{64}$/.test(s);

/**
 * Builds `user_data` from raw values keyed by Meta's short names.
 */
export function buildUserData(raw = {}) {
  const out = {};
  for (const key of HASHED) {
    if (raw[key] == null || raw[key] === '') continue;
    const n = normalize(key, raw[key]);
    if (n === '') continue;
    out[key] = [isSha256(n) ? n : sha256(n)];
  }
  for (const key of PLAIN) {
    const v = raw[key] == null ? '' : String(raw[key]).trim();
    if (v !== '') out[key] = v;
  }
  return out;
}

/** "Ana María Pérez" -> { fn: "Ana", ln: "María Pérez" } */
export function splitName(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  return { fn: parts.shift() ?? '', ln: parts.join(' ') };
}

/** Accepts a browser-made event_id only if it looks like one; otherwise null. */
export function sanitizeEventId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null;
}

export const newEventId = () => randomUUID();

/** fbc from the _fbc cookie, or built from ?fbclid= on the landing URL. */
export function fbcFrom(cookie, url, nowMs = Date.now()) {
  if (typeof cookie === 'string' && /^fb\.\d\.\d+\..+$/.test(cookie)) return cookie;
  try {
    const fbclid = new URL(url).searchParams.get('fbclid');
    if (fbclid && /^[A-Za-z0-9_-]+$/.test(fbclid)) return `fb.1.${nowMs}.${fbclid}`;
  } catch { /* invalid URL */ }
  return null;
}

export function fbpFrom(cookie) {
  return typeof cookie === 'string' && /^fb\.\d\.\d+\.\d+$/.test(cookie) ? cookie : null;
}

/** Visitor IP and user agent as Vercel sees them. */
export function requestContext(req) {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return {
    client_ip_address: fwd || req.headers['x-real-ip'] || req.socket?.remoteAddress || null,
    client_user_agent: req.headers['user-agent'] ?? null,
  };
}

/** Only URLs on the portfolio's own host are accepted as event_source_url. */
export function isAllowedSourceUrl(url, hosts = ['josepedrodiaz.com', 'www.josepedrodiaz.com']) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && hosts.includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * One server event, in the shape Meta expects inside `data`.
 */
export function buildEvent({ name, id, sourceUrl, userData, customData, time }) {
  const event = {
    event_name: name,
    event_time: time ?? Math.floor(Date.now() / 1000),
    event_id: id,
    action_source: 'website',
    event_source_url: sourceUrl,
    user_data: userData,
  };
  if (customData && Object.keys(customData).length) event.custom_data = customData;
  return event;
}

export function validateEvent(e) {
  const errors = [];
  if (!e.event_name) errors.push('event_name is empty');
  if (!e.event_source_url) errors.push('event_source_url is required for website events');
  if (!e.user_data?.client_user_agent) errors.push('client_user_agent is required for website events');
  if (e.event_time < Math.floor(Date.now() / 1000) - MAX_EVENT_AGE_SECONDS) errors.push('event_time is older than 7 days');
  return errors;
}

export function config(env = process.env) {
  return {
    pixelId: env.META_PIXEL_ID ?? '',
    token: env.META_CAPI_TOKEN ?? '',
    testEventCode: env.META_TEST_EVENT_CODE || null,
    apiVersion: env.META_API_VERSION || DEFAULT_API_VERSION,
  };
}

export const isConfigured = (cfg = config()) => Boolean(cfg.pixelId && cfg.token);

/** Request body without the token (safe to log). */
export function payload(events, cfg = config()) {
  const body = { data: events };
  if (cfg.testEventCode) body.test_event_code = cfg.testEventCode; // top level, next to data
  return body;
}

/**
 * Sends events. Never throws: returns { ok, eventsReceived, fbtraceId, error }.
 * Logs failures with the event ids, never personal data or the token.
 */
export async function sendEvents(events, { cfg = config(), fetchImpl = fetch, timeoutMs = 3000 } = {}) {
  if (!isConfigured(cfg)) return { ok: false, skipped: true, error: 'Meta CAPI not configured' };
  if (!events.length || events.length > 1000) return { ok: false, error: 'Send between 1 and 1000 events' };

  for (const e of events) {
    const errors = validateEvent(e);
    if (errors.length) return { ok: false, error: `${e.event_name}: ${errors.join('; ')}` };
  }

  const url = `https://graph.facebook.com/${encodeURIComponent(cfg.apiVersion)}/${encodeURIComponent(cfg.pixelId)}/events`;
  const ids = events.map((e) => `${e.event_name}:${e.event_id}`).join(',');

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload(events, cfg), access_token: cfg.token }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = await res.json().catch(() => null);

    if (res.ok && json && typeof json.events_received === 'number') {
      return { ok: true, eventsReceived: json.events_received, fbtraceId: json.fbtrace_id ?? null, test: Boolean(cfg.testEventCode) };
    }
    const err = json?.error;
    const message = err ? `${err.error_user_msg || err.message}${err.code ? ` (code ${err.code})` : ''}` : `HTTP ${res.status}`;
    console.error(`[meta-capi] ${ids} failed: ${message}`, err?.fbtrace_id ? `fbtrace_id=${err.fbtrace_id}` : '');
    return { ok: false, error: message, fbtraceId: err?.fbtrace_id ?? null };
  } catch (error) {
    console.error(`[meta-capi] ${ids} failed: ${error.message}`);
    return { ok: false, error: error.message };
  }
}

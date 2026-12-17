// Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  normalize, buildUserData, splitName, sanitizeEventId, fbcFrom, fbpFrom,
  isAllowedSourceUrl, buildEvent, validateEvent, payload, sendEvents,
} from './meta-capi.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const UA = 'Mozilla/5.0 test';

test('normalizes before hashing', () => {
  assert.equal(normalize('em', '  John.Doe@Example.COM '), 'john.doe@example.com');
  assert.equal(normalize('ph', '+54 9 (221) 555-0000'), '5492215550000');
  assert.equal(normalize('ph', '0054 221 555'), '54221555');
  assert.equal(normalize('fn', ' José! '), 'josé');
  assert.equal(normalize('ct', 'La Plata'), 'laplata');
  assert.equal(normalize('country', 'AR'), 'ar');
  assert.equal(normalize('zp', 'B1900-AB'), 'b1900ab');
  assert.equal(normalize('ge', 'Female'), 'f');
  assert.equal(normalize('db', '1990-01-31'), '19900131');
});

test('hashes PII and keeps identifiers plain', () => {
  const ud = buildUserData({
    em: 'Jane@Example.com',
    fn: 'Jane',
    client_ip_address: '203.0.113.7',
    client_user_agent: UA,
    fbp: 'fb.1.1700000000000.123456789',
  });
  assert.deepEqual(ud.em, [sha('jane@example.com')]);
  assert.deepEqual(ud.fn, [sha('jane')]);
  assert.equal(ud.client_ip_address, '203.0.113.7');
  assert.equal(ud.client_user_agent, UA);
  assert.equal(ud.fbp, 'fb.1.1700000000000.123456789');
});

test('skips empty fields and does not double-hash', () => {
  const pre = sha('jane@example.com');
  const ud = buildUserData({ em: pre, ph: '', fn: '!!!', ln: null });
  assert.deepEqual(ud, { em: [pre] });
});

test('splits full names', () => {
  assert.deepEqual(splitName('Ana María Pérez'), { fn: 'Ana', ln: 'María Pérez' });
  assert.deepEqual(splitName('Cher'), { fn: 'Cher', ln: '' });
});

test('accepts only well-formed event ids', () => {
  assert.equal(sanitizeEventId('3f1c2a9e-1111-4222-8333-444455556666'), '3f1c2a9e-1111-4222-8333-444455556666');
  assert.equal(sanitizeEventId('<script>'), null);
  assert.equal(sanitizeEventId('short'), null);
  assert.equal(sanitizeEventId(42), null);
});

test('builds fbc from cookie or fbclid, validates fbp', () => {
  assert.equal(fbcFrom('fb.1.1700000000000.abc', 'https://www.josepedrodiaz.com/'), 'fb.1.1700000000000.abc');
  assert.equal(fbcFrom(null, 'https://www.josepedrodiaz.com/?fbclid=AbC_123', 1700000000000), 'fb.1.1700000000000.AbC_123');
  assert.equal(fbcFrom(null, 'https://www.josepedrodiaz.com/'), null);
  assert.equal(fbpFrom('fb.1.1700000000000.987654321'), 'fb.1.1700000000000.987654321');
  assert.equal(fbpFrom('garbage'), null);
});

test('only accepts the portfolio as event_source_url', () => {
  assert.ok(isAllowedSourceUrl('https://www.josepedrodiaz.com/#about'));
  assert.ok(isAllowedSourceUrl('https://josepedrodiaz.com/'));
  assert.ok(!isAllowedSourceUrl('https://evil.example/'));
  assert.ok(!isAllowedSourceUrl('http://www.josepedrodiaz.com/'));
  assert.ok(!isAllowedSourceUrl(undefined));
});

test('event validation catches what Meta would reject', () => {
  const ok = buildEvent({ name: 'Lead', id: 'abcdefgh', sourceUrl: 'https://www.josepedrodiaz.com/', userData: { client_user_agent: UA } });
  assert.deepEqual(validateEvent(ok), []);
  const old = { ...ok, event_time: Math.floor(Date.now() / 1000) - 8 * 24 * 3600 };
  assert.match(validateEvent(old).join(), /older than 7 days/);
  const noUa = { ...ok, user_data: {} };
  assert.match(validateEvent(noUa).join(), /client_user_agent/);
});

test('test_event_code goes at the top level, token is not in payload()', () => {
  const cfg = { pixelId: '1', token: 'SECRET', testEventCode: 'TEST123', apiVersion: 'v26.0' };
  const body = payload([{ event_name: 'Lead' }], cfg);
  assert.equal(body.test_event_code, 'TEST123');
  assert.ok(!('access_token' in body));
});

test('sendEvents posts to the pixel endpoint and parses success', async () => {
  const cfg = { pixelId: '123', token: 'SECRET', testEventCode: 'TEST1', apiVersion: 'v26.0' };
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ events_received: 1, messages: [], fbtrace_id: 'TRACE' }), { status: 200 });
  };
  const event = buildEvent({ name: 'Lead', id: 'abcdefgh', sourceUrl: 'https://www.josepedrodiaz.com/', userData: { client_user_agent: UA } });
  const r = await sendEvents([event], { cfg, fetchImpl });
  assert.equal(seen.url, 'https://graph.facebook.com/v26.0/123/events');
  assert.equal(seen.body.access_token, 'SECRET');
  assert.equal(seen.body.test_event_code, 'TEST1');
  assert.equal(seen.body.data[0].event_id, 'abcdefgh');
  assert.deepEqual(r, { ok: true, eventsReceived: 1, fbtraceId: 'TRACE', test: true });
});

test('sendEvents reports Graph errors without throwing', async () => {
  const cfg = { pixelId: '123', token: 'BAD', testEventCode: null, apiVersion: 'v26.0' };
  const fetchImpl = async () => new Response(JSON.stringify({ error: { message: 'Invalid OAuth access token.', code: 190, fbtrace_id: 'T2' } }), { status: 400 });
  const event = buildEvent({ name: 'Lead', id: 'abcdefgh', sourceUrl: 'https://www.josepedrodiaz.com/', userData: { client_user_agent: UA } });
  const origError = console.error;
  console.error = () => {};
  const r = await sendEvents([event], { cfg, fetchImpl });
  console.error = origError;
  assert.equal(r.ok, false);
  assert.match(r.error, /code 190/);
});

test('sendEvents is a no-op when not configured', async () => {
  const r = await sendEvents([], { cfg: { pixelId: '', token: '' } });
  assert.equal(r.skipped, true);
});

// Shared helpers for the API routes. Files starting with "_" are not exposed as routes on Vercel.
import { compute, validateState, DEF } from '../public/rebalance.js';

const MAX_BYTES = 2_000_000;

export async function readState(req) {
  let body = req.body;
  if (body === undefined) {
    // Plain Node (local server) path: read the raw stream.
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > MAX_BYTES) throw httpError(413, 'Request body too large'); chunks.push(c); }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof body === 'string') { try { body = JSON.parse(body || 'null'); } catch { throw httpError(400, 'Body must be valid JSON'); } }
  const st = body && body.state ? body.state : body;
  if (st && typeof st === 'object' && st.S) st.S = { ...DEF, ...st.S };
  const err = validateState(st);
  if (err) throw httpError(400, err);
  return st;
}

export function run(st) { return compute(st); }

export function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

export function send(res, status, type, payload, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(payload);
}

export function handle(fn) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, 'text/plain', '', corsHeaders());
    if (req.method !== 'POST') return send(res, 405, 'application/json', JSON.stringify({ error: 'Use POST' }), { Allow: 'POST', ...corsHeaders() });
    try { await fn(req, res); }
    catch (e) { send(res, e.status || 500, 'application/json', JSON.stringify({ error: e.status ? e.message : 'Internal error' }), corsHeaders()); if (!e.status) console.error(e); }
  };
}

// Same-origin by default. Set ALLOWED_ORIGIN in Vercel env vars to let another site call the API.
export function corsHeaders() {
  const o = process.env.ALLOWED_ORIGIN;
  return o ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } : {};
}

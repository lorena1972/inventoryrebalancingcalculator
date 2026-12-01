// Runs the engine directly and through both API handlers with a mock request/response.
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { gen, DEF, compute, toCSV } from '../public/rebalance.js';
import exportRoute from '../api/export.js';
import rebalanceRoute from '../api/rebalance.js';

const st = { ...gen(4821), S: { ...DEF } };
const r = compute(st);
assert.ok(r.tr.length > 0, 'demo seed should produce transfers');

function call(handler, method, body) {
  return new Promise(resolve => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]); req.method = method;
    const headers = {}; const res = { statusCode: 200, setHeader: (k, v) => (headers[k.toLowerCase()] = v), end: p => resolve({ status: res.statusCode, headers, body: String(p ?? '') }) };
    handler(req, res);
  });
}

const csv = await call(exportRoute, 'POST', JSON.stringify(st));
assert.equal(csv.status, 200); assert.match(csv.headers['content-type'], /text\/csv/);
assert.equal(csv.body.replace(/^﻿/, ''), toCSV(st, r), 'server CSV must match browser CSV');

const js = await call(rebalanceRoute, 'POST', JSON.stringify({ state: st }));
assert.equal(js.status, 200); const out = JSON.parse(js.body);
assert.equal(out.transfers.length, r.tr.length); assert.equal(out.unresolved.length, r.sk.length);

assert.equal((await call(exportRoute, 'GET')).status, 405);
assert.equal((await call(exportRoute, 'POST', '{bad')).status, 400);
assert.equal((await call(rebalanceRoute, 'POST', JSON.stringify({ ...st, grid: [] }))).status, 400);

console.log(`OK: ${r.tr.length} transfers, ${r.sk.length} unresolved; CSV and JSON routes agree with the engine.`);

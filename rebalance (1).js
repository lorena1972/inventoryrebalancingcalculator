// POST /api/rebalance  — body: calculator state JSON  — returns the plan as JSON
// (transfers, unresolved shortages, and summary KPIs). Use it from other systems or scripts.
import { readState, run, send, handle, corsHeaders } from './_lib.js';
import { LOCS } from '../public/rebalance.js';

export default handle(async (req, res) => {
  const st = await readState(req);
  const { pos, aft, tr, sk } = run(st);
  let riskBefore = 0, riskAfter = 0;
  st.grid.forEach((r, s) => r.forEach((c, l) => { if (pos[s][l] < c.ss) riskBefore++; if (aft[s][l] < c.ss) riskAfter++; }));
  const out = {
    summary: {
      transfers: tr.length,
      unitsMoved: tr.reduce((a, t) => a + t.q, 0),
      transferCost: +tr.reduce((a, t) => a + t.cost, 0).toFixed(2),
      unitsOfStockoutAvoided: Math.round(tr.reduce((a, t) => a + t.avoid, 0)),
      marginProtected: Math.round(tr.reduce((a, t) => a + t.val, 0)),
      atRiskBefore: riskBefore,
      atRiskAfter: riskAfter,
    },
    transfers: tr.map(t => ({
      sku: st.skus[t.s].id, description: st.skus[t.s].n, from: LOCS[t.from].n, to: LOCS[t.to].n,
      quantity: t.q, costPerUnit: t.uc, transferCost: +t.cost.toFixed(2), leadTimeDays: t.lt,
      unitsOfStockoutAvoided: Math.round(t.avoid), marginProtected: Math.round(t.val), reason: t.why,
    })),
    unresolved: sk.map(k => ({ sku: st.skus[k.s].id, location: LOCS[k.l].n, positionAfter: k.p, reason: k.why })),
  };
  send(res, 200, 'application/json', JSON.stringify(out, null, 2), corsHeaders());
});

// POST /api/export  — body: calculator state JSON  — returns the transfer plan as a CSV download.
import { readState, run, send, handle, corsHeaders } from './_lib.js';
import { toCSV } from '../public/rebalance.js';

export default handle(async (req, res) => {
  const st = await readState(req);
  const csv = toCSV(st, run(st));
  send(res, 200, 'text/csv; charset=utf-8', '﻿' + csv, {
    'Content-Disposition': 'attachment; filename="rebalancing-transfers.csv"',
    ...corsHeaders(),
  });
});

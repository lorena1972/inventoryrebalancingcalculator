# Inventory Rebalancing Calculator (standalone)

The same calculator as the Claude artifact, with no dependency on Claude. It is a static page plus two serverless API routes, ready for Vercel.

## What changed from the artifact

| Artifact (inside Claude) | Standalone |
|---|---|
| **Download CSV** used `window.claude.use('downloads')` and was hidden outside Claude | Always shown. It POSTs the current inputs to `/api/export`, the server recomputes the plan and returns `rebalancing-transfers.csv`. If the API can't be reached (e.g. the page is opened from disk), the CSV is built in the browser instead. |
| Calculation logic lived inside the page script | Moved to `public/rebalance.js`, one module used by both the page and the API, so the browser and server always give the same answer. |
| Demo data used a random-order sort, so the same seed gave different data in different browsers | Uses a proper shuffle, so a seed gives the same demo data everywhere (seed 4821 now shows slightly different demo numbers than in Claude). |
| — | New `/api/rebalance` route returns the plan as JSON for other systems or scripts. |

Unchanged: all inputs, settings, the map, heatmap, Copy CSV, and saving your edits in the browser (`localStorage`, per browser and per domain, nothing is sent to a server except when you download a CSV).

## Files

```
public/index.html     the page (UI)
public/rebalance.js   rebalancing engine: gen, compute, toCSV, validateState
api/export.js         POST /api/export     -> CSV file
api/rebalance.js      POST /api/rebalance  -> JSON plan
api/_lib.js           shared request parsing, validation, errors, optional CORS
dev-server.js         zero-dependency local server that mimics Vercel routing
test/smoke.js         checks the engine and both routes
```

No npm dependencies. Node 18 or newer.

## Run locally

```bash
npm run dev        # http://localhost:3000
npm test
```

## Deploy to Vercel

Option A, from GitHub: push this folder to a repo, then in Vercel choose **Add New → Project**, import the repo, keep the framework preset **Other**, and deploy. No build command or env vars are needed. Vercel serves `public/` as the site and turns each file in `api/` into a route (files starting with `_` are not exposed).

Option B, from your machine:

```bash
npm i -g vercel
vercel          # preview deploy
vercel --prod   # production
```

## API

Both routes take `POST` with a JSON body that is the calculator state (the same object the page saves in `localStorage` under `rebal.v1`), either bare or wrapped as `{ "state": ... }`:

```json
{
  "skus":  [{ "id": "A-1001", "n": "Cordless drill 18V", "cs": 6 }],
  "grid":  [[{ "oh": 120, "it": 0, "wd": 30, "ss": 60, "max": 240 }, "... 6 locations per SKU"]],
  "lanes": [[{ "cost": 0, "lt": 0 }, "... 6x6 matrix, from x to"]],
  "S": { "target": 4, "minq": 24, "round": "case", "cpp": 40, "margin": 14, "fixed": 60, "rank": "cost" }
}
```

Locations are fixed in this order: Dallas DC, Atlanta, Chicago, Allentown, Denver, Ontario CA. Missing settings fall back to the defaults above. Invalid input returns `400` with `{ "error": "..." }`.

```bash
curl -X POST https://<your-app>.vercel.app/api/rebalance -H 'Content-Type: application/json' -d @state.json
curl -X POST https://<your-app>.vercel.app/api/export    -H 'Content-Type: application/json' -d @state.json -o transfers.csv
```

The API is same-origin only by default. To let another site call it from the browser, set the `ALLOWED_ORIGIN` environment variable in Vercel (e.g. `https://intranet.example.com`).

## Not included (on purpose)

- **Server-side saving / shared data.** Edits stay in each user's browser. Sharing one dataset across people needs a database (e.g. Vercel Postgres or KV) and an API route to read/write it.
- **Login.** Anyone with the URL can use the page and API. Add Vercel password protection or an auth provider if the data is sensitive.

// Zero-dependency local server: serves /public and routes /api/<name> to api/<name>.js,
// the same way Vercel does. Run: npm run dev  then open http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const PORT = process.env.PORT || 3000;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/api\/([a-z0-9-]+)$/i);
  if (m) {
    try { const mod = await import(join(root, 'api', m[1] + '.js')); return mod.default(req, res); }
    catch { res.statusCode = 404; return res.end('Not found'); }
  }
  const rel = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^(\.\.[/\\])+/, '');
  try { const buf = await readFile(join(root, 'public', rel)); res.setHeader('Content-Type', types[extname(rel)] || 'application/octet-stream'); res.end(buf); }
  catch { res.statusCode = 404; res.end('Not found'); }
}).listen(PORT, () => console.log(`Rebalancing calculator on http://localhost:${PORT}`));

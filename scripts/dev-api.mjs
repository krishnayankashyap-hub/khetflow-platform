// Runs the Vercel functions in /api on http://localhost:5190 for local work.
// Use with the emulators: npm run emulators, then npm run dev:api
import http from 'node:http';
import fs from 'node:fs';
import process from 'node:process';
import { Buffer } from 'node:buffer';

process.env.FIREBASE_PROJECT_ID ||= 'demo-khetflow';
if (process.env.FIREBASE_PROJECT_ID.startsWith('demo-')) {
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
}
const root = new URL('../api/', import.meta.url);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const name = url.pathname.replace(/^\/api\//, '');
  const file = new URL(`${name}.js`, root);
  if (!/^[\w-]+$/.test(name) || !fs.existsSync(file)) { res.statusCode = 404; return res.end('Not found'); }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  try {
    const mod = await import(file);
    if (!mod.default) {
      const out = await mod[req.method](new Request(url, { method: req.method, headers: req.headers, body: raw }));
      res.statusCode = out.status;
      return res.end(await out.text());
    }
    req.query = Object.fromEntries(url.searchParams);
    try { req.body = raw.length ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (d) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(d)); return res; };
    await mod.default(req, res);
  } catch (err) {
    console.error(err);
    res.statusCode = 500;
    res.end('Server error');
  }
}).listen(5190, '127.0.0.1', () => console.log('API ready on http://localhost:5190'));

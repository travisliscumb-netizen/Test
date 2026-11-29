// Serve the built app (dist/) with the SYNTHETIC fixture route in place of the
// real sealed route, for browser testing without the private key.
//
//   node --experimental-strip-types tools/make-fixture.mjs
//   npm run build
//   node tools/serve-fixture.mjs [port=5182]
//
// Never used in production: Vercel serves dist/ as built.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const FIXTURE = path.join(ROOT, '.fixture/route.sealed.json');
const PORT = Number(process.argv[2] ?? 5182);

if (!fs.existsSync(FIXTURE)) throw new Error('no fixture: run tools/make-fixture.mjs first');
if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('no dist/: run npm run build first');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.pbf': 'application/x-protobuf',
  '.txt': 'text/plain; charset=utf-8',
};

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let file = url.pathname === '/data/route.sealed.json' ? FIXTURE : path.join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) && file !== FIXTURE) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) file = path.join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => console.log(`fixture server on http://127.0.0.1:${PORT}`));

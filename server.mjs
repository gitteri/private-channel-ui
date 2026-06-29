// Static server + reverse proxy for the deployed artifact.
//
// The artifact registry serves the app over HTTPS at /{app}/, but the SPC
// gateway and auth service are plain HTTP on a bare IP — a browser can't call
// them from an HTTPS page (mixed content), and the auth CORS is pinned to the
// dev origin. So the browser talks only to this server (same-origin HTTPS) and
// we proxy the channel calls server-side over HTTP. The devnet RPC target comes
// from a per-app secret (DEVNET_RPC_URL) so the token never ships in the bundle.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT || 8080;
const BASE = (process.env.BASE_PATH || '').replace(/\/+$/, ''); // e.g. /private-channel-ui
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), 'dist');

const GATEWAY = process.env.GATEWAY_RPC || 'http://34.67.242.108:8899';
const AUTH = process.env.AUTH_BASE || 'http://34.67.242.108:8903';
const DEVNET = process.env.DEVNET_RPC_URL || 'https://api.devnet.solana.com';

const MIME = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.woff2': 'font/woff2', '.map': 'application/json',
};

async function proxy(req, res, target) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = { ...req.headers };
  delete headers.host;
  delete headers['content-length'];
  const upstream = await fetch(target, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  });
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json' });
  res.end(buf);
}

const server = http.createServer(async (req, res) => {
  try {
    const qIdx = req.url.indexOf('?');
    const query = qIdx === -1 ? '' : req.url.slice(qIdx);
    let path = qIdx === -1 ? req.url : req.url.slice(0, qIdx);
    if (BASE && path.startsWith(BASE)) path = path.slice(BASE.length) || '/';

    if (path === '/health' || path === '/healthz') { res.writeHead(200); return res.end('ok'); }
    if (path === '/api/gateway') return proxy(req, res, GATEWAY);
    if (path === '/api/devnet') return proxy(req, res, DEVNET);
    if (path.startsWith('/api/auth')) return proxy(req, res, AUTH + path.slice('/api/auth'.length) + query);

    // static, with SPA fallback to index.html
    const safe = normalize(path).replace(/^(\.\.[/\\])+/, '');
    let file = join(DIST, safe === '/' ? 'index.html' : safe);
    let data = await readFile(file).catch(() => null);
    if (data === null) { file = join(DIST, 'index.html'); data = await readFile(file); }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('proxy/server error');
  }
});

server.listen(PORT, () => console.log(`listening on ${PORT}, base="${BASE}"`));

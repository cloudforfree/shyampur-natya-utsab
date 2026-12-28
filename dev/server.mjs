// Try the whole site on your own computer, with nothing on AWS:  node dev/server.mjs
// Admin login: admin@example.com with any password of 10+ characters. Data is forgotten on restart.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createApp } from '../api/src/app.mjs';
import { memoryStore } from '../api/src/store.mjs';

const environment = process.argv[2] === 'test' ? 'test' : 'live'; const port = Number(process.env.PORT ?? 8080);
const root = new URL('../site/', import.meta.url).pathname; const files = new Map(); let testOn = true; const admins = [{ email: 'admin@example.com', superadmin: true }];
const app = createApp({ store: memoryStore(), config: { environment, clientId: 'local', authUrl: '/cognito' },
  auth: async (h) => (h === 'Bearer local' ? { email: 'admin@example.com', admin: true, superadmin: true } : null),
  media: { save: async (k, b) => files.set(`/${k}`, b), remove: async (p) => files.delete(p) },
  people: { list: async () => admins, invite: async (email) => admins.push({ email, waiting: true }), remove: async (email) => admins.splice(admins.findIndex((a) => a.email === email), 1) },
  testSite: environment === 'live' ? { get: async () => testOn, set: async (on) => { testOn = on; } } : null });
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };

// Same browser rules as infra/main/cdn.tf
const CSP = "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com; connect-src 'self'";

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x'); let body = ''; for await (const c of req) body += c;
  const send = (status, type, data) => { res.writeHead(status, { 'content-type': type, 'content-security-policy': CSP }); res.end(data); };
  if (pathname === '/cognito') {
    const { AuthParameters: a } = JSON.parse(body); const ok = !a || a.REFRESH_TOKEN || (a.USERNAME === 'admin@example.com' && a.PASSWORD?.length >= 10);
    return send(ok ? 200 : 400, 'application/json', JSON.stringify(ok ? { AuthenticationResult: { IdToken: 'local', RefreshToken: 'local', ExpiresIn: 3600 } } : { __type: 'NotAuthorizedException' }));
  }
  if (pathname.startsWith('/api/')) { const r = await app({ method: req.method, path: pathname.slice(4), headers: req.headers, body, ip: req.socket.remoteAddress }); return send(r.status, 'application/json', JSON.stringify(r.body)); }
  if (files.has(pathname)) return send(200, 'image/jpeg', files.get(pathname));
  const path = extname(pathname) ? normalize(pathname) : '/index.html';
  try { return send(200, TYPE[extname(path)] ?? 'application/octet-stream', await readFile(join(root, path))); } catch { return send(404, 'text/plain', 'Not found'); }
}).listen(port, () => console.log(`${environment} site: http://localhost:${port}`));

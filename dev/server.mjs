// Try the whole site on your own computer, with nothing on AWS:  node dev/server.mjs
// Admin login: admin@example.com with any password of 10+ characters. Visitors can sign up; the code is always 123456. Data is forgotten on restart.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createApp } from '../api/src/app.mjs';
import { memoryStore } from '../api/src/store.mjs';

const environment = process.argv[2] === 'test' ? 'test' : 'live'; const port = Number(process.env.PORT ?? 8080);
const root = new URL('../site/', import.meta.url).pathname; const files = new Map(); let testOn = true; const admins = [{ email: 'admin@example.com', superadmin: true }];
const mails = []; const users = new Map([['admin@example.com', { name: '', admin: true, ready: true }]]);
const app = createApp({ store: memoryStore(), config: { environment, clientId: 'local', authUrl: '/cognito' },
  auth: async (h) => { const email = h?.replace('Bearer ', ''); const u = users.get(email); return u ? { id: email, email, name: u.name, admin: !!u.admin, superadmin: !!u.admin } : null; },
  media: { save: async (k, b) => files.set(`/${k}`, b), remove: async (p) => files.delete(p), place: async (k) => `/put/${k}` },
  people: { list: async () => admins, invite: async (email) => admins.push({ email, waiting: true }), remove: async (email) => admins.splice(admins.findIndex((a) => a.email === email), 1) },
  notify: { list: async () => mails, add: async (email) => { if (!mails.some((m) => m.email === email)) mails.push({ email, id: email, state: 'waiting' }); }, confirm: async () => mails.forEach((m) => { m.state = 'on'; }), remove: async (id) => { mails.splice(mails.findIndex((m) => m.id === id), 1); }, send: async (subject, text) => console.log(`EMAIL ${subject}\n${text}`) },
  testSite: environment === 'live' ? { get: async () => testOn, set: async (on) => { testOn = on; } } : null });
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav' };

// Same browser rules as infra/main/cdn.tf
const CSP = "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com https://www.facebook.com; media-src 'self' blob:; connect-src 'self'";

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x'); const parts = []; for await (const c of req) parts.push(c); const bytes = Buffer.concat(parts); const body = bytes.toString();
  const send = (status, type, data) => {
    const part = status === 200 && Buffer.isBuffer(data) && /^(audio|video)/.test(type) && req.headers.range?.match(/^bytes=(\d+)-(\d*)$/); // players ask for parts of a song or video, as they do from S3
    if (part && Number(part[1]) < data.length) { const from = Number(part[1]); const to = Math.min(part[2] ? Number(part[2]) : Infinity, data.length - 1); res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${data.length}`, 'content-length': to - from + 1 }); res.end(data.subarray(from, to + 1)); return; }
    res.writeHead(status, { 'content-type': type, 'content-security-policy': CSP }); res.end(data);
  };
  if (pathname === '/cognito') {
    const b = JSON.parse(body); const a = b.AuthParameters; const what = req.headers['x-amz-target'].split('.').pop(); const no = (type) => send(400, 'application/json', JSON.stringify({ __type: type })); const yes = (x = {}) => send(200, 'application/json', JSON.stringify(x));
    if (what === 'SignUp') { if (users.has(b.Username)) return no('UsernameExistsException'); if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/.test(b.Password)) return no('InvalidPasswordException'); users.set(b.Username, { name: b.UserAttributes.find((x) => x.Name === 'name').Value, password: b.Password }); return yes(); }
    if (what === 'ConfirmSignUp') { if (b.ConfirmationCode !== '123456') return no('CodeMismatchException'); users.get(b.Username).ready = true; return yes(); }
    if (what !== 'InitiateAuth') return yes();
    const email = a.REFRESH_TOKEN ?? a.USERNAME; const u = users.get(email); if (!u || (!a.REFRESH_TOKEN && (u.password ? a.PASSWORD !== u.password : !(a.PASSWORD?.length >= 10)))) return no('NotAuthorizedException');
    if (!u.ready) return no('UserNotConfirmedException'); return yes({ AuthenticationResult: { IdToken: email, RefreshToken: email, ExpiresIn: 3600 } });
  }
  if (pathname.startsWith('/api/')) { const r = await app({ method: req.method, path: pathname.slice(4), headers: req.headers, body, ip: req.socket.remoteAddress }); return send(r.status, 'application/json', JSON.stringify(r.body)); }
  if (pathname.startsWith('/put/') && req.method === 'PUT') { files.set(pathname.slice(4), bytes); return send(200, 'text/plain', ''); }
  if (files.has(pathname)) return send(200, TYPE[extname(pathname)], files.get(pathname));
  const path = extname(pathname) ? normalize(pathname) : '/index.html';
  try { return send(200, TYPE[extname(path)] ?? 'application/octet-stream', await readFile(join(root, path))); } catch { return send(404, 'text/plain', 'Not found'); }
}).listen(port, () => console.log(`${environment} site: http://localhost:${port}`));

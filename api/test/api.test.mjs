import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApp } from '../src/app.mjs';
import { memoryStore } from '../src/store.mjs';
import { cognitoAuth } from '../src/auth.mjs';
import * as rules from '../src/rules.mjs';

const before = Date.parse('2027-01-05T12:00:00+05:30');
const make = ({ environment = 'live', at = before, get } = {}) => {
  const clock = { at }; const store = memoryStore(); const calls = []; const mails = [];
  const app = createApp({ store, get, now: () => clock.at, config: { environment, region: 'x', clientId: 'c' },
    auth: async (h) => ({ 'a': { id: 'A', name: '', email: 'a@x.in', admin: true }, 's': { id: 'S', name: '', email: 's@x.in', admin: true, superadmin: true }, 'u': { id: 'U', name: 'রীতা', email: 'u@x.in', admin: false }, 'v': { id: 'V', name: 'V', email: 'v@x.in', admin: false } })[h] ?? null,
    media: { place: async (...a) => { calls.push(['place', ...a]); return 'https://put'; }, save: async (...a) => calls.push(a), remove: async (p) => calls.push(['remove', p]) },
    people: { list: async () => [], invite: async (e) => calls.push(['invite', e]), remove: async (e) => calls.push(['gone', e]) },
    notify: { list: async () => mails, add: async (email) => { calls.push(['ask', email]); if (!mails.some((m) => m.email === email)) mails.push({ email, id: email, state: 'waiting' }); }, confirm: async (t) => calls.push(['confirm', t]), remove: async (id) => { calls.push(['unsubscribe', id]); mails.splice(mails.findIndex((m) => m.id === id), 1); }, send: async (...a) => { if (mails.broken) throw new Error('sns'); calls.push(['mail', ...a]); } },
    testSite: environment === 'live' ? { get: async () => true, set: async (on) => calls.push(['test', on]) } : null });
  const call = (route, body, who, ip = '1.1.1.1') => { const [method, path] = route.split(' '); return app({ method, path, headers: { authorization: who }, body: body && JSON.stringify(body), ip }); };
  return { call, clock, calls, store, mails };
};
const ask = { show: 'binodini-opera', name: 'রীতা', phone: '৯৮৭৬৫ ৪৩২১০', area: 'বানেশ্বরপুর' };

test('public site starts with the 2027 programme', async () => {
  const { body } = await make().call('GET /site');
  assert.equal(body.shows.length, 7); assert.equal(body.visitors, 463); assert.deepEqual(body.years.map((y) => y.year), ['2027', '2026', '2025', '2024']);
  assert.equal(body.shows[0].id, 'othocho-manush');
});
test('ticket request is saved, and private to admins', async () => {
  const { call } = make(); assert.equal((await call('POST /requests', ask)).status, 200);
  assert.equal((await call('GET /admin/requests')).status, 401); assert.equal((await call('GET /admin/requests', null, 'u')).status, 401);
  const { body } = await call('GET /admin/requests', null, 'a'); assert.equal(body[0].phone, '9876543210'); assert.equal(body[0].status, 'new');
  assert.ok(!JSON.stringify((await call('GET /site')).body).includes('9876543210'));
});
test('personal details expire, and admins editing them does not stop that', async () => {
  const { call, store } = make(); await call('POST /requests', ask); await call('POST /offers', { kind: 'volunteer', name: 'ক', phone: '9876543210' });
  const [q] = (await call('GET /admin/requests', null, 'a')).body; await call(`PUT /admin/requests/${q.id}`, { status: 'called' }, 'a');
  assert.equal((await store.list('REQUEST'))[0].ttl, Date.parse('2027-01-11T17:30:00+05:30') / 1000 + 182 * 86400); assert.ok((await store.list('OFFER'))[0].ttl > before / 1000);
});
test('requests stop at the start time, and when the switch is off', async () => {
  const { call, clock } = make(); clock.at = Date.parse('2027-01-11T17:29:59+05:30'); assert.equal((await call('POST /requests', ask)).status, 200);
  clock.at = Date.parse('2027-01-11T17:44:59+05:30'); assert.equal((await call('POST /requests', ask)).status, 200); clock.at += 1000; assert.deepEqual((await call('POST /requests', ask)).body, { error: 'started' });
  assert.equal((await call('POST /requests', { ...ask, show: 'panchajanya' })).status, 200);
  assert.equal((await call('PUT /admin/shows/panchajanya/requests', { open: false }, 'a')).status, 200); assert.deepEqual((await call('POST /requests', { ...ask, show: 'panchajanya' })).body, { error: 'closed' }); assert.equal((await call('POST /requests', { ...ask, show: 'aranyak' })).status, 200);
});
test('online booking cannot be switched on before it exists', async () => { assert.equal((await make().call('PUT /admin/settings', { bookingOpen: true }, 'a')).status, 400); });
test('bad input is refused', async () => {
  const { call } = make();
  for (const p of ['123', '5876543210', '98765432101', '', null]) assert.equal((await call('POST /requests', { ...ask, phone: p })).status, 400);
  assert.equal((await call('POST /requests', { ...ask, name: ' ' })).status, 400); assert.equal((await call('POST /requests', { ...ask, show: 'nope' })).status, 404);
  assert.equal((await call('PUT /admin/pages/__proto__', {}, 'a')).status, 404); assert.equal((await call('PUT /admin/pages/constructor', {}, 'a')).status, 404);
});
test('one address cannot flood the form, others still can use it', async () => {
  const { call } = make(); for (let i = 0; i < 40; i++) assert.equal((await call('POST /requests', ask)).status, 200);
  assert.equal((await call('POST /requests', ask)).status, 429); assert.equal((await call('POST /requests', ask, null, '2.2.2.2')).status, 200);
});
test('hidden robot field saves nothing', async () => { const { call } = make(); await call('POST /requests', { ...ask, website: 'x' }); assert.equal((await call('GET /admin/requests', null, 'a')).body.length, 0); });
test('test site is open to visitors, but its admin area is not', async () => {
  const { call } = make({ environment: 'test' }); assert.equal((await call('GET /config')).status, 200);
  for (const x of ['GET /site', 'POST /visit']) assert.equal((await call(x)).status, 200);
  for (const x of ['GET /admin/me', 'GET /admin/requests']) assert.equal((await call(x)).status, 401); assert.equal((await call('GET /admin/me', null, 'a')).status, 200);
});
test('every admin route needs an admin', async () => {
  const { call } = make();
  for (const x of ['GET /admin/me', 'GET /admin/test-site', 'PUT /admin/settings', 'POST /admin/posts', 'PUT /admin/test-site', 'PUT /admin/pages/home', 'PUT /admin/years/2028', 'POST /admin/shows', 'PUT /admin/shows/a', 'DELETE /admin/shows/a', 'POST /admin/photos', 'DELETE /admin/photos/a', 'PUT /admin/team/new', 'POST /admin/team/a/up', 'DELETE /admin/team/a', 'POST /admin/upload', 'POST /admin/upload/video', 'POST /admin/upload/song', 'POST /admin/photos/move', 'PUT /admin/albums/new', 'DELETE /admin/albums/a', 'PUT /admin/films/new', 'DELETE /admin/films/a', 'PUT /admin/years/2027/song', 'POST /admin/phones', 'POST /admin/phones/remove', 'DELETE /admin/requests/a', 'GET /admin/requests', 'GET /admin/offers', 'GET /admin/people', 'POST /admin/people', 'POST /admin/people/remove', 'GET /admin/notify', 'POST /admin/notify', 'POST /admin/notify/confirm', 'POST /admin/notify/remove', 'PUT /admin/shows/a/requests', 'PUT /admin/years/2027/sponsor', 'GET /admin/comments', 'PUT /admin/comments/a', 'DELETE /admin/comments/a'])
    for (const who of [undefined, 'u']) assert.equal((await call(x, x.startsWith('GET') ? null : {}, who)).status, 401, x);
});
test('only the super admin manages admins', async () => {
  const { call, calls } = make(); assert.equal((await call('POST /admin/people', { email: 'n@x.in' }, 'a')).status, 403); assert.equal((await call('POST /admin/people', { email: 'N@x.in' }, 's')).status, 200);
  assert.deepEqual(calls, [['invite', 'n@x.in']]); assert.equal((await call('POST /admin/people/remove', { email: 's@x.in' }, 's')).status, 400);
});
test('admin adds a year, a show, team, photo and page text', async () => {
  const { call } = make(); const A = 'a';
  assert.equal((await call('POST /admin/shows', { titleBn: 'ক', titleEn: 'New Play' }, A)).status, 400);
  await call('PUT /admin/years/2028', { aboutBn: 'নতুন' }, A);
  const s = (await call('POST /admin/shows', { year: '2028', titleBn: 'ক', titleEn: 'New Play', startsAt: '2028-01-08T17:30', trailer: 'https://www.youtube.com/watch?v=abcdefghijk&t=3', prices: [{ type: 'kids', price: '50', seats: 10 }] }, A)).body;
  assert.equal(s.id, 'new-play'); assert.equal(s.trailer, 'abcdefghijk'); assert.equal(s.prices[0].price, 50);
  const post = (await call('POST /admin/posts', { nameBn: 'মঞ্চ', nameEn: 'Stage manager' }, A)).body.posts.at(-1);
  const one = (await call('PUT /admin/team/new', { nameBn: 'ক', nameEn: 'K', post: 'president' }, A)).body; const two = (await call('PUT /admin/team/new', { nameBn: 'খ', nameEn: 'Kh', post: post.id }, A)).body;
  await call('PUT /admin/pages/contact', { phone: '98', evil: 'x' }, A); await call('POST /admin/photos', { year: '2026', src: '/media/a.jpg', captionBn: 'ছবি' }, A);
  const site = (await call('GET /site')).body; assert.equal(site.years[0].year, '2028'); assert.equal(site.pages.contact.phone, '98'); assert.ok(!('evil' in site.pages.contact)); assert.equal(site.photos.length, 1); assert.equal(site.team.length, 2);
  assert.ok(one.id !== two.id);
});
test('team order can be changed', async () => {
  const { call, clock } = make(); const add = async (n) => { clock.at += 1000; return (await call('PUT /admin/team/new', { nameBn: n, nameEn: n, post: 'member' }, 'a')).body.id; };
  await add('A'); const b = await add('B'); await call(`POST /admin/team/${b}/up`, {}, 'a'); assert.deepEqual((await call('GET /site')).body.team.map((m) => m.nameEn), ['B', 'A']);
});
test('uploads must be photos', async () => {
  const { call } = make(); assert.equal((await call('POST /admin/upload', { data: Buffer.from('<svg onload=alert(1)>'.repeat(20)).toString('base64') }, 'a')).status, 400);
  assert.match((await call('POST /admin/upload', { data: Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(200)]).toString('base64') }, 'a')).body.src, /^\/media\/[\w-]+\.jpg$/);
});
test('seed never overwrites what admins saved', async () => {
  const { call, store } = make(); await call('PUT /admin/pages/home', { venueEn: 'New place' }, 'a');
  const again = createApp({ store, auth: async () => null, config: { environment: 'live' } }); assert.equal((await again({ method: 'GET', path: '/site' })).body.pages.home.venueEn, 'New place');
});
test('YouTube links and nothing else', () => {
  for (const u of ['https://youtu.be/abcdefghijk?si=1', 'youtube.com/shorts/abcdefghijk', 'https://m.youtube.com/watch?app=x&v=abcdefghijk']) assert.equal(rules.youtube(u), 'abcdefghijk');
  for (const u of ['https://evil.com/watch?v=abcdefghijk', 'javascript:alert(1)', 'https://youtube.com.evil.com/embed/abcdefghijk']) assert.throws(() => rules.youtube(u));
});
test('login tokens: only good ones pass', async () => {
  const good = generateKeyPairSync('rsa', { modulusLength: 2048 }); const bad = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...good.publicKey.export({ format: 'jwk' }), kid: 'k1' }; const now = 1.8e12;
  const auth = cognitoAuth({ region: 'ap-south-1', poolId: 'p', clientId: 'c', fetchKeys: async () => [jwk], now: () => now });
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = (over = {}, key = good.privateKey, head = {}) => { const d = `${enc({ alg: 'RS256', kid: 'k1', ...head })}.${enc({ iss: 'https://cognito-idp.ap-south-1.amazonaws.com/p', aud: 'c', token_use: 'id', exp: now / 1000 + 60, email: 'a@x.in', 'cognito:groups': ['admin'], ...over })}`; return `Bearer ${d}.${sign('RSA-SHA256', Buffer.from(d), key).toString('base64url')}`; };
  assert.equal((await auth(token())).admin, true); assert.equal((await auth(token({ 'cognito:groups': undefined }))).admin, false);
  for (const t of [token({}, bad.privateKey), token({ exp: now / 1000 - 1 }), token({ aud: 'z' }), token({ iss: 'z' }), token({ token_use: 'access' }), token({}, undefined, { alg: 'none' }), 'Bearer a.b.c', '', undefined]) assert.equal(await auth(t), null);
});

const P = 'show-inochi';
const G1 = '11111111-1111-4111-8111-111111111111', G2 = '22222222-2222-4222-8222-222222222222';
test('anyone can like, and each person or device counts once', async () => {
  const { call } = make(); const like = (on, guest, who) => call(`PUT /likes/${P}`, { on, guest }, who); const n = async () => (await call('GET /site')).body.likes[P].likes;
  for (const g of [G1, G1, G2]) assert.equal((await like(true, g)).status, 200); await like(true, G1, 'u'); assert.equal(await n(), 3); assert.deepEqual((await call('GET /my/account', null, 'u')).body.likes, [P]);
  for (let i = 0; i < 2; i++) await like(false, G1); assert.equal(await n(), 2);
  for (const g of [undefined, 'U', 'guest:x', `${G1}#`]) assert.equal((await like(true, g)).status, 400);
  for (const bad of ['show-nope', 'settings-main', 'request-1', 'page-home']) assert.equal((await call(`PUT /likes/${bad}`, { on: true, guest: G1 })).status, 404);
});
test('comments need no login, appear at once, and admins can remove them', async () => {
  const { call } = make(); const say = (body, who) => call('POST /comments', { on: P, guest: G1, name: 'রীনা', text: 'খুব ভালো', ...body }, who); const seen = async () => (await call(`GET /talk/${P}`)).body;
  assert.equal((await say({ name: ' ' })).body.error, 'name is required'); assert.equal((await say({ text: ' ' })).status, 400); assert.equal((await say()).body.status, 'approved');
  const [c] = await seen(); assert.deepEqual(Object.keys(c).sort(), ['at', 'id', 'name', 'team', 'text']); assert.equal(c.name, 'রীনা'); assert.equal(c.team, false); assert.equal((await call('GET /site')).body.likes[P].comments, 1);
  for (const who of [undefined, 'u']) assert.equal((await call(`DELETE /admin/comments/${c.id}`, null, who)).status, 401);
  assert.equal((await call(`DELETE /admin/comments/${c.id}`, null, 'a')).status, 200); assert.equal((await seen()).length, 0); assert.equal((await call('GET /site')).body.likes[P].comments, 0);
  await say({ website: 'x' }); assert.equal((await seen()).length, 0); await say({ name: 'ভুয়ো' }, 'u'); assert.equal((await seen())[0].name, 'রীতা'); await say({}, 'a'); assert.equal((await seen()).filter((x) => x.team).length, 1);
});
test('comments with a link wait, and so do all when admins want to check first', async () => {
  const { call } = make(); const say = (text, who) => call('POST /comments', { on: P, guest: G1, name: 'x', text }, who); const seen = async () => (await call(`GET /talk/${P}`)).body.length;
  for (const t of ['https://a.b', 'see WWW.x.y', 'buy at cheap.com now']) assert.equal((await say(t)).body.status, 'new'); assert.equal((await say('ভালো. In short, good.')).body.status, 'approved'); assert.equal(await seen(), 1);
  await call('PUT /admin/settings', { checkComments: true }, 'a'); assert.equal((await say('ভালো')).body.status, 'new'); assert.equal((await say('ভালো', 'a')).body.status, 'approved');
  const c = (await call('GET /admin/comments', null, 'a')).body.find((x) => x.status === 'new'); assert.equal((await call(`PUT /admin/comments/${c.id}`, { status: 'approved' }, 'u')).status, 401);
  for (let i = 0; i < 2; i++) await call(`PUT /admin/comments/${c.id}`, { status: 'approved' }, 'a'); assert.equal(await seen(), 3); await call(`PUT /admin/comments/${c.id}`, { status: 'hidden' }, 'a'); assert.equal(await seen(), 2);
});
test('people who log in can delete their own comments only', async () => {
  const { call } = make(); const c = (await call('POST /comments', { on: 'year-2026', text: 'x' }, 'u')).body;
  for (const [who, status] of [[undefined, 401], ['v', 404], ['u', 200]]) assert.equal((await call(`DELETE /my/comments/${c.id}`, null, who)).status, status);
  assert.equal((await call('GET /talk/year-2026')).body.length, 0); assert.equal((await call('GET /my/account', null, 'u')).body.comments.length, 0);
});
test('comments can be switched off, and one place cannot flood them', async () => {
  const { call } = make(); const say = (guest) => call('POST /comments', { on: P, name: 'x', text: 'x', guest }); for (let i = 0; i < 20; i++) assert.equal((await say(i % 2 ? G1 : G2)).status, 200); assert.equal((await say(G1)).status, 429);
  await call('PUT /admin/settings', { commentsOpen: false }, 'a'); assert.deepEqual((await say(G1)).body, { error: 'comments-closed' }); assert.equal((await call('GET /site')).body.settings.commentsOpen, false);
});
test('people see their own ticket requests, and guests can still ask', async () => {
  const { call } = make(); await call('POST /requests', ask); await call('POST /requests', ask, 'u'); const mine = async (w) => (await call('GET /my/account', null, w)).body.requests;
  assert.equal((await call('GET /my/account')).status, 401); assert.equal((await mine('u')).length, 1); assert.equal((await mine('v')).length, 0);
  const id = (await mine('u'))[0].id; await call(`PUT /admin/requests/${id}`, { status: 'confirmed', seat: 'B-12' }, 'a'); assert.equal((await mine('u'))[0].status, 'confirmed'); assert.equal('seat' in (await mine('u'))[0], false);
  assert.equal((await call(`PUT /admin/requests/${id}`, { status: 'cancelled' }, 'a')).status, 400); assert.equal((await call(`DELETE /admin/requests/${id}`, null, 'u')).status, 401); assert.equal((await call(`DELETE /admin/requests/${id}`, null, 'a')).status, 200); assert.equal((await mine('u')).length, 0); // phoned to cancel
});
test('old legal drafts are updated, edited ones are left alone', async () => {
  const { store } = make(); const { terms, oldDrafts } = await import('../src/legal.mjs'); const { createHash } = await import('node:crypto');
  const old = terms.bodyEn.replace('An admin may check a comment before it appears, and', 'An admin reads every comment before it appears, and').replace('## If you cannot come\nPlease phone', '## Cancelling\nTo cancel a ticket this year, phone').replace('contact you and confirm it.', 'phone you with your ticket and seat number.').replace('The organisers decide where everyone sits.', 'The organisers assign seat numbers.').replace('close 15 minutes after it starts', 'close when it starts');
  assert.ok(oldDrafts.terms.bodyEn.includes(createHash('sha256').update(old).digest('hex').slice(0, 16)));
  await store.put({ pk: 'SETTINGS', sk: 'main', posts: [] }); await store.put({ pk: 'PAGE', sk: 'terms', bodyEn: old, bodyBn: 'আমাদের' });
  const app = createApp({ store, auth: async () => null, config: {} }); const p = (await app({ method: 'GET', path: '/site' })).body.pages.terms; assert.equal(p.bodyEn, terms.bodyEn); assert.equal(p.bodyBn, 'আমাদের');
});
test('a drama dated 2028 starts the 2028 festival by itself', async () => {
  const { call } = make(); const s = (await call('POST /admin/shows', { titleBn: 'ক', titleEn: 'K', startsAt: '2028-01-08T17:30', venueBn: 'মঞ্চ', prices: [{ type: 'family-2-2', price: '900', seats: '' }] }, 'a')).body;
  assert.equal(s.year, '2028'); assert.equal(s.venueBn, 'মঞ্চ'); const y = (await call('GET /site')).body.years[0]; assert.equal(y.year, '2028'); assert.equal(y.published, true);
  await call('PUT /admin/years/2028', { editionBn: 'পঞ্চম বর্ষ', published: false }, 'a'); await call('POST /admin/shows', { titleBn: 'খ', titleEn: 'Kh', startsAt: '2028-01-09T17:30' }, 'a');
  const kept = (await call('GET /admin/years', null, 'a')).body[0]; assert.equal(kept.published, false); assert.equal(kept.editionBn, 'পঞ্চম বর্ষ');
});
test('admins make their own ticket categories', async () => {
  const { call } = make(); const add = () => call('POST /admin/categories', { nameBn: 'ফ্যামিলি ৩+৩', nameEn: 'Family 3+3' }, 'a'); assert.equal((await call('POST /admin/categories', {}, 'u')).status, 401);
  const c = (await add()).body; assert.equal((await add()).body.id, c.id); const show = (type) => call('POST /admin/shows', { titleBn: 'ক', titleEn: 'K', startsAt: '2028-01-08T17:30', prices: [{ type, price: 5 }] }, 'a');
  assert.equal((await show('cat-nope')).status, 400); const s = (await show(c.id)).body; assert.equal((await call(`DELETE /admin/categories/${c.id}`, null, 'a')).status, 409);
  await call(`DELETE /admin/shows/${s.id}`, null, 'a'); assert.equal((await call(`DELETE /admin/categories/${c.id}`, null, 'a')).status, 200); assert.equal((await call('GET /site')).body.settings.categories.length, 0);
});
test('"Fourth year" moves from the Home page to 2027 on a site that already runs', async () => {
  const { store } = make(); await store.put({ pk: 'SETTINGS', sk: 'main', posts: [] }); await store.put({ pk: 'PAGE', sk: 'home', editionBn: 'চতুর্থ', editionEn: '4th' }); await store.put({ pk: 'YEAR', sk: '2027', year: '2027', published: true });
  const app = createApp({ store, auth: async () => null, config: {} }); assert.equal((await app({ method: 'GET', path: '/site' })).body.years[0].editionBn, 'চতুর্থ');
});
test('closing one drama survives editing it, and an old "all closed" switch no longer counts', async () => {
  const { call, store } = make(); const site = async () => (await call('GET /site')).body; const old = await site(); await store.put({ pk: 'SETTINGS', sk: 'main', ...old.settings, requestsOpen: false });
  assert.equal((await call('POST /requests', ask)).status, 200); assert.equal('requestsOpen' in (await site()).settings, false);
  await call('PUT /admin/shows/inochi/requests', { open: false }, 'a'); const x = (await site()).shows.find((s) => s.id === 'inochi'); assert.equal((await call('PUT /admin/shows/inochi', { ...x, closed: false }, 'a')).status, 200);
  assert.equal((await site()).shows.find((s) => s.id === 'inochi').closed, true); await call('PUT /admin/shows/inochi/requests', { open: true }, 'a'); assert.equal((await call('POST /requests', { ...ask, show: 'inochi' })).status, 200);
  assert.equal((await call('PUT /admin/shows/nope/requests', { open: true }, 'a')).status, 404); assert.equal((await call('PUT /admin/shows/inochi/requests', {}, 'a')).status, 400);
});
test('ticket requests are emailed to confirmed addresses that the super admin chose', async () => {
  const { call, calls, mails, store } = make(); const sent = () => calls.filter((c) => c[0] === 'mail'); const list = async () => (await call('GET /admin/notify', null, 's')).body;
  for (const x of ['GET /admin/notify', 'POST /admin/notify', 'POST /admin/notify/confirm', 'POST /admin/notify/remove']) assert.equal((await call(x, x[0] === 'P' ? { email: 'a@b.in' } : null, 'a')).status, 403);
  await call('POST /requests', ask); assert.equal(sent().length, 0); assert.equal((await call('POST /admin/notify', { email: 'nope' }, 's')).status, 400);
  await call('POST /admin/notify', { email: 'Desk@X.in' }, 's'); assert.deepEqual(await list(), [{ email: 'desk@x.in', state: 'waiting' }]); await call('POST /requests', ask); assert.equal(sent().length, 0);
  mails[0].state = 'on'; await call('POST /requests', ask); assert.equal(sent().length, 1); const [, subject, text] = sent()[0]; assert.equal(subject, 'টিকিটের অনুরোধ: বিনোদিনী অপেরা'); assert.ok(subject.length < 100); for (const x of ['9876543210', 'রীতা', 'বানেশ্বরপুর', '১১ জানুয়ারি ২০২৭, সন্ধ্যা ৫টা ৩০']) assert.ok(text.includes(x), x); assert.equal(JSON.stringify((await call('GET /site')).body).includes('desk@x.in'), false);
  mails.broken = true; const n = (await store.list('REQUEST')).length; assert.equal((await call('POST /requests', ask)).status, 200); assert.equal((await store.list('REQUEST')).length, n + 1); mails.broken = false;
  mails.splice(0); assert.equal((await list())[0].state, 'stopped'); await call('POST /admin/notify', { email: 'desk@x.in' }, 's'); await call('POST /admin/notify/remove', { email: 'desk@x.in' }, 's'); assert.equal((await list()).length, 0);
  mails[0].state = 'on'; await call('POST /requests', ask); assert.equal(sent().length, 1); await call('POST /admin/notify', { email: 'b@x.in' }, 's'); await call('POST /requests', ask); assert.ok(calls.some((c) => c[0] === 'unsubscribe' && c[1] === 'desk@x.in')); assert.equal(sent().length, 1);
  assert.equal((await call('POST /admin/notify/confirm', { link: 'hello' }, 's')).status, 400); await call('POST /admin/notify/confirm', { link: `https://sns.ap-south-1.amazonaws.com/confirmation.html?TopicArn=x&Token=${'ab12'.repeat(40)}&Endpoint=b@x.in` }, 's'); assert.deepEqual(calls.at(-1), ['confirm', 'ab12'.repeat(40)]);
});
test('each year has its own "Powered by", and saving the year text keeps it', async () => {
  const { call } = make(); const year = async (y) => (await call('GET /site')).body.years.find((x) => x.year === y); assert.match((await year('2027')).sponsorEn, /Sebabrata/); assert.equal((await year('2026')).sponsorBn, undefined);
  assert.equal((await call('PUT /admin/years/2027/sponsor', { sponsorBn: 'নতুন', sponsorEn: 'New', sponsorLogo: '/media/a.jpg' }, 'a')).status, 200); await call('PUT /admin/years/2027', { aboutBn: 'x', published: true }, 'a');
  const y = await year('2027'); assert.equal(y.sponsorEn, 'New'); assert.equal(y.sponsorLogo, '/media/a.jpg'); assert.equal(y.aboutBn, 'x');
  assert.equal((await call('PUT /admin/years/2031/sponsor', {}, 'a')).status, 404); assert.equal((await call('PUT /admin/years/2027/sponsor', { sponsorLogo: 'https://x/y.jpg' }, 'a')).status, 400);
});
test('a sponsor that admins changed on the old Home form moves to 2027', async () => {
  const { store } = make(); await store.put({ pk: 'SETTINGS', sk: 'main', posts: [] }); await store.put({ pk: 'PAGE', sk: 'home', sponsorBn: 'ক', sponsorEn: 'K' }); await store.put({ pk: 'YEAR', sk: '2027', year: '2027', published: true, editionBn: 'চ' });
  const app = createApp({ store, auth: async () => null, config: {} }); const y = (await app({ method: 'GET', path: '/site' })).body.years[0]; assert.equal(y.sponsorEn, 'K'); assert.equal(y.sponsorLogo, '/assets/sponsor.jpg'); assert.equal(y.editionBn, 'চ');
});
test('an uploaded video needs its cover, and both files go when it is removed', async () => {
  const { call, calls } = make(); const ask4 = (type, size) => call('POST /admin/upload/video', { type, size }, 'a'); const v = (await ask4('video/mp4', 5e6)).body; assert.match(v.file, /^\/media\/[0-9a-f-]{36}\.mp4$/); assert.equal(v.url, 'https://put'); assert.deepEqual(calls.at(-1).slice(2), ['video/mp4', 5e6]);
  for (const [t, n] of [['text/html', 5], ['image/svg+xml', 5], ['video/mp4', 0], ['video/mp4', 3e8], ['video/mp4', 'x']]) assert.equal((await ask4(t, n)).status, 400);
  const add = (b) => call('POST /admin/photos', { year: '2026', ...b }, 'a'); for (const b of [{}, { file: v.file }, { file: 'https://x/y.mp4', src: '/media/a.jpg' }, { video: 'https://youtu.be/abcdefghijk', src: '/media/a.jpg' }]) assert.equal((await add(b)).status, 400);
  const p = (await add({ file: v.file, src: '/media/a.jpg', captionBn: 'ক'.repeat(2000) })).body; assert.equal((await call('GET /site')).body.photos[0].file, v.file); await call(`DELETE /admin/photos/${p.id}`, null, 'a'); assert.deepEqual(calls.filter((c) => c[0] === 'remove').map((c) => c[1]).sort(), [v.file, '/media/a.jpg'].sort());
});
test('admins write the hall etiquette', async () => {
  const { call } = make(); assert.equal((await call('GET /site')).body.pages.etiquette, undefined); await call('PUT /admin/pages/etiquette', { bodyBn: '## মোবাইল\nবন্ধ রাখুন' }, 'a'); assert.match((await call('GET /site')).body.pages.etiquette.bodyBn, /বন্ধ/);
});
test('the one-time upload address is signed as Amazon documents it', async () => {
  const { presignPut } = await import('../src/presign.mjs'); // checked against Amazon's own library when it was written
  const url = presignPut({ bucket: 'snu-test-media-1', region: 'ap-south-1', key: 'media/a.mp4', type: 'video/mp4', size: 123, credentials: { accessKeyId: 'AKID', secretAccessKey: 'SECRET', sessionToken: 'a+b/c=' }, at: new Date('2027-01-01T00:00:00Z') });
  assert.equal(new URL(url).searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host'); assert.equal(new URL(url).searchParams.get('X-Amz-Signature'), '9838aa7af10a810014cfc95bfe1a1641b1a797bc87ac87823596c965edd97268');
});
test('confirming emails the admins once, with the message for the visitor', async () => {
  const { call, calls, mails } = make(); const sent = () => calls.filter((c) => c[0] === 'mail'); await call('POST /admin/notify', { email: 'desk@x.in' }, 's'); mails[0].state = 'on';
  assert.equal((await call('POST /requests', { ...ask, email: 'nope' })).body.error, 'Email is not valid'); await call('POST /requests', { ...ask, email: 'Rita@X.in' }); assert.ok(sent()[0][2].includes('rita@x.in')); const list = async () => (await call('GET /admin/requests', null, 'a')).body; const [q] = await list();
  assert.equal(q.email, 'rita@x.in'); assert.ok(q.message.includes('অনুরোধ আমরা পেয়েছি')); const put = (b) => call(`PUT /admin/requests/${q.id}`, b, 'a');
  assert.equal((await put({ status: 'called' })).body.mailed, false); assert.equal(sent().length, 1); const done = (await put({ status: 'confirmed' })).body; assert.equal(done.mailed, true); assert.ok(done.message.includes('নিশ্চিত হয়েছে') && done.message.includes('১১ জানুয়ারি ২০২৭') && !done.message.includes('আসন'));
  assert.equal(sent().length, 2); assert.ok(sent()[1][1].startsWith('টিকিট নিশ্চিত') && sent()[1][2].includes(done.message)); assert.equal((await put({ status: 'confirmed' })).body.mailed, false); assert.equal(sent().length, 2);
  await put({ told: 'whatsapp' }); assert.deepEqual(Object.keys((await list())[0].told), ['whatsapp']); assert.equal((await list())[0].status, 'confirmed'); assert.equal((await put({ told: 'pigeon' })).status, 400); assert.equal((await put({})).status, 400);
  await put({ status: 'called' }); assert.deepEqual((await list())[0].told, {}); mails.broken = true; const b = (await put({ status: 'confirmed' })).body; assert.equal(b.status, 'confirmed'); assert.equal(b.mailed, false);
});
test('a drama has a writer, a director and any other people', async () => {
  const { call } = make(); const add = (crew) => call('POST /admin/shows', { titleBn: 'ক', titleEn: 'K', startsAt: '2028-01-08T17:30', writerBn: 'লেখক', directorEn: 'Director', crew }, 'a');
  const s = (await add([{ postBn: 'আলো', nameEn: 'X', evil: 1 }])).body; assert.equal(s.writerBn, 'লেখক'); assert.equal(s.directorEn, 'Director'); assert.deepEqual(s.crew, [{ postBn: 'আলো', postEn: '', nameBn: '', nameEn: 'X' }]);
  for (const bad of [[{ postBn: 'আলো' }], [{ nameBn: 'X' }], [null]]) assert.equal((await add(bad)).status, 400); assert.deepEqual((await add(undefined)).body.crew, []);
});
test('Facebook and YouTube icons', async () => {
  const { call } = make(); const save = (facebook, youtube) => call('PUT /admin/social', { facebook, youtube }, 'a'); const seen = async () => (await call('GET /site')).body.settings.social; assert.equal(await seen(), undefined);
  assert.equal((await call('PUT /admin/social', { facebook: 'https://facebook.com/x' }, 'u')).status, 401); assert.equal((await call('PUT /admin/social', { facebook: 'https://facebook.com/x' })).status, 401);
  await save(' https://m.facebook.com/shyampur?mibextid=abc ', 'youtube.com/@shyampur?si=1'); assert.deepEqual(await seen(), { facebook: 'https://www.facebook.com/shyampur', youtube: 'https://youtube.com/@shyampur' });
  await save('https://www.facebook.com/profile.php?id=6155&ref=x', ''); assert.deepEqual(await seen(), { facebook: 'https://www.facebook.com/profile.php?id=6155', youtube: '' });
  for (const u of ['javascript:alert(1)', 'https://facebook.com.evil.com/x', 'https://evil.com/facebook.com', 'https://facebook.com', 'https://a@facebook.com/x', 'https://facebook.com/profile.php', 'nonsense']) assert.equal((await save(u, '')).status, 400, u);
  for (const u of ['https://youtu.be/abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk', 'https://facebook.com/x', 'https://youtube.com/']) assert.equal((await save('', u)).status, 400, u); assert.equal((await seen()).facebook, 'https://www.facebook.com/profile.php?id=6155');
});
test('contact details of a team member', async () => {
  const { call } = make(); const save = (x, id = 'new') => call(`PUT /admin/team/${id}`, { nameBn: 'ক', nameEn: 'K', post: 'president', ...x }, 'a'); const seen = async () => (await call('GET /site')).body.team[0];
  const { id } = (await save({})).body; const first = await seen(); assert.deepEqual(['phone', 'whatsapp', 'email', 'facebook', 'youtube'].map((k) => first[k]), ['', '', '', '', '']);
  await save({ phone: '+91 98765 43210', whatsapp: '৯৮৭৬৫৪৩২১১', email: 'A@B.in', facebook: 'facebook.com/k?x=1', youtube: 'youtube.com/@k', evil: 'x' }, id); const m = await seen();
  assert.deepEqual([m.phone, m.whatsapp, m.email, m.facebook, m.youtube, m.evil], ['9876543210', '9876543211', 'a@b.in', 'https://facebook.com/k', 'https://youtube.com/@k', undefined]);
  for (const x of [{ phone: '12' }, { whatsapp: 'x' }, { email: 'no' }, { facebook: 'https://evil.com/k' }, { youtube: 'javascript:alert(1)' }]) assert.equal((await save(x, id)).status, 400);
  await save({}, id); assert.equal((await seen()).phone, '');
});
test('theme song for each year', async () => {
  const { call, calls } = make(); const song = async (y) => (await call('GET /site')).body.years.find((x) => x.year === y).song; const set = (y, v) => call(`PUT /admin/years/${y}/song`, { song: v }, 'a');
  assert.equal(await song('2027'), '/assets/theme-2027.mp3'); assert.equal(await song('2026'), undefined);
  const up = (type, size) => call('POST /admin/upload/song', { type, size }, 'a'); const { file } = (await up('audio/mpeg', 6e5)).body; assert.match(file, /^\/media\/[0-9a-f-]{36}\.mp3$/); assert.match((await up('audio/mp4', 1)).body.file, /m4a$/);
  for (const [k, n] of [['audio/ogg', 5], ['video/mp4', 5], ['audio/mpeg', 0], ['audio/mpeg', 21 * 1024 * 1024]]) assert.equal((await up(k, n)).status, 400);
  assert.equal((await set('2027', file)).status, 200); assert.equal(await song('2027'), file); for (const v of ['https://x/y.mp3', '/media/a.mp3', '/assets/app.js']) assert.equal((await set('2027', v)).status, 400);
  await call('PUT /admin/years/2027', { aboutBn: 'x' }, 'a'); assert.equal((await call('GET /admin/years', null, 'a')).body[0].song, file); await set('2027', ''); assert.equal(await song('2027'), ''); assert.deepEqual(calls.at(-1), ['remove', file]); assert.equal((await set('2031', '')).status, 404);
});
test('albums: old photos stay, and nothing is lost when an album goes', async () => {
  const { call, store } = make(); const site = async () => (await call('GET /site')).body;
  await store.put({ pk: 'PHOTO', sk: 'old', id: 'old', year: '2026', src: '/media/o.jpg', video: '', captionBn: 'আগের', captionEn: '', order: 1 }); // saved before there were albums
  const a = (await call('PUT /admin/albums/new', { year: '2026', type: 'photos', nameEn: 'Rehearsal' }, 'a')).body; const b = (await call('PUT /admin/albums/new', { year: '2027', type: 'photos', nameBn: 'মঞ্চ' }, 'a')).body; assert.equal((await call('PUT /admin/albums/new', { year: '2026', type: 'photos' }, 'a')).status, 400);
  const p = (await call('POST /admin/photos', { year: '2026', src: '/media/a.jpg', album: a.id }, 'a')).body; assert.equal(p.album, a.id); assert.equal((await call('POST /admin/photos', { year: '2026', src: '/media/a.jpg', album: b.id }, 'a')).status, 400);
  assert.equal((await site()).photos.find((x) => x.id === 'old').captionBn, 'আগের'); assert.equal((await call('POST /admin/photos/move', { ids: ['old', 'gone'], album: a.id }, 'a')).body.moved, 1); assert.equal((await call('POST /admin/photos/move', { ids: ['old'], album: b.id }, 'a')).body.moved, 0);
  await call('PUT /admin/photos/old', { captionBn: 'নতুন' }, 'a'); assert.equal((await site()).photos.find((x) => x.id === 'old').album, a.id); await call('PUT /admin/photos/old', { captionBn: 'নতুন', album: '' }, 'a'); assert.equal((await site()).photos.find((x) => x.id === 'old').album, '');
  assert.equal((await call(`PUT /admin/albums/${a.id}`, { nameEn: 'Backstage', year: '2027' }, 'a')).body.year, '2026'); await call(`DELETE /admin/albums/${a.id}`, null, 'a'); const s = await site(); assert.equal(s.photos.length, 2); assert.deepEqual(s.albums.map((x) => x.id), [b.id]);
  for (const ids of [[], 'x', Array(1001).fill('a')]) assert.equal((await call('POST /admin/photos/move', { ids }, 'a')).status, 400);
});
test('photo albums and video albums are apart', async () => {
  const { call, store } = make(); const site = async () => (await call('GET /site')).body; const album = (type, x) => call('PUT /admin/albums/new', { year: '2026', type, nameEn: 'N', ...x }, 'a'); const add = (x) => call('POST /admin/photos', { year: '2026', ...x }, 'a');
  assert.equal((await album('both')).status, 400); const [p, v] = [(await album('photos')).body, (await album('videos')).body]; assert.equal((await call(`PUT /admin/albums/${v.id}`, { nameEn: 'M', type: 'photos' }, 'a')).body.type, 'videos');
  const pic = (await add({ src: '/media/a.jpg', album: p.id })).body; const clip = (await add({ video: 'https://youtu.be/abcdefghijk', album: v.id })).body; assert.equal((await add({ src: '/media/a.jpg', album: v.id })).status, 400); assert.equal((await add({ video: 'https://youtu.be/abcdefghijk', album: p.id })).status, 400);
  assert.equal((await call('POST /admin/photos/move', { ids: [pic.id, clip.id], album: v.id }, 'a')).body.moved, 1); assert.equal((await site()).photos.find((x) => x.id === pic.id).album, p.id); await call(`DELETE /admin/albums/${v.id}`, null, 'a'); assert.equal((await site()).photos.length, 2);
  // albums made before there were two types
  for (const id of ['old1', 'old2', 'old3']) await store.put({ pk: 'ALBUM', sk: id, id, year: '2026', nameBn: '', nameEn: id, order: 1 }); await store.put({ pk: 'PHOTO', sk: 'x1', id: 'x1', year: '2026', src: '', video: 'abcdefghijk', album: 'old2', order: 1 }); await store.put({ pk: 'PHOTO', sk: 'x2', id: 'x2', year: '2026', src: '/media/b.jpg', video: '', album: 'old3', order: 1 }); await store.put({ pk: 'PHOTO', sk: 'x3', id: 'x3', year: '2026', src: '', video: 'abcdefghijk', album: 'old3', order: 1 });
  const type = async (id) => (await site()).albums.find((a) => a.id === id).type; assert.deepEqual([await type('old1'), await type('old2'), await type('old3')], ['photos', 'videos', 'photos']); assert.equal((await call('PUT /admin/albums/old2', { nameEn: 'Z' }, 'a')).body.type, 'videos');
});
test('Facebook videos in the gallery', async () => {
  const { call, calls } = make(); const add = (x) => call('POST /admin/photos', { year: '2026', ...x }, 'a'); const fb = 'https://www.facebook.com/festival/videos/123456/'; const v = (await call('PUT /admin/albums/new', { year: '2026', type: 'videos', nameEn: 'V' }, 'a')).body;
  const p = (await add({ video: fb, album: v.id })).body; assert.deepEqual([p.facebook, p.video, p.album], [fb, '', v.id]); assert.equal((await add({ video: 'https://www.facebook.com/festival' })).status, 400); assert.equal((await add({ video: fb, src: '/media/a.jpg' })).status, 400); assert.equal((await add({})).status, 400); assert.equal((await add({ video: 'https://youtu.be/abcdefghijk' })).body.video, 'abcdefghijk');
  await call(`PUT /admin/photos/${p.id}`, { src: '/media/c.jpg' }, 'a'); const q = (await call(`PUT /admin/photos/${p.id}`, { captionEn: 'x', src: '/media/d.jpg' }, 'a')).body; assert.equal(q.src, '/media/d.jpg'); assert.equal(q.album, v.id); assert.deepEqual(calls.at(-1), ['remove', '/media/c.jpg']);
  const pic = (await add({ src: '/media/a.jpg' })).body; assert.equal((await call(`PUT /admin/photos/${pic.id}`, { src: '/media/z.jpg' }, 'a')).body.src, '/media/a.jpg');
});
test('Our Collections', async () => {
  const hops = { 'https://fb.watch/abc/': 'https://www.facebook.com/share/v/xyz/', 'https://www.facebook.com/share/v/xyz/': '/festival/videos/123456/?mibextid=1', 'https://www.facebook.com/share/r/bad/': 'https://evil.com/festival/videos/1' }; const asked = [];
  const { call, calls } = make({ get: async (u) => { asked.push(u); return { headers: { get: () => hops[u] ?? null } }; } }); const save = (x, id = 'new') => call(`PUT /admin/films/${id}`, { titleEn: 'Play', ...x }, 'a');
  for (const [link, want] of [['https://www.facebook.com/festival/videos/some-title/123456/?x=1', 'https://www.facebook.com/festival/videos/123456/'], ['https://m.facebook.com/watch/?v=99&ref=x', 'https://www.facebook.com/watch/?v=99'], ['facebook.com/reel/77', 'https://www.facebook.com/reel/77'], ['https://fb.watch/abc/', 'https://www.facebook.com/festival/videos/123456/']]) assert.equal((await save({ link })).body.facebook, want, link);
  assert.equal((await save({ link: 'https://youtu.be/abcdefghijk?t=3' })).body.youtube, 'abcdefghijk'); const before = asked.length;
  for (const link of ['https://www.facebook.com/festival', 'https://facebook.com.evil.com/a/videos/1', 'https://evil.com/?u=facebook.com', 'https://vimeo.com/1', 'javascript:alert(1)', 'http://169.254.169.254/facebook.com']) assert.equal((await save({ link })).status, 400, link); assert.equal(asked.length, before); assert.equal((await save({ link: 'https://www.facebook.com/share/r/bad' })).status, 400); assert.ok(asked.every((u) => /^https:\/\/(fb\.watch|www\.facebook\.com)\//.test(u)));
  const v = (await call('POST /admin/upload/video', { type: 'video/mp4', size: 15e8, film: true }, 'a')).body; assert.match(v.file, /mp4$/); assert.equal((await call('POST /admin/upload/video', { type: 'video/mp4', size: 15e8 }, 'a')).status, 400); assert.equal((await call('POST /admin/upload/video', { type: 'video/mp4', size: 3e9, film: true }, 'a')).status, 400);
  for (const x of [{}, { titleEn: '', file: v.file }, { file: v.file, link: 'https://youtu.be/abcdefghijk' }, { file: 'https://x/y.mp4' }]) assert.equal((await save(x)).status, 400);
  const f = (await save({ file: v.file, cover: '/media/c.jpg' })).body; assert.equal((await call('GET /site')).body.films.find((x) => x.id === f.id).file, v.file); await save({ link: 'https://youtu.be/abcdefghijk', cover: '/media/c.jpg' }, f.id); assert.deepEqual(calls.filter((c) => c[0] === 'remove'), [['remove', v.file]]);
  await call(`DELETE /admin/films/${f.id}`, null, 'a'); assert.deepEqual(calls.at(-1), ['remove', '/media/c.jpg']); assert.ok(!(await call('GET /site')).body.films.some((x) => x.id === f.id));
});
test('admins choose the mobiles that visitors can WhatsApp', async () => {
  const { call } = make(); const add = (phone, name = 'A') => call('POST /admin/phones', { name, phone }, 'a'); const seen = async () => (await call('GET /site')).body.settings.phones ?? []; assert.deepEqual(await seen(), []);
  assert.equal((await add('123')).body.error, 'phone'); assert.equal((await add('9876543210', ' ')).status, 400); await add('+91 98765 43210'); await add('9876543210', 'B'); assert.deepEqual(await seen(), [{ name: 'B', phone: '9876543210' }]);
  for (let i = 1; i < 5; i++) assert.equal((await add(`987654321${i}`)).status, 200); assert.equal((await add('9876543219')).status, 400); await call('POST /admin/phones/remove', { phone: '9876543210' }, 'a'); assert.equal((await seen()).length, 4);
});

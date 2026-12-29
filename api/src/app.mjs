import { createHash, randomUUID } from 'node:crypto';
import * as r from './rules.mjs';
import { seed } from './seed.mjs';
import { oldDrafts } from './legal.mjs';
const { Bad } = r;

const strip = ({ pk, sk, ttl, ...rest }) => rest;
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/**
 * The whole API as one function, with everything outside passed in, so it runs the same
 * on AWS, in tests and in the local preview.
 *   store  - see store.mjs          auth  - header => user | null
 *   media  - { save(key, bytes, type), remove(path) }
 *   people - { list(), invite(email), remove(email) }
 *   testSite - { get(), set(on) } | null (live only)
 */
export const createApp = ({ store, auth, media, people, testSite, config, now = Date.now }) => {
  let seeded = false;
  const ensureSeed = async () => {
    if (seeded) return;
    if (!(await store.get('SETTINGS', 'main'))) {
      for (const y of seed.years) await store.put({ pk: 'YEAR', sk: y.year, ...y }, { onlyNew: true });
      for (const s of seed.shows) await store.put({ pk: 'SHOW', sk: s.id, ...s }, { onlyNew: true });
      for (const [name, p] of Object.entries(seed.pages)) await store.put({ pk: 'PAGE', sk: name, ...p }, { onlyNew: true });
      await store.put({ pk: 'SETTINGS', sk: 'main', ...seed.settings }, { onlyNew: true }); // last, so a broken run starts again
    }
    for (const [name, marks] of Object.entries(oldDrafts)) {
      const p = await store.get('PAGE', name); let changed = false;
      for (const [k, old] of Object.entries(marks)) if (p && old.includes(createHash('sha256').update(p[k] ?? '').digest('hex').slice(0, 16))) { p[k] = seed.pages[name][k]; changed = true; }
      if (changed) await store.put(p);
    }
    // "Fourth year" used to be typed on the Home page; it now belongs to its festival year.
    const [home, y27] = [await store.get('PAGE', 'home'), await store.get('YEAR', '2027')];
    if (y27 && y27.editionBn === undefined && home?.editionBn) await store.put({ ...y27, editionBn: home.editionBn, editionEn: home.editionEn ?? '' });
    seeded = true;
  };
  const settings = async () => strip(await store.get('SETTINGS', 'main'));

  const limit = async (ip, what, max) => {
    const slot = Math.floor(now() / 600_000);
    const who = createHash('sha256').update(`${ip}|${slot}|${config.table ?? ''}`).digest('hex').slice(0, 32);
    if (await store.add('RATE', `${what}#${who}`, 'n', 1, Math.floor(now() / 1000) + 1800) > max) throw new Bad('slow-down', 429);
  };

  const real = async (v) => { const x = r.target(v); if (!(await store.get(x.pk, x.sk))) throw new Bad('Not found', 404); return x.key; };
  const open = ({ id, at, name, team, text }) => ({ id, at, name, team, text });
  // Every comment is in COMMENT for the admins. Approved ones are also under TALK#…, which is all that visitors get.
  const setComment = async (c, status) => {
    const was = c.status === 'approved'; const is = status === 'approved'; c.status = status;
    if (is && !was && (await store.put({ ...c, pk: `TALK#${c.on}`, sk: c.id }, { onlyNew: true }))) await store.add('LIKES', c.on, 'comments', 1);
    if (!is && (await store.del(`TALK#${c.on}`, c.id))) await store.add('LIKES', c.on, 'comments', -1);
    if (status === 'gone') { await store.del('COMMENT', c.id); await store.del(`BY#${c.user}`, c.id); } else { await store.put({ ...c, pk: 'COMMENT', sk: c.id }); await store.put({ pk: `BY#${c.user}`, sk: c.id, id: c.id }); }
  };

  const site = async () => {
    const [years, shows, pages, team, photos, likes, set, visits] = await Promise.all([
      store.list('YEAR'), store.list('SHOW'), store.list('PAGE'), store.list('TEAM'), store.list('PHOTO'), store.list('LIKES'), settings(), store.get('COUNT', 'visits')]);
    const { visitorBase = 0, ...rest } = set;
    return {
      settings: { ...rest, commentsOpen: rest.commentsOpen !== false }, visitors: visitorBase + (visits?.n ?? 0),
      years: years.map(strip).filter((y) => y.published).sort((a, b) => b.year - a.year),
      shows: shows.map(strip).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      pages: Object.fromEntries(pages.map((p) => [p.sk, strip(p)])),
      team: team.map(strip).sort((a, b) => a.order - b.order),
      photos: photos.map(strip).sort((a, b) => a.order - b.order),
      likes: Object.fromEntries(likes.map((l) => [l.sk, { likes: l.likes ?? 0, comments: l.comments ?? 0 }])),
    };
  };

  // A drama with a 2028 date starts the 2028 festival by itself.
  const readShow = async (body) => {
    const s = r.show(body, [...r.PRICE_TYPES, ...((await settings()).categories ?? []).map((c) => c.id)]);
    await store.put({ pk: 'YEAR', sk: s.year, year: s.year, editionBn: '', editionEn: '', aboutBn: '', aboutEn: '', published: true }, { onlyNew: true }); return s;
  };

  const routes = {
    'GET /config': async () => ({ environment: config.environment, authUrl: config.authUrl, clientId: config.clientId }),
    'GET /site': site,
    'POST /visit': async ({ ip }) => { await limit(ip, 'visit', 5).then(() => store.add('COUNT', 'visits', 'n', 1), () => {}); return { ok: true }; },

    'POST /requests': async ({ body, ip, user }) => {
      if (body.website) return { ok: true }; // hidden field that only robots fill in
      const item = { name: r.text(body.name, 80, 'name', true), phone: r.phone(body.phone), area: r.text(body.area, 120, 'area') };
      if (!(await settings()).requestsOpen) throw new Bad('closed', 409);
      const show = await store.get('SHOW', r.id(body.show));
      if (!show) throw new Bad('Not found', 404);
      if (Date.parse(show.startsAt) <= now()) throw new Bad('started', 409);
      await limit(ip, 'form', 40);
      const at = new Date(now()).toISOString(); const id = `${at.replace(/\D/g, '')}-${randomUUID().slice(0, 8)}`;
      await store.put({ pk: 'REQUEST', sk: id, id, at, ...item, show: show.id, status: 'new', seat: '', ...(user && { user: user.id }), ttl: Math.floor(Date.parse(show.startsAt) / 1000) + 182 * 86400 });
      return { ok: true };
    },
    'POST /offers': async ({ body, ip }) => {
      if (body.website) return { ok: true };
      const item = { kind: r.oneOf(body.kind, r.OFFER_KINDS, 'kind'), name: r.text(body.name, 80, 'name', true), phone: r.phone(body.phone), message: r.text(body.message, 1000, 'message') };
      await limit(ip, 'form', 40);
      const at = new Date(now()).toISOString(); const id = `${at.replace(/\D/g, '')}-${randomUUID().slice(0, 8)}`;
      await store.put({ pk: 'OFFER', sk: id, id, at, ...item, status: 'new', ttl: Math.floor(now() / 1000) + 365 * 86400 });
      return { ok: true };
    },

    'GET /talk/:id': async ({ id }) => (await store.list(`TALK#${await real(id)}`)).reverse().map(open),

    // No login needed. A login, if there is one, puts the comment in that person's account.
    'PUT /likes/:id': async ({ id, body, user, ip }) => {
      const key = await real(id); const who = r.person(user, body); await limit(ip, 'like', 200);
      const changed = body.on === true ? await store.put({ pk: `LIKE#${who}`, sk: key }, { onlyNew: true }) : await store.del(`LIKE#${who}`, key);
      const n = changed ? await store.add('LIKES', key, 'likes', body.on === true ? 1 : -1) : ((await store.get('LIKES', key))?.likes ?? 0);
      return { on: body.on === true, likes: n };
    },
    'POST /comments': async ({ body, user, ip }) => {
      if (body.website) return { status: 'new' }; // hidden field that only robots fill in
      const who = r.person(user, body); const name = user ? user.name : r.text(body.name, 80, 'name', true); const words = r.text(body.text, 600, 'comment', true); const on = await real(body.on);
      const set = await settings(); if (set.commentsOpen === false) throw new Bad('comments-closed', 409);
      await limit(ip, 'comment', 20);
      const at = new Date(now()).toISOString(); const c = { id: `${at.replace(/\D/g, '')}-${randomUUID().slice(0, 8)}`, at, on, user: who, email: user?.email ?? '', name, team: !!user?.admin, text: words, status: 'new' };
      // Shown at once, and admins can remove it. Links are nearly always advertising, so those wait for an admin.
      const wait = !user?.admin && (set.checkComments === true || /https?:|www\.|\b[a-z0-9-]+\.(com|in|org|net|ru|xyz|info|top|shop)\b/i.test(`${name} ${words}`));
      await setComment(c, wait ? 'new' : 'approved'); return { ...open(c), status: c.status };
    },

    // Anyone who is logged in
    'GET /my/account': async ({ user }) => {
      const [requests, likes, by] = await Promise.all([store.list('REQUEST'), store.list(`LIKE#${user.id}`), store.list(`BY#${user.id}`)]);
      const comments = (await Promise.all(by.map((b) => store.get('COMMENT', b.id)))).filter(Boolean);
      return { name: user.name, email: user.email, admin: user.admin, likes: likes.map((l) => l.sk),
        requests: requests.filter((q) => q.user === user.id).reverse().map(({ id, at, show, name, phone, area, status, seat }) => ({ id, at, show, name, phone, area, status, seat: status === 'confirmed' ? seat : '' })),
        comments: comments.reverse().map(({ id, at, on, text, status }) => ({ id, at, on, text, status })) };
    },
    'DELETE /my/comments/:id': async ({ id, user }) => {
      const c = await store.get('COMMENT', r.id(id)); if (!c || c.user !== user.id) throw new Bad('Not found', 404);
      await setComment(c, 'gone'); return { ok: true };
    },

    'GET /admin/comments': async () => (await store.list('COMMENT')).reverse().map(({ user, ...c }) => strip(c)),
    'PUT /admin/comments/:id': async ({ id, body, user }) => {
      const c = await store.get('COMMENT', r.id(id)); if (!c) throw new Bad('Not found', 404);
      c.by = user.email; await setComment(c, r.oneOf(body.status, ['approved', 'hidden'], 'Status')); return { ok: true };
    },
    'DELETE /admin/comments/:id': async ({ id }) => { const c = await store.get('COMMENT', r.id(id)); if (c) await setComment(c, 'gone'); return { ok: true }; },
    'GET /admin/me': async ({ user }) => ({ ...user, testSite: testSite ? await testSite.get() : null }),
    'GET /admin/years': async () => (await store.list('YEAR')).map(strip).sort((a, b) => b.year - a.year),
    'PUT /admin/settings': async ({ body }) => {
      const s = await settings();
      for (const k of ['requestsOpen', 'bookingOpen', 'commentsOpen', 'checkComments']) if (typeof body[k] === 'boolean') s[k] = body[k];
      if (s.bookingOpen) throw new Bad('Online payment is not built yet. It comes next season.');
      await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s;
    },
    'POST /admin/posts': async ({ body }) => {
      const s = await settings(); const post = { nameBn: r.text(body.nameBn, 60, 'Post (Bangla)', true), nameEn: r.text(body.nameEn, 60, 'Post (English)', true) };
      if (s.posts.length >= 60) throw new Bad('Too many posts');
      s.posts.push({ id: `post-${randomUUID().slice(0, 8)}`, ...post }); await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s;
    },
    'POST /admin/categories': async ({ body }) => {
      const s = await settings(); const c = { nameBn: r.text(body.nameBn, 60, 'Category (Bangla)', true), nameEn: r.text(body.nameEn, 60, 'Category (English)', true) }; s.categories ??= [];
      const same = s.categories.find((x) => x.nameBn === c.nameBn && x.nameEn === c.nameEn); if (same) return same;
      if (s.categories.length >= 60) throw new Bad('Too many categories');
      const made = { id: `cat-${randomUUID().slice(0, 8)}`, ...c }; s.categories.push(made); await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return made;
    },
    'DELETE /admin/categories/:id': async ({ id }) => {
      if ((await store.list('SHOW')).some((x) => x.prices?.some((p) => p.type === id))) throw new Bad('A drama still uses this category. Change its prices first.', 409);
      const s = await settings(); s.categories = (s.categories ?? []).filter((c) => c.id !== id); await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return { ok: true };
    },
    'PUT /admin/test-site': async ({ body }) => {
      if (!testSite) throw new Bad('Not found', 404);
      await testSite.set(body.on === true); return { ok: true };
    },
    'PUT /admin/pages/:id': async ({ id, body }) => { const p = r.page(id, body); await store.put({ pk: 'PAGE', sk: id, ...p }); return p; },
    'PUT /admin/years/:id': async ({ id, body }) => {
      const y = { year: r.year(id), editionBn: r.text(body.editionBn, 80, 'Which year (Bangla)'), editionEn: r.text(body.editionEn, 80, 'Which year (English)'), aboutBn: r.text(body.aboutBn, 2000, 'About (Bangla)'), aboutEn: r.text(body.aboutEn, 2000, 'About (English)'), published: body.published !== false };
      await store.put({ pk: 'YEAR', sk: y.year, ...y }); return y;
    },
    'POST /admin/shows': async ({ body }) => {
      const s = await readShow(body);
      let id = slug(s.titleEn) || 'show'; 
      if (!(await store.put({ pk: 'SHOW', sk: id, id, ...s }, { onlyNew: true }))) { id = `${id}-${randomUUID().slice(0, 6)}`; await store.put({ pk: 'SHOW', sk: id, id, ...s }); }
      return { id, ...s };
    },
    'PUT /admin/shows/:id': async ({ id, body }) => {
      if (!(await store.get('SHOW', r.id(id)))) throw new Bad('Not found', 404);
      const s = { id, ...(await readShow(body)) }; await store.put({ pk: 'SHOW', sk: id, ...s }); return s;
    },
    'DELETE /admin/shows/:id': async ({ id }) => { await store.del('SHOW', r.id(id)); return { ok: true }; },

    'POST /admin/photos': async ({ body }) => {
      const id = randomUUID(); const src = r.image(body.src); const video = r.youtube(body.video);
      if (!src === !video) throw new Bad('Add a photo or a YouTube link');
      const p = { id, year: r.year(body.year), src, video, captionBn: r.text(body.captionBn, 300, 'Description (Bangla)'), captionEn: r.text(body.captionEn, 300, 'Description (English)'), order: now() };
      await store.put({ pk: 'PHOTO', sk: id, ...p }); return p;
    },
    'PUT /admin/photos/:id': async ({ id, body }) => {
      const p = await store.get('PHOTO', r.id(id)); if (!p) throw new Bad('Not found', 404);
      p.captionBn = r.text(body.captionBn, 300, 'Description (Bangla)'); p.captionEn = r.text(body.captionEn, 300, 'Description (English)');
      await store.put(p); return strip(p);
    },
    'DELETE /admin/photos/:id': async ({ id }) => {
      const p = await store.get('PHOTO', r.id(id)); await store.del('PHOTO', id); if (p?.src?.startsWith('/media/')) await media.remove(p.src); return { ok: true };
    },

    'PUT /admin/team/:id': async ({ id, body }) => {
      const s = await settings(); const old = id === 'new' ? null : await store.get('TEAM', r.id(id));
      if (id !== 'new' && !old) throw new Bad('Not found', 404);
      const m = { id: old?.id ?? randomUUID(), nameBn: r.text(body.nameBn, 80, 'Name (Bangla)', true), nameEn: r.text(body.nameEn, 80, 'Name (English)', true),
        post: r.oneOf(body.post, s.posts.map((p) => p.id), 'Post'), photo: r.image(body.photo), order: old?.order ?? now() };
      await store.put({ pk: 'TEAM', sk: m.id, ...m }); return m;
    },
    'POST /admin/team/:id/up': async ({ id }) => {
      const list = (await store.list('TEAM')).sort((a, b) => a.order - b.order); const i = list.findIndex((m) => m.id === id);
      if (i > 0) { const [a, b] = [list[i - 1], list[i]]; [a.order, b.order] = [b.order, a.order]; await store.put(a); await store.put(b); }
      return { ok: true };
    },
    'DELETE /admin/team/:id': async ({ id }) => { const m = await store.get('TEAM', r.id(id)); await store.del('TEAM', id); if (m?.photo?.startsWith('/media/')) await media.remove(m.photo); return { ok: true }; },

    'POST /admin/upload': async ({ body }) => {
      const bytes = Buffer.from(String(body.data ?? ''), 'base64');
      if (bytes.length < 100 || bytes.length > 4_000_000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Bad('Please choose a photo');
      const key = `media/${randomUUID()}.jpg`; await media.save(key, bytes, 'image/jpeg'); return { src: `/${key}` };
    },

    'GET /admin/requests': async () => (await store.list('REQUEST')).reverse().map(strip),
    'PUT /admin/requests/:id': async ({ id, body, user }) => {
      const q = await store.get('REQUEST', r.id(id)); if (!q) throw new Bad('Not found', 404);
      if (body.status !== undefined) q.status = r.oneOf(body.status, r.REQUEST_STATUS, 'Status');
      if (body.seat !== undefined) q.seat = r.text(body.seat, 40, 'Seat number');
      q.by = user.email; await store.put(q); return strip(q);
    },
    'GET /admin/offers': async () => (await store.list('OFFER')).reverse().map(strip),
    'PUT /admin/offers/:id': async ({ id, body, user }) => {
      const o = await store.get('OFFER', r.id(id)); if (!o) throw new Bad('Not found', 404);
      o.status = r.oneOf(body.status, ['new', 'called'], 'Status'); o.by = user.email; await store.put(o); return strip(o);
    },

    'GET /admin/people': () => people.list(),
    'POST /admin/people': async ({ body, user }) => {
      if (!user.superadmin) throw new Bad('Only the super admin can do this', 403);
      const email = r.text(body.email, 200, 'Email', true).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('Email is not valid');
      await people.invite(email); return { ok: true };
    },
    'POST /admin/people/remove': async ({ body, user }) => {
      if (!user.superadmin) throw new Bad('Only the super admin can do this', 403);
      const email = r.text(body.email, 200, 'Email', true).toLowerCase(); if (email === user.email?.toLowerCase()) throw new Bad('You cannot remove yourself');
      await people.remove(email); return { ok: true };
    },
  };
  const table = Object.entries(routes).map(([k, fn]) => {
    const [method, path] = k.split(' '); return { method, fn, admin: path.startsWith('/admin/'), mine: path.startsWith('/my/'), re: new RegExp(`^${path.replace(':id', '(?<id>[\\w-]+)')}$`) };
  });

  return async ({ method, path, headers = {}, body, ip = '' }) => {
    try {
      for (const t of table) {
        const m = t.method === method && path.match(t.re); if (!m) continue;
        const user = await auth(headers.authorization);
        if ((t.admin && !user?.admin) || (t.mine && !user)) throw new Bad('login', 401);
        let data = {};
        if (body) { try { data = JSON.parse(body); } catch { throw new Bad('Not valid'); } if (!data || typeof data !== 'object') throw new Bad('Not valid'); }
        if (path !== '/config') await ensureSeed();
        return { status: 200, body: await t.fn({ id: m.groups?.id, body: data, user, ip }) };
      }
      throw new Bad('Not found', 404);
    } catch (e) {
      if (e instanceof Bad) return { status: e.status, body: { error: e.message } };
      console.error(e); return { status: 500, body: { error: 'server' } };
    }
  };
};

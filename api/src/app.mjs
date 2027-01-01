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
 *   media  - { save(key, bytes, type), remove(path), place(key, type, size): address for one upload of exactly that }
 *   people - { list(), invite(email), remove(email) }
 *   notify - { list(): [{ email, state: 'on' | 'waiting', id }], add(email), confirm(token), remove(id), send(subject, text) }
 *   testSite - { get(), set(on) } | null (live only)
 */
/** Follows a short Facebook link to the real one. It never leaves Facebook. */
const facebookLink = async (text, get) => {
  let v = r.facebookVideo(text);
  for (let i = 0; v?.short && i < 4; i++) {
    const to = await get(v.short, { redirect: 'manual', signal: AbortSignal.timeout(4000) }).then((x) => x.headers.get('location'), () => null); if (!to) break;
    v = r.facebookVideo(new URL(to, v.short).href);
  }
  if (!v?.url) throw new Bad(r.facebookVideo(text)?.short ? 'Facebook did not open that short link. Open the video on Facebook in a browser, then copy the link from the address bar' : 'That is not the link of one Facebook video'); return v.url;
};
export const createApp = ({ store, auth, media, people, notify, testSite, config, now = Date.now, get = fetch }) => {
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
    // "Fourth year" and "Powered by" used to be typed on the Home page; they now belong to their festival year.
    const [home, y27] = [await store.get('PAGE', 'home'), await store.get('YEAR', '2027')];
    if (y27) {
      const moved = { ...(y27.song === undefined && { song: '/assets/theme-2027.mp3' }),
         ...(y27.editionBn === undefined && home?.editionBn && { editionBn: home.editionBn, editionEn: home.editionEn ?? '' }),
        ...(y27.sponsorBn === undefined && home?.sponsorBn !== undefined && { ...Object.fromEntries(['sponsorBn', 'sponsorEn', 'sponsorAddressBn', 'sponsorAddressEn'].map((k) => [k, home[k] ?? ''])), sponsorLogo: '/assets/sponsor.jpg' }) };
      if (Object.keys(moved).length) await store.put({ ...y27, ...moved });
    }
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
    const [years, shows, pages, team, photos, likes, set, visits, albums, films] = await Promise.all([
      store.list('YEAR'), store.list('SHOW'), store.list('PAGE'), store.list('TEAM'), store.list('PHOTO'), store.list('LIKES'), settings(), store.get('COUNT', 'visits'), store.list('ALBUM'), store.list('FILM')]);
    const { visitorBase = 0, requestsOpen, ...rest } = set; // requestsOpen: an old switch for all dramas at once
    return {
      settings: { ...rest, commentsOpen: rest.commentsOpen !== false }, visitors: visitorBase + (visits?.n ?? 0),
      years: years.map(strip).filter((y) => y.published).sort((a, b) => b.year - a.year),
      shows: shows.map(strip).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      pages: Object.fromEntries(pages.map((p) => [p.sk, strip(p)])),
      team: team.map(strip).sort((a, b) => a.order - b.order),
      photos: photos.map(strip).sort((a, b) => a.order - b.order), albums: albums.map((a) => ({ ...strip(a), type: albumType(a, photos) })).sort((a, b) => a.order - b.order), films: films.map(strip).sort((a, b) => b.order - a.order),
      likes: Object.fromEntries(likes.map((l) => [l.sk, { likes: l.likes ?? 0, comments: l.comments ?? 0 }])),
    };
  };

  /** A photo without an album, or whose album is gone, is shown under "All other". */
  const typeOf = (p) => (p.video || p.file || p.facebook ? 'videos' : 'photos');
  /** An album holds either photos or videos. One made before that choice existed is a video album only if nothing but videos is in it. */
  const albumType = (a, photos) => { if (a.type) return a.type; const inside = photos.filter((p) => p.album === a.id); return inside.length && inside.every((p) => typeOf(p) === 'videos') ? 'videos' : 'photos'; };
  const findAlbum = async (id) => { const a = await store.get('ALBUM', r.id(id)); if (!a) throw new Bad('That album is not there any more. Please refresh the page'); return { ...a, type: a.type ?? albumType(a, await store.list('PHOTO')) }; };
  /** A pasted link is either a YouTube or a Facebook video. */
  const videoLink = async (link) => {
    if (/facebook\.com|fb\.(watch|com)/i.test(link)) return { youtube: '', facebook: await facebookLink(link, get) };
    try { return { youtube: r.youtube(link), facebook: '' }; } catch { throw new Bad('That is not the link of a YouTube or Facebook video'); }
  };
  const albumFor = async (id, p) => { if (!id) return ''; const a = await findAlbum(id); if (a.year !== p.year) throw new Bad('That album belongs to another year'); if (a.type !== typeOf(p)) throw new Bad(a.type === 'videos' ? 'That album is for videos' : 'That album is for photos'); return a.id; };

  // A drama with a 2028 date starts the 2028 festival by itself.
  const readShow = async (body) => {
    const s = r.show(body, [...r.PRICE_TYPES, ...((await settings()).categories ?? []).map((c) => c.id)]);
    await store.put({ pk: 'YEAR', sk: s.year, year: s.year, editionBn: '', editionEn: '', aboutBn: '', aboutEn: '', published: true }, { onlyNew: true }); return s;
  };

  const superOnly = (user) => { if (!user.superadmin) throw new Bad('Only the super admin can do this', 403); };
  // Confirmed addresses that are no longer on our list are dropped: an unconfirmed one cannot be, so it may confirm after it was removed.
  const subscribers = async () => {
    const [ours, subs] = await Promise.all([store.list('NOTIFY'), notify.list()]); const keep = new Set(ours.map((x) => x.email));
    await Promise.all(subs.filter((x) => x.state === 'on' && !keep.has(x.email)).map((x) => notify.remove(x.id)));
    return { ours, subs: subs.filter((x) => keep.has(x.email)) };
  };
  const receivers = async () => { const { ours, subs } = await subscribers(); return ours.map(({ email }) => ({ email, state: ['on', 'waiting'].find((k) => subs.some((x) => x.email === email && x.state === k)) ?? 'stopped' })); };
  const whenBn = (show) => {
    const bn = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]); const [, y, mo, d, h, mi] = show.startsAt.match(/^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/).map(Number);
    const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 17 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
    return bn(`${d} ${['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'][mo - 1]} ${y}, ${part} ${h % 12 || 12}টা${mi ? ` ${String(mi).padStart(2, '0')}` : ''}`);
  };
  /** An email to everyone the super admin chose. True if there was anybody to send it to. */
  const toAdmins = async (subject, body) => {
    if (!(await store.list('NOTIFY')).length || !(await subscribers()).subs.some((x) => x.state === 'on')) return false;
    const test = config.environment === 'test' ? '[TEST] ' : ''; await notify.send(test + subject, test + body); return true;
  };
  /** What an organiser sends to a visitor. It never mentions a seat number. */
  const forVisitor = (q, show, home) => {
    if (!show) return `নমস্কার ${q.name}। শ্যামপুর নাট্য উৎসব থেকে বলছি।`;
    const what = q.status === 'confirmed' ? `"${show.titleBn}" নাটকের জন্য আপনার টিকিট নিশ্চিত হয়েছে।` : `"${show.titleBn}" নাটকের টিকিটের জন্য আপনার অনুরোধ আমরা পেয়েছি। আয়োজকরা আপনার সঙ্গে যোগাযোগ করবেন।`;
    return `নমস্কার ${q.name}।\n\n${what}\n\nকবে: ${whenBn(show)}\nকোথায়: ${show.venueBn || home?.venueBn || ''}\n\nআসতে না পারলে দয়া করে ফোনে জানাবেন।\nশ্যামপুর নাট্য উৎসব`;
  };
  const tell = async (show, q) => {
    await toAdmins(`টিকিটের অনুরোধ: ${show.titleBn.slice(0, 60)}`, `নমস্কার,

শ্যামপুর নাট্য উৎসবের ওয়েবসাইট থেকে একটি নতুন টিকিটের অনুরোধ এসেছে।

নাটক: ${show.titleBn}
কবে: ${whenBn(show)}

নাম: ${q.name}
ফোন: ${q.phone}
ইমেল: ${q.email || 'লেখেননি'}
এলাকা: ${q.area || 'লেখেননি'}

এবার কী করবেন
১. এই নম্বরে ফোন করে কথা বলুন।
২. ওয়েবসাইটের অ্যাডমিন পাতায় "Ticket requests" খুলে Confirmed বেছে Submit করুন।

এই ইমেলের উত্তর দিলে কেউ পাবেন না।
শ্যামপুর নাট্য উৎসব`);
  };
  // Until the festival has its own sending address, an automatic email can only go to the admins, not to the visitor.
  const tellConfirmed = (show, q, message) => toAdmins(`টিকিট নিশ্চিত: ${show.titleBn.slice(0, 60)}`, `নমস্কার,

নিচের টিকিটটি নিশ্চিত করা হয়েছে (${q.by})।

নাম: ${q.name}
ফোন: ${q.phone}
ইমেল: ${q.email || 'লেখেননি'}

দর্শককে WhatsApp, SMS বা ইমেলে এই বার্তাটি পাঠান। অ্যাডমিন পাতায় এক চাপেই পাঠানো যায়।

----------
${message}
----------

এই ইমেলের উত্তর দিলে কেউ পাবেন না।`);

  const routes = {
    'GET /config': async () => ({ environment: config.environment, authUrl: config.authUrl, clientId: config.clientId }),
    'GET /site': site,
    'POST /visit': async ({ ip }) => { await limit(ip, 'visit', 5).then(() => store.add('COUNT', 'visits', 'n', 1), () => {}); return { ok: true }; },

    'POST /requests': async ({ body, ip, user }) => {
      if (body.website) return { ok: true }; // hidden field that only robots fill in
      const item = { name: r.text(body.name, 80, 'name', true), phone: r.phone(body.phone), email: body.email ? r.email(body.email) : '', area: r.text(body.area, 120, 'area') };
      const show = await store.get('SHOW', r.id(body.show));
      if (!show) throw new Bad('Not found', 404);
      if (Date.parse(show.startsAt) + r.GRACE <= now()) throw new Bad('started', 409);
      if (show.closed) throw new Bad('closed', 409);
      await limit(ip, 'form', 40);
      const at = new Date(now()).toISOString(); const id = `${at.replace(/\D/g, '')}-${randomUUID().slice(0, 8)}`;
      await store.put({ pk: 'REQUEST', sk: id, id, at, ...item, show: show.id, status: 'new', ...(user && { user: user.id }), ttl: Math.floor(Date.parse(show.startsAt) / 1000) + 182 * 86400 });
      await tell(show, item).catch((e) => console.error('ticket email failed', e.name)); // the request is saved either way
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
      return { name: user.name, email: user.email, admin: user.admin, superadmin: !!user.superadmin, likes: likes.map((l) => l.sk),
        requests: requests.filter((q) => q.user === user.id).reverse().map(({ id, at, show, name, phone, area, status }) => ({ id, at, show, name, phone, area, status })),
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
    'GET /admin/me': async ({ user }) => user,
    'GET /admin/test-site': async () => ({ on: testSite ? await testSite.get() : null }), // asks AWS, so it is slow and on its own
    'GET /admin/years': async () => (await store.list('YEAR')).map(strip).sort((a, b) => b.year - a.year),
    'PUT /admin/settings': async ({ body }) => {
      const s = await settings();
      for (const k of ['bookingOpen', 'commentsOpen', 'checkComments']) if (typeof body[k] === 'boolean') s[k] = body[k];
      if (s.bookingOpen) throw new Bad('Online payment is not built yet. It comes next season.');
      await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s;
    },
    'POST /admin/posts': async ({ body }) => {
      const s = await settings(); const post = { nameBn: r.text(body.nameBn, 60, 'Post (Bangla)', true), nameEn: r.text(body.nameEn, 60, 'Post (English)', true) };
      if (s.posts.length >= 60) throw new Bad('Too many posts');
      s.posts.push({ id: `post-${randomUUID().slice(0, 8)}`, ...post }); await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s;
    },
    // The icons appear on every page as soon as a link is saved; an empty box takes that icon away.
    'PUT /admin/social': async ({ body }) => { const s = await settings(); s.social = { facebook: r.social('facebook', body.facebook), youtube: r.social('youtube', body.youtube) }; await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s.social; },
    // Organisers' mobiles. After asking for a ticket, a visitor can send WhatsApp or SMS to them, so everyone can see these.
    'POST /admin/phones': async ({ body }) => {
      const s = await settings(); const p = { name: r.text(body.name, 60, 'Name', true), phone: r.phone(body.phone) }; const others = (s.phones ?? []).filter((x) => x.phone !== p.phone);
      if (others.length >= 5) throw new Bad('Five numbers at most'); s.phones = [...others, p]; await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s.phones;
    },
    'POST /admin/phones/remove': async ({ body }) => { const s = await settings(); s.phones = (s.phones ?? []).filter((x) => x.phone !== body.phone); await store.put({ pk: 'SETTINGS', sk: 'main', ...s }); return s.phones; },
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
      const y = { ...strip(await store.get('YEAR', r.year(id)) ?? {}), year: r.year(id), editionBn: r.text(body.editionBn, 80, 'Which year (Bangla)'), editionEn: r.text(body.editionEn, 80, 'Which year (English)'), aboutBn: r.text(body.aboutBn, 2000, 'About (Bangla)'), aboutEn: r.text(body.aboutEn, 2000, 'About (English)'), published: body.published !== false };
      await store.put({ pk: 'YEAR', sk: y.year, ...y }); return y;
    },
    'PUT /admin/years/:id/sponsor': async ({ id, body }) => {
      const y = await store.get('YEAR', r.year(id)); if (!y) throw new Bad('Not found', 404);
      Object.assign(y, { sponsorBn: r.text(body.sponsorBn, 200, 'Name (Bangla)'), sponsorEn: r.text(body.sponsorEn, 200, 'Name (English)'), sponsorAddressBn: r.text(body.sponsorAddressBn, 300, 'Address (Bangla)'), sponsorAddressEn: r.text(body.sponsorAddressEn, 300, 'Address (English)'), sponsorLogo: r.image(body.sponsorLogo) });
      await store.put(y); return strip(y);
    },
    'PUT /admin/years/:id/song': async ({ id, body }) => { // an empty one takes the song away
      const y = await store.get('YEAR', r.year(id)); if (!y) throw new Bad('Not found', 404); const old = y.song; y.song = r.songFile(body.song);
      await store.put(y); if (old !== y.song && old?.startsWith('/media/')) await media.remove(old); return strip(y);
    },
    'POST /admin/shows': async ({ body }) => {
      const s = await readShow(body);
      let id = slug(s.titleEn) || 'show'; 
      if (!(await store.put({ pk: 'SHOW', sk: id, id, ...s }, { onlyNew: true }))) { id = `${id}-${randomUUID().slice(0, 6)}`; await store.put({ pk: 'SHOW', sk: id, id, ...s }); }
      return { id, ...s };
    },
    'PUT /admin/shows/:id': async ({ id, body }) => {
      const old = await store.get('SHOW', r.id(id)); if (!old) throw new Bad('Not found', 404);
      const s = { id, ...(await readShow(body)), ...(old.closed && { closed: true }) }; await store.put({ pk: 'SHOW', sk: id, ...s }); return s;
    },
    'DELETE /admin/shows/:id': async ({ id }) => { await store.del('SHOW', r.id(id)); return { ok: true }; },

    'POST /admin/photos': async ({ body }) => {
      const id = randomUUID(); const src = r.image(body.src); const { youtube: video, facebook } = await videoLink(r.text(body.video, 500, 'Link')); const file = r.videoFile(body.file); // src is the still picture of a video, or the photo itself
      if (video || facebook ? src || file : !src) throw new Bad('Add a photo, a video or a link');
      const year = r.year(body.year); const p = { id, year, album: await albumFor(body.album, { year, video, file, facebook }), src, video, ...(file && { file }), ...(facebook && { facebook }), captionBn: r.text(body.captionBn, 2000, 'Description (Bangla)'), captionEn: r.text(body.captionEn, 2000, 'Description (English)'), order: now() };
      await store.put({ pk: 'PHOTO', sk: id, ...p }); return p;
    },
    'PUT /admin/photos/:id': async ({ id, body }) => {
      const p = await store.get('PHOTO', r.id(id)); if (!p) throw new Bad('Not found', 404);
      p.captionBn = r.text(body.captionBn, 2000, 'Description (Bangla)'); p.captionEn = r.text(body.captionEn, 2000, 'Description (English)');
      if ('album' in body) p.album = await albumFor(body.album, p); const old = p.src; if (p.facebook && 'src' in body) p.src = r.image(body.src); // Facebook gives no picture, so admins can choose one
      await store.put(p); if (old && old !== p.src && old.startsWith('/media/')) await media.remove(old); return strip(p);
    },
    'POST /admin/photos/move': async ({ body }) => {
      if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 1000) throw new Bad('Tick the photos or videos first'); const ids = [...new Set(body.ids.map(r.id))]; let moved = 0;
      const album = body.album ? await findAlbum(body.album) : null;
      for (let i = 0; i < ids.length; i += 25) await Promise.all(ids.slice(i, i + 25).map(async (id) => { const p = await store.get('PHOTO', id); if (p && (!album || (album.year === p.year && album.type === typeOf(p)))) { p.album = album?.id ?? ''; await store.put(p); moved++; } }));
      return { moved };
    },
    'PUT /admin/albums/:id': async ({ id, body }) => {
      const old = id === 'new' ? null : await findAlbum(id);
      const a = { id: old?.id ?? randomUUID(), year: old?.year ?? r.year(body.year), type: old?.type ?? r.oneOf(body.type, ['photos', 'videos'], 'Type of album'), ...r.album(body), order: old?.order ?? now() }; await store.put({ pk: 'ALBUM', sk: a.id, ...a }); return a;
    },
    'DELETE /admin/albums/:id': async ({ id }) => { await store.del('ALBUM', r.id(id)); return { ok: true }; }, // only the album; its photos go to "All other"

    'PUT /admin/films/:id': async ({ id, body }) => {
      const old = id === 'new' ? null : await store.get('FILM', r.id(id)); if (id !== 'new' && !old) throw new Bad('Not found', 404);
      const f = { id: old?.id ?? randomUUID(), titleBn: r.text(body.titleBn, 120, 'Title (Bangla)'), titleEn: r.text(body.titleEn, 120, 'Title (English)'), noteBn: r.text(body.noteBn, 4000, 'Description (Bangla)'), noteEn: r.text(body.noteEn, 4000, 'Description (English)'), youtube: '', facebook: '', file: r.videoFile(body.file), cover: r.image(body.cover), order: old?.order ?? now() };
      if (!f.titleBn && !f.titleEn) throw new Bad('Please type a title'); const link = r.text(body.link, 500, 'Link');
      if (link && f.file) throw new Bad('Use either a link or an uploaded video, not both'); if (!link && !f.file) throw new Bad('Add a YouTube link, a Facebook link or a video');
      if (link) Object.assign(f, await videoLink(link));
      await store.put({ pk: 'FILM', sk: f.id, ...f }); for (const k of ['file', 'cover']) if (old?.[k] !== f[k] && old?.[k]?.startsWith('/media/')) await media.remove(old[k]); return f;
    },
    'DELETE /admin/films/:id': async ({ id }) => { const f = await store.get('FILM', r.id(id)); await store.del('FILM', id); for (const x of [f?.file, f?.cover]) if (x?.startsWith('/media/')) await media.remove(x); return { ok: true }; },
    'DELETE /admin/photos/:id': async ({ id }) => {
      const p = await store.get('PHOTO', r.id(id)); await store.del('PHOTO', id); for (const x of [p?.src, p?.file]) if (x?.startsWith('/media/')) await media.remove(x); return { ok: true };
    },

    'PUT /admin/team/:id': async ({ id, body }) => {
      const s = await settings(); const old = id === 'new' ? null : await store.get('TEAM', r.id(id));
      if (id !== 'new' && !old) throw new Bad('Not found', 404);
      const m = { id: old?.id ?? randomUUID(), nameBn: r.text(body.nameBn, 80, 'Name (Bangla)', true), nameEn: r.text(body.nameEn, 80, 'Name (English)', true),
        post: r.oneOf(body.post, s.posts.map((p) => p.id), 'Post'), photo: r.image(body.photo), ...r.reach(body), order: old?.order ?? now() };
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

    // A video is too big to come through here, so the browser gets a one-time address and sends it straight to the bucket.
    'POST /admin/upload/video': async ({ body }) => {
      const type = r.oneOf(body.type, ['video/mp4', 'video/webm'], 'Video type'); const size = r.int(body.size, body.film === true ? r.MAX_FILM : r.MAX_VIDEO, 'Video size'); if (!size) throw new Bad('Video is empty');
      const key = `media/${randomUUID()}.${type.slice(6)}`; return { file: `/${key}`, url: await media.place(key, type, size) };
    },

    'POST /admin/upload/song': async ({ body }) => {
      const type = r.oneOf(body.type, Object.keys(r.SONG_TYPES), 'Song type'); const size = r.int(body.size, r.MAX_SONG, 'Song size'); if (!size) throw new Bad('Song is empty');
      const key = `media/${randomUUID()}.${r.SONG_TYPES[type]}`; return { file: `/${key}`, url: await media.place(key, type, size) };
    },

    'GET /admin/requests': async () => {
      const [all, shows, home] = await Promise.all([store.list('REQUEST'), store.list('SHOW'), store.get('PAGE', 'home')]);
      return all.reverse().map((q) => ({ ...strip(q), message: forVisitor(q, shows.find((x) => x.id === q.show), home) }));
    },
    'PUT /admin/requests/:id': async ({ id, body, user }) => {
      const q = await store.get('REQUEST', r.id(id)); if (!q) throw new Bad('Not found', 404);
      // A button that opens WhatsApp, SMS or email was pressed. Whether the message was really sent is known only to that phone.
      if (body.told !== undefined) { q.told = { ...q.told, [r.oneOf(body.told, ['whatsapp', 'sms', 'email'], 'Way')]: new Date(now()).toISOString() }; await store.put(q); return strip(q); }
      const before = q.status; q.status = r.oneOf(body.status, r.REQUEST_STATUS, 'Status'); q.by = user.email; if (q.status !== before) q.told = {}; await store.put(q);
      const show = await store.get('SHOW', q.show); const message = forVisitor(q, show, await store.get('PAGE', 'home'));
      const mailed = q.status === 'confirmed' && before !== 'confirmed' && !!show && await tellConfirmed(show, q, message).catch((e) => { console.error('confirmation email failed', e.name); return false; });
      return { ...strip(q), message, mailed };
    },
    'DELETE /admin/requests/:id': async ({ id }) => { await store.del('REQUEST', r.id(id)); return { ok: true }; }, // someone phoned to say they are not coming
    'GET /admin/offers': async () => (await store.list('OFFER')).reverse().map(strip),
    'PUT /admin/offers/:id': async ({ id, body, user }) => {
      const o = await store.get('OFFER', r.id(id)); if (!o) throw new Bad('Not found', 404);
      o.status = r.oneOf(body.status, ['new', 'called'], 'Status'); o.by = user.email; await store.put(o); return strip(o);
    },

    'PUT /admin/shows/:id/requests': async ({ id, body }) => {
      const s = await store.get('SHOW', r.id(id)); if (!s) throw new Bad('Not found', 404);
      if (typeof body.open !== 'boolean') throw new Bad('open must be true or false');
      s.closed = !body.open; await store.put(s); return strip(s);
    },
    // Who gets an email for every ticket request. Amazon SNS asks each person to confirm first.
    'GET /admin/notify': async ({ user }) => { superOnly(user); return receivers(); },
    'POST /admin/notify': async ({ body, user }) => {
      superOnly(user); const email = r.email(body.email); const all = await receivers();
      if (all.length >= 10 && !all.some((x) => x.email === email)) throw new Bad('Ten addresses at most');
      await store.put({ pk: 'NOTIFY', sk: email, email }); if (all.find((x) => x.email === email)?.state !== 'on') await notify.add(email); return { ok: true };
    },
    'POST /admin/notify/confirm': async ({ body, user }) => {
      superOnly(user); const token = String(body.link ?? '').match(/[?&]Token=([0-9a-f]{40,512})(&|$)/i)?.[1]; if (!token) throw new Bad('Paste the whole “Confirm subscription” link from the email');
      try { await notify.confirm(token); } catch { throw new Bad('AWS did not accept that link. Add the address again and use the newest email.'); } return { ok: true };
    },
    'POST /admin/notify/remove': async ({ body, user }) => { superOnly(user); await store.del('NOTIFY', r.email(body.email)); await subscribers(); return { ok: true }; },
    'GET /admin/people': () => people.list(),
    'POST /admin/people': async ({ body, user }) => {
      if (!user.superadmin) throw new Bad('Only the super admin can do this', 403);
      const email = r.email(body.email);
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

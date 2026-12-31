// Checks on everything that comes in. Unknown fields are dropped.
export class Bad extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

export const PRICE_TYPES = ['general', 'adult', 'kids', 'senior', 'student', 'guardian', 'family', 'family-2-2', 'family-2-3', 'family-3-2', 'family-4-2', 'family-4-4'];
/** Ticket requests for a drama stay open this long after it starts. site/lib.js has the same number. */
export const GRACE = 15 * 60_000;
export const REQUEST_STATUS = ['new', 'called', 'confirmed'];
export const OFFER_KINDS = ['sponsor', 'donate', 'volunteer'];

const both = (...names) => names.flatMap((n) => [`${n}Bn`, `${n}En`]);
export const PAGE_FIELDS = {
  home: both('venue'),
  contact: ['phone', 'whatsapp', 'email', ...both('hours')],
  support: both('sponsor', 'donate', 'volunteer'),
  about: ['image', ...both('story')],
  vision: ['image', ...both('line', 'more')],
  privacy: both('body'),
  terms: both('body'),
  etiquette: both('body'),
};

export const text = (v, max, name, required = false) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
  if (required && !s) throw new Bad(`${name} is required`);
  if (s.length > max) throw new Bad(`${name} is too long`);
  return s;
};
export const int = (v, max, name) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new Bad(`${name} must be a whole number`);
  return n;
};
export const oneOf = (v, list, name) => { if (!list.includes(v)) throw new Bad(`${name} is not valid`); return v; };
export const year = (v) => { if (!/^20\d\d$/.test(String(v))) throw new Bad('Year is not valid'); return String(v); };
export const id = (v) => { if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(String(v))) throw new Bad('Not found', 404); return String(v); };

/** What people can like and comment on: a play, a gallery photo or a festival year. */
export const target = (v) => {
  const m = String(v ?? '').match(/^(show|photo|year)-([a-z0-9][a-z0-9-]{0,79})$/); if (!m) throw new Bad('Not found', 404);
  return { key: m[0], pk: m[1].toUpperCase(), sk: m[2] };
};
/** Who likes or comments: a login, or the random number that the website keeps on a visitor's device. */
export const person = (user, b) => {
  if (user) return user.id; if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(b.guest))) throw new Bad('Please reload the page and try again');
  return `guest:${b.guest}`;
};
export const email = (v) => { const e = text(v, 200, 'Email', true).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Bad('Email is not valid'); return e; };
/** Indian mobile number; accepts Bangla digits, spaces and +91. */
export const phone = (v) => {
  const s = String(v ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[\s()-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(s)) throw new Bad('phone');
  return s;
};
/** How to reach a team member. Each one may be left empty, and everyone can see those that are filled in. */
export const reach = (b) => {
  const mobile = (v, name) => { if (!text(v, 40, name)) return ''; try { return phone(v); } catch { throw new Bad(`${name}: type a 10-digit Indian mobile number`); } };
  return { phone: mobile(b.phone, 'Phone number'), whatsapp: mobile(b.whatsapp, 'WhatsApp number'), email: text(b.email, 200, 'Email') && email(b.email), facebook: social('facebook', b.facebook), youtube: social('youtube', b.youtube) };
};
/** Only files we host ourselves. */
export const image = (v) => {
  const s = text(v, 200, 'Image');
  if (s && !/^\/(media|assets)\/[\w./-]+$/.test(s)) throw new Bad('Image is not valid');
  return s;
};
/** A video file that an admin uploaded. */
export const MAX_VIDEO = 200 * 1024 * 1024;
export const MAX_FILM = 2 * 1024 * 1024 * 1024; // a recorded play in Our Collections
export const videoFile = (v) => { const s = text(v, 200, 'Video'); if (s && !/^\/media\/[0-9a-f-]{36}\.(mp4|webm)$/.test(s)) throw new Bad('Video is not valid'); return s; };
/** A theme song: one that an admin uploaded, or the first one, which comes with the website. */
export const MAX_SONG = 20 * 1024 * 1024; export const SONG_TYPES = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav' };
export const songFile = (v) => { const s = text(v, 200, 'Song'); if (s && !/^\/media\/[0-9a-f-]{36}\.(mp3|m4a|wav)$/.test(s)) throw new Bad('Song is not valid'); return s; };
/** Any usual YouTube link becomes its 11-character id. */
export const youtube = (v) => {
  const s = text(v, 300, 'YouTube link');
  if (!s) return '';
  const m = s.match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?:[?&#/].*)?$/) || s.match(/^([\w-]{11})$/);
  if (!m) throw new Bad('That is not a YouTube link');
  return m[1];
};
/** An album in the gallery. One of the two names is enough; the website then shows that one in both languages. */
export const album = (b) => {
  const a = { nameBn: text(b.nameBn, 80, 'Album name (Bangla)'), nameEn: text(b.nameEn, 80, 'Album name (English)') }; if (!a.nameBn && !a.nameEn) throw new Bad('Please type a name for the album'); return a;
};
/** A public Facebook video or reel, written the way Facebook's own player wants it. Short links ({ short }) must be followed first. */
export const facebookVideo = (v) => {
  let u; try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { return null; } if (u.port || u.username) return null;
  const host = u.hostname.replace(/^(www|m|web|mbasic)\./, ''); const at = u.pathname.replace(/\/+$/, '');
  if (host === 'fb.watch' && /^\/[\w-]+$/.test(at)) return { short: `https://fb.watch${at}/` }; if (host !== 'facebook.com') return null;
  if (/^\/share\/([vr]\/)?[\w-]+$/.test(at)) return { short: `https://www.facebook.com${at}/` };
  const id = /^\/(watch|watch\/live|video\.php)$/.test(at) ? u.searchParams.get('v') : null; if (/^\d+$/.test(id ?? '')) return { url: `https://www.facebook.com/watch/?v=${id}` };
  const reel = at.match(/^\/reel\/(\d+)$/); if (reel) return { url: `https://www.facebook.com/reel/${reel[1]}` };
  const m = at.match(/^\/([\w.-]+)\/videos\/(?:[^/]+\/)?(\d+)$/); return m ? { url: `https://www.facebook.com/${m[1]}/videos/${m[2]}/` } : null;
};
/** The festival's own Facebook page or YouTube channel. Tracking bits at the end of a copied link are dropped. */
const SOCIAL = { facebook: ['Facebook', /^((www|m|web)\.)?(facebook\.com|fb\.com|fb\.me)$/], youtube: ['YouTube', /^((www|m)\.)?youtube\.com$/] };
export const social = (kind, v) => {
  const [name, hosts] = SOCIAL[kind]; const s = text(v, 300, `${name} link`); if (!s) return '';
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { throw new Bad(`That is not a ${name} link`); }
  if (kind === 'youtube' && (/^\/(watch|shorts|live|embed|playlist)\b/.test(u.pathname) || u.hostname === 'youtu.be')) throw new Bad('That is one video. Use the link of the YouTube channel');
  if (!hosts.test(u.hostname) || u.port || u.username || u.pathname === '/') throw new Bad(`That is not a ${name} page link`);
  const id = kind === 'facebook' && u.pathname === '/profile.php' ? u.searchParams.get('id') : null; if (u.pathname === '/profile.php' && !/^\d+$/.test(id ?? '')) throw new Bad(`That is not a ${name} page link`);
  return `https://${/^(m|web)\./.test(u.hostname) ? u.hostname.replace(/^(m|web)\./, 'www.') : u.hostname}${u.pathname}${id ? `?id=${id}` : ''}`;
};
export const startsAt = (v) => {
  const s = String(v ?? '');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:00)?(\+05:30)?$/.test(s)) throw new Bad('Date and time is not valid');
  const full = `${s.slice(0, 16)}:00+05:30`;
  if (Number.isNaN(Date.parse(full))) throw new Bad('Date and time is not valid');
  return full;
};
/** The festival year is the year of the date. `types` are the ticket categories that exist now. */
export const show = (b, types = PRICE_TYPES) => ({
  year: startsAt(b.startsAt).slice(0, 4), titleBn: text(b.titleBn, 120, 'Drama name (Bangla)', true), titleEn: text(b.titleEn, 120, 'Drama name (English)', true),
  groupBn: text(b.groupBn, 120, 'Group (Bangla)'), groupEn: text(b.groupEn, 120, 'Group (English)'), startsAt: startsAt(b.startsAt),
  writerBn: text(b.writerBn, 120, 'Writer (Bangla)'), writerEn: text(b.writerEn, 120, 'Writer (English)'), directorBn: text(b.directorBn, 120, 'Director (Bangla)'), directorEn: text(b.directorEn, 120, 'Director (English)'),
  // anyone else: a post and a name, each in at least one language
  crew: (Array.isArray(b.crew) ? b.crew : []).slice(0, 40).map((c) => {
    const p = Object.fromEntries(both('post', 'name').map((k) => [k, text(c?.[k], 120, 'Post or name')]));
    if ((p.postBn || p.postEn) && (p.nameBn || p.nameEn)) return p; throw new Bad('Each extra person needs a post and a name');
  }),
  venueBn: text(b.venueBn, 200, 'Venue (Bangla)'), venueEn: text(b.venueEn, 200, 'Venue (English)'),
  noteBn: text(b.noteBn, 600, 'Note (Bangla)'), noteEn: text(b.noteEn, 600, 'Note (English)'), poster: image(b.poster), trailer: youtube(b.trailer),
  prices: (Array.isArray(b.prices) ? b.prices : []).slice(0, 20).map((p) => ({
    type: oneOf(p.type, types, 'Ticket category'), price: int(p.price, 100000, 'Price'), seats: int(p.seats || 0, 100000, 'Seats') })),
});
export const page = (name, b) => {
  const fields = Object.hasOwn(PAGE_FIELDS, name) ? PAGE_FIELDS[name] : null;
  if (!fields) throw new Bad('Not found', 404);
  return Object.fromEntries(fields.map((f) => [f, f === 'image' ? image(b[f]) : text(b[f], f.startsWith('body') ? 20000 : 4000, f)]));
};

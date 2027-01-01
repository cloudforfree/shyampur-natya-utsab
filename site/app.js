import { $, api, auth, dates, day, html, lang, loginError, mem, num, raw, say, setConfig, started, t, time, toast } from './lib.js';

const app = { data: null, config: null, me: null }; export { app };
const page = $('#page');
const arrow = raw('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
const bars = raw('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>');
const play = raw('<span class="play"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg></span>');
const heart = raw('<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 2.2c0 3.2-2 6.7-9 11.7z"/></svg>');
const face = raw('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/></svg>');
const palette = raw('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><g fill="currentColor" stroke="none"><circle cx="7.5" cy="11.5" r="1.4"/><circle cx="10.5" cy="7.5" r="1.4"/><circle cx="15.2" cy="8" r="1.4"/></g></svg>');
// Colours are kept on the device, so they need no login. The names match [data-look] in styles.css.
const LOOKS = () => [['night', t('নীল রাত', 'Night blue')], ['gold', t('মঞ্চের সোনা', 'Stage gold')], ['curtain', t('লাল পর্দা', 'Red curtain')], ['peacock', t('ময়ূরকণ্ঠী', 'Peacock')], ['forest', t('সবুজ বাংলা', 'Bengal green')], ['terracotta', t('পোড়ামাটি', 'Terracotta')],
  ['plum', t('রাজবেগুনি', 'Royal purple')], ['lotus', t('পদ্ম গোলাপি', 'Lotus pink')], ['marigold', t('কালো গাঁদা', 'Marigold black')], ['moon', t('জ্যোৎস্না', 'Moonlight')], ['sky', t('শরতের আকাশ', 'Autumn sky')], ['emerald', t('পান্না ও সোনা', 'Emerald and gold')]];
const isLight = () => document.documentElement.dataset.mode === 'light';
const lookNow = () => LOOKS().find(([k]) => k === document.documentElement.dataset.look)?.[0] ?? 'night';
const setLook = (look, mode) => {
  const d = document.documentElement.dataset; d.look = look; if (mode === 'light') d.mode = 'light'; else delete d.mode;
  mem.set('look', look); mem.set('mode', mode === 'light' ? 'light' : null); paintBar();
  document.querySelectorAll('[data-setlook]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setlook === look))); document.querySelectorAll('[data-setmode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.setmode === 'light') === isLight())));
};
const looks = () => html`<div class="looks"><button class="btn line sm" data-open="looks" aria-expanded="false" aria-label="${t('রং বদলান', 'Change colours')}">${palette}</button><div class="sheet" hidden><div class="choose">${[['dark', t('গাঢ়', 'Dark')], ['light', t('হালকা', 'Light')]].map(([k, l]) => html`<button class="btn line sm" data-setmode="${k}" aria-pressed="${String((k === 'light') === isLight())}">${l}</button>`)}</div><div class="six">${LOOKS().map(([k, l]) => html`<button data-setlook="${k}" aria-pressed="${String(k === lookNow())}"><i data-look="${k}"></i>${l}</button>`)}</div></div></div>`;
const paintBar = () => { $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); };
// The same place shows Log in / Sign up, My account, or Admin area, depending on who is here.
const door = () => (!app.me ? ['/login', t('লগইন / সাইন আপ', 'Log in / Sign up')] : app.me.admin ? ['/admin', t('অ্যাডমিন পাতা', 'Admin area')] : ['/account', t('আমার অ্যাকাউন্ট', 'My account')]);
const soon = () => html`<p class="notice">${t('শীঘ্রই আসছে।', 'Coming soon.')}</p>`;
const brand = () => t('শ্যামপুর নাট্য উৎসব', 'Shyampur Natya Utsab');

/* ---- menu: on a phone Home, Archive, Tickets; on wider screens whatever fits; the rest goes in the ☰ ---- */
const MENU = () => [
  { to: '/', label: t('হোম', 'Home') }, { to: '/archive', label: t('নাট্যপঞ্জি', 'Archive'), years: true }, { to: '/tickets', label: t('টিকিট', 'Tickets'), links: [['/tickets', t('টিকিট বুক করুন', 'Book ticket')], ['/etiquette', t('হলের নিয়ম', 'Hall etiquette')]] },
  { to: '/gallery', label: t('গ্যালারি', 'Gallery'), years: true }, { to: '/collections', label: t('আমাদের সংগ্রহ', 'Our Collections') }, { to: '/journey', label: t('পথচলা', 'Journey') }, { to: '/vision', label: t('ভাবনা', 'Vision') },
  { to: '/team', label: t('আমাদের দল', 'Our team') }, { to: '/support', label: t('সহায়তা', 'Support') }, { to: '/contact', label: t('যোগাযোগ', 'Contact us') }];
const isHere = (to) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));
const under = (m) => m.links ?? (m.years && app.data.years.map((y) => [`${m.to}/${y.year}`, num(y.year)]));
const item = (m, i) => html`<div class="item">${under(m)
  ? html`<button class="pill ${(isHere(m.to) || m.links?.some(([to]) => isHere(to))) && 'here'}" data-open="${i}" aria-expanded="false">${m.label}${arrow}</button><div class="drop" hidden>${under(m).map(([to, l]) => html`<a href="${to}" ${location.pathname === to ? raw('aria-current="page"') : ''}>${l}</a>`)}</div>`
  : html`<a class="pill ${isHere(m.to) && 'here'}" href="${m.to}" ${isHere(m.to) ? raw('aria-current="page"') : ''}>${m.label}</a>`}</div>`;

const header = () => {
  $('#top').innerHTML = html`<div class="bar"><div class="brandrow"><a class="brand" href="/">${brand()}</a><div class="row tools">${app.data && html`<a class="btn line sm door" href="${door()[0]}" aria-label="${door()[1]}">${face}<span>${door()[1]}</span></a>`}${looks()}<button class="btn line sm" data-lang>${t('EN', 'বাংলা')}</button></div></div>${app.data && html`<nav class="menu" aria-label="${t('মেনু', 'Menu')}"></nav>`}</div>`;
  fit();
};
let shown = '';
const fit = (force = true) => {
  const nav = $('nav.menu'); if (!nav) return; const menu = MENU(); let n = 3;
  if (innerWidth >= 600) {
    const ruler = document.createElement('div'); ruler.className = 'measure'; ruler.innerHTML = html`${menu.map(item)}`; nav.append(ruler);
    const w = [...ruler.children].map((c) => Math.ceil(c.getBoundingClientRect().width)); ruler.remove();
    const need = (k) => w.slice(0, k).reduce((a, b) => a + b, 0) + 8 * (k - 1) + (k < menu.length ? 60 : 0);
    n = menu.length; while (n > 3 && need(n) > nav.clientWidth) n--;
  }
  const key = `${n}|${lang.now}|${location.pathname}`; if (!force && key === shown) return; shown = key;
  const rest = menu.slice(n);
  nav.innerHTML = html`${menu.slice(0, n).map(item)}${rest.length > 0 && html`<div class="item more"><button class="pill" data-open="more" aria-expanded="false" aria-label="${t('আরও মেনু', 'More menu')}">${bars}</button><div class="panel" hidden>${rest.map((m, i) => item(m, n + i))}</div></div>`}`;
};
const closeMenus = (except) => document.querySelectorAll('[data-open]').forEach((b) => { if (b !== except && !b.nextElementSibling.contains(except)) { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; } });
new ResizeObserver(() => fit(false)).observe($('#top')); document.fonts?.ready.then(() => fit(false));

/* Icons: Simple Icons (CC0). They show only when an admin has saved the link. */
const SOCIAL = { facebook: ['Facebook', '<path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/>'], youtube: ['YouTube', '<path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>'] };
const WHATSAPP = '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>';
const logo = (path, size = 22) => raw(`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`);
const icon = (to, label, path) => html`<a href="${to}" target="_blank" rel="noopener" aria-label="${label}">${logo(path)}</a>`;
const social = () => {
  const all = Object.entries(SOCIAL).filter(([k]) => app.data.settings.social?.[k]); if (!all.length) return '';
  return html`<div class="social">${all.map(([k, [name, path]]) => icon(app.data.settings.social[k], name, path))}</div>`;
};
/** A team member's phone, email and links: only those that were filled in. */
const reach = (m) => {
  const name = say(m, 'name'); const links = [m.whatsapp && icon(`https://wa.me/91${m.whatsapp}`, `WhatsApp: ${name}`, WHATSAPP), ...Object.entries(SOCIAL).map(([k, [label, path]]) => m[k] && icon(m[k], `${label}: ${name}`, path))].filter(Boolean);
  return html`${m.phone && html`<a class="to" href="tel:+91${m.phone}">${m.phone.slice(0, 5)} ${m.phone.slice(5)}</a>`}${m.email && html`<a class="to" href="mailto:${m.email}">${m.email}</a>`}${links.length > 0 && html`<div class="social">${links}</div>`}`;
};
/** Names stay on one line: a long one gets smaller letters, and only a very long one wraps. */
const fitNames = () => document.querySelectorAll('.team h3').forEach((h) => { h.style.cssText = 'white-space:nowrap'; for (let px = 19; px >= 13 && h.scrollWidth > h.clientWidth; px--) h.style.fontSize = `${px}px`; if (h.scrollWidth > h.clientWidth) h.style.cssText = ''; });
addEventListener('resize', fitNames); document.fonts?.addEventListener('loadingdone', fitNames);
/** The name on the home page is typed letter by letter, stays for a while, is wiped and typed again. The whole name keeps
    its place all the time, so nothing below it moves. A tap on it stops it. It waits while it is scrolled out of sight. */
let typed = 0;
const typeTitle = (fromFull) => {
  clearTimeout(typed); const h = $('[data-type]'); if (!h || !Intl.Segmenter || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const all = h.textContent; const letters = [...new Intl.Segmenter(lang.now, { granularity: 'grapheme' }).segment(all)].map((x) => x.segment); // whole Bangla letters, never half of one
  let n = fromFull ? letters.length : 0; let add = 1; h.setAttribute('aria-label', all); h.onclick = () => { clearTimeout(typed); h.textContent = all; };
  const step = () => {
    if (!h.isConnected) return; if (h.getBoundingClientRect().bottom < 0) { typed = setTimeout(step, 500); return; }
    h.innerHTML = html`<span aria-hidden="true">${letters.slice(0, n).join('')}<i class="caret"></i><span class="later">${letters.slice(n).join('')}</span></span>`;
    let wait = add > 0 ? (letters[n] === ' ' ? 170 : 95) : 40; if (n >= letters.length) { add = -1; wait = 5000; } else if (n === 0) { wait = add < 0 ? 600 : 95; add = 1; }
    n += add; typed = setTimeout(step, wait);
  };
  step();
};
/* The theme song of this year's festival. Browsers allow sound only after a tap, so there is a button on the home page.
   It goes on while visitors look at other pages, where a small button stops it. */
const song = document.createElement('audio'); song.id = 'song'; song.preload = 'none'; const mini = document.createElement('button'); mini.id = 'mini'; mini.className = 'btn sm'; mini.hidden = true; document.body.append(song, mini);
const songNow = () => app.data?.years.find((y) => y.year === current())?.song;
const paintSong = () => {
  const on = !song.paused; const face = on ? raw('<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>') : raw('<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>');
  const b = $('[data-song]'); if (b) b.innerHTML = html`${face}${on ? t('থিম সং থামান', 'Stop the theme song') : t('থিম সং শুনুন', 'Play the theme song')}`;
  mini.hidden = !on || location.pathname === '/'; mini.innerHTML = html`${face}${t('থামান', 'Stop')}`; mini.setAttribute('aria-label', t('থিম সং থামান', 'Stop the theme song'));
};
const stopSong = () => { song.pause(); if (song.src) song.currentTime = 0; };
const playSong = () => { const src = new URL(songNow(), location).href; if (song.src !== src) song.src = src; song.play().catch((e) => { if (e.name !== 'AbortError') toast(t('গানটি এখন চালানো যাচ্ছে না।', 'The song cannot be played right now.')); paintSong(); }); };
for (const x of ['play', 'pause', 'ended']) song.addEventListener(x, paintSong);
document.addEventListener('play', (e) => { if (e.target !== song) stopSong(); }, true); // a video in the gallery
const footer = () => {
  // Each festival year has its own "Powered by". Until this year's is saved, the last one stays.
  const h = app.data?.years.find((y) => y.year <= current() && y.sponsorBn !== undefined);
  $('#foot').innerHTML = html`${app.data && html`<nav class="tabs" aria-label="${t('আরও তথ্য', 'More information')}"><div>${[['/journey', t('আমাদের কথা', 'About us')], ['/contact', t('যোগাযোগ', 'Contact us')], ['/support', t('সহায়তা', 'Support')]].map(([to, l]) => html`<a href="${to}" ${isHere(to) ? raw('aria-current="page"') : ''}>${l}</a>`)}</div></nav>${social()}
  <div class="power">${say(h, 'sponsor') && html`<div class="who">${h.sponsorLogo && html`<img src="${h.sponsorLogo}" alt="">`}<div><div class="small dim">Powered by</div><div>${say(h, 'sponsor')}</div></div></div><div class="small dim">${say(h, 'sponsorAddress')}</div>`}
  <div class="row small"><a href="/privacy">${t('গোপনীয়তা নীতি', 'Privacy policy')}</a><a href="/terms">${t('শর্তাবলী', 'Terms and conditions')}</a></div><a class="small" href="${door()[0]}">${door()[1]}</a></div>`}`;
};

/* ---- pieces ---- */
const poster = (s) => (s.poster ? html`<img src="${s.poster}" alt="${t(`${say(s, 'title')} নাটকের পোস্টার`, `${say(s, 'title')} poster`)}" loading="lazy">` : html`<div class="noimg"></div>`);
const canAsk = (s) => !s.closed && !started(s);
// Also last festival's remaining dramas, once next year's are added.
const canAskNow = () => app.data.shows.filter((s) => app.data.years.some((y) => y.year === s.year) && canAsk(s));
const askButton = (s, cls) => canAsk(s) && html`<button class="btn ${cls}" data-askfor="${s.id}" aria-label="${t('টিকিট নিতে আগ্রহী', 'Request tickets')}: ${say(s, 'title')}">${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</button>`;
const card = (s) => html`<div class="show"><a href="/show/${s.id}">${poster(s)}<span class="t"><b translate="no">${say(s, 'title')}</b><span class="dim" translate="no">${say(s, 'group')}</span><span class="gold">${day(s.startsAt)}<br>${time(s.startsAt)}</span></span></a>${askButton(s, 'sm')}</div>`;
const isFilm = (p) => !!(p.video || p.file || p.facebook);
/** Photos first, then videos, each under its own heading. A part with nothing in it is left out. */
const short = (p) => say(p, 'caption').slice(0, 120);
const film = (p) => html`<video class="film" controls playsinline preload="none" poster="${p.src}" src="${p.file}" aria-label="${short(p) || t('উৎসবের ভিডিও', 'Festival video')}"></video>`;
/* The gallery: photo albums and video albums of a year. What is in no album, or in one that was removed, is in "All other". */
let kind = 'all'; const unfolded = {}; const PART = 24;
const albumsOf = (year, type) => {
  const list = app.data.photos.filter((p) => p.year === year && isFilm(p) === (type === 'videos')); const named = (app.data.albums ?? []).filter((a) => a.year === year && a.type === type);
  return [...named.map((a) => ({ id: a.id, type, name: say(a, 'name'), list: list.filter((p) => p.album === a.id) })), { id: `other-${type}`, type, name: t('অন্যান্য', 'All other'), list: list.filter((p) => !named.some((a) => a.id === p.album)) }];
};
const albumOf = (p) => albumsOf(p.year, isFilm(p) ? 'videos' : 'photos').find((a) => a.list.includes(p));
const still = (p) => p.src || (p.video ? `https://i.ytimg.com/vi/${p.video}/hqdefault.jpg` : '');
/** A Facebook video in the gallery: the same player as in Our Collections. */
const onFacebook = (p) => reel({ facebook: p.facebook, cover: p.src, titleBn: p.captionBn?.slice(0, 80) || 'Facebook ভিডিও', titleEn: p.captionEn?.slice(0, 80) || 'Facebook video' });
const kindPicker = () => html`<label class="field"><span>${t('কী দেখবেন', 'Show')}</span><select data-kind>${[['all', t('সব', 'All')], ['photos', t('ছবি', 'Photos')], ['videos', t('ভিডিও', 'Videos')]].map(([k, l]) => html`<option value="${k}" ${k === kind ? raw('selected') : ''}>${l}</option>`)}</select></label>`;
const howMany = (list) => { const v = list.filter(isFilm).length; const p = list.length - v; return [p && (lang.now === 'bn' ? `${num(p)}টি ছবি` : `${p} ${p === 1 ? 'photo' : 'photos'}`), v && (lang.now === 'bn' ? `${num(v)}টি ভিডিও` : `${v} ${v === 1 ? 'video' : 'videos'}`)].filter(Boolean).join(', '); };
/** A film in Our Collections. YouTube and Facebook load only when someone presses play, and play inside this page. */
const reel = (f) => {
  const title = say(f, 'title'); if (f.file) return html`<video class="film" controls playsinline preload="none" poster="${f.cover}" src="${f.file}" aria-label="${title}"></video>`;
  return html`<button class="video" ${f.youtube ? raw(`data-video="${f.youtube}"`) : html`data-fb="${f.facebook}"`} aria-label="${t('ভিডিও চালান', 'Play video')}: ${title}">${(f.cover || f.youtube) ? html`<img src="${f.cover || `https://i.ytimg.com/vi/${f.youtube}/hqdefault.jpg`}" alt="" loading="lazy">` : html`<span class="blank" translate="no">${title}</span>`}${play}</button>`;
};
const video = (id, title, cover) => html`<button class="video" data-video="${id}" aria-label="${t('ভিডিও চালান', 'Play video')}: ${title}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" data-cover="${cover ?? ''}">${play}</button>`;
const byDay = (shows) => Object.entries(Object.groupBy ? Object.groupBy(shows, (s) => s.startsAt.slice(0, 10)) : shows.reduce((o, s) => ({ ...o, [s.startsAt.slice(0, 10)]: [...(o[s.startsAt.slice(0, 10)] ?? []), s] }), {}));
const paras = (s) => s && html`<p class="soft pre">${s}</p>`;
const typeName = (id) => { const f = id.match(/^family-(\d)-(\d)$/); return f ? `${t('ফ্যামিলি', 'Family')} ${num(`${f[1]}+${f[2]}`)}` : TYPES()[id] ?? say(app.data.settings.categories?.find((c) => c.id === id), 'name'); };
const TYPES = () => ({ general: t('সাধারণ', 'General'), adult: t('প্রাপ্তবয়স্ক', 'Adult'), kids: t('ছোটরা', 'Kids'), senior: t('প্রবীণ নাগরিক', 'Senior'), family: t('ফ্যামিলি', 'Family'), student: t('ছাত্র-ছাত্রী', 'Student'), guardian: t('অভিভাবক', 'Guardian') });
// Text in which a line that starts with ## is a heading.
const long = (text) => text.split(/\n+(?=## )/).map((part) => { const m = part.match(/^## (.*)\n?([\s\S]*)$/); return m ? html`<section class="stack s"><h2>${m[1]}</h2>${paras(m[2].trim())}</section>` : paras(part); });
const hasRules = () => !!say(app.data.pages.etiquette, 'body');
const venueOf = (s) => say(s, 'venue') || say(app.data.pages.home, 'venue');
// The newest festival year that has a drama in it: "this year" moves on by itself when next year's first drama is added.
const current = () => app.data.years.find((y) => app.data.shows.some((s) => s.year === y.year))?.year ?? app.data.years[0]?.year;
const field = (label, input) => html`<label class="field"><span>${label}</span>${input}</label>`;
const trap = html`<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>`;
const contactFields = () => html`${field(t('নাম', 'Name'), html`<input name="name" required maxlength="80" autocomplete="name" placeholder="${t('আপনার নাম', 'Your name')}" value="${app.me?.name ?? ''}">`)}${field(t('ফোন নম্বর', 'Phone number'), html`<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" maxlength="20" value="${app.me?.requests[0]?.phone ?? ''}" placeholder="${t('১০ সংখ্যার মোবাইল নম্বর', '10-digit mobile number')}">`)}`;
const agree = () => html`<p class="small dim">${t('জমা দিলে আপনি আমাদের ', 'By sending this you agree to our ')}<a href="/terms">${t('শর্তাবলী', 'terms')}</a>${t(' মেনে নিচ্ছেন। ', '. ')}<a href="/privacy">${t('গোপনীয়তা নীতি', 'Privacy policy')}</a></p>`;
const requestForm = (select) => html`<form class="card stack" data-form="request" novalidate><h2>${t('আপনার তথ্য দিন', 'Your details')}</h2>${select}${contactFields()}${field(t('ইমেল (না দিলেও চলবে)', 'Email (optional)'), html`<input name="email" type="email" autocomplete="email" maxlength="200" value="${app.me?.email ?? ''}">`)}${field(t('ঠিকানা / এলাকা', 'Address / area'), html`<input name="area" maxlength="120" placeholder="${t('যেমন: বানেশ্বরপুর, শ্যামপুর', 'e.g. Baneswarpur, Shyampur')}">`)}${trap}<p class="error" role="alert" hidden></p><button class="btn full">${t('জমা দিন', 'Send')}</button><p class="small dim">${t('আপনার নম্বর ও ইমেল শুধু টিকিটের যোগাযোগের জন্য ব্যবহার হবে।', 'Your number and email are used only to contact you about tickets.')}</p>${agree()}</form>`;
const formError = (m) => ({ 'Email is not valid': t('ইমেল ঠিকানাটি ঠিক নয়।', 'That email address is not right.'), phone: t('ঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।', 'Please enter a 10-digit Indian mobile number.'), 'name is required': t('আপনার নাম লিখুন।', 'Please enter your name.'), started: t('এই নাটকের টিকিট নেওয়ার সময় শেষ। নাটক শুরু হয়ে গেছে।', 'Tickets for this play have closed. The show has started.'), closed: t('এই নাটকের টিকিটের অনুরোধ এখন বন্ধ আছে।', 'Ticket requests for this play are closed for now.'), 'all-closed': t('টিকিটের অনুরোধ এখন বন্ধ আছে।', 'Ticket requests are closed for now.'), 'comment is required': t('মন্তব্য লিখুন।', 'Please write a comment.'), 'comments-closed': t('মন্তব্য এখন বন্ধ আছে।', 'Comments are closed for now.'), login: t('আবার লগইন করুন।', 'Please log in again.'), 'slow-down': t('অনেকগুলি অনুরোধ এসেছে। একটু পরে আবার করুন।', 'Too many requests. Please try again in a few minutes.') })[m] ?? t('পাঠানো গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'That did not send. Check your connection and try again.');

/** After a ticket request: WhatsApp or SMS to the organisers, from the visitor's own phone, with the details filled in. */
const tellOrganisers = (v) => {
  const list = app.data.settings.phones ?? []; if (!list.length) return ''; const s = app.data.shows.find((x) => x.id === v.show);
  const m = encodeURIComponent(`নমস্কার। "${s.titleBn}" নাটকের টিকিটের জন্য ওয়েবসাইটে অনুরোধ পাঠিয়েছি।\n\nনাম: ${v.name.trim()}\nফোন: ${v.phone.trim()}${v.area?.trim() ? `\nএলাকা: ${v.area.trim()}` : ''}`);
  return html`<div class="stack s tell"><p>${t('চাইলে আয়োজকদের এখনই জানিয়ে দিন। বার্তা লেখা আছে, শুধু পাঠিয়ে দিন।', 'If you like, tell the organisers now. The message is written; just press send.')}</p>${list.map((p) => html`<div class="row"><b class="grow">${p.name}</b><a class="btn sm" href="https://wa.me/91${p.phone}?text=${m}" target="_blank" rel="noopener">WhatsApp</a><a class="btn line sm" href="sms:+91${p.phone}?&body=${m}">SMS</a></div>`)}</div>`;
};

// The ticket form for one drama, opened from the button under it.
const openAsk = (id) => {
  const s = app.data.shows.find((x) => x.id === id); const d = document.createElement('dialog'); d.setAttribute('aria-label', `${t('টিকিট নিতে আগ্রহী', 'Request tickets')}: ${say(s, 'title')}`);
  d.innerHTML = html`<div class="stack"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div><h2 class="gold" translate="no">${say(s, 'title')}</h2><p class="soft">${day(s.startsAt)}, ${time(s.startsAt)}</p></div><button type="button" class="btn line sm" data-close>${t('বন্ধ', 'Close')}</button></div>${requestForm(html`<input type="hidden" name="show" value="${s.id}">`)}</div>`;
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); $('[name=name]', d).focus();
};

/* ---- likes and comments: under a play, a gallery photo and a festival year ---- */
// Without a login, a random number on this device stands for the visitor.
let guestId = null;
const guest = () => { guestId ??= mem.get('guest') ?? crypto.randomUUID(); mem.set('guest', guestId); return guestId; };
let liked = null;
const myLikes = () => app.me?.likes ?? (liked ??= mem.get('liked') ?? []);
const likeButton = (key) => { const on = myLikes().includes(key); return html`<button class="btn line sm like" data-like="${key}" aria-pressed="${String(on)}">${heart}<span>${t('লাইক', 'Like')}</span><b>${num(app.data.likes[key]?.likes ?? 0)}</b></button>`; };
const ago = (iso) => day(new Date(Date.parse(iso) + 19_800_000).toISOString());
const talk = (key) => html`<section class="card stack talk" data-talk="${key}"><div class="row between"><h2>${t('মন্তব্য', 'Comments')}</h2>${likeButton(key)}</div><div data-said aria-live="polite"><p class="dim">${t('আসছে…', 'Loading…')}</p></div>
  ${app.data.settings.commentsOpen && html`<form class="stack s" data-form="comment" data-on="${key}" novalidate>${!app.me && html`${field(t('নাম', 'Name'), html`<input name="name" required maxlength="80" autocomplete="name" value="${mem.get('name') ?? ''}" placeholder="${t('আপনার নাম', 'Your name')}">`)}<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" hidden>`}${field(t('আপনার মন্তব্য', 'Your comment'), html`<textarea name="text" maxlength="600" required></textarea>`)}<p class="error" role="alert" hidden></p><div class="row"><button class="btn sm">${t('মন্তব্য পাঠান', 'Send comment')}</button></div>${!app.me?.admin && html`<p class="small dim">${app.data.settings.checkComments ? t('অ্যাডমিন দেখে অনুমোদন করলে মন্তব্যটি নামসহ দেখা যাবে।', 'Your comment appears with your name once an admin approves it.') : t('মন্তব্যটি নামসহ সবাই দেখতে পাবেন। ফোন নম্বর বা ব্যক্তিগত তথ্য লিখবেন না।', 'Everyone can see your comment and name. Please do not write phone numbers or private details.')}</p>`}</form>`}</section>`;
const fillTalk = async () => {
  const box = $('[data-talk]', page); if (!box) return; const said = $('[data-said]', box);
  try {
    const list = await api('GET', `/talk/${box.dataset.talk}`);
    said.innerHTML = html`${list.length ? list.map((c) => html`<div class="said"><div><b>${c.name || t('আয়োজক', 'Organiser')}</b>${c.team && html` <span class="tag">${t('আয়োজক', 'Organiser')}</span>`} <span class="dim small">${ago(c.at)}</span></div><p class="pre soft">${c.text}</p>${app.me?.admin && html`<button class="btn line sm" data-remove="${c.id}">${t('মন্তব্য সরান', 'Remove comment')}</button>`}</div>`) : html`<p class="dim">${t('এখনও কোনো মন্তব্য নেই।', 'No comments yet.')}</p>`}`;
  } catch { said.innerHTML = html`<p class="dim">${t('মন্তব্য আনা গেল না।', 'The comments did not load.')}</p>`; }
};
const like = async (b) => {
  const key = b.dataset.like; const was = myLikes(); b.disabled = true;
  try {
    const r = await api('PUT', `/likes/${key}`, { on: !was.includes(key), guest: guest() }); const list = was.filter((k) => k !== key).concat(r.on ? [key] : []);
    if (app.me) app.me.likes = list; else { liked = list; mem.set('liked', list); }
    app.data.likes[key] = { comments: 0, ...app.data.likes[key], likes: r.likes }; b.setAttribute('aria-pressed', String(r.on)); $('b', b).textContent = num(r.likes);
  } catch (e) { toast(formError(e.message)); } finally { b.disabled = false; }
};

/* ---- pages ---- */
const yearPicker = (base, year) => html`<label class="field"><span>${t('বছর বেছে নিন', 'Choose a year')}</span><select data-year="${base}">${app.data.years.map((y) => html`<option value="${y.year}" ${y.year === year ? raw('selected') : ''}>${num(y.year)}</option>`)}</select></label>`;
const pickYear = (y, fallback) => app.data.years.find((x) => x.year === y) ?? app.data.years.find((x) => x.year === fallback) ?? app.data.years[0];

const views = {
  home() {
    const { shows, pages: { home: h }, settings } = app.data; const year = current(); const list = shows.filter((s) => s.year === year); const about = app.data.years.find((y) => y.year === year);
    const trailer = list.find((s) => s.trailer && !started(s)) ?? list.find((s) => s.trailer);
    return html`<div class="stack l"><section class="hero"><h1 data-type>${brand()} ${num(year ?? '')}</h1>${say(about, 'edition') && html`<div class="badge">${say(about, 'edition')}</div>`}<div class="when soft">${list.length > 0 && html`${dates(list[0].startsAt, list.at(-1).startsAt)}<br>`}${[...new Set(list.map(venueOf))].slice(0, 3).join(', ') || say(h, 'venue')}</div>${canAskNow().length > 0 && html`<a class="btn" href="/tickets">${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</a>`}${songNow() && html`<button class="btn line" data-song></button>`}</section>
    ${trailer && html`<section class="stack wide"><h2>${t('নতুন ট্রেলার', 'New trailer')}</h2>${video(trailer.trailer, say(trailer, 'title'), trailer.poster)}<a href="/show/${trailer.id}" translate="no">${say(trailer, 'title')}</a></section>`}
    <section class="stack l"><h2>${t('এ বছরের অনুষ্ঠান', 'This year’s programme')}</h2>${list.length ? byDay(list).map(([d, l]) => html`<div class="day"><h3>${day(d)}</h3><div class="shows">${l.map(card)}</div></div>`) : soon()}</section></div>`;
  },
  show(id) {
    const s = app.data.shows.find((x) => x.id === id); if (!s) return views.missing();
    const plain = s.prices.every((p) => p.type === 'general');
    const action = started(s) ? html`<p class="notice">${formError('started')}</p>` : s.closed ? html`<p class="notice">${formError('closed')}</p>`
      : html`<div data-ask><button class="btn full" data-showform>${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</button><div hidden>${requestForm(html`<input type="hidden" name="show" value="${s.id}">`)}</div></div>`;
    document.title = `${say(s, 'title')} | ${brand()}`;
    return html`<div class="stack"><a href="/archive/${s.year}">← ${t('সব নাটক', 'All plays')}</a><div class="two">${s.poster ? html`<img class="poster" src="${s.poster}" alt="${t(`${say(s, 'title')} নাটকের পোস্টার`, `${say(s, 'title')} poster`)}">` : ''}
    <div class="stack"><div><h1 translate="no">${say(s, 'title')}</h1><p class="dim" translate="no">${say(s, 'group')}</p></div><dl class="facts">${[[t('রচনা', 'Writer'), say(s, 'writer')], [t('নির্দেশনা', 'Director'), say(s, 'director')]].filter(([, v]) => v).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}<dt>${t('তারিখ', 'Date')}</dt><dd>${day(s.startsAt)}</dd><dt>${t('সময়', 'Time')}</dt><dd>${time(s.startsAt)}</dd><dt>${t('স্থান', 'Venue')}</dt><dd>${venueOf(s)}</dd></dl>${s.crew?.length > 0 && html`<section class="stack s"><h2>${t('কলাকুশলী', 'Cast and crew')}</h2><dl class="facts">${s.crew.map((c) => html`<dt>${say(c, 'post')}</dt><dd>${say(c, 'name')}</dd>`)}</dl></section>`}${paras(say(s, 'note'))}
    ${s.trailer && html`<section class="stack s"><h2>${t('ট্রেলার', 'Trailer')}</h2>${video(s.trailer, say(s, 'title'), s.poster)}</section>`}
    ${s.prices.length > 0 && html`<section class="card"><h2>${t('টিকিটের দাম', 'Ticket prices')}</h2><div>${s.prices.map((p) => html`<div class="price"><b>₹${num(p.price)}</b>${!plain && html`<span>${typeName(p.type)}</span>`}<span class="soft">${p.seats > 0 && html`${num(p.seats)} ${t('আসন', 'seats')}`}</span></div>`)}</div></section>`}${action}</div></div>${talk(`show-${s.id}`)}</div>`;
  },
  tickets() {
    const open = canAskNow();
    if (!open.length) return html`<div class="narrow stack"><h1>${formError('all-closed')}</h1><p class="soft">${t('আবার শুরু হলে এই পাতাতেই জানানো হবে।', 'We will announce it here when they open again.')}</p><a class="btn" href="/">${t('এ বছরের অনুষ্ঠান দেখুন', 'See this year’s programme')}</a></div>`;
    return html`<div class="narrow stack"><div class="stack s"><h1>${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</h1><p class="soft">${t('আগ্রহ জানান, আয়োজকরা আপনাকে ফোন করবেন। অ্যাকাউন্ট ছাড়াও পারবেন; লগইন করলে নিজের অনুরোধ দেখতে পাবেন।', 'Tell us you are interested and the organisers will call you. You do not need an account, but if you log in you can see your requests.')}</p></div>
    ${requestForm(field(t('কোন নাটক দেখবেন?', 'Which play?'), html`<select name="show" translate="no">${open.map((s) => html`<option value="${s.id}">${say(s, 'title')}, ${day(s.startsAt)}, ${time(s.startsAt)}</option>`)}</select>`))}${hasRules() && html`<p><a href="/etiquette">${t('আসার আগে হলের নিয়ম পড়ে নিন', 'Please read the hall etiquette before you come')}</a></p>`}</div>`;
  },
  etiquette() { const p = app.data.pages.etiquette; return html`<div class="wide stack"><h1>${t('হলের নিয়ম', 'Hall etiquette')}</h1>${hasRules() ? long(say(p, 'body')) : soon()}</div>`; },
  archive(y) {
    const year = pickYear(y, current()); if (!year) return soon(); const list = app.data.shows.filter((s) => s.year === year.year);
    return html`<div class="wide stack"><div class="stack s"><h1>${t('নাট্যপঞ্জি', 'Festival archive')}</h1><p class="soft">${t('প্রতি বছরের উৎসবে কী কী নাটক হয়েছে, এক জায়গায়।', 'Every play from every festival year, in one place.')}</p></div>${yearPicker('/archive', year.year)}<h2>${t('উৎসব', 'Festival')} ${num(year.year)}</h2>
    <div class="list">${list.length ? list.map((s) => html`<div class="line-item split"><a href="/show/${s.id}">${s.poster && html`<img src="${s.poster}" alt="" loading="lazy">`}<span><b translate="no">${say(s, 'title')}</b><br><span class="dim" translate="no">${say(s, 'group')}</span><br><span class="gold">${day(s.startsAt)}, ${time(s.startsAt)}</span></span></a>${askButton(s, 'sm')}</div>`) : soon()}</div>${talk(`year-${year.year}`)}</div>`;
  },
  photo(id) {
    const p = app.data.photos.find((x) => x.id === id); if (!p) return views.missing();
    return html`<div class="wide stack"><a href="/gallery/${p.year}/${albumOf(p).id}">← ${albumOf(p).name}, ${num(p.year)}</a><h1>${t('উৎসব', 'Festival')} ${num(p.year)}</h1>${p.facebook ? onFacebook(p) : p.video ? video(p.video, short(p)) : p.file ? film(p) : html`<img class="poster" src="${p.src}" alt="${short(p)}">`}${say(p, 'caption') && html`<p class="pre soft">${say(p, 'caption')}</p>`}${talk(`photo-${p.id}`)}</div>`;
  },
  gallery(y, open) {
    const { photos, years } = app.data; const year = pickYear(y, years.find((x) => photos.some((p) => p.year === x.year))?.year); if (!year) return soon(); const figure = (p) => html`<figure>${p.facebook ? onFacebook(p) : p.video ? video(p.video, short(p)) : p.file ? film(p) : html`<a href="/photo/${p.id}"><img src="${p.src}" alt="${short(p) || t('উৎসবের ছবি', 'Festival photo')}" loading="lazy"></a>`}${say(p, 'caption') && html`<figcaption>${say(p, 'caption')}</figcaption>`}<div class="row under">${likeButton(`photo-${p.id}`)}<a href="/photo/${p.id}">${t('মন্তব্য', 'Comments')} (${num(app.data.likes[`photo-${p.id}`]?.comments ?? 0)})</a></div></figure>`;
    const none = html`<p class="notice">${kind === 'photos' ? t('এখানে কোনো ছবি নেই।', 'No photos here.') : t('এখানে কোনো ভিডিও নেই।', 'No videos here.')}</p>`;
    if (open) {
      const a = [...albumsOf(year.year, 'photos'), ...albumsOf(year.year, 'videos')].find((x) => x.id === open); if (!a) return views.missing(); const list = a.list.slice(0, unfolded[location.pathname] ?? PART); const rest = a.list.length - list.length;
      return html`<div class="stack"><a href="/gallery/${year.year}">← ${t('গ্যালারি', 'Gallery')} ${num(year.year)}</a><div class="stack s"><h1>${a.name}</h1><p class="dim">${howMany(a.list) || (a.type === 'videos' ? t('ভিডিও অ্যালবাম', 'Video album') : t('ছবির অ্যালবাম', 'Photo album'))}</p></div>${list.length ? html`<div class="photos">${list.map(figure)}</div>` : soon()}${rest > 0 && html`<button class="btn line" data-unfold>${t('আরও দেখুন', 'Show more')} (${num(rest)})</button>`}</div>`;
    }
    const parts = [['photos', t('ছবির অ্যালবাম', 'Photo albums')], ['videos', t('ভিডিও অ্যালবাম', 'Video albums')]].filter(([k]) => kind === 'all' || kind === k).map(([k, name]) => [name, albumsOf(year.year, k).filter((a) => a.list.length)]).filter(([, albums]) => albums.length);
    return html`<div class="stack"><div class="stack s"><h1>${t('গ্যালারি', 'Gallery')}</h1><p class="soft">${t('মঞ্চ, মহড়া আর দর্শকের মুহূর্ত, বছর ধরে সাজানো।', 'Moments from the stage, rehearsals and audience, year by year.')}</p></div><div class="row end picks">${yearPicker('/gallery', year.year)}${kindPicker()}</div><h2>${t('উৎসব', 'Festival')} ${num(year.year)}</h2>${paras(say(year, 'about'))}
    ${parts.length ? parts.map(([name, albums]) => html`<section class="stack"><h2>${name}</h2><div class="albums">${albums.map((a) => html`<a class="album" href="/gallery/${year.year}/${a.id}"><span class="pic">${a.list.some(still) ? html`<img src="${still(a.list.find(still))}" alt="" loading="lazy">` : html`<span class="nopic"></span>`}${a.type === 'videos' && play}</span><b>${a.name}</b><span class="dim">${howMany(a.list)}</span></a>`)}</div></section>`) : photos.some((p) => p.year === year.year) ? none : soon()}</div>`;
  },
  collections(id) {
    const films = app.data.films ?? [];
    if (id) { const f = films.find((x) => x.id === id); if (!f) return views.missing(); return html`<div class="wide stack"><a href="/collections">← ${t('আমাদের সংগ্রহ', 'Our Collections')}</a><h1 translate="no">${say(f, 'title')}</h1>${reel(f)}${paras(say(f, 'note'))}</div>`; }
    return html`<div class="stack"><div class="stack s"><h1>${t('আমাদের সংগ্রহ', 'Our Collections')}</h1><p class="soft">${t('রেকর্ড করা নাটক ও চলচ্চিত্র, এখানেই দেখুন।', 'Recorded plays and films to watch right here.')}</p></div>${films.length ? html`<div class="films">${films.map((f) => html`<figure>${reel(f)}<h3><a href="/collections/${f.id}" translate="no">${say(f, 'title')}</a></h3>${say(f, 'note') && html`<figcaption>${say(f, 'note')}</figcaption>`}</figure>`)}</div>` : soon()}</div>`;
  },
  journey() {
    const p = app.data.pages.about; const years = [...app.data.years].reverse().filter((y) => say(y, 'about') || app.data.shows.some((s) => s.year === y.year));
    return html`<div class="wide stack l"><h1>${t('আমাদের পথচলা', 'Our journey')}</h1>${p.image && html`<img class="poster" src="${p.image}" alt="">`}${paras(say(p, 'story')) || soon()}<div class="list">${years.map((y) => html`<div class="line-item"><h2 class="gold">${num(y.year)}</h2><div>${say(y, 'about') ? paras(say(y, 'about')) : html`<a href="/archive/${y.year}">${num(app.data.shows.filter((s) => s.year === y.year).length)} ${t('টি নাটক', 'plays')}</a>`}</div></div>`)}</div></div>`;
  },
  vision() { const p = app.data.pages.vision; return html`<div class="wide stack l"><h1>${t('আমাদের ভাবনা', 'Our vision')}</h1>${say(p, 'line') || say(p, 'more') ? html`<h2>${say(p, 'line')}</h2>${p.image && html`<img class="poster" src="${p.image}" alt="">`}${paras(say(p, 'more'))}` : soon()}</div>`; },
  team() {
    const { team, settings } = app.data;
    return html`<div class="stack"><div class="stack s"><h1>${t('আমাদের দল', 'Our team')}</h1><p class="soft">${t('যাঁরা এই উৎসব গড়ে তোলেন।', 'The people who make this festival.')}</p></div>${team.length ? html`<div class="team">${team.map((m) => html`<div>${m.photo ? html`<img src="${m.photo}" alt="${say(m, 'name')}" loading="lazy">` : html`<div class="face" aria-hidden="true">${[...say(m, 'name')][0]}</div>`}<div class="about"><h3>${say(m, 'name')}</h3><div class="gold">${postName(settings.posts, m.post)}</div>${reach(m)}</div></div>`)}</div>` : soon()}</div>`;
  },
  support() {
    const p = app.data.pages.support; const kinds = [['sponsor', t('স্পনসর হতে চাই', 'I want to sponsor')], ['donate', t('অনুদান দিতে চাই', 'I want to donate')], ['volunteer', t('স্বেচ্ছাসেবক হতে চাই', 'I want to volunteer')]];
    return html`<div class="narrow stack"><div class="stack s"><h1>${t('পাশে থাকুন', 'Support the festival')}</h1><p class="soft">${t('স্পনসর, অনুদান বা স্বেচ্ছাশ্রম, যেভাবে পারেন উৎসবের পাশে দাঁড়ান।', 'Sponsor, donate or volunteer. Every kind of help counts.')}</p></div>
    <form class="stack" data-form="offer" novalidate><div class="stack s">${kinds.map(([k, l]) => html`<button type="button" class="choice" data-kind="${k}" aria-pressed="${String(k === 'volunteer')}"><b>${l}</b><span class="pre">${say(p, k)}</span></button>`)}</div><input type="hidden" name="kind" value="volunteer">
    <div class="card stack"><h2>${t('আপনার তথ্য দিন', 'Your details')}</h2>${contactFields()}${field(t('কিছু বলতে চান?', 'Anything to add?'), html`<textarea name="message" maxlength="1000"></textarea>`)}${trap}<p class="error" role="alert" hidden></p><button class="btn full">${t('জমা দিন', 'Send')}</button>${agree()}</div></form>
    <p class="soft">${t('টিকিটের জন্য ', 'For tickets, see ')}<a href="/contact">${t('যোগাযোগ', 'Contact us')}</a>${t(' পাতায় যান।', '.')}</p></div>`;
  },
  contact() {
    const p = app.data.pages.contact; const venue = say(app.data.pages.home, 'venue'); const wa = (p.whatsapp ?? '').replace(/\D/g, '');
    const part = (h, b) => html`<div class="line-item"><div><h3>${h}</h3><div class="soft pre">${b}</div></div></div>`;
    return html`<div class="narrow stack"><div class="stack s"><h1>${t('যোগাযোগ', 'Contact us')}</h1><p class="soft">${t('টিকিট বা অনুষ্ঠান নিয়ে প্রশ্ন থাকলে আমাদের জানান।', 'Get in touch with any question about tickets or the programme.')}</p></div>
    ${p.phone && html`<a class="btn" href="tel:${p.phone.replace(/[^\d+]/g, '')}">${t('ফোন করুন', 'Call us')}: ${p.phone}</a>`}${wa && html`<a class="btn line" href="https://wa.me/${wa.length === 10 ? `91${wa}` : wa}" target="_blank" rel="noopener">WhatsApp</a>`}
    <div>${say(p, 'hours') && part(t('কখন ফোন করবেন', 'Calling hours'), say(p, 'hours'))}${p.email && part(t('ইমেল', 'Email'), html`<a href="mailto:${p.email}">${p.email}</a>`)}
    ${part(t('উৎসবের মঞ্চ', 'Festival venue'), html`${venue}<br><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(app.data.pages.home.venueEn ?? venue)}" target="_blank" rel="noopener">${t('ম্যাপে দেখুন', 'See it on the map')}</a>`)}</div></div>`;
  },
  legal(k) {
    const [bn, en] = { privacy: ['গোপনীয়তা নীতি', 'Privacy policy'], terms: ['শর্তাবলী', 'Terms and conditions'] }[k]; document.title = `${t(bn, en)} | ${brand()}`;
    return html`<div class="wide stack"><h1>${t(bn, en)}</h1>${long(say(app.data.pages[k], 'body'))}</div>`;
  },
  login() {
    return html`<div class="narrow stack"><h1>${t('লগইন', 'Log in')}</h1>${tabs('login')}<form class="card stack" data-form="login">${field(t('ইমেল', 'Email'), html`<input name="email" type="email" required autocomplete="username">`)}<div class="field" data-step="password">${field(t('পাসওয়ার্ড', 'Password'), html`<input name="password" type="password" autocomplete="current-password">`)}</div>
    <div class="field" data-step="code" hidden>${field(t('ইমেলে আসা কোড', 'Code from your email'), html`<input name="code" inputmode="numeric" autocomplete="one-time-code">`)}</div><div class="field" data-step="new" hidden>${field(t('নতুন পাসওয়ার্ড', 'New password'), html`<input name="fresh" type="password" autocomplete="new-password" minlength="10">`)}<span class="small dim">${loginError({ message: 'InvalidPasswordException' })}</span></div>
    <p class="error" role="alert" hidden></p><button class="btn full">${t('লগইন করুন', 'Log in')}</button><button type="button" class="link" data-forgot>${t('পাসওয়ার্ড ভুলে গেছি', 'I forgot my password')}</button></form></div>`;
  },
  signup() {
    return html`<div class="narrow stack"><h1>${t('সাইন আপ', 'Sign up')}</h1>${tabs('signup')}<form class="card stack" data-form="signup"><div class="stack" data-step="who">${field(t('নাম', 'Name'), html`<input name="name" required maxlength="80" autocomplete="name">`)}${field(t('ইমেল', 'Email'), html`<input name="email" type="email" required autocomplete="username">`)}${field(t('পাসওয়ার্ড', 'Password'), html`<input name="password" type="password" required minlength="10" autocomplete="new-password">`)}<p class="small dim">${loginError({ message: 'InvalidPasswordException' })}</p></div>
    <div class="stack s" data-step="code" hidden>${field(t('ইমেলে আসা কোড', 'Code from your email'), html`<input name="code" inputmode="numeric" autocomplete="one-time-code">`)}<p class="small dim">${t('ইমেল না পেলে স্প্যাম ফোল্ডার দেখুন।', 'If you cannot see the email, look in your spam folder.')}</p><button type="button" class="link" data-resend>${t('আবার কোড পাঠান', 'Send the code again')}</button></div>
    <p class="error" role="alert" hidden></p><button class="btn full">${t('অ্যাকাউন্ট খুলুন', 'Create account')}</button>${agree()}</form></div>`;
  },
  account() {
    const { me } = app; const title = (id) => say(app.data.shows.find((s) => s.id === id), 'title') || t('নাটক', 'Play');
    const about = (on) => { const [, k, id] = on.match(/^(show|photo|year)-(.*)$/); return k === 'show' ? [`/show/${id}`, title(id)] : k === 'year' ? [`/archive/${id}`, `${t('উৎসব', 'Festival')} ${num(id)}`] : [`/photo/${id}`, t('গ্যালারির ছবি', 'Gallery photo')]; };
    const ask = { new: t('অপেক্ষায়, আয়োজকরা ফোন করবেন', 'Waiting for the organisers to call'), called: t('ফোন করা হয়েছে', 'Called'), confirmed: t('নিশ্চিত', 'Confirmed')}; const note = { new: t('অনুমোদনের অপেক্ষায়', 'Waiting for approval'), approved: t('সবাই দেখতে পাচ্ছেন', 'Everyone can see it'), hidden: t('দেখানো হচ্ছে না', 'Not shown') };
    return html`<div class="wide stack l"><div class="row between"><div><h1>${t('আমার অ্যাকাউন্ট', 'My account')}</h1><p class="soft">${me.name && html`${me.name}, `}${me.email}</p></div><div class="row">${me.admin && html`<a class="btn sm" href="/admin">${t('অ্যাডমিন পাতা', 'Admin area')}</a>`}<button class="btn line sm" data-out>${t('লগ আউট', 'Log out')}</button></div></div>
    <section class="stack"><h2>${t('আমার টিকিটের অনুরোধ', 'My ticket requests')}</h2><div>${me.requests.map((q) => html`<div class="item-row"><div class="grow"><a href="/show/${q.show}"><b>${title(q.show)}</b></a><div class="dim">${q.name}, ${num(q.phone)}</div></div><div>${ask[q.status]}</div></div>`)}${!me.requests.length && html`<p class="soft">${t('এখনও কোনো অনুরোধ নেই।', 'No requests yet.')}</p>`}</div>${canAskNow().length > 0 && html`<div><a class="btn" href="/tickets">${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</a></div>`}</section>
    <section class="stack"><h2>${t('আমার মন্তব্য', 'My comments')}</h2><div>${me.comments.map((c) => html`<div class="item-row"><div class="grow"><a href="${about(c.on)[0]}">${about(c.on)[1]}</a><p class="pre">${c.text}</p><div class="dim small">${note[c.status]}</div></div><button class="btn line sm" data-drop="${c.id}">${t('মুছুন', 'Delete')}</button></div>`)}${!me.comments.length && html`<p class="soft">${t('এখনও কোনো মন্তব্য নেই।', 'No comments yet.')}</p>`}</div></section></div>`;
  },
  missing: () => html`<div class="narrow stack"><h1>${t('পাতাটি পাওয়া গেল না', 'Page not found')}</h1><a class="btn" href="/">${t('হোমে ফিরুন', 'Go home')}</a></div>`,
};
const tabs = (on) => html`<nav class="choose" aria-label="${t('লগইন বা সাইন আপ', 'Log in or sign up')}">${[['login', t('লগইন', 'Log in')], ['signup', t('সাইন আপ', 'Sign up')]].map(([k, l]) => html`<a class="btn line sm" href="/${k}" ${k === on ? raw('aria-current="page"') : ''}>${l}</a>`)}</nav>`;
const POSTS = { president: ['সভাপতি', 'President'], vicePresident: ['সহ-সভাপতি', 'Vice-president'], secretary: ['সম্পাদক', 'Secretary'], jointSecretary: ['যুগ্ম সম্পাদক', 'Joint secretary'], treasurer: ['কোষাধ্যক্ষ', 'Treasurer'], member: ['সদস্য', 'Member'] };
export const postName = (posts, id) => (POSTS[id] ? t(...POSTS[id]) : say(posts.find((p) => p.id === id), 'name'));

/* ---- moving around ---- */
export const render = async ({ keepScroll = false } = {}) => {
  const [, name = '', arg, sub] = location.pathname.split('/').map(decodeURIComponent); document.title = brand();
  $('dialog')?.close(); document.documentElement.lang = lang.now; step = {}; header(); footer(); paintSong();
  if (name === 'admin') { if (!app.me) return go('/login', true); if (!app.me.admin) return go('/account', true); if (!$('.admin', page)) page.innerHTML = html`<p>Loading…</p>`; const admin = await import('./admin.js').catch(() => null); return !admin ? sorry() : admin.openAdmin(page, arg || 'overview'); }
  if (name === 'account' && !app.me) return go('/login', true);
  if (['login', 'signup'].includes(name) && app.me) return go(door()[0], true);
  if (name === 'account') await reloadMe();
  if (name === 'account' && !app.me) return go('/login', true);
  const view = { '': 'home', show: 'show', tickets: 'tickets', archive: 'archive', gallery: 'gallery', collections: 'collections', journey: 'journey', vision: 'vision', team: 'team', support: 'support', contact: 'contact', login: 'login', signup: 'signup', account: 'account', photo: 'photo', etiquette: 'etiquette' }[name] ?? 'missing';
  page.innerHTML = ['privacy', 'terms'].includes(name) ? views.legal(name) : views[view](arg, sub); if (!keepScroll) scrollTo(0, 0); fitNames(); typeTitle(keepScroll); paintSong();
  fillTalk(); return undefined;
};
export const go = (path, replace) => { history[replace ? 'replaceState' : 'pushState']({}, '', path); return render(); };
let asked = 0;
/** Gets the site's content again. If two are on their way, only the newer one counts. */
export const reload = async () => { const n = ++asked; const data = await api('GET', '/site'); if (n === asked || !app.data) { app.data = data; app.at = Date.now(); } };
export const forget = () => { auth.signOut(); app.me = null; };
export const reloadMe = async () => {
  if (!auth.in) { app.me = null; return; }
  try { app.me = await api('GET', '/my/account'); } catch (e) { if (e.status === 401) forget(); }
};
let step = {};
addEventListener('popstate', () => render());

// A video's cover fills the same frame as a photo. Once it plays, the whole picture is shown, so nobody's head is cut off.
document.addEventListener('play', (e) => { if (e.target.matches?.('.film')) e.target.classList.add('playing'); }, true);
document.addEventListener('click', (e) => {
  const at = (s) => e.target.closest(s); let el;
  if ((el = at('[data-open]'))) { const on = el.getAttribute('aria-expanded') !== 'true'; closeMenus(el); el.setAttribute('aria-expanded', String(on)); el.nextElementSibling.hidden = !on; return; }
  if (!at('nav.menu, .looks') || at('nav.menu a')) closeMenus();
  if (at('[data-lang]')) { lang.set(lang.now === 'bn' ? 'en' : 'bn'); render({ keepScroll: true }); return; }
  if (at('[data-song]') || at('#mini')) { if (song.paused) playSong(); else stopSong(); return; }
  if (at('[data-unfold]')) { unfolded[location.pathname] = (unfolded[location.pathname] ?? PART) + PART; render(true); return; }
  if ((el = at('[data-fb]'))) { stopSong(); const d = document.createElement('div'); d.className = `video ${el.dataset.fb.includes('/reel/') ? 'tall' : ''}`; d.innerHTML = html`<iframe src="https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(el.dataset.fb)}&show_text=false&autoplay=true" title="${el.getAttribute('aria-label')}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>`; el.replaceWith(d); return; }
  if ((el = at('[data-video]'))) { stopSong(); const f = document.createElement('div'); f.className = 'video'; f.innerHTML = html`<iframe src="https://www.youtube-nocookie.com/embed/${el.dataset.video}?autoplay=1" title="${el.getAttribute('aria-label')}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; el.replaceWith(f); return; }
  if ((el = at('[data-askfor]'))) { openAsk(el.dataset.askfor); return; }
  if ((el = at('dialog')) && (at('[data-close]') || e.target === el || (at('a') && !at('.tell')))) el.close();
  if ((el = at('[data-showform]'))) { el.hidden = true; el.nextElementSibling.hidden = false; el.nextElementSibling.scrollIntoView({ block: 'nearest' }); $('[name=name]', el.nextElementSibling).focus(); return; }
  if ((el = at('[data-kind]'))) { const f = el.closest('form'); f.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); f.kind.value = el.dataset.kind; return; }
  if ((el = at('[data-setlook]'))) { setLook(el.dataset.setlook, isLight() ? 'light' : 'dark'); return; }
  if ((el = at('[data-setmode]'))) { setLook(lookNow(), el.dataset.setmode); return; }
  if ((el = at('[data-like]'))) { like(el); return; }
  if (at('[data-out]')) { forget(); go('/', true); return; }
  if ((el = at('[data-drop]'))) { if (confirm(t('মন্তব্যটি মুছে দেবেন?', 'Delete this comment?'))) { el.disabled = true; api('DELETE', `/my/comments/${el.dataset.drop}`).then(() => render({ keepScroll: true })).catch((err) => { el.disabled = false; toast(formError(err.message)); }); } return; }
  if (at('[data-resend]')) { const f = at('form'); auth.resend(step.email).then(() => toast(codeSent())).catch((err) => fail(f, loginError(err))); return; }
  if ((el = at('[data-remove]'))) { if (confirm(t('মন্তব্যটি সরিয়ে দেবেন?', 'Remove this comment?'))) { el.disabled = true; api('DELETE', `/admin/comments/${el.dataset.remove}`).then(() => { toast(t('মন্তব্য সরানো হয়েছে।', 'Comment removed.')); return fillTalk(); }).catch((err) => { el.disabled = false; toast(formError(err.message)); }); } return; }
  if (at('[data-forgot]')) return forgot(at('form'));
  el = at('a[href^="/"]'); if (el && !el.target && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(el.getAttribute('href')).then(() => page.focus({ preventScroll: true })); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const b = $('[data-open][aria-expanded=true]'); closeMenus(); b?.focus(); } });
document.addEventListener('change', (e) => { if ('kind' in e.target.dataset) { kind = e.target.value; render(true); } if (e.target.dataset.year) go(`${e.target.dataset.year}/${e.target.value}`); });
document.addEventListener('error', (e) => { const c = e.target.dataset?.cover; if (c) { e.target.dataset.cover = ''; e.target.src = c; } }, true);

const fail = (form, text) => { const p = $('.error', form); p.textContent = text; p.hidden = false; };
document.addEventListener('submit', async (e) => {
  const form = e.target; const kind = form.dataset.form; if (!kind) return; e.preventDefault();
  const button = $('button:not([type=button])', form); if (button.disabled) return; button.disabled = true; $('.error', form).hidden = true;
  const v = Object.fromEntries(new FormData(form));
  try {
    if (kind === 'login') await login(form, v);
    else if (kind === 'signup') await signUp(form, v);
    else if (kind === 'comment') { const c = await api('POST', '/comments', { on: form.dataset.on, text: v.text, name: v.name, website: v.website, guest: guest() }); if (v.name) mem.set('name', v.name.trim()); form.text.value = ''; toast(c.status === 'approved' ? t('মন্তব্য দেখানো হচ্ছে।', 'Your comment is live.') : t('ধন্যবাদ! অনুমোদনের পরে মন্তব্যটি দেখা যাবে।', 'Thank you! Your comment will appear once it is approved.')); await fillTalk(); }
    else {
      await api('POST', kind === 'request' ? '/requests' : '/offers', v);
      const done = document.createElement('div'); done.className = 'notice'; done.tabIndex = -1;
      done.innerHTML = html`<h2 class="gold">${t('ধন্যবাদ! আপনার কথা পেয়েছি।', 'Thank you! We have your details.')}</h2><p>${kind === 'request' ? t('আয়োজকরা ফোন করে টিকিটের কথা জানাবেন।', 'The organisers will phone you about your ticket.') : t('আয়োজকরা আপনাকে ফোন করবেন।', 'The organisers will call you.')}</p>${kind === 'request' && tellOrganisers(v)}`;
      form.replaceWith(done); done.focus();
    }
  } catch (err) { fail(form, ['login', 'signup'].includes(kind) ? loginError(err) : formError(err.message)); } finally { button.disabled = false; }
});

/* ---- login steps ---- */
const showStep = (form, ...on) => form.querySelectorAll('[data-step]').forEach((d) => { d.hidden = !on.includes(d.dataset.step); });
const codeSent = () => t('ইমেলে কোড পাঠানো হয়েছে।', 'We have emailed you a code.');
const enter = async () => { await reloadMe(); if (!app.me) { forget(); throw new Error('Error'); } await reload(); await go(door()[0]); };
const askCode = (form, email, password) => { step = { confirm: true, email, password }; showStep(form, 'code'); form.querySelectorAll('[data-step=who] input').forEach((i) => { i.required = false; }); $('button.full', form).textContent = t('কোড যাচাই করুন', 'Check the code'); form.code.focus(); toast(codeSent()); };
const signUp = async (form, v) => {
  if (step.confirm) { const { email, password } = step; await auth.confirm(email, v.code.trim()); await auth.signIn(email, password); return enter(); }
  const email = v.email.trim().toLowerCase(); await auth.signUp(v.name.trim(), email, v.password); return askCode(form, email, v.password);
};
const login = async (form, v) => {
  const email = v.email.trim().toLowerCase();
  if (step.code) { await auth.resetWithCode(email, v.code.trim(), v.fresh); await auth.signIn(email, v.fresh); return enter(); }
  if (step.newPassword) { await step.newPassword(v.fresh); return enter(); }
  let r; try { r = await auth.signIn(email, v.password); } catch (e) {
    if (e.message !== 'UserNotConfirmedException') throw e; // signed up but never typed the code
    await auth.resend(email); await go('/signup'); return askCode($('[data-form=signup]'), email, v.password);
  }
  if (r.newPassword) { step = r; showStep(form, 'new'); toast(t('এবার নিজের পাসওয়ার্ড ঠিক করুন।', 'Now choose your own password.')); return undefined; }
  return enter();
};
const forgot = async (form) => {
  const email = form.email.value.trim().toLowerCase(); if (!form.email.reportValidity()) return;
  try { await auth.sendCode(email); step = { code: true }; showStep(form, 'code', 'new'); toast(codeSent()); } catch (err) { fail(form, loginError(err)); }
};

/* ---- start ---- */
paintBar();
const sorry = () => { page.innerHTML = html`<div class="narrow stack"><h1>${t('ওয়েবসাইট খোলা গেল না', 'The website did not open')}</h1><p>${t('ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Check your connection and try again.')}</p><a class="btn" href="${location.pathname}" target="_self">${t('আবার চেষ্টা', 'Try again')}</a></div>`; };
// Not awaited here: admin.js needs this file to have finished, so waiting for it at this level would never end.
(async () => {
  try {
    app.config = await api('GET', '/config'); setConfig(app.config); $('#ribbon').hidden = app.config.environment !== 'test';
    await Promise.all([reload(), reloadMe()]);
    await render();
    if (app.config.environment === 'live' && !mem.get('seen')) { mem.set('seen', 1); api('POST', '/visit', {}).catch(() => {}); }
  } catch { header(); sorry(); }
})();

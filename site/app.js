import { $, api, auth, day, html, lang, loginError, mem, num, raw, say, setConfig, started, t, time, toast } from './lib.js';

const app = { data: null, config: null }; export { app };
const page = $('#page');
const arrow = raw('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
const bars = raw('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>');
const play = raw('<span class="play"><svg width="26" height="26" viewBox="0 0 24 24" fill="#1a1410" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg></span>');
const soon = () => html`<p class="notice">${t('শীঘ্রই আসছে।', 'Coming soon.')}</p>`;
const brand = () => t('শ্যামপুর নাট্য উৎসব', 'Shyampur Natya Utsab');

/* ---- menu: on a phone Home, Archive, Tickets; on wider screens whatever fits; the rest goes in the ☰ ---- */
const MENU = () => [
  { to: '/', label: t('হোম', 'Home') }, { to: '/archive', label: t('নাট্যপঞ্জি', 'Archive'), years: true }, { to: '/tickets', label: t('টিকিট', 'Tickets') },
  { to: '/gallery', label: t('গ্যালারি', 'Gallery'), years: true }, { to: '/journey', label: t('পথচলা', 'Journey') }, { to: '/vision', label: t('ভাবনা', 'Vision') },
  { to: '/team', label: t('আমাদের দল', 'Our team') }, { to: '/support', label: t('সহায়তা', 'Support') }, { to: '/contact', label: t('যোগাযোগ', 'Contact us') }];
const isHere = (to) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));
const item = (m, i) => html`<div class="item">${m.years
  ? html`<button class="pill ${isHere(m.to) && 'here'}" data-open="${i}" aria-expanded="false">${m.label}${arrow}</button><div class="drop" hidden>${app.data.years.map((y) => html`<a href="${m.to}/${y.year}" ${location.pathname === `${m.to}/${y.year}` ? raw('aria-current="page"') : ''}>${num(y.year)}</a>`)}</div>`
  : html`<a class="pill ${isHere(m.to) && 'here'}" href="${m.to}" ${isHere(m.to) ? raw('aria-current="page"') : ''}>${m.label}</a>`}</div>`;

const header = () => {
  $('#top').innerHTML = html`<div class="bar"><div class="brandrow"><a class="brand" href="/">${brand()}</a><button class="btn line sm" data-lang>${t('EN', 'বাংলা')}</button></div>${app.data && html`<nav class="menu" aria-label="${t('মেনু', 'Menu')}"></nav>`}</div>`;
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

const footer = () => {
  const h = app.data?.pages.home;
  $('#foot').innerHTML = html`${app.data && html`<nav class="tabs" aria-label="${t('আরও তথ্য', 'More information')}"><div>${[['/journey', t('আমাদের কথা', 'About us')], ['/contact', t('যোগাযোগ', 'Contact us')], ['/support', t('সহায়তা', 'Support')]].map(([to, l]) => html`<a href="${to}" ${isHere(to) ? raw('aria-current="page"') : ''}>${l}</a>`)}</div></nav>
  <div class="power">${say(h, 'sponsor') && html`<div class="who"><img src="/assets/sponsor.jpg" alt=""><div><div class="small dim">Powered by</div><div>${say(h, 'sponsor')}</div></div></div><div class="small dim">${say(h, 'sponsorAddress')}</div>`}
  <div class="small dim">${t('এখন পর্যন্ত ওয়েবসাইট দেখেছেন: ', 'Visitors so far: ')}<b class="gold">${num(app.data.visitors)}</b>${t(' জন', '')}</div>
  <div class="row small"><a href="/privacy">${t('গোপনীয়তা নীতি', 'Privacy policy')}</a><a href="/terms">${t('শর্তাবলী', 'Terms and conditions')}</a></div><a class="small" href="${auth.in ? '/admin' : '/login'}">${auth.in ? t('অ্যাডমিন পাতা', 'Admin area') : t('অ্যাডমিন লগইন', 'Admin login')}</a></div>`}`;
};

/* ---- pieces ---- */
const poster = (s) => (s.poster ? html`<img src="${s.poster}" alt="${t(`${say(s, 'title')} নাটকের পোস্টার`, `${say(s, 'title')} poster`)}" loading="lazy">` : html`<div class="noimg"></div>`);
const card = (s) => html`<a class="show" href="/show/${s.id}">${poster(s)}<span class="t"><b>${say(s, 'title')}</b><span class="dim">${say(s, 'group')}</span><span class="gold">${time(s.startsAt)}</span></span></a>`;
const video = (id, title, cover) => html`<button class="video" data-video="${id}" aria-label="${t('ভিডিও চালান', 'Play video')}: ${title}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" data-cover="${cover ?? ''}">${play}</button>`;
const byDay = (shows) => Object.entries(Object.groupBy ? Object.groupBy(shows, (s) => s.startsAt.slice(0, 10)) : shows.reduce((o, s) => ({ ...o, [s.startsAt.slice(0, 10)]: [...(o[s.startsAt.slice(0, 10)] ?? []), s] }), {}));
const paras = (s) => s && html`<p class="soft pre">${s}</p>`;
const TYPES = () => ({ general: '', adult: t('প্রাপ্তবয়স্ক', 'Adult'), kids: t('ছোটরা', 'Kids'), senior: t('প্রবীণ নাগরিক', 'Senior'), family: t('ফ্যামিলি', 'Family'), student: t('ছাত্র-ছাত্রী', 'Student'), guardian: t('অভিভাবক', 'Guardian') });
const current = () => app.data.years.find((y) => app.data.shows.some((s) => s.year === y.year))?.year ?? app.data.years[0]?.year;
const field = (label, input) => html`<label class="field"><span>${label}</span>${input}</label>`;
const trap = html`<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>`;
const contactFields = () => html`${field(t('নাম', 'Name'), html`<input name="name" required maxlength="80" autocomplete="name">`)}${field(t('ফোন নম্বর', 'Phone number'), html`<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="${t('১০ সংখ্যার মোবাইল নম্বর', '10-digit mobile number')}">`)}`;
const agree = () => html`<p class="small dim">${t('জমা দিলে আপনি আমাদের ', 'By sending this you agree to our ')}<a href="/terms">${t('শর্তাবলী', 'terms')}</a>${t(' মেনে নিচ্ছেন। ', '. ')}<a href="/privacy">${t('গোপনীয়তা নীতি', 'Privacy policy')}</a></p>`;
const requestForm = (select) => html`<form class="card stack" data-form="request" novalidate><h2>${t('আপনার তথ্য দিন', 'Your details')}</h2>${select}${contactFields()}${field(t('ঠিকানা / এলাকা', 'Address / area'), html`<input name="area" maxlength="120" placeholder="${t('যেমন: বানেশ্বরপুর, শ্যামপুর', 'e.g. Baneswarpur, Shyampur')}">`)}${trap}<p class="error" role="alert" hidden></p><button class="btn full">${t('জমা দিন', 'Send')}</button><p class="small dim">${t('আপনার নম্বর শুধু টিকিটের যোগাযোগের জন্য ব্যবহার হবে।', 'Your number is used only to contact you about tickets.')}</p>${agree()}</form>`;
const formError = (m) => ({ phone: t('ঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।', 'Please enter a 10-digit Indian mobile number.'), 'name is required': t('আপনার নাম লিখুন।', 'Please enter your name.'), started: t('এই নাটকের টিকিট নেওয়ার সময় শেষ। নাটক শুরু হয়ে গেছে।', 'Tickets for this play have closed. The show has started.'), closed: t('টিকিটের অনুরোধ এখন বন্ধ আছে।', 'Ticket requests are closed for now.'), 'slow-down': t('অনেকগুলি অনুরোধ এসেছে। একটু পরে আবার করুন।', 'Too many requests. Please try again in a few minutes.') })[m] ?? t('পাঠানো গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'That did not send. Check your connection and try again.');

/* ---- pages ---- */
const yearPicker = (base, year) => html`<label class="field"><span>${t('বছর বেছে নিন', 'Choose a year')}</span><select data-year="${base}">${app.data.years.map((y) => html`<option value="${y.year}" ${y.year === year ? raw('selected') : ''}>${num(y.year)}</option>`)}</select></label>`;
const pickYear = (y, fallback) => app.data.years.find((x) => x.year === y) ?? app.data.years.find((x) => x.year === fallback) ?? app.data.years[0];

const views = {
  home() {
    const { shows, pages: { home: h }, settings } = app.data; const year = current(); const list = shows.filter((s) => s.year === year);
    const trailer = list.find((s) => s.trailer && !started(s)) ?? list.find((s) => s.trailer);
    return html`<div class="stack l"><section class="hero"><h1>${brand()} ${num(year ?? '')}</h1>${say(h, 'edition') && html`<div class="badge">${say(h, 'edition')}</div>`}<div class="when soft">${say(h, 'dates')}<br>${say(h, 'venue')}</div>${settings.requestsOpen && list.some((s) => !started(s)) && html`<a class="btn" href="/tickets">${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</a>`}</section>
    ${trailer && html`<section class="stack wide"><h2>${t('নতুন ট্রেলার', 'New trailer')}</h2>${video(trailer.trailer, say(trailer, 'title'), trailer.poster)}<a href="/show/${trailer.id}">${say(trailer, 'title')}</a></section>`}
    <section class="stack l"><h2>${t('এ বছরের অনুষ্ঠান', 'This year’s programme')}</h2>${list.length ? byDay(list).map(([d, l]) => html`<div class="day"><h3>${day(d)}</h3><div class="shows">${l.map(card)}</div></div>`) : soon()}</section></div>`;
  },
  show(id) {
    const s = app.data.shows.find((x) => x.id === id); if (!s) return views.missing();
    const name = TYPES(); const plain = s.prices.every((p) => p.type === 'general');
    const action = started(s) ? html`<p class="notice">${formError('started')}</p>` : !app.data.settings.requestsOpen ? html`<p class="notice">${formError('closed')}</p>`
      : html`<div data-ask><button class="btn full" data-showform>${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</button><div hidden>${requestForm(html`<input type="hidden" name="show" value="${s.id}">`)}</div></div>`;
    document.title = `${say(s, 'title')} | ${brand()}`;
    return html`<div class="stack"><a href="/archive/${s.year}">← ${t('সব নাটক', 'All plays')}</a><div class="two">${s.poster ? html`<img class="poster" src="${s.poster}" alt="${t(`${say(s, 'title')} নাটকের পোস্টার`, `${say(s, 'title')} poster`)}">` : ''}
    <div class="stack"><div><h1>${say(s, 'title')}</h1><p class="dim">${say(s, 'group')}</p></div><dl class="facts"><dt>${t('তারিখ', 'Date')}</dt><dd>${day(s.startsAt)}</dd><dt>${t('সময়', 'Time')}</dt><dd>${time(s.startsAt)}</dd><dt>${t('স্থান', 'Venue')}</dt><dd>${say(app.data.pages.home, 'venue')}</dd></dl>${paras(say(s, 'note'))}
    ${s.trailer && html`<section class="stack s"><h2>${t('ট্রেলার', 'Trailer')}</h2>${video(s.trailer, say(s, 'title'), s.poster)}</section>`}
    ${s.prices.length > 0 && html`<section class="card"><h2>${t('টিকিটের দাম', 'Ticket prices')}</h2><div>${s.prices.map((p) => html`<div class="price"><b>₹${num(p.price)}</b>${!plain && html`<span>${name[p.type]}</span>`}<span class="soft">${num(p.seats)} ${t('আসন', 'seats')}</span></div>`)}</div></section>`}${action}</div></div></div>`;
  },
  tickets() {
    const open = app.data.shows.filter((s) => s.year === current() && !started(s));
    if (!app.data.settings.requestsOpen || !open.length) return html`<div class="narrow stack"><h1>${formError('closed')}</h1><p class="soft">${t('আবার শুরু হলে এই পাতাতেই জানানো হবে।', 'We will announce it here when they open again.')}</p><a class="btn" href="/">${t('এ বছরের অনুষ্ঠান দেখুন', 'See this year’s programme')}</a></div>`;
    return html`<div class="narrow stack"><div class="stack s"><h1>${t('টিকিট নিতে আগ্রহী', 'Request tickets')}</h1><p class="soft">${t('আগ্রহ জানান, আয়োজকরা আপনাকে ফোন করবেন। অ্যাকাউন্ট লাগবে না।', 'Tell us you are interested and the organisers will call you. No account needed.')}</p></div>
    ${requestForm(field(t('কোন নাটক দেখবেন?', 'Which play?'), html`<select name="show">${open.map((s) => html`<option value="${s.id}">${say(s, 'title')}, ${day(s.startsAt)}, ${time(s.startsAt)}</option>`)}</select>`))}</div>`;
  },
  archive(y) {
    const year = pickYear(y, current()); if (!year) return soon(); const list = app.data.shows.filter((s) => s.year === year.year);
    return html`<div class="wide stack"><div class="stack s"><h1>${t('নাট্যপঞ্জি', 'Festival archive')}</h1><p class="soft">${t('প্রতি বছরের উৎসবে কী কী নাটক হয়েছে, এক জায়গায়।', 'Every play from every festival year, in one place.')}</p></div>${yearPicker('/archive', year.year)}<h2>${t('উৎসব', 'Festival')} ${num(year.year)}</h2>
    <div class="list">${list.length ? list.map((s) => html`<a class="line-item" href="/show/${s.id}">${s.poster && html`<img src="${s.poster}" alt="" loading="lazy">`}<span><b>${say(s, 'title')}</b><br><span class="dim">${say(s, 'group')}</span><br><span class="gold">${day(s.startsAt)}</span></span></a>`) : soon()}</div></div>`;
  },
  gallery(y) {
    const { photos, years } = app.data; const year = pickYear(y, years.find((x) => photos.some((p) => p.year === x.year))?.year); if (!year) return soon(); const list = photos.filter((p) => p.year === year.year);
    return html`<div class="stack"><div class="stack s"><h1>${t('গ্যালারি', 'Gallery')}</h1><p class="soft">${t('মঞ্চ, মহড়া আর দর্শকের মুহূর্ত, বছর ধরে সাজানো।', 'Moments from the stage, rehearsals and audience, year by year.')}</p></div><div class="narrow" style="margin:0">${yearPicker('/gallery', year.year)}</div><h2>${t('উৎসব', 'Festival')} ${num(year.year)}</h2>${paras(say(year, 'about'))}
    ${list.length ? html`<div class="photos">${list.map((p) => html`<figure>${p.video ? video(p.video, say(p, 'caption')) : html`<a href="${p.src}" target="_blank" rel="noopener"><img src="${p.src}" alt="${say(p, 'caption')}" loading="lazy"></a>`}${say(p, 'caption') && html`<figcaption>${say(p, 'caption')}</figcaption>`}</figure>`)}</div>` : soon()}</div>`;
  },
  journey() {
    const p = app.data.pages.about; const years = [...app.data.years].reverse().filter((y) => say(y, 'about') || app.data.shows.some((s) => s.year === y.year));
    return html`<div class="wide stack l"><h1>${t('আমাদের পথচলা', 'Our journey')}</h1>${p.image && html`<img class="poster" src="${p.image}" alt="">`}${paras(say(p, 'story')) || soon()}<div class="list">${years.map((y) => html`<div class="line-item"><h2 class="gold">${num(y.year)}</h2><div>${say(y, 'about') ? paras(say(y, 'about')) : html`<a href="/archive/${y.year}">${num(app.data.shows.filter((s) => s.year === y.year).length)} ${t('টি নাটক', 'plays')}</a>`}</div></div>`)}</div></div>`;
  },
  vision() { const p = app.data.pages.vision; return html`<div class="wide stack l"><h1>${t('আমাদের ভাবনা', 'Our vision')}</h1>${say(p, 'line') || say(p, 'more') ? html`<h2>${say(p, 'line')}</h2>${p.image && html`<img class="poster" src="${p.image}" alt="">`}${paras(say(p, 'more'))}` : soon()}</div>`; },
  team() {
    const { team, settings } = app.data;
    return html`<div class="stack"><div class="stack s"><h1>${t('আমাদের দল', 'Our team')}</h1><p class="soft">${t('যাঁরা এই উৎসব গড়ে তোলেন।', 'The people who make this festival.')}</p></div>${team.length ? html`<div class="team">${team.map((m) => html`<div>${m.photo ? html`<img src="${m.photo}" alt="${say(m, 'name')}" loading="lazy">` : html`<div class="face" aria-hidden="true">${[...say(m, 'name')][0]}</div>`}<h3>${say(m, 'name')}</h3><div class="gold">${postName(settings.posts, m.post)}</div></div>`)}</div>` : soon()}</div>`;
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
    <div>${say(p, 'hours') && part(t('কখন ফোন করবেন', 'Calling hours'), say(p, 'hours'))}${part(t('টিকিট বাতিল', 'Cancelling a ticket'), say(p, 'cancel') || t('এ বছর টিকিট বাতিল করতে ফোন করুন। অ্যাডমিন বাতিল করে দেবেন।', 'This year, please phone us to cancel. An admin will cancel it for you.'))}${p.email && part(t('ইমেল', 'Email'), html`<a href="mailto:${p.email}">${p.email}</a>`)}
    ${part(t('উৎসবের মঞ্চ', 'Festival venue'), html`${venue}<br><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(app.data.pages.home.venueEn ?? venue)}" target="_blank" rel="noopener">${t('ম্যাপে দেখুন', 'See it on the map')}</a>`)}</div></div>`;
  },
  legal(k) {
    const [bn, en] = { privacy: ['গোপনীয়তা নীতি', 'Privacy policy'], terms: ['শর্তাবলী', 'Terms and conditions'] }[k]; document.title = `${t(bn, en)} | ${brand()}`;
    // A line that starts with ## is a heading.
    return html`<div class="wide stack"><h1>${t(bn, en)}</h1>${say(app.data.pages[k], 'body').split(/\n+(?=## )/).map((part) => { const m = part.match(/^## (.*)\n?([\s\S]*)$/); return m ? html`<section class="stack s"><h2>${m[1]}</h2>${paras(m[2].trim())}</section>` : paras(part); })}</div>`;
  },
  login() {
    return html`<div class="narrow stack"><div class="stack s"><h1>${t('লগইন', 'Log in')}</h1></div><form class="card stack" data-form="login">${field(t('ইমেল', 'Email'), html`<input name="email" type="email" required autocomplete="username">`)}<div class="field" data-step="password">${field(t('পাসওয়ার্ড', 'Password'), html`<input name="password" type="password" autocomplete="current-password">`)}</div>
    <div class="field" data-step="code" hidden>${field(t('ইমেলে আসা কোড', 'Code from your email'), html`<input name="code" inputmode="numeric" autocomplete="one-time-code">`)}</div><div class="field" data-step="new" hidden>${field(t('নতুন পাসওয়ার্ড', 'New password'), html`<input name="fresh" type="password" autocomplete="new-password" minlength="10">`)}<span class="small dim">${loginError({ message: 'InvalidPasswordException' })}</span></div>
    <p class="error" role="alert" hidden></p><button class="btn full">${t('লগইন করুন', 'Log in')}</button><button type="button" class="link" data-forgot>${t('পাসওয়ার্ড ভুলে গেছি', 'I forgot my password')}</button></form></div>`;
  },
  missing: () => html`<div class="narrow stack"><h1>${t('পাতাটি পাওয়া গেল না', 'Page not found')}</h1><a class="btn" href="/">${t('হোমে ফিরুন', 'Go home')}</a></div>`,
};
const POSTS = { president: ['সভাপতি', 'President'], vicePresident: ['সহ-সভাপতি', 'Vice-president'], secretary: ['সম্পাদক', 'Secretary'], jointSecretary: ['যুগ্ম সম্পাদক', 'Joint secretary'], treasurer: ['কোষাধ্যক্ষ', 'Treasurer'], member: ['সদস্য', 'Member'] };
export const postName = (posts, id) => (POSTS[id] ? t(...POSTS[id]) : say(posts.find((p) => p.id === id), 'name'));

/* ---- moving around ---- */
export const render = async ({ keepScroll = false } = {}) => {
  const [, name = '', arg] = location.pathname.split('/').map(decodeURIComponent); document.title = brand();
  document.documentElement.lang = lang.now; header(); footer();
  if (!app.data) { page.innerHTML = views.login(); return; } // test site, not signed in yet
  if (name === 'admin') { if (!auth.in) return go('/login', true); page.innerHTML = html`<p>Loading…</p>`; const { openAdmin } = await import('./admin.js'); return openAdmin(page, arg || 'overview'); }
  const view = { '': 'home', show: 'show', tickets: 'tickets', archive: 'archive', gallery: 'gallery', journey: 'journey', vision: 'vision', team: 'team', support: 'support', contact: 'contact', login: 'login' }[name] ?? 'missing';
  page.innerHTML = ['privacy', 'terms'].includes(name) ? views.legal(name) : views[view](arg); if (!keepScroll) scrollTo(0, 0);
};
export const go = (path, replace) => { history[replace ? 'replaceState' : 'pushState']({}, '', path); return render(); };
export const reload = async () => { app.data = await api('GET', '/site'); };
addEventListener('popstate', () => render());

document.addEventListener('click', (e) => {
  const at = (s) => e.target.closest(s); let el;
  if ((el = at('[data-open]'))) { const on = el.getAttribute('aria-expanded') !== 'true'; closeMenus(el); el.setAttribute('aria-expanded', String(on)); el.nextElementSibling.hidden = !on; return; }
  if (!at('nav.menu') || at('nav.menu a')) closeMenus();
  if (at('[data-lang]')) { lang.set(lang.now === 'bn' ? 'en' : 'bn'); render({ keepScroll: true }); return; }
  if ((el = at('[data-video]'))) { const f = document.createElement('div'); f.className = 'video'; f.innerHTML = html`<iframe src="https://www.youtube-nocookie.com/embed/${el.dataset.video}?autoplay=1" title="${el.getAttribute('aria-label')}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; el.replaceWith(f); return; }
  if ((el = at('[data-showform]'))) { el.hidden = true; el.nextElementSibling.hidden = false; $('[name=name]', el.nextElementSibling).focus(); return; }
  if ((el = at('[data-kind]'))) { const f = el.closest('form'); f.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); f.kind.value = el.dataset.kind; return; }
  if (at('[data-forgot]')) return forgot(at('form'));
  el = at('a[href^="/"]'); if (el && !el.target && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(el.getAttribute('href')).then(() => page.focus({ preventScroll: true })); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const b = $('[data-open][aria-expanded=true]'); closeMenus(); b?.focus(); } });
document.addEventListener('change', (e) => { if (e.target.dataset.year) go(`${e.target.dataset.year}/${e.target.value}`); });
document.addEventListener('error', (e) => { const c = e.target.dataset?.cover; if (c) { e.target.dataset.cover = ''; e.target.src = c; } }, true);

const fail = (form, text) => { const p = $('.error', form); p.textContent = text; p.hidden = false; };
document.addEventListener('submit', async (e) => {
  const form = e.target; const kind = form.dataset.form; if (!kind) return; e.preventDefault();
  const button = $('button:not([type=button])', form); if (button.disabled) return; button.disabled = true; $('.error', form).hidden = true;
  const v = Object.fromEntries(new FormData(form));
  try {
    if (kind === 'login') await login(form, v);
    else {
      await api('POST', kind === 'request' ? '/requests' : '/offers', v);
      const done = document.createElement('div'); done.className = 'notice'; done.tabIndex = -1;
      done.innerHTML = html`<h2 class="gold">${t('ধন্যবাদ! আপনার কথা পেয়েছি।', 'Thank you! We have your details.')}</h2><p>${kind === 'request' ? t('আয়োজকরা ফোন করে টিকিট ও আসন নম্বর জানাবেন।', 'The organisers will phone you about your ticket and seat number.') : t('আয়োজকরা আপনাকে ফোন করবেন।', 'The organisers will call you.')}</p>`;
      form.replaceWith(done); done.focus();
    }
  } catch (err) { fail(form, kind === 'login' ? loginError(err) : formError(err.message)); } finally { button.disabled = false; }
});

/* ---- login steps ---- */
let step = {};
const showStep = (form, ...on) => form.querySelectorAll('[data-step]').forEach((d) => { d.hidden = !on.includes(d.dataset.step); });
const enter = async () => { step = {}; const me = await api('GET', '/admin/me').catch(() => null); if (!me) { auth.signOut(); throw new Error('NotAuthorizedException'); } await reload(); await go('/admin'); };
const login = async (form, v) => {
  const email = v.email.trim().toLowerCase();
  if (step.code) { await auth.resetWithCode(email, v.code.trim(), v.fresh); await auth.signIn(email, v.fresh); return enter(); }
  if (step.newPassword) { await step.newPassword(v.fresh); return enter(); }
  const r = await auth.signIn(email, v.password);
  if (r.newPassword) { step = r; showStep(form, 'new'); toast(t('এবার নিজের পাসওয়ার্ড ঠিক করুন।', 'Now choose your own password.')); return undefined; }
  return enter();
};
const forgot = async (form) => {
  const email = form.email.value.trim().toLowerCase(); if (!form.email.reportValidity()) return;
  try { await auth.sendCode(email); step = { code: true }; showStep(form, 'code', 'new'); toast(t('ইমেলে কোড পাঠানো হয়েছে।', 'We have emailed you a code.')); } catch (err) { fail(form, loginError(err)); }
};

/* ---- start ---- */
try {
  app.config = await api('GET', '/config'); setConfig(app.config); $('#ribbon').hidden = app.config.environment !== 'test';
  try { await reload(); } catch (e) { if (e.status !== 401) throw e; auth.signOut(); }
  await render();
  if (app.data && app.config.environment === 'live' && !mem.get('seen')) { mem.set('seen', 1); api('POST', '/visit', {}).catch(() => {}); }
} catch { header(); page.innerHTML = html`<div class="narrow stack"><h1>${t('ওয়েবসাইট খোলা গেল না', 'The website did not open')}</h1><p>${t('ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Check your connection and try again.')}</p><a class="btn" href="${location.pathname}" target="_self">${t('আবার চেষ্টা', 'Try again')}</a></div>`; }

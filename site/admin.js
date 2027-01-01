import { $, api, day, html, lang, raw, started, time, toast } from './lib.js';
import { app, forget, go, postName, reload } from './app.js';

let box; let me; let edit = {}; let tab;
const TABS = [['overview', 'Overview'], ['programmes', 'Add Programmes'], ['gallery', 'Gallery'], ['collections', 'Our Collections'], ['team', 'Our team'], ['contact', 'Contact us'], ['pages', 'Page text'], ['sponsor', 'Powered by'], ['song', 'Theme song'], ['requests', 'Ticket requests'], ['offers', 'Offers of support'], ['comments', 'Comments']];
const sel = (on) => (on ? raw('selected') : '');
const f = (label, name, value = '', more = '') => html`<label class="field"><span>${label}</span><input name="${name}" value="${value}" ${raw(more)}></label>`;
const area = (label, name, value = '') => html`<label class="field"><span>${label}</span><textarea name="${name}" maxlength="4000">${value}</textarea></label>`;
const pair = (label, name, o, big) => html`<div class="row end">${(big ? area : f)(`${label} (Bangla)`, `${name}Bn`, o?.[`${name}Bn`])}${(big ? area : f)(`${label} (English)`, `${name}En`, o?.[`${name}En`])}</div>`;
const photo = (label, name, value, w = '') => html`<div class="pick" data-photo="${name}"><img src="${value || ''}" alt="" ${value ? '' : raw('hidden')}><input type="hidden" name="${name}" value="${value ?? ''}"><label class="btn line sm full">${label}<input type="file" accept="image/*" hidden data-width="${w || 1600}"></label><span class="dim small">JPG, PNG or WebP</span></div>`;
const switchBox = (key, title, on, text, disabled) => html`<section class="card stack s"><div class="row between" style="flex-wrap:nowrap"><h2>${title}</h2><button class="switch" role="switch" aria-checked="${String(!!on)}" aria-label="${title}" data-switch="${key}" ${disabled ? raw('disabled') : ''}><i></i></button></div><p class="soft">${text}</p></section>`;
const act = (label, name, id, cls = 'line') => html`<button type="button" class="btn sm ${cls}" data-act="${name}" data-id="${id}">${label}</button>`;
const when = (iso, year) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), hour: 'numeric', minute: '2-digit', hour12: true });
const TYPES = { general: 'General', kids: 'Children', adult: 'Adult', senior: 'Senior', student: 'Student', guardian: 'Guardian', family: 'Family', 'family-2-2': 'Family 2+2', 'family-2-3': 'Family 2+3', 'family-3-2': 'Family 3+2', 'family-4-2': 'Family 4+2', 'family-4-4': 'Family 4+4' };
const priceRow = (p = { type: 'general', price: '', seats: '' }) => html`<div class="row end" data-price><label class="field"><span>Category</span><select data-k="type">${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}" ${sel(k === p.type)}>${l}</option>`)}${(app.data.settings.categories ?? []).map((c) => html`<option value="${c.id}" ${sel(c.id === p.type)}>${c.nameEn} (${c.nameBn})</option>`)}<option value="new">New category…</option></select></label><div class="row end grow" data-newcat hidden><label class="field"><span>New category (Bangla)</span><input data-k="nameBn" maxlength="60" placeholder="ফ্যামিলি ৩+৩"></label><label class="field"><span>New category (English)</span><input data-k="nameEn" maxlength="60" placeholder="Family 3+3"></label></div><label class="field"><span>Price (₹)</span><input data-k="price" inputmode="numeric" value="${p.price}"></label><label class="field"><span>Seats (if you know)</span><input data-k="seats" inputmode="numeric" value="${p.seats || ''}"></label><button type="button" class="btn line sm" data-act="dropPrice">Remove</button></div>`;
const yearSelect = (years, y) => html`<label class="field"><span>Year</span><select data-pickyear>${years.map((x) => html`<option ${sel(x.year === y)}>${x.year}</option>`)}</select></label>`;
const err = html`<p class="error" role="alert" hidden></p>`;

const crewRow = (c) => html`<div class="crew" data-crew>${[['postBn', 'Post (Bangla)', 'আলো'], ['nameBn', 'Name (Bangla)', ''], ['postEn', 'Post (English)', 'Lights'], ['nameEn', 'Name (English)', '']].map(([k, l, eg]) => html`<label class="field"><span>${l}</span><input data-c="${k}" maxlength="120" value="${c?.[k] ?? ''}" placeholder="${eg}"></label>`)}<button type="button" class="btn line sm" data-act="dropCrew">Remove</button></div>`;
/** Buttons that open the organiser's own WhatsApp, SMS or email with the message ready. */
const ways = (q) => { const m = encodeURIComponent(q.message); const seen = (k) => q.told?.[k] && raw(' ✓'); return html`<a class="btn line sm" data-told="whatsapp" data-id="${q.id}" href="https://wa.me/91${q.phone}?text=${m}" target="_blank" rel="noopener">WhatsApp${seen('whatsapp')}</a><a class="btn line sm" data-told="sms" data-id="${q.id}" href="sms:+91${q.phone}?&body=${m}">SMS${seen('sms')}</a>${q.email && html`<a class="btn line sm" data-told="email" data-id="${q.id}" href="mailto:${q.email}?subject=${encodeURIComponent('শ্যামপুর নাট্য উৎসব: আপনার টিকিট')}&body=${m}">Email${seen('email')}</a>`}`; };
const openTell = (q) => {
  const d = document.createElement('dialog'); d.lang = 'en'; d.setAttribute('aria-label', `Tell ${q.name}`);
  d.innerHTML = html`<div class="stack"><h2>Confirmed. Now tell ${q.name}</h2><p class="soft">Choose one. It opens with this message ready, and you press Send there.</p><p class="card pre" lang="bn">${q.message}</p><div class="row">${ways(q)}</div>${!q.email && html`<p class="small dim">No email address was given.</p>`}<p class="small dim">${q.mailed ? 'The admins have been emailed too.' : 'No email went to the admins this time.'}</p><div><button type="button" class="btn line sm" data-close>Close</button></div></div>`;
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
};
// AWS does not let anyone change its confirmation email, so this tells people what it is and what to press.
const TELL = `নমস্কার। শ্যামপুর নাট্য উৎসবের টিকিটের অনুরোধ আপনার ইমেলে পাঠাতে চাই।

"AWS Notification - Subscription Confirmation" নামে একটি ইংরেজি ইমেল আপনার কাছে গেছে। সেটি খুলে নীল রঙের "Confirm subscription" লেখায় একবার চাপ দিন। আর কিছু করতে হবে না।

ইমেল না পেলে Spam ফোল্ডার দেখুন। দুই দিনের মধ্যে করবেন।`;
const views = {
  overview() {
    const people = held['/admin/people']; const mail = me.superadmin ? held['/admin/notify'] : null; const testOn = held['/admin/test-site']?.on; const s = app.data.settings; const plays = app.data.shows.filter((x) => !started(x));
    return html`<h1>Overview</h1><p class="soft">Any admin can use these switches. They change the website straight away.</p>
      <section class="card stack s"><h2>Ticket requests</h2><p class="soft">Turn off a drama to stop its requests, for example when seats run out. Each one closes by itself 15 minutes after it starts.</p><div>${plays.map((x) => html`<div class="item-row"><div class="grow"><b>${x.titleEn}</b> <span class="dim">${x.titleBn}</span><div class="dim">${when(x.startsAt, true)}</div></div><span class="soft">${x.closed ? 'Closed' : 'Open'}</span><button class="switch" role="switch" aria-checked="${String(!x.closed)}" aria-label="Ticket requests: ${x.titleEn}" data-switch="requests" data-show="${x.id}"><i></i></button></div>`)}${!plays.length && html`<p class="soft">No dramas still to come.</p>`}</div></section>
      <div class="switches">
      ${switchBox('commentsOpen', 'Comments', s.commentsOpen, s.commentsOpen ? 'Open. Anyone can comment, without logging in.' : 'Closed. Nobody can write new comments.')}
      ${switchBox('checkComments', 'Check comments first', !!s.checkComments, s.checkComments ? 'On. A comment appears only after an admin approves it.' : 'Off. Comments appear at once, and admins can remove them. Comments with a link still wait for you.')}
      ${switchBox('bookingOpen', 'Online booking', false, 'Comes next season, with online payment.', true)}
      ${app.config.environment === 'test' ? html`<section class="card"><h2>Test site</h2><p class="soft">You are on the test site. Turn it off or on from the live site’s admin page.</p></section>` : testOn === undefined ? html`<section class="card"><h2>Test site</h2><p class="soft">Checking…</p></section>` : testOn === null ? html`<section class="card"><h2>Test site</h2><p class="soft">Not set up yet.</p></section>` : switchBox('testSite', 'Test site', testOn, testOn ? 'Running. Anyone with the link can open it.' : 'Off. Changes here take a few minutes to reach everyone.')}</div>
      <section class="stack s"><h2>WhatsApp and SMS about ticket requests</h2><p class="soft">Right after asking for a ticket, visitors can send WhatsApp or SMS to these numbers with their details already written. It goes from their phone and costs you nothing, but they choose whether to send it. Visitors can see these numbers.</p><form class="row end" data-save="phone">${f('Name', 'name', '', 'required maxlength="60"')}${f('Mobile number', 'phone', '', 'type="tel" required maxlength="20" placeholder="98765 43210"')}<button class="btn">Add number</button>${err}</form><div>${(s.phones ?? []).map((p) => html`<div class="item-row"><div class="grow"><b>${p.name}</b><div class="dim">${p.phone}</div></div>${act('Remove', 'removePhone', p.phone)}</div>`)}${!s.phones?.length && html`<p class="soft">No numbers yet, so visitors are not offered this.</p>`}</div></section>
      ${mail && html`<section class="stack s"><h2>Emails about ticket requests</h2><p class="soft">These people get an email with the name and phone number for every ticket request. Each must first press “Confirm subscription” in an email from AWS Notifications, within two days.</p><form class="row end" data-save="notify">${f('Email address', 'email', '', 'type="email" required')}<button class="btn">Add address</button>${err}</form><div>${mail.map((p) => html`<div class="item-row"><div class="grow"><b>${p.email}</b><div class="dim">${{ on: 'Receiving emails', waiting: 'Waiting for them to press Confirm in the email', stopped: 'Not receiving. The email was not confirmed in time, or was unsubscribed. Send it again.' }[p.state]}</div></div>${p.state !== 'on' && act('Send again', 'notifyAgain', p.email)}${act('Remove', 'notifyRemove', p.email)}</div>`)}${!mail.length && html`<p class="soft">Nobody yet. Requests still appear under Ticket requests.</p>`}</div>
        ${mail.some((p) => p.state === 'waiting') && html`<div class="card stack s"><h3>Tell them what to press</h3><p class="soft">The confirmation email comes from AWS in English, and its words cannot be changed. Send this message to whoever is waiting.</p><p class="pre" lang="bn">${TELL}</p><div class="row"><a class="btn sm" href="https://wa.me/?text=${encodeURIComponent(TELL)}" target="_blank" rel="noopener">Send on WhatsApp</a>${act('Copy message', 'copyTell', '')}</div></div>`}
        ${mail.length > 0 && html`<details><summary>Emails stop by themselves?</summary><form class="stack s" data-save="notifyLink"><p class="soft">Some mail programs unsubscribe on their own. Press Send again, then do not open the link in the email. Copy it and paste it here.</p>${f('“Confirm subscription” link', 'link', '', 'required')}${err}<div><button class="btn sm">Confirm</button></div></form></details>`}</section>`}
      <section class="stack s"><h2>Admins</h2>${me.superadmin && html`<form class="row end" data-save="invite">${f('Invite by email', 'email', '', 'type="email" required')}<button class="btn">Invite admin</button>${err}</form>`}<div>${people.map((p) => html`<div class="item-row"><div class="grow"><b>${p.email}</b><div class="dim">${p.superadmin ? 'Super admin' : 'Admin'}${p.waiting ? ', invited, not signed in yet' : ''}</div></div>${me.superadmin && !p.superadmin && act('Remove', 'removeAdmin', p.email)}</div>`)}</div></section>`;
  },
  programmes() {
    const years = held['/admin/years']; const y = years.find((x) => x.year === edit.year) ?? years[0]; edit.year = y.year; const shows = app.data.shows.filter((s) => s.year === y.year); const s = app.data.shows.find((x) => x.id === edit.show);
    const home = app.data.pages.home; const cats = app.data.settings.categories ?? [];
    const form = html`<form class="card stack" data-save="show" id="edit"><h2>${s ? `Edit ${s.titleEn}` : 'Add a drama'}</h2><p class="soft">In the English boxes, write the Bangla name in English letters. Do not translate it: আরণ্যক is Aranyak, নান্দীকার is Nandikar.</p>${pair('Drama name', 'title', s)}${pair('Group name', 'group', s)}${pair('Writer name', 'writer', s)}${pair('Director name', 'director', s)}
      <h3>Other people (optional)</h3><p class="soft">Lights, music, stage design, actors: a post and a name for each.</p><div class="stack" data-crewlist>${(s?.crew ?? []).map((c) => crewRow(c))}</div><div>${act('Add another person', 'addCrew', '')}</div>
      <div class="row end">${f('Date', 'date', s?.startsAt.slice(0, 10), 'type="date" required')}${f('Time (India)', 'time', s?.startsAt.slice(11, 16), 'type="time" required')}</div>${pair('Venue', 'venue', s?.venueBn || s?.venueEn ? s : home)}
      <h3>Ticket prices</h3><div class="stack" data-prices>${(s?.prices ?? [undefined]).map((p) => priceRow(p))}</div><div>${act('Add another price', 'addPrice', '')}</div>
      <h3>Picture of the drama</h3>${photo('Choose picture', 'poster', s?.poster)}${f('YouTube link of the trailer', 'trailer', s?.trailer && `https://youtu.be/${s.trailer}`, 'placeholder="https://youtu.be/…"')}${pair('Note (optional)', 'note', s, true)}
      <p class="soft">The date decides the festival year. “This year’s programme” on the home page always shows the newest year that has a drama.</p>${err}<div class="row"><button class="btn">${s ? 'Save changes' : 'Publish drama'}</button>${s && act('Cancel', 'cancelEdit', '')}</div></form>`;
    if (s) return html`<h1>Add Programmes</h1>${form}`;
    return html`<h1>Add Programmes</h1><p class="soft">Press Edit to change a drama, or <button type="button" class="link" data-act="toForm">add a new one</button>.</p>
      <section class="stack"><div class="row end between"><h2>Dramas in ${y.year}</h2>${yearSelect(years, y.year)}</div><div class="plays">${shows.map((x) => html`<div class="play-row">${x.poster ? html`<img class="thumb" src="${x.poster}" alt="">` : html`<span class="thumb"></span>`}<div class="grow"><b>${x.titleEn}</b><div class="soft">${x.groupEn || (x.groupBn && html`<span class="error">English group name missing</span>`)}</div><div class="dim small">${[x.titleBn, x.groupBn].filter(Boolean).join(', ')}</div><div class="dim small">${when(x.startsAt, true)}</div></div><div class="row">${act('Edit', 'editShow', x.id)}${act('Remove', 'removeShow', x.id)}</div></div>`)}${!shows.length && html`<p class="soft">No dramas yet.</p>`}</div></section>
      ${form}
      <section class="stack"><h2>Festival years</h2><form class="card stack" data-save="yearText"><h3>About ${y.year}</h3>${pair('Which year of the festival', 'edition', y)}${pair('About this year', 'about', y, true)}<label class="row"><input type="checkbox" name="published" style="width:24px;min-height:24px" ${y.published ? raw('checked') : ''}> Show ${y.year} on the website</label>${err}<div><button class="btn">Save</button></div></form>
      <form class="row end" data-save="year">${f('Add a year without dramas, for its photos', 'year', '', 'inputmode="numeric" placeholder="2023" required pattern="20[0-9][0-9]"')}<button class="btn line">Create year</button>${err}</form></section>
      ${cats.length > 0 && html`<section><h2>Your own ticket categories</h2>${cats.map((c) => html`<div class="item-row"><div class="grow">${c.nameBn} (${c.nameEn})</div>${act('Remove', 'removeCategory', c.id)}</div>`)}</section>`}`;
  },
  gallery() {
    const years = held['/admin/years']; const y = years.find((x) => x.year === edit.year) ?? years[0]; edit.year = y.year; const list = app.data.photos.filter((p) => p.year === y.year); const albums = app.data.albums.filter((a) => a.year === y.year);
    const film = (p) => !!(p.video || p.file || p.facebook); const kind = edit.kind ?? 'photos'; const at = (p) => (albums.some((a) => a.id === p.album && (a.type === 'videos') === film(p)) ? p.album : 'other');
    const names = (type) => [...albums.filter((a) => a.type === type).map((a) => [a.id, a.nameEn || a.nameBn]), ['other', 'All other']]; const pick = (type, now) => names(type).map(([k, l]) => html`<option value="${k === 'other' ? '' : k}" ${sel(k === (now || 'other'))}>${l}</option>`);
    if (!names(kind).some(([k]) => k === edit.album)) edit.album = ''; for (const k of ['photos', 'videos']) if (!albums.some((a) => a.id === edit[`into-${k}`] && a.type === k)) edit[`into-${k}`] = '';
    const all = list.filter((p) => film(p) === (kind === 'videos')); const seen = all.filter((p) => !edit.album || at(p) === edit.album); edit.ticks = new Set([...(edit.ticks ?? [])].filter((id) => seen.some((p) => p.id === id))); const one = kind === 'videos' ? 'video' : 'photo';
    return html`<h1>Gallery</h1><div class="row end">${yearSelect(years, y.year)}</div>
      <section class="card stack"><h2>Albums in ${y.year}</h2><p class="soft">A photo album holds photos and a video album holds videos. Whatever is in no album is shown under “All other”. Removing an album never removes what is inside; it goes back to “All other”.</p>
        ${[['photos', 'Photo albums'], ['videos', 'Video albums']].map(([type, title]) => html`<div><h3>${title}</h3>${albums.filter((a) => a.type === type).map((a) => html`<form class="album-row" data-save="album" data-id="${a.id}">${f('Album name (Bangla)', 'nameBn', a.nameBn, 'maxlength="80"')}${f('Album name (English)', 'nameEn', a.nameEn, 'maxlength="80"')}<span class="dim">${list.filter((p) => at(p) === a.id).length} inside</span><div class="row"><button class="btn sm">Save</button>${act('Remove', 'removeAlbum', a.id)}</div>${err}</form>`)}${!albums.some((a) => a.type === type) && html`<p class="soft">None yet.</p>`}</div>`)}
        <form class="album-row" data-save="album" data-id="new"><label class="field"><span>New album for</span><select name="type"><option value="photos">Photos</option><option value="videos" ${sel(edit.newType === 'videos')}>Videos</option></select></label>${f('Album name (Bangla)', 'nameBn', '', 'maxlength="80"')}${f('Album name (English)', 'nameEn', '', 'maxlength="80"')}<button class="btn sm">Add album</button>${err}</form></section>
      <section class="card stack"><h2>Add photos</h2><div class="row end"><label class="field"><span>Put them in this photo album</span><select data-into="photos">${pick('photos', edit['into-photos'])}</select></label><label class="btn">Upload photos<input type="file" accept="image/*" multiple hidden data-gallery></label></div><p class="soft">JPG, PNG or WebP. Any size; they are made smaller for you.</p></section>
      <section class="card stack"><h2>Add videos</h2><div class="row end"><label class="field"><span>Put it in this video album</span><select data-into="videos">${pick('videos', edit['into-videos'])}</select></label><label class="btn">Upload a video<input type="file" accept="video/*" hidden data-film></label></div><form class="row end" data-save="video">${f('Or a YouTube or Facebook link', 'video', '', 'maxlength="500" inputmode="url" placeholder="https://youtu.be/… or https://www.facebook.com/…/videos/…" required')}<button class="btn line">Add link</button>${err}</form><p class="soft"><b>Facebook:</b> the video must be Public. Facebook does not let some videos play on other websites, often because of the music in them, so play it once on the website after adding it. If it says “Unavailable”, upload the video or put it on YouTube.</p><p class="soft"><b>Uploads:</b> MP4, MOV or WebM, up to 5 minutes. iPhone and Mac videos usually work. One that would not play on every phone is converted here first, which takes as long as the video itself. For longer videos, use a YouTube link, or add a recorded play under Our Collections.</p></section>
      ${list.length > 0 && html`<section class="stack"><h2>Sort into albums</h2><div class="row end"><label class="field"><span>Show</span><select data-seekind>${[['photos', 'Photos'], ['videos', 'Videos']].map(([k, l]) => html`<option value="${k}" ${sel(k === kind)}>${l} (${list.filter((p) => film(p) === (k === 'videos')).length})</option>`)}</select></label><label class="field"><span>Album</span><select data-seealbum><option value="">All ${one} albums</option>${names(kind).map(([k, l]) => html`<option value="${k}" ${sel(k === edit.album)}>${l} (${all.filter((p) => at(p) === k).length})</option>`)}</select></label></div>
      ${seen.length ? html`<p class="soft">Tick the ones that belong together, then choose their album at the bottom of the screen.</p>` : html`<p class="soft">Nothing here.</p>`}
      <div class="photos edit">${seen.map((p) => html`<form class="card stack s" data-save="caption" data-id="${p.id}"><label class="tick"><input type="checkbox" data-tick="${p.id}" ${edit.ticks.has(p.id) ? raw('checked') : ''}>Tick this ${one}</label>${p.file && html`<video class="film" controls playsinline preload="none" poster="${p.src}" src="${p.file}"></video>`}${p.facebook ? html`<div class="stack s" data-photo><a href="/photo/${p.id}">Facebook video: open and play it</a><img ${p.src ? '' : raw('hidden')} src="${p.src}" alt=""><input type="hidden" name="src" value="${p.src}"><label class="btn line sm">${p.src ? 'Change cover picture' : 'Add a cover picture'}<input type="file" accept="image/*" hidden data-width="1280"></label></div>` : html`<img ${p.file ? raw('hidden') : ''} src="${p.src || `https://i.ytimg.com/vi/${p.video}/hqdefault.jpg`}" alt="" loading="lazy">`}<label class="field"><span>Album</span><select name="album">${pick(kind, at(p))}</select></label>${['Bn', 'En'].map((l) => html`<label class="field"><span>Description (${l === 'Bn' ? 'Bangla' : 'English'})</span><textarea name="caption${l}" rows="5" maxlength="2000">${p[`caption${l}`]}</textarea></label>`)}${err}<div class="row"><button class="btn sm">Save</button>${act('Remove', 'removePhoto', p.id)}</div></form>`)}</div>
      ${seen.length > 0 && html`<div class="tickbar"><b data-ticked>${edit.ticks.size} ticked</b><button type="button" class="btn line sm" data-act="tickAll">Tick all shown</button><button type="button" class="btn line sm" data-act="tickNone">Clear</button><label class="field"><span>Move to</span><select data-moveto>${pick(kind, edit.moveTo)}</select></label><button type="button" class="btn sm" data-act="moveTicked">Move</button></div>`}</section>`}
      ${!list.length && html`<p class="soft">No photos or videos for ${y.year} yet. The description of the year is under Add Programmes, Festival years.</p>`}`;
  },
  collections() {
    const { films } = app.data; const c = films.find((x) => x.id === edit.film); const title = (x) => x.titleEn || x.titleBn; const from = (x) => (x.youtube ? 'YouTube' : x.facebook ? 'Facebook' : 'Uploaded video');
    const form = html`<form class="card stack" data-save="film" data-id="${c?.id ?? 'new'}" id="edit"><h2>${c ? `Edit ${title(c)}` : 'Add a play or film'}</h2>${pair('Title', 'title', c)}${pair('Description', 'note', c, true)}
      ${f('YouTube or Facebook link', 'link', c?.youtube ? `https://youtu.be/${c.youtube}` : c?.facebook, 'maxlength="500" inputmode="url" placeholder="https://youtu.be/… or https://www.facebook.com/…/videos/…"')}
      <div class="stack s"><b>Or upload the video</b><div class="row"><label class="btn line">Choose a video<input type="file" accept="video/*" hidden data-filmfile></label><span class="soft" data-filmname>${c?.file ? 'A video is uploaded.' : 'No video chosen.'}</span></div><input type="hidden" name="file" value="${c?.file}"></div>
      <ul class="soft formats"><li><b>YouTube</b> is best for a full play. It plays smoothly on slow phones. The video can be “Unlisted”, but not “Private”, and embedding must be allowed.</li><li><b>Facebook:</b> the video must be Public. Open it in a browser and copy the link from the address bar. Facebook does not let some videos play on other websites, often because of the music in them, so play it once after adding it. If it says “Unavailable”, upload the video or put it on YouTube.</li><li><b>Upload:</b> MP4, MOV or WebM up to 2 GB. Keep this page open until it finishes; a full play can take a long time.</li></ul>
      <div class="stack s"><b>Cover picture (optional)</b><div class="row" data-photo><img class="thumb" ${c?.cover ? '' : raw('hidden')} src="${c?.cover}" alt=""><input type="hidden" name="cover" value="${c?.cover}"><label class="btn line">Choose a picture<input type="file" accept="image/*" hidden data-width="1280"></label></div><p class="soft">Facebook gives no picture, so a cover helps there. For an uploaded video one is made for you.</p></div>
      ${err}<div class="row"><button class="btn">${c ? 'Save changes' : 'Add to Our Collections'}</button>${c && act('Cancel', 'cancelFilm')}</div></form>`;
    if (c) return html`<h1>Our Collections</h1>${form}`;
    return html`<h1>Our Collections</h1><p class="soft">Recorded plays and films. Visitors watch them on the website, newest first.</p>${films.length > 0 && html`<div>${films.map((x) => html`<div class="play-row film-row">${(x.cover || x.youtube) ? html`<img class="thumb" src="${x.cover || `https://i.ytimg.com/vi/${x.youtube}/hqdefault.jpg`}" alt="">` : html`<span class="thumb"></span>`}<div class="grow"><b>${title(x)}</b><div class="dim small">${from(x)}</div><a class="small" href="/collections/${x.id}">Open on the website</a></div><div class="row">${act('Edit', 'editFilm', x.id)}${act('Remove', 'removeFilm', x.id)}</div></div>`)}</div>`}${form}`;
  },
  team() {
    const { team, settings: { posts } } = app.data; const m = team.find((x) => x.id === edit.member);
    return html`<h1>Our team</h1><form class="card stack" data-save="member" id="edit"><h2>${m ? `Edit ${m.nameBn}` : 'Add a team member'}</h2><div class="row" style="align-items:flex-start">${photo('Choose photo', 'photo', m?.photo, 700)}<div class="stack grow" style="flex-basis:300px">${pair('Name', 'name', m)}<label class="field"><span>Post</span><select name="post">${posts.map((p) => html`<option value="${p.id}" ${sel(p.id === m?.post)}>${p.nameEn ? `${p.nameBn} (${p.nameEn})` : postName(posts, p.id)}</option>`)}</select></label>
      <h3>Contact details (optional)</h3><p class="soft">Only what you fill in is shown, and everyone can see it, so please ask the person first.</p><div class="row end">${f('Phone number', 'phone', m?.phone, 'type="tel" maxlength="20" placeholder="98765 43210"')}${f('WhatsApp number', 'whatsapp', m?.whatsapp, 'type="tel" maxlength="20" placeholder="98765 43210"')}${f('Email', 'email', m?.email, 'type="email" maxlength="200"')}</div><div class="row end">${f('Facebook link', 'facebook', m?.facebook, 'maxlength="300" inputmode="url" placeholder="https://www.facebook.com/…"')}${f('YouTube channel link', 'youtube', m?.youtube, 'maxlength="300" inputmode="url" placeholder="https://www.youtube.com/@…"')}</div></div></div>${err}<div class="row"><button class="btn">${m ? 'Save changes' : 'Add to team'}</button>${m && act('Cancel', 'cancelEdit', '')}</div></form>
      <form class="card stack" data-save="post"><h2>Add post</h2><p class="soft">For a position that is not in the list yet.</p>${pair('Post', 'name', null)}${err}<div><button class="btn line">Add post</button></div></form>
      <section><h2>Shown on the website</h2>${team.map((x, i) => html`<div class="item-row">${x.photo && html`<img class="thumb" src="${x.photo}" alt="">`}<div class="grow"><b>${x.nameBn}</b><div class="dim">${postName(posts, x.post)}</div></div>${i > 0 && act('Move up', 'up', x.id)}${act('Edit', 'editMember', x.id)}${act('Remove', 'removeMember', x.id)}</div>`)}${!team.length && html`<p class="soft">Nobody added yet.</p>`}</section>`;
  },
  sponsor() {
    const years = held['/admin/years']; const y = years.find((x) => x.year === edit.year) ?? years[0]; edit.year = y.year; const set = y.sponsorBn !== undefined; const last = years.find((x) => x.year < y.year && x.sponsorBn !== undefined);
    return html`<h1>Powered by</h1><p class="soft">Shown at the bottom of every page. Each festival year has its own, and the website shows the one for the newest programme.</p><div class="row end">${yearSelect(years, y.year)}</div>
      ${!set && html`<p class="notice">Nothing saved for ${y.year} yet.${last ? ` Until you save, the website keeps showing the one from ${last.year}.` : ''}</p>`}
      <form class="card stack" data-save="sponsor"><h2>${y.year}</h2><div class="row" style="align-items:flex-start">${photo('Choose logo', 'sponsorLogo', y.sponsorLogo, 500)}<div class="stack grow" style="flex-basis:300px">${pair('Name', 'sponsor', y)}${pair('Address', 'sponsorAddress', y)}</div></div><p class="soft">Leave the names empty and save to show no sponsor for ${y.year}.</p>${err}<div><button class="btn">Publish</button></div></form>`;
  },
  song() {
    const years = held['/admin/years']; const y = years.find((x) => x.year === edit.year) ?? years[0]; edit.year = y.year;
    return html`<h1>Theme song</h1><p class="soft">Visitors get a “Play the theme song” button on the home page. Each festival year has its own song, and the website plays the one for the newest programme. Without a song there is no button.</p><div class="row end">${yearSelect(years, y.year)}</div>
      <div class="card stack"><h2>${y.year}</h2>${y.song ? html`<audio controls preload="none" src="${y.song}" style="width:100%"></audio>` : html`<p class="notice">No song for ${y.year} yet.</p>`}<div class="row"><label class="btn">${y.song ? 'Replace the song' : 'Upload a song'}<input type="file" accept=".mp3,.m4a,.wav,audio/*" hidden data-songfile></label>${y.song && act('Remove', 'removeSong', y.year)}</div>
      <p class="soft">MP3, M4A or WAV, up to 20 MB. MP3 is best, because it opens fastest on phones. The song appears on the website as soon as it is uploaded. Please use only music that the festival is allowed to publish.</p></div>`;
  },
  contact() {
    const p = app.data.pages.contact ?? {}; const s = app.data.settings;
    return html`<h1>Contact us</h1><p class="soft">Everything on the Contact us page. Whatever you leave empty is not shown. The venue there is the usual venue, under Page text, Home.</p>
      <form class="card stack" data-save="contact"><h2>Phone, WhatsApp and email</h2><div class="row end">${f('Phone number', 'phone', p.phone)}${f('WhatsApp number', 'whatsapp', p.whatsapp)}${f('Email', 'email', p.email, 'type="email"')}</div>${pair('Calling hours', 'hours', p)}<h2>Facebook and YouTube</h2><p class="soft">Add the link of the festival’s page and channel. The icons then appear at the bottom of every page, under About us, Contact us and Support. To take an icon away, empty its box and press Publish.</p><div class="row end">${f('Facebook page link', 'facebook', s.social?.facebook, 'maxlength="300" inputmode="url" placeholder="https://www.facebook.com/…"')}${f('YouTube channel link', 'youtube', s.social?.youtube, 'maxlength="300" inputmode="url" placeholder="https://www.youtube.com/@…"')}</div>${err}<div><button class="btn">Publish</button></div></form>`;
  },
  pages() {
    const names = { etiquette: 'Hall etiquette', support: 'Support', about: 'About us', vision: 'Vision', home: 'Home', privacy: 'Privacy policy', terms: 'Terms and conditions' }; const k = edit.page ?? 'etiquette'; const p = app.data.pages[k] ?? {};
    const form = { support: () => html`${pair('Sponsorship', 'sponsor', p, true)}${pair('Donations', 'donate', p, true)}${pair('Volunteering', 'volunteer', p, true)}`,
      about: () => html`${photo('Choose photo', 'image', p.image)}${pair('Our story', 'story', p, true)}<p class="soft">What happened in each year is under Add Programmes, Festival years.</p>`,
      vision: () => html`${photo('Choose photo', 'image', p.image)}${pair('Vision in one sentence', 'line', p)}${pair('More about it', 'more', p, true)}`,
      ...Object.fromEntries(['privacy', 'terms', 'etiquette'].map((x) => [x, () => html`<p class="soft">${x === 'etiquette' ? 'Shown under Tickets, Hall etiquette. ' : ''}Start a line with ## to make it a heading.</p>${['Bn', 'En'].map((l) => html`<label class="field"><span>${l === 'Bn' ? 'Bangla' : 'English'}</span><textarea name="body${l}" rows="16" maxlength="20000">${p[`body${l}`]}</textarea></label>`)}`])),
      home: () => html`${pair('Usual venue', 'venue', p)}<p class="soft">The sponsor at the bottom of every page is under Powered by.</p>` }[k]();
    return html`<h1>Page text</h1><p class="soft">Pick a page, fill in the form and publish. No code change is needed. If one language is empty, visitors see the other.</p><div class="row">${Object.entries(names).map(([id, l]) => html`<button type="button" class="btn line sm" data-act="page" data-id="${id}" aria-pressed="${String(id === k)}">${l}</button>`)}</div><form class="card stack" data-save="page" data-id="${k}">${form}${err}<div><button class="btn">Publish</button></div></form>`;
  },
  requests() {
    const all = held['/admin/requests']; const name = (id) => app.data.shows.find((s) => s.id === id); const list = all.filter((q) => !edit.filter || q.show === edit.filter);
    return html`<h1>Ticket requests</h1><p class="soft">Call people back, choose the status and press Submit. After Confirmed, you can tell them by WhatsApp, SMS or email with a message that is ready to send; ✓ means that button was pressed. If someone phones to say they are not coming, press Remove.</p><div class="row end"><label class="field grow"><span>Drama</span><select data-filter><option value="">All dramas (${all.length})</option>${app.data.shows.filter((s) => all.some((q) => q.show === s.id)).map((s) => html`<option value="${s.id}" ${sel(s.id === edit.filter)}>${s.titleEn} (${all.filter((q) => q.show === s.id).length})</option>`)}</select></label>${act('Download list', 'csv', '')}</div>
      <div class="stack asks">${list.map((q) => html`<form class="card ask" data-save="request" data-id="${q.id}"><div><b>${q.name}</b><a href="tel:+91${q.phone}">${q.phone}</a>${q.email && html`<span class="dim">${q.email}</span>`}${q.area && html`<span class="dim">${q.area}</span>`}</div><div><b>${name(q.show)?.titleEn ?? q.show}</b>${name(q.show) && html`<span class="dim small">${name(q.show).titleBn}</span><span>${when(name(q.show).startsAt, true)}</span>`}<span class="dim small">Asked ${when(q.at)}</span></div><div class="set"><select name="status" aria-label="Status for ${q.name}">${['new', 'called', 'confirmed'].map((x) => html`<option value="${x}" ${sel(x === q.status)}>${x[0].toUpperCase() + x.slice(1)}</option>`)}</select><button class="btn sm">Submit</button></div><div class="ways">${ways(q)}${act('Remove', 'removeRequest', q.id)}</div></form>`)}${!list.length && html`<p class="soft">No requests yet.</p>`}</div>`;
  },
  offers() {
    const all = held['/admin/offers']; const kinds = { sponsor: 'Sponsor', donate: 'Donation', volunteer: 'Volunteer' };
    return html`<h1>Offers of support</h1><div>${all.map((o) => html`<div class="item-row"><div class="grow"><b>${o.name}</b><div><a href="tel:+91${o.phone}">${o.phone}</a></div><div class="dim small">Sent ${when(o.at)}</div></div><div class="grow"><b class="gold">${kinds[o.kind]}</b><div class="soft pre">${o.message}</div></div>${o.status === 'called' ? html`<span class="soft">Called</span>` : act('Mark as called', 'called', o.id)}</div>`)}${!all.length && html`<p class="soft">Nobody has written yet.</p>`}</div>`;
  },
  comments() {
    const all = held['/admin/comments']; const order = { new: 0, approved: 1, hidden: 1 }; const list = [...all].sort((a, b) => order[a.status] - order[b.status]); const waiting = all.filter((c) => c.status === 'new').length;
    const about = (on) => { const [, k, id] = on.match(/^(show|photo|year)-(.*)$/); return k === 'show' ? app.data.shows.find((s) => s.id === id)?.titleEn ?? 'Removed show' : k === 'year' ? `Festival ${id}` : `Photo: ${app.data.photos.find((p) => p.id === id)?.captionBn || 'no description'}`; };
    return html`<h1>Comments</h1><p class="soft">${waiting ? `${waiting} waiting for you.` : 'Nothing is waiting.'} ${app.data.settings.checkComments ? 'A comment appears only after you approve it.' : 'Comments appear at once, except those with a link. Hide or delete any that should not be there.'}</p><div>${list.map((c) => html`<div class="item-row"><div class="grow"><b>${c.name || 'Organiser'}</b> <span class="dim small">${c.email || 'Not logged in'}</span><p class="pre">${c.text}</p><div class="dim small">${about(c.on)}, ${when(c.at)}</div></div><b class="gold">${{ new: 'Waiting', approved: 'Shown', hidden: 'Hidden' }[c.status]}</b>${c.status !== 'approved' && act('Approve', 'approve', c.id, '')}${c.status !== 'hidden' && act('Hide', 'hide', c.id)}${act('Delete', 'dropComment', c.id)}</div>`)}${!all.length && html`<p class="soft">No comments yet.</p>`}</div>`;
  },
};

/* ---- opening a page: show at once what we already have, then fetch it again quietly ---- */
const NEEDS = { overview: () => ['/admin/people', ...(me.superadmin ? ['/admin/notify'] : [])], programmes: () => ['/admin/years'], gallery: () => ['/admin/years'], sponsor: () => ['/admin/years'], song: () => ['/admin/years'], requests: () => ['/admin/requests'], offers: () => ['/admin/offers'], comments: () => ['/admin/comments'] };
let held = {}; const asked = {}; let touched = false; let turn = 0;
const needs = () => NEEDS[tab]?.() ?? [];
const load = async (path) => { const n = asked[path] = (asked[path] ?? 0) + 1; const mine = held; const v = await api('GET', path); if (n === asked[path] && mine === held) held[path] = v; };
const loadAll = (paths) => Promise.all(paths.map(load));
const typing = () => touched || !!document.activeElement?.closest?.('#work form');
const draw = async () => {
  const ready = needs().every((p) => p in held); touched = false;
  box.innerHTML = html`<div class="admin" lang="en"><nav class="side" aria-label="Admin">${TABS.map(([k, l]) => html`<a href="/admin/${k}" ${k === tab ? raw('aria-current="page"') : ''}>${l}</a>`)}<button class="btn line sm" data-act="signOut">Log out</button></nav><section class="stack l" id="work" ${ready ? '' : raw('aria-busy="true"')}>${ready ? views[tab]() : html`<h1>${TABS.find(([k]) => k === tab)[1]}</h1><p class="soft">Loading…</p>`}</section></div>`;
  return ready;
};
const askTestSite = () => { if (app.config.environment !== 'live') return; load('/admin/test-site').catch(() => { held['/admin/test-site'] ??= { on: null }; }).then(() => { if (tab === 'overview' && box.isConnected && $('.admin', box) && !typing()) draw(); }); };
export const openAdmin = async (el, name) => {
  const next = views[name] ? name : 'overview'; if (next !== tab) edit = { year: edit.year }; const first = me?.email !== app.me.email; if (first) held = {};
  tab = next; box = el; me = app.me; const now = ++turn; const here = () => now === turn && box.isConnected && !!$('.admin', box);
  const shown = await draw(); scrollTo(0, 0); const seen = JSON.stringify([app.data, needs().map((p) => held[p])]);
  try {
    if (tab === 'overview') askTestSite();
    await Promise.all([loadAll(needs()), ...(Date.now() - app.at > 5000 ? [reload()] : [])]);
    // Never redraw over something that is being typed.
    if (here() && (!shown || (!typing() && seen !== JSON.stringify([app.data, needs().map((p) => held[p])])))) await draw();
    if (first) for (const p of ['/admin/years', '/admin/requests', '/admin/offers', '/admin/comments', '/admin/people', ...(me.superadmin ? ['/admin/notify'] : [])]) if (!(p in held)) load(p).catch(() => {}); // so the other pages open at once
  } catch (e) { console.error(e);
    if (e.status === 401) { forget(); return go('/login', true); }
    if (here() && !shown) $('#work').innerHTML = html`<p class="error">Could not load this page. Check your connection and try again.</p>`;
  }
  return undefined;
};
const saved = async (text = 'Saved') => { await Promise.all([reload(), loadAll(needs())]); await draw(); toast(text); };

// Photos are made smaller here first: quicker on a phone, and hidden location data is dropped.
const sendJpeg = async (c) => (await api('POST', '/admin/upload', { data: c.toDataURL('image/jpeg', 0.85).split(',')[1] })).src;
/* ---- videos: sent as they are if every phone can play them, otherwise converted here first ---- */
/** Sends a file straight to the bucket, at the one-time address that the API gave. */
const put = (url, file, type, what) => new Promise((ok, no) => {
  const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('content-type', type); x.upload.onprogress = (e) => toast(`Uploading ${what}, ${Math.round((e.loaded / e.total) * 100)}%. Please keep this page open.`);
  x.onload = () => (x.status === 200 ? ok() : no(new Error(`The ${what} did not upload (${x.status}). Please try again.`))); x.onerror = () => no(new Error('The connection broke. Please try again.')); x.send(file);
});
/** The type goes by the end of the name, because phones and computers name the same kind of file differently. */
const uploadSong = async (file) => {
  const type = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' }[file.name.split('.').pop().toLowerCase()]; if (!type) throw new Error('Please choose an MP3, M4A or WAV file.');
  if (file.size > 20 * MB) throw new Error('That file is larger than 20 MB. An MP3 of the same song is much smaller.');
  const url = URL.createObjectURL(file); const a = new Audio();
  try { await new Promise((ok, no) => { a.onloadedmetadata = ok; a.onerror = () => no(new Error('That song cannot be played here. Please save it as an MP3 and try again.')); a.src = url; }); } finally { a.removeAttribute('src'); URL.revokeObjectURL(url); }
  const to = await api('POST', '/admin/upload/song', { type, size: file.size }); await put(to.url, file, type, 'song'); return to.file;
};
const MB = 1024 * 1024; const YOUTUBE = 'Please put it on YouTube and add the link.';
const until = (el, name, seconds = 20) => new Promise((ok, no) => { el.addEventListener(name, ok, { once: true }); el.addEventListener('error', no, { once: true }); setTimeout(no, seconds * 1000); });
/** Opens a video in this browser, or says why it cannot. */
const openVideo = async (file) => {
  const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.muted = true; const url = URL.createObjectURL(file.type === 'video/quicktime' ? file.slice(0, file.size, 'video/mp4') : file); // Firefox refuses the name "quicktime", not the video
  let blocked = false; const watch = (e) => { if (e.blockedURI.startsWith('blob')) blocked = true; }; document.addEventListener('securitypolicyviolation', watch);
  try { const ready = until(v, 'loadeddata'); v.src = url; v.load(); await ready; if (!v.videoWidth) throw new Error('no picture'); return { v, close: () => { v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(url); } }; } catch {
    URL.revokeObjectURL(url); throw new Error(blocked ? 'The website was just updated. Please refresh this page and try again.' : `This browser cannot open that video${v.error?.message ? ` (${v.error.message.slice(0, 80)})` : ''}. Try Safari or Chrome on the phone or Mac that made it. ${YOUTUBE.replace('Please', 'Or')}`);
  } finally { document.removeEventListener('securitypolicyviolation', watch); }
};
const sized = (v, max) => { const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight)); const c = document.createElement('canvas'); c.width = 2 * Math.round(v.videoWidth * k / 2); c.height = 2 * Math.round(v.videoHeight * k / 2); return c; };
const cover = async (v) => { const there = until(v, 'seeked'); v.currentTime = Math.min(1, (Number.isFinite(v.duration) ? v.duration : 2) / 2); await there; const c = sized(v, 1280); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; };
/** True if every phone plays it: H.264 in an MP4 or MOV file, or WebM. iPhones and Macs often save HEVC instead, which many Android phones cannot play. */
const playsEverywhere = async (file) => {
  const part = async (b) => new TextDecoder('latin1').decode(await b.arrayBuffer()); const head = await part(file.slice(0, 2e6)); const all = head + await part(file.slice(-6e6));
  if (head.startsWith('\x1aE\xdf\xa3')) return head.slice(0, 100).includes('webm');
  return head.slice(4, 8) === 'ftyp' && /avc[13]/.test(all) && !/hvc1|hev1|dvh1|dvhe|sowt|twos|lpcm|in24/.test(all);
};
/** Plays the video once, unseen and silent, and records it again as H.264 (or WebM), at most 1280 pixels wide. Takes as long as the video. */
const convert = async (v) => {
  const type = ['video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus'].find((x) => window.MediaRecorder?.isTypeSupported(x)); const c = sized(v, 1280);
  if (!type || !c.captureStream) throw new Error(`This browser cannot convert that video. ${YOUTUBE}`);
  const g = c.getContext('2d'); const back = until(v, 'seeked'); v.currentTime = 0; await back; g.drawImage(v, 0, 0, c.width, c.height);
  const sound = new AudioContext(); const out = sound.createMediaStreamDestination(); sound.createMediaElementSource(v).connect(out); v.muted = false; await sound.resume();
  const rec = new MediaRecorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 }); const parts = []; rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  // A page in the background is slowed down by the browser, so wait for it to come back.
  const hide = () => { if (document.hidden) { v.pause(); if (rec.state === 'recording') rec.pause(); } else { if (rec.state === 'paused') rec.resume(); v.play().catch(() => {}); } };
  let on = true; const paint = () => { if (!on) return; g.drawImage(v, 0, 0, c.width, c.height); requestAnimationFrame(paint); };
  const tell = setInterval(() => toast(document.hidden ? 'Waiting for you to come back to this page…' : `Converting the video, ${Math.round((v.currentTime / v.duration) * 100)}%. Please keep this page open and in front.`), 500);
  try {
    const done = new Promise((ok, no) => { v.addEventListener('ended', ok, { once: true }); v.addEventListener('error', no, { once: true }); rec.addEventListener('error', no, { once: true }); }); document.addEventListener('visibilitychange', hide);
    await v.play(); rec.start(1000); paint(); await done; const stopped = new Promise((ok) => { rec.onstop = ok; }); rec.stop(); await stopped;
    return new Blob(parts, { type: type.split(';')[0] });
  } catch { throw new Error(`The video could not be converted. ${YOUTUBE}`); } finally { on = false; clearInterval(tell); document.removeEventListener('visibilitychange', hide); sound.close(); }
};
const uploadVideo = async (file, isFilm) => {
  toast('Preparing the video…'); const { v, close } = await openVideo(file); let still; let ready = file;
  try {
    const asIs = file.size <= (isFilm ? 2048 : 200) * MB && await playsEverywhere(file); if (!asIs && !(v.duration <= 300)) throw new Error(isFilm ? `That video is larger than 2 GB, or would not play on every phone. ${YOUTUBE}` : `That video is longer than 5 minutes. ${YOUTUBE}`);
    still = await cover(v); if (!asIs) ready = await convert(v);
  } finally { close(); }
  const type = ready.type === 'video/webm' ? 'video/webm' : 'video/mp4';
  const { url, file: path } = await api('POST', '/admin/upload/video', { type, size: ready.size, ...(isFilm && { film: true }) });
  await put(url, ready, type, 'video');
  return { file: path, src: await sendJpeg(still) };
};
const upload = async (file, max) => {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('That photo cannot be opened here. Please use a JPG or PNG.'); }); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return sendJpeg(c);
};
const sayError = (e) => (e.status === 401 ? 'Please log in again.' : e.message === 'server' ? 'Something went wrong. Please try again.' : e.message);
const guard = (fn, form) => async (...a) => { try { await fn(...a); } catch (e) { const p = form && $('.error', form); if (p) { p.textContent = sayError(e); p.hidden = false; p.scrollIntoView({ block: 'nearest' }); } else toast(sayError(e)); } };

const SAVE = {
  notify: async (v) => { await api('POST', '/admin/notify', v); await saved('Confirmation email sent'); }, notifyLink: async (v) => { await api('POST', '/admin/notify/confirm', v); await saved('Confirmed'); },
  request: async (v, form) => { const q = await api('PUT', `/admin/requests/${form.dataset.id}`, v); await saved('Saved'); if (q.status === 'confirmed') openTell(q); },
  contact: async (v) => { await api('PUT', '/admin/social', v); await api('PUT', '/admin/pages/contact', v); await saved('Published'); }, // the links first, because they can be refused
  phone: async (v) => { try { await api('POST', '/admin/phones', v); } catch (e) { throw e.message === 'phone' ? new Error('Type a 10-digit Indian mobile number') : e; } await saved('Number added'); },
  invite: async (v) => { await api('POST', '/admin/people', v); await saved('Invitation emailed'); },
  year: async (v) => { if (app.data.years.some((y) => y.year === v.year)) throw new Error('That year is already there'); await api('PUT', `/admin/years/${v.year}`, {}); edit.year = v.year; await saved(`${v.year} created`); },
  sponsor: async (v) => { await api('PUT', `/admin/years/${edit.year}/sponsor`, v); await saved('Published'); },
  yearText: async (v) => { await api('PUT', `/admin/years/${edit.year}`, { ...v, published: v.published === 'on' }); await saved(); },
  show: async (v, form) => {
    const rows = [...form.querySelectorAll('[data-price]')].map((r) => Object.fromEntries([...r.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim()]))).filter((p) => p.price !== '' || p.seats !== '' || p.type === 'new'); const prices = [];
    for (const { nameBn, nameEn, ...p } of rows) { if (p.price === '') throw new Error('Type a price for every category, or remove it'); prices.push(p.type === 'new' ? { ...p, type: (await api('POST', '/admin/categories', { nameBn, nameEn })).id } : p); }
    const crew = [...form.querySelectorAll('[data-crew]')].map((r) => Object.fromEntries([...r.querySelectorAll('[data-c]')].map((i) => [i.dataset.c, i.value.trim()]))).filter((c) => Object.values(c).some(Boolean));
    const { date, time, ...rest } = v; const s = await api(edit.show ? 'PUT' : 'POST', `/admin/shows${edit.show ? `/${edit.show}` : ''}`, { ...rest, startsAt: `${date}T${time}`, prices, crew }); edit = { year: s.year }; await saved('Drama published'); $('#work h1').scrollIntoView();
  },
  video: async (v) => { await api('POST', '/admin/photos', { year: edit.year, album: edit['into-videos'], ...v }); look('videos'); await saved(); },
  album: async (v, form) => { const a = await api('PUT', `/admin/albums/${form.dataset.id}`, { ...v, year: edit.year }); if (form.dataset.id === 'new') { edit[`into-${a.type}`] = a.id; edit.newType = a.type; look(a.type); edit.moveTo = a.id; } await saved(form.dataset.id === 'new' ? 'Album added' : 'Saved'); },
  film: async (v, form) => { if (v.link) v.file = ''; await api('PUT', `/admin/films/${form.dataset.id}`, v); edit = { year: edit.year }; await saved('Published in Our Collections'); $('#work h1').scrollIntoView(); },
  caption: async (v, form) => { await api('PUT', `/admin/photos/${form.dataset.id}`, v); await saved(); },
  member: async (v) => { await api('PUT', `/admin/team/${edit.member ?? 'new'}`, v); edit.member = null; await saved(); },
  post: async (v) => { await api('POST', '/admin/posts', v); await saved('Post added'); },
  page: async (v, form) => { await api('PUT', `/admin/pages/${form.dataset.id}`, v); await saved('Published'); },
};
/** Shows photos or videos in the list, so that admins see what they just added. */
const look = (kind) => { if ((edit.kind ?? 'photos') !== kind) { edit.kind = kind; edit.album = ''; edit.moveTo = ''; edit.ticks?.clear(); } };
const countTicks = () => { $('[data-ticked]').textContent = `${edit.ticks.size} ticked`; };
const sure = (what) => confirm(`Remove ${what}? This cannot be undone.`);
const ACT = {
  signOut: async () => { held = {}; me = null; forget(); await go('/', true); },
  removeCategory: async (id) => { if (sure('this category')) { await api('DELETE', `/admin/categories/${id}`); await saved('Removed'); } },
  notifyAgain: async (id) => { await api('POST', '/admin/notify', { email: id }); await saved('Confirmation email sent'); }, notifyRemove: async (id) => { if (sure(id)) { await api('POST', '/admin/notify/remove', { email: id }); await saved('Removed'); } },
  copyTell: async () => { await navigator.clipboard.writeText(TELL); toast('Copied'); },
  removeAdmin: async (id) => { if (sure(id)) { await api('POST', '/admin/people/remove', { email: id }); await saved('Removed'); } },
  editShow: async (id) => { edit.show = id; await draw(); $('#work h1').scrollIntoView(); }, toForm: async () => { $('#edit').scrollIntoView(); $('#edit [name=titleBn]').focus({ preventScroll: true }); }, editMember: async (id) => { edit.member = id; await draw(); $('#edit').scrollIntoView(); },
  cancelEdit: async () => { edit.show = edit.member = null; await draw(); $('#work h1').scrollIntoView(); },
  removeShow: async (id) => { if (sure('this drama')) { await api('DELETE', `/admin/shows/${id}`); await saved('Removed'); } }, removePhoto: async (id) => { if (sure('this photo')) { await api('DELETE', `/admin/photos/${id}`); await saved('Removed'); } }, removeMember: async (id) => { if (sure('this person')) { await api('DELETE', `/admin/team/${id}`); await saved('Removed'); } },
  addCrew: async () => { $('[data-crewlist]').insertAdjacentHTML('beforeend', crewRow()); $('[data-crewlist] > :last-child input').focus(); touched = true; }, dropCrew: async (_, b) => { b.closest('[data-crew]').remove(); touched = true; },
  addPrice: async () => { $('[data-prices]').insertAdjacentHTML('beforeend', priceRow()); touched = true; }, dropPrice: async (_, b) => { b.closest('[data-price]').remove(); touched = true; },
  up: async (id) => { await api('POST', `/admin/team/${id}/up`, {}); await saved('Moved'); }, page: async (id) => { edit.page = id; await draw(); },
  approve: async (id) => { await api('PUT', `/admin/comments/${id}`, { status: 'approved' }); await saved('Approved'); }, hide: async (id) => { await api('PUT', `/admin/comments/${id}`, { status: 'hidden' }); await saved('Hidden'); }, dropComment: async (id) => { if (sure('this comment')) { await api('DELETE', `/admin/comments/${id}`); await saved('Removed'); } },
  removeSong: async (id) => { if (sure(id)) { await api('PUT', `/admin/years/${id}/song`, { song: '' }); await saved('Removed'); } },
  removeAlbum: async (id) => { if (confirm('Remove only this album? Everything inside stays, under “All other”.')) { await api('DELETE', `/admin/albums/${id}`); await saved('Album removed'); } },
  tickAll: async () => { for (const b of box.querySelectorAll('[data-tick]')) { b.checked = true; edit.ticks.add(b.dataset.tick); } countTicks(); }, tickNone: async () => { for (const b of box.querySelectorAll('[data-tick]')) b.checked = false; edit.ticks.clear(); countTicks(); },
  moveTicked: async () => { if (!edit.ticks.size) throw new Error('Tick the photos or videos first.'); const { moved } = await api('POST', '/admin/photos/move', { ids: [...edit.ticks], album: $('[data-moveto]').value }); edit.ticks.clear(); await saved(`${moved} moved`); },
  editFilm: async (id) => { edit.film = id; await draw(); $('#work h1').scrollIntoView(); }, cancelFilm: async () => { edit.film = null; await draw(); $('#work h1').scrollIntoView(); }, removeFilm: async (id) => { if (sure('this from Our Collections')) { await api('DELETE', `/admin/films/${id}`); await saved('Removed'); } },
  removePhone: async (id) => { if (sure(id)) { await api('POST', '/admin/phones/remove', { phone: id }); await saved('Removed'); } },
  removeRequest: async (id) => { if (sure('this request')) { await api('DELETE', `/admin/requests/${id}`); await saved('Removed'); } },
  called: async (id) => { await api('PUT', `/admin/offers/${id}`, { status: 'called' }); await load('/admin/offers'); await draw(); },
  csv: async () => {
    const cell = (v) => `"${String(v ?? '').replace(/^(?=[=+\-@\t])/, "'").replace(/"/g, '""')}"`; const rows = held['/admin/requests'].filter((q) => !edit.filter || q.show === edit.filter);
    const text = [['Drama', 'Name', 'Phone', 'Email', 'Area', 'Status', 'Asked'], ...rows.map((q) => [app.data.shows.find((s) => s.id === q.show)?.titleEn ?? q.show, q.name, q.phone, q.email, q.area, q.status, when(q.at)])].map((r) => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' })); a.download = 'ticket-requests.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};
for (const x of ['input', 'change']) document.addEventListener(x, (e) => { if (e.target.closest?.('#work form')) touched = true; }, true);
const mine = (e, s) => box?.contains(e.target) && e.target.closest(s);
document.addEventListener('submit', (e) => { const form = mine(e, '[data-save]'); if (!form) return; e.preventDefault(); const b = $('button:not([type=button])', form); if (b.disabled) return; b.disabled = true; guard(SAVE[form.dataset.save], form)(Object.fromEntries(new FormData(form)), form).finally(() => { b.disabled = false; }); });
document.addEventListener('click', (e) => {
  const w = e.target.closest('[data-told]'); if (w) guard(async () => { await api('PUT', `/admin/requests/${w.dataset.id}`, { told: w.dataset.told }); await load('/admin/requests'); if (tab === 'requests' && box.isConnected && !typing()) await draw(); })();
  const b = mine(e, '[data-act]'); if (b) guard(ACT[b.dataset.act])(b.dataset.id, b);
  const s = mine(e, '[data-switch]'); if (s) { const on = s.getAttribute('aria-checked') !== 'true'; s.disabled = true; guard(async () => { if (s.dataset.switch === 'testSite') { await api('PUT', '/admin/test-site', { on }); held['/admin/test-site'] = { on }; } else if (s.dataset.switch === 'requests') await api('PUT', `/admin/shows/${s.dataset.show}/requests`, { open: on }); else await api('PUT', '/admin/settings', { [s.dataset.switch]: on }); await saved(on ? 'Turned on' : 'Turned off'); })().finally(() => { s.disabled = false; }); }
});
document.addEventListener('change', (e) => {
  const el = e.target; if (!box?.contains(el)) return; const d = el.dataset;
  if ('songfile' in d && el.files[0]) guard(async () => { const year = edit.year; const song = await uploadSong(el.files[0]); await api('PUT', `/admin/years/${year}/song`, { song }); await saved('Song published'); })();
  if ('pickyear' in d) { edit = { year: el.value }; guard(draw)(); }
  if (d.k === 'type') $('[data-newcat]', el.closest('[data-price]')).hidden = el.value !== 'new';
  if ('tick' in d) { edit.ticks[el.checked ? 'add' : 'delete'](d.tick); countTicks(); }
  if ('into' in d) edit[`into-${d.into}`] = el.value; if ('moveto' in d) edit.moveTo = el.value;
  if ('seealbum' in d) { edit.album = el.value; edit.ticks.clear(); guard(draw)(); } if ('seekind' in d) { edit.kind = el.value; edit.album = ''; edit.moveTo = ''; edit.ticks.clear(); guard(draw)(); }
  if ('filmfile' in d && el.files[0]) guard(async () => { const form = el.closest('form'); const b = $('button:not([type=button])', form); b.disabled = true; try { const v = await uploadVideo(el.files[0], true); form.elements.file.value = v.file; form.elements.link.value = ''; const p = $('[data-photo]', form); if (!form.elements.cover.value) { form.elements.cover.value = v.src; $('img', p).src = v.src; $('img', p).hidden = false; } $('[data-filmname]', form).textContent = 'Video uploaded.'; toast('Video uploaded. Now save the form.'); } finally { b.disabled = false; el.value = ''; } })();
  if ('filter' in d) { edit.filter = el.value; guard(draw)(); }
  if ('width' in d && el.files[0]) guard(async () => { toast('Uploading…'); const src = await upload(el.files[0], Number(d.width)); const p = el.closest('[data-photo]'); $('input[type=hidden]', p).value = src; const i = $('img', p); i.src = src; i.hidden = false; toast('Photo ready. Now save the form.'); })();
  if ('film' in d && el.files[0]) guard(async () => { const { year, 'into-videos': into } = edit; const v = await uploadVideo(el.files[0]); await api('POST', '/admin/photos', { year, album: into, ...v }); look('videos'); await saved('Video added'); })();
  if ('gallery' in d) guard(async () => { const files = [...el.files]; const { year, 'into-photos': into } = edit; for (const [i, file] of files.entries()) { toast(`Uploading ${i + 1} of ${files.length}…`); await api('POST', '/admin/photos', { year, album: into, src: await upload(file, 1600) }); } look('photos'); await saved('Photos added'); })();
});

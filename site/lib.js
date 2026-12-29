// Small shared tools: safe HTML, language, dates, server calls, login.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(s);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const show = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Safe ? v.s : esc(v));
/** html`<p>${anything}</p>`: every value is escaped unless it is html itself. */
export const html = (parts, ...values) => raw(parts.reduce((out, p, i) => out + p + (i < values.length ? show(values[i]) : ''), ''));
export const $ = (sel, root = document) => root.querySelector(sel);

const mem = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
export { mem };

export const lang = { now: mem.get('lang') === 'en' ? 'en' : 'bn', set(l) { this.now = l; mem.set('lang', l); document.documentElement.lang = l; } };
export const t = (bn, en) => (lang.now === 'bn' ? bn : en);
/** The saved text in this language, or the other one if this is empty. */
export const say = (o, k) => (lang.now === 'bn' ? o?.[`${k}Bn`] || o?.[`${k}En`] : o?.[`${k}En`] || o?.[`${k}Bn`]) || '';
export const num = (v) => (lang.now === 'bn' ? String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(v));

const MONTHS = { bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const DAYS = { bn: ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
// Show times are always the time in Shyampur, wherever the visitor is.
export const day = (iso) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${num(d)} ${MONTHS[lang.now][m - 1]} ${num(y)}, ${DAYS[lang.now][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`; };
/** "9 – 12 January 2027", from the first and last show. */
export const dates = (from, to) => {
  const [a, b] = [from, to].map((iso) => iso.slice(0, 10).split('-').map(Number)); const m = (x) => MONTHS[lang.now][x[1] - 1];
  const first = a.join() === b.join() ? '' : a[1] === b[1] ? `${a[2]} – ` : `${a[2]} ${m(a)} – `; return num(`${first}${b[2]} ${m(b)} ${b[0]}`);
};
export const time = (iso) => {
  const [h, m] = iso.slice(11, 16).split(':').map(Number); const h12 = h % 12 || 12;
  if (lang.now === 'en') return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 17 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${part} ${num(h12)}টা${m ? ` ${num(String(m).padStart(2, '0'))}` : ''}`;
};
/** Requests stay open until 15 minutes after the start. api/src/rules.mjs has the same number. */
export const started = (s) => Date.parse(s.startsAt) + 15 * 60_000 <= Date.now();

let bar; export const toast = (text) => { const el = $('#toast'); el.textContent = text; clearTimeout(bar); bar = setTimeout(() => { el.textContent = ''; }, 4500); };

/* ---- login (Amazon Cognito, called directly) ---- */
let config; export const setConfig = (c) => { config = c; };
const cognito = async (action, body) => {
  const res = await fetch(config.authUrl, { method: 'POST', headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${action}` }, body: JSON.stringify({ ClientId: config.clientId, ...body }) });
  const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(String(data.__type ?? 'Error').split('#').pop()); return data;
};
let session = mem.get('session');
const keep = (r) => { session = { id: r.IdToken, refresh: r.RefreshToken ?? session?.refresh, until: Date.now() + (r.ExpiresIn - 60) * 1000 }; mem.set('session', session); };
export const auth = {
  get in() { return !!session; },
  async signIn(email, password) {
    const r = await cognito('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: password } });
    if (r.ChallengeName === 'NEW_PASSWORD_REQUIRED') return { newPassword: async (p) => keep((await cognito('RespondToAuthChallenge', { ChallengeName: r.ChallengeName, Session: r.Session, ChallengeResponses: { USERNAME: email, NEW_PASSWORD: p } })).AuthenticationResult) };
    if (!r.AuthenticationResult) throw new Error('Error'); keep(r.AuthenticationResult); return {};
  },
  signUp: (name, email, password) => cognito('SignUp', { Username: email, Password: password, UserAttributes: [{ Name: 'email', Value: email }, { Name: 'name', Value: name }] }),
  confirm: (email, code) => cognito('ConfirmSignUp', { Username: email, ConfirmationCode: code }),
  resend: (email) => cognito('ResendConfirmationCode', { Username: email }),
  sendCode: (email) => cognito('ForgotPassword', { Username: email }),
  resetWithCode: (email, code, password) => cognito('ConfirmForgotPassword', { Username: email, ConfirmationCode: code, Password: password }),
  signOut() { session = null; mem.set('session', null); },
  async token() {
    if (!session) return null;
    if (Date.now() > session.until) { try { keep((await cognito('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: session.refresh } })).AuthenticationResult); } catch { this.signOut(); return null; } }
    return session.id;
  },
};
export const loginError = (e) => ({ NotAuthorizedException: t('ইমেল বা পাসওয়ার্ড ঠিক নয়।', 'That email or password is not right.'), UserNotFoundException: t('ইমেল বা পাসওয়ার্ড ঠিক নয়।', 'That email or password is not right.'), CodeMismatchException: t('কোডটি ঠিক নয়।', 'That code is not right.'), ExpiredCodeException: t('কোডের সময় শেষ। নতুন কোড নিন।', 'That code has expired. Ask for a new one.'), InvalidPasswordException: t('পাসওয়ার্ডে অন্তত ১০টি অক্ষর দিন, বড় হাতের, ছোট হাতের অক্ষর ও সংখ্যা মিলিয়ে।', 'Use at least 10 characters with a capital letter, a small letter and a number.'), UsernameExistsException: t('এই ইমেলে আগেই অ্যাকাউন্ট আছে। লগইন করুন।', 'There is already an account with this email. Please log in.'), CodeDeliveryFailureException: t('কোড পাঠানো গেল না। একটু পরে আবার চেষ্টা করুন।', 'We could not email the code. Please try again later.'), LimitExceededException: t('অনেকবার চেষ্টা হয়েছে। একটু পরে আবার করুন।', 'Too many tries. Please wait a while.'), TooManyRequestsException: t('একটু পরে আবার করুন।', 'Please wait a moment and try again.') })[e.message] ?? t('কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।', 'Something went wrong. Please try again.');

export const api = async (method, path, body) => {
  const token = await auth.token();
  const res = await fetch(`/api${path}`, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) { const e = new Error(data.error ?? 'server'); e.status = res.status; throw e; }
  return data;
};

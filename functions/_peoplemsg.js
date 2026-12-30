// WhatsApp from the assistant's number to other people (26/12/2026, dev-20261226172229-1z3o; Michael tapped "do it: both
// ways"): (1) on request: he says to whom and what, sees the recipient and the exact wording, and only his "do it" sends it;
// (2) by schedule: one approval of wording, recipients and dates, then the server sends by itself; cancel by a word.
// - The switch is off by default (state.mode 'off' | 'test' | 'on'). test = every message goes to Michael's own number,
//   marked as a trial. 'on' needs his own "do it" on a question of the server that names the standing exception to rule 9.
// - Recipients: only contacts he approved one by one (the server shows name and number). Never a number from a send call.
// - A message to a person goes only as a template Meta approved as UTILITY; submitting a template to Meta is also his "do it".
// - The server words every question and sends it with its own ref (pmsg:<k>); only a tap or a reply on that very question
//   counts (smallOwnerOk with need, routine-db.js). What is done is what was stored with the question, never call values.
// - A trial order (approved while the switch was test) never becomes a real one when the switch is turned on.
import { stateCas } from './_cas.js';
import { sbFrom, tmo, sbKey, sbKeyH } from './_shared.js';
import { metaPost, waOneLine, ownerWa, sendToOwner, ownerWindowOpen, ilTimes } from './_wa.js';
import { SITE } from './_site.js';
import { SG_KEY, sgLoad, sgList, sgText } from './_signers.js';
import { GO_TOKEN_RE } from './_golink.js';
import { sgLink } from './api/signers.js';

export const PM_KEY = 'people_msg', PM_ASK_KEY = 'people_msg_ask';
export const PM_ASK_MS = 2 * 3600e3, PM_CONTACT_MAX = 20, PM_ORDER_MAX = 10, PM_DATES_MAX = 12, PM_TO_MAX = 5, PM_DAY_MAX = 20;
export const PM_FROM = 7, PM_TO = 20, PM_ASK_LEN = 900;
export const PM_TPL_LINK = 'safety_people_reminder', PM_TPL_NOTE = 'safety_people_note';
// 30/12/2026 (Michael approved the two wordings on a card): transactional wordings for the two links he sends to people,
// because Meta filed the general reminder with a link as MARKETING. {{2}} = the company (ctr) or the training (sign).
export const PM_FORMS = { ctr: { tpl: 'safety_people_ctr_form', path: '/go/ctr/' }, sign: { tpl: 'safety_people_sign', path: '/go/talk/' } };
const HEAD = '\u05e9\u05dc\u05d5\u05dd {{1}}, \u05d6\u05d5 \u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05de\u05d8\u05e2\u05dd \u05de\u05e0\u05d4\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1' + SITE.company + ': {{2}}.';
const FOOT = '\u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e0\u05e9\u05dc\u05d7\u05d4 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e9\u05dc \u05de\u05e0\u05d4\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.';
export const PM_TEMPLATES = [
  { name: PM_TPL_LINK, category: 'UTILITY', language: 'he', components: [{ type: 'BODY', text: HEAD + '\n\u05e7\u05d9\u05e9\u05d5\u05e8: {{3}}\n' + FOOT,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d4\u05d3\u05e8\u05db\u05ea \u05de\u05dc\u05d2\u05d6\u05e0\u05d9\u05dd \u05e9\u05e0\u05ea\u05d9\u05ea', SITE.appUrl + '/go/talk/abc']] } }] },
  { name: PM_TPL_NOTE, category: 'UTILITY', language: 'he', components: [{ type: 'BODY', text: HEAD + '\n' + FOOT,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d4\u05d3\u05e8\u05db\u05ea \u05de\u05dc\u05d2\u05d6\u05e0\u05d9\u05dd \u05e9\u05e0\u05ea\u05d9\u05ea']] } }] },
  { name: PM_FORMS.ctr.tpl, category: 'UTILITY', language: 'he', components: [{ type: 'BODY', text: '\u05e9\u05dc\u05d5\u05dd {{1}}, \u05e0\u05e4\u05ea\u05d7\u05d4 \u05e2\u05d1\u05d5\u05e8 {{2}} \u05d1\u05e7\u05e9\u05ea \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df \u05d1' + SITE.company + ', \u05d5\u05d4\u05d8\u05d5\u05e4\u05e1 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d5\u05dc\u05d0.\n\u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 \u05dc\u05de\u05e4\u05e2\u05dc \u05e6\u05e8\u05d9\u05da \u05dc\u05de\u05dc\u05d0 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1, \u05dc\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05d5\u05dc\u05d4\u05d7\u05ea\u05d9\u05dd \u05d0\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.\n\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d8\u05d5\u05e4\u05e1: {{3}}\n' + FOOT,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d0\u05dc\u05e7\u05d8\u05e8\u05d5 \u05e9\u05d9\u05e8\u05d5\u05ea', SITE.appUrl + '/go/ctr/abc']] } }] },
  { name: PM_FORMS.sign.tpl, category: 'UTILITY', language: 'he', components: [{ type: 'BODY', text: '\u05e9\u05dc\u05d5\u05dd {{1}}, \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e2\u05dc \u05d4\u05d3\u05e8\u05db\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea "{{2}}" \u05d1' + SITE.company + ' \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05e9\u05dc\u05de\u05d4.\n\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d7\u05ea\u05d9\u05de\u05d4: {{3}}\n' + FOOT,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d4\u05d3\u05e8\u05db\u05ea \u05de\u05dc\u05d2\u05d6\u05e0\u05d9\u05dd \u05e9\u05e0\u05ea\u05d9\u05ea', SITE.appUrl + '/go/talk/abc']] } }] },
];

const BAD = /[\u0000-\u001f\u007f\u0085\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u{e0000}-\u{e007f}<>|{}]/u;
const DEST = /@|https?:|www\.|\b[a-z0-9-]+\.(com|net|org|il|io|dev)\b|\b[a-z0-9-]+\.[a-z]{2,}\/|(?:\+?\d[\s.-]?){9,}/i;
const flat = (t) => String(t).normalize('NFKC').replace(/[\p{M}\p{Cf}]/gu, '');
const NAME = /^[\u05d0-\u05eaA-Za-z][\u05d0-\u05eaA-Za-z '"\-]{1,29}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (s) => String(s).replace(/\s+/g, ' ').trim();
const two = (n) => String(n).padStart(2, '0');
export const pmDmy = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4);
const dowOf = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const IL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function pmNow(ms) {
  const o = {}; for (const x of IL.formatToParts(new Date(ms))) o[x.type] = x.value;
  return { day: o.year + '-' + o.month + '-' + o.day, hour: Number(o.hour) % 24 };
}
// 972 5X XXXXXXX from 05X..., 9725X... or +9725X...; '' = not an Israeli mobile
export function pmMobile(s) {
  const d = String(s == null ? '' : s).replace(/[\s.()-]/g, '').replace(/^\+/, '');
  const i = d[0] === '0' ? '972' + d.slice(1) : d;
  return /^9725\d{8}$/.test(i) ? i : '';
}
const showMobile = (m) => '0' + m.slice(3, 5) + '-' + m.slice(5);
export const pmMask = (m) => '***' + String(m).slice(-4);

// A stored value that is there and is not an object is NOT an empty one: nothing is written over it.
export function pmState(raw) {
  if (raw === undefined || raw === null || raw === '') return { mode: 'off', contacts: [], orders: [], sent: {} };
  let v = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch (e) { return null; } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return { mode: v.mode === 'on' || v.mode === 'test' ? v.mode : 'off', contacts: Array.isArray(v.contacts) ? v.contacts.filter((c) => c && typeof c.name === 'string' && pmMobile(c.mobile)) : [],
    orders: Array.isArray(v.orders) ? v.orders.filter((o) => o && typeof o === 'object') : [], sent: v.sent && typeof v.sent === 'object' ? v.sent : {} };
}

// The link of a message: only a page of this system (never a relay for another site), https, no query tricks.
// The token of a form link, only in the shapes the server gives out: /go/ctr/<token>, /go/talk/<token> or
// /api/talk?k=<token>. Nothing percent-encoded, no other parameter, no fragment; '' = not one.
export function pmFormToken(form, link) {
  if (typeof form !== 'string' || !Object.prototype.hasOwnProperty.call(PM_FORMS, form) || !link) return '';
  const u = new URL(link), path = PM_FORMS[form].path;
  if (u.hash) return '';
  let t = '';
  if (!u.search && u.pathname.startsWith(path)) t = u.pathname.slice(path.length);
  else if (form === 'sign' && u.pathname === '/api/talk' && /^\?k=[^&=%]+$/.test(u.search)) t = u.search.slice(3);
  return GO_TOKEN_RE.test(t) ? t : '';
}
// A name from a record may have been typed by an outsider (a contractor fills their own form): no web address and no
// phone number in it, also when spaced or separated.
export function pmNameError(raw) {
  const s = flat(raw), digits = s.replace(/(?<=\p{Nd})[^\p{L}\p{Nd}]+(?=\p{Nd})/gu, '');
  if (DEST.test(s) || /[\p{L}\p{N}-](?:\.|\u3002|\s\.\s|\s*\[\s*\.\s*\]\s*)(?![\u0590-\u05ff])\p{L}{2,}/u.test(s) || /\p{Nd}{7,}|\*\s*\p{Nd}{3,}/u.test(digits)) return 'the name in the record holds what looks like a web address or a phone number: not sent. Fix the name in the record, or send from his phone';
  return '';
}
export function pmLink(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return { link: '' };
  if (s.length > 300 || BAD.test(s) || /\s/.test(s)) return { error: 'link: a plain https link' };
  let u; try { u = new URL(s); } catch (e) { return { error: 'link: a plain https link' }; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hostname !== new URL(SITE.appUrl).hostname) return { error: 'link: only a link of ' + SITE.appUrl };
  if (u.href.length > 300 || ilTimes(u.href) !== u.href) return { error: 'link: too long (300 characters after encoding)' };
  return { link: u.href };
}

// What may stand inside a message: the same gate when it is asked and on the day a list of names is written again.
export function pmTextError(raw) {
  const text = one(raw).replace(/\.+$/, '');
  if (BAD.test(String(raw).replace(/[\n\t ]+/g, ' ')) || text.length < 3 || text.length > 200) return 'text: 3-200 plain characters';
  if (DEST.test(flat(text))) return 'no address, link or phone number inside the text: a link goes in `link`';
  // the question to him converts UTC times to Israel time; what he reads must be what is sent
  if (ilTimes(text) !== text) return 'text: write times in Israel time, without Z or UTC';
  return '';
}

// The request of people_msg_ask. st = pmState(...). Returns { q } (what waits for his tap) or { error }.
export function pmCheck(b, st, nowMs) {
  const kind = b && b.kind;
  if (kind === 'contact') {
    if (typeof b.name !== 'string' || typeof b.mobile !== 'string') return { error: 'name and mobile: text' };
    const name = one(b.name), mobile = pmMobile(b.mobile);
    if (BAD.test(name) || !NAME.test(name)) return { error: 'name: 2-30 letters' };
    if (!mobile) return { error: 'mobile: an Israeli mobile (05X...)' };
    if (st.contacts.some((c) => c.name === name)) return { error: 'a contact with this name is already saved: remove it first (people_msg_stop)' };
    if (st.contacts.length >= PM_CONTACT_MAX) return { error: 'full: ' + PM_CONTACT_MAX + ' contacts' };
    return { q: { kind, name, mobile } };
  }
  if (kind === 'on') return { q: { kind } };
  if (kind === 'templates') return { q: { kind } };
  if (kind !== 'send') return { error: 'kind: send | contact | on | templates' };
  if (st.mode === 'off') return { error: 'the switch is off: nothing can be sent. A trial to Michael only = people_msg_stop {"mode":"test"}, and only if he asked to try it' };
  if (!Array.isArray(b.to) || !b.to.length || b.to.length > PM_TO_MAX || b.to.some((x) => typeof x !== 'string')) return { error: 'to: a list of 1-' + PM_TO_MAX + ' saved contact names (people_msg_list)' };
  const to = [];
  for (const n of b.to) {
    const c = st.contacts.find((x) => x.name === one(n));
    if (!c) return { error: 'not a saved contact: ' + one(n).slice(0, 30) + ' (add it first: people_msg_ask kind contact)' };
    if (!to.some((x) => x.name === c.name)) to.push({ name: c.name, mobile: pmMobile(c.mobile) });
  }
  if (typeof b.text !== 'string') return { error: 'text: what to remind, 3-200 characters' };
  const text = one(b.text).replace(/\.+$/, '');
  const bad = pmTextError(b.text);
  if (bad) return { error: bad };
  const l = pmLink(b.link);
  if (l.error) return { error: l.error };
  const q = { kind, to, text, link: l.link, mode: st.mode };
  if (b.form !== undefined && b.form !== null) {
    if (typeof b.form !== 'string' || !Object.prototype.hasOwnProperty.call(PM_FORMS, b.form) || b.signers) return { error: 'form: ctr | sign, and not together with talk' };
    if (!pmFormToken(b.form, l.link)) return { error: 'form ' + b.form + ': the whole link of ' + PM_FORMS[b.form].path + ' is needed, as the server gave it' };
    // "not filled yet" is checked when he is asked; a later date could say it to someone who already did
    if (b.dates !== undefined && b.dates !== null) return { error: 'form: no dates, only now' };
    const nameBad = pmNameError(text);
    if (nameBad) return { error: nameBad };
    q.form = b.form;
  }
  if (b.dates !== undefined && b.dates !== null) {
    const today = pmNow(nowMs).day;
    if (!Array.isArray(b.dates) || !b.dates.length || b.dates.length > PM_DATES_MAX) return { error: 'dates: 1-' + PM_DATES_MAX + ' dates YYYY-MM-DD' };
    for (const d of b.dates) {
      if (typeof d !== 'string' || !DAY.test(d) || new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) !== d) return { error: 'dates: YYYY-MM-DD' };
      if (d <= today) return { error: 'dates: only after today (for today send without dates)' };
      if (dowOf(d) > 4) return { error: 'dates: Friday and Saturday never (' + pmDmy(d) + ')' };
      if (Date.parse(d) - Date.parse(today) > 400 * 864e5) return { error: 'dates: within 400 days' };
    }
    if (!Number.isInteger(b.hour) || b.hour < PM_FROM || b.hour >= PM_TO) return { error: 'hour: ' + PM_FROM + '-' + (PM_TO - 1) + ', Israel time' };
    if (st.orders.filter((o) => o.status === 'on').length >= PM_ORDER_MAX) return { error: 'full: ' + PM_ORDER_MAX + ' scheduled messages' };
    q.dates = b.dates.filter((x, i, a) => a.indexOf(x) === i).sort();
    q.hour = b.hour;
  }
  // a list of who did not sign: the server's own text (routine-db.js), recomputed on each scheduled day
  if (b.signers) q.signers = b.signers;
  // a question that does not fit in one message (outside the 24 hours it goes in a template, cut at 1000) is not asked
  if (pmAskText(q).length > PM_ASK_LEN) return { error: 'too long to show him whole: fewer recipients or dates, or a shorter text or link' };
  return { q };
}

// What one person reads (exactly the template with its values).
const tplName = (link, form) => form ? PM_FORMS[form].tpl : link ? PM_TPL_LINK : PM_TPL_NOTE;
export function pmRender(name, text, link, form) {
  const t = PM_TEMPLATES.find((x) => x.name === tplName(link, form)).components[0].text;
  // functions, not strings: "$$" or "$&" in the text would be read as a pattern, and he would see another text than is sent
  return t.replace('{{1}}', () => name).replace('{{2}}', () => text).replace('{{3}}', () => link || '');
}
const whenText = (q) => q.dates ? '\u05d1\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd ' + q.dates.map(pmDmy).join(', ') + ' \u05d1-' + two(q.hour) + ':00, \u05d9\u05d5\u05e6\u05d0 \u05dc\u05d1\u05d3 \u05d1\u05dc\u05d9 \u05e9\u05d0\u05dc\u05d4 \u05e0\u05d5\u05e1\u05e4\u05ea' : '\u05e2\u05db\u05e9\u05d9\u05d5';
export function pmAskText(q) {
  if (q.kind === 'contact') return '\u05dc\u05d4\u05d5\u05e1\u05d9\u05e3 \u05dc\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e0\u05de\u05e2\u05e0\u05d9\u05dd \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8?\n' + q.name + ', ' + showMobile(q.mobile) + '\n\u05d4\u05d5\u05e1\u05e4\u05d4 \u05dc\u05d1\u05d3 \u05dc\u05d0 \u05e9\u05d5\u05dc\u05d7\u05ea \u05db\u05dc\u05d5\u05dd.';
  if (q.kind === 'on') return '\u05dc\u05d4\u05d3\u05dc\u05d9\u05e7 \u05e9\u05dc\u05d9\u05d7\u05ea \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05dc\u05d0\u05e0\u05e9\u05d9\u05dd \u05de\u05d4\u05de\u05e1\u05e4\u05e8 \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8?\n\u05d6\u05d5 \u05d7\u05e8\u05d9\u05d2\u05d4 \u05e7\u05d1\u05d5\u05e2\u05d4 \u05de\u05d4\u05db\u05dc\u05dc "\u05de\u05d7\u05db\u05d9\u05dd \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05dc\u05e4\u05e0\u05d9 \u05d4\u05d5\u05d3\u05e2\u05d4 \u05dc\u05d0\u05d3\u05dd": \u05e8\u05e7 \u05dc\u05e0\u05de\u05e2\u05e0\u05d9\u05dd \u05e9\u05d0\u05d9\u05e9\u05e8\u05ea, \u05e8\u05e7 \u05d1\u05e0\u05d5\u05e1\u05d7 \u05ea\u05d1\u05e0\u05d9\u05ea \u05e9\u05d0\u05d5\u05e9\u05e8\u05d4 \u05d1-Meta, \u05d5\u05db\u05dc \u05e9\u05dc\u05d9\u05d7\u05d4 \u05d5\u05ea\u05d6\u05de\u05d5\u05df \u05de\u05d0\u05d5\u05e9\u05e8\u05d9\u05dd \u05e2\u05dc \u05d9\u05d3\u05da \u05d1\u05e0\u05e4\u05e8\u05d3.';
  if (q.kind === 'templates') return '\u05dc\u05d4\u05d2\u05d9\u05e9 \u05dc-Meta \u05d0\u05ea \u05e0\u05d5\u05e1\u05d7 \u05d4\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea (\u05e2\u05dd \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d5\u05d1\u05dc\u05d9)? \u05d6\u05d4 \u05dc\u05d0 \u05e9\u05d5\u05dc\u05d7 \u05db\u05dc\u05d5\u05dd \u05dc\u05d0\u05e3 \u05d0\u05d7\u05d3.\n\n' + PM_TEMPLATES.map((t) => t.components[0].text.replace('{{1}}', '<\u05e9\u05dd>').replace('{{2}}', '<\u05e0\u05d5\u05e9\u05d0>').replace('{{3}}', '<\u05e7\u05d9\u05e9\u05d5\u05e8>')).join('\n\n');
  const trial = q.mode === 'test' ? '\n\u05de\u05e6\u05d1 \u05e0\u05d9\u05e1\u05d5\u05d9: \u05d4\u05db\u05dc \u05d9\u05d9\u05e9\u05dc\u05d7 \u05d0\u05dc\u05d9\u05da \u05d1\u05dc\u05d1\u05d3, \u05d2\u05dd \u05d0\u05d7\u05e8\u05d9 \u05e9\u05d9\u05d9\u05d3\u05dc\u05e7.' : '';
  const fresh = q.signers && q.dates ? '\n\u05d4\u05e9\u05de\u05d5\u05ea \u05de\u05ea\u05e2\u05d3\u05db\u05e0\u05d9\u05dd \u05d1\u05d9\u05d5\u05dd \u05d4\u05e9\u05dc\u05d9\u05d7\u05d4: \u05de\u05d9 \u05e9\u05d7\u05ea\u05dd \u05d9\u05d5\u05e8\u05d3 \u05de\u05d4\u05e8\u05e9\u05d9\u05de\u05d4.' : '';
  return '\u05dc\u05e9\u05dc\u05d5\u05d7 \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05de\u05d4\u05de\u05e1\u05e4\u05e8 \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8?\n\u05d0\u05dc: ' + q.to.map((x) => x.name + ' (' + showMobile(x.mobile) + ')').join(', ') + '\n\u05de\u05ea\u05d9: ' + whenText(q) + '.' + fresh + trial
    + '\n\n\u05db\u05da \u05d6\u05d4 \u05d9\u05d9\u05e8\u05d0\u05d4:\n' + pmRender(q.to[0].name, q.text, q.link, q.form);
}
export function pmPending(raw, okTs, nowMs) {
  let p = raw;
  if (typeof raw === 'string') { try { p = JSON.parse(raw); } catch (e) { p = null; } }
  if (!p || typeof p !== 'object' || !/^[a-z0-9]{8}$/.test(String(p.k || ''))) return null;
  const at = Date.parse(p.at), ok = Date.parse(okTs);
  if (!(at > 0) || !(ok > 0) || ok <= at || nowMs - at > PM_ASK_MS || nowMs < at) return null;
  return p;
}
export function pmListText(st) {
  const mode = { off: '\u05db\u05d1\u05d5\u05d9', test: '\u05e0\u05d9\u05e1\u05d5\u05d9 (\u05d4\u05db\u05dc \u05d0\u05dc\u05d9\u05da \u05d1\u05dc\u05d1\u05d3)', on: '\u05d3\u05dc\u05d5\u05e7' }[st.mode];
  const orders = st.orders.filter((o) => o.status === 'on');
  return '\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05dc\u05d0\u05e0\u05e9\u05d9\u05dd: ' + mode + '.\n\u05e0\u05de\u05e2\u05e0\u05d9\u05dd: ' + (st.contacts.length ? st.contacts.map((c) => c.name + ' (' + pmMask(pmMobile(c.mobile)) + ')').join(', ') : '\u05d0\u05d9\u05df') + '.\n'
    + (orders.length ? '\u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05d9\u05dd:\n' + orders.map((o) => o.n + '. \u05d0\u05dc ' + o.to.map((x) => x.name).join(', ') + ': ' + o.text + ' (' + o.dates.filter((d) => !(o.done || []).includes(d)).map(pmDmy).join(', ') + ' \u05d1-' + two(o.hour) + ':00' + (o.mode === 'test' ? ', \u05e0\u05d9\u05e1\u05d5\u05d9' : '') + ')').join('\n') + '\n\u05dc\u05d1\u05d9\u05d8\u05d5\u05dc: "\u05d1\u05d8\u05dc \u05ea\u05d6\u05de\u05d5\u05df <\u05de\u05e1\u05e4\u05e8>".' : '\u05d0\u05d9\u05df \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05d5\u05ea.');
}
// Pure: stop = cancel an order, remove a contact, or lower the switch. None of them needs an approval. 'on' is never here.
export function pmStop(st, b) {
  const s = JSON.parse(JSON.stringify(st));
  if (b.mode !== undefined) {
    if (b.mode !== 'off' && b.mode !== 'test') return { error: 'mode: off | test (on only by people_msg_ask kind on)' };
    s.mode = b.mode; return { st: s, what: 'mode' };
  }
  if (b.n !== undefined) {
    const o = s.orders.find((x) => x.n === b.n && x.status === 'on');
    if (!o) return { error: 'no active scheduled message with this number' };
    o.status = 'off'; return { st: s, what: 'order', order: o };
  }
  if (typeof b.name === 'string') {
    const i = s.contacts.findIndex((c) => c.name === one(b.name));
    if (i < 0) return { error: 'no contact with this name' };
    s.contacts.splice(i, 1); return { st: s, what: 'contact' };
  }
  return { error: 'give one of: n (scheduled message), name (contact), mode (off | test)' };
}

const sbH = (env, more) => sbKeyH(env, more);
const lim = () => tmo(10000);
export async function pmTemplates(env, create) {
  if (!env.META_ACCESS_TOKEN) return null;
  const auth = { Authorization: 'Bearer ' + env.META_ACCESS_TOKEN, 'Content-Type': 'application/json' };
  const base = 'https://graph.facebook.com/v25.0/' + encodeURIComponent(env.META_WABA_ID || SITE.wabaId) + '/message_templates';
  const out = [];
  for (const t of PM_TEMPLATES) {
    const g = await fetch(base + '?name=' + encodeURIComponent(t.name) + '&fields=name,status,category', { headers: auth, signal: lim() }).catch(() => null);
    const gj = g && g.ok ? await g.json().catch(() => ({})) : null;
    if (!gj) { out.push({ name: t.name, status: 'UNKNOWN' }); continue; }
    const have = Array.isArray(gj.data) && gj.data.find((x) => x.name === t.name);
    if (have || !create) { out.push({ name: t.name, status: have ? have.status : 'NONE', category: have ? have.category : null }); continue; }
    const mk = await fetch(base, { method: 'POST', headers: auth, body: JSON.stringify(t), signal: lim() }).catch(() => null);
    const mj = mk ? await mk.json().catch(() => ({})) : {};
    out.push(mk && mk.ok ? { name: t.name, status: mj.status || 'PENDING', category: mj.category || null } : { name: t.name, status: 'ERROR' });
  }
  return out;
}

const addSent = (st, day, n) => { for (const k of Object.keys(st.sent)) if (k !== day) delete st.sent[k]; st.sent[day] = (st.sent[day] || 0) + n; };
// Sends one message to every recipient of q. q.mode 'test' or a switch that is not 'on' = to Michael only.
// Returns [{ name, result: 'sent' | 'trial' | 'pending' | 'gone' | 'cap' | 'off' | 'err' }].
export async function pmSend(env, q, nowMs, deps) {
  const d = Object.assign({ metaPost, templates: pmTemplates, ownerWa, sendToOwner, ownerWindowOpen }, deps || {});
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' }), day = pmNow(nowMs).day;
  const sr = await fetch(url + '/rest/v1/server_state?select=value&key=eq.' + PM_KEY, { headers: sbH(env), signal: lim() }).catch(() => null);
  const rows = sr && sr.ok ? await sr.json().catch(() => null) : null;
  const st = Array.isArray(rows) ? pmState(rows[0] ? rows[0].value : null) : null;
  if (!st) return q.to.map((x) => ({ name: x.name, result: 'err' }));
  if (st.mode === 'off') return q.to.map((x) => ({ name: x.name, result: 'off' }));
  const real = q.mode === 'on' && st.mode === 'on';
  const owner = await d.ownerWa(env, url).catch(() => '');
  let tpl = null;
  const out = [];
  for (const r of q.to) {
    // a contact he removed (or whose number changed) after the approval gets nothing
    const c = st.contacts.find((x) => x.name === r.name && pmMobile(x.mobile) === r.mobile);
    if (!c) { out.push({ name: r.name, result: 'gone' }); continue; }
    if (!real) {
      const t = owner ? await d.sendToOwner(env, owner, '\u05e0\u05d9\u05e1\u05d5\u05d9. \u05d4\u05d9\u05d4 \u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc ' + r.name + ':\n' + pmRender(r.name, q.text, q.link, q.form), { kind: 'reply', repeat: true, windowOpen: await d.ownerWindowOpen(env, url).catch(() => true) }).catch(() => null) : null;
      out.push({ name: r.name, result: t && t.ok ? 'trial' : 'err' }); continue;
    }
    const name = tplName(q.link, q.form);
    if (!tpl) tpl = await d.templates(env, false).catch(() => null);
    if (!(tpl || []).some((x) => x.name === name && x.status === 'APPROVED' && x.category === 'UTILITY')) { out.push({ name: r.name, result: 'pending' }); continue; }
    // the daily cap is taken before the send (compare and set), so two runs cannot pass it together
    const cap = await stateCas(url, h, PM_KEY, (cur) => { const s = pmState(cur); if (!s || (s.sent[day] || 0) >= PM_DAY_MAX) return { write: false }; addSent(s, day, 1); return { value: JSON.stringify(s) }; }, lim).catch(() => null);
    if (!cap || !cap.written) { out.push({ name: r.name, result: 'cap' }); continue; }
    const p = (t) => ({ type: 'text', text: waOneLine(t, 300) });
    const params = [p(r.name), p(q.text)].concat(q.link ? [p(q.link)] : []);
    const w = await d.metaPost(env, { messaging_product: 'whatsapp', to: r.mobile, type: 'template', template: { name, language: { code: 'he' }, components: [{ type: 'body', parameters: params }] } }).catch(() => ({ ok: false, unknown: true }));
    const wamid = w.ok && w.parsed && w.parsed.messages && w.parsed.messages[0] ? String(w.parsed.messages[0].id || '') : null;
    await fetch(url + '/rest/v1/notifications_log', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), signal: lim(),
      body: JSON.stringify([{ id: 'pm' + nowMs.toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: new Date(nowMs).toISOString(), event_type: 'people_msg', channel: w.ok ? 'whatsapp' : 'whatsapp_error',
        payload: { title: 'people message to ' + r.name, text: q.text.slice(0, 200), to: pmMask(r.mobile), wamid } }]) }).catch(() => null);
    out.push({ name: r.name, result: w.ok ? 'sent' : w.unknown ? 'unknown' : 'err' });
  }
  return out;
}
// Meta's template statuses in Hebrew: wa_me refuses an English code in a Hebrew text (26/12/2026)
const META_STATUS = { APPROVED: '\u05d0\u05d5\u05e9\u05e8', PENDING: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8', REJECTED: '\u05e0\u05d3\u05d7\u05d4', PAUSED: '\u05de\u05d5\u05e9\u05d4\u05d4', DISABLED: '\u05de\u05d5\u05e9\u05d1\u05ea', IN_APPEAL: '\u05d1\u05e2\u05e8\u05e2\u05d5\u05e8' };
const META_OTHER = '\u05de\u05e6\u05d1 \u05d0\u05d7\u05e8';
export function pmReport(res) {
  const word = { sent: '\u05e0\u05e9\u05dc\u05d7', trial: '\u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc\u05d9\u05da \u05db\u05e0\u05d9\u05e1\u05d5\u05d9', pending: '\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: \u05d4\u05ea\u05d1\u05e0\u05d9\u05ea \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d0\u05d5\u05e9\u05e8\u05d4 \u05d1-Meta', gone: '\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: \u05d4\u05e0\u05de\u05e2\u05df \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05e8\u05e9\u05d9\u05de\u05d4', cap: '\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: \u05d4\u05d2\u05e2\u05ea \u05dc\u05ea\u05e7\u05e8\u05d4 \u05d4\u05d9\u05d5\u05de\u05d9\u05ea', off: '\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: \u05d4\u05de\u05ea\u05d2 \u05db\u05d1\u05d5\u05d9', unknown: '\u05dc\u05d0 \u05d9\u05d3\u05d5\u05e2 \u05d0\u05dd \u05e0\u05e9\u05dc\u05d7 (\u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4). \u05dc\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05e9\u05d5\u05d1 \u05dc\u05e4\u05e0\u05d9 \u05e9\u05d1\u05d3\u05e7\u05ea \u05d0\u05d9\u05ea\u05d5', err: '\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: \u05ea\u05e7\u05dc\u05d4' };
  return res.map((r) => r.name + ': ' + (word[r.result] || r.result)).join('\n');
}
// What his "do it" does: q = pmPending(...). Returns { ok, text } (text = what to tell him) or { ok: false, error }.
export async function pmDo(env, q, nowMs, deps) {
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' });
  const write = async (fn) => {
    let err = 'state';
    const w = await stateCas(url, h, PM_KEY, (cur) => { const s = pmState(cur); if (!s) { err = 'the stored value cannot be read'; return { write: false }; } const e = fn(s); if (e) { err = e; return { write: false }; } return { value: JSON.stringify(s) }; }, lim).catch(() => null);
    return w && w.written ? '' : err;
  };
  if (q.kind === 'templates') {
    const t = await (deps && deps.templates ? deps.templates : pmTemplates)(env, true).catch(() => null);
    if (!t || t.some((x) => x.status === 'ERROR' || x.status === 'UNKNOWN')) return { ok: false, error: 'meta refused or is not reachable' };
    return { ok: true, text: '\u05d4\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05d4\u05d5\u05d2\u05e9\u05d5 \u05dc-Meta. \u05de\u05e6\u05d1: ' + t.map((x) => META_STATUS[x.status] || META_OTHER).join(', ') + '.' };
  }
  if (q.kind === 'on') {
    const e = await write((s) => { s.mode = 'on'; return ''; });
    return e ? { ok: false, error: e } : { ok: true, text: '\u05d4\u05de\u05ea\u05d2 \u05d3\u05dc\u05d5\u05e7. \u05de\u05e2\u05db\u05e9\u05d9\u05d5 \u05db\u05dc \u05d4\u05d5\u05d3\u05e2\u05d4 \u05dc\u05d0\u05d3\u05dd \u05e2\u05d3\u05d9\u05d9\u05df \u05de\u05d7\u05db\u05d4 \u05dc"\u05d1\u05e6\u05e2" \u05e9\u05dc\u05da. \u05dc\u05db\u05d9\u05d1\u05d5\u05d9: "\u05db\u05d1\u05d4 \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05dc\u05d0\u05e0\u05e9\u05d9\u05dd".' };
  }
  if (q.kind === 'contact') {
    const e = await write((s) => { if (s.contacts.some((c) => c.name === q.name) || s.contacts.length >= PM_CONTACT_MAX) return 'the contact is already saved or the list is full'; s.contacts.push({ name: q.name, mobile: q.mobile, at: new Date(nowMs).toISOString() }); return ''; });
    return e ? { ok: false, error: e } : { ok: true, text: q.name + ' \u05e0\u05d5\u05e1\u05e3 \u05dc\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e0\u05de\u05e2\u05e0\u05d9\u05dd.' };
  }
  if (q.kind !== 'send') return { ok: false, error: 'unknown question' };
  if (q.dates) {
    let order = null;
    const e = await write((s) => {
      if (s.orders.filter((o) => o.status === 'on').length >= PM_ORDER_MAX) return 'full';
      const n = s.orders.reduce((a, o) => Math.max(a, Number(o.n) || 0), 0) + 1;
      order = { n, to: q.to, text: q.text, link: q.link, form: q.form, dates: q.dates, hour: q.hour, mode: q.mode, signers: q.signers, status: 'on', done: [], at: new Date(nowMs).toISOString() };
      s.orders = s.orders.filter((o) => o.status === 'on').concat(s.orders.filter((o) => o.status !== 'on').slice(-20)).concat([order]);
      return '';
    });
    return e ? { ok: false, error: e } : { ok: true, text: '\u05ea\u05d5\u05d6\u05de\u05df (\u05de\u05e1\u05e4\u05e8 ' + order.n + '): ' + q.dates.map(pmDmy).join(', ') + ' \u05d1-' + two(q.hour) + ':00. \u05dc\u05d1\u05d9\u05d8\u05d5\u05dc: "\u05d1\u05d8\u05dc \u05ea\u05d6\u05de\u05d5\u05df ' + order.n + '".' };
  }
  const res = await pmSend(env, q, nowMs, deps);
  return { ok: true, results: res, text: pmReport(res) };
}
// Meta accepted a message but could not deliver it (the webhook of wa-hook): Michael is told once, with the name.
// Only a message this server sent to a person (its wamid is in the log); the status itself carries no text we repeat.
export async function pmWaStatus(env, body, nowMs, deps) {
  if (!env || !sbKey(env)) return null;
  const ids = [];
  ((body && body.entry) || []).forEach((e) => ((e && e.changes) || []).forEach((c) => {
    ((c && c.value && Array.isArray(c.value.statuses) && c.value.statuses) || []).forEach((s) => {
      const id = String((s && s.id) || '');
      if (s && s.status === 'failed' && /^wamid\.[A-Za-z0-9=_\-.]{8,200}$/.test(id) && ids.indexOf(id) < 0) ids.push(id);
    });
  }));
  if (!ids.length) return null;
  const url = sbFrom(env), now = nowMs || Date.now();
  const d = Object.assign({ sendToOwner, ownerWa, ownerWindowOpen }, deps || {});
  let told = 0;
  for (const id of ids.slice(0, 5)) {
    const r = await fetch(url + '/rest/v1/notifications_log?select=id,title:payload->>title,text:payload->>text,failed:payload->>failed&event_type=eq.people_msg&payload->>wamid=eq.' + encodeURIComponent(id) + '&limit=1', { headers: sbH(env), signal: lim() }).catch(() => null);
    const rows = r && r.ok ? await r.json().catch(() => null) : null;
    if (!Array.isArray(rows) || !rows[0] || rows[0].failed) continue;
    // marked first: Meta repeats a status, and one failure is one message to him
    const m = await fetch(url + '/rest/v1/notifications_log?id=eq.' + encodeURIComponent(rows[0].id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), signal: lim(),
      body: JSON.stringify({ channel: 'whatsapp_error', payload: { title: rows[0].title, text: rows[0].text, wamid: id, failed: new Date(now).toISOString() } }) }).catch(() => null);
    if (!m || !m.ok) continue;
    const owner = await d.ownerWa(env, url).catch(() => '');
    const name = String(rows[0].title || '').replace(/^people message to /, '');
    if (owner) { await d.sendToOwner(env, owner, '\u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05d0\u05dc ' + name + ' \u05dc\u05d0 \u05e0\u05de\u05e1\u05e8\u05d4 (\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d3\u05d7\u05d4 \u05d0\u05d5\u05ea\u05d4): ' + String(rows[0].text || ''), { kind: 'done', repeat: true, windowOpen: await d.ownerWindowOpen(env, url).catch(() => true) }).catch(() => null); told++; }
  }
  return { told };
}
// The names of a scheduled reminder are those of today. { q } = what to send, { none } = everyone signed, { error }.
export async function pmFresh(env, o, today) {
  if (!o.signers) return { q: o };
  const url = sbFrom(env);
  const get = (p) => fetch(url + '/rest/v1/' + p, { headers: sbH(env), signal: lim() }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const x = await sgLoad(get, o.signers.talk).catch(() => ({ error: 'read failed' }));
  if (x.error) return { error: x.error };
  if (x.talk.closed_at) return { none: true };
  const l = sgList(x.talk, x.emps, x.reads, x.rules, o.signers, today);
  // nobody matches the filter is not "everyone signed"
  if (!l.pool && !l.skipped.length) return { error: 'no worker matches' };
  const text = sgText(x.talk, l);
  if (!text) return { none: true, skipped: l.skipped.length };
  // a title or a name changed after his approval passes the same gate as a new text
  if (pmTextError(text)) return { error: 'the names or the title carry something a message may not hold' };
  // the manager's link runs out after 14 days: a scheduled message carries a new one
  const link = o.signers.auto ? await sgLink(env, x.talk, o.signers.dept, o.signers.role) : '';
  // no new link = the page takes no signatures now: never send the old one
  if (o.signers.auto && !link) return { error: 'the training takes no signatures from the page now' };
  return { q: Object.assign({}, o, { text }, link ? { link } : {}) };
}
// ---- the clock step (wa-morning watch): one scheduled message per tick; Sunday to Thursday, from its hour until 19:59 ----
export async function peopleMsgStep(env, nowMs, deps) {
  const now = nowMs || Date.now();
  if (!env || !sbKey(env)) return null;
  const t = pmNow(now);
  if (t.hour < PM_FROM || t.hour >= PM_TO) return null;
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' });
  const sr = await fetch(url + '/rest/v1/server_state?select=value&key=eq.' + PM_KEY, { headers: sbH(env), signal: lim() }).catch(() => null);
  if (!sr || !sr.ok) return { error: 'state ' + (sr ? sr.status : 'network') };
  const rows = await sr.json().catch(() => null);
  const st = pmState(Array.isArray(rows) && rows[0] ? rows[0].value : null);
  if (!st) return { error: 'state unreadable' };
  if (st.mode === 'off') return null;
  // a date that passed without a send (the clock was down, the switch was off) is told once, never sent late
  const missed = [], due = [];
  for (const o of st.orders.filter((x) => x.status === 'on')) {
    for (const d of o.dates) {
      if ((o.done || []).includes(d)) continue;
      if (d < t.day) missed.push({ o, d });
      else if (d === t.day && t.hour >= o.hour) due.push({ o, d });
    }
  }
  const pick = missed[0] || due[0];
  if (!pick || (!missed.length && dowOf(t.day) > 4)) return null;
  // the date is marked BEFORE the send (compare and set): two ticks cannot both send, and a cancel in between wins
  const claim = await stateCas(url, h, PM_KEY, (cur) => {
    const s = pmState(cur); const o = s && s.orders.find((x) => x.n === pick.o.n && x.status === 'on');
    if (!o || (o.done || []).includes(pick.d)) return { write: false };
    o.done = (o.done || []).concat([pick.d]);
    if (o.dates.every((d) => o.done.includes(d))) o.status = 'done';
    return { value: JSON.stringify(s) };
  }, lim).catch(() => null);
  if (!claim || !claim.written) return { skipped: 'claimed' };
  const dd = Object.assign({ sendToOwner, ownerWa, ownerWindowOpen }, deps || {});
  let text;
  if (missed.length) text = '\u05d4\u05d5\u05d3\u05e2\u05d4 \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea ' + pick.o.n + ' \u05dc\u05ea\u05d0\u05e8\u05d9\u05da ' + pmDmy(pick.d) + ' \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d4 \u05d1\u05d6\u05de\u05df \u05d5\u05dc\u05d0 \u05ea\u05d9\u05e9\u05dc\u05d7 \u05d1\u05d0\u05d9\u05d7\u05d5\u05e8: ' + pick.o.text;
  else {
    const f = await pmFresh(env, pick.o, t.day);
    if (f.error) text = '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea ' + pick.o.n + ' \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d4 \u05d4\u05d9\u05d5\u05dd: \u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05d4\u05db\u05d9\u05df \u05d0\u05ea \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e9\u05de\u05d5\u05ea \u05d1\u05d1\u05d8\u05d7\u05d4. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05de\u05d9 \u05e6\u05e8\u05d9\u05da \u05dc\u05d7\u05ea\u05d5\u05dd.';
    else if (f.none) text = '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea ' + pick.o.n + ' \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d4: \u05d0\u05d9\u05df \u05de\u05d9 \u05dc\u05d4\u05d6\u05db\u05d9\u05e8 (\u05d7\u05ea\u05de\u05d5 \u05d0\u05d5 \u05e9\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4).' + (f.skipped ? ' \u05de\u05e1\u05d5\u05de\u05e0\u05d9\u05dd \u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9\u05d9\u05dd: ' + f.skipped : '');
    else text = '\u05d4\u05d5\u05d3\u05e2\u05d4 \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea ' + pick.o.n + ' (' + f.q.text + '):\n' + pmReport(await pmSend(env, f.q, now, deps));
  }
  const owner = await dd.ownerWa(env, url).catch(() => '');
  if (owner) await dd.sendToOwner(env, owner, text, { kind: 'done', repeat: true, windowOpen: await dd.ownerWindowOpen(env, url).catch(() => true) }).catch(() => null);
  return { n: pick.o.n, date: pick.d, missed: !!missed.length };
}

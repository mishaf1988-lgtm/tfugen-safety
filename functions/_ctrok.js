// Contractor link, stage 2 (16/11/2026, Michael in a 4-question interview; DECISIONS 16/11/2026 "קישור קבלן שלב 2").
// After a contractor sends the form (api/ctr-link.js), Michael gets a WhatsApp with "בצע" / "לא" (ref ctra:<rid>).
// - Yes: the request is approved once (a second tap answers "already approved"), and the contractor goes into the
//   contractors' register (table ctr) until the end of the year (perm) or of the job (temp), tr = "הוכשר". A contractor
//   already there is updated: the same company number, or the very same name. A similar name is asked (ref ctrm:<rid>).
// - No: Michael writes why (ref ctrr:<rid>); the server makes a mail draft to the contractor with the reason and a fresh
//   link to the same request (Michael sends it), and the page keeps what the contractor typed.
// - A request waiting more than a day is asked again after the morning update (wa-morning run, ctrMorning).
// - 30 days before a permanent contractor's year in the register ends, a new link is made and sent to Michael to forward.
// The state of each request stays in server_state ctr_links (one entry per request), so several can wait at once.
import { SITE, sbFrom, tmo, SB_TIMEOUT_MS, sbHdr, sbKey } from './_shared.js';
import { accessToken, sendMailTo } from './_onedrive.js';
import { stateCas } from './_cas.js';
import { docBadLine } from './_ctrdoc.js';
import { sendToOwner, ownerWa, ownerWindowOpen, noteLastOut } from './_wa.js';
import { CTR_STATE, CTR_S_FILLED, CTR_S_SENT, CTR_DOC_L, CTR_OPT, requiredDocs, stateList, statePatch, linkTtlDays, ctrLinkId, addDays } from './_ctr.js';
import { makeCtrToken, ctrUrl, workLabel, ctrLinkCreate, ilDay, workerLink } from './api/ctr-link.js';
import { condSaid, condMerge, COND_MAX, COND_LEN } from './api/works.js';
import { stopOkSend, isStopEv, ctrWaSave, ctrWaLast, ctrWaShort } from './api/ctr-req.js';

export const CTR_S_OK = 'approved', CTR_S_REJ = 'rejecting';
export const CTR_YEAR_DAYS = 365, CTR_RENEW_DAYS = 30;
export const CTR_AGAIN_MS = 20 * 3600e3;    // asked again at the next morning update when the last ask is older than this
export const CTR_REASON_MS = 24 * 3600e3;   // a reason is taken up to a day after "no"
export const CTR_RENEW_KEY = 'ctr_renew';   // server_state: {ctr id: the end date a new link was already made for}
export const CTR_MORNING_MAX = 5;           // asks / registers / renewals per morning, each
// 16/11/2026 (DECISIONS "\u05d7\u05de\u05e9 \u05ea\u05d5\u05e1\u05e4\u05d5\u05ea \u05de\u05e1\u05e7\u05d9\u05e8\u05ea \u05d4\u05ea\u05d4\u05dc\u05d9\u05da"): a link not filled is told to Michael this long before it ends, once per link
export const CTR_NAG_MS = 3 * 864e5;
export const CTR_S_CLOSED = 'closed';
// approvals before this (16/11/2026) gave the new-worker link at the send already: the morning never sends theirs
export const CTR_WLINK_SINCE = '2026-11-16T18:00:00Z';
export const CTR_CHOICES = ['\u05d1\u05e6\u05e2', '\u05dc\u05d0'];
export const CTR_MATCH_CHOICES = ['\u05d0\u05d5\u05ea\u05d5 \u05e7\u05d1\u05dc\u05df', '\u05e7\u05d1\u05dc\u05df \u05d7\u05d3\u05e9'];
// 17/11/2026 (dev-20261117055003-bd3e: Michael answered the reason question with "this was only a test" and the server made a
// correction draft to the contractor): a button on the reason question, and a reason that says test / cancel, close the
// request with no draft, no register and no fix link.
export const CTR_TEST_CHOICE = '\u05e0\u05d9\u05e1\u05d9\u05d5\u05df, \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d1\u05dc\u05d9 \u05de\u05d9\u05d9\u05dc';
// A test only when one sentence is, whole, a test statement ("זה רק ניסיון."); a word inside a real reason never is
// (security review 17/11/2026: "החתימה לא אמיתית", "רק ניסיון של חודש בגובה" are reasons). The button is the sure way.
const TEST_SENT = /^(((\u05d6\u05d4|\u05d6\u05d5|\u05d6\u05d0\u05ea) )?((\u05d4\u05d9\u05d4|\u05d4\u05d9\u05d9\u05ea\u05d4|\u05e2\u05d3\u05d9\u05d9\u05df) )?(\u05e8\u05e7 )?(\u05e0\u05d9\u05e1\u05d9\u05d5\u05df|\u05e0\u05e1\u05d9\u05d5\u05df|\u05e0\u05d9\u05e1\u05d5\u05d9|\u05d1\u05d3\u05d9\u05e7\u05d4|\u05d8\u05e1\u05d8)( \u05d1\u05dc\u05d1\u05d3)?|\u05e1\u05d9\u05d9\u05de\u05e0\u05d5 \u05e2\u05dd (\u05d4)?(\u05e0\u05d9\u05e1\u05d9\u05d5\u05e0\u05d5\u05ea|\u05e0\u05e1\u05d9\u05d5\u05e0\u05d5\u05ea|\u05e0\u05d9\u05e1\u05d5\u05d9\u05d9\u05dd|\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea)|\u05dc\u05e1\u05d2\u05d5\u05e8 \u05d1\u05dc\u05d9 \u05de\u05d9\u05d9\u05dc|\u05e0\u05d9\u05e1\u05d9\u05d5\u05df, \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d1\u05dc\u05d9 \u05de\u05d9\u05d9\u05dc)$/;
export const ctrIsTest = (s) => String(s || '').split(/[.!\n]+/).map((x) => x.replace(/\s+/g, ' ').trim()).some((x) => x && TEST_SENT.test(x));
export const CTR_TRAINED = '\u05d4\u05d5\u05db\u05e9\u05e8', CTR_ACTIVE = '\u05e4\u05e2\u05d9\u05dc', CTR_INACTIVE = '\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc';
const KIND_TY = { perm: '\u05e7\u05d1\u05d5\u05e2', temp: '\u05d6\u05de\u05e0\u05d9' };
const RID = 'c[0-9a-z]{6,16}';

const dmy = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '');
const one = (s, n) => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const digits = (s) => String(s || '').replace(/\D/g, '');

// ---- pure ----
// The request id a message refers to: the tapped / replied message (about, its log line carries "| ref <kind>:<rid> |"),
// else, when nothing was replied to, the newest message the server sent (prev.ref). {rid, by: 'about' | 'prev'} or null.
export function ctrRefOf(kind, about, prev) {
  const a = String(about || '');
  // a reply to another message never falls back to the newest one (as delRefOf)
  if (a) { const x = new RegExp('\\| ref ' + kind + ':(' + RID + ') \\| [^|]*$').exec(a); return x ? { rid: x[1], by: 'about' } : null; }
  const p = new RegExp('^' + kind + ':(' + RID + ')$').exec(String((prev && prev.ref) || ''));
  return p ? { rid: p[1], by: 'prev' } : null;
}
// The last day in the register: a year from the approval (perm), or the job's last day (temp). YYYY-MM-DD.
// 16/11/2026 (DECISIONS "five additions"): never past the document that ends first (first_e, from the page's "valid until").
export function ctrEnd(e, nowMs) {
  const base = e && e.kind === 'temp' && /^\d{4}-\d{2}-\d{2}$/.test(String(e.de || '')) ? e.de : ilDay(nowMs + CTR_YEAR_DAYS * 864e5);
  const f = String((e && e.first_e) || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(f) && f < base ? f : base;
}
// The document that cut the approval short, for the question and the answer ('' when none did).
const firstNote = (e, nowMs) => (e && e.first_e && ctrEnd(e, nowMs) === e.first_e && e.first_doc ? ' (\u05d4\u05de\u05e1\u05de\u05da \u05e9\u05e4\u05d2 \u05e8\u05d0\u05e9\u05d5\u05df: ' + one(e.first_doc, 60) + ')' : '');
// 16/12/2026 (process gaps): a worker's ID that fails the Israeli check digit is a warning for Michael, never a block (a passport
// may be all digits too). Rows by their place in the form, no names (WhatsApp). e.idwarn = [1-based row numbers] from ctr-link.
export const idWarnLine = (e) => {
  const w = Array.isArray(e && e.idwarn) ? e.idwarn.filter((x) => Number.isInteger(x) && x > 0).slice(0, 10) : [];
  return w.length ? '\u05e9\u05d9\u05dd \u05dc\u05d1: \u05d0\u05e6\u05dc \u05e2\u05d5\u05d1\u05d3 ' + w.join(', ') + ' \u05de\u05e1\u05e4\u05e8 \u05d4\u05d6\u05d4\u05d5\u05ea \u05dc\u05d0 \u05e2\u05d1\u05e8 \u05d1\u05d3\u05d9\u05e7\u05ea \u05e1\u05e4\u05e8\u05ea \u05d1\u05d9\u05e7\u05d5\u05e8\u05ea. \u05d0\u05dd \u05d6\u05d4 \u05d3\u05e8\u05db\u05d5\u05df, \u05d6\u05d4 \u05d1\u05e1\u05d3\u05e8, \u05d5\u05d0\u05dd \u05dc\u05d0, \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05de\u05d5\u05dc \u05d4\u05e7\u05d1\u05dc\u05df.' + '\n' : '';
};
// 28/12/2026: the signature rows were not all saved, or an earlier round's rows could not be put aside (ctr-link reads_err).
export const readsErrLine = (e) => (e && e.reads_err ? '\u05e9\u05d9\u05dd \u05dc\u05d1: \u05e8\u05d9\u05e9\u05d5\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8 \u05d1\u05de\u05dc\u05d5\u05d0\u05d5. \u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d5\u05e4\u05e1 146.03.' + '\n' : '');
export function ctrAskText(e, nowMs) {
  const works = Array.isArray(e.works) ? e.works.map(workLabel).join(', ') : '';
  return '\u05e7\u05d1\u05dc\u05df \u05e9\u05dc\u05d7 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8: ' + one(e.company, 80) + ' (' + (e.kind === 'temp' ? '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea' : '\u05e7\u05d1\u05dc\u05df \u05e7\u05d1\u05d5\u05e2') + ').\n'
    + (works ? '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea: ' + works + '.\n' : '')
    + (Number(e.workers) || 0) + ' \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05ea\u05de\u05d5 \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, ' + (Number(e.files) || 0) + ' \u05e7\u05d1\u05e6\u05d9\u05dd. \u05d4\u05db\u05dc \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df \u05d5\u05d1\u05de\u05d9\u05d9\u05dc \u05e9\u05dc\u05da.\n'
    + idWarnLine(e)
    + readsErrLine(e)
    + docBadLine(e)
    + '\u05dc\u05d0\u05e9\u05e8 \u05d5\u05dc\u05d4\u05db\u05e0\u05d9\u05e1 \u05dc\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e2\u05d3 ' + dmy(ctrEnd(e, nowMs)) + firstNote(e, nowMs) + '?';
}
// A company name for comparing: no quotes, no "בע\"מ", no punctuation, one space, lower case.
export function normName(s) {
  return String(s || '').replace(/\u05d1\u05e2["'\u05f4\u05f3]?\u05de/g, ' ').replace(/["'\u05f4\u05f3.,()\-_/\\]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}
// Which register row this request is: {id, how: 'cid' | 'name'} | {similar: row} | {none: true}. A row with another
// company number is never "the same" by name; a similar name (one inside the other, 3+ letters) is asked.
export function matchCtr(rows, e) {
  const list = (Array.isArray(rows) ? rows : []).filter((x) => x && x.id);
  const cn = digits(e && e.cnum);
  const n = normName(e && e.company);
  // the same number under another name is asked (security review 16/11/2026: the number is not in the question Michael
  // sees, so a typed number of another contractor would have changed that contractor's row)
  if (cn) { const r = list.find((x) => digits(x.cid) === cn); if (r) return normName(r.n) === n ? { id: r.id, how: 'cid' } : { similar: r }; }
  if (!n) return { none: true };
  const otherCid = (x) => cn && digits(x.cid) && digits(x.cid) !== cn;
  const ex = list.filter((x) => normName(x.n) === n);
  const same = ex.filter((x) => !otherCid(x));
  if (same.length === 1) return { id: same[0].id, how: 'name' };
  if (ex.length) return { similar: ex[0] };
  const sim = n.length >= 3 ? list.find((x) => { const o = normName(x.n); return o.length >= 3 && (o.indexOf(n) >= 0 || n.indexOf(o) >= 0); }) : null;
  return sim ? { similar: sim } : { none: true };
}
const tyOf = (e) => (KIND_TY[e.kind] || KIND_TY.perm) + (Array.isArray(e.works) && e.works.length ? ': ' + e.works.map(workLabel).join(', ') : '');
// A new register row (no id): what the contractor typed and the approval.
export function ctrNewRow(e) {
  return { n: one(e.company, 80), cid: digits(e.cnum) || null, ty: tyOf(e), c: one(e.contact, 60) || null, ph: one(e.mobile, 15) || null,
    e: e.until, tr: CTR_TRAINED, s: CTR_ACTIVE, file_url: e.form || e.summary || null,
    ins: insDay(e), ins_src: insDay(e) ? insLine(e) : null };
}
// The insurance end the contractor gave on the page (16/11/2026, ins_e), and where it came from (as the app's ins_src lines).
const insDay = (e) => (/^\d{4}-\d{2}-\d{2}$/.test(String((e && e.ins_e) || '')) ? e.ins_e : null);
const insLine = (e) => dmy(String(e.ok_at || new Date().toISOString()).slice(0, 10)) + ' \u05de\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(e.ins_e) + (e.form || e.summary ? ': ' + (e.form || e.summary) : '');
// The patch of a row already there: never empties a field, never shortens its date (a job inside a permanent year keeps the year).
export function ctrUpdate(cur, e) {
  const p = { tr: CTR_TRAINED, s: CTR_ACTIVE };
  if (digits(e.cnum) && !digits(cur && cur.cid)) p.cid = digits(e.cnum);
  if (one(e.contact, 60)) p.c = one(e.contact, 60);
  if (one(e.mobile, 15)) p.ph = one(e.mobile, 15);
  // the newest signed form (16/11/2026 review: a contractor already in the register kept no link to it)
  if (e.form || e.summary) p.file_url = e.form || e.summary;
  // the newest insurance certificate wins (it may end sooner than the one before); its line on top of the old ones
  if (insDay(e)) { p.ins = insDay(e); p.ins_src = (insLine(e) + (cur && cur.ins_src ? '\n' + cur.ins_src : '')).slice(0, 2000); }
  if (!(cur && /^\d{4}-\d{2}-\d{2}$/.test(String(cur.e || '')) && String(cur.e) > String(e.until))) { p.e = e.until; p.ty = tyOf(e); }
  return p;
}
// The register rows whose permanent year ends within CTR_RENEW_DAYS and that have no new link yet for that date.
export function renewDue(rows, today, done) {
  const lim = ilDay(Date.parse(today + 'T12:00:00Z') + CTR_RENEW_DAYS * 864e5);
  const d = done && typeof done === 'object' ? done : {};
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.id && String(r.ty || '').indexOf(KIND_TY.perm) === 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(r.e || ''))
    && r.e >= today && r.e <= lim && r.s !== CTR_INACTIVE && d[r.id] !== r.e);
}
export function ctrDraftBody(e, reason, link, expDay) {
  return '\u05d1\u05d3\u05e7\u05e0\u05d5 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05e9\u05dc\u05d7\u05ea\u05dd \u05e2\u05d1\u05d5\u05e8 ' + one(e.company, 80) + ', \u05d5\u05d9\u05e9 \u05e6\u05d5\u05e8\u05da \u05d1\u05ea\u05d9\u05e7\u05d5\u05df:\n' + one(reason, 600) + '\n\n'
    + '\u05d0\u05e4\u05e9\u05e8 \u05dc\u05ea\u05e7\u05df \u05d5\u05dc\u05e9\u05dc\u05d5\u05d7 \u05e9\u05d5\u05d1 \u05d1\u05d0\u05d5\u05ea\u05d5 \u05d8\u05d5\u05e4\u05e1, \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d6\u05d4 (\u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(expDay) + '):\n' + link + '\n\n'
    + '\u05e4\u05e8\u05d8\u05d9 \u05d4\u05d7\u05d1\u05e8\u05d4 \u05d5\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05db\u05d1\u05e8 \u05de\u05d5\u05dc\u05d0\u05d5 \u05d1\u05d8\u05d5\u05e4\u05e1. \u05d0\u05ea \u05d4\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e6\u05e8\u05d9\u05da \u05dc\u05e6\u05e8\u05e3 \u05e9\u05d5\u05d1, \u05d5\u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05e9\u05d5\u05d1.';
}
// The mail to the contractor after "\u05d1\u05e6\u05e2" (16/11/2026): the new-worker link, and what a worker at height does.
export function ctrWorkerBody(e, link, expDay) {
  return '\u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05dc ' + one(e.company, 80) + ' \u05d0\u05d5\u05e9\u05e8' + (e.until ? ', \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(e.until) : '') + '.\n\n'
    + '\u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05e9\u05dc\u05db\u05dd \u05e0\u05db\u05e0\u05e1 \u05dc\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d6\u05d4 \u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 \u05d4\u05e8\u05d0\u05e9\u05d5\u05e0\u05d4 \u05dc\u05de\u05e4\u05e2\u05dc, \u05e7\u05d5\u05e8\u05d0 \u05d0\u05ea \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d7\u05d5\u05ea\u05dd:\n' + link + '\n' + '(\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(expDay) + ')\n\n'
    + '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05de\u05e1\u05de\u05df \u05d6\u05d0\u05ea \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8, \u05de\u05e6\u05dc\u05dd \u05d0\u05ea \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc\u05d5 \u05d5\u05db\u05d5\u05ea\u05d1 \u05e2\u05d3 \u05de\u05ea\u05d9 \u05d4\u05d5\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3. \u05d1\u05dc\u05d9 \u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e2\u05d5\u05d1\u05d3 \u05dc\u05d0 \u05e0\u05db\u05e0\u05e1 \u05dc\u05de\u05e4\u05e2\u05dc.';
}
const EMAIL_RE = /^[^\s@<>"';,]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,}$/;

// A link the contractor did not fill, ending within CTR_NAG_MS: told once per link (nag = the exp it was told for, so a
// fresh link after "no" is told again). A link made less than a day ago is not told (a short job's link).
export function nagDue(list, nowMs) {
  return (Array.isArray(list) ? list : []).filter((x) => x && x.status === CTR_S_SENT && x.exp && x.nag !== x.exp
    && Date.parse(x.exp) > nowMs && Date.parse(x.exp) - nowMs <= CTR_NAG_MS && nowMs - (Date.parse(x.created_at || '') || 0) > 864e5);
}
// 19/11/2026 (dev-20261119044614-w1zg: three reminders on Michael's own test links, "\u05d1\u05d3\u05d9\u05e7\u05d4 \u05dc\u05d0", "\u05d1\u05d3\u05d9\u05e7\u05d4" and a nameless one): a link with
// no company name, or whose name has a whole word test / trial, is not told (marked, so it is not looked at again).
const TEST_WORDS = ['\u05d1\u05d3\u05d9\u05e7\u05d4', '\u05e0\u05d9\u05e1\u05d9\u05d5\u05df', '\u05e0\u05e1\u05d9\u05d5\u05df', '\u05e0\u05d9\u05e1\u05d5\u05d9', '\u05d8\u05e1\u05d8', 'test', 'demo'];
export const ctrTestName = (s) => { const n = one(s, 80).toLowerCase(); return !n || n.split(/[^a-z0-9\u0590-\u05ff]+/).some((w) => TEST_WORDS.indexOf(w) >= 0); };
// Several links due on one morning: one message, a line each.
export function nagManyText(list) {
  return '\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0\u05d5 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df, \u05d5\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05d4\u05dd \u05e4\u05d2 \u05d1\u05e7\u05e8\u05d5\u05d1:\n'
    + list.map((e) => '- ' + one(e.company, 60) + ', \u05e4\u05d2 \u05d1-' + dmy(ilDay(Date.parse(e.exp)))).join('\n')
    + '\n\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05d6\u05db\u05d9\u05e8 \u05dc\u05d4\u05dd, \u05d5\u05d0\u05d7\u05e8\u05d9 \u05e9\u05d9\u05e4\u05d5\u05d2 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.';
}
export function nagText(e) {
  return '\u05d4\u05e7\u05d1\u05dc\u05df ' + (one(e.company, 60) || '\u05dc\u05dc\u05d0 \u05e9\u05dd') + ' \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df, \u05d5\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05d5 \u05e4\u05d2 \u05d1-' + dmy(ilDay(Date.parse(e.exp))) + '. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05d6\u05db\u05d9\u05e8 \u05dc\u05d5, \u05d5\u05d0\u05d7\u05e8\u05d9 \u05e9\u05d9\u05e4\u05d5\u05d2 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.';
}
// A temporary job's request still waiting for Michael after the job's last day: closed, not asked again (one message).
export function endedDue(list, today) {
  return (Array.isArray(list) ? list : []).filter((x) => x && x.status === CTR_S_FILLED && x.files != null && x.kind === 'temp'
    && /^\d{4}-\d{2}-\d{2}$/.test(String(x.de || '')) && x.de < today);
}
export function endedText(e) {
  return '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05e9\u05dc ' + one(e.company, 60) + ' (\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea ' + dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de) + ') \u05e0\u05e1\u05d2\u05e8\u05d4: \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4 \u05d1\u05dc\u05d9 \u05d0\u05d9\u05e9\u05d5\u05e8, \u05d5\u05d4\u05e7\u05d1\u05dc\u05df \u05dc\u05d0 \u05e0\u05db\u05e0\u05e1 \u05dc\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd. \u05dc\u05d0 \u05d0\u05e9\u05d0\u05dc \u05e2\u05dc\u05d9\u05d4 \u05e9\u05d5\u05d1.';
}

// ---- the database and WhatsApp ----
const hdr = (env) => { const k = sbKey(env); return sbHdr(k, { 'Content-Type': 'application/json' }); };
async function sb(env, path, opt) {
  const o = opt || {};
  const r = await fetch(sbFrom(env) + '/rest/v1/' + path, { method: o.method || 'GET', headers: Object.assign(hdr(env), o.headers || {}), body: o.body, signal: tmo(SB_TIMEOUT_MS) });
  if (!r.ok) throw new Error(path.split('?')[0] + ' ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
export async function ctrEntries(env) {
  const rows = await sb(env, 'server_state?select=value&key=eq.' + CTR_STATE);
  return stateList(rows && rows[0] && rows[0].value);
}
// One entry patched under compare-and-swap; when = the status it must have now, or a function of the entry.
export async function ctrPatch(env, rid, patch, when) {
  let err = null;
  const w = await stateCas(sbFrom(env), hdr(env), CTR_STATE, (cur) => {
    const p = statePatch(cur, rid, patch, when);
    if (p.error) { err = p; return { write: false }; }
    return { value: JSON.stringify(p.list) };
  }, () => tmo(SB_TIMEOUT_MS));
  return err || (w && w.written ? { ok: true } : { error: 'write' });
}
// A message to Michael from the server, logged like routine-db wa_me (event assistant, its ref and wamid), so a tap or a
// reply on it finds its request. {ok, held} or {ok:false, error}.
// kind (11/12/2026): 'reply' only for what Michael asked for right now (ctr_probe with force); else 'ctr', held on a weekend
export async function ctrSay(env, text, ref, choices, kind) {
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { ok: false, error: 'whatsapp not configured' };
  const url = sbFrom(env), to = await ownerWa(env, url);
  if (!to) return { ok: false, error: 'no owner number' };
  const open = await ownerWindowOpen(env, url);
  // a closed window goes as the template, without buttons: the answer is a reply to the message itself (it carries the ref)
  if (!open && choices && choices.length) text = text + '\n\u05dc\u05e2\u05e0\u05d5\u05ea \u05e2\u05dc \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05d4\u05d6\u05d5: ' + choices.join(' \u05d0\u05d5 ') + '.';
  const r = kind === 'reply' ? await sendToOwner(env, to, text, { kind: 'reply', ref, choices: choices || null, windowOpen: open, repeat: true })
    : await sendToOwner(env, to, text, { kind: 'ctr', ref, choices: choices || null, windowOpen: open, repeat: true });
  if (r.ok && !r.held) await noteLastOut(env, url, text, ref);
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: new Date().toISOString(),
      event_type: 'assistant', channel: r.held ? 'held' : r.ok ? 'whatsapp' : 'whatsapp_error',
      payload: { title: one(text, 120), text: String(text).slice(0, 1500), via: r.via || null, wamid: r.wamid || null, ref: String(ref || 'none').slice(0, 40), detail: r.error || null } }]) }).catch(() => {});
  return r.ok ? { ok: true, held: !!r.held } : { ok: false, error: r.error || 'send' };
}
// The approval question for one request (after the send, and again from the morning update).
export async function ctrAsk(env, rid, nowMs) {
  const e = (await ctrEntries(env)).find((x) => x.id === rid);
  if (!e || e.status !== CTR_S_FILLED || e.files == null) return { ok: false, error: 'not waiting' };
  const s = await ctrSay(env, ctrAskText(e, nowMs), 'ctra:' + rid, CTR_CHOICES);
  if (s.ok && !s.held) await ctrPatch(env, rid, { ask_at: new Date(nowMs).toISOString(), asks: (Number(e.asks) || 0) + 1 }, CTR_S_FILLED);
  return s;
}

// The new-worker link after "\u05d1\u05e6\u05e2" (16/11/2026, DECISIONS "five additions"): a draft to the contractor when there is a mail
// and deps.draft, else the link in the line for Michael to forward. Marked once (wlink) under the approved status.
// {line} for Michael's message ('' when no link could be made).
export async function ctrWorkerSend(env, e, nowMs, deps) {
  const link = await workerLink(env, { kind: e.kind, de: e.de }, e, nowMs).catch(() => null);
  if (!link) return { line: '' };
  const from = Date.parse(e.at || '') || nowMs;
  const endDay = e.until && e.until < ilDay(from + 365 * 864e5) ? e.until : ilDay(from + 364 * 864e5);
  let drafted = false;
  if (EMAIL_RE.test(String(e.email || '')) && deps && deps.draft) {
    const d = await deps.draft({ op: 'mail_draft', agent: 'ctr-link', why: 'contractor approved (Michael: \u05d1\u05e6\u05e2): the new-worker link',
      to: e.email, subject: '\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 - ' + SITE.company, body: ctrWorkerBody(e, link, endDay) }).catch(() => null);
    drafted = !!(d && d.ok);
  }
  await ctrPatch(env, e.id, { wlink: drafted ? 'draft' : 'said', wlink_at: new Date(nowMs).toISOString() }, CTR_S_OK).catch(() => null);
  return { line: drafted ? '\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d1\u05e7\u05e9\u05d4 \u05dc\u05d4\u05db\u05e0\u05ea \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e7\u05d1\u05dc\u05df \u05e2\u05dd \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9. \u05d4\u05d9\u05d0 \u05d0\u05de\u05d5\u05e8\u05d4 \u05dc\u05d4\u05d5\u05e4\u05d9\u05e2 \u05d1\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05d1-Outlook \u05ea\u05d5\u05da \u05db\u05de\u05d4 \u05d3\u05e7\u05d5\u05ea, \u05d5\u05d0\u05e0\u05d9 \u05dc\u05d0 \u05e8\u05d5\u05d0\u05d4 \u05d0\u05dd \u05e0\u05d5\u05e6\u05e8\u05d4 \u05d1\u05e4\u05d5\u05e2\u05dc. \u05d0\u05dd \u05dc\u05d0 \u05d4\u05d5\u05e4\u05d9\u05e2\u05d4, \u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 \u05d5\u05d0\u05e9\u05dc\u05d7 \u05dc\u05da \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8. \u05d0\u05ea\u05d4 \u05e9\u05d5\u05dc\u05d7.' : '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9, \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05e7\u05d1\u05dc\u05df:\n' + link };
}

// 20/12/2026 (dev-20261220132857-1616, Michael: "\u05d1\u05e6\u05e2: \u05de\u05d9\u05d9\u05dc \u05d5\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05d9\u05dd"): a shutdown contractor (ev stop-...) gets the approval
// by itself, mail and WhatsApp (ctr-req.js stopOkSend), in place of the draft. Anything that stops it = the draft, as before.
export async function ctrStopOk(env, e, nowMs, deps) {
  const r = await stopOkSend(env, e, nowMs, deps && deps.stop).catch((x) => ({ err: String((x && x.message) || x).slice(0, 120) }));
  // 24/12/2026: another run holds this approval (sending or sent): no second mail and no draft
  if (r && r.busy) return { line: '\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e7\u05d1\u05dc\u05df \u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7 \u05d0\u05d5 \u05e0\u05de\u05e6\u05d0 \u05d1\u05e9\u05dc\u05d9\u05d7\u05d4, \u05dc\u05d0 \u05e9\u05dc\u05d7\u05ea\u05d9 \u05e9\u05d5\u05d1.' };
  if (!r || !r.ok) return ctrWorkerSend(env, e, nowMs, deps);
  const wa = { sent: ' \u05d5\u05d2\u05dd \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4.', pending: ' \u05d4\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d9\u05d9\u05e9\u05dc\u05d7 \u05dc\u05d1\u05d3 \u05db\u05e9\u05d4\u05ea\u05d1\u05e0\u05d9\u05ea \u05ea\u05d0\u05d5\u05e9\u05e8 \u05d1-Meta.', 'no mobile': ' \u05d1\u05dc\u05d9 \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4: \u05d0\u05d9\u05df \u05dc\u05d5 \u05e0\u05d9\u05d9\u05d3 \u05ea\u05e7\u05d9\u05df.', test: ' \u05d1\u05dc\u05d9 \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4: \u05de\u05e6\u05d1 \u05e0\u05d9\u05e1\u05d9\u05d5\u05df.', err: ' \u05d4\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05dc\u05d0 \u05d9\u05e6\u05d0, \u05d0\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05d1\u05d5\u05e7\u05e8.' }[r.wa] || '';
  return { line: '\u05e9\u05dc\u05d7\u05ea\u05d9 \u05dc' + one(e.company, 60) + ' \u05de\u05d9\u05d9\u05dc \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05dd \u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05d5\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 (\u05d4\u05d5\u05d0 \u05d0\u05e6\u05dc\u05da \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5).' + wa };
}
const GONE = '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05d4\u05d6\u05d5 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05ea. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05dc\u05e7\u05d1\u05dc\u05df.';
const notWaiting = (e) => '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05e9\u05dc ' + one(e.company, 60) + ' \u05db\u05d1\u05e8 \u05dc\u05d0 \u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8.';
// The tap on "בצע" / "לא". {text, ref, choices}.
export async function fastCtrOk(env, fr, nowMs, deps) {
  const e = (await ctrEntries(env)).find((x) => x.id === fr.id);
  if (!e) return { text: GONE, ref: 'ctr-gone' };
  if (e.status === CTR_S_OK) return { text: '\u05db\u05d1\u05e8 \u05d0\u05d5\u05e9\u05e8: ' + one(e.company, 60) + ', \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e2\u05d3 ' + dmy(e.until) + '.', ref: 'ctr-done' };
  if (e.status !== CTR_S_FILLED || e.files == null) return { text: notWaiting(e), ref: 'ctr-gone' };
  const iso = new Date(nowMs).toISOString();
  if (!fr.yes) {
    const p = await ctrPatch(env, fr.id, { status: CTR_S_REJ, rej_at: iso }, CTR_S_FILLED);
    if (p.error) return { text: notWaiting(e), ref: 'ctr-gone' };
    return { text: '\u05de\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df \u05d0\u05e6\u05dc ' + one(e.company, 60) + '? \u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 \u05d1\u05de\u05e9\u05e4\u05d8 \u05d0\u05d7\u05d3. \u05d0\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05ea \u05de\u05d9\u05d9\u05dc \u05dc\u05e7\u05d1\u05dc\u05df \u05e2\u05dd \u05d4\u05e1\u05d9\u05d1\u05d4 \u05d5\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df, \u05d5\u05d0\u05ea\u05d4 \u05e9\u05d5\u05dc\u05d7 \u05d0\u05d5\u05ea\u05d4. \u05d0\u05dd \u05d6\u05d4 \u05d4\u05d9\u05d4 \u05e8\u05e7 \u05e0\u05d9\u05e1\u05d9\u05d5\u05df, \u05dc\u05d7\u05e5 \u05e2\u05dc \u05d4\u05db\u05e4\u05ea\u05d5\u05e8 \u05d5\u05d0\u05e1\u05d2\u05d5\u05e8 \u05d1\u05dc\u05d9 \u05de\u05d9\u05d9\u05dc.', ref: 'ctrr:' + fr.id, choices: [CTR_TEST_CHOICE] };
  }
  const until = ctrEnd(e, nowMs);
  // the one approval: under compare-and-swap from "filled", so a second tap finds it approved
  const p = await ctrPatch(env, fr.id, { status: CTR_S_OK, ok_at: iso, until }, CTR_S_FILLED);
  if (p.error) return p.status === CTR_S_OK ? { text: '\u05db\u05d1\u05e8 \u05d0\u05d5\u05e9\u05e8: ' + one(e.company, 60) + '.', ref: 'ctr-done' } : { text: notWaiting(e), ref: 'ctr-gone' };
  const ok = Object.assign({}, e, { status: CTR_S_OK, until, ok_at: iso });
  const r = await ctrRegister(env, ok, null);
  const w = isStopEv(ok.ev) ? await ctrStopOk(env, ok, nowMs, deps) : await ctrWorkerSend(env, ok, nowMs, deps);
  return w.line ? Object.assign({}, r, { text: r.text + '\n\n' + w.line }) : r;
}
// Writes the approved request into the register. force = a row id Michael chose, 'new', or null (match it here).
export async function ctrRegister(env, e, force) {
  const name = one(e.company, 60);
  try {
    const rows = await sb(env, 'ctr?select=id,n,cid,e,ty,s,ins_src&limit=2000');
    const m = force === 'new' ? { none: true } : force ? { id: force } : matchCtr(rows, e);
    if (m.similar) {
      await ctrPatch(env, e.id, { reg: 'ask', reg_ask: m.similar.id }, CTR_S_OK);
      return { text: '\u05d0\u05d5\u05e9\u05e8. \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05d9\u05e9 \u05e7\u05d1\u05dc\u05df \u05d1\u05e9\u05dd \u05d3\u05d5\u05de\u05d4: ' + one(m.similar.n, 60) + '. \u05d6\u05d4 \u05d0\u05d5\u05ea\u05d5 \u05e7\u05d1\u05dc\u05df \u05db\u05de\u05d5 ' + name + '?', ref: 'ctrm:' + e.id, choices: CTR_MATCH_CHOICES };
    }
    let id = m.id, rowName = name;
    if (id) {
      const cur = (rows || []).find((x) => x.id === id);
      if (cur) rowName = one(cur.n, 60) || name;
      if (!cur) return { text: '\u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05d1\u05d7\u05e8\u05ea \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05de\u05e8\u05e9\u05dd. \u05db\u05ea\u05d5\u05d1 \u05dc\u05e2\u05d5\u05d6\u05e8 "\u05e8\u05e9\u05d5\u05dd \u05d0\u05ea ' + name + ' \u05d1\u05de\u05e8\u05e9\u05dd".', ref: 'ctr-reg-fail' };
      await sb(env, 'ctr?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(ctrUpdate(cur, e)) });
    } else {
      id = 'ctr' + String(e.until || '').slice(2, 4) + '-' + e.id;
      await sb(env, 'ctr?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([Object.assign({ id }, ctrNewRow(e))]) });
    }
    await ctrPatch(env, e.id, { reg: id, reg_ask: null }, CTR_S_OK);
    return { text: '\u05d0\u05d5\u05e9\u05e8. ' + rowName + (m.id ? ' \u05e2\u05d5\u05d3\u05db\u05df' : ' \u05e0\u05d5\u05e1\u05e3') + ' \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(e.until) + firstNote(e, Date.parse(e.ok_at || '') || Date.now()) + (insDay(e) ? ', \u05d4\u05d1\u05d9\u05d8\u05d5\u05d7 \u05e2\u05d3 ' + dmy(insDay(e)) : '') + '. \u05d4\u05e7\u05d1\u05dc\u05df \u05e1\u05d5\u05de\u05df "\u05d4\u05d5\u05db\u05e9\u05e8" \u05d1\u05de\u05e8\u05e9\u05dd. \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05d7\u05ea\u05de\u05d5 \u05e0\u05e9\u05de\u05e8\u05d9\u05dd \u05d1\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d7\u05ea\u05d5\u05dd \u05d5\u05d1\u05de\u05e1\u05da \u05d4\u05e7\u05d1\u05dc\u05df, \u05d5\u05dc\u05d0 \u05de\u05e1\u05d5\u05de\u05df \u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05d1\u05e0\u05e4\u05e8\u05d3.'
      + (e.kind === 'temp' ? '' : ' 30 \u05d9\u05d5\u05dd \u05dc\u05e4\u05e0\u05d9 \u05d4\u05e1\u05d5\u05e3 \u05ea\u05e7\u05d1\u05dc \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d5\u05db\u05df \u05dc\u05e9\u05dc\u05d9\u05d7\u05d4.'), ref: 'ctr-done' };
  } catch (x) {
    return { text: '\u05d0\u05d5\u05e9\u05e8, \u05d0\u05d1\u05dc \u05d4\u05db\u05ea\u05d9\u05d1\u05d4 \u05dc\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e0\u05db\u05e9\u05dc\u05d4 (' + one(x && x.message, 60) + '). \u05d0\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05de\u05d7\u05e8 \u05d1\u05e2\u05d3\u05db\u05d5\u05df \u05d4\u05d1\u05d5\u05e7\u05e8.', ref: 'ctr-reg-fail' };
  }
}
// The tap on "same contractor" / "new contractor".
export async function fastCtrMatch(env, fr) {
  const e = (await ctrEntries(env)).find((x) => x.id === fr.id);
  if (!e || e.status !== CTR_S_OK || e.reg !== 'ask' || !e.reg_ask) return { text: e && e.reg && e.reg !== 'ask' ? '\u05db\u05d1\u05e8 \u05e0\u05e8\u05e9\u05dd \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.' : GONE, ref: 'ctr-gone' };
  return ctrRegister(env, e, fr.n === 1 ? e.reg_ask : 'new');
}
export const CTR_CH_CHOICES = ['\u05de\u05d9\u05d9\u05dc', '\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4', '\u05e9\u05e0\u05d9\u05d4\u05dd'];
async function ctrFixDraft(e, text, deps) {
  const d = await deps.draft({ op: 'mail_draft', agent: 'ctr-link', why: 'contractor form returned for a fix (Michael: ' + one(e.rej || '', 80) + ')',
    to: e.email, subject: '\u05ea\u05d9\u05e7\u05d5\u05df \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df - ' + SITE.company, body: text }).catch(() => null);
  return !!(d && d.ok);
}
// The tap on "\u05de\u05d9\u05d9\u05dc" / "\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4" / "\u05e9\u05e0\u05d9\u05d4\u05dd" (n = 1..3) after a reason. Nothing goes to the contractor from here.
export async function fastCtrChannel(env, fr, nowMs, deps) {
  const e = (await ctrEntries(env)).find((x) => x.id === fr.id);
  if (!e || e.status !== CTR_S_SENT) return { text: GONE, ref: 'ctr-gone' };
  const rec = await ctrWaLast(env, e.id, nowMs, CTR_REASON_MS);
  if (!rec) return { text: '\u05d4\u05e0\u05d5\u05e1\u05d7 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05e9\u05de\u05d5\u05e8. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05d4\u05db\u05d9\u05df \u05d0\u05d5\u05ea\u05d5 \u05e9\u05d5\u05d1.', ref: 'ctr-gone' };
  const out = [];
  if (fr.n === 1 || fr.n === 3) {
    const ok = EMAIL_RE.test(String(e.email || '')) && !!(deps && deps.draft) && await ctrFixDraft(e, rec.text, deps);
    out.push(ok ? '\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d1\u05e7\u05e9\u05d4 \u05dc\u05d4\u05db\u05e0\u05ea \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc' + one(e.company, 60) + '. \u05d4\u05d9\u05d0 \u05d0\u05de\u05d5\u05e8\u05d4 \u05dc\u05d4\u05d5\u05e4\u05d9\u05e2 \u05d1\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05d1-Outlook \u05d1\u05ea\u05d5\u05da \u05db\u05de\u05d4 \u05d3\u05e7\u05d5\u05ea, \u05d5\u05d0\u05e0\u05d9 \u05dc\u05d0 \u05e8\u05d5\u05d0\u05d4 \u05d0\u05dd \u05e0\u05d5\u05e6\u05e8\u05d4 \u05d1\u05e4\u05d5\u05e2\u05dc.' : '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05d4\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05ea \u05de\u05d9\u05d9\u05dc. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8.');
  }
  if (fr.n === 2 || fr.n === 3) {
    const url = await ctrWaShort(env, rec.id, nowMs);
    out.push(url ? '\u05dc\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df \u05e9\u05dc\u05da, \u05dc\u05dc\u05d7\u05d5\u05e5 \u05e2\u05dc \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8:\n' + url : '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05d4\u05db\u05d9\u05df \u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4.');
  }
  return { text: out.join('\n\n'), ref: 'ctr-rej' };
}
// 24/12/2026 (Michael in the questionnaire: "do it: confirm before it is written"): a text that only came after "what is wrong?",
// not as a reply to it ("remind me tomorrow", "thanks"), is shown to him first and kept on the entry (rej_ask) until he taps.
// null = nothing waits for a reason, so the message is not about it and goes to the assistant.
export const CTR_RSN_CHOICES = ['\u05d6\u05d5 \u05d4\u05e1\u05d9\u05d1\u05d4', '\u05dc\u05d0'];
export async function fastCtrReasonAsk(env, fr, nowMs) {
  const e = (await ctrEntries(env)).find((x) => x.id === fr.id);
  if (!e || e.status !== CTR_S_REJ || !(nowMs - Date.parse(e.rej_at || '') <= CTR_REASON_MS)) return null;
  const k = 'c' + Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
  const t = String(fr.text || '').trim().slice(0, 600);
  const p = await ctrPatch(env, e.id, { rej_ask: { k, t } }, CTR_S_REJ);
  if (p.error) return null;
  // the code opens the text: in /chat a tap is matched by the start of the message
  return { text: '[' + k + '] \u05dc\u05e8\u05e9\u05d5\u05dd \u05d0\u05ea \u05d6\u05d4 \u05db\u05e1\u05d9\u05d1\u05d4 \u05dc\u05e7\u05d1\u05dc\u05df ' + one(e.company, 60) + '?\n"' + t + '"\n"\u05dc\u05d0" = \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e2\u05d5\u05d1\u05e8\u05ea \u05dc\u05e2\u05d5\u05d6\u05e8, \u05d5\u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd.', ref: 'ctrq:' + k, choices: CTR_RSN_CHOICES };
}
// His answer to it. {pass: <his own text>} = "no": nothing is written, and the text goes to the assistant.
export async function fastCtrReasonSure(env, fr, nowMs, deps) {
  const mine = (x) => x.status === CTR_S_REJ && !!x.rej_ask && x.rej_ask.k === fr.id;
  const e = (await ctrEntries(env)).find(mine);
  if (!e) return { text: GONE, ref: 'ctr-gone' };
  if (fr.yes) return fastCtrReason(env, { id: e.id, text: e.rej_ask.t }, nowMs, deps);
  const p = await ctrPatch(env, e.id, { rej_ask: null }, mine);
  return p.error ? { text: GONE, ref: 'ctr-gone' } : { pass: e.rej_ask.t };
}
// Michael's reason after "no": a fresh link to the same request, the entry open again with what was typed, and a draft
// to the contractor. deps.draft(body) = routine-db mail_draft -> {ok}. {text, ref}.
export async function fastCtrReason(env, fr, nowMs, deps) {
  const e = (await ctrEntries(env)).find((x) => x.id === fr.id);
  if (!e || e.status !== CTR_S_REJ || nowMs - (Date.parse(e.rej_at || '') || 0) > CTR_REASON_MS) return { text: GONE, ref: 'ctr-gone' };
  const reason = one(fr.text, 600);
  if (fr.test || ctrIsTest(reason)) {
    const p = await ctrPatch(env, e.id, { status: CTR_S_CLOSED, closed: 'test', closed_at: new Date(nowMs).toISOString(), rej: reason, rej_ask: null }, CTR_S_REJ);
    if (p.error) return { text: GONE, ref: 'ctr-gone' };
    return { text: '\u05e1\u05d2\u05e8\u05ea\u05d9 \u05d0\u05ea ' + one(e.company, 60) + ' \u05db\u05e0\u05d9\u05e1\u05d9\u05d5\u05df: \u05d1\u05dc\u05d9 \u05de\u05d9\u05d9\u05dc \u05dc\u05e7\u05d1\u05dc\u05df, \u05d1\u05dc\u05d9 \u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd, \u05d5\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05e4\u05ea\u05d5\u05d7 \u05dc\u05de\u05d9\u05dc\u05d5\u05d9.', ref: 'ctr-test' };
  }
  const ttl = linkTtlDays(e.kind, e.de, nowMs);
  if (!(ttl > 0)) {
    await ctrPatch(env, e.id, { status: 'closed', rej: reason, rej_ask: null }, CTR_S_REJ);
    return { text: '\u05e8\u05e9\u05de\u05ea\u05d9. \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05dc ' + one(e.company, 60) + ' \u05db\u05d1\u05e8 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4, \u05d0\u05d6 \u05d0\u05d9\u05df \u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df. \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05d3\u05e9\u05d4 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.', ref: 'ctr-rej' };
  }
  const tok = await makeCtrToken(env, ctrLinkId(e.id, e.kind, e.ins, e.ds, e.de), ttl, nowMs);
  if (!tok) return { text: '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05d9\u05e6\u05d5\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df (\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8\u05d9\u05dd \u05d1\u05e9\u05e8\u05ea).', ref: 'ctr-rej' };
  const link = ctrUrl(tok), exp = new Date(nowMs + ttl * 864e5).toISOString(), expDay = ilDay(Date.parse(exp));
  const p = await ctrPatch(env, e.id, { status: CTR_S_SENT, rej: reason, rej_ask: null, rej_n: (Number(e.rej_n) || 0) + 1, at: null, files: null, ask_at: null, exp }, CTR_S_REJ);
  if (p.error) return { text: GONE, ref: 'ctr-gone' };
  const text = ctrDraftBody(e, reason, link, expDay), mailOk = EMAIL_RE.test(String(e.email || '')) && !!(deps && deps.draft);
  // 24/12/2026 (dev-20261224103326-cits): with a mobile Michael chooses the channel; WhatsApp is a link he sends himself
  const wa = await ctrWaSave(env, { rid: e.id, src: 'fix', mobile: e.mobile, text }, nowMs).catch(() => null);
  if (wa && mailOk) return { text: '\u05d0\u05d9\u05da \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc' + one(e.company, 60) + ' \u05d0\u05ea \u05d1\u05e7\u05e9\u05ea \u05d4\u05ea\u05d9\u05e7\u05d5\u05df? \u05d1\u05de\u05d9\u05d9\u05dc \u05d0\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05d4, \u05d5\u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05ea\u05e7\u05d1\u05dc \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d5\u05ea\u05e9\u05dc\u05d7 \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df \u05e9\u05dc\u05da. \u05d0\u05ea\u05d4 \u05e9\u05d5\u05dc\u05d7 \u05d1\u05e9\u05e0\u05d9 \u05d4\u05de\u05e7\u05e8\u05d9\u05dd.', ref: 'ctrw:' + e.id, choices: CTR_CH_CHOICES };
  if (wa) return { text: '\u05dc' + one(e.company, 60) + ' \u05d0\u05d9\u05df \u05de\u05d9\u05d9\u05dc \u05ea\u05e7\u05d9\u05df. \u05dc\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df \u05e9\u05dc\u05da, \u05dc\u05dc\u05d7\u05d5\u05e5 \u05e2\u05dc \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8:\n' + wa.url, ref: 'ctr-rej' };
  const drafted = mailOk && await ctrFixDraft(e, text, deps);
  return drafted
    ? { text: '\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d1\u05e7\u05e9\u05d4 \u05dc\u05d4\u05db\u05e0\u05ea \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e7\u05d1\u05dc\u05df ' + one(e.company, 60) + ' \u05e2\u05dd \u05d4\u05e1\u05d9\u05d1\u05d4 \u05d5\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df (\u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(expDay) + '). \u05d4\u05d9\u05d0 \u05d0\u05de\u05d5\u05e8\u05d4 \u05dc\u05d4\u05d5\u05e4\u05d9\u05e2 \u05d1\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05d1-Outlook \u05d1\u05ea\u05d5\u05da \u05db\u05de\u05d4 \u05d3\u05e7\u05d5\u05ea, \u05d5\u05d0\u05e0\u05d9 \u05dc\u05d0 \u05e8\u05d5\u05d0\u05d4 \u05d0\u05dd \u05e0\u05d5\u05e6\u05e8\u05d4 \u05d1\u05e4\u05d5\u05e2\u05dc. \u05d0\u05dd \u05dc\u05d0 \u05d4\u05d5\u05e4\u05d9\u05e2\u05d4, \u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 \u05d5\u05d0\u05e9\u05dc\u05d7 \u05dc\u05da \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8. \u05d0\u05ea\u05d4 \u05e9\u05d5\u05dc\u05d7.', ref: 'ctr-rej' }
    : { text: '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05d4\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05d4' + (EMAIL_RE.test(String(e.email || '')) ? '' : ' (\u05d0\u05d9\u05df \u05de\u05d9\u05d9\u05dc \u05ea\u05e7\u05d9\u05df \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df)') + '. \u05d6\u05d4 \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(expDay) + ', \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05e7\u05d1\u05dc\u05df:\n' + link, ref: 'ctr-rej' };
}

// ---- the morning update (wa-morning run, after it went out) ----
// (1) a request still waiting: asked again; (2) an approval whose register write failed: written again; (3) a permanent
// contractor whose year ends within 30 days: a new link, sent to Michael to forward; (4) a temporary job that ended
// unanswered: closed; (5) a link not filled 3 days before it ends: told. Each at most CTR_MORNING_MAX.
export async function ctrMorning(env, now) {
  const nowMs = now.getTime(), out = { asked: 0, reg: 0, renew: 0, nag: 0, ended: 0 };
  let list = await ctrEntries(env);
  // (4) a temporary job that ended while its request waited: closed with one message, before the asks below
  for (const e of endedDue(list, ilDay(nowMs)).slice(0, CTR_MORNING_MAX)) {
    const p = await ctrPatch(env, e.id, { status: CTR_S_CLOSED, closed: 'ended', closed_at: now.toISOString() }, CTR_S_FILLED);
    if (p.error) continue;
    out.ended++;
    await ctrSay(env, endedText(e), 'ctr-ended', null);
  }
  if (out.ended) list = await ctrEntries(env);
  // (5) a link the contractor did not fill, ending within three days: told once (a held message counts, it comes on Sunday)
  const due = nagDue(list, nowMs), real = due.filter((e) => !ctrTestName(e.company)).slice(0, CTR_MORNING_MAX);
  for (const e of due.filter((x) => ctrTestName(x.company))) await ctrPatch(env, e.id, { nag: e.exp, nag_skip: 'test' }, CTR_S_SENT);
  if (real.length) {
    const s = await ctrSay(env, real.length === 1 ? nagText(real[0]) : nagManyText(real), 'ctr-nag', null);
    if (s.ok) for (const e of real) { out.nag++; await ctrPatch(env, e.id, { nag: e.exp }, CTR_S_SENT); }
  }
  for (const e of list.filter((x) => x.status === CTR_S_FILLED && x.files != null && nowMs - (Date.parse(x.ask_at || '') || 0) > CTR_AGAIN_MS).slice(0, CTR_MORNING_MAX)) {
    if ((await ctrAsk(env, e.id, nowMs)).ok) out.asked++;
  }
  for (const e of list.filter((x) => x.status === CTR_S_OK && !x.reg).slice(0, CTR_MORNING_MAX)) {
    const r = await ctrRegister(env, e, null);
    if (r.ref !== 'ctr-reg-fail') { out.reg++; if (r.choices) await ctrSay(env, r.text, r.ref, r.choices); }
  }
  // an approval whose new-worker link did not go out (no link then): the link to Michael, to forward
  for (const e of list.filter((x) => x.status === CTR_S_OK && !x.wlink && x.files != null && String(x.ok_at || '') >= CTR_WLINK_SINCE).slice(0, CTR_MORNING_MAX)) {
    const w = await ctrWorkerSend(env, e, nowMs, null);
    if (w.line) { await ctrSay(env, '\u05e7\u05d1\u05dc\u05df \u05e9\u05d0\u05d9\u05e9\u05e8\u05ea, ' + one(e.company, 60) + ':\n' + w.line, 'ctr-wlink', null); out.wlink = (out.wlink || 0) + 1; }
  }
  const today = ilDay(nowMs);
  const rows = await sb(env, 'ctr?select=id,n,ty,e,s&limit=2000').catch(() => []);
  const st = await sb(env, 'server_state?select=value&key=eq.' + CTR_RENEW_KEY).catch(() => null);
  let done = {}; try { done = JSON.parse((st && st[0] && st[0].value) || '{}') || {}; } catch (x) { done = {}; }
  const mark = (id, val) => stateCas(sbFrom(env), hdr(env), CTR_RENEW_KEY, (cur) => {
    let m = {}; try { m = JSON.parse(cur || '{}') || {}; } catch (x) { m = {}; }
    m[id] = val;
    return { value: JSON.stringify(m) };
  }, () => tmo(SB_TIMEOUT_MS)).catch(() => null);
  // 16/12/2026 (process gaps): a temporary job past its last day is no longer active in the register (a permanent contractor is
  // renewed above, not closed; a new approval of the same contractor makes it active again, ctrUpdate)
  for (const r of (Array.isArray(rows) ? rows : []).filter((x) => x && x.id && String(x.ty || '').indexOf(KIND_TY.temp) === 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(x.e || '')) && x.e < today && x.s !== CTR_INACTIVE).slice(0, CTR_MORNING_MAX)) {
    try { await sb(env, 'ctr?id=eq.' + encodeURIComponent(r.id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ s: CTR_INACTIVE }) }); out.inactive = (out.inactive || 0) + 1; r.s = CTR_INACTIVE; } catch (x) { out.inactive_err = one(x && x.message, 80); }
  }
  for (const r of renewDue(rows, today, done).slice(0, CTR_MORNING_MAX)) {
    // a link made on an earlier morning whose message did not go out is sent again, not made again (security review 16/11/2026)
    const kept = done[r.id] && typeof done[r.id] === 'object' && done[r.id].e === r.e ? done[r.id] : null;
    let text = kept && kept.text;
    if (!text) {
      const prevE = list.find((x) => x.reg === r.id);
      const v = { kind: 'perm', ins: prevE ? !!prevE.ins : false, ds: null, de: null, company: one(r.n, 80) };
      const c = await ctrLinkCreate(env, sbFrom(env), hdr(env), v, nowMs).catch((x) => ({ error: String(x && x.message) }));
      if (!c || !c.ok) { out.renew_err = String((c && c.error) || 'link').slice(0, 80); continue; }
      text = '\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc ' + one(r.n, 60) + ' \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e0\u05d2\u05de\u05e8 \u05d1-' + dmy(r.e) + '. \u05d4\u05db\u05e0\u05ea\u05d9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e9\u05e0\u05d4 \u05d4\u05d1\u05d0\u05d4:\n\n' + c.text;
      await mark(r.id, { e: r.e, text });
    }
    const s = await ctrSay(env, text, 'ctr-renew', null);
    if (!s.ok || s.held) continue;
    out.renew++;
    await mark(r.id, r.e);
  }
  return out;
}

// ---- a document in the wrong slot (22/12/2026, dev-20261222063304-qm76) ----
// Michael checked a stop contractor's files: in the crane and the confined space slots the same worker's height
// certificate, in the crane operator's slot an ID photo; the "valid until" dates of those slots were only what the
// contractor typed on the form (ctr-link checkCtrForm: f.dates[doc]), so the approval ended on a date no document carries.
// routine-db op ctr_doc_bad {id, docs: [slot keys], why}: those slots lose their date (doc_e), are listed in bad_docs
// (the board says each one is missing, ctr-req boardRows), first_e / first_doc / ins_e are counted again from what is left,
// and the approval's end (until) and the register stay: removing a date can only make the first document end later, and
// a longer approval is ctr_extend or a new approval by Michael (security review 22/12/2026). Every call is kept in bad_log. The status
// stays: revoking the approval is Michael's (ctr_revoke). Nothing is deleted, no file is touched.
// the document that ends first: the slots' dates and the earliest worker height certificate (w_e, kept at the send; an
// older request has it only as first_e / first_doc)
const HGT_DOC = '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc ';
function firstOf(e, docE) {
  let best = null;
  for (const k of Object.keys(docE)) if (YMD_RE.test(String(docE[k])) && (!best || docE[k] < best.e)) best = { e: docE[k], label: CTR_DOC_L[k] || k };
  const old = e.w_e === undefined && String(e.first_doc || '').indexOf(HGT_DOC) === 0;
  const w = old ? e.first_e : e.w_e;
  if (YMD_RE.test(String(w || '')) && (!best || w < best.e)) best = { e: w, label: old ? e.first_doc : e.w_doc };
  return best;
}
export function ctrDocBadCheck(e, docs, nowMs) {
  if (!e) return { error: 'no such request' };
  if (e.status === 'closed') return { error: 'the request is closed' };
  const ks = Array.isArray(docs) ? Array.from(new Set(docs.map((k) => String(k)))) : [];
  if (!ks.length || ks.length > 10) return { error: 'docs: 1 to 10 slot keys, like ["crane","oper"]' };
  const known = (k) => Object.prototype.hasOwnProperty.call(CTR_DOC_L, k) && k !== 'oth';
  const unknown = ks.filter((k) => !known(k));
  if (unknown.length) return { error: 'docs: unknown ' + unknown.join(', ') + '; known: ' + Object.keys(CTR_DOC_L).filter((k) => k !== 'oth').join(', ') };
  const docE = {};
  for (const k of Object.keys(e.doc_e || {})) if (ks.indexOf(k) < 0) docE[k] = e.doc_e[k];
  const best = firstOf(e, docE);
  const was = Array.isArray(e.bad_docs) ? e.bad_docs.filter(known) : [];
  const patch = { doc_e: docE, bad_docs: Array.from(new Set(was.concat(ks))), first_e: best ? best.e : null, first_doc: best ? best.label : null, ins_e: YMD_RE.test(String(docE.ins || '')) ? docE.ins : null };
  return { patch };
}
export async function ctrDocBad(env, body, nowMs) {
  const rid = String(body.id || '');
  if (!new RegExp('^' + RID + '$').test(rid)) return { ok: false, error: 'bad id' };
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const e = (await ctrEntries(env)).find((x) => x.id === rid);
  const c = ctrDocBadCheck(e, body.docs, nowMs);
  if (c.error) return { ok: false, error: c.error };
  const at = new Date(nowMs).toISOString();
  const log = (Array.isArray(e.bad_log) ? e.bad_log : []).concat([{ docs: c.patch.bad_docs, was_e: e.doc_e || null, was_until: e.until || null, at, why: one(body.why, 200) }]).slice(-10);
  const same = JSON.stringify(e.doc_e || {});
  const p = await ctrPatch(env, rid, Object.assign({}, c.patch, { bad_log: log }), (x) => x.status === e.status && JSON.stringify(x.doc_e || {}) === same);
  if (!p.ok) return { ok: false, error: p.error === 'state' ? 'changed meanwhile, read again' : (p.error || 'write') };
  const labels = c.patch.bad_docs.map((k) => CTR_DOC_L[k]);
  // "<company>: marked missing (the uploaded file does not fit its slot): ... . Approval until <date> (was <date>)."
  const text = one(e.company, 60) + ': \u05e1\u05d5\u05de\u05e0\u05d5 \u05db\u05d7\u05e1\u05e8\u05d9\u05dd (\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e9\u05d4\u05d5\u05e2\u05dc\u05d4 \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05dd \u05dc\u05de\u05e9\u05d1\u05e6\u05ea): ' + labels.join('; ') + '.'
    + (e.status === CTR_S_OK && e.until ? ' \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e0\u05e9\u05d0\u05e8 \u05e2\u05d3 ' + dmy(e.until) + ', \u05e2\u05d3 \u05e9\u05d9\u05d2\u05d9\u05e2 \u05de\u05e1\u05de\u05da \u05d0\u05de\u05d9\u05ea\u05d9 \u05d5\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05e9\u05dc\u05da.' : '');
  return { ok: true, id: rid, bad_docs: c.patch.bad_docs, doc_e: c.patch.doc_e, first_e: c.patch.first_e, until: e.until || null, text };
}

// ---- a work the contractor does not do (22/12/2026, dev-20261222075554-pbc2) ----
// Yossi Stern's reply to the approval: "we have no crane work; the confined space was sent as a height approval; the form
// did not let me send without files". The requester had ticked lifting (lft), so the form asked for the crane's report and
// the operator's licence and the contractor filled those slots with other files (ctr_doc_bad marked them). routine-db op
// ctr_works_drop {id, works: [work keys], why}: those works leave e.works; a document that only they asked for (CTR_REQ)
// leaves bad_docs and doc_e (so the board stops listing it), first_e / first_doc / ins_e are counted again, and the register
// row's kind of work (ty) follows. At least one work stays. A document that a remaining work still needs stays missing
// (Michael: a height approval is no confined space certificate). until, the status and the files are untouched; every
// call is kept in works_log. Nothing is deleted.
export function ctrWorksDropCheck(e, works) {
  if (!e) return { error: 'no such request' };
  if (e.status === 'closed') return { error: 'the request is closed' };
  const cur = Array.isArray(e.works) ? e.works.map(String) : [];
  const ks = Array.isArray(works) ? Array.from(new Set(works.map((k) => String(k)))) : [];
  if (!ks.length || ks.length > 9) return { error: 'works: 1 to 9 work keys, like ["lft"]' };
  const notOn = ks.filter((k) => cur.indexOf(k) < 0);
  if (notOn.length) return { error: 'works: not on this request: ' + notOn.join(', ') + '; on it: ' + (cur.join(', ') || 'none') };
  const left = cur.filter((k) => ks.indexOf(k) < 0);
  if (!left.length) return { error: 'at least one work stays (a request with no work is closed by Michael: ctr_close or ctr_revoke)' };
  const need = new Set(requiredDocs(left, !!e.ins));
  for (const w of left) for (const d of (CTR_OPT[w] || [])) need.add(d);
  const was = new Set(requiredDocs(cur, !!e.ins));
  for (const w of cur) for (const d of (CTR_OPT[w] || [])) was.add(d);
  const gone = Array.from(was).filter((d) => !need.has(d) && d !== 'ins' && d !== 'oth');
  const docE = {};
  for (const k of Object.keys(e.doc_e || {})) if (gone.indexOf(k) < 0) docE[k] = e.doc_e[k];
  const best = firstOf(e, docE);
  const bad = (Array.isArray(e.bad_docs) ? e.bad_docs : []).filter((k) => gone.indexOf(k) < 0);
  const patch = { works: left, doc_e: docE, bad_docs: bad, first_e: best ? best.e : null, first_doc: best ? best.label : null, ins_e: YMD_RE.test(String(docE.ins || '')) ? docE.ins : null };
  return { patch, dropped: ks, gone };
}
export async function ctrWorksDrop(env, body, nowMs) {
  const rid = String(body.id || '');
  if (!new RegExp('^' + RID + '$').test(rid)) return { ok: false, error: 'bad id' };
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const e = (await ctrEntries(env)).find((x) => x.id === rid);
  const c = ctrWorksDropCheck(e, body.works);
  if (c.error) return { ok: false, error: c.error };
  const at = new Date(nowMs).toISOString();
  const log = (Array.isArray(e.works_log) ? e.works_log : []).concat([{ dropped: c.dropped, gone: c.gone, was_works: e.works || null, was_e: e.doc_e || null, at, why: one(body.why, 200) }]).slice(-10);
  // security review 22/12/2026: a ctr_doc_bad between the read and the write must not be undone, so doc_e and bad_docs
  // are part of the compare too
  const same = (x) => JSON.stringify([x.works || [], x.doc_e || {}, x.bad_docs || []]);
  const was = same(e);
  const p = await ctrPatch(env, rid, Object.assign({}, c.patch, { works_log: log }), (x) => x.status === e.status && same(x) === was);
  if (!p.ok) return { ok: false, error: p.error === 'state' ? 'changed meanwhile, read again' : (p.error || 'write') };
  // the register row's kind of work follows (best effort: the request is already right)
  let reg = null;
  if (/^[A-Za-z0-9-]{3,60}$/.test(String(e.reg || '')) && e.reg !== 'ask') {
    try { await sb(env, 'ctr?id=eq.' + encodeURIComponent(e.reg), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ty: tyOf(Object.assign({}, e, { works: c.patch.works })) }) }); reg = 'ok'; } catch (x) { reg = one(x && x.message, 80) || 'error'; }
  }
  // "<company>: removed from the works: ... . The documents only they asked for are no longer required: ... ."
  const text = one(e.company, 60) + ': \u05d4\u05d5\u05e1\u05e8\u05d5 \u05de\u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea: ' + c.dropped.map(workLabel).join(', ')
    + (c.gone.length ? '. \u05d4\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e9\u05e8\u05e7 \u05d4\u05df \u05d3\u05e8\u05e9\u05d5 \u05dc\u05d0 \u05e0\u05d3\u05e8\u05e9\u05d9\u05dd \u05e2\u05d5\u05d3: ' + c.gone.map((k) => CTR_DOC_L[k] || k).join('; ') : '') + '.' + (reg === 'ok' ? ' \u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e2\u05d5\u05d3\u05db\u05df.' : '');
  return { ok: true, id: rid, works: c.patch.works, gone: c.gone, bad_docs: c.patch.bad_docs, first_e: c.patch.first_e, reg, text };
}

// ---- the reverse: a slot marked bad is accepted again (22/12/2026, dev-20261222075949-l3yd) ----
// Michael checked the same stop contractor again: in both height certificates (appendix A) field 4 "inside a confined
// space" is not struck out, so he accepts them as the confined space document. routine-db op ctr_doc_ok
// {id, docs: [slot keys], e: YYYY-MM-DD, why}: each slot must be in bad_docs; it leaves bad_docs, gets the date e (the
// earliest real date Michael read in the file), and first_e / first_doc / ins_e are counted again. e is never later than
// the slot's date before it was marked bad (the last was_e in bad_log; security review 22/12/2026: otherwise first_e could
// rise above the original and ctr_extend could reach further), so the approval's end (until), the register and the status
// stay (as ctr_doc_bad; a longer approval is ctr_extend or a new approval). e not in the past, at most 10 years ahead.
export function ctrDocOkCheck(e, docs, de, today) {
  if (!e) return { error: 'no such request' };
  if (e.status === 'closed') return { error: 'the request is closed' };
  const ks = Array.isArray(docs) ? Array.from(new Set(docs.map((k) => String(k)))) : [];
  if (!ks.length || ks.length > 10) return { error: 'docs: 1 to 10 slot keys, like ["cnft"]' };
  const known = (k) => Object.prototype.hasOwnProperty.call(CTR_DOC_L, k) && k !== 'oth';
  const unknown = ks.filter((k) => !known(k));
  if (unknown.length) return { error: 'docs: unknown ' + unknown.join(', ') };
  const bad = Array.isArray(e.bad_docs) ? e.bad_docs.filter(known) : [];
  const notBad = ks.filter((k) => bad.indexOf(k) < 0);
  if (notBad.length) return { error: 'docs: not marked bad: ' + notBad.join(', ') + (bad.length ? '; marked: ' + bad.join(', ') : '; none marked') };
  de = String(de || '');
  if (!realDay(de)) return { error: 'e (YYYY-MM-DD) required: the valid-until date read in the file' };
  if (de < today) return { error: 'e in the past: an expired document is not accepted' };
  if (de > addDays(today, 3653)) return { error: 'e too far' };
  // only the marks of this send (e.at): a corrected file is not held to the date of an earlier round
  const logs = (Array.isArray(e.bad_log) ? e.bad_log : []).filter((w) => !e.at || !(w && w.at < e.at));
  for (const k of ks) {
    let was = null;
    for (let i = logs.length - 1; i >= 0 && was === null; i--) { const w = logs[i] && logs[i].was_e; if (w && typeof w === 'object' && Object.prototype.hasOwnProperty.call(w, k) && YMD_RE.test(String(w[k]))) was = String(w[k]); }
    if (was && de > was) return { error: 'e later than the date before it was marked bad (' + k + ' ' + was + ')' };
  }
  const docE = Object.assign({}, e.doc_e || {});
  for (const k of ks) docE[k] = de;
  const best = firstOf(e, docE);
  const patch = { doc_e: docE, bad_docs: bad.filter((k) => ks.indexOf(k) < 0), first_e: best ? best.e : null, first_doc: best ? best.label : null, ins_e: YMD_RE.test(String(docE.ins || '')) ? docE.ins : null };
  return { patch, docs: ks, e: de };
}
export async function ctrDocOk(env, body, nowMs) {
  const rid = String(body.id || '');
  if (!new RegExp('^' + RID + '$').test(rid)) return { ok: false, error: 'bad id' };
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const today = new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const e = (await ctrEntries(env)).find((x) => x.id === rid);
  const c = ctrDocOkCheck(e, body.docs, body.e, today);
  if (c.error) return { ok: false, error: c.error };
  const at = new Date(nowMs).toISOString();
  const log = (Array.isArray(e.bad_log) ? e.bad_log : []).concat([{ ok_docs: c.docs, e: c.e, was_e: e.doc_e || null, at, why: one(body.why, 200) }]).slice(-10);
  const same = JSON.stringify(e.doc_e || {}) + '|' + JSON.stringify(e.bad_docs || []);
  const p = await ctrPatch(env, rid, Object.assign({}, c.patch, { bad_log: log }), (x) => x.status === e.status && JSON.stringify(x.doc_e || {}) + '|' + JSON.stringify(x.bad_docs || []) === same);
  if (!p.ok) return { ok: false, error: p.error === 'state' ? 'changed meanwhile, read again' : (p.error || 'write') };
  const labels = c.docs.map((k) => CTR_DOC_L[k]);
  const left = c.patch.bad_docs.map((k) => CTR_DOC_L[k]);
  // "<company>: accepted, off the missing list: ... (valid until <date>). Still missing: ... . The approval stays until <date>."
  const text = one(e.company, 60) + ': \u05d4\u05ea\u05e7\u05d1\u05dc \u05d5\u05d9\u05e8\u05d3 \u05de\u05d4\u05d7\u05e1\u05e8\u05d9\u05dd: ' + labels.join('; ') + ' (\u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(c.e) + ').'
    + (left.length ? ' \u05e2\u05d3\u05d9\u05d9\u05df \u05d7\u05e1\u05e8: ' + left.join('; ') + '.' : '')
    + (e.status === CTR_S_OK && e.until ? ' \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e0\u05e9\u05d0\u05e8 \u05e2\u05d3 ' + dmy(e.until) + '.' : '');
  return { ok: true, id: rid, bad_docs: c.patch.bad_docs, doc_e: c.patch.doc_e, first_e: c.patch.first_e, until: e.until || null, text };
}

// ---- the extension of a temporary job (19/11/2026, dev-20261119145522-xlxt) ----
// Michael on WhatsApp: "the permit I made until today, extend it until tomorrow at 16:00": the SAME approved request,
// not a new contractor link. routine-db op ctr_extend {id, de, te?, why}. Only an approved temporary job; the new last
// day is after the old one, not in the past, within a year of the start, and never past the document that ends first
// (first_e, as ctrEnd). The request's de/until move (the new-worker link and the register follow until), the end hour te
// is kept, every extension is listed in ext, and the register row's e moves too (never shortened, as ctrUpdate).
// The signed form 146.03 in the contractor's folder keeps the old dates (a OneDrive write waits for Michael).
export const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (s) => YMD_RE.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
// the real end of an approved job: until when it is earlier than de (cut at the approval), else de
export const ctrExtendFrom = (e) => {
  const d = YMD_RE.test(String(e && e.de || '')) ? String(e.de) : null, u = YMD_RE.test(String(e && e.until || '')) ? String(e.until) : null;
  return d && u ? (u < d ? u : d) : (d || u);
};
export function ctrExtendCheck(e, de, te, today) {
  if (!e) return { error: 'no such request' };
  if (e.kind !== 'temp') return { error: 'only a temporary job has an end to extend' };
  if (e.status !== CTR_S_OK) return { error: 'not approved (status ' + e.status + ')' };
  de = String(de || '');
  if (!realDay(de)) return { error: 'de (YYYY-MM-DD) required' };
  if (te != null && te !== '' && !HHMM_RE.test(String(te))) return { error: 'te must be HH:MM' };
  if (de < today) return { error: 'de in the past' };
  // 22/12/2026 (dev-20261222083436-rm1t): the approval's end (until) can be shorter than the asked end (de), cut at the
  // approval by a document that has since left the request (ctr_works_drop, ctr_doc_ok). Then the same de lengthens it:
  // the new day is never before de and always after the real end (min of de and until).
  const end = ctrExtendFrom(e);
  if (YMD_RE.test(String(e.de || '')) && de < e.de) return { error: 'de must not be before the asked end ' + e.de };
  if (end && de <= end) return { error: 'de must be after the current end ' + end };
  if (YMD_RE.test(String(e.ds || '')) && de > addDays(e.ds, 366)) return { error: 'de too far' };
  // 23/12/2026: a marked slot lost its date, so first_e below no longer counts it
  if (Array.isArray(e.bad_docs) && e.bad_docs.length) return { error: 'documents marked as not matching (' + e.bad_docs.join(', ') + '): ctr_doc_ok first' };
  const f = String(e.first_e || '');
  if (YMD_RE.test(f) && de > f) return { error: 'past the document that ends first (' + one(e.first_doc, 60) + ', ' + f + ')' };
  return { de, te: te ? String(te) : null };
}
export const ctrExtendText = (e, de, te, regOk) => '\u05d4\u05d4\u05d9\u05ea\u05e8 \u05e9\u05dc ' + one(e.company, 60) + ' \u05d4\u05d5\u05d0\u05e8\u05da \u05e2\u05d3 ' + dmy(de) + (te ? ' \u05d1\u05e9\u05e2\u05d4 ' + te : '') + '.'
  + (regOk ? ' \u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e2\u05d5\u05d3\u05db\u05df \u05dc\u05d0\u05d5\u05ea\u05d5 \u05ea\u05d0\u05e8\u05d9\u05da.' : '') + ' \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d7\u05ea\u05d5\u05dd \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df \u05e0\u05e9\u05d0\u05e8 \u05e2\u05dd \u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05d4\u05e7\u05d5\u05d3\u05de\u05d9\u05dd.';
// 19/11/2026 (Michael after the first extension: "in such cases send me an update mail"): every extension mails Michael
// (his own mailbox, like the approval mail of ctr-link; nobody else), with the old and new end, the reason and the folder.
// A failed mail never undoes the extension; the answer says mail: 'sent' or the error. Pure.
const escH = (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // a web address typed by the contractor is not made a link by Outlook (security review 19/11/2026)
  .replace(/:\/\//g, ':/&#8203;/').replace(/www\./gi, 'www&#8203;.');
export const ctrExtendSubject = (e) => '\u05d4\u05d0\u05e8\u05db\u05ea \u05d4\u05d9\u05ea\u05e8 \u05e7\u05d1\u05dc\u05df: ' + one(e.company, 60);
export function ctrExtendMail(e, from, de, te, why, regOk) {
  const row = (k, v) => '<tr><td style="padding:4px 8px;border:1px solid #ccc;background:#f3f4f6;white-space:nowrap"><b>' + k + '</b></td><td style="padding:4px 8px;border:1px solid #ccc">' + escH(v) + '</td></tr>';
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial;font-size:14px">'
    + '<p>\u05d4\u05d4\u05d9\u05ea\u05e8 \u05d4\u05d6\u05de\u05e0\u05d9 \u05e9\u05dc <b>' + escH(one(e.company, 60)) + '</b> \u05d4\u05d5\u05d0\u05e8\u05da.</p>'
    + '<table style="border-collapse:collapse;font-family:Arial;font-size:14px">'
    + row('\u05e1\u05d5\u05e3 \u05e7\u05d5\u05d3\u05dd', dmy(from) + (e.te ? ' ' + one(e.te, 5) : ''))
    + row('\u05e1\u05d5\u05e3 \u05d7\u05d3\u05e9', dmy(de) + (te ? ' \u05d1\u05e9\u05e2\u05d4 ' + te : ''))
    + (one(e.place, 120) ? row('\u05de\u05e7\u05d5\u05dd', one(e.place, 120)) : '')
    + (one(e.desc, 200) ? row('\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', one(e.desc, 200)) : '')
    + row('\u05e1\u05d9\u05d1\u05d4', one(why, 200))
    + row('\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd', regOk ? '\u05e2\u05d5\u05d3\u05db\u05df \u05dc\u05d0\u05d5\u05ea\u05d5 \u05ea\u05d0\u05e8\u05d9\u05da' : '\u05dc\u05d0 \u05e2\u05d5\u05d3\u05db\u05df, \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05d9\u05d3')
    + (one(e.folder, 300) ? row('\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df', one(e.folder, 300).replace(/^\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4\//, '')) : '')
    + '</table>'
    + '<p>\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d7\u05ea\u05d5\u05dd (146.03) \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4 \u05e2\u05d3\u05d9\u05d9\u05df \u05e2\u05dd \u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05d4\u05e7\u05d5\u05d3\u05de\u05d9\u05dd, \u05e2\u05d3 \u05e9\u05d9\u05d5\u05db\u05df \u05d8\u05d5\u05e4\u05e1 \u05de\u05e2\u05d5\u05d3\u05db\u05df.</p></div>';
}
export async function ctrExtend(env, body, nowMs, deps) {
  const rid = String(body.id || '');
  if (!new RegExp('^' + RID + '$').test(rid)) return { ok: false, error: 'bad id' };
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const today = ilDay(nowMs);
  const e = (await ctrEntries(env)).find((x) => x.id === rid);
  const c = ctrExtendCheck(e, body.de, body.te, today);
  if (c.error) return { ok: false, error: c.error };
  const at = new Date(nowMs).toISOString();
  const from = ctrExtendFrom(e);
  const ext = (Array.isArray(e.ext) ? e.ext : []).concat([{ from, to: c.de, te: c.te, at, why: one(body.why, 200) }]).slice(-10);
  const p = await ctrPatch(env, rid, { de: c.de, until: c.de, te: c.te, ext }, (x) => x.status === CTR_S_OK && x.de === e.de && (x.until || null) === (e.until || null));
  if (!p.ok) return { ok: false, error: p.error === 'state' ? 'changed meanwhile, read again' : (p.error || 'write') };
  let regOk = false;
  if (/^[A-Za-z0-9-]{3,60}$/.test(String(e.reg || ''))) {
    try {
      const rows = await sb(env, 'ctr?select=id,e,s&id=eq.' + encodeURIComponent(e.reg));
      const cur = Array.isArray(rows) && rows[0];
      // 23/12/2026 (dev-20261223103004-trch): the morning after the last day marks the row inactive (ctrMorning); an
      // extension makes it active again, also when the register's end is already late enough
      const patch = {};
      if (cur && !(YMD_RE.test(String(cur.e || '')) && String(cur.e) >= c.de)) patch.e = c.de;
      if (cur && cur.s === CTR_INACTIVE) patch.s = CTR_ACTIVE;
      if (Object.keys(patch).length) await sb(env, 'ctr?id=eq.' + encodeURIComponent(e.reg), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
      regOk = !!cur;
    } catch (x) { regOk = false; }
  }
  const d = deps || { accessToken, sendMailTo };
  let mail = 'sent';
  try {
    const od = await d.accessToken(env);
    if (!od || !od.token || !od.email) throw new Error('no mailbox');
    await d.sendMailTo(od.token, [od.email], [], ctrExtendSubject(e), ctrExtendMail(e, from, c.de, c.te, body.why, regOk), []);
  } catch (x) { mail = 'err: ' + one((x && x.message) || x, 120); }
  return { ok: true, id: rid, de: c.de, te: c.te, until: c.de, reg: regOk ? e.reg : null, mail, text: ctrExtendText(e, c.de, c.te, regOk) };
}

// ---- Michael's conditions on a contractor's approval (20/12/2026, dev-20261220125621-yaxb) ----
// Michael approved a contractor on WhatsApp with conditions in his own words ("\u05dc\u05e4\u05e8\u05d5\u05e9 \u05e9\u05de\u05d9\u05db\u05d5\u05ea, \u05e6\u05d5\u05e4\u05d4 \u05d0\u05e9 \u05d7\u05e6\u05d9 \u05e9\u05e2\u05d4 \u05d0\u05d7\u05e8\u05d9
// \u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4, \u05de\u05d8\u05e3 \u05d1\u05e7\u05e8\u05d1\u05ea \u05de\u05e7\u05d5\u05dd"). The assistant asks with routine-db ctr_cond_ask: every line must be in his own messages of
// the last 3 hours (works.js condSaid). He gets the question with "\u05d1\u05e6\u05e2" / "\u05dc\u05d0" (ref ctrcond:<k>); only his tap on that very
// message saves the lines on the request (ctr_links .cond) and, when the request still waits, approves it as the "\u05d1\u05e6\u05e2" of
// the approval question does (fastCtrOk). From then on every work of this contractor in the weekly list carries them
// (works.js ctrCondFor): the mail to maintenance, the signed permit, and the supervisor's "done" at closing.
export const CTR_COND_ASK_KEY = 'ctr_cond_ask', CTR_COND_ASK_MS = 12 * 3600e3, CTR_COND_SAID_MS = 3 * 3600e3;
export function ctrCondRefOf(about, prev) {
  const a = String(about || '');
  if (a) { const m = /\| ref ctrcond:([a-z0-9]{8}) \| [^|]*$/.exec(a); return m ? m[1] : null; }
  const r = /^ctrcond:([a-z0-9]{8})$/.exec(String((prev && prev.ref) || ''));
  return r ? r[1] : null;
}
// Pure: the lines as they will be saved, or {error}. Each line 3-COND_LEN characters, one line, no ";" (the ptw.safety separator).
export function ctrCondLines(cond) {
  if (!Array.isArray(cond) || !cond.length || cond.length > COND_MAX) return { error: 'cond: a list of 1-' + COND_MAX + ' lines' };
  const lines = cond.map((x) => String(x == null ? '' : x).replace(/[\r\n\t]+/g, ' ').replace(/;/g, ',').replace(/\s+/g, ' ').trim());
  if (lines.some((x) => x.length < 3 || x.length > COND_LEN)) return { error: 'cond: each line 3-' + COND_LEN + ' characters' };
  return { lines: condMerge([], lines) };
}
// Pure: the question. e = the request; all = the lines after the save (old + new); until = the last day they apply.
export function ctrCondAskText(e, all, nowMs) {
  const until = e.status === CTR_S_OK ? e.until : ctrEnd(e, nowMs);
  const list = all.map((x, i) => (i + 1) + '. ' + x).join('\n');
  const tail = '\n\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05d9\u05e2\u05d1\u05e8\u05d5 \u05dc\u05db\u05dc \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05ea\u05e9\u05dc\u05d7 \u05de\u05e2\u05db\u05e9\u05d9\u05d5' + (until ? ' \u05d5\u05e2\u05d3 ' + dmy(until) : '')
    + ': \u05d1\u05de\u05d9\u05d9\u05dc \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4, \u05d1\u05d4\u05d9\u05ea\u05e8 \u05d4\u05d7\u05ea\u05d5\u05dd, \u05d5\u05d1\u05e1\u05d2\u05d9\u05e8\u05d4 \u05de\u05e0\u05d4\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05d0\u05e9\u05e8 \u05e9\u05d1\u05d5\u05e6\u05e2\u05d5.';
  if (e.status === CTR_S_OK) return '\u05dc\u05d4\u05d5\u05e1\u05d9\u05e3 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df ' + one(e.company, 80) + ' \u05d0\u05ea \u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05dc\u05da?\n' + list + tail;
  return '\u05dc\u05d0\u05e9\u05e8 \u05d0\u05ea \u05d4\u05e7\u05d1\u05dc\u05df ' + one(e.company, 80) + ' (' + (e.kind === 'temp' ? '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea' : '\u05e7\u05d1\u05dc\u05df \u05e7\u05d1\u05d5\u05e2') + ') \u05e2\u05dd \u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05dc\u05da?\n' + list + tail
    + '\n\u05d1\u05e6\u05e2 = \u05d4\u05e7\u05d1\u05dc\u05df \u05de\u05d0\u05d5\u05e9\u05e8 \u05d5\u05e0\u05db\u05e0\u05e1 \u05dc\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd, \u05db\u05de\u05d5 \u05d1\u05e6\u05e2 \u05d1\u05e9\u05d0\u05dc\u05ea \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8.';
}
// The request and the question, or {error}. said = his own recent messages (routine-db reads them).
export function ctrCondCheck(e, cond, said, nowMs) {
  if (!e) return { error: 'no such contractor request' };
  const waits = e.status === CTR_S_FILLED && e.files != null;
  if (!waits && e.status !== CTR_S_OK) return { error: 'the request is not waiting for approval and not approved (status ' + e.status + ')' };
  if (e.status === CTR_S_OK && e.until && e.until < ilDay(nowMs)) return { error: 'the approval ended on ' + e.until };
  const c = ctrCondLines(cond);
  if (c.error) return c;
  const unsaid = c.lines.filter((x) => !condSaid(said, x));
  if (unsaid.length) return { error: 'not in Michael\'s own messages of the last 3 hours (only what he said goes in; write each condition in his words): ' + unsaid.join(' | ') };
  const all = condMerge(Array.isArray(e.cond) ? e.cond : [], c.lines);
  // security review 20/12/2026: a request still waiting shows the whole approval question too (workers, files, id warnings,
  // a document that ends first), so a tap here never approves what the approval question would have warned about
  const text = (waits ? ctrAskText(e, nowMs) + '\n\n' : '') + ctrCondAskText(e, all, nowMs);
  return { lines: c.lines, all, text, at: e.at || null };
}
export const CTR_COND_GONE = '\u05d4\u05e9\u05d0\u05dc\u05d4 \u05d4\u05d6\u05d5 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05e9\u05d0\u05d5\u05dc \u05e9\u05d5\u05d1.';
// The tap on "\u05d1\u05e6\u05e2" / "\u05dc\u05d0" of ctr_cond_ask. st = {k, rid, lines, at}. {text, ref, choices}.
export async function fastCtrCond(env, r, st, nowMs, deps) {
  if (!st || st.k !== r.id || !st.rid || nowMs - Date.parse(st.at) > CTR_COND_ASK_MS) return { text: CTR_COND_GONE, ref: 'ctrcond-gone' };
  const e = (await ctrEntries(env)).find((x) => x.id === st.rid);
  if (!e) return { text: GONE, ref: 'ctr-gone' };
  // security review 20/12/2026: the same send of the request he was asked on (a "no", a fix and a new send in between = another request)
  const same = (x) => String(x.at || '') === String(st.sat || '');
  if (!same(e)) return { text: CTR_COND_GONE, ref: 'ctrcond-gone' };
  if (!r.yes) return { text: '\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8. \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc ' + one(e.company, 60) + ' \u05e0\u05e9\u05d0\u05e8 \u05db\u05de\u05d5 \u05e9\u05d4\u05d9\u05d4.', ref: 'ctrcond-done' };
  const c = ctrCondLines(st.lines);
  if (c.error) return { text: CTR_COND_GONE, ref: 'ctrcond-gone' };
  // the lines first, under the status he was asked on; a request approved meanwhile keeps them too
  const p = await ctrPatch(env, st.rid, { cond: condMerge(Array.isArray(e.cond) ? e.cond : [], c.lines), cond_at: new Date(nowMs).toISOString() },
    (x) => same(x) && (x.status === CTR_S_OK || (x.status === CTR_S_FILLED && x.files != null)));
  if (p.error) return { text: notWaiting(e), ref: 'ctr-gone' };
  const saved = '\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e0\u05e9\u05de\u05e8\u05d5 \u05d1\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc ' + one(e.company, 60) + ' \u05d5\u05d9\u05e2\u05d1\u05e8\u05d5 \u05dc\u05db\u05dc \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05dc\u05d5 \u05e9\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05ea\u05e9\u05dc\u05d7 \u05de\u05e2\u05db\u05e9\u05d9\u05d5.';
  if (e.status === CTR_S_OK) return { text: saved, ref: 'ctrcond-done' };
  const o = await fastCtrOk(env, { id: st.rid, yes: true }, nowMs, deps);
  return Object.assign({}, o, { text: saved + '\n' + o.text });
}

// The contractor approval link (15/11/2026, Michael: "a link I ask the WhatsApp assistant for, that I send to a
// contractor: a temporary job or a permanent contractor for an annual approval; by the works they tick, they must
// attach the relevant documents; then a copy of the files to my mail"; "it is a kind of insurance for me that the
// contractors were trained and are approved to work"; "the contractor must commit that a new worker fills a new form").
// Procedure: contractors 15/04/2025, 3.1.5 insurance certificate signed by the insurer, 3.1.6 the contractor trains
// its own workers, 3.2.1 the documents per task.
//
// Pure helpers and constants shared by functions/api/ctr-link.js (the contractor's page), functions/api/talk.js (each
// worker of the contractor signs the safety instructions, kind KIND_CTR) and functions/api/routine-db.js (op ctr_link).
// No imports: talk.js and ctr-link.js both load this file, and neither may load the other at the top.

// The toolbox_talks kind of a contractor's instructions talk: one talk per request; its permanent link is the
// "new worker" link the contractor keeps. Never a factory training: every list of trainings leaves it out.
export const KIND_CTR = 'contractor';
export const CTR_PREFIX = 'ctr-link:v1:';
export const CTR_TTL_DAYS = 14;
export const CTR_WORKER_DAYS = 365;      // a permanent contractor: the new-worker link lasts the year of the approval
export const CTR_STATE = 'ctr_links';    // server_state: the requests, newest first
export const CTR_STATE_MAX = 400;   // 11/12/2026: 200 -> 400 for the shutdown (security review: open requests are never pushed out)
export const CTR_INSTR = 'ctr_instructions'; // server_state: the text of form 146.03, set by Michael
export const CTR_KIND_L = { perm: '\u05e7\u05d1\u05dc\u05df \u05e7\u05d1\u05d5\u05e2, \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05e0\u05ea\u05d9', temp: '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea' };
export const CTR_S_SENT = 'sent', CTR_S_FILLED = 'filled';
// approved by Michael (his "yes", _ctrok.js): only then the contractor gets the new-worker link (16/11/2026, DECISIONS
// "five additions from the process review"): not at the send, not after "no".
export const CTR_S_APPROVED = 'approved';
// A contractor's worker at height (16/11/2026): toolbox_reads.job says so, and equip = {hgt: true, e: <valid until>, files: [urls]}
// (the columns of the induction, unused on a contractor's row). The app's contractor screen reads them.
export const CTR_HGT_JOB = '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4';
export const CTR_HGT_FILE = '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4';
// A "valid until" day: a real YYYY-MM-DD, not before today, at most about 10 years on (a month 13 never throws).
export function validUntil(s, today) {
  const v = String(s || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(v + 'T00:00:00Z');
  if (isNaN(d) || d.toISOString().slice(0, 10) !== v) return null;
  return v >= today && v <= addDays(today, 3660) ? v : null;
}
// A send that was cut (security review 16/11/2026: the Worker stopped after the claim and before its last write, so the
// request said "filled" with no files and the contractor could not send again): filled, no "files" (the last write
// never came) and claimed more than this long ago = it may be sent again from the same link.
export const CTR_STUCK_MS = 10 * 60 * 1000;
export const isStuck = (e, nowMs) => !!e && e.status === CTR_S_FILLED && e.files == null && nowMs - (Date.parse(e.at || '') || 0) > CTR_STUCK_MS;
// May this request be sent now: never sent, or a cut send.
export const canSend = (e, nowMs) => !!e && (e.status === CTR_S_SENT || isStuck(e, nowMs));

// The works the contractor ticks: the 8 kinds of the weekly works list (works.js CATS) and the forklift, which only a
// contractor brings.
export const CTR_WORKS = ['hot', 'hgt', 'elc', 'eng', 'lft', 'chm', 'cnf', 'rof', 'frk'];
export const FRK_L = '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dd \u05de\u05dc\u05d2\u05d6\u05d4';
// The documents (Michael's table, 15/11/2026). The workers list is no document since 16/11/2026: each worker is a row
// with name, ID and finger signature on the page (DECISIONS "\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df: \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d0\u05d7\u05d3").
export const CTR_DOCS = [
  ['ins', '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d9\u05d5\u05dd \u05d1\u05d9\u05d8\u05d5\u05d7\u05d9\u05dd \u05d7\u05ea\u05d5\u05dd \u05d1\u05d9\u05d3\u05d9 \u05d7\u05d1\u05e8\u05ea \u05d4\u05d1\u05d9\u05d8\u05d5\u05d7'],
  ['hgtc', '\u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05e1\u05de\u05db\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05dc\u05db\u05dc \u05e2\u05d5\u05d1\u05d3'],
  ['plat', '\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d1\u05d5\u05d3\u05e7 \u05de\u05d5\u05e1\u05de\u05da \u05dc\u05d1\u05de\u05ea \u05d4\u05d4\u05e8\u05de\u05d4 \u05d0\u05d5 \u05dc\u05de\u05ea\u05e7\u05df \u05d4\u05d4\u05e8\u05de\u05d4'],
  ['elcl', '\u05e8\u05d9\u05e9\u05d9\u05d5\u05df \u05d7\u05e9\u05de\u05dc\u05d0\u05d9'],
  ['crane', '\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05d1\u05d5\u05d3\u05e7 \u05de\u05d5\u05e1\u05de\u05da \u05dc\u05e2\u05d2\u05d5\u05e8\u05df \u05d5\u05dc\u05d0\u05d1\u05d9\u05d6\u05e8\u05d9 \u05d4\u05d4\u05e8\u05de\u05d4'],
  ['oper', '\u05e8\u05d9\u05e9\u05d9\u05d5\u05df \u05de\u05e4\u05e2\u05d9\u05dc \u05e2\u05d2\u05d5\u05e8\u05df'],
  ['sds', '\u05d2\u05d9\u05dc\u05d9\u05d5\u05e0\u05d5\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea (SDS) \u05e9\u05dc \u05d4\u05d7\u05d5\u05de\u05e8\u05d9\u05dd'],
  ['cnft', '\u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05d3\u05e8\u05db\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3'],
  ['frkl', '\u05e8\u05d9\u05e9\u05d9\u05d5\u05df \u05e0\u05d4\u05d9\u05d2\u05d4 \u05d1\u05de\u05dc\u05d2\u05d6\u05d4'],
  ['oth', '\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e0\u05d5\u05e1\u05e4\u05d9\u05dd (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)'],
];
export const CTR_DOC_L = Object.fromEntries(CTR_DOCS);
// 16/11/2026 (Michael: "only the height work certificate is required; the platform report is an option; lifting = the
// crane's documents"; DECISIONS 16/11/2026 "\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df: \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e8\u05e7 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d7\u05d5\u05d1\u05d4"): plat moved from required to
// optional for height and roof work (it was required since 15/11/2026).
export const CTR_REQ = { hot: [], hgt: ['hgtc'], elc: ['elcl'], eng: [], lft: ['crane', 'oper'], chm: ['sds'], cnf: ['cnft'], rof: ['hgtc'], frk: ['frkl'] };
// Documents a work asks for without requiring them: the field shows when the work is ticked, marked "not required".
export const CTR_OPT = { hgt: ['plat'], rof: ['plat'] };

// Required documents for the works ticked, in the order of CTR_DOCS. ins = the link says "with insurance".
export function requiredDocs(works, ins) {
  const want = new Set();
  if (ins) want.add('ins');
  for (const w of works || []) for (const d of (CTR_REQ[w] || [])) want.add(d);
  return CTR_DOCS.map((d) => d[0]).filter((k) => want.has(k));
}
// What may be attached but is not required: the insurance when the link does not ask for it, and "other".
// works = the works ticked (their optional documents, CTR_OPT, in the order of CTR_DOCS).
export function optionalDocs(ins, works) {
  const want = new Set(ins ? ['oth'] : ['ins', 'oth']);
  for (const w of works || []) for (const d of (CTR_OPT[w] || [])) want.add(d);
  const req = requiredDocs(works, ins);
  return CTR_DOCS.map((d) => d[0]).filter((k) => want.has(k) && req.indexOf(k) < 0);
}
// have = {docKey: number of files}. Returns the missing keys.
export function missingDocs(required, have) {
  return (required || []).filter((k) => !(have && have[k] > 0));
}
// The workers who sign on the contractor's own page, all on one phone (16/11/2026): at most this many in one send
// (each signature is a picture in form 146.03 and a row of the talk); more come through the new-worker link.
export const CTR_SIGN_MAX = 30;
export const DESC_MAX = 600;   // the work's description, as the permit's (works.js desc)
// 22/12/2026 (dev-20261222075554-pbc2, Yossi Stern: "it did not let me send without files"): the message says how to send
// without a work that is not done (untick it), and that another file is no answer
export const missingMsg = (keys) => (keys || []).map((k) => '\u05d7\u05e1\u05e8 \u05de\u05e1\u05de\u05da: ' + (CTR_DOC_L[k] || k) + ' (\u05dc\u05d0 \u05ea\u05d1\u05e6\u05e2\u05d5 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05d3\u05d5\u05e8\u05e9\u05ea \u05d0\u05d5\u05ea\u05d5? \u05dc\u05d4\u05d5\u05e8\u05d9\u05d3 \u05d0\u05ea \u05d4\u05e1\u05d9\u05de\u05d5\u05df \u05e9\u05dc\u05d4 \u05d1"\u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e9\u05ea\u05d1\u05e6\u05e2\u05d5". \u05d0\u05e1\u05d5\u05e8 \u05dc\u05d4\u05e2\u05dc\u05d5\u05ea \u05e7\u05d5\u05d1\u05e5 \u05d0\u05d7\u05e8 \u05d1\u05de\u05e7\u05d5\u05de\u05d5.)');

// ---- the link id: <request>-<p|t><0|1>[-<YYYYMMDD start>-<YYYYMMDD end>] ----
export const RID_RE = /^c[0-9a-z]{6,16}$/;
const ymd8 = (s) => String(s || '').replace(/-/g, '');
const ymdOf = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
const okDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
export function ctrLinkId(rid, kind, ins, ds, de) {
  return rid + '-' + (kind === 'temp' ? 't' : 'p') + (ins ? '1' : '0') + (kind === 'temp' ? '-' + ymd8(ds) + '-' + ymd8(de) : '');
}
export function parseCtrLinkId(id) {
  const m = /^(c[0-9a-z]{6,16})-([pt])([01])(?:-(\d{8})-(\d{8}))?$/.exec(String(id || ''));
  if (!m) return null;
  const kind = m[2] === 't' ? 'temp' : 'perm';
  if ((kind === 'temp') !== !!m[4]) return null;
  const ds = m[4] ? ymdOf(m[4]) : null, de = m[5] ? ymdOf(m[5]) : null;
  if (kind === 'temp' && (!okDay(ds) || !okDay(de) || de < ds)) return null;
  return { rid: m[1], kind, ins: m[3] === '1', ds, de };
}
export const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// The end of the day after the job ends, Israel winter time (a summer hour later at worst).
export const jobEndMs = (de) => Date.parse(addDays(de, 2) + 'T00:00:00+02:00');
// Days the main link is valid: 14, or until the day after a temporary job ends when that is sooner. <= 0 = ended.
export function linkTtlDays(kind, de, nowMs) {
  if (kind !== 'temp') return CTR_TTL_DAYS;
  return Math.min(CTR_TTL_DAYS, (jobEndMs(de) - nowMs) / 86400000);
}
// The new-worker link: a year for a permanent contractor; for a job, until the day after it ends.
export function workerTtlDays(kind, de, nowMs) {
  if (kind !== 'temp') return CTR_WORKER_DAYS;
  return Math.max(1 / 24, (jobEndMs(de) - nowMs) / 86400000);
}

// ---- the folder in OneDrive ----
export const CTR_DIR = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea/03_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea \u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5';
// A company name as one folder name: no slash, backslash or other character OneDrive refuses, no control or
// direction characters, no dots at the ends (".." is no way up), at most 60 characters. Nothing left = a fixed name.
export function safeName(v, max) {
  const s = String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/[\\/:*?"<>|#%~&{}]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, max || 60)
    .replace(/^[.\s]+|[.\s]+$/g, '');
  return s || '\u05e7\u05d1\u05dc\u05df';
}
// 20/12/2026 (Michael, DECISIONS "\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc"): a contractor of an event with its own folder is filed there, not under the year.
// The event's field (ev on the ctr_links entry) picks it; any other contractor stays under "<work of contractors> <year>".
export const CTR_EVENT_DIRS = { 'stop-2027-01': '\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc \u05d9\u05e0\u05d5\u05d0\u05e8 2027 - \u05d4\u05d3\u05e8\u05db\u05d5\u05ea \u05d5\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd' };
export const ctrFolder = (company, year, ev) => {
  const dir = Object.prototype.hasOwnProperty.call(CTR_EVENT_DIRS, String(ev || '')) ? CTR_EVENT_DIRS[ev] : null;
  return CTR_DIR + '/' + (dir || '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e7\u05d1\u05dc\u05df ' + String(year).replace(/\D/g, '').slice(0, 4)) + '/' + safeName(company);
};

// 20/12/2026 (Michael: "\u05d1\u05e6\u05e2: \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4 \u05d4\u05d7\u05d3\u05e9\u05d4"): a contractor of an event, filed under the year before its folder existed, moves
// there whole (routine-db op ctr_refile). The plan only: from = its folder now (one company folder under "<work of
// contractors> <year>"), to = the event folder, the same company folder name. done = already there. Anything else = error.
export function ctrRefilePlan(e) {
  if (!e || typeof e !== 'object') return { error: 'no such request' };
  const dir = Object.prototype.hasOwnProperty.call(CTR_EVENT_DIRS, String(e.ev || '')) ? CTR_EVENT_DIRS[e.ev] : null;
  if (!dir) return { error: 'not an event with its own folder' };
  const f = String(e.folder || '');
  const to = CTR_DIR + '/' + dir;
  if (f.indexOf(to + '/') === 0 && f.split('/').length === CTR_DIR.split('/').length + 2) return { done: true, folder: f };
  if (f.indexOf(CTR_DIR + '/') !== 0) return { error: 'no folder yet' };
  const rest = f.slice(CTR_DIR.length + 1).split('/');
  if (rest.length !== 2 || !/^\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e7\u05d1\u05dc\u05df \d{4}$/.test(rest[0]) || !rest[1] || rest[1] !== safeName(rest[1])) return { error: 'folder not under the year' };
  return { from: f, toDir: to, dirName: dir, name: rest[1], folder: to + '/' + rest[1] };
}
// A link into the old folder becomes the same link into the new one; any other value stays as it is.
export const swapPrefix = (v, oldP, newP) => (typeof v === 'string' && oldP && newP && v.indexOf(oldP + '/') === 0 ? newP + v.slice(oldP.length) : v);

// ---- server_state ctr_links (written with stateCas only) ----
export function stateList(raw) {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && RID_RE.test(String(x.id || ''))) : [];
}
// 11/12/2026 (security review of the requester link): a full list pushes out only what is finished (closed, a link that
// ran out unfilled, an approval whose job or year ended), oldest first; an open request is never pushed out, so a flood
// from a leaked requester link cannot make real contractors' links answer "cancelled". Full of open ones = null (refuse).
export function stateDone(x, nowMs) {
  if (!x || x.status === 'closed') return true;
  if (x.status === CTR_S_SENT) return Date.parse(x.exp || '') < nowMs;
  if (x.status === CTR_S_APPROVED) { const end = String(x.until || x.de || ''); return /^\d{4}-\d{2}-\d{2}$/.test(end) && jobEndMs(end) < nowMs; }
  return false;
}
export function stateAdd(raw, entry, nowMs) {
  const list = [entry].concat(stateList(raw).filter((x) => x.id !== entry.id));
  const now = nowMs || Date.now();
  for (let i = list.length - 1; list.length > CTR_STATE_MAX && i > 0; i--) if (stateDone(list[i], now)) list.splice(i, 1);
  return list.length > CTR_STATE_MAX ? null : list;
}
// 16/12/2026: an Israeli ID has 9 digits, the last a check digit (8 digits = a dropped leading zero). true = it fails the check.
// A warning for Michael only, never a refusal: a foreign passport may be all digits too. Not digits (a passport with letters) = false.
export function idCheckFails(id) {
  const s = String(id || '');
  if (!/^\d{8,9}$/.test(s)) return false;
  const d = s.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) { const x = Number(d[i]) * ((i % 2) + 1); sum += x > 9 ? x - 9 : x; }
  return sum % 10 !== 0;
}
// Patch one entry; when = the status it must have now (else {error:'state'}); {error:'missing'} when it is not there.
// when may also be a function(entry, i.e. its row) -> true when the patch may go.
export function statePatch(raw, id, patch, when) {
  const list = stateList(raw);
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return { error: 'missing' };
  if (when && (typeof when === 'function' ? !when(list[i]) : list[i].status !== when)) return { error: 'state', status: list[i].status };
  list[i] = Object.assign({}, list[i], patch);
  return { list };
}

// ---- the instructions text ----
export const INSTR_MISSING = '\u05d8\u05e7\u05e1\u05d8 \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5 (\u05d8\u05d5\u05e4\u05e1 146.03) \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05d6\u05df \u05d1\u05de\u05e2\u05e8\u05db\u05ea.';
export const isInstrMissing = (body) => !String(body || '').trim() || String(body).indexOf(INSTR_MISSING) === 0;
export const instrText = (v) => { const s = String(v == null ? '' : v).trim(); return s.length >= 20 ? s.slice(0, 20000) : ''; };
// The worker's declaration on the signing page.
export const CTR_OK = '\u05d0\u05e0\u05d9 \u05de\u05d0\u05e9\u05e8/\u05ea \u05e9\u05e7\u05e8\u05d0\u05ea\u05d9 \u05d0\u05ea \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5 \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc, \u05d4\u05d1\u05e0\u05ea\u05d9 \u05d0\u05d5\u05ea\u05df \u05d5\u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9\u05d4\u05df.';
export const CTR_TITLE = '\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5';
// The contractor manager's commitment (procedure 3.1.6).
export const CTR_COMMIT = '\u05d0\u05e0\u05d9, \u05de\u05e0\u05d4\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05d8\u05e2\u05dd \u05d4\u05e7\u05d1\u05dc\u05df, \u05de\u05ea\u05d7\u05d9\u05d9\u05d1/\u05ea \u05e9\u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05e9\u05dc\u05e0\u05d5 \u05d9\u05de\u05dc\u05d0 \u05d5\u05d9\u05d7\u05ea\u05d5\u05dd \u05e2\u05dc \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05dc\u05e4\u05e0\u05d9 \u05e9\u05d9\u05d9\u05db\u05e0\u05e1 \u05dc\u05de\u05e4\u05e2\u05dc, \u05d5\u05e9\u05d4\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e9\u05e6\u05d9\u05e8\u05e4\u05ea\u05d9 \u05e0\u05db\u05d5\u05e0\u05d9\u05dd \u05d5\u05d1\u05ea\u05d5\u05e7\u05e3.';

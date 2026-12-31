// Two open lists with a state (14/12/2026, Michael: "give the Duet tools to my assistant"; DECISIONS 13/12/2026
// "the assistant's working method", section 9; STATUS "the working method: the tools"). One shared record,
// server_state.open_items: the items of Michael's own work (a mail, a meeting, a call), each in one state:
//   work  = the assistant is preparing it now        (in work)
//   me    = Michael owes it to someone              (waits for me)
//   other = Michael waits for someone else           (waits for another: who, since when, until when)
//   closed = done, and seen done IN THE SOURCE       (closed: 'seen' says where, or it does not close)
// The two lists Michael sees are "me" and "other"; "work" is shown with "me" (it is his, the assistant is on it).
// Not the same as: promises (what the assistant promised Michael), waiting (an agent's question for Michael).
// Pure functions here; the I/O is in routine-db.js (open_add, open_set, open_list) and api/chat.js (the today tab).
// Only the record changes: nothing is sent, deleted or written in Microsoft 365 (CLAUDE.md rule 9).
import { stripInternalIds } from './_wa.js';

export const OPEN_KEY = 'open_items', OPEN_MAX = 120, OPEN_SHOW = 20, OPEN_STALE_DAYS = 7;
export const OPEN_STATES = ['work', 'me', 'other', 'closed'];
export const OPEN_SNOOZE_MAX_DAYS = 60;
// a safety item, an accident, a hazard, a leak, a fire, a near miss: never snoozed (Michael 14/12/2026, the choice text)
// 15/12/2026 (retro): the English words and the Hebrew "\u05d2\u05d6" (gas) match whole words only: ppe in "happen", gas in "Vegas", \u05d2\u05d6 in "\u05d2\u05d6\u05e8" (carrot) are not safety items.
export const OPEN_SAFETY_RE = /\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea|\u05ea\u05d0\u05d5\u05e0|\u05d0\u05d9\u05e8\u05d5\u05e2|\u05de\u05e4\u05d2\u05e2|\u05d3\u05dc\u05d9\u05e4|\u05d3\u05d5\u05dc\u05e3|\u05e9\u05e8\u05d9\u05e4|\u05e9\u05e8\u05e4\u05d4|\u05d3\u05dc\u05d9\u05e7|\u05d1\u05e2\u05e8|\u05e4\u05d9\u05e6\u05d5\u05e5|\u05d4\u05ea\u05e4\u05d5\u05e6|\u05e4\u05e6\u05e2|\u05e4\u05e6\u05d9\u05e2|\u05e0\u05e4\u05d2\u05e2|\u05e4\u05d2\u05d9\u05e2|\u05d7\u05d1\u05dc\u05d4|\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2|\u05db\u05de\u05e2\u05d8 \u05ea\u05d0\u05d5\u05e0\u05d4|(?<![\u05d0-\u05ea])[\u05d5\u05d4\u05d1\u05dc\u05de\u05e9\u05db]{0,3}\u05d2\u05d6(?:\u05d9\u05dd)?(?![\u05d0-\u05ea])|\u05db\u05d9\u05de|\u05d7\u05d5\u05de"\u05e1|\u05d7\u05d5\u05de\u05e8 \u05de\u05e1\u05d5\u05db\u05df|\u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05de\u05e1\u05d5\u05db\u05e0\u05d9\u05dd|\u05de\u05e1\u05d5\u05db\u05df|\u05e8\u05e2\u05dc|\u05e9\u05e4\u05da|\u05e0\u05e4\u05d9\u05dc|\u05d2\u05d5\u05d1\u05d4|\u05e8\u05ea\u05de\u05d4|\u05d7\u05e9\u05de\u05dc|\u05d4\u05ea\u05d7\u05e9\u05de\u05dc|\u05de\u05d8\u05e3|\u05db\u05d9\u05d1\u05d5\u05d9|\u05d2\u05d4\u05d5\u05ea|\u05e1\u05d9\u05db\u05d5\u05df|\u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd|\u05e4\u05d9\u05e0\u05d5\u05d9|\u05d1\u05d9\u05ea \u05d7\u05d5\u05dc\u05d9\u05dd|\u05de\u05d3"\u05d0|\u05d0\u05de\u05d1\u05d5\u05dc\u05e0\u05e1|250|\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df|\u05de\u05d2\u05df|\u05de\u05de\u05d5\u05e0\u05d4|\b(?:near miss|injur\w*|accidents?|incidents?|hazards?|leak\w*|spill\w*|fires?|gas(?:es)?|chemicals?|safety|falls?|falling|fallen|electric\w*|ppe)\b/i;
// the text an agent wrote, folded before the safety check: no vowel marks or hidden characters, Hebrew quote marks as ", one
// space (security review 14/12/2026: "\u05d1\u05b0\u05bc\u05d8\u05b4\u05d9\u05d7\u05d5\u05bc\u05ea", a ZWJ inside a word and "\u05d7\u05d5\u05de\u05f4\u05e1" passed the word list)
export const safetyText = (t) => String(t || '').normalize('NFKC').replace(/[\u0591-\u05c7]/g, '').replace(/[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\u05f4“”\u05f3']/g, '"').replace(/\s+/g, ' ');
export const OPEN_LABEL = { work: '\u05d1\u05e2\u05d1\u05d5\u05d3\u05d4', me: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d9', other: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d7\u05e8', closed: '\u05e0\u05e1\u05d2\u05e8' };

const clean = (x, n) => stripInternalIds(String(x === undefined || x === null ? '' : x)).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/\s+/g, ' ').trim().slice(0, n);
const parse = (raw) => { let l = []; try { l = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { l = []; } return Array.isArray(l) ? l : []; };
const dayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'));
const HIST_MAX = 12;
// Live = on one of Michael's two lists. 'sug' (an agent's suggestion waiting for Michael) and 'no' (a suggestion he did not
// pick, kept so the same mail is not suggested again) are on neither list. 'no' and 'closed' are dropped first at the cap.
const OPEN_LIVE = ['work', 'me', 'other'];
const gone = (x) => !!x && (x.state === 'closed' || x.state === 'no');

// Adds one item. The same ref (or the same text) still open = the old item stays, nothing new. Pure.
//   b: agent, what (5-160), state work|me|other (default me), who (other: required), src (where it came from, required),
//      due YYYY-MM-DD (optional), ref (optional, stable: a mail id is NOT a ref, it carries an internal id)
export function openAdd(raw, b, nowIso) {
  b = b || {};
  const agent = String(b.agent || ''), state = String(b.state || 'me'), what = clean(b.what, 160), who = clean(b.who, 60), src = clean(b.src, 120);
  const ref = String(b.ref || '').slice(0, 80), due = String(b.due || '');
  if (!/^[a-z0-9-]{2,40}$/.test(agent)) return { error: 'bad agent name' };
  if (['work', 'me', 'other'].indexOf(state) < 0) return { error: 'state: work | me | other (closed only through open_set)' };
  if (what.length < 5) return { error: 'what: the item in one sentence, 5-160 characters' };
  if (src.length < 3) return { error: 'src: where it came from (a mail from X on DD/MM, a meeting, Michael on WhatsApp)' };
  if (state === 'other' && who.length < 2) return { error: 'who: whom Michael waits for (a role or a company)' };
  if (due && !dayOk(due)) return { error: 'due: YYYY-MM-DD' };
  if (ref && !/^[A-Za-z0-9_.:-]{1,80}$/.test(ref)) return { error: 'bad ref' };
  const list = parse(raw);
  const same = list.find((x) => x && OPEN_LIVE.indexOf(x.state) >= 0 && (ref ? x.ref === ref : x.what === what));
  if (same) return { list, id: same.id, dup: true, state: same.state };
  if (list.length >= OPEN_MAX && !list.some(gone)) return { error: 'too many open items' };
  const id = 'o-' + String(nowIso).replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const e = { id, at: nowIso, agent, state, what, src, hist: [{ at: nowIso, to: state, by: agent }] };
  if (who) e.who = who;
  if (due) e.due = due;
  if (ref) e.ref = ref;
  list.push(e);
  while (list.length > OPEN_MAX) { const i = list.findIndex(gone); list.splice(i >= 0 ? i : 0, 1); }
  return { list, id, state };
}

// Moves one item (by id, or the open one with this ref) to another state, or changes who/due. Closing needs 'seen':
// where it was seen done in the source (Sent Items, the reply in the thread, the row in the app), at least 5 characters.
// The section 9 rule: "closed only when it is seen in the source". Pure.
export function openSet(raw, b, nowIso) {
  b = b || {};
  const id = String(b.id || ''), ref = String(b.ref || ''), by = String(b.agent || '');
  if (!/^[a-z0-9-]{2,40}$/.test(by)) return { error: 'bad agent name' };
  if (!id && !ref) return { error: 'id or ref' };
  const list = parse(raw);
  const x = list.find((y) => y && (id ? y.id === id : (y.ref === ref && y.state !== 'closed')));
  if (!x) return { error: 'no item with this id or ref' };
  if (x.state === 'closed') return { list, item: x, already: 'closed' };
  // a suggestion becomes an item only by Michael's own answer to the numbered message (wa-hook, openSugApply), never here
  if (x.state === 'sug' || x.state === 'no') return { error: 'a suggestion moves only by Michael\'s answer to the numbered message' };
  const to = b.state === undefined || b.state === '' ? x.state : String(b.state);
  if (OPEN_STATES.indexOf(to) < 0) return { error: 'state: ' + OPEN_STATES.join(' | ') };
  const seen = clean(b.seen, 160), who = b.who === undefined ? null : clean(b.who, 60), due = b.due === undefined ? null : String(b.due || '');
  // "not yet, until DD/MM" (14/12/2026, Michael in the questionnaire: "do it: 'not yet' with a date"): the item stays on its
  // list but does not come back every morning (no stale, not in the today tab) until that day. Never for a safety item, an
  // accident or a hazard (they come back every day). snooze '' = back now.
  const snooze = b.snooze === undefined ? null : String(b.snooze || '');
  if (snooze) {
    if (!dayOk(snooze)) return { error: 'snooze: YYYY-MM-DD' };
    const ilToday = new Date(Date.parse(nowIso)).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const ms = Date.parse(snooze + 'T00:00:00Z') - Date.parse(ilToday + 'T00:00:00Z');
    if (ms <= 0 || ms > OPEN_SNOOZE_MAX_DAYS * 86400000) return { error: 'snooze: a day from tomorrow up to ' + OPEN_SNOOZE_MAX_DAYS + ' days' };
    if (OPEN_SAFETY_RE.test(safetyText(x.what + ' ' + (x.src || '') + ' ' + (x.who || '')))) return { error: 'a safety item, an accident or a hazard is not snoozed: it comes back every day' };
  }
  if (to === 'closed' && seen.length < 5) return { error: 'seen: where it was seen done in the source (closed only when seen)' };
  if (due && !dayOk(due)) return { error: 'due: YYYY-MM-DD' };
  if (to === 'other' && !(who || x.who)) return { error: 'who: whom Michael waits for' };
  const from = x.state;
  if (who !== null) { if (who) x.who = who; else delete x.who; }
  if (due !== null) { if (due) x.due = due; else delete x.due; }
  if (snooze !== null) { if (snooze) x.snooze = snooze; else delete x.snooze; }
  x.state = to;
  if (to === 'closed') { x.seen = seen; x.done_at = nowIso; }
  if (b.note) x.note = clean(b.note, 200);
  x.hist = (Array.isArray(x.hist) ? x.hist : []).concat([{ at: nowIso, from, to, by }]).slice(-HIST_MAX);
  return { list, item: x, changed: from !== to || snooze !== null };
}

const days = (at, nowMs) => { const t = Date.parse(at); return isNaN(t) ? null : Math.max(0, Math.floor((nowMs - t) / 86400000)); };

// The two lists. me = "waits for me" (with "work" items, marked), other = "waits for another". Each item: age in days
// since it entered its state, overdue when due has passed (Israel day = todayIso), stale when an "other" item has not
// moved for OPEN_STALE_DAYS (section 9: "an item that went quiet and matters now: raise it, with a draft to push").
// Order: overdue first, then nearest due, then oldest. Pure.
export function openLists(raw, nowMs, todayIso) {
  const open = parse(raw).filter((x) => x && OPEN_LIVE.indexOf(x.state) >= 0 && x.what);
  const row = (x) => {
    const h = Array.isArray(x.hist) ? x.hist : [], last = h.length ? h[h.length - 1].at : x.at;
    const r = { id: x.id, state: x.state, label: OPEN_LABEL[x.state] || x.state, what: x.what, src: x.src || '', since: x.at, days: days(last, nowMs) };
    if (x.who) r.who = x.who;
    if (x.due) { r.due = x.due; r.overdue = !!todayIso && x.due < todayIso; }
    if (x.ref) r.ref = x.ref;
    const sn = x.snooze && todayIso && x.snooze > todayIso ? x.snooze : '';
    if (sn) r.snooze = sn;
    if (!sn && x.state === 'other' && r.days !== null && r.days >= OPEN_STALE_DAYS) r.stale = true;
    return r;
  };
  const order = (a, b) => (!!b.overdue - !!a.overdue) || ((a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0) || (Date.parse(a.since) - Date.parse(b.since));
  const me = open.filter((x) => x.state === 'me' || x.state === 'work').map(row).sort(order);
  const other = open.filter((x) => x.state === 'other').map(row).sort(order);
  return { me: me.slice(0, OPEN_SHOW), other: other.slice(0, OPEN_SHOW), counts: { work: open.filter((x) => x.state === 'work').length, me: open.filter((x) => x.state === 'me').length, other: other.length, overdue: me.concat(other).filter((x) => x.overdue).length, stale: other.filter((x) => x.stale).length, snoozed: me.concat(other).filter((x) => x.snooze).length } };
}

// ---- Suggested open items (14/12/2026, Michael in the questionnaire via the main chat: "do it: open items suggested from
// the sources"). The daily mail scan, the protocol from a recording and Sent Items find something Michael owes or waits for;
// the agent does not add it, it suggests it (open_suggest, state 'sug', on neither list). The server sends Michael one
// numbered message (open_sug_ask), and his own answer to that message ("1 3", "all", "none") is applied in the server
// (wa-hook, openSugPick + openSugApply): what he picked joins his list, the rest becomes 'no' and is not suggested again.
// The assistant cannot pick for him: openSet refuses a suggestion, and there is no op that applies a pick.
export const OPEN_SUG_KEY = 'open_sug_ask', OPEN_SUG_MS = 48 * 3600e3, OPEN_SUG_SHOW = 7, OPEN_SUG_MAX = 30, OPEN_SUG_DAYS = 14;
export const OPEN_SUG_KINDS = ['mail', 'sent', 'protocol', 'wa'];
// 31/12/2026 (Michael: "you ask about things that were already handled"): a suggestion goes out only after it was checked in
// the source (open_sug_keep) within this time. The mail scan runs once a day, so yesterday's check never counts.
export const OPEN_SUG_FRESH_MS = 3 * 3600e3;

// Adds one suggestion. The same ref already anywhere in the record (open, suggested, not picked, closed), or the same text
// open or suggested = nothing new. Pure.
//   b: agent, what, want me|other, who (other: required), src (required), kind mail|sent|protocol|wa, ref (optional), due
export function openSuggest(raw, b, nowIso) {
  b = b || {};
  const want = String(b.want || 'me'), kind = String(b.kind || '');
  if (['me', 'other'].indexOf(want) < 0) return { error: 'want: me | other' };
  if (OPEN_SUG_KINDS.indexOf(kind) < 0) return { error: 'kind: ' + OPEN_SUG_KINDS.join(' | ') };
  const t = openAdd('[]', Object.assign({}, b, { state: want }), nowIso);
  if (t.error) return t;
  const e = t.list[0], list = parse(raw);
  // a number at the start or inside ("... 2. pay the supplier") would read as one of the numbered lines (refute run 14/12/2026)
  const unnum = (t) => String(t || '').replace(/^\s*\d{1,2}[.)]\s*/, '').replace(/(\s)\d{1,2}[.)](?=\s)/g, '$1').replace(/\s+/g, ' ').trim();
  e.what = unnum(e.what); e.src = unnum(e.src); if (e.who) e.who = unnum(e.who);
  if (e.what.length < 5) return { error: 'what: the item in one sentence, 5-160 characters' };
  const same = list.find((x) => x && (e.ref ? x.ref === e.ref : ((OPEN_LIVE.indexOf(x.state) >= 0 || x.state === 'sug') && x.what === e.what)));
  const nowMs = Date.parse(nowIso);
  // 31/12/2026: a waiting suggestion whose day passed is never sent; offered again (still owed), it takes the new wording and
  // due, or none, so it can reach him (routine-mail-triage.md: still open after the day = suggest without due)
  if (same && same.state === 'sug' && sugPastDue(same, nowMs) && !sugPastDue(e, nowMs)) {
    Object.assign(same, { what: e.what, src: e.src, at: nowIso });
    delete same.chk; // the new wording was not checked
    if (e.due) same.due = e.due; else delete same.due;
    return { list, id: same.id, state: 'sug' };
  }
  if (same) return { list, id: same.id, dup: true, state: same.state };
  // a past-due one is never sent, so it does not take a place (security review 31/12/2026)
  const waiting = list.filter((x) => sugWaiting(x, nowMs) && !sugPastDue(x, nowMs));
  if (waiting.length >= OPEN_SUG_MAX) return { error: 'too many suggestions waiting for Michael' };
  if (list.length >= OPEN_MAX && !list.some(gone)) return { error: 'too many open items' };
  e.id = e.id.replace(/^o-/, 's-');
  e.state = 'sug'; e.want = want; e.kind = kind;
  e.hist = [{ at: nowIso, to: 'sug', by: e.agent }];
  list.push(e);
  while (list.length > OPEN_MAX) { const i = list.findIndex(gone); list.splice(i >= 0 ? i : 0, 1); }
  return { list, id: e.id, state: 'sug' };
}

const KIND_HE = { mail: '\u05de\u05d9\u05d9\u05dc', sent: '\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5', protocol: '\u05e4\u05e8\u05d5\u05d8\u05d5\u05e7\u05d5\u05dc', wa: '\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4' };
const dmy = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const sugWaiting = (x, nowMs) => !!x && x.state === 'sug' && !!x.what && nowMs - Date.parse(x.at) < OPEN_SUG_DAYS * 86400000;
// 31/12/2026 (dev request: the list of 30/12 went out with items already handled): a suggestion whose due day has passed
// (Israel day) is not sent; due today or no due = sent.
const sugPastDue = (x, nowMs) => !!(x.due && dayOk(x.due) && x.due < new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }));

// The suggestions still waiting for Michael, so the mail scan can check each in the source before the list goes out. Pure.
export function openSugWaiting(raw, nowIso) {
  const nowMs = Date.parse(nowIso);
  return parse(raw).filter((x) => sugWaiting(x, nowMs) && !sugPastDue(x, nowMs)).slice(0, OPEN_SUG_MAX)
    .map((x) => Object.assign({ id: x.id, what: x.what, want: x.want, src: x.src || '', since: x.at }, x.who ? { who: x.who } : {}, x.due ? { due: x.due } : {}, x.ref ? { ref: x.ref } : {}));
}

// A waiting suggestion that was already handled: closed as 'no' (never on a list, the same ref is not suggested again) with
// where it was seen done. Only a suggestion: an item of Michael's lists is closed by open_set. Pure.
export function openSugDrop(raw, b, nowIso) {
  b = b || {};
  const list = parse(raw), x = list.find((y) => y && y.id === String(b.id || ''));
  if (!x || x.state !== 'sug') return { error: 'no waiting suggestion with this id' };
  const seen = clean(b.seen, 160);
  if (seen.length < 5) return { error: 'seen: where it was seen done in the source' };
  x.state = 'no'; x.seen = seen; x.done_at = nowIso;
  x.hist = (Array.isArray(x.hist) ? x.hist : []).concat([{ at: nowIso, from: 'sug', to: 'no', by: String(b.agent || '') }]).slice(-HIST_MAX);
  return { list, id: x.id };
}

// A waiting suggestion that was looked for in the source and is still open: what was searched and the latest mail seen
// there, with its date. The server cannot read mail, so it cannot verify the words; it makes the check a step per item. Pure.
export function openSugKeep(raw, b, nowIso) {
  b = b || {};
  const list = parse(raw), x = list.find((y) => y && y.id === String(b.id || ''));
  if (!x || x.state !== 'sug') return { error: 'no waiting suggestion with this id' };
  const seen = clean(b.seen, 200);
  if (seen.length < 15 || !/\d{1,2}[\/.]\d{1,2}/.test(seen)) return { error: 'seen: what was searched and the latest mail in the thread with its date, e.g. "Sent Items + thread: last mail 28/12 from the supplier, no answer yet"' };
  x.chk = { at: nowIso, seen };
  return { list, id: x.id };
}

// The ids of a batch that were not checked in the source lately. Pure.
export function openSugUnchecked(raw, ids, nowIso) {
  const nowMs = Date.parse(nowIso), list = parse(raw);
  // a fresh one from a meeting protocol has no mail to check: it counts as checked
  return (ids || []).filter((id) => { const x = list.find((y) => y && y.id === id), at = x && (x.chk ? x.chk.at : x.kind === 'protocol' ? x.at : ''); return !(nowMs - Date.parse(at) < OPEN_SUG_FRESH_MS); });
}

// Topic cards (topic_facts) that name the same thing as a waiting suggestion, so what Michael already said or did elsewhere
// is in front of the check. A card matches when a telling word of its topic is in the item. Pure.
const PLAIN = new Set(['\u05d0\u05d9\u05e9\u05d5\u05e8', '\u05d1\u05d3\u05d9\u05e7\u05d4', '\u05d1\u05d3\u05d9\u05e7\u05ea', '\u05e7\u05d1\u05dc\u05df', '\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd', '\u05de\u05d9\u05d9\u05dc', '\u05d4\u05d3\u05e8\u05db\u05d4', '\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05e2\u05d1\u05d5\u05d3\u05ea', '\u05e9\u05e0\u05ea\u05d9', '\u05e9\u05e0\u05ea\u05d9\u05ea', '\u05d8\u05d5\u05e4\u05e1', '\u05ea\u05e2\u05d5\u05d3\u05d5\u05ea', '\u05e9\u05dc\u05d9\u05d7\u05d4', '\u05e4\u05ea\u05d5\u05d7\u05d9\u05dd']);
const telling = (t) => String(t || '').split(/[^\u0590-\u05ffA-Za-z0-9]+/).filter((w) => (/^[A-Za-z]{3,}$/.test(w) || /^[\u0590-\u05ff]{4,}$/.test(w)) && !PLAIN.has(w)).map((w) => w.toLowerCase());
export function openSugCards(topicsRaw, item) {
  let t = []; try { t = JSON.parse(topicsRaw || '[]'); } catch (e) { return []; }
  const hay = ' ' + telling([item.what, item.src, item.who, item.ref].join(' ')).join(' ') + ' ';
  return (Array.isArray(t) ? t : []).filter((c) => c && c.topic && telling(c.topic).some((w) => hay.indexOf(w) >= 0)).slice(0, 3)
    // the newest facts first: "handled" is usually the last thing written
    .map((c) => Object.assign({ topic: String(c.topic).slice(0, 80), facts: (Array.isArray(c.facts) ? c.facts.slice() : []).sort((a, b) => String((b && b.at) || '').localeCompare(String((a && a.at) || ''))).slice(0, 4).map((f) => String((f && f.key) + ': ' + (f && f.value)).slice(0, 300)) }, c.closed && !c.auto ? { closed: c.closed } : {}));
}

// The numbered message: the oldest waiting suggestions first, at most OPEN_SUG_SHOW. Older than OPEN_SUG_DAYS or past its
// due day = not shown (stale by then). None = null. Pure.
export function openSugBatch(raw, nowIso, asked) {
  const nowMs = Date.parse(nowIso);
  const seen = new Set(Array.isArray(asked) ? asked : []);
  const s = parse(raw).filter((x) => sugWaiting(x, nowMs) && !sugPastDue(x, nowMs))
    // 28/12/2026 (Michael: the same 7 items went out on 23, 24 and 27/12) and 31/12/2026 ("do not ask again"): an item
    // that was asked once is not asked again, also not to fill places next to new ones
    .filter((x) => !seen.has(x.id))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, OPEN_SUG_SHOW);
  if (!s.length) return null;
  const lines = s.map((x, i) => (i + 1) + '. ' + x.what + ' (' + (x.want === 'other' ? '\u05de\u05d7\u05db\u05d4 \u05dc' + (x.who || '\u05d0\u05d7\u05e8') : '\u05de\u05d7\u05db\u05d4 \u05dc\u05da')
    + (x.due && dayOk(x.due) ? ', \u05e2\u05d3 ' + dmy(x.due) : '') + '; ' + (KIND_HE[x.kind] || '\u05de\u05e7\u05d5\u05e8') + ': ' + x.src + ')');
  const text = '\u05de\u05e6\u05d0\u05ea\u05d9 ' + (s.length === 1 ? '\u05e4\u05e8\u05d9\u05d8 \u05d0\u05d7\u05d3 \u05e9\u05d0\u05d5\u05dc\u05d9 \u05db\u05d3\u05d0\u05d9 \u05dc\u05e8\u05e9\u05d5\u05dd' : s.length + ' \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05d0\u05d5\u05dc\u05d9 \u05db\u05d3\u05d0\u05d9 \u05dc\u05e8\u05e9\u05d5\u05dd') + ' \u05d1\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e4\u05ea\u05d5\u05d7\u05d9\u05dd:\n' + lines.join('\n')
    + '\n\u05dc\u05e8\u05e9\u05d5\u05dd: \u05db\u05ea\u05d5\u05d1 \u05d0\u05ea \u05d4\u05de\u05e1\u05e4\u05e8\u05d9\u05dd (\u05dc\u05de\u05e9\u05dc 1 3), "\u05d4\u05db\u05dc" \u05d0\u05d5 "\u05d0\u05e3 \u05d0\u05d7\u05d3". \u05de\u05d4 \u05e9\u05dc\u05d0 \u05ea\u05d1\u05d7\u05e8 \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd \u05d5\u05dc\u05d0 \u05d9\u05d5\u05e6\u05e2 \u05e9\u05d5\u05d1.';
  return { ids: s.map((x) => x.id), text };
}

// Michael's answer to the numbered message. "1 3", "1,3", "1 \u05d5-3", "\u05e8\u05e7 2" = those numbers; "\u05d4\u05db\u05dc" / "\u05db\u05d5\u05dc\u05dd" = all;
// "\u05d0\u05e3 \u05d0\u05d7\u05d3" / "\u05db\u05dc\u05d5\u05dd" / "\u05dc\u05d0" / "0" = none. Anything else (a question, a sentence) = null, and it goes to the assistant. Pure.
export function openSugPick(text, size) {
  const w = String(text || '').trim().replace(/[.!,،;]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!w || w.length > 40) return null;
  if (/^(\u05d0\u05ea )?(\u05d4\u05db\u05dc|\u05d4\u05db\u05d5\u05dc|\u05db\u05d5\u05dc\u05dd|\u05db\u05dc \u05d4(\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd|\u05de\u05e1\u05e4\u05e8\u05d9\u05dd))$/.test(w)) return { all: true };
  if (/^(\u05d0\u05e3 \u05d0\u05d7\u05d3|\u05d0\u05e3 \u05dc\u05d0 \u05d0\u05d7\u05d3|\u05db\u05dc\u05d5\u05dd|\u05dc\u05d0|\u05dc\u05d0 \u05ea\u05d5\u05d3\u05d4|0|\u05e9\u05d5\u05dd \u05d3\u05d1\u05e8)$/.test(w)) return { none: true };
  const m = /^(\u05e8\u05e7 |\u05dc\u05e8\u05e9\u05d5\u05dd |\u05ea\u05e8\u05e9\u05d5\u05dd )?([1-9](?: ?[1-9])*)$/.exec(w.replace(/([1-9])\s*-?\s*\u05d5\s*-?\s*(?=[1-9])/g, '$1 ').replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const nums = m[2].split(/[^1-9]+/).filter(Boolean).map(Number);
  if (!nums.length || nums.some((n) => n < 1 || n > (size || OPEN_SUG_SHOW))) return null;
  return { nums: Array.from(new Set(nums)).sort((a, b) => a - b) };
}

// Applies Michael's pick to the batch (the ids in the order they were numbered). Picked = moves to its 'want' state, the
// history says Michael picked it; not picked = 'no'. A suggestion that is no longer waiting (applied by an earlier
// answer) is skipped; one whose text is already live on a list becomes 'no' (no second copy). Pure.
export function openSugApply(raw, ids, pick, nowIso) {
  const list = parse(raw), out = { list, added: [], dropped: 0, skipped: 0 };
  (ids || []).forEach((id, i) => {
    const x = list.find((y) => y && y.id === id);
    if (!x || x.state !== 'sug') { out.skipped++; return; }
    const yes = pick.all || (pick.nums || []).indexOf(i + 1) >= 0;
    const twin = yes && list.find((y) => y && y !== x && OPEN_LIVE.indexOf(y.state) >= 0 && (x.ref ? y.ref === x.ref : y.what === x.what));
    const to = yes && !twin ? (x.want === 'other' ? 'other' : 'me') : 'no';
    x.hist = (Array.isArray(x.hist) ? x.hist : []).concat([{ at: nowIso, from: 'sug', to, by: 'michael' }]).slice(-HIST_MAX);
    x.state = to;
    if (to === 'no') { x.done_at = nowIso; out.dropped++; } else { x.at = nowIso; out.added.push(x.what); }
  });
  return out;
}

// Which numbered message Michael answers: a reply to it (about carries its ref) or the newest message the server sent
// (prev.ref). Same rule as tourRefOf in routine-db.js. Pure.
export function openSugRefOf(about, prev) {
  const a = String(about || '');
  if (a) { const m = /\| ref opensug:(os[0-9a-z]{4,20}) \| [^|]*$/.exec(a); return m ? m[1] : null; }
  const r = /^opensug:(os[0-9a-z]{4,20})$/.exec(String((prev && prev.ref) || ''));
  return r ? r[1] : null;
}
// What the server answers him, in words (Hebrew as escapes after heb.py). Pure.
export const OPEN_SUG_GONE = '\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05d4\u05d6\u05d5 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3 (\u05e2\u05d1\u05e8\u05d5 48 \u05e9\u05e2\u05d5\u05ea \u05d0\u05d5 \u05e9\u05e0\u05e9\u05dc\u05d7\u05d4 \u05d7\u05d3\u05e9\u05d4). \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd.';
export function openSugDoneText(r) {
  if (!r.added.length) return '\u05d1\u05e1\u05d3\u05e8, \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd' + (r.dropped ? ', \u05d5' + (r.dropped === 1 ? '\u05d4\u05e4\u05e8\u05d9\u05d8 \u05dc\u05d0 \u05d9\u05d5\u05e6\u05e2' : r.dropped + ' \u05d4\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05dc\u05d0 \u05d9\u05d5\u05e6\u05e2\u05d5') + ' \u05e9\u05d5\u05d1.' : '.');
  return '\u05e0\u05e8\u05e9\u05dd \u05d1\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e4\u05ea\u05d5\u05d7\u05d9\u05dd: ' + r.added.map((w) => w.slice(0, 60)).join('; ') + '.' + (r.dropped ? ' ' + (r.dropped === 1 ? '\u05d4\u05e9\u05d0\u05e8' : '\u05d4\u05e9\u05d0\u05e8 (' + r.dropped + ')') + ' \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd \u05d5\u05dc\u05d0 \u05d9\u05d5\u05e6\u05e2 \u05e9\u05d5\u05d1.' : '');
}

// The load line of the Thursday summary (14/12/2026, Michael in the questionnaire: "... and a load measure"): how many live
// items are old (OPEN_OLD_DAYS in their state, snoozed ones apart), how many are live, and how many corrections Michael
// made this week (learning notebook lines of kind correction in the last 7 days). Numbers only. Pure.
export const OPEN_OLD_DAYS = 14;
export function openLoad(openRaw, learnRaw, nowMs, todayIso) {
  const all = parse(openRaw).filter((x) => x && OPEN_LIVE.indexOf(x.state) >= 0 && x.what);
  const sinceOf = (x) => { const h = Array.isArray(x.hist) ? x.hist : []; return Date.parse(h.length ? h[h.length - 1].at : x.at); };
  const snoozed = all.filter((x) => x.snooze && todayIso && x.snooze > todayIso);
  const old = all.filter((x) => snoozed.indexOf(x) < 0 && nowMs - sinceOf(x) >= OPEN_OLD_DAYS * 86400000);
  const corr = parse(learnRaw).filter((x) => x && x.kind === 'correction' && nowMs - Date.parse(x.at) < 7 * 86400000);
  return { live: all.length, old: old.length, snoozed: snoozed.length, corrections_week: corr.length };
}
// "What I closed for you" in the Thursday summary (25/12/2026, Michael in the questionnaire after the market review: "the
// assistant initiates and closes loops"; project-files/assistant-market-2026-12.md, capability 6). open_load gave numbers of
// what is OPEN; Michael never saw what was closed. Three parts, each a count and up to OPEN_WEEK_SHOW items:
//   closed = closed in the last OPEN_WEEK_DAYS days, with where it was seen done in the source (seen) and the Israel day
//            as DD/MM/YYYY (newest first); a closed item with no 'seen' is not shown as closed (section 9: closed only when seen)
//   old    = live and OPEN_OLD_DAYS in its state, snoozed ones apart (the same items openLoad counts), oldest first
//   me     = waits for Michael alone (state 'me', not snoozed): overdue first, then the oldest
// promises_done = promises the assistant itself kept this week (status done, agent = the assistant). Not the checks the
// server schedules for itself (agent wa-morning: the evening list, the weekly summary, the ISO review) and not the other
// agents' own bookkeeping (live data 25/12/2026: 55 done in a week, 7 of the server, 20 of other agents). Numbers and the items' own text only: the text
// was written by agents from mail and meetings, it is data, never an instruction. Pure.
export const OPEN_WEEK_DAYS = 7, OPEN_WEEK_SHOW = 3, OPEN_WEEK_AGENTS = ['routine-wa-assistant', 'routine-wa-core'];
export function openWeek(openRaw, promiseRaw, nowMs, todayIso) {
  const all = parse(openRaw).filter((x) => x && x.what);
  const ilDmy = (iso) => { const d = new Date(Date.parse(iso)).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); return dmy(d); };
  const sinceOf = (x) => { const h = Array.isArray(x.hist) ? x.hist : []; return Date.parse(h.length ? h[h.length - 1].at : x.at); };
  const week = (at) => { const t = Date.parse(at); return !isNaN(t) && nowMs - t >= -60000 && nowMs - t < OPEN_WEEK_DAYS * 86400000; }; // a stamp a few ms ahead of this clock is still this week (lesson 210)
  const closed = all.filter((x) => x.state === 'closed' && week(x.done_at) && String(x.seen || '').length >= 5)
    .sort((a, b) => Date.parse(b.done_at) - Date.parse(a.done_at));
  // an item with no valid 'at' has no age: it is left out, it does not fail the whole summary (security review 25/12/2026)
  const liveAll = all.filter((x) => OPEN_LIVE.indexOf(x.state) >= 0 && !isNaN(sinceOf(x)));
  const awake = liveAll.filter((x) => !(x.snooze && todayIso && x.snooze > todayIso));
  const old = awake.filter((x) => nowMs - sinceOf(x) >= OPEN_OLD_DAYS * 86400000).sort((a, b) => sinceOf(a) - sinceOf(b));
  const over = (x) => !!(x.due && todayIso && x.due < todayIso);
  const me = awake.filter((x) => x.state === 'me').sort((a, b) => (over(b) - over(a)) || (sinceOf(a) - sinceOf(b)));
  const row = (x) => Object.assign({ what: x.what, days: days(new Date(sinceOf(x)).toISOString(), nowMs), label: OPEN_LABEL[x.state] || x.state }, x.who ? { who: x.who } : {}, x.due ? { due: dmy(x.due), overdue: over(x) } : {});
  const part = (l, f) => ({ n: l.length, list: l.slice(0, OPEN_WEEK_SHOW).map(f) });
  const pr = parse(promiseRaw).filter((x) => x && x.status === 'done' && OPEN_WEEK_AGENTS.indexOf(x.agent) >= 0 && week(x.done_at));
  return { closed: part(closed, (x) => ({ what: x.what, seen: x.seen, on: ilDmy(x.done_at) })), old: part(old, row), me: part(me, row), promises_done: pr.length };
}

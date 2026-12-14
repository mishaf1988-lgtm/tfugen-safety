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
export const OPEN_LABEL = { work: '\u05d1\u05e2\u05d1\u05d5\u05d3\u05d4', me: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d9', other: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d7\u05e8', closed: '\u05e0\u05e1\u05d2\u05e8' };

const clean = (x, n) => stripInternalIds(String(x === undefined || x === null ? '' : x)).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/\s+/g, ' ').trim().slice(0, n);
const parse = (raw) => { let l = []; try { l = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { l = []; } return Array.isArray(l) ? l : []; };
const dayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'));
const HIST_MAX = 12;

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
  const same = list.find((x) => x && x.state !== 'closed' && (ref ? x.ref === ref : x.what === what));
  if (same) return { list, id: same.id, dup: true, state: same.state };
  if (list.length >= OPEN_MAX && !list.some((x) => x && x.state === 'closed')) return { error: 'too many open items' };
  const id = 'o-' + String(nowIso).replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const e = { id, at: nowIso, agent, state, what, src, hist: [{ at: nowIso, to: state, by: agent }] };
  if (who) e.who = who;
  if (due) e.due = due;
  if (ref) e.ref = ref;
  list.push(e);
  while (list.length > OPEN_MAX) { const i = list.findIndex((x) => x && x.state === 'closed'); list.splice(i >= 0 ? i : 0, 1); }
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
  const to = b.state === undefined || b.state === '' ? x.state : String(b.state);
  if (OPEN_STATES.indexOf(to) < 0) return { error: 'state: ' + OPEN_STATES.join(' | ') };
  const seen = clean(b.seen, 160), who = b.who === undefined ? null : clean(b.who, 60), due = b.due === undefined ? null : String(b.due || '');
  if (to === 'closed' && seen.length < 5) return { error: 'seen: where it was seen done in the source (closed only when seen)' };
  if (due && !dayOk(due)) return { error: 'due: YYYY-MM-DD' };
  if (to === 'other' && !(who || x.who)) return { error: 'who: whom Michael waits for' };
  const from = x.state;
  if (who !== null) { if (who) x.who = who; else delete x.who; }
  if (due !== null) { if (due) x.due = due; else delete x.due; }
  x.state = to;
  if (to === 'closed') { x.seen = seen; x.done_at = nowIso; }
  if (b.note) x.note = clean(b.note, 200);
  x.hist = (Array.isArray(x.hist) ? x.hist : []).concat([{ at: nowIso, from, to, by }]).slice(-HIST_MAX);
  return { list, item: x, changed: from !== to };
}

const days = (at, nowMs) => { const t = Date.parse(at); return isNaN(t) ? null : Math.max(0, Math.floor((nowMs - t) / 86400000)); };

// The two lists. me = "waits for me" (with "work" items, marked), other = "waits for another". Each item: age in days
// since it entered its state, overdue when due has passed (Israel day = todayIso), stale when an "other" item has not
// moved for OPEN_STALE_DAYS (section 9: "an item that went quiet and matters now: raise it, with a draft to push").
// Order: overdue first, then nearest due, then oldest. Pure.
export function openLists(raw, nowMs, todayIso) {
  const open = parse(raw).filter((x) => x && x.state && x.state !== 'closed' && x.what);
  const row = (x) => {
    const h = Array.isArray(x.hist) ? x.hist : [], last = h.length ? h[h.length - 1].at : x.at;
    const r = { id: x.id, state: x.state, label: OPEN_LABEL[x.state] || x.state, what: x.what, src: x.src || '', since: x.at, days: days(last, nowMs) };
    if (x.who) r.who = x.who;
    if (x.due) { r.due = x.due; r.overdue = !!todayIso && x.due < todayIso; }
    if (x.ref) r.ref = x.ref;
    if (x.state === 'other' && r.days !== null && r.days >= OPEN_STALE_DAYS) r.stale = true;
    return r;
  };
  const order = (a, b) => (!!b.overdue - !!a.overdue) || ((a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0) || (Date.parse(a.since) - Date.parse(b.since));
  const me = open.filter((x) => x.state === 'me' || x.state === 'work').map(row).sort(order);
  const other = open.filter((x) => x.state === 'other').map(row).sort(order);
  return { me: me.slice(0, OPEN_SHOW), other: other.slice(0, OPEN_SHOW), counts: { work: open.filter((x) => x.state === 'work').length, me: open.filter((x) => x.state === 'me').length, other: other.length, overdue: me.concat(other).filter((x) => x.overdue).length, stale: other.filter((x) => x.stale).length } };
}

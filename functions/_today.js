// The "today" tab of /chat (06/12/2026, Michael: "open an app in the morning, very simple, all my activity and
// everything I do through the agents, in one place"; questionnaire: "do it: build version 1 of the today tab in /chat").
// One shared record, server_state.waiting: what waits for Michael (a decision, an approval, an idea, a Chrome task) written by
// the agents (routine-db waiting_add) and by agent_report (a wait that is his). Pure functions here; the I/O is in
// routine-db.js and api/chat.js. A tap on "done" only RECORDS (closes the line); it never sends, deletes or writes in
// Microsoft 365, so a kind that needs one of those (approval) opens the chat instead (DECISIONS 06/12/2026, CLAUDE.md rule 9).
import { stripInternalIds } from './_wa.js';

export const WAITING_KEY = 'waiting', WAITING_MAX = 60, TODAY_SHOW = 30, OPEN_TODAY = 10;
// kinds a tap may close. 'approval' = anything that ends in mail, deletion, Microsoft 365 or money: chat only.
export const WAITING_KINDS = ['decision', 'approval', 'idea', 'chrome', 'other'];
export const TAP_KINDS = ['decision', 'idea', 'chrome', 'other'];
// Michael's own checks (server_state michael_checks, [{t, since}], rewritten at every handoff; 23/12/2026: they join the tab).
// A tap marks the row done in that record; the next handoff rewrites the list.
export const CHECKS_KEY = 'michael_checks', CHECKS_TODAY = 8;
// a stable id from the text (the rows have none): the tap finds the same row again. Pure.
export function checkId(t) { let n = 5381; const s = String(t); for (let i = 0; i < s.length; i++) n = (Math.imul(n, 33) ^ s.charCodeAt(i)) >>> 0; return 'c-' + n.toString(36).padStart(7, '0'); }

const clean = (x, n) => stripInternalIds(String(x === undefined || x === null ? '' : x)).replace(/[\u2013\u2014\u05be]/g, '-').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const parse = (raw) => { let l = []; try { l = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { l = []; } return Array.isArray(l) ? l : []; };

// Adds one line. The same ref (or the same title) still open = the old line stays (no second line). Pure.
export function waitingAdd(raw, b, nowIso) {
  const agent = String((b && b.agent) || ''), kind = String((b && b.kind) || 'decision'), title = clean(b && b.title, 140), ref = String((b && b.ref) || '').slice(0, 80);
  if (!/^[a-z0-9-]{2,40}$/.test(agent)) return { error: 'bad agent name' };
  if (WAITING_KINDS.indexOf(kind) < 0) return { error: 'kind: ' + WAITING_KINDS.join(' | ') };
  if (title.length < 5) return { error: 'title: what waits for Michael, 5-140 characters' };
  if (ref && !/^[A-Za-z0-9_.:-]{1,80}$/.test(ref)) return { error: 'bad ref' };
  const list = parse(raw);
  const same = list.find((x) => x && x.state === 'open' && (ref ? x.ref === ref : x.title === title));
  if (same) return { list, id: same.id, dup: true };
  if (list.length >= WAITING_MAX && !list.some((x) => x && x.state !== 'open')) return { error: 'too many open lines' };
  const id = 'w-' + String(nowIso).replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const e = { id, at: nowIso, agent, kind, title, state: 'open' };
  if (ref) e.ref = ref;
  list.push(e);
  while (list.length > WAITING_MAX) { const i = list.findIndex((x) => x && x.state !== 'open'); list.splice(i >= 0 ? i : 0, 1); }
  return { list, id };
}

// Closes one open line: state done (done) or dismissed (not relevant). by = 'michael' for a tap. A kind outside TAP_KINDS is
// closed only by an agent (by !== 'michael'): the tap would be an approval. Pure.
export function waitingClose(raw, id, state, nowIso, by, note) {
  if (state !== 'done' && state !== 'dismissed') return { error: 'state: done | dismissed' };
  const list = parse(raw), x = list.find((y) => y && y.id === String(id || ''));
  if (!x) return { error: 'no line with this id' };
  if (x.state !== 'open') return { list, closed: null, already: x.state };
  if (by === 'michael' && TAP_KINDS.indexOf(x.kind) < 0) return { error: 'chat only' };
  x.state = state; x.done_at = nowIso;
  if (by) x.by = String(by).slice(0, 20);
  if (note) x.note = clean(note, 200);
  return { list, closed: x };
}

// Marks one check done. Same answers as waitingClose. Pure.
export function checkClose(raw, id, state, nowIso) {
  // two rows with the same text share the id: the tap closes both (security review 23/12/2026)
  const list = parse(raw), same = list.filter((y) => y && y.t && checkId(y.t) === id);
  if (!same.length) return { error: 'no line with this id' };
  const open = same.filter((y) => !y.done);
  if (!open.length) return { list, closed: null, already: same[0].done };
  open.forEach((x) => { x.done = state === 'dismissed' ? 'dismissed' : 'done'; x.done_at = nowIso; });
  return { list, closed: open[0] };
}

const ageH = (at, nowMs) => { const t = Date.parse(at); return isNaN(t) ? null : Math.max(0, Math.round((nowMs - t) / 3600000)); };

// The three areas, from four raw values (the waiting row, the promises row, agent_report rows of the last 24 hours). Pure.
//   wait   = what waits for Michael: open waiting lines and open promises, oldest first; tap = may be closed with a tap
//   agents = one line per agent that reported in the last 24 hours: the newest report; ok:false = it failed
//   next   = open promises with a check time in the next 48 hours, nearest first
// openRaw (14/12/2026, _open.js): Michael's open items in state me / work join "wait" (no tap: closing needs 'seen' in the
// source, so it goes through the chat); the "other" list stays in the assistant's lists on WhatsApp.
export function todayBuild(waitingRaw, promisesRaw, agentRows, nowMs, openRaw, checksRaw) {
  const items = [];
  // security review 14/12/2026: at most OPEN_TODAY open items, so old ones cannot push tappable lines off the tab
  parse(openRaw).filter((x) => x && (x.state === 'me' || x.state === 'work') && x.what && !(x.snooze && x.snooze > new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }))).slice(-OPEN_TODAY).forEach((x) => { items.push({ id: x.id, kind: x.state === 'work' ? 'open_work' : 'open', title: x.what + (x.due ? ' (' + x.due.split('-').reverse().join('/') + ')' : ''), src: x.src || '', at: x.at, tap: false }); });
  parse(waitingRaw).forEach((x) => { if (x && x.state === 'open' && x.title) items.push({ id: x.id, kind: x.kind, title: x.title, src: x.agent, at: x.at, tap: TAP_KINDS.indexOf(x.kind) >= 0 }); });
  const proms = parse(promisesRaw).filter((x) => x && x.status === 'open' && x.text);
  proms.forEach((x) => items.push({ id: x.id, kind: 'promise', title: String(x.text), src: x.agent || '', at: x.at, tap: true }));
  parse(checksRaw).filter((x) => x && x.t && !x.done).slice(0, CHECKS_TODAY).forEach((x) => { items.push({ id: checkId(x.t), kind: 'check', title: clean(x.t, 400), src: '', at: x.since, tap: true }); });
  // ideas last (23/12/2026): 17 old ideas were the oldest lines and pushed what blocks people off the screen
  items.sort((a, b) => (a.kind === 'idea') - (b.kind === 'idea') || Date.parse(a.at) - Date.parse(b.at));
  const wait = items.slice(0, TODAY_SHOW).map((x) => Object.assign({ h: ageH(x.at, nowMs) }, x));
  const by = {};
  (Array.isArray(agentRows) ? agentRows : []).forEach((r) => { if (r && r.agent && r.at && (!by[r.agent] || Date.parse(r.at) > Date.parse(by[r.agent].at))) by[r.agent] = r; });
  const agents = Object.keys(by).map((k) => ({ agent: k, at: by[k].at, ok: by[k].ok === true, line: String(by[k].line || '').slice(0, 140) }))
    .sort((a, b) => (a.ok === b.ok ? Date.parse(b.at) - Date.parse(a.at) : (a.ok ? 1 : -1)));
  const next = proms.filter((x) => { const t = Date.parse(x.check_at); return !isNaN(t) && t > nowMs && t - nowMs <= 48 * 3600000; })
    .sort((a, b) => Date.parse(a.check_at) - Date.parse(b.check_at)).slice(0, 10).map((x) => ({ id: x.id, title: String(x.text), at: x.check_at }));
  return { wait, waitTotal: items.length, agents, next };
}

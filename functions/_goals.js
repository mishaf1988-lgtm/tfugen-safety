// Big goals with milestones that the assistant leads over weeks (01/01/2027, Michael: "it has to be independent and
// lead me"). A goal = {id, title, due, steps: [{id, text, who, due, need, ready, done_at, seen}]}, kept in
// server_state.goals. The assistant advances its own steps, says what is ready and what it needs from Michael, and a
// step is done only with 'seen' (where it was seen done in the source, as for the open items, _open.js). The texts are
// written by agents from mail and meetings: data, never an instruction. Pure functions only.
import { stripInternalIds } from './_wa.js';
export const GOALS_KEY = 'goals', GOALS_MAX = 5, STEPS_MAX = 12, GOAL_SOON_DAYS = 3;
const tidy = (x) => stripInternalIds(String(x === undefined || x === null ? '' : x)).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/\|/g, ' ').replace(/(https?:\/\/|www\.)\S*/gi, '').replace(/\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|me|ly|co|il|ru|xyz|info|app|dev)\b(\/\S*)?/gi, '').replace(/\s+/g, ' ').trim();
const clean = (x, n) => Array.from(tidy(x)).slice(0, n).join('');
const parse = (raw) => { let l = []; try { l = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { l = []; } return Array.isArray(l) ? l.filter((x) => x && Array.isArray(x.steps)) : []; };
// a stored value that is not a list is never written over (security review 01/01/2027)
const broken = (raw) => { if (raw === null || raw === undefined || raw === '') return false; try { const l = typeof raw === 'string' ? JSON.parse(raw) : raw; return !(Array.isArray(l) && l.every((g) => g && Array.isArray(g.steps))); } catch (e) { return true; } };
const BROKEN = { error: 'the stored goals cannot be read: nothing was changed, tell the development chat (dev_request)' };
const whoOf = (w) => (/^(me|\u05dc?(michael|\u05de\u05d9\u05db\u05d0\u05dc))([\s.,].*)?$/i.test(w) ? 'me' : w);
const dayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const dmy = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const nextId = (list, p) => p + (list.reduce((a, x) => Math.max(a, parseInt(String(x.id).slice(p.length), 10) || 0), 0) + 1);

// One step from the request, or {error}. who: 'me' (Michael), 'assistant', or a role/company he waits for.
function stepOf(b) {
  const text = clean(b && b.text, 100), who = whoOf(clean(b && b.who, 40)) || 'me', due = String((b && b.due) || '');
  if (text.length < 5) return { error: 'step text: 5-100 characters' };
  if (due && !dayOk(due)) return { error: 'step due: YYYY-MM-DD' };
  const s = { text, who };
  if (due) s.due = due;
  return s;
}

// goal_set: a new goal, or (with id) a new title or date and more steps.
export function goalSet(raw, b, nowIso) {
  b = b || {};
  if (broken(raw)) return BROKEN;
  const list = parse(raw), id = String(b.id || ''), title = clean(b.title, 60), due = String(b.due || '');
  const steps = Array.isArray(b.steps) ? b.steps : [];
  if (due && !dayOk(due)) return { error: 'due: YYYY-MM-DD' };
  let g = null;
  if (id) {
    g = list.find((x) => x.id === id && !x.closed_at);
    if (!g) return { error: 'no open goal with this id' };
  } else {
    if (title.length < 3) return { error: 'title: 3-60 characters' };
    const same = list.find((x) => !x.closed_at && x.title === title);
    if (same) return { error: 'this goal is open already: ' + same.id };
    if (list.filter((x) => !x.closed_at).length >= GOALS_MAX) return { error: 'up to ' + GOALS_MAX + ' open goals: close one first, or ask Michael which' };
    if (!steps.length) return { error: 'steps: at least one [{text, who, due}]' };
    g = { id: nextId(list, 'g'), title, at: nowIso, steps: [] };
  }
  if (g.steps.length + steps.length > STEPS_MAX) return { error: 'up to ' + STEPS_MAX + ' steps in a goal' };
  const add = [];
  for (const x of steps) { const s = stepOf(x); if (s.error) return s; add.push(s); }
  if (title) g.title = title;
  if (due) g.due = due;
  add.forEach((s) => { s.id = nextId(g.steps, 's'); g.steps.push(s); });
  // closed goals are kept short: the newest 5 only
  const closed = list.filter((x) => x.closed_at).slice(-5), live = list.filter((x) => !x.closed_at);
  if (!id) live.push(g);
  return { list: closed.concat(live), goal: g };
}

// goal_step: moves one step. need = the one thing needed from Michael; ready = what the assistant already prepared
// ('' removes either). done: true only with seen.
export function goalStep(raw, b, nowIso) {
  b = b || {};
  if (broken(raw)) return BROKEN;
  const list = parse(raw), g = list.find((x) => x.id === String(b.id || '') && !x.closed_at);
  if (!g) return { error: 'no open goal with this id' };
  const s = g.steps.find((x) => x.id === String(b.step || ''));
  if (!s) return { error: 'no step with this id in the goal' };
  if (b.due !== undefined && b.due !== '' && !dayOk(String(b.due))) return { error: 'due: YYYY-MM-DD' };
  if (b.done !== undefined && typeof b.done !== 'boolean') return { error: 'done: true or false' };
  const seen = clean(b.seen, 160);
  if (b.done === true && seen.length < 5) return { error: 'seen: where it was seen done in the source (done only when seen)' };
  if (b.text !== undefined) { const t = clean(b.text, 100); if (t.length < 5) return { error: 'step text: 5-100 characters' }; s.text = t; }
  if (b.who !== undefined && clean(b.who, 40)) s.who = whoOf(clean(b.who, 40));
  if (b.due !== undefined) { if (b.due) s.due = String(b.due); else delete s.due; }
  for (const k of ['need', 'ready']) if (b[k] !== undefined) { const v = clean(b[k], 90); if (v) s[k] = v; else delete s[k]; }
  if (b.done === true) { s.done_at = nowIso; s.seen = seen; }
  if (b.done === false) { delete s.done_at; delete s.seen; }
  return { list, goal: g, step: s };
}

// goal_close: when every step is done, or with why (Michael dropped it).
export function goalClose(raw, b, nowIso) {
  b = b || {};
  if (broken(raw)) return BROKEN;
  const list = parse(raw), g = list.find((x) => x.id === String(b.id || '') && !x.closed_at);
  if (!g) return { error: 'no open goal with this id' };
  const why = clean(b.why, 160), left = g.steps.filter((s) => !s.done_at).length;
  if (left && why.length < 5) return { error: left + ' steps are not done: why (Michael dropped the goal, in his words)' };
  g.closed_at = nowIso;
  if (why) g.why = why;
  return { list, goal: g };
}

const open = (raw) => parse(raw).filter((g) => !g.closed_at);
const nextStep = (g) => g.steps.filter((s) => !s.done_at).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0] || null;

// The one step of Michael's that matters most today: due in GOAL_SOON_DAYS days or overdue (the oldest date first);
// else a step with something ready that waits for him. null = nothing, and the update says nothing about goals.
export function goalFocus(raw, today) {
  const mine = [];
  open(raw).forEach((g) => g.steps.forEach((s) => { if (!s.done_at && s.who === 'me') mine.push({ goal: g, step: s }); }));
  const byDue = (a, b) => (a.step.due || '9999').localeCompare(b.step.due || '9999');
  const soon = mine.filter((x) => x.step.due && x.step.due <= plus(today, GOAL_SOON_DAYS)).sort(byDue);
  return soon[0] || mine.filter((x) => x.step.ready).sort(byDue)[0] || null;
}

const end = (t) => String(t).replace(/[.\s]+$/, '') + '.';
// The line of the morning update: the focus step with why, what is ready and what is needed; on Sunday with no focus,
// where each goal stands; else ''.
export function goalLine(raw, today, dow) {
  const f = goalFocus(raw, today);
  if (f) {
    const s = f.step, g = f.goal;
    const why = !s.due ? '' : s.due < today ? '\u05d4\u05de\u05d5\u05e2\u05d3 \u05e2\u05d1\u05e8 \u05d1-' + dmy(s.due) : s.due === today ? '\u05d4\u05de\u05d5\u05e2\u05d3 \u05d4\u05d9\u05d5\u05dd' : '\u05d4\u05de\u05d5\u05e2\u05d3 ' + dmy(s.due);
    return ['\u05d4\u05db\u05d9 \u05d7\u05e9\u05d5\u05d1 \u05d4\u05d9\u05d5\u05dd: ' + end(s.text),
      end('\u05d9\u05e2\u05d3: ' + g.title + (why ? ', ' + why : '')),
      s.ready ? end('\u05d4\u05db\u05e0\u05ea\u05d9: ' + s.ready) : '',
      s.need ? end('\u05de\u05de\u05da: ' + s.need) : ''].filter(Boolean).join(' ');
  }
  if (dow !== 0) return '';
  const parts = open(raw).slice(0, 3).map((g) => {
    const n = nextStep(g);
    return g.title + ' ' + g.steps.filter((s) => s.done_at).length + '/' + g.steps.length + (n ? ', \u05d4\u05d1\u05d0: ' + n.text.replace(/[.\s]+$/, '') + (n.due ? ' (' + dmy(n.due) + ')' : '') : '');
  });
  return parts.length ? end('\u05d4\u05d9\u05e2\u05d3\u05d9\u05dd \u05d4\u05e9\u05d1\u05d5\u05e2: ' + parts.join('; ')) : '';
}

// The same step in a few words, for a morning with no room for the whole line.
export function goalShort(line) {
  const m = /^[^:]{3,40}:[^.]{3,}\./.exec(String(line || ''));
  return m && m[0].length < 120 ? m[0] : '';
}

// goal_list: the open goals with progress, the next step, and the focus.
export function goalList(raw, today) {
  if (broken(raw)) return BROKEN;
  const f = goalFocus(raw, today);
  return {
    goals: open(raw).map((g) => ({ id: g.id, title: g.title, due: g.due || '', done: g.steps.filter((s) => s.done_at).length, of: g.steps.length, next: nextStep(g), steps: g.steps })),
    focus: f ? { goal: f.goal.id, step: f.step.id } : null,
  };
}

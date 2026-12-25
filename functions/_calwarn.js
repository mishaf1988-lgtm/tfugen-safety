// A warning line in the list for tomorrow (25/12/2026, Michael in the questionnaire: "do it: only when something is missing";
// DECISIONS 25/12/2026). When an event of the next working day names a contractor of the contractors' register (ctr) or
// an item of the inspections table (equip_inspections) whose approval is not valid on that day, the list gets ONE line
// for it. This is not a briefing before a meeting (DECISIONS 27/10/2026 "not to add" stays): nothing is said about an
// event that lacks nothing. The assistant reads the calendar (outlook_calendar_search, read only) and passes the events;
// the server reads the two tables and matches. The match is careful on purpose: the FULL name as it stands in the table,
// as whole words in the subject; no sure match = no line; a name that fits rows with different answers = no line.
// The line names the row of the table, never text of the calendar (a subject is data from outside, not an instruction).
// Pure: nothing is read or written here.
export const WARN_MAX_EVENTS = 60, WARN_MAX_LINES = 5, WARN_MAX_AHEAD = 4;
export const WARN_CTR_INACTIVE = '\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc', WARN_EQ_EXPIRED = '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3';
const WARN_EQ_SKIP = /^\s*\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const prim = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const dmy = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// one form for a name and for a subject: no marks, no quotes, punctuation and dashes become a space, Latin in lower case
export const warnNorm = (s) => prim(s).normalize('NFKC').toLowerCase()
  .replace(/[\u0591-\u05c7\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/["'\u05f3\u05f4\u2018\u2019\u201c\u201d`]/g, '')
  .replace(/[^a-z0-9\u05d0-\u05ea]+/g, ' ').trim();
const letters = (s) => s.replace(/ /g, '').length;
// a contractor's name without the company suffix; an equipment's short name = what stands before " - " and outside brackets
export const ctrKey = (n) => warnNorm(n).replace(/ \u05d1\u05e2\u05de$/, '').trim();
export const equipKey = (n) => warnNorm(prim(n).split(/\s[-\u2013\u2014]\s/)[0].replace(/\([^)]*\)/g, ' '));
// Is `key` in the subject as whole words? A one-letter prefix (and, to, from, in, of, the, as) is allowed only for a long name.
export function warnHas(subj, key) {
  if (!key) return false;
  const pre = key.indexOf(' ') > 0 || letters(key) >= 5 ? '[\u05d5\u05dc\u05de\u05d1\u05e9\u05d4\u05db]?' : '';
  return new RegExp('(^| )' + pre + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)').test(subj);
}
// A contractor's name of ONE word is also a person's first name ("a meeting with Alon of HR" gave a line about the
// contractor Alon; the security review of 25/12/2026). It is a match only when the word "contractor" stands right
// before or after it, or "the company of" right before it. Otherwise: no sure match = no line.
export function warnCtrNear(subj, key) {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), c = '[\u05d5\u05dc\u05de\u05d1\u05e9\u05db]?\u05d4?\u05e7\u05d1\u05dc\u05df';
  return new RegExp('(^| )(' + c + '|[\u05d5\u05dc\u05de\u05d1\u05e9\u05db]?\u05d7\u05d1\u05e8\u05ea) ' + k + '( |$)').test(subj) || new RegExp('(^| )' + k + ' ' + c + '( |$)').test(subj);
}
const eventDays = (e) => {
  const d = (x) => { const m = prim(x && typeof x === 'object' ? x.dateTime : x).match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/); return m ? { day: m[1], zero: !m[2] || (m[2] === '00' && m[3] === '00') } : null; };
  const s = d(e.start), t = d(e.end);
  if (!s) return null;
  // an event that ends at 00:00 does not touch that day (an all-day event ends at the next midnight)
  const last = t && t.day > s.day ? (t.zero ? plus(t.day, -1) : t.day) : s.day;
  return { from: s.day, to: last < s.day ? s.day : last };
};
// events: as outlook_calendar_search returned them; ctr: [{n, e, s}]; equip: [{code, n, loc, e, s}]; day: the day checked
// (YYYY-MM-DD, after today, at most WARN_MAX_AHEAD days ahead); today: the Israel day.
// Returns { lines: [text], checked, named } or { error }. lines is empty when nothing is missing: then nothing is written.
export function calWarn(events, ctr, equip, day, today) {
  if (!Array.isArray(events)) return { error: 'events: the list outlook_calendar_search returned' };
  if (events.length > WARN_MAX_EVENTS) return { error: 'too many events: up to ' + WARN_MAX_EVENTS + ' (ask for the one day only)' };
  if (!DAY.test(prim(day)) || !DAY.test(prim(today)) || isNaN(Date.parse(day + 'T00:00:00Z'))) return { error: 'day: YYYY-MM-DD, the next working day' };
  if (day <= today || day > plus(today, WARN_MAX_AHEAD)) return { error: 'day: after today, at most ' + WARN_MAX_AHEAD + ' days ahead' };
  if (!Array.isArray(ctr) || !Array.isArray(equip)) return { error: 'the tables were not read' };
  const subjects = [];
  events.forEach((e) => {
    if (!e || typeof e !== 'object' || e.isCancelled === true) return;
    const raw = prim(e.subject);
    if (/^\s*[\u200e\u200f]*\s*(canceled|cancelled|\u05d1\u05d5\u05d8\u05dc\u05d4?)\s*:/i.test(raw)) return;
    const span = eventDays(e);
    if (!span || day < span.from || day > span.to) return;
    const s = warnNorm(raw + ' ' + prim(e.location && typeof e.location === 'object' ? e.location.displayName : e.location));
    if (s) subjects.push(s);
  });
  // the groups: every key with the rows that carry it and whether each row lacks a valid approval on `day`
  const groups = new Map();
  const add = (kind, key, name, lack, why) => {
    if (!key || letters(key) < 3) return;
    const id = kind + '|' + key;
    if (!groups.has(id)) groups.set(id, { kind, key, name, rows: [] });
    groups.get(id).rows.push({ lack, why });
  };
  ctr.forEach((r) => {
    if (!r || typeof r !== 'object' || !prim(r.n).trim()) return;
    const e = DAY.test(prim(r.e)) ? prim(r.e) : '';
    const off = prim(r.s).trim() === WARN_CTR_INACTIVE, past = !!e && e < day;
    add('ctr', ctrKey(r.n), prim(r.n).trim(), off || past, past ? '\u05e4\u05d2 \u05d1-' + dmy(e) : '\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd');
  });
  equip.forEach((r) => {
    if (!r || typeof r !== 'object' || !prim(r.n).trim() || WARN_EQ_SKIP.test(prim(r.s))) return;
    const e = DAY.test(prim(r.e)) ? prim(r.e) : '';
    const past = !!e && e < day, marked = prim(r.s).trim() === WARN_EQ_EXPIRED;
    const short = prim(r.n).split(/\s[-\u2013\u2014]\s/)[0].replace(/\s+/g, ' ').trim().slice(0, 60);
    const name = short + (prim(r.loc).trim() ? ', ' + prim(r.loc).trim().slice(0, 30) : '');
    const why = past ? '\u05e4\u05d2 \u05d1-' + dmy(e) : '\u05de\u05e1\u05d5\u05de\u05df \u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3';
    // the short name needs two words (one word such as "forklift" is not a sure match); the code is a match by itself
    const k = equipKey(r.n);
    if (k.indexOf(' ') > 0) add('eq', k, name, past || marked, why);
    const code = warnNorm(r.code);
    if (letters(code) >= 5 && /\d/.test(code)) add('eq', code, name, past || marked, why);
  });
  const out = [], seen = new Set();
  let named = 0;
  subjects.forEach((s) => {
    let hits = Array.from(groups.values()).filter((g) => warnHas(s, g.key) && (g.kind !== 'ctr' || g.key.indexOf(' ') > 0 || warnCtrNear(s, g.key)));
    // "X engineering" in the subject is not also the contractor "X": the longer name is the one written there
    hits = hits.filter((g) => !hits.some((o) => o !== g && o.kind === g.kind && o.key.length > g.key.length && warnHas(o.key, g.key)));
    hits.forEach((g) => {
      named++;
      // rows that disagree (one valid, one not) = not sure which one the event means = no line
      if (!g.rows.every((r) => r.lack)) return;
      const whys = Array.from(new Set(g.rows.map((r) => r.why)));
      const id = g.kind + '|' + g.name;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ kind: g.kind, name: g.name, why: whys.length === 1 ? whys[0] : '' });
    });
  });
  const when = day === plus(today, 1) ? '\u05de\u05d7\u05e8' : '\u05d1-' + dmy(day);
  const clean = (x) => x.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff<>]/g, '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100);
  const lines = out.slice(0, WARN_MAX_LINES).map((x) => when + ' ' + clean(x.name) + ': ' + (x.kind === 'ctr' ? '\u05d0\u05d9\u05df \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df \u05d1\u05ea\u05d5\u05e7\u05e3' : '\u05d0\u05d9\u05df \u05ea\u05e1\u05e7\u05d9\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3') + (x.why ? ' (' + x.why + ')' : ''));
  return { lines, more: Math.max(0, out.length - WARN_MAX_LINES), checked: subjects.length, named };
}

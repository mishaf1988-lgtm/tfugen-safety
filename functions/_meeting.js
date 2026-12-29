// The safety-committee meeting data (stage 5, 28/09), computed instead of
// copied by hand into the slides. Pure functions, shared by the endpoint.
//
// Hazards (slide 1), 1:1 with the workbook sheet "\u05e1\u05d9\u05db\u05d5\u05dd \u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05de\u05e6\u05d2\u05ea" and
// "\u05d3\u05d5\u05d7 \u05de\u05e8\u05db\u05d6" (DECISIONS 2026-09-27/28), over the merged register (manager +
// trustees, the same rows the file has):
//   * the week = the 7 days before the meeting, from the previous meeting's day
//     (13/10/2026, Michael; 13.10 -> 06.10-12.10, so the 06.10 tour is new on 13.10),
//     the month = the calendar month of the meeting;
//   * per department: \u05e1\u05d2\u05d5\u05e8\u05d9\u05dd (status \u05e1\u05d2\u05d5\u05e8), \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05db\u05e2\u05ea (anything else), \u05d7\u05d3\u05e9\u05d9\u05dd
//     \u05d1\u05e9\u05d1\u05d5\u05e2 (tour date in the week), \u05e0\u05e1\u05d2\u05e8\u05d5 \u05d1\u05e9\u05d1\u05d5\u05e2 (closing date in
//     the 7 days ending on the meeting day, 15/12/2026),
//     \u05e1\u05da \u05d0\u05d9 \u05e4\u05e2\u05dd, \u05de\u05ea\u05d5\u05da \u05d4\u05d7\u05d3\u05e9\u05d9\u05dd - \u05e0\u05e1\u05d2\u05e8\u05d5; no date = outside the weekly counts;
//   * \u05e2\u05d1\u05e8\u05d5 \u05d9\u05e2\u05d3 = not closed and target before the meeting date (no target = not
//     counted); "the department that stands out" = the largest, first in the
//     sheet's order on a tie, none when all are 0.
// Accidents (slide 2) from inc: the meeting's year, reported / not, on site /
// off (on the way to or from work, outside the plant), by month, the two
// years before, the last accident and the days since it (computed, never
// stored: the slide once said 21 while the JSON said 14).
import { DEPTS } from './api/hazard-file.js';

const DAY = 86400000;
const d10 = (v) => { const d = v && typeof v === 'object' ? v.date : v; return d ? String(d).substring(0, 10) : ''; };
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * DAY).toISOString().substring(0, 10);
const dow = (ymd) => new Date(Date.parse(ymd + 'T12:00:00Z')).getUTCDay(); // 0 = Sunday
const diffDays = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / DAY);
const S_DONE = '\u05e1\u05d2\u05d5\u05e8';
const SEV = { high: '\u05d2\u05d1\u05d5\u05d4\u05d4', medium: '\u05d1\u05d9\u05e0\u05d5\u05e0\u05d9\u05ea', low: '\u05e0\u05de\u05d5\u05db\u05d4' };
export const MONTHS = ['\u05d9\u05e0\u05d5', '\u05e4\u05d1\u05e8', '\u05de\u05e8\u05e5', '\u05d0\u05e4\u05e8', '\u05de\u05d0\u05d9', '\u05d9\u05d5\u05e0', '\u05d9\u05d5\u05dc', '\u05d0\u05d5\u05d2', '\u05e1\u05e4\u05d8', '\u05d0\u05d5\u05e7', '\u05e0\u05d5\u05d1', '\u05d3\u05e6\u05de'];

// Was Sunday..Saturday before the meeting (28/09), then (06/10) the day after the previous
// meeting through the meeting day. Since 13/10/2026 (Michael: "in the weekly meeting we always
// talk about the week before it"): the previous meeting's day through the day before this one,
// so the tour held on a meeting day is "new" at the next meeting, and every day is counted once.
export function weekBefore(ref) {
  return { start: addDays(ref, -7), end: addDays(ref, -1) };
}
function standout(list, k) {
  let best = null;
  list.forEach((x) => { if (x[k] > 0 && (!best || x[k] > best[k])) best = x; });
  return best ? best.dept : null;
}

// Committee metrics (upgrade review 26, Michael 01/10/2026: in the app only,
// the deck stays as it is). late = open with a target before the meeting date;
// on time = closed on or before the target, out of the closed that have one;
// days to close = the mean from the tour date to the closing date.
function closing(mine, ref) {
  const done = mine.filter((r) => r[10] === S_DONE);
  const withDue = done.filter((r) => d10(r[9]) && d10(r[11]));
  const timed = done.filter((r) => d10(r[1]) && d10(r[11]));
  return {
    late: mine.filter((r) => r[10] !== S_DONE && d10(r[9]) && d10(r[9]) < ref).length,
    closedWithDue: withDue.length,
    closedOnTime: withDue.filter((r) => d10(r[11]) <= d10(r[9])).length,
    avgDaysToClose: timed.length ? Math.round(timed.reduce((s, r) => s + diffDays(d10(r[11]), d10(r[1])), 0) / timed.length) : null,
  };
}

// rows = buildRegister(...).rows (columns A..M); ref = meeting date YYYY-MM-DD.
export function meetingHazards(rows, ref) {
  const wk = weekBefore(ref);
  const inWk = (v) => { const x = d10(v); return !!x && x >= wk.start && x <= wk.end; };
  const month = ref.substring(0, 7);
  const prevMonth = addDays(month + '-01', -1).substring(0, 7);
  const inMonth = (v, m) => d10(v).substring(0, 7) === m;
  // 15/12/2026 (Michael: two hazards closed on the meeting day itself were missing from "closed this week"): closures count
  // up to and including the meeting day. The window is the 7 days ending on the meeting day (ref-6 to ref), so a closure
  // on a meeting day is counted by that meeting only and the next one starts the day after.
  // The two windows differ on purpose, one day apart: "new" is ref-7 to ref-1 (13/10/2026: a tour on a meeting day is discussed a week
  // later) and "closed" is ref-6 to ref. So a hazard opened and closed on a meeting day is "closed" at that meeting and "new" (and in
  // newClosed) at the next. Each is Michael's own decision in DECISIONS: do not align them without asking him.
  // 16/12/2026 (retro, the checker and the challenger): a row counts as closed this week only when its status is closed too (an open
  // row with a closing date was counted as closed)
  const inClosed = (v) => { const x = d10(v); return !!x && x >= addDays(ref, -6) && x <= ref; };
  const closedNow = (r) => r[10] === S_DONE && inClosed(r[11]);
  const isNew = (r) => inWk(r[1]);
  const line = (dept, mine) => ({
      dept,
      closed: mine.filter((r) => r[10] === S_DONE).length,
      open: mine.filter((r) => r[10] !== S_DONE).length,
      newThisWeek: mine.filter(isNew).length,
      closedThisWeek: mine.filter(closedNow).length,
      total: mine.length,
      newClosed: mine.filter((r) => isNew(r) && r[10] === S_DONE).length,
      openPrior: mine.filter((r) => r[10] !== S_DONE && !isNew(r)).length,
      ...closing(mine, ref),
  });
  const byDept = DEPTS.map((dept) => line(dept, rows.filter((r) => r[3] === dept)));
  // Rows outside the five (a trustee finding routed to maintenance, one with
  // no department): shown in the app under the total, never in the deck or
  // in the total, which stay the workbook's (Michael 01/10/2026: "\u05db\u05df").
  const rest = rows.filter((r) => !DEPTS.includes(r[3]));
  const other = rest.length ? line('\u05d0\u05d7\u05e8 (' + [...new Set(rest.map((r) => r[3] || '-'))].join(', ') + ')', rest) : null;
  const sum = (k) => byDept.reduce((s, x) => s + x[k], 0);
  const total = { dept: '\u05e1\u05d4"\u05db', closed: sum('closed'), open: sum('open'), newThisWeek: sum('newThisWeek'), closedThisWeek: sum('closedThisWeek'), total: sum('total'), newClosed: sum('newClosed'), openPrior: sum('openPrior'), ...closing(rows.filter((r) => DEPTS.includes(r[3])), ref) };
  // 16/12/2026 (retro): the summary, the month and the lists count the five departments only, like the total row (a row outside them
  // is shown in "other" alone; openNow 2 against total.open 1 was seen). meta.totalAllTime stays all rows.
  const inDepts = rows.filter((r) => DEPTS.includes(r[3]));
  const open = inDepts.filter((r) => r[10] !== S_DONE);
  const item = (r) => ({ id: r[0], dept: r[3], shortDescription: String(r[5] || '').replace(/\s+/g, ' ').substring(0, 80) });
  return {
    week: { start: wk.start, end: wk.end, reference: ref },
    summary: {
      openNow: open.length, openedThisWeek: total.newThisWeek, closedThisWeek: total.closedThisWeek,
      pastDue: open.filter((r) => d10(r[9]) && d10(r[9]) < ref).length,
      bySeverity: { high: open.filter((r) => r[6] === SEV.high).length, medium: open.filter((r) => r[6] === SEV.medium).length, low: open.filter((r) => r[6] === SEV.low).length },
      newClosed: total.newClosed, newStillOpen: total.newThisWeek - total.newClosed,
    },
    byDept, total, other,
    standout: { closedThisWeek: standout(byDept, 'closedThisWeek'), newThisWeek: standout(byDept, 'newThisWeek'), open: standout(byDept, 'open') },
    month: {
      month, openedThisMonth: inDepts.filter((r) => inMonth(r[1], month)).length, closedThisMonth: inDepts.filter((r) => r[10] === S_DONE && inMonth(r[11], month)).length,
      prevMonth, openedPrevMonth: inDepts.filter((r) => inMonth(r[1], prevMonth)).length, closedPrevMonth: inDepts.filter((r) => r[10] === S_DONE && inMonth(r[11], prevMonth)).length,
    },
    closedThisWeek: inDepts.filter(closedNow).map(item),
    openedThisWeek: inDepts.filter((r) => inWk(r[1])).map(item),
    check: byDept.concat([total]).every((x) => x.closed + x.open === x.total),
    meta: { totalAllTime: rows.length },
  };
}

// a sentence about an injury or treatment is a medical detail: not shown (the deck is read in the meeting)
const MED = /\u05d1\u05d9\u05ea \u05d4?\u05d7\u05d5\u05dc\u05d9\u05dd|\u05d1\u05d9"\u05d7|\u05d0\u05de\u05d1\u05d5\u05dc\u05e0\u05e1|\u05de\u05d3"?\u05d0|\u05de\u05e8\u05e4\u05d0\u05d4|\u05d8\u05d9\u05e4\u05d5\u05dc \u05e8\u05e4\u05d5\u05d0\u05d9|\u05e4\u05e0\u05d4 \u05dc\u05d8\u05d9\u05e4\u05d5\u05dc|\u05e4\u05d5\u05e0\u05d4 \u05dc(?!\u05d0\u05d7\u05d5\u05e8(?![\u05d0-\u05ea]))|\u05d0\u05dc\u05d5\u05e0\u05e7\u05d4|\u05d0\u05e9\u05e4\u05d5\u05d6|\u05d0\u05d5\u05e9\u05e4\u05d6|\u05e9\u05e8\u05d9\u05d8\u05d4|\u05e9\u05e8\u05d9\u05d8\u05d5\u05ea|\u05d7\u05ea\u05da \u05d1|\u05db\u05d5\u05d5\u05d9|\u05e0\u05db\u05d5\u05d5|\u05db\u05d0\u05d1|\u05e0\u05d7\u05d1\u05dc|\u05d7\u05d1\u05dc\u05d4|\u05ea\u05e4\u05e8\u05d9\u05dd|\u05d3\u05d9\u05de\u05d5\u05dd|\u05e0\u05e7\u05e2|\u05e0\u05e4\u05e6\u05e2|\u05e4\u05e6\u05d9\u05e2\u05d4|\u05de\u05ea\u05d7 \u05d0\u05ea|\u05e9\u05d1\u05e8 \u05d1(?!(?:\u05e8\u05d2\u05e2|\u05d6\u05de\u05df|\u05e2\u05ea)(?![\u05d0-\u05ea]))|\u05e0\u05e9\u05d1\u05e8\u05d4? \u05dc[\u05d5\u05d4\u05dd] /;
// 29/12/2026 (retro): one filter for both accident slides. An injury said through the body ("the hand broke", "lost a finger",
// "lost consciousness") is blocked too. No "l" prefix on a body word: with it the word for "near" reads as "to a hand".
// no "m" before a body word ("mi-yad" = at once), only "me-ha"
const BODY = '(?:[\u05d5\u05d1\u05e9]?\u05d4?|\u05de\u05d4)(?:\u05d0\u05e6\u05d1\u05e2\u05d5\u05ea\u05d9\u05d5|\u05d0\u05e6\u05d1\u05e2\u05d5\u05ea\u05d9\u05d4|\u05d0\u05e6\u05d1\u05e2\u05d5\u05ea|\u05d0\u05e6\u05d1\u05e2\u05d5|\u05d0\u05e6\u05d1\u05e2\u05d4|\u05d0\u05e6\u05d1\u05e2|\u05d0\u05d2\u05d5\u05d3\u05dc\u05d5|\u05d0\u05d2\u05d5\u05d3\u05dc|\u05d6\u05e8\u05ea|\u05d1\u05d5\u05d4\u05df|\u05d9\u05d3\u05d9\u05d5|\u05d9\u05d3\u05d9\u05d4|\u05d9\u05d3\u05d5|\u05d9\u05d3\u05d4|\u05d9\u05d3|\u05e8\u05d2\u05dc\u05d9\u05d5|\u05e8\u05d2\u05dc\u05d9\u05d4|\u05e8\u05d2\u05dc\u05d5|\u05e8\u05d2\u05dc\u05d4|\u05e8\u05d2\u05dc|\u05d2\u05d1\u05d5|\u05e8\u05d0\u05e9\u05d5|\u05e8\u05d0\u05e9\u05d4|\u05e8\u05d0\u05e9|\u05db\u05ea\u05e4\u05d5|\u05db\u05ea\u05e3|\u05d1\u05e8\u05db\u05d5|\u05d1\u05e8\u05da|\u05e7\u05e8\u05e1\u05d5\u05dc\u05d5|\u05e7\u05e8\u05e1\u05d5\u05dc|\u05e2\u05d9\u05e0\u05d5|\u05e2\u05d9\u05e0\u05d4|\u05e2\u05d9\u05df|\u05e6\u05dc\u05e2\u05d5\u05ea|\u05e6\u05dc\u05e2|\u05d6\u05e8\u05d5\u05e2\u05d5|\u05d6\u05e8\u05d5\u05e2)(?![\u05d0-\u05ea])';
const SIDE = '(?: (?:\u05e9\u05dc\u05d5|\u05e9\u05dc\u05d4|\u05d4\u05d9\u05de\u05e0\u05d9\u05ea|\u05d4\u05e9\u05de\u05d0\u05dc\u05d9\u05ea|\u05d4\u05d9\u05de\u05e0\u05d9|\u05d4\u05e9\u05de\u05d0\u05dc\u05d9|\u05d9\u05de\u05d9\u05df|\u05e9\u05de\u05d0\u05dc)| \u05e9\u05dc [\u05d0-\u05ea]+)?';
const HURT = '\u05d5?(?:\u05e0\u05e9\u05d1\u05e8\u05d4|\u05e0\u05e9\u05d1\u05e8\u05d5|\u05e0\u05e9\u05d1\u05e8|\u05e9\u05d1\u05e8\u05d4|\u05e9\u05d1\u05e8|\u05e0\u05e7\u05d8\u05e2\u05d4|\u05e0\u05e7\u05d8\u05e2\u05d5|\u05e0\u05e7\u05d8\u05e2|\u05e7\u05d8\u05e2\u05d4|\u05e7\u05d8\u05e2|\u05e0\u05e7\u05e8\u05e2\u05d4|\u05e0\u05e7\u05e8\u05e2|\u05e0\u05de\u05e2\u05db\u05d4|\u05e0\u05de\u05e2\u05db\u05d5|\u05e0\u05de\u05e2\u05da|\u05e0\u05de\u05d7\u05e6\u05d4|\u05e0\u05de\u05d7\u05e6\u05d5|\u05e0\u05de\u05d7\u05e5|\u05e0\u05d7\u05ea\u05db\u05d4|\u05e0\u05d7\u05ea\u05db\u05d5|\u05e0\u05d7\u05ea\u05da|\u05d7\u05ea\u05db\u05d4|\u05d7\u05ea\u05da|\u05e0\u05e4\u05e6\u05e2\u05d4|\u05e0\u05e4\u05e6\u05e2|\u05e0\u05db\u05d5\u05d5\u05ea\u05d4|\u05e0\u05db\u05d5\u05d5\u05d4|\u05e0\u05e9\u05e8\u05e4\u05d4|\u05e0\u05e9\u05e8\u05e3|\u05e0\u05e4\u05e8\u05e7\u05d4|\u05e0\u05e4\u05e8\u05e7|\u05e0\u05ea\u05e4\u05e1\u05d4)';
// the second direction skips a thing's part ("the head of the conveyor", "a leg of a pallet"), not a worker's
const BODY_HURT = new RegExp('(?<![\u05d0-\u05ea])(?:' + BODY + SIDE + ' ' + HURT + '(?![\u05d0-\u05ea])|' + HURT + ' (?:\u05dc\u05d5 |\u05dc\u05d4 )?(?:\u05d0\u05ea |\u05e9\u05ea\u05d9 )?' + BODY + '(?! (?:\u05d4|\u05e9\u05dc (?!\u05d4?\u05e2\u05d5\u05d1\u05d3))))');
const HURT_MORE = /\u05e7\u05d8\u05d9\u05e2\u05ea (?:\u05e7\u05e6\u05d4 |\u05d7\u05dc\u05e7 \u05de)?\u05d4?(?:\u05d0\u05e6\u05d1\u05e2|\u05d0\u05d2\u05d5\u05d3\u05dc|\u05d9\u05d3|\u05e8\u05d2\u05dc|\u05d6\u05e8\u05d5\u05e2)|\u05d0\u05d9\u05d1\u05d3[\u05d4\u05d5]? (?:\u05d0\u05ea )?\u05d4?(?:\u05d4\u05db\u05e8\u05d4|\u05d4\u05db\u05e8\u05ea\u05d5|\u05d4\u05db\u05e8\u05ea\u05d4|\u05d0\u05e6\u05d1\u05e2|\u05d0\u05d2\u05d5\u05d3\u05dc|\u05d9\u05d3|\u05e8\u05d2\u05dc)|(?:\u05d0\u05d9\u05d1\u05d5\u05d3|\u05d0\u05d5\u05d1\u05d3\u05df) \u05d4\u05db\u05e8\u05d4|\u05d4\u05ea\u05e2\u05dc\u05e4|\u05d4\u05ea\u05e2\u05dc\u05e3|\u05e2\u05d9\u05dc\u05e4\u05d5\u05df|\u05d6\u05e2\u05d6\u05d5\u05e2 \u05de\u05d5\u05d7(?![\u05d0-\u05ea])|\u05d4\u05ea\u05e7\u05e3 (?:\u05dc\u05d1|\u05d0\u05e4\u05d9\u05dc\u05e4\u05e1\u05d9)|\u05d0\u05e4\u05d9\u05dc\u05e4\u05e1\u05d9|\u05e1\u05d5\u05db\u05e8\u05ea|\u05d9\u05de\u05d9 \u05de\u05d7\u05dc\u05d4|\u05d4\u05ea\u05d7\u05e9\u05de\u05dc|\u05d3\u05d9\u05de\u05dd|\u05d3\u05d9\u05de\u05de\u05d4|\u05dc\u05e2\u05d9\u05e0\u05d9\u05d5|\u05dc\u05e2\u05d9\u05e0\u05d9\u05d4|(?:\u05e9\u05d1\u05e8|\u05d7\u05ea\u05da) (?:\u05e4\u05ea\u05d5\u05d7|\u05e2\u05de\u05d5\u05e7)|\u05d1\u05d9\u05d4"\u05d7|(?:\u05d4\u05d5\u05d1\u05d4\u05dc\u05d4?|\u05e0\u05dc\u05e7\u05d7\u05d4?|\u05d8\u05d5\u05e4\u05dc\u05d4?|\u05d8\u05d9\u05e4\u05d5\u05dc) (?:[\u05dc\u05d1]\u05de\u05d9\u05d5\u05df|[\u05dc\u05d1]?\u05d7\u05d3\u05e8 \u05de\u05d9\u05d5\u05df)|\u05e2\u05d5\u05d1\u05d3\u05ea? (?:\u05e7\u05d9\u05d1\u05dc\u05d4? \u05d8\u05d9\u05e4\u05d5\u05dc|\u05d4\u05ea\u05de\u05d5\u05d8\u05d8\u05d4?|\u05e4\u05d5\u05e0\u05ea\u05d4)|(?:\u05e0\u05d9\u05ea\u05e0\u05d4|\u05e7\u05d9\u05d1\u05dc\u05d4?) (?:\u05dc\u05d5 |\u05dc\u05d4 )?\u05e2\u05d6\u05e8\u05d4 \u05e8\u05d0\u05e9\u05d5\u05e0\u05d4|(?:\u05e0\u05d6\u05e7\u05e7\u05d4? \u05dc|\u05e2\u05d1\u05e8\u05d4? )\u05e0\u05d9\u05ea\u05d5\u05d7|\u05e4\u05d9\u05e0\u05d5\u05d9 \u05e8\u05e4\u05d5\u05d0\u05d9/;
// hidden characters, the Hebrew gershayim and hyphens do not get a word past the filter
export function isMed(s) {
  const t = String(s).slice(0, 2000).replace(/[\u0591-\u05bd\u05bf-\u05c7]|\p{Cf}/gu, '').replace(/\u05f4/g, '"').replace(/[-\u05be]/g, ' ').replace(/\s+/g, ' ');
  return MED.test(t + ' ') || BODY_HURT.test(t) || HURT_MORE.test(t);
}

// inc rows: {dt (timestamptz), d, l, dept, reported, r}. day = the Israeli date.
const ilDay = (ts) => (ts ? new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) : '');
export const offSite = (l) => /\u05d1\u05d3\u05e8\u05da|\u05de\u05d7\u05d5\u05e5 \u05dc\u05de\u05e4\u05e2\u05dc/.test(String(l || ''));
// 13/12/2026 (Michael: the last accident on slide 2 was cut mid-sentence): the first whole sentence of the description, up to 150
// characters (cut at a word with "..." only past that). The description holds no names; the slide is shown in the meeting.
export function whatHappened(x) {
  const d = String((x && x.d) || '').replace(/\s+/g, ' ').trim();
  if (!d) return '';
  const first = d.split(/(?<=[.!?])\s/)[0];
  // security review 13/12/2026: a medical sentence is not what happened; the slide falls back to the injury (safeInjury)
  if (isMed(first)) return '';
  if (first.length <= 150) return first.replace(/[.\s]+$/, '');
  const cut = first.substring(0, 147), sp = cut.lastIndexOf(' ');
  return (sp > 75 ? cut.substring(0, sp) : cut).replace(/[\s,:;-]+$/, '') + '...';
}
// what the deck may show when the sentence was blocked: the injury as written in the report, never a medical text (blocked = nothing)
function safeInjury(x) {
  const k = /\u05de\u05d4\u05d5\u05ea \u05d4\u05e4\u05d2\u05d9\u05e2\u05d4: ([^.]+)/.exec(String(x.r || '').slice(0, 2000));
  const s = k ? k[1].replace(/\s+/g, ' ').trim() : '';
  return s && !isMed(s) ? s.substring(0, 80) : '';
}
// 03/11/2026 (Michael in the questionnaire: "do it: a separate line on the accidents slide"): an injury Michael decided is
// not a work accident (back to work at once, no absence) is kept out of inc and every accident count, and shown as its
// own line. list = server_state.minor_injuries, [{d: 'YYYY-MM-DD', dept}]; no names (the deck is shown in the meeting).
export function meetingMinor(list, ref) {
  const wk = weekBefore(ref), y = ref.substring(0, 4);
  const ok = (Array.isArray(list) ? list : []).filter((x) => x && typeof x.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.d <= ref)
    .map((x) => ({ d: x.d, dept: typeof x.dept === 'string' ? x.dept.slice(0, 30) : '' })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  return { week: ok.filter((x) => x.d >= wk.start && x.d <= wk.end), year: ok.filter((x) => x.d.substring(0, 4) === y).length };
}
// The inc types that are not a work accident (index.html allowedTy).
export const NOT_ACCIDENT = ['\u05d0\u05d9\u05e8\u05d5\u05e2 \u05e1\u05d1\u05d9\u05d1\u05ea\u05d9', 'Near Miss', '\u05e0\u05d6\u05e7 \u05dc\u05e8\u05db\u05d5\u05e9'];
export function meetingAccidents(inc, ref) {
  const y = +ref.substring(0, 4);
  const wk = weekBefore(ref);
  // 23/11/2026 (the assistant, before the 24/11 meeting: "2025 went from 13 to 14"): inc also holds events that are not
  // work accidents (an environmental event, a near miss, property damage; two environmental ones were added 20/11/2026).
  // Every accident count here is work accidents only; a row with no type is one (the older rows).
  const all = (inc || []).filter((x) => NOT_ACCIDENT.indexOf(String(x.ty || '').trim()) < 0).map((x) => Object.assign({}, x, { day: ilDay(x.dt) })).filter((x) => x.day && x.day <= ref);
  const yr = all.filter((x) => +x.day.substring(0, 4) === y);
  const refMonth = +ref.substring(5, 7);
  const byMonth = [];
  for (let m = 1; m <= refMonth; m++) byMonth.push({ month: MONTHS[m - 1] + '-' + String(y).substring(2), count: yr.filter((x) => +x.day.substring(5, 7) === m).length });
  const last = all.slice().sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.dt).localeCompare(String(a.dt))))[0] || null;
  return {
    year: y,
    summary: { total: yr.length, reported: yr.filter((x) => x.reported === true).length, notReported: yr.filter((x) => x.reported === false).length, onSite: yr.filter((x) => !offSite(x.l)).length, offSite: yr.filter((x) => offSite(x.l)).length },
    byMonth,
    byYear: { [y - 2]: all.filter((x) => +x.day.substring(0, 4) === y - 2).length, [y - 1]: all.filter((x) => +x.day.substring(0, 4) === y - 1).length },
    lastAccident: last ? { date: last.day, dept: last.dept || null, shortDescription: safeInjury(last) || whatHappened(last), what: whatHappened(last) || safeInjury(last), location: last.l && !isMed(last.l) ? last.l : null, reported: last.reported == null ? null : !!last.reported, offSite: offSite(last.l) } : null,
    inWeek: all.filter((x) => x.day >= wk.start && x.day <= wk.end).length,
    // The same stretch of last year (01/01 to the meeting's day and month), so
    // a part year is not set against a whole one.
    lastYearToDate: all.filter((x) => +x.day.substring(0, 4) === y - 1 && x.day.substring(5) <= ref.substring(5)).length,
    daysSinceLastAccident: last ? diffDays(ref, last.day) : null,
  };
}

// Trustee participation in the meeting's month: how many of the active
// trustees sent at least one report. Numbers only, no names (Michael). The
// level is the one ISO 5.4 uses: half or more green, under half amber, none red.
export function participationLevel(active, reported) {
  return !active || !reported ? 'bad' : reported * 2 >= active ? 'ok' : 'warn';
}
export function meetingTrustees(trustees, reports, ref) {
  const m = ref.substring(0, 7);
  // Only names on the active roster count: a manager who closes a finding from
  // the mail link files a row under their own name (01/10/2026: "\u05e9\u05d9\u05de\u05d9").
  const roster = {};
  (trustees || []).forEach((t) => { if (t && t.n && t.active !== false) roster[t.n] = 1; });
  const active = Object.keys(roster).length;
  const who = {};
  (reports || []).forEach((r) => { if (r && roster[r.u] && d10(r.d || r.ts).substring(0, 7) === m) who[r.u] = 1; });
  const reported = Object.keys(who).length;
  return { month: m, active, reported, level: participationLevel(active, reported) };
}

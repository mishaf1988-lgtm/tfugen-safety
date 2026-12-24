// Meeting data (stage 5, 28/09): the week, the per-department table of
// "סיכום שבועי למצגת", and the accidents of slide 2. The live numbers were
// checked against the workbook itself (see STATUS); this pins the rules.
import { weekBefore, meetingHazards, meetingAccidents, meetingTrustees, participationLevel, offSite } from './_build/_meeting.mjs';
import { onRequest } from './_build/meeting-data.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const d = (x) => (x ? { date: x } : null);
// [A, date, tour, dept, loc, descr, sev, resp, action, due, status, closed, notes]
const row = (n, date, dept, sev, due, s, closed) => [n, d(date), 1, dept, '', 'מפגע ' + n, sev, '', '', d(due), s, d(closed), ''];

(async () => {
  console.log('\n1. the week');
  // 13/10/2026 (Michael): the week before the meeting, from the previous meeting's day to the day before.
  check('meeting on Tuesday 13.10: the previous meeting day 06.10 to Monday 12.10', JSON.stringify(weekBefore('2026-10-13')) === '{"start":"2026-10-06","end":"2026-10-12"}', weekBefore('2026-10-13'));
  check('a meeting moved to Wednesday 14.10: 07.10 to 13.10', weekBefore('2026-10-14').start === '2026-10-07' && weekBefore('2026-10-14').end === '2026-10-13');
  check('across a month: 02.10 -> 25.09 to 01.10', weekBefore('2026-10-02').start === '2026-09-25' && weekBefore('2026-10-02').end === '2026-10-01');
  console.log('\n2. hazards');
  const rows = [
    row(1, '2026-09-14', 'ייצור טוגנים', 'גבוהה', '2026-09-20', 'סגור', '2026-09-16'),   // new, closed in the week
    row(2, '2026-09-15', 'ייצור טוגנים', 'בינונית', '2026-09-30', 'פתוח', null),        // new, open
    row(3, '2026-09-07', 'חומר גלם', 'גבוהה', '2026-09-10', 'בטיפול', null),           // old, open, past due
    row(4, '2026-09-07', 'חומר גלם', 'נמוכה', '2026-09-10', 'סגור', '2026-09-18'),     // old, closed in the week
    row(5, null, 'מעצבים', 'בינונית', null, 'פתוח', null),                              // no date: outside weekly counts
    row(6, '2026-09-19', 'ייצור טוגנים', 'נמוכה', null, 'פתוח', null),                 // Saturday: in the week, no target
    row(7, '2026-09-20', 'תוצג', 'בינונית', '2026-09-18', 'פתוח', null),               // on the meeting day: next week's, past due
    ['נ-1', d('2026-09-13'), 8, 'חומר גלם', '', 'פנס', 'בינונית', '', '', d('2026-09-16'), 'סגור', d('2026-09-19'), ''], // trustee
  ];
  const h = meetingHazards(rows, '2026-09-20'); // meeting Sunday 20.09: the week before it, 13.09-19.09
  const by = (k) => h.byDept.find((x) => x.dept === k);
  check('ייצור טוגנים: closed 1, open 2, new 3, closed in week 1, total 3, of the new closed 1', JSON.stringify([by('ייצור טוגנים').closed, by('ייצור טוגנים').open, by('ייצור טוגנים').newThisWeek, by('ייצור טוגנים').closedThisWeek, by('ייצור טוגנים').total, by('ייצור טוגנים').newClosed]) === '[1,2,3,1,3,1]', by('ייצור טוגנים'));
  check('trustee rows count in their department (the register is merged)', by('חומר גלם').total === 3 && by('חומר גלם').newThisWeek === 1 && by('חומר גלם').closedThisWeek === 2, by('חומר גלם'));
  check('"בטיפול" is open; a row with no date is in totals, not in the week', by('חומר גלם').open === 1 && by('מעצבים').open === 1 && by('מעצבים').newThisWeek === 0, [by('חומר גלם'), by('מעצבים')]);
  check('total row and closed + open = total everywhere', h.total.total === 8 && h.total.closed === 3 && h.total.open === 5 && h.check, h.total);
  check('past due: open, with a target before the meeting date (no target = not counted)', h.summary.pastDue === 2, h.summary);
  check('open by severity', JSON.stringify(h.summary.bySeverity) === '{"high":1,"medium":3,"low":1}', h.summary.bySeverity);
  check('of the new in the week: closed 2, still open 2', h.summary.newClosed === 2 && h.summary.newStillOpen === 2, h.summary);
  check('the department that stands out (closed / new / open)', h.standout.closedThisWeek === 'חומר גלם' && h.standout.newThisWeek === 'ייצור טוגנים' && h.standout.open === 'ייצור טוגנים', h.standout);
  check('lists of the week: id, department, short description', h.closedThisWeek.map((x) => x.id).join() === '1,4,נ-1' && h.openedThisWeek.map((x) => x.id).join() === '1,2,6,נ-1', [h.closedThisWeek, h.openedThisWeek]);
  // 15/12/2026: a closure on the meeting day is counted by that meeting (the window is the 7 days ending on it), and only by it.
  const cl = [row(11, '2026-12-01', 'מעצבים', 'גבוהה', null, 'סגור', '2026-12-15'), row(12, '2026-12-01', 'ייצור טוגנים', 'גבוהה', null, 'סגור', '2026-12-14'),
    row(13, '2026-12-01', 'ייצור טוגנים', 'גבוהה', null, 'סגור', '2026-12-08'), row(14, '2026-12-01', 'תוצג', 'גבוהה', null, 'סגור', '2026-12-09')];
  const hc = meetingHazards(cl, '2026-12-15'), hn = meetingHazards(cl, '2026-12-22');
  check('meeting day 15.12: closures of 15.12, 14.12 and 09.12 are this week, 08.12 belongs to the previous meeting', hc.total.closedThisWeek === 3 && hc.closedThisWeek.map((x) => x.id).join() === '11,12,14', hc.closedThisWeek);
  check('the next meeting (22.12) starts the day after: nothing counted twice', hn.total.closedThisWeek === 0, hn.total);
  // the two windows are one day apart by decision (13/10/2026 and 15/12/2026): each day is counted once in each of them
  const sameDay = [row(15, '2026-12-08', 'מעצבים', 'גבוהה', null, 'סגור', '2026-12-08')];
  const s8 = meetingHazards(sameDay, '2026-12-08').total, s15 = meetingHazards(sameDay, '2026-12-15').total;
  check('opened and closed on a meeting day: closed at that meeting, new at the next, once in each', s8.closedThisWeek === 1 && s8.newThisWeek === 0 && s15.closedThisWeek === 0 && s15.newThisWeek === 1 && s15.newClosed === 1, [s8, s15]);
  check('the month and the month before', h.month.month === '2026-09' && h.month.openedThisMonth === 7 && h.month.prevMonth === '2026-08' && h.month.openedPrevMonth === 0, h.month);
  // committee metrics (upgrade review 26): late, closed on time, days to close
  check('late per department = open with a target before the meeting (as pastDue)', by('חומר גלם').late === 1 && by('תוצג').late === 1 && by('ייצור טוגנים').late === 0 && h.total.late === h.summary.pastDue, [by('חומר גלם'), h.total]);
  check('closed on time: closing date on or before the target, out of the closed with one', by('ייצור טוגנים').closedOnTime === 1 && by('ייצור טוגנים').closedWithDue === 1 && by('חומר גלם').closedOnTime === 0 && by('חומר גלם').closedWithDue === 2 && h.total.closedOnTime === 1 && h.total.closedWithDue === 3, [by('חומר גלם'), h.total]);
  check('days to close: mean from tour date to closing date, rounded (2, 11 and 6 = 6)', by('ייצור טוגנים').avgDaysToClose === 2 && by('חומר גלם').avgDaysToClose === 9 && h.total.avgDaysToClose === 6, [by('חומר גלם'), h.total]);
  check('a department with nothing closed: no average (null, not 0)', by('מעצבים').avgDaysToClose === null && by('מעצבים').closedWithDue === 0, by('מעצבים'));
  // 01/10/2026 live: a trustee finding routed to "אחזקה" is not one of the five
  // departments, so it is not in the table; the total row must still be the sum
  const outside = meetingHazards(rows.concat([['נ-5', d('2026-09-15'), '', 'אחזקה', '', 'מעקה', 'בינונית', '', '', d('2026-09-18'), 'פתוח', null, '']]), '2026-09-20');
  check('total row = sum of the departments, a row outside them does not change it', outside.total.late === outside.byDept.reduce((a, x) => a + x.late, 0) && outside.total.late === 2 && outside.total.closedWithDue === 3, outside.total);
  check('"אחר" row for rows outside the five: named, counted, with its own metrics', outside.other && outside.other.dept === 'אחר (אחזקה)' && outside.other.total === 1 && outside.other.open === 1 && outside.other.late === 1 && outside.total.total === 8, outside.other);
  check('no rows outside the five: no "אחר" row', h.other === null, h.other);
  // 16/12/2026 (retro, the checker and the challenger): the summary counts the five departments only, like the total row
  check('summary.openNow, pastDue, severity and month count the five only (outside row: not in them)', outside.summary.openNow === h.summary.openNow && outside.summary.pastDue === h.summary.pastDue && JSON.stringify(outside.summary.bySeverity) === JSON.stringify(h.summary.bySeverity) && outside.summary.openNow === outside.total.open && outside.month.openedThisMonth === h.month.openedThisMonth && outside.openedThisWeek.length === h.openedThisWeek.length, [outside.summary, h.summary, outside.total.open]);
  const closedOutside = meetingHazards(rows.concat([['נ-6', d('2026-09-10'), '', 'אחזקה', '', 'x', 'בינונית', '', '', '', 'סגור', d('2026-09-18'), '']]), '2026-09-20');
  check('a closed row outside the five is not in closedThisWeek or closedThisMonth either', closedOutside.closedThisWeek.length === h.closedThisWeek.length && closedOutside.month.closedThisMonth === h.month.closedThisMonth, [closedOutside.closedThisWeek.length, h.closedThisWeek.length]);
  // an open row that carries a closing date is not "closed this week"
  const openWithDate = meetingHazards(rows.concat([['נ-7', d('2026-09-10'), '', 'ייצור טוגנים', '', 'x', 'בינונית', '', '', '', 'פתוח', d('2026-09-18'), '']]), '2026-09-20');
  check('an open row with a closing date in the week is not counted as closed this week', openWithDate.total.closedThisWeek === h.total.closedThisWeek && openWithDate.closedThisWeek.length === h.closedThisWeek.length, [openWithDate.total.closedThisWeek, h.total.closedThisWeek]);
  check('an open row with a closing date in the month is not counted in closedThisMonth either', openWithDate.month.closedThisMonth === h.month.closedThisMonth && openWithDate.month.closedPrevMonth === h.month.closedPrevMonth, [openWithDate.month, h.month]);
  const none = meetingHazards([], '2026-09-22');
  check('nothing at all: no department stands out', none.standout.open === null && none.total.total === 0);

  console.log('\n3. accidents');
  const inc = [
    { id: 'a', dt: '2025-03-05T08:00:00Z', l: 'אחזקה', reported: false, r: 'מהות הפגיעה: פגיעת עין. איבר: עין' },
    { id: 'b', dt: '2026-01-21T05:00:00Z', l: 'החלפת סכינים', dept: 'ייצור טוגנים', reported: false, r: 'מהות הפגיעה: חתך באצבע' },
    { id: 'c', dt: '2026-07-26T00:00:00+03:00', l: 'מחלקת ייצור טוגנים', dept: 'אחזקה', reported: true, r: '' , d: 'כוויה משמן' },
    { id: 'e', dt: '2026-08-31T22:30:00Z', l: 'בדרך הביתה', dept: 'מעוצבים', reported: true, r: 'מהות הפגיעה: מעיכת אגודל יד ימין. איבר: אגודל' },
    { id: 'f', dt: '2024-06-01T09:00:00Z', l: 'מטוגנים', reported: null },
    { id: 'late', dt: '2026-09-25T09:00:00Z', l: 'x', reported: true },
  ];
  const a = meetingAccidents(inc, '2026-09-22');
  check('the meeting year only, not after the meeting date', a.year === 2026 && a.summary.total === 3, a.summary);
  check('reported / not reported (unknown counts in neither)', a.summary.reported === 2 && a.summary.notReported === 1, a.summary);
  check('on site / off site ("בדרך", "מחוץ למפעל")', a.summary.offSite === 1 && a.summary.onSite === 2 && offSite('מחוץ למפעל') && !offSite('במפעל'), a.summary);
  check('by month Jan..Sep, labels like the JSON ("ינו-26")', a.byMonth.length === 9 && a.byMonth[0].month === 'ינו-26' && a.byMonth[0].count === 1 && a.byMonth[8].count === 1 && a.byMonth[7].count === 0, a.byMonth);
  check('the two years before', a.byYear['2024'] === 1 && a.byYear['2025'] === 1, a.byYear);
  check('the last accident in Israeli time (22:30 UTC on 31.08 = 01.09), its injury, location, reported', a.lastAccident.date === '2026-09-01' && a.lastAccident.shortDescription === 'מעיכת אגודל יד ימין' && a.lastAccident.location === 'בדרך הביתה' && a.lastAccident.reported === true, a.lastAccident);
  check('days since: computed (01.09 to 22.09 = 21, as the slide said)', a.daysSinceLastAccident === 21, a.daysSinceLastAccident);
  check('last year, the same stretch (01/01 to 22/09): 05/03/2025 counts', a.lastYearToDate === 1, a.lastYearToDate);
  check('last year after the meeting day and month does not count', meetingAccidents([{ id: 'x', dt: '2025-09-23T09:00:00Z', l: 'x' }], '2026-09-22').lastYearToDate === 0);

  console.log('\n3b. trustee participation');
  const T = [{ n: 'א' }, { n: 'ב', active: true }, { n: 'ג' }, { n: 'ד' }, { n: 'ה', active: false }];
  const R = [{ u: 'א', d: '2026-09-02' }, { u: 'א', d: '2026-09-10' }, { u: 'ב', ts: '2026-09-05T08:00:00Z' }, { u: 'ג', d: '2026-08-31' }, { u: 'שימי', d: '2026-09-12', ok: true }, { u: 'ה', d: '2026-09-12' }];
  const tp = meetingTrustees(T, R, '2026-09-22');
  check('active trustees only, each reporter once, the meeting month only, not a manager closing from the mail link', tp.active === 4 && tp.reported === 2 && tp.month === '2026-09', tp);
  check('half of them is green', tp.level === 'ok', tp.level);
  check('under half amber, none red, no trustees red', participationLevel(8, 3) === 'warn' && participationLevel(8, 0) === 'bad' && participationLevel(0, 0) === 'bad' && participationLevel(8, 4) === 'ok');
  check('numbers only: no names in the reply', !JSON.stringify(tp).includes('א'), tp);
  // 23/11/2026: an environmental event in inc (the 2025 ammonia leak) is not a work accident: 2025 on slide 2 went 13 to 14.
  const env = meetingAccidents([{ id: 'w', dt: '2025-03-01T09:00:00Z', l: 'x', ty: '\u05ea\u05d0\u05d5\u05e0\u05d4 \u05e2\u05dd \u05e4\u05e6\u05d9\u05e2\u05d4' }, { id: 'nh3', dt: '2025-01-30T19:20:00Z', l: 'x', ty: '\u05d0\u05d9\u05e8\u05d5\u05e2 \u05e1\u05d1\u05d9\u05d1\u05ea\u05d9' }, { id: 'nm', dt: '2026-09-01T09:00:00Z', l: 'x', ty: 'Near Miss' }], '2026-09-22');
  check('an environmental event or a near miss is not counted as a work accident', env.byYear[2025] === 1 && env.summary.total === 0 && env.lastAccident.date === '2025-03-01', env);
  check('no accidents: nulls, no crash', meetingAccidents([], '2026-09-22').lastAccident === null);

  console.log('\n4. the endpoint');
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec' };
  globalThis.fetch = async (url) => {
    const u = String(url);
    const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith(SB + '/auth/v1/user')) return json({ id: 'a', is_anonymous: true });
    if (u.startsWith(SB + '/rest/v1/tour_hazards')) return json([{ id: 'h1', n: 1, d: '2026-09-17', tour_no: 1, dept: 'תוצג', descr: 'x', s: 'פתוח' }]);
    if (u.startsWith(SB + '/rest/v1/trustee_reports')) return json([]);
    if (u.startsWith(SB + '/rest/v1/inc')) return json(inc);
    if (u.startsWith(SB + '/rest/v1/tasks')) return json([]);
    if (u.startsWith(SB + '/rest/v1/trustees')) return json([{ n: 'א' }, { n: 'ב' }]);
    return json({}, 599);
  };
  const req = (h, b) => new Request('https://tapugan-safety.pages.dev/api/meeting-data', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h), body: JSON.stringify(b || {}) });
  let r = await onRequest({ request: req({ authorization: 'Bearer anon' }, {}), env: ENV });
  check('anonymous: refused', r.status === 401 || r.status === 403, r.status);
  r = await onRequest({ request: req({ 'x-notify-secret': 'nsec' }, { ref: '2026-09-22' }), env: ENV });
  let j = await r.json();
  check('with the server secret: the data for that meeting date', j.ok && j.ref === '2026-09-22' && j.hazards.week.start === '2026-09-15' && j.hazards.week.end === '2026-09-21' && j.hazards.total.newThisWeek === 1 && j.accidents.daysSinceLastAccident === 21 && j.trustees.active === 2 && j.trustees.reported === 0, j);
  r = await onRequest({ request: req({ 'x-notify-secret': 'nsec' }, { ref: '22/09/2026' }), env: ENV });
  j = await r.json();
  check('a malformed date: today (Israel)', j.ok && /^\d{4}-\d{2}-\d{2}$/.test(j.ref) && j.ref !== '22/09/2026', j.ref);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });

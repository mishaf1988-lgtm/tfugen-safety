// The weekly summary mail (upgrade review 11; Michael, 30/09/2026: "yes,
// Sunday 07:00"). What goes in (overdue by responsible party, target within a
// week, no target, open trustee findings, the committee block), that the mail
// reads as Michael reads dates, that pg_cron's call sends it once to the
// connected account and a second call the same day is skipped, and that a
// missing permission or a refusing Outlook is reported, not swallowed.
import { planLateLine, planLate, pendingActionsLine } from './_build/weekly-digest.mjs';
import { attachQuotes, quoteKey, contactOf, vendorOf, QUOTE_WAIT_DAYS, QUOTE_HREF_MAX } from './_build/weekly-digest.mjs';
import fsR from 'node:fs';
import { onRequest, digestOf, digestHtml, digestSubject, expiringOf, recurringOf, neverOf, plusMonths, REC_SRC, STATE_KEY, T, EXP_SHOW, talkLine, latestTalk, uploadLine, logText, UPLOAD_STALE_DAYS, nevoLine, NEVO_STALE_DAYS, assistantLine, assistantQueue, agentsLine, AGENT_PERIODS, mailFilingLine, MF_STALE_DAYS, validityLine, VD_STALE_DAYS, statusBlock, eqiFailLine, markNoTask, NO_TASK_DAYS, heightOf, heightSplit, empKnown, heightHtml, heightSubject, trHeight } from './_build/weekly-digest.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs', TRUSTEE_NOTIFY_SECRET: 'nsec' };
const DAY = 86400000;
const d = (x) => ({ date: x });
const TODAY = '2026-10-04'; // a Sunday
// The clock is frozen at TODAY (15/10/2026: the fixtures are dated from TODAY, and a hazard due 'plus(10)' =
// 14/10 turned overdue on the real 15/10, so 'overdue 2' failed on every PR that day). Same on every run.
{ const REAL = Date, FROZEN = REAL.parse(TODAY + 'T12:00:00Z');
  globalThis.Date = class extends REAL { constructor(...a) { if (a.length === 0) super(FROZEN); else super(...a); } static now() { return FROZEN; } }; }
const fdNow = () => new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Jerusalem' });
const DAYMS = 86400000;
const fdAgo = (n) => new Date(Date.now() - n * DAYMS).toLocaleDateString('en-GB', { timeZone: 'Asia/Jerusalem' });
const NOW = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const plus = (n, from) => new Date(Date.parse((from || TODAY) + 'T12:00:00Z') + n * DAY).toISOString().substring(0, 10);
// Register rows, columns A..M as buildRegister writes them.
const ROWS = [
  [31, d(plus(-40)), 6, 'חומר גלם', 'מתקן', 'מתקן ארגונומי', 'בינונית', 'אחזקה', 'לייצר', d(plus(-20)), 'בטיפול', null, 'דיווח ממונה'],
  [33, d(plus(-30)), 8, 'חומר גלם', 'רצפות', 'רצפות שבורות', 'גבוהה', 'הנדסה', 'לתקן', d(plus(-3)), 'בטיפול', null, 'דיווח ממונה'],
  [34, d(plus(-30)), 8, 'חומר גלם', 'לוח', 'לוח חשמל', 'גבוהה', 'חשמל', 'לסגור', d(plus(-50)), 'סגור', d(plus(-10)), 'דיווח ממונה'],
  [35, d(plus(-14)), 9, 'מעצבים', 'כניסה', 'ג\'ריקן פתוח', 'נמוכה', 'אחזקה', 'לסגור', d(plus(-10)), 'פתוח', null, 'דיווח ממונה'],
  [36, d(plus(-7)), 10, 'מעצבים', 'מעבר', 'מעבר חסום', 'בינונית', 'מנהל המחלקה', 'לפנות', d(plus(3)), 'פתוח', null, 'דיווח ממונה'],
  [37, d(plus(-7)), 10, 'תוצג', 'מדף', 'מדף רופף', 'בינונית', 'אחזקה', 'לחזק', d(TODAY), 'פתוח', null, 'דיווח ממונה'],
  [38, d(plus(-7)), 10, 'תוצג', 'דלת', 'דלת חירום', 'גבוהה', 'הנדסה', 'לשחרר', d(plus(10)), 'פתוח', null, 'דיווח ממונה'],
  [39, d(plus(-2)), 11, 'מעבדות', 'מקרר', 'מקרר', 'נמוכה', 'מנהל המחלקה', '', null, 'פתוח', null, 'דיווח ממונה'],
  ['נ-1', d(plus(-12)), 8, 'חומר גלם', 'רחבה', 'פנס שבור', 'בינונית', 'מנהל המחלקה + חשמל', 'להחליף (סיור נאמן: מוסא)', d(plus(-9)), 'פתוח', null, 'דיווח נאמן: מוסא'],
  ['נ-2', d(plus(-5)), 8, 'תוצג', 'מחסן', 'ארגז חוסם', 'בינונית', 'מנהל המחלקה', '(סיור נאמן: דוד)', d(plus(-2)), 'סגור', d(plus(-1)), 'דיווח נאמן: דוד'],
];

(async () => {
  console.log('\n1. what goes in');
  const g = digestOf(ROWS, TODAY);
  check('open = everything not סגור (8 of 10)', g.open === 8, g.open);
  check('overdue: 4 rows in 3 groups, the party with the longest delay first, then by delay', g.overdueCount === 4 && g.overdue.map((x) => x.resp).join('|') === 'אחזקה|מנהל המחלקה + חשמל|הנדסה'
    && g.overdue[0].items.map((x) => x.n + ':' + x.days).join() === '31:20,35:10', g.overdue.map((x) => [x.resp, x.items.map((y) => y.n + ':' + y.days)]));
  check('target within 7 days, today included, nearest first; 10 days out is not', g.soon.map((x) => x.n + ':' + x.days).join() === '37:0,36:-3', g.soon.map((x) => x.n));
  check('no target: the one row without a date', g.noDue.map((x) => x.n).join() === '39', g.noDue);
  check('open trustee findings: נ-1 (12 days), the closed נ-2 not', g.trustee.length === 1 && g.trustee[0].n === 'נ-1' && g.trustee[0].age === 12, g.trustee);
  check('three topics: highest severity first, the most overdue among equals', g.topics.map((x) => x.n).join() === '33,38,31', g.topics.map((x) => [x.n, x.sev, x.days]));
  const e = digestOf([], TODAY);
  check('nothing open: empty lists, no crash', e.open === 0 && !e.overdue.length && !e.topics.length);

  console.log('\n2. the mail');
  const meta = { meeting: '2026-10-06', deckAt: '2026-09-25T05:00:00Z', watchOpen: ['מצגת הוועדה: לא התעדכן'] };
  const h = digestHtml(g, TODAY, meta);
  check('rtl, the title with the date DD/MM/YYYY, the total', /dir="rtl"/.test(h) && h.includes(T.title + ' 04/10/2026') && h.includes(T.total.replace('"', '&quot;') + '8'), h.substring(0, 200));
  check('a group heading per responsible party with its count, the delay in red', h.includes('אחזקה (2)') && h.includes('עבר היעד ב-20 ימים') && /color:#b91c1c[^>]*>עבר היעד ב-10 ימים/.test(h));
  check('the near targets say "today" / "in 3 days"', h.includes('>היום<') && h.includes('בעוד 3 ימים'));
  check('trustee findings: the report date and how long open', h.includes('פתוח 12 ימים') && h.includes(T.trustee + ' (1)'));
  { const ts = h.substring(h.indexOf(T.trustee + ' (1)')), row = ts.substring(0, ts.indexOf('</table>'));
    check('01/11/2026: the "reported" column shows the report date (22/09), not the target (25/09)', row.includes(plus(-12).split('-').reverse().join('/')) && !row.includes(plus(-9).split('-').reverse().join('/')), row.substring(0, 600)); }
  check('the committee block: meeting date, the deck older than a week in red, the open sync problem, 3 topics', h.includes(T.meeting + '06/10/2026') && /color:#b91c1c[^>]*>המצגת עודכנה לאחרונה: 25\/09\/2026 08:00 \(לפני יותר משבוע\)/.test(h)
    && h.includes(T.sync + 'מצגת הוועדה: לא התעדכן') && (h.match(/<li>/g) || []).length === 3 && /<li>33 - חומר גלם - רצפות שבורות \(גבוהה\), <span[^>]*>עבר היעד ב-3 ימים/.test(h), h.substring(h.indexOf(T.committee), h.indexOf(T.committee) + 700));
  const h2 = digestHtml(e, TODAY, { meeting: '2026-10-06', deckAt: '', watchOpen: [] });
  check('nothing open, deck never written: "אין" in every section, the deck line in red', (h2.match(/>אין</g) || []).length >= 5 && /color:#b91c1c[^>]*>המצגת לא עודכנה מעולם/.test(h2));
  check('a fresh deck: not red', !/color:#b91c1c[^>]*>המצגת עודכנה/.test(digestHtml(e, TODAY, { meeting: '2026-10-06', deckAt: '2026-10-03T05:00:00Z', watchOpen: [] })));
  check('the link to the app, and the text escaped', h.includes('href="https://tapugan-safety.pages.dev"') && h.includes('ג&#39;ריקן') === false && h.includes("ג'ריקן"));
  check('keyboard characters only', !/[—–־«»“”…•→←]/.test(h + h2 + digestSubject(g, TODAY)), (h + h2).match(/[—–־«»“”…•→←]/));
  const h3 = digestHtml(e, TODAY, { meeting: '2026-10-06', deckAt: '', watchOpen: [], emptyRegs: ['בדיקות שמיעה', 'חומרים מסוכנים'] });
  check('empty statutory registers: one red line near the top, the names, why it matters', /color:#b91c1c;font-weight:bold">מרשמי חובה ריקים: בדיקות שמיעה, חומרים מסוכנים\. אין מהם אף התראת תפוגה/.test(h3)
    && h3.indexOf('מרשמי חובה ריקים') < h3.indexOf(T.overdue), h3.substring(0, 500));
  check('no empty register: no such line', !h.includes('מרשמי חובה ריקים') && !h2.includes('מרשמי חובה ריקים'));
  check('the subject carries the counts', digestSubject(g, TODAY) === 'Tapugan Safety: סיכום שבועי 04/10/2026 - 4 באיחור, 2 יעד קרוב, 1 ליקויי נאמנים', digestSubject(g, TODAY));

  console.log('\n2b. expiries (02/10/2026): expired or within 30 days, from the tables the app scans');
  const X = expiringOf([
    ['מסמך', ['n'], ['o'], [{ id: 'd1', n: 'סוד Azure', o: 'מיכאל', e: plus(10) }, { id: 'd2', n: 'ישן', o: '', e: plus(-3) }]],
    ['הדרכה', ['n'], ['w'], [{ id: 't1', n: 'גובה', w: 'דוד', e: plus(30) }, { id: 't2', n: 'רחוק', w: 'דוד', e: plus(31) }]],
    ['קבלן', ['n'], ['c'], [{ id: 'c1', n: 'ריק', c: 'x', e: '' }, { id: 'c2', n: 'טקסט', c: 'x', e: '15/10/2026' }, { id: 'c3', n: 'בלי', c: 'x', e: null }]],
    ['בדיקת ציוד', ['n', 'code'], ['vendor', 'loc'], [{ id: 'q1', n: '', code: 'FL-07', vendor: null, loc: 'מחסן', e: TODAY }]],
  ], TODAY);
  check('expired, today, within 30 days in; 31 days, empty, non-ISO and null out; the earliest first', X.map((x) => x.name + ':' + x.days).join() === 'ישן:-3,FL-07:0,סוד Azure:10,גובה:30', X);
  check('name and owner fall back to the next column (code, loc), as _expCollect does', X[1].name === 'FL-07' && X[1].owner === 'מחסן' && X[1].label === 'בדיקת ציוד', X[1]);
  const hx = digestHtml(g, TODAY, { meeting: '2026-10-06', deckAt: '', watchOpen: [], emptyRegs: [], expiring: X, expFail: [] });
  check('the mail: a section with the count, above the overdue hazards', hx.includes(T.exp + ' (4)') && hx.indexOf(T.exp) < hx.indexOf(T.overdue), hx.substring(0, 300));
  check('the row reads as Michael reads it: DD/MM/YYYY, "פג לפני 3 ימים" in red, "בעוד 10 ימים"', hx.includes('01/10/2026') && /color:#b91c1c;font-weight:bold">פג לפני 3 ימים/.test(hx) && hx.includes('בעוד 10 ימים') && hx.includes('>היום<'), hx);
  // BACKLOG 12.9 (09/10/2026): expired over 30 days and no open task = "בלי משימה"
  const NT = () => expiringOf([['בדיקת ציוד', ['n'], ['vendor'], [{ id: 'e67', n: 'מלגזה', e: plus(-95) }, { id: 'e37', n: 'במה', e: plus(-95) }, { id: 'e1', n: 'סולם', e: plus(-31) }, { id: 'e2', n: 'מנוף', e: plus(-NO_TASK_DAYS) }], undefined, 'equip_inspections']], TODAY);
  const nt = markNoTask(NT(), [{ source_table: 'equip_inspections', source_id: 'e37', status: 'פתוח' }, { source_table: 'equip_inspections', source_id: 'e1', status: 'הושלם' }, { source_table: 'docs', source_id: 'e67', status: 'פתוח' }]);
  const ntOf = (l) => l.filter((x) => x.noTask).map((x) => x.id).sort().join();
  check('no task: 95 days with no task, 31 days with only a done task; an open task, another table task id, and exactly 30 days do not count', ntOf(nt) === 'e1,e67', nt);
  check('a task for a permit condition (31/12/2026) does not count as handling the expired permit', ntOf(markNoTask(NT(), [{ source_table: 'docs', source_id: 'e67', status: '\u05e4\u05ea\u05d5\u05d7', title: '\u05ea\u05e0\u05d0\u05d9 3 A' }])) === ntOf(markNoTask(NT(), [])), ntOf(markNoTask(NT(), [])));
  check('tasks not read (null): no mark at all, never a false "no task"', ntOf(markNoTask(NT(), null)) === '', markNoTask(NT(), null));
  const hnt = digestHtml(g, TODAY, { meeting: '2026-10-06', deckAt: '', watchOpen: [], emptyRegs: [], expiring: nt, expFail: [] });
  check('the mail: "בלי משימה" in red under the expiry date, once per such row', (hnt.match(/color:#b91c1c;font-weight:bold">בלי משימה</g) || []).length === 2, hnt.length);
  const many = Array.from({ length: EXP_SHOW + 5 }, (_, i) => ({ id: 'm' + i, n: 'מסמך ' + i, o: '', e: plus(-1) }));
  const hm = digestHtml(g, TODAY, { meeting: '2026-10-06', expiring: expiringOf([['מסמך', ['n'], ['o'], many]], TODAY), expFail: ['קבלן'] });
  check('more than ' + EXP_SHOW + ' rows: the first ' + EXP_SHOW + ' and "ועוד 5"; a table not read is named', (hm.match(/מסמך \d+/g) || []).length === EXP_SHOW && hm.includes('ועוד 5') && hm.includes(T.expFail + 'קבלן'), hm.length);
  const h0 = digestHtml(g, TODAY, { meeting: '2026-10-06', expiring: [], expFail: [] });
  check('nothing expiring: the section says אין', new RegExp(T.exp.replace(/[()]/g, '\\$&') + ' \\(0\\)</h3><p style="color:#555">אין').test(h0), h0.substring(0, 400));

  console.log('\n2b2. quote request (08/10/2026): one mail per supplier, no tracking code, the stage from server_state.quote_track');
  const QL = () => expiringOf([
    ['בדיקת ציוד', ['n', 'code'], ['vendor', 'loc'], [
      { id: 'abc123', n: 'מדחס 3', vendor: 'דוד בן-כליפא (בודק 207)', serial_number: 'SN-9', report_number: '400/1', loc: 'חדר מדחסים', e: plus(-5) },
      { id: 'abc124', n: 'מדחס 4', vendor: 'דוד בן-כליפא', serial_number: 'SN-10', loc: 'חדר מדחסים', e: plus(3) },
      { id: 'q9', n: 'מלגזה', vendor: null, e: plus(-1) }], 'equip_inspections'],
    ['מסמך', ['n'], ['o'], [
      { id: 'xl1008-d10', n: 'טופס 9א', o: 'מיכאל', nt: 'תדירות: חצי-שנתי. ספק: אלפיין סיסטמס מיגון אש. יובא', e: plus(3) },
      { id: 'xl1008-d54', n: 'רישיון ייצור מזון', o: 'מיכאל', nt: 'גורם מאשר: משרד הבריאות.', e: plus(-9) }], 'docs'],
    ['הדרכה', ['n'], ['w'], [{ id: 't1', n: 'גובה', w: 'דוד', e: plus(2) }], 'tr'],
  ], TODAY);
  const CT = [['בן כליפא', 'vendor3@example.com'], ['אלפיין', 'vendor2@example.com'], ['כליפא', 'short@x.com'], ['ריק', 'not-an-email']];
  const Q = attachQuotes(QL(), CT, {}, TODAY);
  const qby = (n) => Q.find((x) => x.name === n);
  const qm3 = qby('מדחס 3'), qm4 = qby('מדחס 4'), qf9 = qby('טופס 9א'), qfl = qby('מלגזה');
  check('the key (for the Routine, not in the mail): table code, id, expiry; training and a document with no supplier get none', qm3.quote.key === 'Q-eq-abc123-' + plus(-5).substring(2).replace(/-/g, '') && qf9.quote.key.startsWith('Q-dc-xl1008-d10-') && !qby('גובה').quote && !qby('רישיון ייצור מזון').quote);
  check('an id with other characters gets no key', quoteKey('docs', 'a b', TODAY) === '' && quoteKey('tr', 't1', TODAY) === '' && quoteKey('docs', 'x1', '') === '');
  check('supplier: the vendor column for equipment, "ספק: X." in the note for a document', vendorOf('equip_inspections', { vendor: 'גיל לקס' }) === 'גיל לקס' && vendorOf('docs', { nt: 'תדירות: שנתי. ספק: יהודה נייקרוג. יובא' }) === 'יהודה נייקרוג' && vendorOf('docs', { nt: 'בלי' }) === '');
  check('the address: the longest name inside the vendor, dashes and brackets ignored; a qbad or empty name never', qm3.quote.email === 'vendor3@example.com' && qf9.quote.email === 'vendor2@example.com' && contactOf('ריק בע"מ', CT) === '' && contactOf('', CT) === '' && contactOf('גיל לקס', [['', 'any@x.com'], ['גל', 'g@x.com']]) === '');
  check('one mail per supplier (Michael, 08/10/2026): both compressors of Ben-Kalifa share one link, n = 2; other suppliers alone', qm3.quote.href === qm4.quote.href && qm3.quote.n === 2 && qf9.quote.n === 1 && qf9.quote.href !== qm3.quote.href, [qm3.quote.n, qf9.quote.n]);
  const qdec = decodeURIComponent(qm3.quote.href.replace(/^mailto:[^?]*\?/, '').replace(/&body=/, '\n'));
  check('the mail: to the supplier, a plain subject, both items numbered with serial, last report, location and expiry DD/MM/YYYY', qm3.quote.href.startsWith('mailto:vendor3@example.com?subject=') && qdec.startsWith('subject=בקשת הצעת מחיר - תעשיות תפוגן\n') && qdec.includes('לפריטים הבאים:') && qdec.includes('1. מדחס 3 (מספר סידורי SN-9, דוח קודם 400/1, מיקום חדר מדחסים, תוקף נוכחי ' + plus(-5).split('-').reverse().join('/') + ')') && qdec.includes('2. מדחס 4 (מספר סידורי SN-10'), qdec);
  const qall = Q.filter((x) => x.quote).map((x) => decodeURIComponent(x.quote.href)).join('\n');
  check('no tracking code anywhere in a mail to a supplier (Michael, 08/10/2026)', !/TS-|Q-eq|Q-dc|\[|\]/.test(qall), qall.match(/TS-|Q-eq|Q-dc/));
  check('a single item: its name in the subject, no numbering', decodeURIComponent(qf9.quote.href).includes('subject=בקשת הצעת מחיר - תעשיות תפוגן: טופס 9א') && !decodeURIComponent(qf9.quote.href).includes('1. '));
  check('the mail text is keyboard characters only (sent to a person)', !/[—–־«»“”…•→←]/.test(qall), qall.match(/[—–־«»“”…•→←]/));
  const longList = Array.from({ length: 30 }, (_, i) => ({ id: 'L' + i, n: 'אביזר הרמה מורכב על מלגזה מספר ' + i + ' עם שם ארוך מאוד שממשיך וממשיך הלאה עד הסוף', vendor: "ג'ורג' פריד מהנדסים", serial_number: 'SER-' + i, e: plus(-2) }));
  { const R2 = [{ id: 'k1', n: 'מאריך קלשונים', vendor: 'ג׳ורג׳ פריד', s: 'פסול', e: plus(-3) }, { id: 'k2', n: 'מלגזה ישנה', vendor: 'ג׳ורג׳ פריד', s: 'לא רלוונטי', e: plus(-3) }, { id: 'k3', n: 'עגורן', vendor: 'ג׳ורג׳ פריד', s: 'כשיר לעבודה', e: plus(5) }];
    const L2 = attachQuotes(expiringOf([['בדיקת ציוד', ['n'], ['vendor'], R2, 'equip_inspections', 'equip_inspections']], TODAY), CT, {}, TODAY);
    check('01/11/2026: "לא רלוונטי" is not listed; a failed item reads "לא כשיר, להחלפה" and gets no inspection quote', L2.length === 2 && !L2.some((x) => x.name === 'מלגזה ישנה')
      && L2[0].name === 'מאריך קלשונים' && L2[0].fail && L2[0].owner === 'לא כשיר, להחלפה' && !L2[0].quote && L2[1].quote, L2.map((x) => [x.name, x.owner, !!x.quote])); }
  const QM2 = attachQuotes(expiringOf([["בדיקת ציוד", ["n"], ["vendor"], longList, "equip_inspections"]], TODAY), CT, {}, TODAY);
  const qhrefs = [...new Set(QM2.map((x) => x.quote.href))];
  check('a long supplier list is split: every link under ' + QUOTE_HREF_MAX + ' characters, every item in exactly one mail, long names cut', qhrefs.length > 1 && qhrefs.every((h) => h.length <= QUOTE_HREF_MAX) && QM2.reduce((a, x) => a + 1 / x.quote.n, 0) > qhrefs.length - 0.01 && decodeURIComponent(qhrefs[0]).includes('...'), qhrefs.map((h) => h.length));
  const qhq = digestHtml(g, TODAY, { meeting: '2026-10-06', expiring: Q, expFail: [] });
  const sec = (h) => h.indexOf('בקשות הצעת מחיר לפי נותן שירות') >= 0 ? h.substring(h.indexOf('בקשות הצעת מחיר לפי נותן שירות')) : '';
  const qs = sec(qhq);
  check('a table per service provider (Michael, 08/10/2026), after the expiries: 3 providers, Ben-Kalifa first (overdue), both compressors in its row, one link each', qs.startsWith('בקשות הצעת מחיר לפי נותן שירות (3)') && qhq.indexOf('בקשות הצעת מחיר לפי נותן שירות') > qhq.indexOf(T.exp) && (qs.match(/>בקש הצעת מחיר<\/a>/g) || []).length === 3 && qs.indexOf('דוד בן-כליפא') < qs.indexOf('אלפיין') && /מדחס 3[^<]*<span[^>]*>[^<]*<\/span><br>מדחס 4/.test(qs) && qs.includes('vendor3@example.com'), qs.substring(0, 1500));
  check('the expiry table itself has no quote column any more, and the license and training are not in the provider table', !qhq.substring(0, qhq.indexOf('בקשות הצעת מחיר לפי נותן שירות')).includes('>הצעת מחיר</th>') && !qs.includes('רישיון ייצור מזון') && !qs.includes('גובה'));
  check('no address known: the provider row says so, and its link opens with an empty "to"', qfl.quote.href.startsWith('mailto:?subject=') && qs.includes('ספק לא ידוע') && qs.includes('אין מייל ספק'));
  const qk1 = qm3.quote.key, qk2 = qf9.quote.key;
  const QTR = {}; QTR[qk1] = { stage: 'order', sent: plus(-20), quote: plus(-12), order: plus(-6), planned: plus(9) }; QTR[qk2] = { stage: 'sent', sent: plus(-QUOTE_WAIT_DAYS - 1) };
  const QS2 = attachQuotes(QL(), CT, QTR, TODAY);
  const qhs = digestHtml(g, TODAY, { meeting: '2026-10-06', expiring: QS2, expFail: [] });
  const qfdd = (d) => d.split('-').reverse().join('/');
  check('tracked: the item shows its stage, with its date and the planned date, in the provider table', sec(qhs).includes('נשלחה הזמנה ' + qfdd(plus(-6)) + ', מתוכנן ' + qfdd(plus(9))), qhs.substring(qhs.indexOf(T.exp), qhs.indexOf(T.exp) + 1500));
  check('a tracked item leaves its supplier mail: the other compressor alone (n = 1)', QS2.find((x) => x.name === 'מדחס 4').quote.n === 1);
  check('a request with no answer for ' + QUOTE_WAIT_DAYS + '+ days says so', qhs.includes('נשלחה בקשה ' + qfdd(plus(-QUOTE_WAIT_DAYS - 1))) && qhs.includes('אין תשובה ' + (QUOTE_WAIT_DAYS + 1) + ' ימים'));
  const qbad = {}; qbad[qk1] = { stage: 'whatever' }; qbad[qk2] = 'x';
  check('a stage that is not sent/quote/order (or not an object) is ignored: the link stays', attachQuotes(QL(), CT, qbad, TODAY).filter((x) => x.quote && !x.quote.st).length === 4 && attachQuotes(QL(), CT, null, TODAY).length === 6);
  check('a list with no quote rows: no provider table', !hx.includes('בקשות הצעת מחיר לפי נותן שירות'));
  const QA = {}; QA[qk1] = { stage: 'quote', quote: plus(-1) }; QA[QS2.find((x) => x.name === 'מדחס 4').quote.key] = { stage: 'sent', sent: plus(-2) };
  check('a provider with everything already in hand: no link, "בטיפול"', sec(digestHtml(g, TODAY, { meeting: '2026-10-06', expiring: attachQuotes(QL(), CT, QA, TODAY), expFail: [] })).includes('>בטיפול</td>'));

  console.log('\n2c. recurring duties (02/10/2026, BACKLOG 7): 12 months after the last one, as _drlNext/_audNext/_mrNext/_legNext');
  check('plusMonths: 12 months on, 29/02 to 28/02, empty stays empty', plusMonths('2025-10-20', 12) === '2026-10-20' && plusMonths('2024-02-29', 12) === '2025-02-28' && plusMonths(null, 12) === '');
  const R = expiringOf(recurringOf({
    drl: [{ id: 'a', ty: 'פינוי', d: plus(-365 - 10) }, { id: 'b', ty: 'פינוי', d: plus(-300) }, { id: 'c', ty: 'שריפה', d: plus(-360) }, { id: 'x', ty: 'דליפה', d: null }],
    auds: [{ id: 'u1', r: 'מחסן', d: plus(-370), s: 'בוצע' }, { id: 'u2', r: 'מחסן', d: plus(-10), s: 'מתוכנן' }],
    mgmt_reviews: [{ id: 'm1', ts: plus(-400) + 'T09:00:00Z' }, { id: 'm2', ts: plus(-350) + 'T09:00:00Z' }],
    leg: [{ id: 'l1', s: 'חוק ארגון הפיקוח', c: 'עומד', c_date: plus(-366) }, { id: 'l2', s: 'טרם', c_date: null }, { id: 'l3', s: 'חוק עבודת נשים', o: 'משאבי אנוש', c_date: plus(-400) }],
  }), TODAY);
  const nm = R.map((x) => x.label + '/' + x.name).join();
  check('per type the latest counts (פינוי done 300 days ago = not due); a planned audit does not reset the area; any review; per law; never done = no row', nm === 'ביקורת פנים/מחסן,הערכת ציות/חוק ארגון הפיקוח,תרגיל חירום/שריפה,סקירת הנהלה/סקירת הנהלה', R);
  check('the owner column says when it was last done, as on the expiry page', R[1].owner === 'הוערך: ' + plus(-366).split('-').reverse().join('/') + ' (עומד)' && /^אחרונה: \d{2}\/\d{2}\/\d{4}$/.test(R[3].owner), R);
  check('empty registers (live 02/10/2026: drl, mgmt_reviews and leg have 0 rows): no row at all', expiringOf(recurringOf({}), TODAY).length === 0);
  check('never done (live 02/10/2026: mgmt_reviews 0 rows): only the review, only when read and empty', neverOf({ mgmt_reviews: [], drl: [], leg: [] }).join() === 'סקירת הנהלה' && !neverOf({}).length && !neverOf({ mgmt_reviews: [{ id: 'm1', ts: plus(-10) }] }).length);
  const RE = expiringOf(recurringOf({ env: [{ id: 'v1', ty: 'דיגום שפכים חודשי', d: plus(-40) }, { id: 'v2', ty: 'דיגום שפכים שנתי', d: plus(-200) }, { id: 'v3', ty: 'בדיקת פליטות בארובות', d: (+TODAY.substring(0, 4) - 2) + '-06-01' }, { id: 'v4', ty: 'צריכת מים', d: plus(-900) }] }), TODAY);
  check('factory measurements (04/10/2026): monthly sewage 40 days ago is due, stacks two years ago overdue since 31/12 last year, yearly sewage 200 days ago not yet, other types never', RE.map((x) => x.name).sort().join() === ['בדיקת פליטות בארובות', 'דיגום שפכים חודשי'].sort().join() && RE.find((x) => x.name === 'בדיקת פליטות בארובות').e === (+TODAY.substring(0, 4) - 1) + '-12-31', RE);
  // 25/12/2026 (gap 15 of the integration matrix): a risk in the register is due for review 12 months after its last review
  // (as _rskReviewMeta in the app: 365 days), and one that was never reviewed 12 months after it was written down
  const RK = expiringOf(recurringOf({ rsk: [
    { id: 'r1', d: 'נפילה מגובה בעבודה על גג המחסן', a: 'מחסן', last_review: plus(-366), created_at: plus(-900) + 'T08:00:00Z' },
    { id: 'r2', d: 'היפגעות ממלגזה', a: 'רחבה', last_review: plus(-100), created_at: plus(-900) + 'T08:00:00Z' },
    { id: 'r3', d: 'חשיפה לאמוניה', a: null, last_review: null, created_at: plus(-400) + 'T08:00:00Z' },
    { id: 'r4', d: 'רעש', a: 'ייצור', last_review: null, created_at: plus(-20) + 'T08:00:00Z' },
    { id: 'r5', d: 'בלי תאריכים', last_review: null, created_at: null },
    { id: 'r6', d: 'x'.repeat(200), a: 'אחזקה', last_review: plus(-340), created_at: plus(-340) + 'T08:00:00Z' },
  ] }), TODAY);
  check('risk review: overdue by the last review, due soon (340 days), never reviewed and written 400 days ago; reviewed 100 days ago, written 20 days ago and a row with no date are not listed', RK.length === 3 && RK.map((x) => x.name.slice(0, 5)).join() === 'חשיפה,נפילה,xxxxx' && RK.every((x) => x.label === 'סקירת סיכון'), RK);
  check('risk review: the name is the risk and its area, the owner column says when it was last reviewed or that it never was', RK.length === 3 && RK[1].name === 'נפילה מגובה בעבודה על גג המחסן (מחסן)' && RK[1].owner === 'נסקר: ' + plus(-366).split('-').reverse().join('/') && RK[0].name === 'חשיפה לאמוניה' && RK[0].owner === 'לא נסקר מאז שנרשם: ' + plus(-400).split('-').reverse().join('/') && RK[1].e === plusMonths(plus(-366), 12), RK);
  check('risk review: a long description is cut', RK.length === 3 && RK[2].name.length <= 80 && /\.\.\. \(אחזקה\)$/.test(RK[2].name), RK[2].name);
  // security review 25/12/2026 (improvement 5): many risks past their review must not push expired equipment out of the table (EXP_SHOW rows)
  const manyR = (n) => Array.from({ length: n }, (_, i) => ({ id: 'k' + i, d: 'סיכון ' + i, a: 'ייצור', last_review: plus(-400 - i), created_at: plus(-900) + 'T08:00:00Z' }));
  const R5 = expiringOf(recurringOf({ rsk: manyR(5) }), TODAY), R6 = expiringOf(recurringOf({ rsk: manyR(6) }), TODAY), R60 = expiringOf(recurringOf({ rsk: manyR(60) }), TODAY);
  check('risk review: up to 5 risks are a row each', R5.length === 5 && R5.every((x) => x.label === 'סקירת סיכון' && /^סיכון \d/.test(x.name)), R5.length);
  check('risk review: more than 5 are ONE row with the count, the oldest review and its due day', R6.length === 1 && R6[0].name === '6 סיכונים לסקירה' && R6[0].owner === 'הישן ביותר, נסקר: ' + plus(-405).split('-').reverse().join('/') && R6[0].e === plusMonths(plus(-405), 12) && R60.length === 1 && R60[0].name === '60 סיכונים לסקירה', [R6, R60.length]);
  const mix = expiringOf([['ציוד', ['n'], ['o'], Array.from({ length: EXP_SHOW - 1 }, (_, i) => ({ id: 'e' + i, n: 'מלגזה ' + i, o: 'x', e: plus(-3) }))]].concat(recurringOf({ rsk: manyR(60), drl: Array.from({ length: 8 }, (_, i) => ({ id: 'd' + i, ty: 'סוג ' + i, d: plus(-500) })) })), TODAY);
  const shown = mix.slice(0, EXP_SHOW);
  check('risk review: 60 overdue risks take one of the ' + EXP_SHOW + ' rows of the table, and other duties are not merged', mix.filter((x) => x.label === 'סקירת סיכון').length === 1 && mix.filter((x) => x.label === 'תרגיל חירום').length === 8 && mix.filter((x) => x.label === 'ציוד').length === EXP_SHOW - 1 && shown.some((x) => x.label === 'סקירת סיכון'), mix.length);
  check('risk review: an empty register (live 25/12/2026: 0 rows, the survey is a file in the folder) = no row and no "never done" line', expiringOf(recurringOf({ rsk: [] }), TODAY).length === 0 && !neverOf({ rsk: [] }).length);
  check('risk review: the mail reads only columns of the table (schema-live.sql)', (() => { const r = REC_SRC.find((x) => x[1] === 'rsk'); const cols = /create table if not exists public\.rsk \(([^;]*)\);/.exec(fsR.readFileSync(new URL('../../tools/platform/schema-live.sql', import.meta.url), 'utf8'))[1].split(', ').map((c) => c.split(' ')[0]); return !!r && r[2].split(',').every((c) => cols.indexOf(c) >= 0) && r.length === 4; })());
  const hn = digestHtml(e, TODAY, { meeting: '2026-10-06', deckAt: '', watchOpen: [], emptyRegs: [], expiring: [], expFail: [], never: ['סקירת הנהלה'] });
  check('never done: a red line before the expiry block', /<p style="color:#b91c1c;font-weight:bold">לא נרשם במערכת אף פעם: סקירת הנהלה\./.test(hn) && hn.indexOf('לא נרשם במערכת אף פעם') < hn.indexOf(T.exp), hn.substring(0, 600));

  console.log('\n3. the endpoint');
  const HZ = [
    { id: 'h31', n: 31, d: plus(-40, undefined), tour_no: 6, dept: 'חומר גלם', loc: 'מתקן', descr: 'מתקן', sev: 'בינונית', resp: 'אחזקה', due: plus(-20), s: 'בטיפול' },
    // Not yet due on the day the test runs: the endpoint compares with the real today, not TODAY
    // (15/10/2026: due plus(10) from TODAY = 14/10 turned overdue the next day and the counts broke).
    { id: 'h38', n: 38, d: plus(-7, NOW), tour_no: 10, dept: 'תוצג', loc: 'דלת', descr: 'דלת חירום', sev: 'גבוהה', resp: 'הנדסה', due: plus(10, NOW), s: 'פתוח' },
  ];
  const TR = [{ id: 't1', num: 1, u: 'מוסא', t: 3, d: plus(-12), loc: 'חומר גלם · רחבה', ok: false, f: 'פנס שבור', s: 'פתוח', ts: plus(-12) + 'T08:00:00Z' }];
  function world(o) {
    const w = { mails: [], state: Object.assign({}, o.state || {}) };
    globalThis.fetch = async (url, init) => {
      const u = String(url), mth = (init && init.method) || 'GET';
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.startsWith(SB + '/rest/v1/emp?select=n&')) { w.empReads = (w.empReads || 0) + 1; if (w.empReads <= (o.empFail || 0)) return json({ error: 'x' }, 500); }
      if (o.empNames && u.startsWith(SB + '/rest/v1/emp?select=n&')) return json(o.empNames.map((n) => ({ n })));
      if (u.includes('&e=lte.')) { const t = u.slice((SB + '/rest/v1/').length).split('?')[0]; (w.expUrls = w.expUrls || []).push(u); if (o.expFail === t) return json({ error: 'x' }, 500); return json((o.exp || {})[t] || []); }
      const rec = ['drl', 'auds', 'mgmt_reviews', 'leg', 'env', 'rsk'].find((t) => u.startsWith(SB + '/rest/v1/' + t + '?'));
      if (rec) { (w.recUrls = w.recUrls || []).push(u); if (o.recFail === rec) return json({ error: 'x' }, 500); return json((o.rec || {})[rec] || []); }
      if (u.startsWith(SB + '/rest/v1/hzm?select=id,n,file_url')) { w.hzmReads = (w.hzmReads || 0) + 1; if (o.hzmFail) return json({ error: 'x' }, 500); return json(o.hzm || []); } // 25/12/2026: materials with no safety data sheet
      const reg = ['equip_inspections', 'hearing_tests', 'tr', 'hzm'].find((t) => u.startsWith(SB + '/rest/v1/' + t + '?'));
      if (reg) { if (o.regFail === reg) return json({ error: 'x' }, 500); return json((o.emptyRegs || []).includes(reg) ? [] : [{ id: 'r1' }]); }
      if (u.startsWith(SB + '/auth/v1/user')) return json(o.email ? { id: 'u1', email: o.email, is_anonymous: false } : { id: 'a', is_anonymous: true });
      if (u.startsWith(SB + '/rest/v1/app_users')) return json(o.row ? [o.row] : []);
      if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json(o.noToken ? [] : [{ user_email: 'sviva@tapugan.co.il', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: o.scope || 'offline_access User.Read Files.ReadWrite Mail.Send' }]);
      const opn = ['inc', 'near_miss'].find((t) => u.startsWith(SB + '/rest/v1/' + t + '?'));
      if (opn) { (w.openUrls = w.openUrls || []).push(u); if (o.openFail === opn) return json({ error: 'x' }, 500); return json((o.open || {})[opn] || []); }
      if (u.startsWith(SB + '/rest/v1/tour_hazards')) return json(HZ);
      if (u.startsWith(SB + '/rest/v1/trustee_reports')) return json(TR);
      if (u.startsWith(SB + '/rest/v1/tasks') && u.includes('source_id=not.is.null')) { if (o.linksFail) return json({ error: 'x' }, 500); return json(o.links || []); }
      if (u.startsWith(SB + '/rest/v1/tasks')) return json([]);
      if (u.startsWith(SB + '/rest/v1/server_state') && mth === 'GET') return json(Object.keys(w.state).map((k) => ({ key: k, value: w.state[k], updated_at: 'x' })));
      if (u.startsWith(SB + '/rest/v1/server_state')) { if (mth === 'POST') JSON.parse(init.body).forEach((r) => { w.state[r.key] = r.value; }); return new Response(null, { status: 201 }); }
      if (u.startsWith('https://graph.microsoft.com/v1.0/me/drive/root:/') && decodeURIComponent(u).includes('סקילים להעלאה:/children')) {
        (w.dirUrls = w.dirUrls || []).push(decodeURIComponent(u));
        const L = o.upload || {}; if (L.dirFail) return json({ error: 'x' }, 500); if (L.dirThrow) throw new Error('network');
        return json({ value: L.children || [] });
      }
      if (u.startsWith('https://graph.microsoft.com/v1.0/me/drive/root:/') && decodeURIComponent(u).includes('סקילים להעלאה/יומן.txt')) {
        (w.logUrls = w.logUrls || []).push(decodeURIComponent(u));
        const L = o.upload; if (!L) return json({ error: 'not found' }, 404);
        if (L.status) return json({ error: 'x' }, L.status);
        if (u.includes(':/content')) return new Response(L.bytes || new TextEncoder().encode(L.text), { status: 200 });
        return json({ lastModifiedDateTime: L.mod || null });
      }
      if (u.startsWith('https://graph.microsoft.com/v1.0/me/sendMail')) { w.mails.push(JSON.parse(init.body)); return new Response(null, { status: o.mailFail || o.mailFailAt === w.mails.length - 1 ? 500 : 202 }); }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  const call = async (o, body, secret) => {
    const w = world(o);
    const headers = { 'content-type': 'application/json' };
    if (secret) headers['x-notify-secret'] = secret; else headers.authorization = 'Bearer tok';
    const r = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/weekly-digest', { method: 'POST', headers, body: JSON.stringify(body || {}) }), env: ENV });
    let j = null; try { j = await r.json(); } catch (e) {}
    return { status: r.status, j, w };
  };
  let c = await call({ email: null }, {});
  check('anonymous, no secret: refused', c.status === 401 || c.status === 403, c.status);
  c = await call({}, {}, 'wrong');
  check('a wrong secret: refused', c.status === 401 || c.status === 403, c.status);
  c = await call({ email: 'qwer@tfugen.local', row: { role: 'צופה', active: true } }, { op: 'send' });
  check('viewer: refused, nothing sent', c.status === 403 && !c.w.mails.length, c.status);
  c = await call({}, {}, 'nsec');
  const m = c.w.mails[0] && c.w.mails[0].message;
  let rec = null; try { rec = JSON.parse(c.w.state[STATE_KEY]); } catch (e) {}
  check('pg_cron (the secret): one mail to the connected account only, the counts in the answer', c.j.ok && c.j.sent && c.j.to === 'sviva@tapugan.co.il' && c.w.mails.length === 1 && m.toRecipients.length === 1 && m.toRecipients[0].emailAddress.address === 'sviva@tapugan.co.il'
    && c.j.counts.open === 3 && c.j.counts.overdue === 2 && c.j.counts.trustee === 1, c.j);
  check('the mail: the overdue hazard under אחזקה, the trustee finding, the committee block with a real meeting date', /אחזקה \(1\)/.test(m.body.content) && /נ-1/.test(m.body.content) && new RegExp(T.meeting + '\\d{2}/\\d{2}/\\d{4}').test(m.body.content), m.subject);
  check('every register has rows: no empty-register line, count 0', !/מרשמי חובה ריקים/.test(m.body.content) && c.j.counts.emptyRegs === 0, c.j.counts);
  check('no review in the table (read, empty): the never-done line, counted', /לא נרשם במערכת אף פעם: סקירת הנהלה\./.test(m.body.content) && c.j.counts.never === 1, c.j.counts);
  c = await call({ rec: { mgmt_reviews: [{ id: 'm1', ts: plus(-30) + 'T09:00:00Z' }] } }, { force: true }, 'nsec');
  check('a review done: no never-done line, count 0', c.w.mails[0] && !/לא נרשם במערכת אף פעם/.test(c.w.mails[0].message.body.content) && c.j.counts.never === 0, c.j.counts);
  c = await call({ recFail: 'mgmt_reviews' }, { force: true }, 'nsec');
  check('the review read fails: not called never done, named as not read', c.w.mails[0] && !/לא נרשם במערכת אף פעם/.test(c.w.mails[0].message.body.content) && /לא נקרא, לבדוק באפליקציה: [^<]*סקירת הנהלה/.test(c.w.mails[0].message.body.content), c.j.counts);
  check('the run is recorded: ok, to, at, counts', rec && rec.ok && rec.to === 'sviva@tapugan.co.il' && rec.at && rec.counts.overdue === 2, rec);
  c = await call({ state: { [STATE_KEY]: JSON.stringify({ at: new Date(Date.now() - 3600e3).toISOString(), ok: true }) } }, {}, 'nsec');
  check('the second cron slot an hour later: skipped, no second mail', c.j.ok && /^sent /.test(c.j.skipped || '') && !c.w.mails.length, c.j);
  c = await call({ state: { [STATE_KEY]: JSON.stringify({ at: new Date(Date.now() - 3600e3).toISOString(), ok: true }) } }, { force: true }, 'nsec');
  check('... unless forced', c.j.ok && c.j.sent && c.w.mails.length === 1, c.j);
  c = await call({ state: { [STATE_KEY]: JSON.stringify({ at: new Date(Date.now() - 3600e3).toISOString(), ok: false, error: 'x' }) } }, {}, 'nsec');
  check('a failed run an hour ago does not block the next try', c.j.ok && c.j.sent, c.j);
  c = await call({ state: { [STATE_KEY]: JSON.stringify({ at: new Date(Date.now() - 8 * 86400e3).toISOString(), ok: true }) } }, {}, 'nsec');
  check('a week later: sent again', c.j.ok && c.j.sent, c.j);
  c = await call({ email: 'admin@tfugen.local' }, { op: 'preview' });
  check('admin preview: the data and the html, nothing sent, nothing recorded', c.j.ok && c.j.html && c.j.digest && c.j.counts.open === 3 && c.j.subject && !c.w.mails.length && !c.w.state[STATE_KEY], Object.keys(c.j));
  check('upload log: read from the fixed path, never written', (c.w.logUrls || []).length === 1 && c.w.logUrls[0].endsWith('/שולחן העבודה/סקילים להעלאה/יומן.txt?$select=lastModifiedDateTime'), c.w.logUrls);
  check('no upload log yet: red line in the preview', c.j.meta.upload && c.j.meta.upload.red && /אין יומן העלאות/.test(c.j.html), c.j.meta.upload);
  c = await call({ email: 'admin@tfugen.local', upload: { mod: new Date().toISOString(), text: 'x\r\n' + fdNow() + ' 09:12 הועלה michael-assistant.zip\r\n\r\n' } }, { op: 'preview' });
  check('upload log with a fresh line: shown as is, not red', c.j.meta.upload && !c.j.meta.upload.red && c.j.meta.upload.text.endsWith('הועלה michael-assistant.zip') && c.w.logUrls.length === 2, c.j.meta.upload);
  // 07/10/2026: a zip waiting in the folder's top and a log over 24 hours old = the task is not running.
  const stuckLog = { mod: new Date(Date.now() - 3 * DAYMS).toISOString(), text: fdAgo(3) + ' 10:20 | michael-assistant | הועלה (v13)\r\n', children: [{ name: 'm365-guard-07-10-2026.zip', file: {} }, { name: 'הועלו', folder: {} }, { name: 'ישן.zip', folder: {} }, { name: 'יומן.txt', file: {} }] };
  c = await call({ email: 'admin@tfugen.local', upload: stuckLog }, { op: 'preview' });
  check('stuck task: red, "לא רצה מאז" with the last line\'s date and time, the waiting zip named; folders and the log are not counted', c.j.meta.upload.red && c.j.meta.upload.text === 'העלאת העוזר לחשבון: משימת ההעלאה לא רצה מאז ' + fdAgo(3) + ' 10:20, 1 ממתינים בתיקייה: m365-guard-07-10-2026.zip' && c.w.dirUrls.length === 1 && c.w.dirUrls[0].endsWith('/שולחן העבודה/סקילים להעלאה:/children?$select=name,file&$top=200'), [c.j.meta.upload, c.w.dirUrls]);
  c = await call({ email: 'admin@tfugen.local', upload: Object.assign({}, stuckLog, { dirFail: true }) }, { op: 'preview' });
  check('folder listing fails: no stuck line, the mail still builds (3-day-old line, under the 8-day limit: green)', c.j.ok && !c.j.meta.upload.red && !/לא רצה מאז/.test(c.j.meta.upload.text), c.j.meta.upload);
  c = await call({ email: 'admin@tfugen.local', upload: Object.assign({}, stuckLog, { dirThrow: true }) }, { op: 'preview' });
  check('folder listing throws: the log line still shown, not "לא נקרא"', c.j.ok && !/לא נקרא/.test(c.j.meta.upload.text) && /10:20 \| michael-assistant/.test(c.j.meta.upload.text), c.j.meta.upload);
  c = await call({ email: 'admin@tfugen.local', upload: { status: 500 } }, { op: 'preview' });
  check('upload log read fails: red, says not read, the mail still builds', c.j.ok && c.j.meta.upload.red && /לא נקרא \(onedrive 500\)/.test(c.j.meta.upload.text), c.j.meta.upload);
  c = await call({ emptyRegs: ['hearing_tests', 'hzm'] }, {}, 'nsec');
  const m2 = c.w.mails[0] && c.w.mails[0].message;
  check('two registers empty: the red line in the mail, in the order of the app, counted', m2 && /מרשמי חובה ריקים: בדיקות שמיעה, חומרים מסוכנים\./.test(m2.body.content) && c.j.counts.emptyRegs === 2, c.j.counts);
  c = await call({ hzm: [{ id: 'h1', n: 'Nalco 73540', file_url: null }, { id: 'h2', n: 'אמוניה', file_url: 'https://x/sds.pdf' }] }, {}, 'nsec');
  { const mh = c.w.mails[0] && c.w.mails[0].message;
    check('a material with no safety data sheet: the line is in the mail that goes out, with the name (gap 8, 25/12/2026)', !!mh && /חומרים מסוכנים בלי גיליון בטיחות \(1\): Nalco 73540/.test(mh.body.content) && !/גיליון בטיחות[^<]*אמוניה/.test(mh.body.content) && c.w.hzmReads === 1, mh && mh.body.content.slice(0, 600));
    c = await call({ hzm: [{ id: 'h1', n: 'Nalco 73540', file_url: null }], hzmFail: true }, {}, 'nsec');
    const mf = c.w.mails[0] && c.w.mails[0].message;
    check('the materials not read: the mail still goes out, without the line', !!mf && !/בלי גיליון בטיחות/.test(mf.body.content), c.j); }
  c = await call({ emptyRegs: ['tr'], regFail: 'equip_inspections' }, {}, 'nsec');
  const m3 = c.w.mails[0] && c.w.mails[0].message;
  check('a register read that fails is not called empty, and does not stop the mail', c.j.ok && c.j.sent && m3 && /מרשמי חובה ריקים: הדרכות עם תוקף \(תעודות והסמכות\)\./.test(m3.body.content) && !/בדיקות ציוד/.test(m3.body.content.split('מרשמי חובה ריקים')[1].split('</p>')[0]), c.j);
  c = await call({ email: 'admin@tfugen.local' }, {});
  check('admin without op: a preview too', c.j.ok && !c.w.mails.length);
  c = await call({ email: 'admin@tfugen.local' }, { op: 'send' });
  check('admin send: the mail goes now, to the connected account', c.j.ok && c.j.sent && c.w.mails.length === 1);
  c = await call({ scope: 'offline_access Files.ReadWrite' }, {}, 'nsec');
  rec = null; try { rec = JSON.parse(c.w.state[STATE_KEY]); } catch (e) {}
  check('no Mail.Send: a clear error, nothing sent, the failure recorded', !c.j.ok && c.j.error === 'no Mail.Send' && !c.w.mails.length && rec && !rec.ok && rec.error === 'no Mail.Send', c.j);
  c = await call({ noToken: true }, {}, 'nsec');
  check('OneDrive not connected: "not connected"', !c.j.ok && c.j.error === 'not connected' && !c.w.mails.length, c.j);
  c = await call({ mailFail: true }, {}, 'nsec');
  rec = null; try { rec = JSON.parse(c.w.state[STATE_KEY]); } catch (e) {}
  check('Outlook refuses: the error with its status, recorded', !c.j.ok && /outlook 500/.test(c.j.error) && rec && /outlook 500/.test(rec.error), c.j);

  const now = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  c = await call({ exp: { docs: [{ id: 'd1', n: 'סוד Azure של OneDrive', o: 'מיכאל', e: plus(10, now) }], tr: [{ id: 't1', n: 'מלגזה', w: 'דוד', e: plus(-2, now) }, { id: 't2', n: 'עבודה בגובה', w: 'יוסי', e: plus(-5, now) }] } }, { op: 'send', force: true }, 'nsec');
  const mx = c.w.mails[0] && c.w.mails[0].message.body.content;
  check('the endpoint reads all seven tables up to today + 30, and the mail carries the rows', (c.w.expUrls || []).length === 7 && c.w.expUrls.every((u) => u.includes('&e=lte.' + plus(30, now))) && /סוד Azure של OneDrive/.test(mx) && /מלגזה/.test(mx) && c.j.counts.expiring === 2 && c.j.counts.expired === 1, [c.j.counts, (c.w.expUrls || []).length]);
  // 22/11/2026 (Michael: work at height is managed separately, a mail of its own): the height row is not in the weekly mail, it is the second mail.
  const mh = c.w.mails[1] && c.w.mails[1].message;
  check('height: not in the weekly mail, a second mail to the same mailbox with the worker and the date', !/גובה|יוסי/.test(mx) && c.w.mails.length === 2 && c.j.heightSent === true && c.j.counts.height === 1 && mh.toRecipients[0].emailAddress.address === 'sviva@tapugan.co.il' && /אישורי עבודה בגובה/.test(mh.subject) && /1 פגו, 0 יפוגו/.test(mh.subject) && /יוסי/.test(mh.body.content) && mh.body.content.includes(fdAgo(5).replace(/\./g, '/')) && !/מלגזה/.test(mh.body.content), [c.w.mails.length, mh && mh.subject]);
  // 02/12/2026 (deep review finding 1, retro 30/11/2026 item 2): the "not shown" count reaches the real mail (it was lost
  // between build() and the send), and a name that is not in the register alone still sends the height mail.
  c = await call({ empNames: ['יוסי'], exp: { tr: [{ id: 't2', n: 'עבודה בגובה', w: 'יוסי', e: plus(-5, now) }, { id: 't3', n: 'עבודה בגובה', w: 'רון', c: 'קבלן: נגב', e: plus(-3, now) }] } }, { op: 'send', force: true }, 'nsec');
  const mk = c.w.mails[1] && c.w.mails[1].message.body.content;
  check('height mail end to end: the worker listed, the contractor row left out and counted (1 not shown)', c.w.mails.length === 2 && /יוסי/.test(mk) && !/רון/.test(mk) && /1 לא הוצגו/.test(mk), [c.w.mails.length, mk && mk.slice(-300)]);
  c = await call({ empNames: ['יוסי כהן'], exp: { tr: [{ id: 't4', n: 'עבודה בגובה', w: 'יוסף כהנא', e: plus(-2, now) }] } }, { op: 'send', force: true }, 'nsec');
  const mu = c.w.mails[1] && c.w.mails[1].message.body.content;
  check('height mail: only a name not in the register (spelling) = the height mail still goes, with "1 not shown"', c.w.mails.length === 2 && c.j.heightSent === true && /1 לא הוצגו/.test(mu) && /0 פגו, 0 יפוגו/.test(c.w.mails[1].message.subject), [c.w.mails.length, c.j]);
  // 24/12/2026: the employee register not read = every name counted as known, and the mail said nothing.
  const EF = { empNames: ['יוסי'], exp: { tr: [{ id: 't2', n: 'עבודה בגובה', w: 'יוסי', e: plus(-5, now) }, { id: 't5', n: 'עבודה בגובה', w: 'זר גמור', e: plus(-4, now) }] } };
  c = await call({ ...EF, empFail: 1 }, { op: 'send', force: true }, 'nsec');
  let me = c.w.mails[1] && c.w.mails[1].message.body.content;
  check('register: the first read fails, the second answers = checked as usual, no warning line', c.w.empReads === 2 && /יוסי/.test(me) && !/זר גמור/.test(me) && /1 לא הוצגו/.test(me) && !/לא נבדק מול המרשם/.test(me), [c.w.empReads, me && me.slice(-300)]);
  c = await call({ ...EF, empFail: 2 }, { op: 'send', force: true }, 'nsec');
  me = c.w.mails[1] && c.w.mails[1].message.body.content;
  check('register: both reads fail = the names are listed, with a line that they were not checked', c.w.empReads === 2 && /זר גמור/.test(me) && /לא נבדק מול המרשם/.test(me), [c.w.empReads, me && me.slice(0, 500)]);
  c = await call(EF, { op: 'send', force: true }, 'nsec');
  check('register: read at once = one read, no warning line', c.w.empReads === 1 && !/לא נבדק מול המרשם/.test(c.w.mails[1].message.body.content), c.w.empReads);
  check('height mail: only a contractor row = no height mail (contractors are left out on purpose, 29/11/2026)', (await call({ empNames: ['יוסי'], exp: { tr: [{ id: 't3', n: 'עבודה בגובה', w: 'רון', c: 'קבלן: נגב', e: plus(-3, now) }] } }, { op: 'send', force: true }, 'nsec')).w.mails.length === 1);
  check('heightSplit: unknown counts only the register misses, not contractor tags', (() => { const r = heightSplit([{ n: 'עבודה בגובה', w: 'א ב', e: plus(-1, now) }, { n: 'עבודה בגובה', w: 'ג', c: 'קבלן: x', e: plus(-1, now) }], now, ['ד']); return r.skipped === 2 && r.unknown === 1 && !r.list.length; })());
  check('height: no height row = one mail only', (await call({ exp: { tr: [{ id: 't1', n: 'מלגזה', w: 'דוד', e: plus(-2, now) }] } }, { op: 'send', force: true }, 'nsec')).w.mails.length === 1);
  // 27/11/2026 (retro 23/11/2026 items 2-3): the height mail must not fail silently.
  const hRow = { tr: [{ id: 't2', n: 'עבודה בגובה', w: 'יוסי', e: plus(-5, now) }] };
  const recOf = (x) => { try { return JSON.parse(x.w.state[STATE_KEY]); } catch (e) { return null; } };
  c = await call({ expFail: 'tr' }, { op: 'send', force: true }, 'nsec');
  let hr = recOf(c);
  check('height: tr not read = an orange line in the weekly mail, heightFail recorded', c.w.mails.length === 1 && /<p style="[^"]*color:#b45309[^"]*">אישורי הגובה לא נקראו השבוע/.test(c.w.mails[0].message.body.content) && hr && hr.ok && hr.heightFail === true, [hr, c.w.mails.length]);
  c = await call({ exp: hRow, mailFailAt: 1 }, { op: 'send', force: true }, 'nsec');
  hr = recOf(c);
  const hAt = hr && hr.at;
  c = await call({ exp: hRow, state: { [STATE_KEY]: JSON.stringify(hr) } }, {}, 'nsec');
  let hr2 = recOf(c);
  check('height: the height send failed = the next run sends only the height mail, the error cleared, the original at kept', hr && hr.ok && hr.heightError && c.w.mails.length === 1 && /אישורי עבודה בגובה/.test(c.w.mails[0].message.subject) && c.j.heightSent === true && hr2 && hr2.ok && !hr2.heightError && hr2.height === 1 && hr2.at === hAt, [hr, hr2, c.w.mails.map((x) => x.message.subject)]);
  c = await call({ exp: hRow, state: { [STATE_KEY]: JSON.stringify(hr2) } }, {}, 'nsec');
  check('height: after a successful send nothing is sent twice', !c.w.mails.length && /^sent /.test(c.j.skipped || ''), c.j);
  c = await call({ exp: hRow, state: { [STATE_KEY]: JSON.stringify({ at: new Date(Date.now() - 3600e3).toISOString(), ok: true, heightFail: true }) } }, {}, 'nsec');
  hr2 = recOf(c);
  check('height: tr was not read last run, read now = only the height mail, the weekly mail not sent again', c.w.mails.length === 1 && /אישורי עבודה בגובה/.test(c.w.mails[0].message.subject) && hr2 && !hr2.heightFail && hr2.height === 1, [hr2, c.w.mails.map((x) => x.message.subject)]);
  const eqOld = { equip_inspections: [{ id: 'e67', n: 'מלגזה ישנה', e: plus(-95, now) }, { id: 'e37', n: 'במה ישנה', e: plus(-95, now) }] };
  c = await call({ exp: eqOld, links: [{ source_table: 'equip_inspections', source_id: 'e37', status: 'בטיפול' }] }, { op: 'send', force: true }, 'nsec');
  const mnt = c.w.mails[0] && c.w.mails[0].message.body.content;
  check('the endpoint: the item with no open task is marked "בלי משימה", the one with a task is not', (mnt.match(/בלי משימה/g) || []).length === 1 && mnt.indexOf('מלגזה ישנה') < mnt.indexOf('בלי משימה') && mnt.indexOf('בלי משימה') < mnt.indexOf('במה ישנה'), mnt && mnt.length);
  c = await call({ exp: eqOld, linksFail: true }, { op: 'send', force: true }, 'nsec');
  check('the endpoint: tasks not read = no "בלי משימה" at all, and the mail still goes', c.j.sent && !/בלי משימה/.test(c.w.mails[0].message.body.content), c.j);
  c = await call({ rec: { drl: [{ id: 'd1', ty: 'פינוי חירום', d: plus(-370, now) }] } }, { op: 'send', force: true }, 'nsec');
  const mr = c.w.mails[0] && c.w.mails[0].message.body.content;
  check('the endpoint reads the six duty tables (25/12/2026: the risk register too), each once, and a drill past its 12 months is in the block, counted as expired', (c.w.recUrls || []).length === 6 && c.w.recUrls.filter((u) => u.indexOf('/rest/v1/rsk?select=id,d,a,last_review,created_at&limit=1000') >= 0).length === 1 && /תרגיל חירום<\/td><td[^>]*>פינוי חירום/.test(mr) && c.j.counts.expiring === 1 && c.j.counts.expired === 1, [c.j.counts, c.w.recUrls]);
  c = await call({ rec: { rsk: [{ id: 'r1', d: 'נפילה מגובה', a: 'מחסן', last_review: plus(-370, now), created_at: plus(-800, now) + 'T08:00:00Z' }] } }, { op: 'send', force: true }, 'nsec');
  check('the endpoint: a risk past its yearly review is a row of the expiry block in the mail', /סקירת סיכון<\/td><td[^>]*>נפילה מגובה \(מחסן\)/.test(c.w.mails[0] && c.w.mails[0].message.body.content) && c.j.counts.expired === 1, c.j.counts);
  c = await call({ recFail: 'rsk' }, {}, 'nsec');
  check('the risk register that fails to read is named in the mail, not taken as "nothing to review"', c.w.mails[0] && c.w.mails[0].message.body.content.includes(T.expFail + 'סקירת סיכון'), c.j);
  c = await call({ recFail: 'leg' }, {}, 'nsec');
  check('a duty table that fails to read is named, not taken as "none"', c.w.mails[0] && c.w.mails[0].message.body.content.includes(T.expFail + 'הערכת ציות'), c.j);
  c = await call({ expFail: 'ctr' }, {}, 'nsec');
  check('a table that fails to read is named in the mail, not taken as "none"', c.w.mails[0] && c.w.mails[0].message.body.content.includes(T.expFail + 'קבלן'), c.j);

  console.log('\nweekly talk line (03/10/2026, stage 4)');
  {
    const talks = [{ id: 'a', d: '2026-09-27', title: 'ישן', s: 'פורסמה' }, { id: 'b', d: '2026-10-04', title: 'מלגזות', s: 'פורסמה' }, { id: 'c', d: '2026-10-11', title: 'טיוטה', s: 'טיוטה' }];
    const reads = [{ talk_id: 'b', emp_id: 'e1' }, { talk_id: 'b', emp_id: 'e2' }, { talk_id: 'b', emp_id: 'e2' }, { talk_id: 'a', emp_id: 'e3' }];
    const l = talkLine(talks, reads, 10, '2026-10-05');
    check('the latest published talk (not the draft), distinct signers, of all workers', l && l.text === 'הדרכה שבועית "מלגזות" (04/10/2026): 2 מתוך 10 חתמו', l);
    check('under 80%: red', l && l.red === true);
    const full = talkLine(talks, Array.from({ length: 8 }, (_, i) => ({ talk_id: 'b', emp_id: 'x' + i })), 10, '2026-10-05');
    check('8 of 10: not red', full && full.red === false, full);
    const stale = talkLine(talks, reads, 10, '2026-10-13');
    check('nothing new for over 8 days: red, says since when', stale && stale.red && /לא פורסמה הדרכה חדשה מאז 04\/10\/2026/.test(stale.text), stale);
    check('no talk ever, or the read failed: no line', talkLine([], [], 10, '2026-10-05') === null && talkLine(null, null, 0, '2026-10-05') === null);
    check('no workers listed: count only, red only at 0', talkLine(talks, reads, 0, '2026-10-05').text.endsWith(': 2 חתמו') && talkLine(talks, [], 0, '2026-10-05').red === true);
    // checker 03/10/2026
    const undated = [{ id: 'a', d: '2026-09-27', title: 'ישן', s: 'פורסמה', ts: '2026-09-27T05:00:00Z' }, { id: 'n', d: null, title: 'בלי תאריך', s: 'פורסמה', ts: '2026-10-04T05:00:00Z' }];
    check('checker 3: a talk with no date is placed by when it was saved', latestTalk(undated).id === 'n' && /בלי תאריך/.test(talkLine(undated, [], 10, '2026-10-06').text), talkLine(undated, [], 10, '2026-10-06'));
    const emps = [{ id: 'e1' }, { id: 'e2' }, { id: 3 }];
    const lr = [{ talk_id: 'b', emp_id: 'e1' }, { talk_id: 'b', emp_id: '3' }, { talk_id: 'b', emp_id: 'left1' }];
    check('checker 6: only signatures of current employees count, numeric ids too', talkLine(talks, lr, emps, '2026-10-05').text.endsWith(': 2 מתוך 3 חתמו'), talkLine(talks, lr, emps, '2026-10-05'));
    check('published today: not red yet', talkLine(talks, [], 10, '2026-10-04').red === false && talkLine(talks, [], 10, '2026-10-05').red === true);
    // link_at (03/10/2026, Michael chose a column): the link runs out 14 days after it was made.
    const lk = (at, d) => [{ id: 'b', d: d || '2026-10-04', title: 'מלגזות', s: 'פורסמה', link_at: at }];
    const soon = talkLine(lk('2026-10-04T06:00:00Z'), reads, 10, '2026-10-12');
    check('link runs out before the next mail, signatures missing: red, says when', soon.red && soon.text.endsWith('. הקישור לעובדים פג ב-18/10/2026 (בעוד 6 ימים). כדאי לשלוח קישור חדש למי שלא חתם'), soon);
    check('a week and a day left: no link warning', !/הקישור/.test(talkLine(lk('2026-10-04T06:00:00Z'), reads, 10, '2026-10-10').text));
    check('runs out today', /פג ב-12\/10\/2026 \(היום\)/.test(talkLine(lk('2026-09-28T06:00:00Z', '2026-10-10'), reads, 10, '2026-10-12').text));
    const gone = talkLine(lk('2026-09-20T06:00:00Z'), reads, 10, '2026-10-05');
    check('already ran out: red, make a new one', gone.red && /הקישור לעובדים פג ב-04\/10\/2026\. ליצור קישור חדש/.test(gone.text), gone);
    const okFull = talkLine(lk('2026-10-04T06:00:00Z'), Array.from({ length: 8 }, (_, i) => ({ talk_id: 'b', emp_id: 'x' + i })), 10, '2026-10-11');
    check('80% signed: no link warning a week before it runs out', !okFull.red && !/הקישור/.test(okFull.text), okFull);
    check('link made late in the evening: the day is Israel\'s', /פג ב-19\/10\/2026/.test(talkLine(lk('2026-10-04T22:30:00Z', '2026-10-12'), reads, 10, '2026-10-13').text));
    check('no link yet and nobody signed: says so', /עוד לא נוצר קישור לעובדים$/.test(talkLine(lk(null), [], 10, '2026-10-05').text) && !/קישור/.test(talkLine(lk(null), [], 10, '2026-10-04').text));
    const fs0 = await import('fs');
    check('the employee count leaves out who left (emp.left_d up to today)', /readAll\(env, 'emp\?select=id,dep&or=\(left_d\.is\.null,left_d\.gt\.' \+ new Date\(\)\.toLocaleDateString\('en-CA', \{ timeZone: 'Asia\/Jerusalem' \}\)/.test(fs0.readFileSync(new URL('../../functions/api/weekly-digest.js', import.meta.url), 'utf8')));
    check('TALK_LINK_DAYS here = TALK_TTL_DAYS in talk.js', /TALK_TTL_DAYS = 14;/.test(fs0.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8')) && /TALK_LINK_DAYS = 14,/.test(fs0.readFileSync(new URL('../../functions/api/weekly-digest.js', import.meta.url), 'utf8')));
    const g = digestOf([], '2026-10-05');
    const h = digestHtml(g, '2026-10-05', { meeting: '2026-10-06', deckAt: '', watchOpen: [], talk: l });
    check('in the mail, before the committee block, red', /color:#b91c1c;font-weight:bold">הדרכה שבועית &quot;מלגזות&quot;/.test(h) && h.indexOf('מלגזות') < h.indexOf(T.committee), h.slice(0, 200));
    check('no talk: no line in the mail', !/הדרכה שבועית/.test(digestHtml(g, '2026-10-05', { meeting: '2026-10-06', deckAt: '', watchOpen: [] })));
  }

  {
    console.log('\n9. the skill upload log line (04/10/2026)');
    const now = Date.parse('2026-10-04T09:00:00Z');
    const ok = uploadLine({ text: '01/10/2026 10:00 הועלה a.zip\n04/10/2026 08:30 הועלה michael-assistant.zip\n', mod: '2026-10-04T05:30:00Z' }, now);
    check('fresh DD/MM/YYYY line: green, its date, the line', !ok.red && ok.text === 'העלאת העוזר לחשבון: שורה אחרונה מ-04/10/2026: 04/10/2026 08:30 הועלה michael-assistant.zip', ok);
    const real = uploadLine({ text: '\ufeff04/10/2026 15:32 | michael-assistant-04-10-2026.zip | כבר בחשבון (v8, גרסה: 04/10/2026 (6)), הועבר להועלו\r\n04/10/2026 15:32 | michael-assistant | michael-assistant repo גרסה: 20/09/2026 (6) כבר בחשבון (v8)\r\n' }, now);
    check('the real log line (04/10/2026): the line\'s date, not the version date in it; "already in the account" is not a failure', !real.red && /מ-04\/10\/2026: 04\/10\/2026 15:32 \| michael-assistant \|/.test(real.text), real);
    const iso = uploadLine({ text: '2026-09-30T08:00:00 uploaded a.zip' }, now);
    check('ISO date in the line, 4 days old: green', !iso.red && /מ-30\/09\/2026/.test(iso.text), iso);
    const old = uploadLine({ text: '25/09/2026 הועלה a.zip' }, now);
    check(UPLOAD_STALE_DAYS + ' days is the limit: 9 days old is red and says how long', old.red && /אין שורה חדשה 9 ימים/.test(old.text), old);
    check('8 days old: still green', !uploadLine({ text: '26/09/2026 הועלה' }, now).red);
    check('a line with no date: the file\'s last change (Israel\'s day)', /מ-04\/10\/2026/.test(uploadLine({ text: 'uploaded', mod: '2026-10-03T22:30:00Z' }, now).text));
    check('no date and no change time: red', uploadLine({ text: 'uploaded' }, now).red);
    check('last line failed (Hebrew): red', uploadLine({ text: '04/10/2026 העלאה נכשלה: Chrome סגור' }, now).red);
    check('last line failed (English): red', uploadLine({ text: '04/10/2026 upload ERROR' }, now).red);
    check('an old failure followed by a success: green', !uploadLine({ text: '03/10/2026 נכשל\n04/10/2026 הועלה' }, now).red);
    check('empty file: red', uploadLine({ text: '\r\n \n' }, now).red);
    // 07/10/2026: the real log of that day, last line 06/10/2026 10:20, a zip waiting since.
    const realLog = '06/10/2026 10:20 | michael-assistant-06-10-2026.zip | הועלה (v13, גרסה: 06/10/2026 (17)), הועבר להועלו\r\n06/10/2026 10:20 | michael-assistant | michael-assistant repo גרסה: 06/10/2026 (17) הועלה (v13)\r\n';
    const st = uploadLine({ text: realLog, pending: ['m365-guard-07-10-2026.zip'] }, Date.parse('2026-10-07T09:00:00Z'));
    check('the real case (07/10 12:00, last line 06/10 10:20, one zip waiting): red, stuck', st.red && st.stuck && st.text === 'העלאת העוזר לחשבון: משימת ההעלאה לא רצה מאז 06/10/2026 10:20, 1 ממתינים בתיקייה: m365-guard-07-10-2026.zip', st);
    check('...the same a few hours later on 06/10: under 24 hours, not stuck', !uploadLine({ text: realLog, pending: ['a.zip'] }, Date.parse('2026-10-06T17:00:00Z')).red);
    check('...25 hours, nothing waiting: not stuck (nothing to upload is fine)', !uploadLine({ text: realLog, pending: [] }, Date.parse('2026-10-07T09:00:00Z')).stuck);
    check('long list of waiting files: cut at 120 characters', /\.\.\.$/.test(uploadLine({ text: realLog, pending: Array.from({ length: 12 }, (_, i) => 'michael-assistant-0' + i + '.zip') }, Date.parse('2026-10-08T09:00:00Z')).text));
    check('no file: red', uploadLine({ missing: true }, now).red && uploadLine(null, now).red);
    const long = uploadLine({ text: '04/10/2026 ' + 'א'.repeat(400) }, now);
    check('a long line is cut', long.text.length < 260, long.text.length);
    const u16 = new Uint8Array([0xff, 0xfe, ...Array.from('04/10/2026 הועלה').flatMap((ch) => [ch.charCodeAt(0) & 255, ch.charCodeAt(0) >> 8])]);
    check('UTF-16 file (Windows PowerShell): read', logText(u16) === '04/10/2026 הועלה', logText(u16));
    check('UTF-8 with BOM: read without it', logText(new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('הועלה')])) === 'הועלה');
    const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], upload: old });
    check('in the mail, in the committee block, red', /color:#b91c1c;font-weight:bold">העלאת העוזר לחשבון/.test(h) && h.indexOf('העלאת העוזר') > h.indexOf(T.committee), h.slice(0, 120));
    check('no upload meta: no line', !/העלאת העוזר/.test(digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [] })));
  }

  {
    console.log('\nNevo versions (server_state.nevo_versions, 07/10/2026)');
    const now = Date.parse('2026-11-03T08:00:00Z');
    const at = '2026-11-02T05:30:00Z';
    const j = (o) => JSON.stringify(o);
    check('never ran: a grey line, not red', /לא רץ עדיין/.test(nevoLine(null, now).text) && !nevoLine(null, now).red);
    check('ran, no change: grey, with the date', /אין שינוי.*02\/11\/2026/.test(nevoLine(j({ at, ok: true, changed: [] }), now).text) && !nevoLine(j({ at, ok: true, changed: [] }), now).red);
    const ch = nevoLine(j({ at, ok: true, changed: [{ id: 'leg-nevo-61', s: 'תקנות עבודה בגובה', old: '2024-01-01', new: '2026-10-20' }] }), now);
    check('a changed law: red, named, with the new version date', ch.red && /תקנות עבודה בגובה \(20\/10\/2026\)/.test(ch.text), ch);
    check('failed run: red with the reason', nevoLine(j({ at, ok: false, error: 'nevo 403' }), now).red && /nevo 403/.test(nevoLine(j({ at, ok: false, error: 'nevo 403' }), now).text));
    const old = nevoLine(j({ at: new Date(now - (NEVO_STALE_DAYS + 1) * DAY).toISOString(), ok: true, changed: [] }), now);
    check('stale run: red (the Routine stopped)', old.red && /לא רץ מאז/.test(old.text), old);
    check('broken JSON: treated as never ran', /לא רץ עדיין/.test(nevoLine('{oops', now).text));
    const many = nevoLine(j({ at, ok: true, changed: Array.from({ length: 11 }, (_, i) => ({ id: 'leg-nevo-' + i, s: 'חוק ' + i })) }), now);
    check('many changes: cut at 8 with +N', /\+3$/.test(many.text), many.text);
    const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], nevo: ch });
    check('in the mail, red', /color:#b91c1c;font-weight:bold">מעקב נבו/.test(h));
    check('no nevo meta: no line', !/מעקב נבו/.test(digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [] })));
    console.log('\nHazardous materials with no safety data sheet (integration matrix gap 8, 25/12/2026)');
    {
      const { hzmSdsLine, hzmNoSds, HZM_SDS_MAX } = await import('./_build/weekly-digest.mjs');
      const HZ = [{ id: 'h1', n: 'Nalco 73540', file_url: null }, { id: 'h2', n: 'אמוניה', file_url: 'https://x/sds.pdf' }, { id: 'h3', n: 'חומצה גופרתית', file_url: '  ' }, { id: 'h4', n: '', file_url: '' }, null];
      const l = hzmSdsLine(HZ);
      check('three of four with no sheet: one line, the count and the names, the one with a sheet left out', l && l.n === 3 && /^חומרים מסוכנים בלי גיליון בטיחות \(3\): /.test(l.text) && /Nalco 73540/.test(l.text) && /חומצה גופרתית/.test(l.text) && !/אמוניה/.test(l.text) && !/\n/.test(l.text), l);
      check('a material with no name is counted and shown by its id', /h4/.test(l.text));
      check('all with a sheet, no rows, or not a list: no line', hzmSdsLine([{ id: 'a', n: 'x', file_url: 'u' }]) === null && hzmSdsLine([]) === null && hzmSdsLine(null) === null && hzmSdsLine('x') === null);
      const many = hzmSdsLine(Array.from({ length: HZM_SDS_MAX + 4 }, (_, i) => ({ id: 'i' + i, n: 'חומר ' + i, file_url: null })));
      check('many: cut at ' + HZM_SDS_MAX + ' names with the rest counted, the count is of all', many.n === HZM_SDS_MAX + 4 && /ועוד 4$/.test(many.text) && many.text.indexOf('(' + (HZM_SDS_MAX + 4) + ')') > 0, many.text);
      check('a long name is cut, and a name with markup is escaped in the mail', hzmSdsLine([{ id: 'a', n: 'x'.repeat(300), file_url: null }]).text.length < 140
        && !/<img/.test(digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], hzmSds: hzmSdsLine([{ id: 'a', n: '<img src=x>', file_url: null }]) })));
      { // security review 25/12/2026: direction and control characters in a material's name stay out of the mail, and a cut never splits a character
        const C = (...n) => String.fromCharCode(...n), bad = [0x202e, 0x200f, 0x2066, 0x7, 0x7f, 0x200b].map((n) => C(n));
        const t1 = hzmSdsLine([{ id: 'a', n: 'a' + bad.join('gnp') + 'b', file_url: null }]).text;
        check('a name with direction or control characters: none of them in the line, the letters stay', bad.every((c) => t1.indexOf(c) < 0) && /a gnp/.test(t1) && /b$/.test(t1), JSON.stringify(t1));
        const t2 = hzmSdsLine([{ id: 'a', n: 'x'.repeat(59) + C(0xd83d, 0xde00) + 'z', file_url: null }]).text;
        const last = t2.charCodeAt(t2.length - 1);
        check('a name cut in the middle of an emoji: no half character at the end', !(last >= 0xd800 && last <= 0xdbff) && /x{59}$/.test(t2), JSON.stringify(t2));
        check('pairs: plain names stay as they are (Hebrew, digits, a dash), marked ones are cleaned', ['חומצה גופרתית 98%', 'Nalco 73540', 'NaOH - 50%'].every((n) => hzmSdsLine([{ id: 'a', n, file_url: null }]).text.endsWith(': ' + n))
          && ['a' + C(0x202e) + 'b', 'a' + C(0x1) + 'b', 'a' + C(0x2069) + 'b'].every((n) => hzmSdsLine([{ id: 'a', n, file_url: null }]).text.endsWith(': a b')));
      }
      const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], hzmSds: l });
      check('in the mail: one red line', (h.match(/חומרים מסוכנים בלי גיליון בטיחות/g) || []).length === 1 && /color:#b91c1c;font-weight:bold">חומרים מסוכנים בלי גיליון בטיחות/.test(h));
      check('no meta: no line', !/בלי גיליון בטיחות/.test(digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [] })));
      const f0 = globalThis.fetch; let asked = '';
      globalThis.fetch = async (u) => { asked = String(u); return new Response(JSON.stringify(HZ.slice(0, 2)), { status: 200 }); };
      const got = await hzmNoSds({ SUPABASE_SERVICE_ROLE_KEY: 'k' });
      globalThis.fetch = async () => new Response('x', { status: 500 });
      const bad = await hzmNoSds({ SUPABASE_SERVICE_ROLE_KEY: 'k' });
      globalThis.fetch = async () => { throw new Error('net'); };
      const thrown = await hzmNoSds({ SUPABASE_SERVICE_ROLE_KEY: 'k' });
      globalThis.fetch = f0;
      check('the read: id, name and file of hzm only; a failed read is no line (not a false "missing")', /\/rest\/v1\/hzm\?select=id,n,file_url&limit=\d+$/.test(asked) && got && got.n === 1 && bad === null && thrown === null, { asked, got, bad });
    }
    console.log('\nFailed equipment (BACKLOG 12.1, 09/10/2026)');
    {
      const rows = [{ id: 'a', n: 'עגורן', s: 'לתקן', d: '2026-08-03', deficiencies: 'יש להחליף שרשרת' }, { id: 'b', n: 'במה', s: 'כשיר לעבודה' }, { id: 'c', code: 'XL-7', s: 'לא כשיר' }];
      const l = eqiFailLine(rows);
      check('two failed of three: red, named, with the defect and the date', l.red && l.n === 2 && /עגורן \(יש להחליף שרשרת\), 03\/08\/2026/.test(l.text) && /XL-7/.test(l.text) && !/במה/.test(l.text), l);
      check('none failed: no line', eqiFailLine([{ n: 'x', s: 'תקין' }]) === null && eqiFailLine(null) === null);
      check('many: cut at 6 with the rest counted', /ועוד 2$/.test(eqiFailLine(Array.from({ length: 8 }, (_, i) => ({ n: 'n' + i, s: 'פסול' }))).text));
      const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], eqiFail: l });
      check('in the mail, red, before the expiry table', /color:#b91c1c;font-weight:bold">ציוד לא כשיר/.test(h));
    }
    console.log('\nMail filing (server_state.mail_filing, 11/10/2026)');
    {
      const now = Date.parse('2026-11-08T05:00:00Z');
      const ago = (d) => new Date(now - d * DAY).toISOString();
      const j = (x) => JSON.stringify(x);
      check('never ran: grey', !mailFilingLine(null, now).red && /עוד לא רץ/.test(mailFilingLine(null, now).text));
      const ok = mailFilingLine(j([{ at: ago(1), got: 5, filed: 3, skip: 2, wait: 0, exp: 2 }, { at: ago(2), got: 4, filed: 2, skip: 2, wait: 0, exp: 1 }, { at: ago(9), got: 50, filed: 50 }]), now);
      check('this week summed, older runs left out, grey', !ok.red && /9 קבצים נקלטו, 5 תויקו, 4 ב"לא לתיוק", 0 מחכים לך, 3 תאריכי תוקף עודכנו/.test(ok.text), ok);
      const wait = mailFilingLine(j([{ at: ago(1), got: 3, filed: 1, skip: 1, wait: 1 }]), now);
      check('something waits for Michael: red', wait.red && /1 מחכים לך/.test(wait.text), wait);
      const zero = mailFilingLine(j([{ at: ago(1), got: 0 }, { at: ago(2), got: 0 }]), now);
      check('runs but nothing came in all week: red, points at the flow', zero.red && /Power Automate/.test(zero.text), zero);
      const stale = mailFilingLine(j([{ at: ago(MF_STALE_DAYS + 1), got: 5 }]), now);
      check('no run for ' + MF_STALE_DAYS + ' days: red', stale.red && /לא רץ מאז/.test(stale.text), stale);
      const nz = mailFilingLine(j([{ at: ago(1), got: 2, skip: 2, noise: ['Ads@X.com', 'ads@x.com', 'b@y.com'] }]), now);
      check('noise suggestions: lower case, once each', /אולי להחריג.*ads@x\.com, b@y\.com/.test(nz.text) && (nz.text.match(/ads@x\.com/g) || []).length === 1, nz);
      check('bad values: no crash, not counted', /0 קבצים נקלטו/.test(mailFilingLine(j([{ at: ago(1), got: -3, filed: 'x' }, { at: 'nope', got: 9 }, null]), now).text));
      const ff = mailFilingLine(j([{ at: ago(1), got: 5, filed: 5, flow_fail: ['flow A', 'flow A', 'flow B'] }]), now);
      check('a flow failed this week: red, named once each', ff.red && /זרימה ב-Power Automate נכשלה השבוע: flow A, flow B/.test(ff.text), ff);
      check('a flow failure older than a week: not red', !mailFilingLine(j([{ at: ago(1), got: 5, filed: 5 }, { at: ago(9), got: 1, flow_fail: ['old'] }]), now).red);
      check('broken JSON: never ran', /עוד לא רץ/.test(mailFilingLine('{oops', now).text));
      const rep = mailFilingLine(j([{ at: ago(1), got: 34, filed: 13, skip: 20, wait: 1 }, { at: ago(3), got: 11, wait: 11 }, { at: ago(4), got: 14, skip: 3, wait: 11 }, { at: ago(5), got: 17, skip: 6, wait: 11 }]), now);
      check('a file waiting over several runs is counted once, waiting = last run', /43 קבצים נקלטו, 13 תויקו, 29 ב"לא לתיוק", 1 מחכים לך/.test(rep.text) && rep.red, rep);
      check('waited earlier, nothing waits now: not red', !mailFilingLine(j([{ at: ago(1), got: 4, filed: 4, wait: 0 }, { at: ago(2), got: 4, wait: 4 }]), now).red);
      const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], mf: zero });
      check('in the mail, red', /color:#b91c1c;font-weight:bold">\S+ תיוק מהמייל השבוע/.test(h), h.substring(0, 0));
    }
    console.log('\nValidity runs and the quiet status block (11/10/2026)');
    {
      const now = Date.parse('2026-11-08T05:00:00Z');
      const ago = (d) => new Date(now - d * DAY).toISOString();
      const j = (x) => JSON.stringify(x);
      const fine = validityLine(j({ at: ago(1), checked: 37, fixed: 2, wait: 0 }), now);
      check('validity, nothing waits: grey, label with what it fixed', !fine.red && /בדק 37, תיקן לבד 2, מחכים לך 0/.test(fine.text) && /בודק התוקף \(תיקן 2\)/.test(fine.label), fine);
      const wait = validityLine(j({ at: ago(1), checked: 37, fixed: 0, wait: 2, items: ['Drager 8000', 'form 14'] }), now);
      check('validity, items wait: red, named', wait.red && /מחכים לך 2: Drager 8000; form 14/.test(wait.text), wait);
      check('validity, no run for ' + VD_STALE_DAYS + ' days: red', validityLine(j({ at: ago(VD_STALE_DAYS + 1) }), now).red);
      check('validity, never ran or broken JSON: grey', !validityLine(null, now).red && !validityLine('{x', now).red);
      const red = { red: true, text: 'RED-LINE' };
      const quiet = statusBlock({ watchOpen: [], agents: { red: false, text: 'AGENTS-TEXT' }, nevo: { red: false, text: 'NEVO-TEXT' }, mf: { red: false, text: 'MF-TEXT', label: 'MF-LABEL' }, xg: red, vd: fine });
      check('red lines in full, grey lines not', /RED-LINE/.test(quiet) && !/AGENTS-TEXT|NEVO-TEXT|MF-TEXT/.test(quiet), quiet);
      check('grey ones in one short line, by label', (quiet.match(/<p/g) || []).length === 2 && /תקין: סנכרון, סוכנים, בודק התוקף \(תיקן 2\), נבו, MF-LABEL/.test(quiet), quiet);
      check('sync errors: red with the list', /color:#b91c1c[^>]*>[^<]*sync-a; sync-b/.test(statusBlock({ watchOpen: ['sync-a', 'sync-b'] })));
      check('all red: no grey line', !/תקין:/.test(statusBlock({ watchOpen: ['x'], agents: red })));
      // 12/10/2026 (retro, Michael: "בצע"): no data is not "fine", and a failed server_state read says so
      const unk = statusBlock({ watchOpen: [], agents: agentsLine('', now), mf: mailFilingLine('', now), nevo: { red: false, text: 'N' } });
      check('never ran / empty log: under "no data", not under fine', /אין מידע: סוכנים, תיוק מהמייל/.test(unk) && /תקין: סנכרון, נבו/.test(unk) && !/תקין:[^<]*סוכנים/.test(unk), unk);
      const sf = statusBlock({ stateFail: true, watchOpen: [], agents: { red: false, text: 'A' }, upload: { red: false, text: 'U' }, nevo: { red: false, text: 'N' } });
      check('server_state not read: a red line, and its lines are "no data"', /color:#b91c1c[^>]*>[^<]*server_state/.test(sf) && /אין מידע: סנכרון, סוכנים, נבו/.test(sf) && /תקין: העלאת העוזר/.test(sf), sf);
      const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], agents: { red: false, text: 'AGENTS-TEXT' }, vd: wait });
      check('in the mail: the red validity line, the fine agents only by name', /color:#b91c1c;font-weight:bold">[^<]*Drager 8000/.test(h) && !/AGENTS-TEXT/.test(h) && /תקין: סנכרון, סוכנים/.test(h));
    }
    console.log('\nAgents (server_state.agent_log, 09/10/2026)');
    {
      const now = Date.parse('2026-11-08T05:00:00Z');
      const ago = (d) => new Date(now - d * DAY).toISOString();
      const all = Object.keys(AGENT_PERIODS).map((a) => ({ agent: a, at: ago(1), ok: true, line: 'ok' }));
      const fine = agentsLine(JSON.stringify(all), now);
      check('all reported, all ok: grey, the count', !fine.red && new RegExp(Object.keys(AGENT_PERIODS).length + ' דיווחו השבוע').test(fine.text) && !/נכשלו|לא דיווחו/.test(fine.text), fine);
      const failed = agentsLine(JSON.stringify(all.concat([{ agent: 'routine-quotes', at: ago(0.5), ok: false, line: 'HTTP 403' }])), now);
      check('a failed run this week: red, named, with its line', failed.red && /נכשלו: routine-quotes \(HTTP 403\)/.test(failed.text), failed);
      const lateLog = all.map((e) => (e.agent === 'routine-researcher' ? { ...e, at: ago(6) } : e));
      const late = agentsLine(JSON.stringify(lateLog), now);
      check('silent longer than its period after reporting once: red', late.red && /לא דיווחו בזמן: routine-researcher/.test(late.text), late);
      const first = agentsLine(JSON.stringify([{ agent: 'routine-quotes', at: ago(1), ok: true }]), now);
      check('never reported: listed, not red', !first.red && /עוד לא רצו אף פעם \(תקין לסוכן חודשי שתורו לא הגיע\): .*routine-compliance/.test(first.text), first);
      check('an old failure (over 8 days) is not red', !agentsLine(JSON.stringify(all.concat([{ agent: 'retro', at: ago(10), ok: false }])), now).red);
      check('broken JSON: no crash, nobody reported', /0 דיווחו השבוע/.test(agentsLine('{oops', now).text));
      const h = digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [], agents: failed });
      check('in the mail, red', /color:#b91c1c;font-weight:bold">הסוכנים האוטונומיים/.test(h));
    }
    console.log('\nThe assistant this week (michael-skills research-queue.md, 08/10/2026)');
    // The real file of 08/10/2026: two closed lines dated 08/10, no questions.
    const rq = '# תור\n## פתוח\n- פריט פתוח 1\n## פעם בחודש\n- סריקה\n## שאלות למיכאל\n(הסבר)\n\n## נסגר\n(תאריך, פריט)\n- 08/10/2026, חודשי: סריקת skills.\n- 08/10/2026, ה\' 1 (בדיקה מול בקשות אמיתיות): נבדקו 3 בקשות.\n';
    const n11 = Date.parse('2026-10-11T05:00:00Z');
    const a1 = assistantLine({ text: rq }, n11);
    check('the real file on Sunday 11/10: 2 closed, no questions, grey', a1.text === 'העוזר השבוע: החוקר סגר 2 פערים, אין שאלות פתוחות' && !a1.red, a1);
    check('open items and the monthly list are not counted as closed', !/[3-9] פערים/.test(a1.text));
    const a2 = assistantLine({ text: rq.replace('(הסבר)\n', '(הסבר)\n- האם תקנות הגהות חלות על המחסן בהוד השרון? נבדק בנבו ובתיקייה, לא נמצא\n- שאלה שנייה\n') }, n11);
    check('questions: the count and the first one', /2 שאלות מחכות לך: האם תקנות הגהות/.test(a2.text), a2.text);
    const a3 = assistantLine({ text: rq }, Date.parse('2026-10-18T05:00:00Z'));
    check('nothing closed in 7 days (18/10): red', a3.red && /לא סגר אף פער/.test(a3.text), a3);
    check('the edge: closed on 11/10, read on 18/10 08:00 (7 days): still counted', !assistantLine({ text: rq.replace(/08\/10\/2026/g, '11/10/2026') }, Date.parse('2026-10-18T05:00:00Z')).red);
    const longQ = assistantLine({ text: rq.replace('(הסבר)\n', '(הסבר)\n- ' + 'א'.repeat(300) + '\n') }, n11);
    check('a long question is cut', longQ.text.length < 160 && /\.\.\.$/.test(longQ.text), longQ.text.length);
    check('read failed: red with the reason', assistantLine({ error: 'HTTP 401' }, n11).red && assistantLine({ error: 'HTTP 401' }, n11).text === 'העוזר השבוע: התור לא נקרא (HTTP 401)');
    check('no token: no line', assistantLine(null, n11) === null && (await assistantQueue({})) === null);
    const h2 = digestHtml(digestOf([], '2026-10-11'), '2026-10-11', { meeting: '2026-10-13', deckAt: '', watchOpen: [], asst: a3 });
    check('in the mail, red', /color:#b91c1c;font-weight:bold">העוזר השבוע/.test(h2));
    check('no assistant meta: no line', !/העוזר השבוע/.test(digestHtml(digestOf([], '2026-10-04'), '2026-10-04', { meeting: '2026-10-06', deckAt: '', watchOpen: [] })));
  }

  {
    // The annual training plan (15/10/2026): the same rows as train-plan-test.js, the same answer as _tpState.
    const fs0 = await import('fs');
    const plan = [
      { yr: 2026, n: 28, t: 'הדרכות בטיחות', q: '1,3', done: [] },
      { yr: 2026, n: 1, t: 'GMP והגיינה אישית', q: '2', done: [] },
      { yr: 2026, n: 10, t: 'הדרכת ביטחון', q: '2', done: [] },
      { yr: 2026, n: 12, t: 'HACCP', q: '1', done: [] },
      { yr: 2026, n: 5, t: 'OPRP1', q: '4', done: [] },
      { yr: 2026, n: 9, t: 'כיולים', q: '2', done: [{ d: '2026-04-20', by: 'x' }] },
      { yr: 2026, n: 11, t: 'אלרגנים', q: null, done: [] },
      { yr: 2025, n: 3, t: 'CCP2', q: '1', done: [] },
    ];
    const talks = [
      { kind: 'annual', closed_at: '2026-04-20T09:00:00Z', first_closed_at: '2026-02-10T09:00:00Z', subjects: 'חשמל' },
      { kind: 'quality', closed_at: '2026-05-01T09:00:00Z', subjects: 'GMP והיגיינה אישית\nאלרגנים' },
    ];
    const p = planLate(plan, talks, '2026-10-15');
    check('plan: 28 (Q3 missed), 12 (Q1, its talk never closed) and 10 (the closed quality talk is not on its subject) late; 1 by a closed talk and 9 by hand done; last year and no-quarter items left out', p.late.map((r) => r.n).join() === '10,12,28' && p.done === 2 && p.planned === 6, [p.late.map((r) => r.n), p.done, p.planned]);
    const l = planLateLine(plan, talks, '2026-10-15');
    check('plan: one red line naming the late items and the count done', l && l.red && /08\.01/.test(l.text) && /3 סעיפים באיחור/.test(l.text) && /10 הדרכת ביטחון, 12 HACCP, 28 הדרכות בטיחות/.test(l.text) && /בוצעו 2 מתוך 6/.test(l.text), l);
    { // 30/12/2026: the joint annual training holds quality topics too, and a trial counts nowhere
      const pl = [{ yr: 2027, n: 12, t: 'HACCP', q: '1', done: [] }, { yr: 2027, n: 28, t: 'x', q: '1', done: [] }], j = { kind: 'annual', title: 'הדרכה שנתית לשנת 2027', closed_at: '2027-01-12T12:00:00Z', subjects: 'חשמל\nHACCP' };
      const late = (tk) => planLate(pl, [tk], '2027-05-01').late.map((r) => r.n).join();
      check('plan: a quality topic of the joint annual training is done, one it does not hold is not', late(j) === '' && late({ ...j, subjects: 'חשמל' }) === '12', [late(j)]);
      check('plan: a quality training alone does not do the general safety training', late({ ...j, kind: 'quality' }) === '28');
      check('plan: a trial training does nothing; a title that only holds the word later counts', late({ ...j, title: 'ניסיון - הדרכה שנתית לשנת 2027' }) === '12,28' && late({ ...j, title: 'הדרכה עם ניסיון' }) === '');
    }
    check('plan: nothing late = no line', planLateLine(plan, talks, '2026-02-15') === null && planLateLine([], [], '2026-10-15') === null);
    const html = digestHtml(digestOf([], '2026-10-15'), '2026-10-15', { meeting: '2026-10-20', deckAt: '', watchOpen: [], plan: l });
    check('plan: the line is in the mail', html.includes('12 HACCP'));
    check('plan: read from the server, this year only, closed talks only', /train_plan\?select=yr,n,t,q,done&yr=eq\./.test(fs0.readFileSync(new URL('../../functions/api/weekly-digest.js', import.meta.url), 'utf8')) && /closed_at=not\.is\.null&kind=in\.\(annual,quality\)/.test(fs0.readFileSync(new URL('../../functions/api/weekly-digest.js', import.meta.url), 'utf8')));
  }
  {
    // 20/10/2026: open findings with no required action wait for the manager's approval of the suggestion.
    const hz = [{ n: 31, s: '\u05e4\u05ea\u05d5\u05d7', action: '' }, { n: 32, s: '\u05e1\u05d2\u05d5\u05e8', action: '' }, { n: 33, s: '\u05e4\u05ea\u05d5\u05d7', action: 'fix it' }];
    const tr = [{ num: 16, ok: false, t: 2, s: '\u05e4\u05ea\u05d5\u05d7', action: null }, { num: 8, ok: false, t: 2, s: '\u05e0\u05e1\u05d2\u05e8', action: '' }, { num: 9, ok: true, t: 2, s: '', action: '' }, { num: 10, ok: false, t: 8, s: '\u05e4\u05ea\u05d5\u05d7', action: '' }];
    const pa = pendingActionsLine(hz, tr);
    check('pending actions: open manager hazard and open trustee finding without action, nothing else', pa && /: 2 /.test(pa.text) && /31, \u05e0-16\./.test(pa.text) && !/32|\u05e0-8|\u05e0-9|\u05e0-10/.test(pa.text), pa);
    check('pending actions: none = no line', pendingActionsLine([hz[2]], [tr[1]]) === null);
    const html = digestHtml(digestOf([], '2026-10-20'), '2026-10-20', { pendAct: pa });
    check('pending actions: the line is in the mail', html.includes('\u05e0-16'));
  }
  {
    // 22/11/2026: the height approvals, the same rule as _trNoScore (the name holds "גובה").
    const TRR = [{ id: 'a', n: 'עבודה בגובה', w: 'ב', e: plus(-3) }, { id: 'b', n: 'עבודה בגובה', w: 'א', e: plus(10) }, { id: 'c', n: 'עבודה בגובה', w: 'ג', e: plus(31) }, { id: 'd', n: 'מלגזה', w: 'ד', e: plus(-1) }, { id: 'e', n: 'עבודה בגובה', w: 'ה', e: null }];
    const hl = heightOf(TRR, TODAY);
    check('trHeight pairs: 3 real names that match, 3 that do not', ['עבודה בגובה', 'רענון עבודה בגובה', 'הדרכת עבודה בגובה - קבלן'].every((n) => trHeight({ n })) && !['מלגזה', 'עזרה ראשונה', 'אמוניה - הדרכה שנתית'].some((n) => trHeight({ n })) && !trHeight(null));
    check('heightOf: only height rows within 30 days, expired first, no date left out', hl.map((x) => x.w).join() === 'ב,א' && hl[0].days === -3, hl);
    const ex = expiringOf([['הדרכה', ['n'], ['w'], TRR, undefined, 'tr'], ['מסמך', ['n'], ['o'], [{ id: 'x', n: 'אישור גובה של הקבלן', e: plus(2) }], undefined, 'docs']], TODAY);
    check('expiringOf: a tr height row is out, another training stays, a document named height stays', ex.length === 2 && ex.some((x) => x.name === 'מלגזה') && ex.some((x) => x.label === 'מסמך'), ex);
    const hh = heightHtml(hl, TODAY);
    check('heightHtml: both parts, the dates as DD/MM/YYYY, keyboard characters only', /פג תוקף \(1\)/.test(hh) && /יפוג ב-30 יום \(1\)/.test(hh) && hh.includes('01/10/2026') && hh.includes('14/10/2026') && !/[—–־«»“”…•→←]/.test(hh), hh.slice(0, 300));
    check('heightSubject: the counts', /1 פגו, 1 יפוגו ב-30 יום/.test(heightSubject(hl, TODAY)));
    // 29/11/2026 (Michael: most are contractors; "show only the known Tapugan employees"): contractor tag, and a name that is not in emp
    const HR = (w, c, d) => ({ id: w, n: 'עבודה בגובה', w, c, e: plus(d) });
    const EMP = ['דוד כהן', 'רות לוי', 'Yossi Barak'];
    const sp = heightSplit([HR('דוד כהן', 'בטיחות', -5), HR('כהן דוד', 'בטיחות', -4), HR('פלוני אלמוני', 'בטיחות', -3), HR('רות לוי', 'קבלן: נגב אקולוגיה', -2), HR('לוי', 'בטיחות', 10), HR('yossi barak', undefined, 12)], TODAY, EMP);
    check('heightSplit: shown = in the register (any word order, a surname alone, Latin lower case), not a contractor tag; skipped counted (28/11)', sp.list.map((x) => x.w).join() === 'דוד כהן,כהן דוד,לוי,yossi barak' && sp.skipped === 2, sp);
    check('heightSplit: a contractor tag alone drops the row even when the name is in the register', heightSplit([HR('רות לוי', 'קבלן: ט.ד.י. משאבים', -2)], TODAY, EMP).list.length === 0);
    check('heightSplit: a register that could not be read (null) drops nothing by name, only the tag', (() => { const r = heightSplit([HR('פלוני אלמוני', 'בטיחות', -3), HR('מישהו', 'קבלן: נגב אקולוגיה', -3)], TODAY, null); return r.list.length === 1 && r.skipped === 1; })() && empKnown('x', undefined) === true && empKnown('', ['דוד כהן']) === false);
    const hs2 = heightHtml(sp.list, TODAY, sp.skipped);
    check('heightHtml: the skipped line has the count and no names; none skipped = no line', /2 לא הוצגו: מסומנים קבלן, או שאינם ברשימת העובדים/.test(hs2) && !hs2.includes('פלוני') && !/לא הוצגו/.test(heightHtml(sp.list, TODAY, 0)) && !/לא הוצגו/.test(heightHtml(sp.list, TODAY)));
  }

  console.log('\nan accident investigation left open is in the weekly mail (25/12/2026, integration matrix gap 3)');
  { const WD = await import('./_build/weekly-digest.mjs');
    const iso = (n) => new Date(Date.now() + n * 86400e3).toISOString();
    const inc = [{ id: 'a', dt: iso(-40), created_at: iso(-39), s: '\u05e4\u05ea\u05d5\u05d7', dy: 2, w: 'WORKER-NAME', d: 'FREE-TEXT' }, { id: 'b', dt: iso(-1), created_at: iso(-1), s: '\u05e4\u05ea\u05d5\u05d7' }, { id: 'c', dt: iso(-90), created_at: iso(-90), s: '\u05e1\u05d2\u05d5\u05e8' }];
    let c = await call({ open: { inc } }, { force: true }, 'nsec');
    const html = c.w.mails.length ? c.w.mails[0].message.body.content : '';
    check('gap 3: the weekly mail says one investigation is open, and since when (DD/MM/YYYY)', /\u05ea\u05d7\u05e7\u05d9\u05e8 \u05ea\u05d0\u05d5\u05e0\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05db\u05d1\u05e8 (39|40|41) \u05d9\u05de\u05d9\u05dd\. \(\u05de-\d{2}\/\d{2}\/\d{4}\)/.test(html), html.slice(0, 600));
    check('gap 3: no name and no description of the accident in the mail', !/WORKER-NAME|FREE-TEXT/.test(html));
    const u = (c.w.openUrls || []).find((x) => x.includes('/inc?')) || '';
    check('gap 3: the read asks only for id, time, state', /select=id,dt,created_at,s&/.test(u), u);
    c = await call({ open: { inc: [inc[1], inc[2]] } }, { force: true }, 'nsec');
    check('gap 3: nothing open over 3 days = no line', c.w.mails.length > 0 && !/\u05ea\u05d7\u05e7\u05d9\u05e8/.test(c.w.mails[0].message.body.content));
    c = await call({ openFail: 'inc' }, { force: true }, 'nsec');
    check('gap 3: the read fails: the mail still goes, without the line', c.j && c.j.sent === true && !/\u05ea\u05d7\u05e7\u05d9\u05e8/.test(c.w.mails[0].message.body.content), c.j);
    check('gap 3: digestHtml takes the line from meta.incOpen', typeof WD.digestHtml === 'function' && /INC-LINE/.test(WD.digestHtml(digestOf([], '2026-12-27'), '2026-12-27', { incOpen: { text: 'INC-LINE' } })) && !/INC-LINE/.test(WD.digestHtml(digestOf([], '2026-12-27'), '2026-12-27', {})));
  }

  console.log('\nan open near-miss report is in the weekly mail (25/12/2026, integration matrix gap 4)');
  { const WD = await import('./_build/weekly-digest.mjs');
    const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
    const nm = [{ id: 'a', d: day(-30), s: '\u05e4\u05ea\u05d5\u05d7', descr: 'FREE-TEXT', rep: 'REPORTER-NAME' }, { id: 'b', d: day(-2), s: '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' }, { id: 'c', d: day(-90), s: '\u05e1\u05d2\u05d5\u05e8' }, { id: 'e', d: day(-400), s: '\u05e0\u05e1\u05d2\u05e8' }, { id: 'f', d: day(-300), s: '\u05e1\u05d2\u05d5\u05e8 ' }];
    let c = await call({ open: { near_miss: nm } }, { force: true }, 'nsec');
    const html = c.w.mails.length ? c.w.mails[0].message.body.content : '';
    // 25/12/2026 (Michael: "in the morning only new ones, in the weekly mail all of them"): the mail counts the report of 30 days ago too
    check('review: the mail counts every open report, old ones too, and never says "the last two weeks"; a row closed in other words is closed', /\u05e4\u05ea\u05d5\u05d7\u05d9\u05dd: 2\. /.test(html) && !/\u05de\u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05d9\u05dd/.test(html) && !/40\d \u05d9\u05de\u05d9\u05dd/.test(html), html.slice(0, 600));
    check('gap 4: the weekly mail counts the open reports and dates the oldest (DD/MM/YYYY)', /\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd: 2\. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: (29|30|31) \u05d9\u05de\u05d9\u05dd\. \(\u05d4\u05d9\u05e9\u05df \u05de-\d{2}\/\d{2}\/\d{4}\)/.test(html), html.slice(0, 700));
    check('gap 4: no text of the report and no name in the mail', !/FREE-TEXT|REPORTER-NAME/.test(html));
    const u = (c.w.openUrls || []).find((x) => x.includes('/near_miss?')) || '';
    check('gap 4: the read asks only for id, day, state, arrival', /select=id,d,s,received_at&/.test(u), u);
    c = await call({ open: { near_miss: [nm[2]] } }, { force: true }, 'nsec');
    check('gap 4: all closed = no line', c.w.mails.length > 0 && !/\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7/.test(c.w.mails[0].message.body.content));
    c = await call({ openFail: 'near_miss' }, { force: true }, 'nsec');
    check('gap 4: the read fails: the mail still goes, without the line', c.j && c.j.sent === true && !/\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7/.test(c.w.mails[0].message.body.content), c.j);
    check('gap 4: digestHtml takes the line from meta.nmOpen', /NM-LINE/.test(WD.digestHtml(digestOf([], '2026-12-27'), '2026-12-27', { nmOpen: { text: 'NM-LINE' } })) && !/NM-LINE/.test(WD.digestHtml(digestOf([], '2026-12-27'), '2026-12-27', {})));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
})();

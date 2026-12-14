// "Waiting for another" items gone quiet for 7 days in the morning update (14/12/2026, Fable report via the main chat; method.md 9):
// staleLine in wa-morning.js, and buildBrief carrying it in the full and the one-line (compact) update. Up to 3; a draft, never a send.
import { staleLine, buildBrief } from './_build/wa-morning.mjs';
import { openLists } from './_build/_open.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOWMS = Date.parse('2026-12-14T05:00:00.000Z'), D = (n) => new Date(NOWMS - n * 86400000).toISOString(), T = '2026-12-14';
const rec = JSON.stringify([
  { id: 'o-1', at: D(10), state: 'other', who: 'ספק הגלאים', what: 'הצעת מחיר על גלאי גז', src: 'מייל', hist: [{ at: D(10), to: 'other' }] },
  { id: 'o-2', at: D(9), state: 'other', who: 'הנדסה', what: 'תכנית תחזוקה לדודים', src: 'ישיבה', hist: [{ at: D(9), to: 'other' }] },
  { id: 'o-3', at: D(8), state: 'other', who: 'רכזת ההדרכות', what: 'טופס ההדרכה החתום', src: 'מייל', hist: [{ at: D(8), to: 'other' }] },
  { id: 'o-4', at: D(12), state: 'other', who: 'קבלן', what: 'אישור עבודה בגובה', src: 'מייל', hist: [{ at: D(12), to: 'other' }] },
  { id: 'o-5', at: D(2), state: 'other', who: 'צחי', what: 'תשובה על ההדממה', src: 'Teams', hist: [{ at: D(2), to: 'other' }] },
  { id: 'o-6', at: D(20), state: 'me', what: 'לחתום על ההיתר', src: 'מייל', hist: [{ at: D(20), to: 'me' }] },
  { id: 'o-7', at: D(30), state: 'closed', who: 'x', what: 'נסגר מזמן', src: 'מייל', seen: 'Sent Items' }]);
const stale = openLists(rec, NOWMS, T).other.filter((x) => x.stale);
const line = staleLine(stale);
// pairs: in = 3 quiet "other" items (o-4, o-1, o-2: the oldest first); out = a fresh "other" (o-5), a "me" item (o-6), a closed one (o-7)
check('in: up to 3 quiet "waiting for another" items, numbered, with who and since', /1\. /.test(line) && /2\. /.test(line) && /3\. /.test(line) && !/4\. /.test(line) && line.indexOf('קבלן') >= 0 && line.indexOf('מ-02/12') >= 0, line);
check('out: a fresh one (2 days), a "waits for me" item and a closed one', line.indexOf('ההדממה') < 0 && line.indexOf('לחתום') < 0 && line.indexOf('נסגר מזמן') < 0, line);
check('the line asks for "<n> בצע" for a DRAFT, never says it sent', /טיוטת דחיפה/.test(line) && /בצע/.test(line) && !/שלחתי|נשלח/.test(line), line);
check('no long dash', !/[–—]/.test(line));
check('nothing quiet = no line', staleLine([]) === '' && staleLine(undefined) === '');
const full = buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], stale);
check('full update: the line is in it', full.indexOf('מחכה לאחר מעל 7 ימים') >= 0, full);
const comp = buildBrief([], [], T, true, [], null, null, null, false, [], [], [], null, [], stale);
check('one-line update: the line is in it, no new line', comp.indexOf('מחכה לאחר מעל 7 ימים') >= 0 && comp.indexOf('\n') < 0, comp);
const urg = buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], stale);
check('the urgent update leaves it out', urg.indexOf('מחכה לאחר') < 0, urg);
check('without stale the update is as before', buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, []) === buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], []));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

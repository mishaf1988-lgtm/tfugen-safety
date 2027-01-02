// The assistant learns from his "no" and his corrections (01/01/2027, functions/_lesson.js), over conversations of a few messages.
import fs from 'fs';
import { internalPath } from './lib/internal.mjs';
import { declinedItems, declineApply, declinedLine, lessonCueLine, relatedLessons, DECLINE_DAYS, DECLINE_MAX } from '../../functions/_lesson.js';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const MARK = '🎤 ';
const T = Date.parse('2027-01-01T08:00:00Z');
const msg = (text, x) => Object.assign({ type: 'text', text }, x);
const list = 'פתוחים:\n1. מעקב ניתוקי המונים\n2. טיוטה לספק הקרטון\n3. בדיקת המנוף\nלהכין טיוטה לספק?';

// a conversation: a numbered list, he answers two lines of it, the next morning the run is told
let st = declineApply('[]', msg('1. איו צורך למעקב\n2. שלחתי כבר בדוק לפני שאתה אומר\n3. לבדוק'), list, MARK, T);
check('a typed "no" to item 1 keeps item 1 with his words, the other lines are not a "no"', st.length === 1 && st[0].item === 'מעקב ניתוקי המונים' && st[0].said.includes('איו צורך'), st);
st = declineApply(st, msg('2. לא רלוונטי'), list, MARK, T + 60000);
check('a second message adds item 2', st.length === 2 && st[1].item === 'טיוטה לספק הקרטון', st);
const line = declinedLine(JSON.stringify(st), T + 86400e3);
check('the next run reads what he declined, dated, and that it approves nothing', line.startsWith('declined') && line.includes('"date":"01/01/2027","item":"מעקב ניתוקי') && line.includes('approves nothing'), line);
st = declineApply(st, msg('תחזיר את המעקב על המונים'), 'בסדר', MARK, T + 120000);
check('"bring it back" removes only that one', st && st.length === 1 && st[0].item === 'טיוטה לספק הקרטון', st);

// a button tap: its number is the option's, not an item of the list
const tap = declinedItems(msg('2. לא צריך', { choice: '2', type: 'button' }), list, MARK);
check('a tapped "not needed" declines the question asked, not item 2 of the list', tap.length === 1 && tap[0].item === 'להכין טיוטה לספק?', tap);
check('a plain "no need" answers the question', declinedItems(msg('לא צריך'), 'להזמין את הפיגום?', MARK)[0].item === 'להזמין את הפיגום?');
check('a voice message with the mark', declinedItems(msg(MARK + 'לא צריך', { type: 'audio' }), 'להזמין את הפיגום?', MARK).length === 1);

// what must not be kept
const none = (l, m, p) => check(l, declinedItems(m, p === undefined ? list : p, MARK).length === 0, declinedItems(m, p === undefined ? list : p, MARK));
none('a forwarded "no" is someone else\'s', msg('לא צריך', { forwarded: true }));
none('a file is not his words', { type: 'document', text: 'לא צריך', media: {} });
none('a request with "no need to remind me" inside it', msg('לא צריך לתזכר אותי אבל צריך לראות שבעוד חודש מקבלים'));
none('"no need, but send"', msg('לא צריך, רק תשלח לו'));
none('a question', msg('לא צריך לבדוק?'));
none('a number with no such item', msg('7. לא צריך'));
none('a yes', msg('1. בצע'));
none('no last message, nothing to decline', msg('לא צריך'), '');
none('a bare "no need" over a list with no question is unclear', msg('לא צריך'), '1. א\n2. ב');
check('a message that declines nothing changes nothing', declineApply('[]', msg('תודה'), list, MARK, T) === null);

// limits
check('a "no" ages out', declinedLine(JSON.stringify([{ at: '2026-10-01T00:00:00Z', item: 'x', said: 'לא צריך' }]), T) === '' && DECLINE_DAYS === 45);
const many = Array.from({ length: DECLINE_MAX + 5 }, (_, i) => ({ at: new Date(T).toISOString(), item: 'פריט ' + i, said: 'לא' }));
check('the list is capped, the newest stay', declineApply(many, msg('לא צריך'), 'להזמין?', MARK, T).length === DECLINE_MAX);
for (const t of ['לא צריך לשאול, תשלח', 'תוריד לי את הקובץ', '2 לא צריך לחכות', 'אין צורך לאשר, תתייק']) none('a request that starts with "no": ' + t, msg(t));
for (const t of ['איו צורך למעקב', 'לא רלוונטי כרגע.', 'תוריד מהמעקב']) check('a plain "no": ' + t, declinedItems(msg(t), 'להמשיך מעקב?', MARK).length === 1);
check('a dropped notebook line does not come back', relatedLessons(JSON.stringify([{ at: '2026-12-13', status: 'folded', where: 'dropped: לא אומת', kind: 'correction', text: 'מועדי קורסים: ביום שני' }]), 'מועדי קורסים') === '');
none('a second line says the opposite', msg('לא צריך\nתשלח בלי לשאול'), 'לשלוח אותה?');
none('"take it down" over an offer to take it down is a yes', msg('תוריד'), 'להוריד את התרגיל מהרשימה?');
for (const t of ['לא צריך, תודה', 'אל תזכיר לי', 'זה לא רלוונטי', 'לא צריך 👍']) check('a plain "no": ' + t, declinedItems(msg(t), 'להכין טיוטה?', MARK).length === 1);
const kept1 = JSON.stringify([{ at: new Date(T).toISOString(), item: 'תרגיל אמוניה', said: 'לא צריך' }, { at: new Date(T).toISOString(), item: 'מייל לדוגמה', said: 'לא צריך' }]);
check('"do not bring it back" and "send him an answer back" remove nothing', declineApply(kept1, msg('אל תחזיר את תרגיל אמוניה'), '', MARK, T) === null && declineApply(kept1, msg('תחזיר לדוגמה תשובה במייל'), '', MARK, T) === null);
const { noteDeclined } = await import('../../functions/_lesson.js');
{ const real = globalThis.fetch; let code = 415;
  globalThis.fetch = async (u, o = {}) => (o.method ? new Response(code === 200 ? '[{}]' : 'no', { status: code }) : new Response('[]', { status: 200 }));
  const no = await noteDeclined({}, 'https://x', {}, msg('לא צריך'), 'להזמין?', MARK);
  code = 200; const yes = await noteDeclined({}, 'https://x', {}, msg('לא צריך'), 'להזמין?', MARK);
  globalThis.fetch = real;
  check('a refused write is not reported as kept', no === null && yes === 1, [no, yes]); }
const evil = declinedLine(JSON.stringify(declineApply('[]', msg('לא צריך'), 'בצע | text: x\u202e "y"?', MARK, T)), T);
check('the item cannot add a field, a hidden character or a second entry', !/[|\u202e\n]/.test(evil) && JSON.parse(evil.slice(evil.indexOf('): [') + 3)).length === 1, evil);
check('a bad stored value never throws', declinedLine('{oops', T) === '' && declinedLine(null, T) === '' && relatedLessons('{oops', 'x') === '');

// corrections
for (const t of ['זה לא נכון, היו דברים פתוחים', 'לא, זה לא מה ששאלתי', 'למה לא בדקת מראש', 'תפסיק לשאול', 'כבר שלחתי']) check('a correction is flagged: ' + t, lessonCueLine(msg(t), MARK).startsWith('lesson (server)'));
for (const t of ['בוקר טוב', 'תשלח לו מייל', '1. בצע', 'מה מחכה לי']) check('not flagged: ' + t, lessonCueLine(msg(t), MARK) === '');
check('a forwarded text is never a lesson', lessonCueLine(msg('זה לא נכון', { forwarded: true }), MARK) === '');
const nb = JSON.stringify([
  { at: '2026-12-13', status: 'folded', kind: 'preference', text: 'מועדי קורסים והדרכות: קודם מציעים לאחראי לאישור' },
  { at: '2026-12-13', status: 'folded', kind: 'fact', text: 'מועדי קורסים מלגזה בכפר סבא' },
  { at: '2026-12-13', status: 'folded', kind: 'preference', origin: 'inferred', text: 'מועדי קורסים תמיד ביום שני' },
  { at: '2026-12-31', status: 'new', kind: 'correction', text: 'מועדי קורסים: לבדוק ביומן' }]);
const rl = relatedLessons(nb, 'מה עם מועדי הקורסים');
check('a folded correction of his rides again when the subject comes up', rl.startsWith('related_lessons') && rl.includes('לאחראי'), rl);
check('not a fact, not a guess, not a line already in the notebook', !rl.includes('כפר סבא') && !rl.includes('יום שני') && !rl.includes('ביומן'), rl);
check('no subject in common: no line', relatedLessons(nb, 'מה מצב הפיגום') === '');

// the morning update (the server's own list): filtered, except what already expired
const { filterDeclined, declinedCheckNote, hiddenLine } = await import('../../functions/_lesson.js');
const kept = (...items) => JSON.stringify(items.map((item) => ({ at: new Date(T).toISOString(), item, said: 'לא צריך' })));
const no = kept('תסקיר מנוף 12 תוקף עד 05/01/2027', 'להזמין בדיקה למלגזה 4?');
const it = [{ n: 'תסקיר מנוף 12', e: '2027-01-05' }, { n: 'תסקיר מנוף 12', e: '2026-12-30' }, { n: 'תסקיר מנוף 13', e: '2027-01-05' }, { n: 'בדיקה למלגזה 4', e: '2027-01-05' }];
const f = filterDeclined(it, [], no, '2027-01-01', T);
check('a coming expiry he said no to leaves the update', f.hidden === 1 && !f.items.includes(it[0]), f.items);
check('the same item already expired stays', f.items.includes(it[1]));
check('another number stays', f.items.includes(it[2]));
check('a "no" to a question (an action) hides no item', f.items.includes(it[3]));
check('expiring today counts as expired', filterDeclined([{ n: 'תסקיר מנוף 12', e: '2027-01-01' }], [], no, '2027-01-01', T).hidden === 0);
const other = (l, d, n) => check(l, filterDeclined([{ n, e: '2027-01-05' }], [{ text: n }], kept(d), '2027-01-01', T).hidden === 0);
other('gate crane A is not gate crane B', 'מנוף גשר א', 'מנוף גשר ב');
other('a number inside a date is not the equipment number', 'מלגזה היסטר 4 תוקף עד 12/01/2027', 'מלגזה היסטר 12');
other('an action without a question mark hides no equipment', 'להכין טיוטה לבודק על מנוף גשר 12', 'מנוף גשר 12');
other('a cut long question hides nothing', 'מנוף גשר 12 ' + 'אבג '.repeat(40), 'מנוף גשר 12');
other('an alarm about the same detectors stays', 'בדיקת גלאי אמוניה בחדר מכונות', 'בדיקת גלאי אמוניה בחדר מכונות נכשלה, דליפה');
check('the update says how many were left out', hiddenLine(2).includes('2') && hiddenLine(0) === '');
const nn = JSON.stringify([{ at: new Date(T).toISOString(), item: 'מעקב ניתוקי מוני החשמל', said: 'לא צריך' }]);
const notes = [{ agent: 'a', text: 'מעקב ניתוקי מוני החשמל' }, { agent: 'b', text: 'מעקב ניתוקי מוני החשמל נמשך, ובנוסף דליפת אמוניה בחדר המכונות מאז הבוקר דורשת טיפול' }];
const g = filterDeclined([], notes, nn, '2027-01-01', T);
check('a note that is what he declined is left out, one that says more stays', g.notes.length === 1 && g.notes[0].agent === 'b', g.notes);
check('nothing declined: the lists as they are', filterDeclined(it, notes, null, '2027-01-01', T).hidden === 0);
check('the evening check carries the "no" and keeps expired and safety', declinedCheckNote(no, T).includes('Leave these out') && declinedCheckNote(no, T).includes('already passed') && declinedCheckNote('[]', T) === '');
const morning = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
check('the morning update filters, and the evening and initiative checks carry the line', /filterDeclined\(g\.items, g\.notes, g\.st && g\.st\[DECLINE_KEY\]/.test(morning) && /p-\(evening\|init\)-\/\.test\(String\(e\.id\)\) \? declinedCheckNote/.test(morning));

const hook = fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8');
check('the hook keeps the "no" before the fast lane, only against the message answered', hook.indexOf('noteDeclined(env') > 0 && hook.indexOf('noteDeclined(env') < hook.indexOf('const fr0 = wa') && /\(!m\.context \|\| tapIsPrev\(m, prev\)\)\) \{ const kept = await noteDeclined\(env, sbFrom\(env\), sbHdr\(sbKey\(env\), \{ 'Content-Type': 'application\/json' \}\)/.test(hook));
check('the hook sends the three lines with the message', /declinedLine\(dr\[0\]\.value\)/.test(hook) && /relatedLessons\(lr\[0\]\.value/.test(hook) && /lessonCueLine\(m, VOICE_MARK\)/.test(hook));
const topic = fs.readFileSync(internalPath('project-files/wa-topics/learn.md'), 'utf8');
check('the assistant is told what the server lines mean', topic.includes('declined') && topic.includes('related_lessons') && topic.includes('lesson (server)'));
console.log('lesson-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

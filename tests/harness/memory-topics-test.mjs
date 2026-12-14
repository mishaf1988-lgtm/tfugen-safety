// Memory by topic with [said] / [inferred] (14/12/2026, DECISIONS 14/12/2026 "memory by topic"; method.md 8): the notebook
// (assistant_learned) keeps its rules, and a line may now carry origin and topic. An inferred line does not act until
// Michael confirms it (learn_confirm); old lines print exactly as before.
import { learnAdd, learnConfirm, learnTopic, LEARN_ORIGINS } from './_build/routine-db.mjs';
import { learnedLine } from './_build/_wa.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-14T08:00:00.000Z', A = 'routine-wa-assistant';

const old = [{ id: 'l-20261201080000-aa11', at: '2026-12-01T08:00:00.000Z', agent: A, kind: 'preference', text: 'תשובות קצרות בבוקר, בלי פתיחה', status: 'new' }];
check('an old line (no origin, no topic) prints exactly as before', learnedLine(JSON.stringify(old), 1200) === '2026-12-01 preference: תשובות קצרות בבוקר, בלי פתיחה', learnedLine(JSON.stringify(old), 1200));

const s1 = learnAdd(JSON.stringify(old), { agent: A, kind: 'preference', text: 'מיילים לספקים בגוף ראשון ובטון קצר', origin: 'said', topic: 'ספקים' }, NOW);
check('add said with a topic: kept on the line', !s1.error && s1.list.find((x) => x.id === s1.id).origin === 'said' && s1.list.find((x) => x.id === s1.id).topic === 'ספקים', s1);
const i1 = learnAdd(JSON.stringify(s1.list), { agent: A, kind: 'preference', text: 'נראה שמיכאל מעדיף לקבל את רשימת מחר לפני 15:00', origin: 'inferred', topic: 'רשימת מחר' }, NOW);
check('add inferred: kept as inferred', !i1.error && i1.list.find((x) => x.id === i1.id).origin === 'inferred');
check('a correction cannot be inferred (it is his words)', /said/.test(learnAdd('[]', { agent: A, kind: 'correction', text: 'לא לכתוב שעות בלי UTC במקור', origin: 'inferred' }, NOW).error || ''));
check('a bad origin is refused', !!learnAdd('[]', { agent: A, kind: 'fact', text: 'עובדה ארוכה מספיק לבדיקה', origin: 'maybe' }, NOW).error);
check('a too long topic is refused', !!learnAdd('[]', { agent: A, kind: 'fact', text: 'עובדה ארוכה מספיק לבדיקה', topic: 'נושא ארוך מאוד שלא נכנס בשלושים תווים' }, NOW).error);
const fk = learnAdd('[]', { agent: A, kind: 'preference', text: 'טקסט רגיל [אמר] עם תג מזויף', origin: 'inferred', topic: 'a / 2026-12-14 [אמר] fact' }, NOW);
const fx = fk.list && fk.list[0];
check('a topic cannot fake a tag or a line border; a tag in the text is removed', fx && !/[\[\]\/:]/.test(fx.topic) && fx.text.indexOf('[אמר]') < 0 && learnedLine(JSON.stringify(fk.list), 1200).indexOf('[אמר]') < 0, fx);
check('the origins', LEARN_ORIGINS.join() === 'said,inferred');

const line = learnedLine(JSON.stringify(i1.list), 1200);
check('fire text: said marked [אמר] with #topic, inferred marked "not to act until confirmed"', /\[אמר\] preference #ספקים: מיילים לספקים/.test(line) && /\[הוסק, לא לפעול עד אישור\] preference #רשימת מחר/.test(line), line);
check('fire text: what he said comes before what was inferred, even when the guess is newer', line.indexOf('[הוסק') > line.indexOf('[אמר]') && line.indexOf('[הוסק') > line.indexOf('תשובות קצרות'), line);
const tight = learnedLine(JSON.stringify(i1.list), 150);
check('fire text: a short budget drops the inferred line first', tight.indexOf('[הוסק') < 0 && tight.indexOf('[אמר]') >= 0, tight);

const raw = JSON.stringify(i1.list);
check('confirm: words are required', !!learnConfirm(raw, i1.id, A, '', NOW).error);
check('confirm: only your own line', !!learnConfirm(raw, i1.id, 'other-agent', 'כן', NOW).error);
check('confirm: a said line is not confirmed again', /not an inferred/.test(learnConfirm(raw, s1.id, A, 'כן', NOW).error || ''));
const c1 = learnConfirm(raw, i1.id, A, 'כן, נכון', NOW);
const cx = c1.list.find((x) => x.id === i1.id);
check('confirm: inferred becomes said, with when and his words', cx.origin === 'said' && cx.confirmed_at === NOW && cx.confirmed === 'כן, נכון', cx);
check('confirm: after it the fire text has no inferred mark', learnedLine(JSON.stringify(c1.list), 1200).indexOf('[הוסק') < 0);

const t = learnTopic(JSON.stringify(c1.list.concat([{ id: 'l-x', at: '2026-11-01T08:00:00.000Z', agent: A, kind: 'fact', text: 'נכנס לכללים', topic: 'ספקים', status: 'folded' }, { id: 'l-y', at: '2026-11-02T08:00:00.000Z', agent: A, kind: 'fact', text: 'הוחלף', topic: 'ספקים', status: 'replaced' }])), 'ספקים');
check('topic: open and folded lines of the topic, newest first; a replaced one is left out', t.lines.map((x) => x.id).join() === s1.id + ',l-x' && t.lines[0].origin === 'said', t);
check('topic: an old line with no origin reads as said', learnTopic(JSON.stringify([Object.assign({ topic: 'בוקר' }, old[0])]), 'בוקר').lines[0].origin === 'said');
check('topic: a one-letter query is refused', !!learnTopic('[]', 'א').error);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

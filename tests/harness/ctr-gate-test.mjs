// The plant shutdown (11/12/2026, Michael: "do it: only in the shutdown dates"): a contractor's work in the shutdown
// dates lacks, before approval, an approved contractor and every named worker signed on the contractor instructions.
// Outside the dates nothing changes. Pure checks, and the approval path (decideCore) takes the lines fresh.
import fs from 'fs';
import { ctrGate, gateEvent, workerNames, CG_MARK, CTR_GATE_EVENTS, CG_UNREAD } from './_build/works.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const BAD = /[—–־«»“”‘’→←…]/;
const W = (o) => Object.assign({ who: 'ctr', con: 'אלקטרו בע"מ', ds: '2027-01-12', de: '2027-01-14', wkr: 'רון לוי, דני כהן' }, o || {});
const LINKS = [
  { id: 'c1', company: 'אלקטרו', status: 'approved', de: '2027-01-20', until: '2027-01-20', talk: 'ctr-c0000001', ev: 'stop-2027-01' },
  { id: 'c2', company: 'צבע וגובה', status: 'filled', de: '2027-01-20', talk: 'ctr-c0000002' },
];
const READS = [{ talk_id: 'ctr-c0000001', emp_name: 'לוי רון' }, { talk_id: 'ctr-c0000001', emp_name: 'דני  כהן' }, { talk_id: 'ctr-c0000002', emp_name: 'משה' }];
const REG = [{ n: 'מנופי הצפון', e: '2027-12-31', s: 'פעיל', tr: 'הוכשר' }];

console.log('which works are in the shutdown');
check('the event is 11/01/2027 to 31/01/2027', CTR_GATE_EVENTS[0].ds === '2027-01-11' && CTR_GATE_EVENTS[0].de === '2027-01-31');
check('a contractor work inside', !!gateEvent(W()));
check('a work that only touches the first day', !!gateEvent(W({ ds: '2027-01-05', de: '2027-01-11' })));
check('a work before the shutdown is not checked', !gateEvent(W({ ds: '2027-01-01', de: '2027-01-10' })) && ctrGate(W({ ds: '2027-01-01', de: '2027-01-10', con: 'זר' }), [], [], []).length === 0);
check('the factory\'s own workers are not checked', !gateEvent(W({ who: 'emp' })));

console.log('the contractor and his workers');
check('approved and both signed (names in another order, extra space) = fine', ctrGate(W(), LINKS, READS, []).length === 0, ctrGate(W(), LINKS, READS, []));
const one = ctrGate(W({ wkr: 'רון לוי, יוסי אברהם' }), LINKS, READS, []);
check('a worker who did not sign is named', one.length === 1 && one[0].indexOf('יוסי אברהם') >= 0 && one[0].indexOf(CG_MARK) === 0, one);
const notOk = ctrGate(W({ con: 'צבע וגובה', wkr: 'משה' }), LINKS, READS, []);
check('filled but not approved = not approved, and his signatures do not count yet', notOk.length === 2 && /לא מאושר/.test(notOk[0]) && /לא חתמו/.test(notOk[1]), notOk);
check('a signature of another company does not count', ctrGate(W({ wkr: 'משה' }), LINKS, READS, []).some((x) => /משה/.test(x)));
check('no names of workers = a line', ctrGate(W({ wkr: '' }), LINKS, READS, []).some((x) => /חסרים שמות העובדים/.test(x)));
const regOnly = ctrGate(W({ con: 'מנופי הצפון', wkr: 'אבי' }), LINKS, READS, REG);
check('in the register without a red flag counts as approved, but his worker must still have signed', regOnly.length === 1 && /לא חתמו/.test(regOnly[0]), regOnly);
check('an approval that ends before the work = not approved', ctrGate(W({ ds: '2027-01-25', de: '2027-01-26' }), LINKS, READS, []).some((x) => /לא מאושר/.test(x)));
check('workers split on commas and "ו"', workerNames('רון, דני ו משה;אבי').length === 4);
check('signatures of a request that is not approved do not count', ctrGate(W({ wkr: 'משה' }), [LINKS[0], { company: 'אלקטרו', status: 'filled', talk: 'ctr-c0000009' }], [{ talk_id: 'ctr-c0000009', emp_name: 'משה' }], []).some((x) => /לא חתמו/.test(x)));
check('every line is keyboard characters only', [].concat(one, notOk, regOnly, [CG_UNREAD]).every((x) => !BAD.test(x)));

console.log('the approval takes the lines fresh');
const src = fs.readFileSync(new URL('../../functions/api/works.js', import.meta.url), 'utf8');
const dc = src.slice(src.indexOf('async function decideCore'), src.indexOf('async function decideCore') + 2400);
check('decideCore drops stored shutdown lines and checks again', /filter\(\(x\) => x\.indexOf\(CG_MARK\) !== 0\)/.test(dc) && /ctrGate\(d\.w,/.test(dc) && dc.indexOf('ctrGate(') < dc.indexOf("return { err: 'gate'") && dc.indexOf("return { err: 'gate'") > 0);
check('a failed read blocks (CG_UNREAD), never lets through', /: \[CG_UNREAD\]/.test(dc));

check('the WhatsApp approval does not stop on a stored shutdown line', /const bg = b\.st\.gate\.filter\(\(x\) => x\.indexOf\(CG_MARK\) !== 0\)/.test(src));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

// The daily initiative and the quiet holiday (01/01/2027). Pure functions only, nothing leaves.
import { chagIL, weekendIL, quietIL, eveningAdd, isoWeekAdd, initiativeAdd, INIT_HOUR, INIT_CHECK, LEAD_NOTE } from './_build/_wa.mjs';
import { proTypeOf } from './_build/_proactive.mjs';

let passed = 0, failed = 0;
const check = (label, cond, detail) => { if (cond) { passed++; console.log('  \u2713 ' + label); } else { failed++; console.log('  \u2717 ' + label + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); } };
const at = (d) => Date.parse(d + 'T10:00:00Z');
// 2027: Pesach 22/04 and 28/04, Independence Day 12/05 (Wed), Shavuot 11/06 (Fri), Rosh Hashana 02-03/10, Yom Kippur 11/10, Sukkot 16/10, 23/10
const chag = ['2027-04-22', '2027-04-28', '2027-05-12', '2027-06-11', '2027-10-02', '2027-10-03', '2027-10-11', '2027-10-16', '2027-10-23'];
check('the holidays of 2027 are holidays', chag.every((d) => chagIL(at(d))), chag.filter((d) => !chagIL(at(d))));
const plain = ['2027-01-03', '2027-04-21', '2027-04-25', '2027-05-11', '2027-05-13', '2027-10-04', '2027-12-26'];
check('a plain day, a holiday eve and the middle days are not', plain.every((d) => !chagIL(at(d))), plain.filter((d) => chagIL(at(d))));
// Independence Day moves: 2025 (5 Iyar on Saturday, kept Thursday 01/05), 2024 (Monday, kept Tuesday 14/05)
check('Independence Day moved off Saturday and off Monday', chagIL(at('2025-05-01')) && !chagIL(at('2025-05-03')) && chagIL(at('2024-05-14')) && !chagIL(at('2024-05-13')));
check('a holiday on a weekday is quiet like Saturday', weekendIL(at('2027-10-11')) && quietIL(at('2027-10-11')) && !weekendIL(at('2027-10-12')));

const run = (d, dow, extra) => initiativeAdd('[]', d, dow, INIT_HOUR, d + 'T09:00:00.000Z', null, extra);
const one = run('2027-01-04', 1);
check('a working day at 11:00: one check, fired at once', one && one.length === 1 && one[0].id === 'p-init-20270104' && one[0].check === INIT_CHECK + LEAD_NOTE && one[0].check_at === one[0].reminded_at, one);
check('never twice in a day', initiativeAdd(JSON.stringify(one), '2027-01-04', 1, INIT_HOUR, 'x', null) === null);
check('not at another hour, not on Friday or Saturday', initiativeAdd('[]', '2027-01-04', 1, INIT_HOUR - 1, 'x', null) === null && run('2027-01-01', 5) === null && run('2027-01-02', 6) === null);
check('not on a holiday and not on its eve', run('2027-10-11', 1) === null && run('2027-10-10', 0) === null && run('2027-10-12', 2) !== null);
check('INITIATIVE=off turns it off', run('2027-01-04', 1, { INITIATIVE: 'off' }) === null);
check('paused reminders = no initiative', initiativeAdd('[]', '2027-01-04', 1, INIT_HOUR, 'x', { reminder: { mode: 'off' } }) === null);
check('no evening list and no ISO review on a holiday', eveningAdd('[]', '2027-10-11', 1, 15, 'x') === null && isoWeekAdd('[]', '2027-10-03', 0, 10, 'x') === null);
const row = (ref) => ({ ts: '2027-01-04T09:05:00Z', channel: 'whatsapp', payload: { ref, kind: 'agent' } });
check('the monthly count sees it as its own kind', proTypeOf(row('promise:p-init-20270104')) === 'initiative' && proTypeOf(row('promise:p-iso-20270103')) === null);
// wired into the 5-minute watch, next to the evening list
import { readFileSync } from 'node:fs';
import { dueNow } from './_build/wa-morning.mjs';
check('the watch adds it', /promiseCas\(env, \(cur\) => initiativeAdd\(/.test(readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8')));
check('no morning update on a holiday, as usual the day after', !dueNow(new Date('2027-10-11T04:30:00Z')) && dueNow(new Date('2027-10-12T04:30:00Z')));
console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

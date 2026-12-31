// law_check / std_check (31/12/2026): what reaches the two public sources, what comes back, and that a failed or
// changed source is an error and never "not found".
import { readFileSync } from 'node:fs';
import { cleanName, cleanStd, lawCheck, stdCheck, KNS, CKAN, RES_STD } from './_build/_lawstd.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const TI = '\u05ea"\u05d9 ';
let asked = [];
const answer = (status, body) => { asked = []; globalThis.fetch = async (u) => { asked.push(new URL(u)); return { status, json: async () => body }; }; };

console.log('\n1. what is accepted');
check('a law name keeps Hebrew, quotes and brackets; control and filter characters are dropped', cleanName('\u05e4\u05e7\u05d5\u05d3\u05d4 [\u05e0\u05d5\u05e1\u05d7] $filter=1&x') === '\u05e4\u05e7\u05d5\u05d3\u05d4 [\u05e0\u05d5\u05e1\u05d7] filter 1 x', cleanName('\u05e4\u05e7\u05d5\u05d3\u05d4 [\u05e0\u05d5\u05e1\u05d7] $filter=1&x'));
check('too short or too long is refused', cleanName('ab') === null && cleanName('a'.repeat(81)) === null);
check('a standard number: plain, ' + 'with the Hebrew prefix or SI; words are refused', cleanStd('129') === '129' && cleanStd(TI + '129') === '129' && cleanStd('SI 129') === '129' && cleanStd('129 x') === null && cleanStd('') === null);

console.log('\n2. law');
answer(200, { value: [{ IsraelLawID: 1, Name: 'A', LawValidityDesc: '\u05ea\u05e7\u05e3', LatestPublicationDate: '2017-07-12T00:00:00' }, { IsraelLawID: 2, Name: 'B', LawValidityDesc: '\u05d1\u05d8\u05dc' }] });
let r = await lawCheck("a'b) or (true");
check('only the Knesset path; a quote is doubled inside the filter', asked[0].href.startsWith(KNS) && asked[0].searchParams.get('$filter') === "substringof('a''b) or (true',Name)", asked[0].searchParams.get('$filter'));
check('in force and repealed are told apart, and the note says regulations were not checked', r.ok && r.matches[0].in_force === true && r.matches[1].in_force === false && r.matches[0].last_publication === '2017-07-12' && /\u05ea\u05e7\u05e0\u05d5\u05ea/.test(r.note), r);
answer(503, {});
r = await lawCheck('abc');
check('a failed source is an error, not an empty list', r.ok === false && !r.matches && /503/.test(r.error), r);

console.log('\n3. standard');
const rec = (n) => ({ standard_number: TI + n, standard_name: 'N' + n, standard_edition: 'x', validity_to: 'v', mandatory_sections: 'all', amendments: '-' });
answer(200, { success: true, result: { total: 3, records: [rec('129'), rec('1290'), rec('129 \u05d7\u05dc\u05e7 2')] } });
r = await stdCheck(TI + '129');
check('129 matches 129 and its parts, not 1290', r.ok && r.matches.map((m) => m.name).join() === 'N129,N129 \u05d7\u05dc\u05e7 2', r.matches);
check('the number is never sent out; only the fixed resource', asked[0].href.startsWith(CKAN) && asked[0].searchParams.get('resource_id') === RES_STD && !asked[0].searchParams.has('q'));
answer(200, { success: true, result: { total: 70, records: Array.from({ length: 70 }, (_, i) => rec('900 \u05d7\u05dc\u05e7 ' + i)) } });
r = await stdCheck('900');
check('a cut list says so', r.matches.length === 60 && r.total === 70 && r.more === true, [r.total, r.more]);
answer(200, { success: true, result: { total: 0, records: [] } });
r = await stdCheck('129');
check('an empty or changed list is an error, not "not found"', r.ok === false, r);

console.log('\n4. the server op');
const db = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
check('routine-db takes law_check(name) and std_check(number) and no other field', /body\.op === 'law_check' \|\| body\.op === 'std_check'/.test(db) && /\['op', 'agent', 'why', field\]/.test(db));

console.log('\n5. a permit has many conditions');
const { taskOpenDup } = await import('./_build/routine-db.mjs');
const C = '\u05ea\u05e0\u05d0\u05d9 ';
const have = [{ id: 'a', status: 'x', title: C + '3 A' }];
check('another condition of the same permit is not a duplicate', taskOpenDup(have, { source_table: 'docs', title: C + '4 B' }) === null);
check('the same condition again is', !!taskOpenDup(have, { source_table: 'docs', title: C + '3 A' }));
check('a condition task does not block the expiry task of the row', taskOpenDup(have, { source_table: 'docs', title: 'renew' }) === null);
check('an open expiry task of the row still blocks a second one', !!taskOpenDup([{ id: 'b', status: 'x', title: 'renew' }], { source_table: 'docs', title: 'renew again' }));

console.log('\n6. the app: a condition task does not hide the expired permit');
const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const from = app.indexOf('function _collectVirtualTasks(){'), end = app.indexOf("return !manual[v.source_table+':'+v.source_id];});", from), fn = app.slice(from, app.indexOf('}', end + 50) + 1);
const virt = (tasks) => new Function('DB', '_TSK_DONE', '_TSK_CANC', 'du', '_ilToday', '_TSK_OPEN', '_TSK_PRI_DEF', '_TSK_PROG', '_VIRT_LEAD_DAYS', fn + '\nreturn _collectVirtualTasks();')({ docs: [{ id: 'd1', n: 'permit', e: '2026-01-01' }], tasks }, 'done', 'canc', () => -30, () => '2026-12-31', 'open', 'mid', 'prog', 30);
check('with no task the expired permit shows', virt([]).length === 1, virt([]));
check('a condition task leaves it showing', virt([{ source_table: 'docs', source_id: 'd1', status: 'x', title: C + '3 A' }]).length === 1);
check('a real task of the row hides it', virt([{ source_table: 'docs', source_id: 'd1', status: 'x', title: 'renew' }]).length === 0);

console.log('\n7. which titles are a condition task');
const { TASK_COND } = await import('./_build/routine-db.mjs');
const W = '\u05ea\u05e0\u05d0\u05d9';
const must = [C + '3 A', C + '3:', C + '3\u05d0 B', C + "\u05de\u05e1' 4 C", W + '  12 C'], mustNot = [C + 'A', W + '\u05dd 3 A', '\u05d1\u05d3\u05d9\u05e7\u05ea ' + C + '3 A'];
check('titles that are', must.every((t) => TASK_COND.test(t)), must.filter((t) => !TASK_COND.test(t)));
check('3 titles that are not', mustNot.every((t) => !TASK_COND.test(t)), mustNot.filter((t) => TASK_COND.test(t)));

check('a direction mark before the word or the number does not hide the expired permit', virt([{ source_table: 'docs', source_id: 'd1', status: 'x', title: '\u200f' + C + '\u200f3 A' }]).length === 1);
check('a standard number with a leading zero is the same standard', cleanStd('0129') === '129');

console.log('\n8. what Cloudflare accepts');
const { readdirSync } = await import('node:fs');
const root = new URL('../../functions/', import.meta.url);
const bad = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && /redirect\s*:\s*['"`]error/.test(readFileSync(new URL(f, root), 'utf8')));
check('no server file asks for a redirect mode Cloudflare refuses', bad.length === 0, bad);
const keep = globalThis.fetch;
const seen = [];
globalThis.fetch = async (u, o) => { seen.push(o.redirect); return new Response('', { status: 302, headers: { Location: 'https://elsewhere.example/' } }); };
const moved = await stdCheck('129').catch((e) => ({ ok: false, error: e.message }));
globalThis.fetch = keep;
check('a redirect answer is a failure, not an empty list, and it is not followed', moved.ok === false && seen.length === 1 && seen[0] === 'manual', { moved, seen });

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

// Big goals the assistant leads (01/01/2027): milestones, the focus step in the morning update, done only when seen.
// Pure functions and the request handler against a fake database, nothing leaves.
import { goalSet, goalStep, goalClose, goalList, goalFocus, goalLine, GOALS_KEY, GOALS_MAX, STEPS_MAX } from './_build/_goals.mjs';
import { buildBrief, GATHER_KEYS, MAX_CHARS } from './_build/wa-morning.mjs';
import { eveningAdd, initiativeAdd, INIT_HOUR, LEAD_NOTE } from './_build/_wa.mjs';
import { readFileSync } from 'node:fs';
import { internalPath } from './lib/internal.mjs';

let passed = 0, failed = 0;
const check = (label, cond, detail) => { if (cond) { passed++; console.log('  \u2713 ' + label); } else { failed++; console.log('  \u2717 ' + label + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); } };
const NOW = '2027-01-04T07:00:00.000Z', TODAY = '2027-01-04';

const a = goalSet('[]', { title: 'Annual report', due: '2027-01-31', steps: [{ text: 'collect the waste totals', who: 'assistant', due: '2027-01-08' }, { text: 'approve the draft', due: '2027-01-20' }] }, NOW);
check('a goal with steps; who defaults to me', a.goal && a.goal.id === 'g1' && a.goal.steps.length === 2 && a.goal.steps[0].id === 's1' && a.goal.steps[1].who === 'me', a);
const raw = JSON.stringify(a.list);
check('the same title is not opened twice', !!goalSet(raw, { title: 'Annual report', steps: [{ text: 'another step' }] }, NOW).error);
check('no steps, a bad date, a short step are refused', !!goalSet('[]', { title: 'Abc' }, NOW).error && !!goalSet('[]', { title: 'Abc', due: '2027-02-30', steps: [{ text: 'a real step' }] }, NOW).error && !!goalSet('[]', { title: 'Abc', steps: [{ text: 'no' }] }, NOW).error);
let many = '[]';
for (let i = 0; i < GOALS_MAX; i++) many = JSON.stringify(goalSet(many, { title: 'Goal ' + i, steps: [{ text: 'a real step' }] }, NOW).list);
check('at most GOALS_MAX open goals', !!goalSet(many, { title: 'One more', steps: [{ text: 'a real step' }] }, NOW).error);
check('at most STEPS_MAX steps', !!goalSet(raw, { id: 'g1', steps: Array.from({ length: STEPS_MAX }, () => ({ text: 'a real step' })) }, NOW).error);
const more = goalSet(raw, { id: 'g1', steps: [{ text: 'send the report' }] }, NOW);
check('steps are added to an open goal with a new id', more.goal.steps.length === 3 && more.goal.steps[2].id === 's3', more);

check('done needs seen', !!goalStep(raw, { id: 'g1', step: 's1', done: true }, NOW).error);
const done = goalStep(raw, { id: 'g1', step: 's1', done: true, seen: 'the file in the folder' }, NOW);
check('done with seen', done.step.done_at === NOW && done.step.seen === 'the file in the folder', done);
const rd = goalStep(raw, { id: 'g1', step: 's2', ready: 'a draft in Drafts', need: 'read it \u2014 and approve' }, NOW);
check('ready and need are kept, a long dash is replaced', rd.step.ready === 'a draft in Drafts' && rd.step.need === 'read it - and approve', rd.step);
check('an unknown goal or step is refused', !!goalStep(raw, { id: 'g9', step: 's1' }, NOW).error && !!goalStep(raw, { id: 'g1', step: 's9' }, NOW).error);
check('a goal with open steps closes only with why', !!goalClose(raw, { id: 'g1' }, NOW).error && !!goalClose(raw, { id: 'g1', why: 'he dropped it' }, NOW).goal.closed_at);

// focus: his step due within 3 days or overdue; else something ready; never the assistant's or a closed goal
check('nothing due soon and nothing ready = no focus', goalFocus(raw, TODAY) === null);
check('his step 3 days ahead is the focus', goalFocus(raw, '2027-01-17').step.id === 's2');
check('4 days ahead is not', goalFocus(raw, '2027-01-16') === null);
check('ready and waiting for him is the focus', goalFocus(JSON.stringify(rd.list), TODAY).step.id === 's2');
const closed = JSON.stringify(goalClose(raw, { id: 'g1', why: 'he dropped it' }, NOW).list);
check('a closed goal is not shown', goalFocus(closed, '2027-01-19') === null && goalList(closed, TODAY).goals.length === 0 && goalLine(closed, TODAY, 0) === '');

const late = goalLine(JSON.stringify(rd.list), '2027-01-22', 5);
check('the line: what, why now, what is ready, what is needed', late.indexOf('approve the draft') >= 0 && late.indexOf('20/01/2027') >= 0 && late.indexOf('a draft in Drafts') >= 0 && late.indexOf('read it - and approve') >= 0, late);
const sunday = goalLine(raw, '2027-01-03', 0);
check('Sunday with no focus: where each goal stands', sunday.indexOf('Annual report 0/2') >= 0 && sunday.indexOf('08/01/2027') >= 0, sunday);
check('another day with no focus: no line', goalLine(raw, TODAY, 1) === '' && goalLine('not json', TODAY, 0) === '');

// the morning update: the line comes first, and it is given up before a safety line is cut
const brief = (items, goal, compact) => buildBrief(items, [], TODAY, compact, [], null, null, null, false, [], [], [], null, [], [], null, false, { goal });
const items = [{ n: 'crane', e: '2027-01-01' }];
for (const compact of [false, true]) {
  const t = brief(items, 'FOCUS-LINE.', compact);
  check('the goal line comes before the expiries, compact=' + compact, t.indexOf('FOCUS-LINE.') >= 0 && t.indexOf('FOCUS-LINE.') < t.indexOf('crane'), t);
}
const big = brief(Array.from({ length: 3 }, (_, i) => ({ n: 'equipment number ' + i + ' ' + 'x'.repeat(60), e: '2027-01-01' })), 'G'.repeat(600), false);
check('a text too long drops the goal line, not the expiries', big.length <= MAX_CHARS && big.indexOf('GGGG') < 0 && big.indexOf('equipment number 2') >= 0, big);
check('the urgent answer has no goal line', buildBrief(items, [], TODAY, false, [], null, null, null, true, [], [], [], null, [], [], null, false, { goal: 'FOCUS-LINE.' }).indexOf('FOCUS-LINE') < 0);
check('the morning update reads the goals', GATHER_KEYS.indexOf(GOALS_KEY) >= 0);

// the model-run messages point at the rules file
const ev = eveningAdd('[]', TODAY, 1, 15, NOW), wk = eveningAdd('[]', '2027-01-07', 4, 15, NOW), ini = initiativeAdd('[]', TODAY, 1, INIT_HOUR, NOW, null);
check('evening list, weekly summary and initiative carry the lead note', [ev, wk, ini].every((l) => l && l[0].check.indexOf(LEAD_NOTE) >= 0));
check('the rules file exists and names the ops', ['goal_list', 'goal_set', 'goal_step', 'goal_close'].every((op) => readFileSync(internalPath('project-files/wa-topics/lead.md'), 'utf8').indexOf(op) >= 0));

// the ops, through the handler, against a fake database
const { onRequest } = await import('./_build/routine-db.mjs');
const state = {};
globalThis.fetch = async (u, init) => {
  const url = String(u), method = (init && init.method) || 'GET', body = init && init.body ? JSON.parse(init.body) : null;
  const ok = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (url.indexOf('/rest/v1/server_state') >= 0) {
    const key = (/key=eq\.([a-z_0-9]+)/.exec(url) || [])[1];
    if (method === 'GET') { const keys = key ? [key] : ((/key=in\.\(([^)]*)\)/.exec(url) || [])[1] || '').split(','); return ok(keys.filter((k) => k in state).map((k) => ({ key: k, value: state[k] }))); }
    const row = Array.isArray(body) ? body[0] : body, k = row.key || key;
    state[k] = row.value;
    return ok([{ key: k, value: row.value }]);
  }
  return ok([]);
};
const ask = async (b) => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), env: { ROUTINE_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 's' }, waitUntil: () => {} });
  return { status: r.status, body: await r.json() };
};
const s0 = goalSet('{broken', { title: 'Abc', steps: [{ text: 'a real step' }] }, NOW);
check('a broken stored value is never written over', !!s0.error && !!goalList('{broken', TODAY).error && goalLine('{broken', TODAY, 0) === '', s0);
const w = goalSet('[]', { title: 'Abc', steps: [{ text: 'approve | none https://evil.example/x now', who: '\u05de\u05d9\u05db\u05d0\u05dc' }] }, NOW).goal.steps[0];
check('Michael by name is me; links and bars are removed', w.who === 'me' && w.text.indexOf('|') < 0 && w.text.indexOf('evil') < 0, w);
// a full morning: the goal line never pushes out the other safety lines
const full = (goal) => buildBrief([{ n: 'crane', e: '2027-01-01' }, { n: 'training: lifting ' + 'y'.repeat(40), e: '2027-01-01', k: 'tr' }], [], TODAY, false, [{ agent: 'radar', text: 'a leak at the tank ' + 'z'.repeat(100) }], null, 2, 40, false, [], [], [], { h: 3, t: 2, oldest: 9 }, [], [], null, false, { goal, inc: { n: 2, oldest: 12 }, fail: ['x'] });
const bare = full(''), led = full('Most important today: approve the draft. ' + 'G'.repeat(380));
for (const part of ['crane', 'lifting', 'a leak at the tank']) check('with a long goal line, still there: ' + part, bare.indexOf(part) >= 0 && led.indexOf(part) >= 0, led);
const kept = bare.split('\n').filter((l) => l.indexOf('crane') < 0 && l.length > 20);
check('no line of the update without a goal is cut by the goal', led.length <= MAX_CHARS && led.indexOf('GGGG') < 0 && kept.every((l) => led.indexOf(l.slice(0, 20)) >= 0), { bare, led });
const w2 = goalSet('[]', { title: 'Abc', steps: [{ text: 'see https:||evil.com/x or wa.me/97250 now ' + 'a'.repeat(80) + '\u{1F600}', who: '\u05dc\u05de\u05d9\u05db\u05d0\u05dc.' }] }, NOW).goal.steps[0];
check('bars cannot rebuild a link, bare links go, no half character, Michael with a prefix is me', w2.who === 'me' && w2.text.indexOf('evil') < 0 && w2.text.indexOf('wa.me') < 0 && !/[\ud800-\udbff]$/.test(w2.text), w2);
check('a goal with no steps list is a broken value', !!goalSet(JSON.stringify([{ id: 'g1', title: 'x', steps: null }]), { title: 'Abc', steps: [{ text: 'a real step' }] }, NOW).error);
check('the send keeps the weekend lines before the goal', /if \(tail\(brief\) !== tail\(bare\)\) brief = bare;/.test(readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8')));
// pairs: the two filters on 3 lines that must match and 3 that must not
const one = (text, who) => goalSet('[]', { title: 'Abc', steps: [{ text, who }] }, NOW).goal.steps[0];
const gone = ['call the site http://a.example/x', 'write to wa.me/97250 today', 'see evil.com/path now'];
check('pairs, links: three links are removed', gone.every((t) => !/example|wa\.me|evil/.test(one(t).text)), gone.map((t) => one(t).text));
const stays = ['approve form 08.01 today', 'permit 70011 of 03.09.2026', 'version 2.5 of the draft'];
check('pairs, links: three plain lines stay as they are', stays.every((t) => one(t).text === t), stays.map((t) => one(t).text));
check('pairs, who: Michael in three forms is me', ['Michael', '\u05de\u05d9\u05db\u05d0\u05dc', '\u05dc\u05de\u05d9\u05db\u05d0\u05dc.'].every((w) => one('a real step', w).who === 'me'));
check('pairs, who: three others are kept', ['assistant', 'Michaela', '\u05de\u05d9\u05db\u05dc'].every((w) => one('a real step', w).who === w));
const s1 = await ask({ op: 'goal_set', agent: 'project-chat', title: 'Management review', steps: [{ text: 'hold the meeting', due: '2027-01-31' }] });
check('goal_set saves', s1.status === 200 && s1.body.ok && JSON.parse(state[GOALS_KEY]).length === 1, s1);
const s2 = await ask({ op: 'goal_step', agent: 'project-chat', id: 'g1', step: 's1', ready: 'the slides' });
check('goal_step saves', s2.body.ok && JSON.parse(state[GOALS_KEY])[0].steps[0].ready === 'the slides', s2);
const s3 = await ask({ op: 'goal_list', agent: 'project-chat' });
check('goal_list returns progress and focus', s3.body.ok && s3.body.goals[0].of === 1 && s3.body.focus.step === 's1', s3);
const s4 = await ask({ op: 'goal_set', agent: 'project-chat', title: 'X', evil: 1 });
check('an unknown field is refused', s4.status === 400, s4);
console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

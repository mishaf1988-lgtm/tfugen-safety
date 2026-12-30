// project_now (30/12/2026): the WhatsApp assistant is told what the project conversations finished and what they work on.
// The case that started it (29/12/2026): the trustee slide (#3936) was merged at 16:07 and the assistant left it out,
// because no session had written it down.
import { feedDone, workNow, projectLine, projectNow, PROJECT_FEED, PROJECT_MAX, WORK_KEY, WORK_END } from '../../functions/_wa.js';
let bad = 0, n = 0;
const check = (name, ok, got) => { n++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + String(JSON.stringify(got)).slice(0, 300))); if (!ok) bad++; };
const now = Date.parse('2026-12-29T14:25:00Z');
const entry = (title, at) => '<entry><id>x</id><title>\n        ' + title + '\n    </title><updated>' + at + '</updated><content type="html">&lt;title&gt;no&lt;/title&gt;</content></entry>';
const feed = (...e) => '<?xml version="1.0"?><feed><title>Recent Commits</title><updated>2026-12-29T14:07:00Z</updated>' + e.join('') + '</feed>';
const SLIDE = 'שקף נאמני בטיחות לפי מחלקה במצגת השבועית (#3936)';
const xml = feed(entry(SLIDE, '2026-12-29T14:07:00Z'), entry('old (#1)', '2026-12-27T00:00:00Z'));

const line = projectLine(null, null, xml, now);
check('the slide case: a merge nobody reported is in the line, with its Israel time', line.indexOf('29/12/2026 16:07 ' + SLIDE) >= 0, line);
check('older than 36 hours is left out', line.indexOf('old (#1)') < 0, line);
check('an entity is read and a tag stays text of one line', feedDone(feed(entry('a &quot;b&quot; &amp;lt; c | d', '2026-12-29T14:00:00Z')), now)[0].endsWith('a "b" &lt; c / d'));
check('a broken or hostile number entity does not throw', feedDone(feed(entry('x &#999999; &#x202e; y', '2026-12-29T14:00:00Z')), now)[0].indexOf('\u202e') < 0);

const claims = JSON.stringify({ 'status-md': { session: 's', at: '2026-12-29T14:20:00Z', note: 'a-branch' },
  'project-to-assistant': { session: 's', at: '2026-12-29T13:06:00Z', note: 'sync for the assistant' },
  stale: { session: 's', at: '2026-12-29T02:00:00Z', note: 'yesterday' } });
const facts = (value, at, extra) => JSON.stringify([Object.assign({ topic: 'committee deck', at, facts: [{ key: WORK_KEY, value, at, agent: 'routine-wa-assistant' }] }, extra || {})]);
const w = workNow(claims, facts('building the slides', '2026-12-29T14:00:00Z'), now);
check('in work: fresh claims and a marked topic, newest first', w.length === 2 && /committee deck: building the slides/.test(w[0]) && /sync for the assistant/.test(w[1]), w);
check('the tracking-file queue and an expired claim are not work', !/a-branch|yesterday/.test(w.join()), w);
check('ended, expired or a closed topic: not in work', workNow('{}', facts(WORK_END + ': saved', '2026-12-29T14:00:00Z'), now).length === 0
  && workNow('{}', facts('x', '2026-12-29T01:00:00Z'), now).length === 0 && workNow('{}', facts('x', '2026-12-29T14:00:00Z', { closed: '2026-12-29' }), now).length === 0);
check('bad state values do not throw', workNow('{bad', '{bad', now).length === 0 && workNow('null', '[null,{}]', now).length === 0);
check('an unreadable feed is said, not shown as nothing done', /could not be read/.test(projectLine(claims, null, null, now)) && /could not be read/.test(projectLine(null, null, '<html>rate limit</html>', now)));
check('nothing at all = no line', projectLine('{}', '[]', feed(), now) === '');
const many = projectLine(claims, null, feed(...Array.from({ length: 30 }, (_, i) => entry('t' + i + ' ' + 'x'.repeat(200), '2026-12-29T14:00:00Z'))), now);
check('the line is bounded', many.length < PROJECT_MAX + 400 && many.split('\n').length === 1, many.length);

check('the feed is the app repo, on main', /\/tfugen-safety\/commits\/main\.atom$/.test(PROJECT_FEED), PROJECT_FEED);
const at = '2026-12-29T14:00:00Z';
const yes = feedDone(feed(entry('תיקון: טופס (#1)', at), entry('a &amp; b (#2)', at), entry('two\nlines (#3)', at)), now);
const no = feedDone(feed('<entry><updated>' + at + '</updated></entry>', '<entry><title>no date</title></entry>', entry('bad date', 'yesterday-ish')), now);
check('pairs: 3 real entries are read, 3 broken ones are not', yes.length === 3 && /a & b/.test(yes[1]) && /two lines/.test(yes[2]) && no.length === 0, [yes, no]);
const { factsApply } = await import('../../functions/api/routine-db.js');
const fs1 = factsApply('[]', { topic: 'deck work', key: WORK_KEY, value: 'building', src: 'his words' }, '2026-12-29T01:00:00Z');
const fs2 = factsApply(fs1.value, { topic: 'deck work', key: WORK_KEY, value: 'building', src: 'his words' }, '2026-12-29T14:00:00Z');
const fs3 = factsApply(fs2.value, { topic: 'deck work', key: WORK_KEY, value: WORK_END + ': saved', src: 'his words' }, '2026-12-29T14:10:00Z');
check('the in-work mark is renewed by saying it again, and ended with no replace', workNow('{}', fs1.value, now).length === 0 && workNow('{}', fs2.value, now).length === 1 && !fs3.conflict && workNow('{}', fs3.value, now).length === 0, [fs2.result, fs3]);
const seen = [];
globalThis.fetch = async (u) => { seen.push(String(u)); return String(u) === PROJECT_FEED ? { ok: true, text: async () => feed(entry(SLIDE, new Date().toISOString())) }
  : { ok: true, json: async () => [{ key: 'work_claims', value: JSON.stringify({ a: { session: 's', at: new Date().toISOString(), note: 'now building' } }) }] }; };
const got = await projectNow('https://db.example', {});
check('projectNow reads the state and the public feed', got.indexOf(SLIDE) >= 0 && /now building/.test(got) && seen.length === 2, got);
globalThis.fetch = async () => { throw new Error('down'); };
check('everything down: said, no throw', /could not be read/.test(await projectNow('https://db.example', {})));
console.log((n - bad) + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);

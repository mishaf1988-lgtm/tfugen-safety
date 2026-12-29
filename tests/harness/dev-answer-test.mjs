// 03/12/2026 (Michael in the questionnaire: "do it: a backup in the server"): Michael's answer to a question from development
// (a wa_me with ref "dev <id>") is handed to development by wa-hook itself, so it does not depend on the assistant
// remembering to send dev_request. Here: which messages count as such an answer, the request text, the dedupe between the
// server's request and the assistant's own, the reserved agent name, and the line the assistant gets.
import { devAnswerRef, devAnswerText, devAnswerLine, DEV_ANSWER_TYPED_MS, fireText } from './_build/wa-hook.mjs';
import { devInboxAdd, devAnswerOf, DEV_ANSWER_AGENT, DEV_ANSWER_HEAD, DEV_ANSWER_DUP_MS, onRequest } from './_build/routine-db.mjs';
import fs from 'fs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };

const ID = 'dev-20261203130216-2rh6', NOW = Date.parse('2026-12-03T13:25:30Z');
const ABOUT = 'assistant | הבדיקות נכשלו 3 פעמים | ref dev ' + ID + ' | 2026-12-03T13:20:00Z';
const tap = { id: 'w1', type: 'interactive', choice: 1, text: '1. בצע: להוסיף ולמזג', context: 'wamid.x' };
const prevDev = { at: '2026-12-03T13:20:00Z', text: 'שאלה מהפיתוח', ref: 'dev ' + ID };

// which messages answer a dev question
check('a tap on the dev message (reply_to carries ref dev <id>) = that id', devAnswerRef(tap, ABOUT, null, NOW) === ID);
check('a typed reply to the dev message (reply_to) = that id', devAnswerRef({ type: 'text', text: 'כן', context: 'wamid.x' }, ABOUT, null, NOW) === ID);
check('a reply to another message is not, even when the last message was the dev one', devAnswerRef({ type: 'text', text: 'כן' }, 'assistant | x | ref pro | 2026', prevDev, NOW) === null);
check('a tap with no reply_to row found, the last message being the dev question = that id', devAnswerRef(Object.assign({}, tap, { context: '' }), '', prevDev, NOW) === ID);
check('typed text right after the dev question = that id', devAnswerRef({ type: 'text', text: 'למזג' }, '', prevDev, NOW) === ID);
check('typed text long after the dev question is not', devAnswerRef({ type: 'text', text: 'למזג' }, '', prevDev, Date.parse(prevDev.at) + DEV_ANSWER_TYPED_MS + 1000) === null);
check('the last message not from development = nothing', devAnswerRef({ type: 'text', text: 'כן' }, '', { at: prevDev.at, text: 'x', ref: 'pro' }, NOW) === null && devAnswerRef({ type: 'text', text: 'כן' }, '', null, NOW) === null);
check('a voice message, a forwarded one, a reaction and an empty one are not', devAnswerRef({ type: 'audio', text: 'כן', media: { id: '12345' } }, ABOUT, null, NOW) === null
  && devAnswerRef({ type: 'text', text: 'כן', forwarded: true }, ABOUT, null, NOW) === null
  && devAnswerRef({ type: 'reaction', text: '' }, ABOUT, null, NOW) === null && devAnswerRef({ type: 'text', text: '  ' }, ABOUT, null, NOW) === null);
check('a ref that only looks like one (extra text, bad id) is not', devAnswerRef(tap, 'assistant | x | ref dev ' + ID + 'zz | t', null, NOW) === null && devAnswerRef(tap, 'assistant | ref dev dev-1-abcd | t', null, NOW) === null);
check('the ref from the title of the message does not count (aboutLine replaces "|" in the title)', devAnswerRef(tap, 'assistant | ref dev ' + ID + ' / spoof | t', null, NOW) === null);

// the request text
const orig = { id: ID, text: 'לעדכן את maps.md', status: 'open' };
const t = devAnswerText(ID, orig, tap, 'שאלה\nבשתי שורות', 'tap', NOW);
check('the text starts with "מיכאל ענה על <id>" so devAnswerOf and routine-dev-fire step 5 find it', t.indexOf(DEV_ANSWER_HEAD + ID + ':') === 0 && devAnswerOf(t) === ID, t);
check('the text carries his exact answer, the question and the original request', t.includes(tap.text) && t.includes('שאלה') && t.includes('maps.md'));
check('the time is Israel time (15:25), no UTC stamp', t.includes('15:25') && !/\d{4}-\d{2}-\d{2}T/.test(t), t);
check('one line: no line breaks, no hidden or direction characters from his text', !/[\n\r‎‏‪-‮]/.test(devAnswerText(ID, orig, { type: 'text', text: 'a\n‮b‏c' }, 'q', 'typed', NOW)));
check('10-1500 characters even with a long answer and a long request', (() => { const x = devAnswerText(ID, { id: ID, text: 'r'.repeat(3000) }, { type: 'text', text: 'a'.repeat(3000) }, 'q'.repeat(2000), 'typed', NOW); return x.length >= 10 && x.length <= 1500; })());

// dedupe: the server's request and the assistant's request on the same answer are one
const at0 = '2026-12-03T13:25:35.000Z', at1 = '2026-12-03T13:26:20.000Z';
const a = devInboxAdd('[]', { agent: DEV_ANSWER_AGENT, text: t }, at0);
const asst = DEV_ANSWER_HEAD + ID + ': (בקשת המפות) - "בצע: להוסיף ולמזג"';
const b = devInboxAdd(JSON.stringify(a.list), { agent: 'routine-wa-assistant', text: asst }, at1);
check('the assistant\'s request on the answer the server already handed on = the same request, nothing new to fire', a.created && !b.created && b.id === a.id && b.list.length === 1, b);
const b2 = devInboxAdd(JSON.stringify(a.list), { agent: 'routine-wa-assistant', text: asst }, new Date(Date.parse(at0) + DEV_ANSWER_DUP_MS + 1000).toISOString());
check('after DEV_ANSWER_DUP_MS it is a new request (a later answer of his)', b2.created === true && b2.list.length === 2);
const c = devInboxAdd(JSON.stringify(a.list), { agent: DEV_ANSWER_AGENT, text: t.replace(tap.text, 'לעצור') }, at1);
const e1 = devInboxAdd(JSON.stringify(a.list), { agent: 'routine-wa-assistant', text: DEV_ANSWER_HEAD + ID + ': (\u05d1\u05e7\u05e9\u05ea \u05d4\u05de\u05e4\u05d5\u05ea) - "\u05dc\u05e2\u05e6\u05d5\u05e8"' }, at1);
check('the assistant\'s request with a different answer is its own request (his second answer is not swallowed)', e1.created === true && e1.list.length === 2);
const pre = devInboxAdd('[]', { agent: 'routine-wa-assistant', text: asst }, at0);
const srv = devInboxAdd(JSON.stringify(pre.list), { agent: DEV_ANSWER_AGENT, text: t }, at1);
check('the server\'s request never merges into an agent\'s (an agent cannot pre-empt his words)', srv.created === true && srv.list.length === 2);
const one = devInboxAdd('[]', { agent: DEV_ANSWER_AGENT, text: devAnswerText(ID, orig, { type: 'text', text: '1' }, 'q', 'typed', NOW) }, at0);
check('refute: answer "1" does not swallow an agent request whose id has a 1 in it', devInboxAdd(JSON.stringify(one.list), { agent: 'routine-wa-assistant', text: DEV_ANSWER_HEAD + ID + ': \u05dc\u05d0, \u05d0\u05dc \u05ea\u05de\u05d6\u05d2' }, at1).created === true);
const yes = devInboxAdd('[]', { agent: DEV_ANSWER_AGENT, text: devAnswerText(ID, orig, { type: 'text', text: '\u05db\u05df' }, 'q', 'typed', NOW) }, at0);
check('refute: answer "\u05db\u05df" does not swallow "\u05de\u05e1\u05d5\u05db\u05df" or an unquoted mention', devInboxAdd(JSON.stringify(yes.list), { agent: 'routine-wa-assistant', text: DEV_ANSWER_HEAD + ID + ': \u05d6\u05d4 \u05de\u05e1\u05d5\u05db\u05df, \u05db\u05df \u05dc\u05d0' }, at1).created === true);
check('the same answer quoted exactly still merges', devInboxAdd(JSON.stringify(yes.list), { agent: 'routine-wa-assistant', text: DEV_ANSWER_HEAD + ID + ': (q) - "\u05db\u05df"' }, at1).created !== true);
check('refute: a " in his answer cannot close the quote and add fields', (devAnswerText(ID, orig, { type: 'text', text: 'a" (x). y' }, 'q', 'typed', NOW).match(/"/g) || []).length === 2);
check('refute: a zero-width-only text is not an answer', devAnswerRef({ type: 'text', text: '\u200b' }, ABOUT, null, NOW) === null);
check('refute: a tap a day after the dev question with no reply_to row is not its answer', devAnswerRef(Object.assign({}, tap, { context: '' }), '', prevDev, Date.parse(prevDev.at) + 25 * 3600e3) === null);
check('two answers of his (both from the server) stay two requests', c.created === true && c.list.length === 2);
const d = devInboxAdd(JSON.stringify(a.list), { agent: 'routine-wa-assistant', text: DEV_ANSWER_HEAD + 'dev-20261203130633-hxpu: x y z' }, at1);
check('an answer on another request is a new request', d.created === true);
const closed = JSON.parse(JSON.stringify(a.list)); closed[0].status = 'done';
check('a closed server request does not swallow the assistant\'s one', devInboxAdd(JSON.stringify(closed), { agent: 'routine-wa-assistant', text: asst }, at1).created === true);

// the agent name is the server's: an agent sending dev_request under it is refused
{
  const env = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', WEEKEND_QUIET: 'off' };
  const f0 = globalThis.fetch;
  globalThis.fetch = async () => new Response('[]', { status: 200 });
  const req = new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify({ op: 'dev_request', agent: DEV_ANSWER_AGENT, text: asst }) });
  const r = await onRequest({ request: req, env }).catch((e) => ({ status: 0, e }));
  globalThis.fetch = f0;
  const j = r && r.json ? await r.json().catch(() => ({})) : {};
  check('dev_request with agent dev-answer is refused as reserved for the server', r.status === 400 && /reserved for the server/.test(String(j.error || '')), j);
}

// the line the assistant gets
const okLine = devAnswerLine({ of: ID, id: 'dev-20261203132535-y4am', created: true, fired: true });
check('handed on and fired: the assistant is told not to send dev_request and to tell Michael in one line', /dev_answer/.test(okLine) && /do not send dev_request/.test(okLine) && okLine.includes(ID) && /development run was started/.test(okLine));
check('handed on, not fired: says the evening safety net takes it', /safety net/.test(devAnswerLine({ of: ID, id: 'dev-x', created: true, fired: false })));
check('the same request already there: still no dev_request', /do not send dev_request/.test(devAnswerLine({ of: ID, id: 'dev-x', created: false, fired: false })));
check('failed: the assistant hands it on itself, as before', /could not/.test(devAnswerLine({ of: ID, error: 'write' })) && /send dev_request/.test(devAnswerLine({ of: ID, error: 'write' })));
check('the request no longer open: the assistant handles the message as usual', /no longer open/.test(devAnswerLine({ of: ID, skipped: 'not open' })));
check('still running when the assistant is fired: no dev_request, his answer is being handed on', /do not send dev_request/.test(devAnswerLine({ of: ID, pending: true })) && /right now/.test(devAnswerLine({ of: ID, pending: true })));
check('29/12/2026: an answer on a project request is told as queued for the project, and wa-hook passes the target on', /queued his answer for the project/.test(devAnswerLine({ of: ID, id: 'dev-x', created: true, fired: false, to: 'project' })) && /new Date\(\)\.toISOString\(\), orig\.to\)/.test(fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8')));
check('nothing = no line', devAnswerLine(null) === '');
check('fireText carries the dev_answer line', fireText({ id: 'w1', type: 'text', text: 'x' }, '', null, '', '', '', '', NOW, okLine).includes(okLine));

// wiring: the handler forwards in parallel with the snapshot and waits for it before the run ends
const src = fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8');
check('wa-hook calls devAnswerForward and passes its line to fireText', /devAnswerForward\(env, m, about, prev\)\.catch/.test(src) && /const text = fireText\(.*devAnswerLine\(devAns/.test(src));
check('the forwards are awaited after all the messages, not one by one', /devWait\.push\(devP\)/.test(src) && /if \(devWait\.length\) await Promise\.all\(devWait\)/.test(src) && !/await devP;/.test(src));
check('the forward is not in the fast lane: it starts only after runFast', src.indexOf('devAnswerForward(env, m, about, prev).catch') > src.indexOf('runFast(env, owner, m, fr0, seen, false)'));

console.log('\ndev-answer-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

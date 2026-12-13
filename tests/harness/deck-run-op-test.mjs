// routine-db op deck_run (13/12/2026, Michael in the questionnaire: "build an action for the assistant and me"):
// the weekly deck written from the database, as the "update now" button does. Checks the gate and the wiring.
import { onRequest } from './_build/routine-db.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
let calls = 0;
globalThis.fetch = async () => { calls++; return new Response('[]', { status: 200 }); };
const call = async (body, key = 'k-123') => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); let json = null; try { json = await r.json(); } catch (e) { /* none */ } return { status: r.status, json }; };
check('no routine key: refused before anything runs', [401, 403].includes((await call({ op: 'deck_run', agent: 'dev-chat', why: 'עדכון מצגת' }, 'wrong')).status) && calls === 0);
check('an extra field is refused', (await call({ op: 'deck_run', agent: 'dev-chat', why: 'עדכון מצגת', force: true })).status === 400);
check('a bad agent name is refused', (await call({ op: 'deck_run', agent: 'Bad Agent!', why: 'עדכון מצגת' })).status === 400);
// pairs: the agent-name rule on 3 names that must pass (the next check is then "why required") and 3 that must not
check('agent name: 3 good names reach the reason check, 3 bad names stop at the name', (await Promise.all(['dev-chat', 'wa-assistant', 'a1'].map((a) => call({ op: 'deck_run', agent: a, why: '' })))).every((r) => r.json && r.json.error === 'why required') && (await Promise.all(['Bad Agent!', 'x', 'UPPER'].map((a) => call({ op: 'deck_run', agent: a, why: 'עדכון מצגת' })))).every((r) => r.status === 400 && r.json.error === 'bad agent name'));
check('a missing reason is refused', (await call({ op: 'deck_run', agent: 'dev-chat', why: '' })).status === 400);
const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
check('the op runs under the deck lease, like the button, and never forces a rewrite', /body\.op === 'deck_run'[\s\S]{0,900}runLeased\(env, 'deck', 120000, \(\) => runDeck\(env, false, null\)\)/.test(src));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

// functions/_sendfail.js (09/12/2026, handoff "five sends that fail with no record"): a server mail that failed in silence
// is one line in Michael's morning update (agent_log for_michael), fixed words only, the same kind once in 20 hours,
// and the five places call it on failure.
import fs from 'node:fs';
import { RESERVED_AGENTS } from './_build/routine-db.mjs';
import { sendFailAdd, sendFailLine, SEND_FAIL_TEXT, SEND_FAIL_AGENT } from './_build/_sendfail.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const NOW = '2026-12-09T08:00:00.000Z';
const KINDS = ['talk-lock', 'trustee-lock', 'code-change', 'close-hazard', 'close-reply'];
check('a text for each of the five kinds', KINDS.every((k) => typeof SEND_FAIL_TEXT[k] === 'string' && SEND_FAIL_TEXT[k].length > 20));
check('...keyboard characters only, no long dash, no Latin letters (Michael reads them)', KINDS.every((k) => !/[–—«»“”]/.test(SEND_FAIL_TEXT[k]) && !/[A-Za-z]/.test(SEND_FAIL_TEXT[k])));
check('the agent name of the server lines is reserved against a Routine report (review of PR 3386)', RESERVED_AGENTS.includes(SEND_FAIL_AGENT), RESERVED_AGENTS);
const a = sendFailAdd([], 'code-change', NOW);
const e = a && a[a.length - 1];
check('the line: agent server-mail, ok true (no fault for the developer), for_michael with the fixed text', e && e.agent === SEND_FAIL_AGENT && e.ok === true && e.for_michael === SEND_FAIL_TEXT['code-change'] && e.line === 'mail failed: code-change', e);
check('the same kind within 20 hours: nothing added', sendFailAdd(a, 'code-change', '2026-12-09T20:00:00.000Z') === null);
check('...after 20 hours: added again', (sendFailAdd(a, 'code-change', '2026-12-10T05:00:00.000Z') || []).length === 2);
check('another kind at the same time: added', (sendFailAdd(a, 'close-hazard', NOW) || []).length === 2);
check('an unknown kind: nothing (no free text can reach the log)', sendFailAdd([], 'anything', NOW) === null && sendFailAdd([], '__proto__', NOW) === null);
check('a log that is not a list: starts a new one', (sendFailAdd('x', 'talk-lock', NOW) || []).length === 1);
// the write: through stateCas on agent_log; no key = false and no request
{
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async (u, i = {}) => {
    seen.push((i.method || 'GET') + ' ' + String(u));
    if ((i.method || 'GET') === 'GET') return new Response(JSON.stringify([{ value: '[]', updated_at: '2026-12-09T07:00:00.000Z' }]), { status: 200 });
    return new Response(JSON.stringify([{ key: 'agent_log' }]), { status: 200 });
  };
  try {
    const ok = await sendFailLine({ SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_URL: 'https://znhjtpcltrxxyfjczgvw.supabase.co' }, 'trustee-lock', NOW);
    check('sendFailLine: reads and writes agent_log, true', ok === true && seen.some((s) => /^PATCH .*server_state\?key=eq\.agent_log/.test(s)), seen);
    seen.length = 0;
    check('...no service key: false, no request', (await sendFailLine({}, 'trustee-lock', NOW)) === false && seen.length === 0);
    globalThis.fetch = async () => { throw new Error('down'); };
    check('...the database down: false, no throw (the lock, password or closure already happened)', (await sendFailLine({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, 'talk-lock', NOW)) === false);
  } finally { globalThis.fetch = real; }
}
// the five places call it on failure (source check: each one is a function whose catch did nothing before)
const src = (f) => fs.readFileSync(new URL('../../functions/api/' + f, import.meta.url), 'utf8');
for (const [f, k, n] of [['talk.js', 'talk-lock', 2], ['trustee-gate.js', 'trustee-lock', 2], ['codes.js', 'code-change', 2], ['close-hazard.js', 'close-hazard', 2], ['mail-inbox.js', 'close-reply', 1]]) {
  const s = src(f), c = (s.match(new RegExp("sendFailLine\\(env, '" + k + "'\\)", 'g')) || []).length;
  check(f + ': calls sendFailLine with ' + k + ' on each failure path (' + n + ')', c === n && s.includes("import { sendFailLine } from '../_sendfail.js'"), c);
}
console.log('\nsendfail-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

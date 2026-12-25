// "Forgot password" (25/12/2026): requests sent together queue one row, not one each. The real self-recovery.js
// with fetch mocked; guess_hit is the atomic counter of migrations/2026-10-10_guess_lock.sql.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../..');
const build = fs.mkdtempSync(path.join(os.tmpdir(), 'selfrec-'));
fs.cpSync(path.join(ROOT, 'functions'), path.join(build, 'functions'), { recursive: true });
fs.writeFileSync(path.join(build, 'package.json'), '{"type":"module"}');
const { onRequest } = await import(pathToFileURL(path.join(build, 'functions/api/self-recovery.js')).href);
const { RATE_SCOPES, lockedCount } = await import(pathToFileURL(path.join(build, 'functions/api/codes.js')).href);

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const ORIGIN = 'https://tapugan-safety.pages.dev';
let rows, counters, rpcDown, insertFails;
const reset = () => { rows = []; counters = {}; rpcDown = false; insertFails = false; };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), j = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  if (u.includes('/rpc/guess_hit')) { if (rpcDown) return j({}, 500); const k = JSON.parse(init.body).p_key; if (!/^guess:[a-z]{2,8}:[0-9a-f]{8,64}$/.test(k)) return j({}, 400); counters[k] = (counters[k] || 0) + 1; return j(counters[k]); }
  if (u.includes('/rpc/guess_clear')) { delete counters[JSON.parse(init.body).p_key]; return j(null); }
  if (u.includes('/app_users?')) return j([{ username: 'dana', active: true }]);
  if (u.includes('/password_reset_requests')) {
    if (init.method === 'POST') { if (insertFails) return j({}, 500); rows.push(JSON.parse(init.body)); return j(null, 201); }
    const snap = rows.slice(); await new Promise((r) => setTimeout(r, 5)); return j(snap);
  }
  return j([]);
};
const ask = () => onRequest({ request: new Request(ORIGIN + '/api/self-recovery', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'dana' }) }), env: { SUPABASE_SERVICE_ROLE_KEY: 'srv' } });

reset();
const all = await Promise.all(Array.from({ length: 20 }, ask));
check('20 at once: one row', rows.length === 1, rows.length);
check('every caller gets the same generic answer', all.every((r) => r.status === 200));
check('the counter is not a password lock on the codes screen', RATE_SCOPES.includes('selfu') && lockedCount(Object.keys(counters).map((key) => ({ key, value: '99' }))) === 0, Object.keys(counters));
reset(); insertFails = true; await ask(); insertFails = false; await ask();
check('a failed save gives the claim back', rows.length === 1, rows.length);
reset(); rpcDown = true; await ask();
check('counter down: the request is still queued', rows.length === 1, rows.length);
fs.rmSync(build, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// The second factor on the server (25/12/2026): an account with a verified factor needs an aal2 session on the
// endpoints too, as private.mfa_ok has it in the database. They work with the service key, so RLS never sees them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../..');
const build = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'mfa-'));
fs.cpSync(path.join(ROOT, 'functions'), path.join(build, 'functions'), { recursive: true });
fs.writeFileSync(path.join(build, 'package.json'), '{"type":"module"}');
const load = (p) => import(pathToFileURL(path.join(build, 'functions', p)).href);
const { requireRole, mfaMissing } = await load('_shared.js');
const users = {};
for (const n of ['create-user', 'delete-user', 'rename-user', 'reset-password']) users[n] = (await load('api/' + n + '.js')).onRequest;

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const ORIGIN = 'https://tapugan-safety.pages.dev', ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const tok = (aal) => 'h.' + Buffer.from(JSON.stringify({ aal })).toString('base64url') + '.s';
const FACTOR = [{ id: 'f', factor_type: 'totp', status: 'verified' }];
let writes = 0, factors;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), j = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  if (u.endsWith('/auth/v1/user')) return j({ id: 'a', email: 'admin@tfugen.local', ...(factors ? { factors } : {}) });
  if ((init.method || 'GET') !== 'GET') { writes++; return j([{}]); }
  if (u.includes('/auth/v1/admin/users?')) return j({ users: [{ id: 't', email: 'dana@tfugen.local' }] });
  return j([]);
};
const req = (t, body) => new Request(ORIGIN + '/api/x', { method: 'POST', headers: { origin: ORIGIN, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
const BODIES = { 'create-user': { username: 'newone', full_name: 'N' }, 'delete-user': { username: 'dana' }, 'rename-user': { old_username: 'dana', new_username: 'dana2' }, 'reset-password': { username: 'dana' } };

factors = FACTOR;
let r = await requireRole(req(tok('aal1')), ENV, ['admin']);
check('requireRole: factor + password-only session = 401', !r.ok && r.status === 401 && r.error === 'mfa required', r);
check('requireRole: factor + aal2 passes', (await requireRole(req(tok('aal2')), ENV, ['admin'])).ok);
r = await requireRole(req('not-a-jwt'), ENV, ['admin']);
check('requireRole: factor + unreadable token = 401', !r.ok && r.status === 401, r);
for (const n of Object.keys(users)) {
  writes = 0;
  const a = await users[n]({ request: req(tok('aal1'), BODIES[n]), env: ENV });
  check(n + ': password-only session = 401, nothing written', a.status === 401 && writes === 0, [a.status, writes]);
  writes = 0;
  const b = await users[n]({ request: req(tok('aal2'), BODIES[n]), env: ENV });
  check(n + ': aal2 works', b.status === 200 && writes > 0, [b.status, writes]);
}
factors = undefined;
check('no factor: password session still works', (await requireRole(req(tok('aal1')), ENV, ['admin'])).ok);
factors = [{ id: 'f', status: 'unverified' }];
check('unverified factor (set-up not finished) still works', (await requireRole(req(tok('aal1')), ENV, ['admin'])).ok);
// base64url pairs: a real payload may hold '-' or '_', which atob refuses until mfaMissing turns them back.
const seg = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), U = { factors: FACTOR };
for (const [p, mark] of [[{ aal: 'aal2', q: '>>>' }, /-/], [{ aal: 'aal2', q: '???' }, /_/], [{ aal: 'aal2', q: '>>>???' }, /-.*_|_.*-/]]) {
  check('payload with ' + mark.source + ': aal2 is read and passes', mark.test(seg(p)) && mfaMissing?.(U, 'h.' + seg(p) + '.s') === false, seg(p));
}
for (const p of [{ aal: 'aal2' }, { aal: 'aal2', role: 'authenticated' }, { aal: 'aal2', email: 'admin@tfugen.local' }]) {
  check('payload with no - or _: aal2 passes', !/[-_]/.test(seg(p)) && mfaMissing?.(U, 'h.' + seg(p) + '.s') === false, seg(p));
}
fs.rmSync(build, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

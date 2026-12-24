// Security (24/12/2026): the server reads the trainer's signature, a worker's signature and a training's files with the
// service key, from an address written in the row. An address with ../ left Storage and reached a table or the users list,
// and the answer came back inside the preview of form 08.01. Now only one flat file of our incidents-photos passes
// (storagePath in hazard-file.js). The mock resolves the address as fetch does, so a ../ really lands on the other path.
import { onRequest, makePermToken } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', URL0 = 'https://tapugan-safety.pages.dev/api/talk';
const PUB = SB + '/storage/v1/object/public/incidents-photos/';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g' };
const SECRET = 'TOP-SECRET-ROWS', SECRET64 = Buffer.from(SECRET).toString('base64');
const T = { id: 'an1', d: '2026-12-24', title: 'annual', body: 'x', s: 'פורסמה', kind: 'annual', link_v: 0, trainer: 'm', dur: '1', trainer_signed_at: '2026-12-24T06:00:00Z', subjects: 'x', trainer_sig_url: null, file_url: null };
let reads = [], bad = [], good = [];
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url)).href, m = (init && init.method) || 'GET', p = new URL(u).pathname;
  const key = JSON.stringify((init && init.headers) || {}).includes('srv');
  if (p === '/rest/v1/toolbox_talks') return json([{ ...T }]);
  if (p === '/rest/v1/toolbox_reads') return json(reads);
  if (p === '/rest/v1/toolbox_sigs') return json([]);
  if (p === '/auth/v1/user') return json({ id: 'u1', email: 'michael@tfugen.local' });
  if (p === '/rest/v1/app_users') return json([{ role: 'מנהל', active: true }]);
  if (p === '/rest/v1/emp') return json([]);
  if (/^\/storage\/v1\/object\/(sign\/)?incidents-photos\/[A-Za-z0-9._-]+$/.test(p) && u.startsWith(SB)) { good.push(p); return m === 'POST' ? json({ signedURL: '/object/sign' + p.split('/sign')[1] + '?token=t' }) : new Response('PNGDATA', { status: 200 }); }
  if (p === '/rest/v1/server_state' && /key=eq\./.test(u)) return json([]);
  if (key) bad.push(m + ' ' + u);
  return m === 'POST' ? json({ signedURL: '/' + SECRET }) : new Response(SECRET, { status: 200 });
};
const preview = async () => { bad = []; good = []; const r = await onRequest({ request: new Request(URL0, { method: 'POST', body: JSON.stringify({ op: 'form0801', id: 'an1', preview: true }), headers: { 'Content-Type': 'application/json', Origin: 'https://tapugan-safety.pages.dev', Authorization: 'Bearer good' } }), env: ENV }); return { st: r.status, j: await r.json().catch(() => null) }; };
const HOSTILE = {
  'a table': PUB + '../../../../../rest/v1/server_state?select=*',
  'the users list': PUB + '../../../../../auth/v1/admin/users',
  'encoded dots': PUB + '%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/rest/v1/server_state',
  'the bucket itself is dots': SB + '/storage/v1/object/../../../rest/v1/server_state',
  'another bucket': SB + '/storage/v1/object/public/backups/induction-docs%2Fr1-0.jpg',
  'a sub folder': PUB + 'x/y.png',
  'another host with our path': 'https://evil.example/storage/v1/object/public/backups/owner.png',
  'backslashes': PUB + '..\\..\\..\\..\\..\\rest/v1/server_state',
};

console.log("\n1. the trainer's signature in the preview of form 08.01");
for (const [name, url] of Object.entries(HOSTILE)) {
  T.trainer_sig_url = url; reads = [];
  const r = await preview();
  check(name + ': nothing read, nothing in the form, counted as missing', r.st === 200 && !bad.length && !good.length && !r.j.html.includes(SECRET64) && r.j.miss === 1, [r.st, bad, r.j && r.j.miss]);
}

console.log("\n2. a worker's signature");
T.trainer_sig_url = null;
for (const name of ['a table', 'another bucket']) {
  reads = [{ id: 'r1', emp_name: 'a', sig_url: HOSTILE[name], read_at: '2026-12-24T07:00:00Z' }];
  const r = await preview();
  check(name + ': nothing read, nothing in the form', r.st === 200 && !bad.length && !r.j.html.includes(SECRET64) && r.j.miss === 1, [r.st, bad]);
}

console.log("\n3. the training's files on the worker's page");
reads = [];
const tok = await makePermToken(ENV, 'an1', 0);
const open = async (f) => { T.file_url = f; bad = []; good = []; const r = await onRequest({ request: new Request(URL0 + '?k=' + encodeURIComponent(tok)), env: ENV }); return { st: r.status, h: await r.text() }; };
for (const [name, url] of Object.entries(HOSTILE)) {
  const r = await open(url);
  check(name + ': no call with the service key, no link on the page', r.st === 200 && !bad.length && !good.length && !r.h.includes(SECRET), [r.st, bad]);
}

console.log('\n4. the real addresses still work');
T.trainer_sig_url = PUB + 'sig-trainer-an1.png'; T.file_url = null;
reads = [{ id: 'r1', emp_name: 'a', sig_url: PUB + 'sig-an1-e1.png', read_at: '2026-12-24T07:00:00Z' }];
const ok = await preview();
check('both signatures are in the form, none missing', ok.st === 200 && ok.j.miss === 0 && ok.j.html.split(Buffer.from('PNGDATA').toString('base64')).length === 3 && good.length === 2 && !bad.length, [ok.st, ok.j && ok.j.miss, good, bad]);
const two = await open(PUB + 'a-1.jpg, ' + HOSTILE['a table'] + ',' + PUB + 'b_2.jpg');
check('two files and a hostile one between them: two signed links', two.st === 200 && good.length === 2 && !bad.length && /token=t/.test(two.h), [two.st, good, bad]);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

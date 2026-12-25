// The server's Supabase key, in one place (25/12/2026, Michael in the questionnaire: "do it: the new Supabase keys";
// DECISIONS 25/12/2026). Supabase retires the old JWT keys; a new secret key goes ONLY in the apikey header and is
// refused as a Bearer token. Stage 1-2: helpers in _shared.js, nothing changes while the key is an old JWT.
// What must hold:
//   * sbKey prefers SUPABASE_SECRET_KEY, falls back to SUPABASE_SERVICE_ROLE_KEY;
//   * sbKeyH: a new key = apikey only; a JWT = apikey + Bearer; extra headers merged;
//   * requireUser keeps the USER's token as the Bearer with both kinds of key;
//   * a preview build never sees the live SUPABASE_SECRET_KEY;
//   * a /chat file link signed with the old key still opens after the new key is added, a forged one does not;
//   * only _shared.js knows the key prefix, and the count of lines that still send the server key as a Bearer
//     (stage 3, 51 files) may only go down.
// The keys below are made up and built by joining strings, so the secret scan never sees a key shape in a commit.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as shared from './_build/_shared.mjs';
import * as mw from './_build/_middleware.mjs';
import * as chat from './_build/chat.mjs';
import * as dbh from './_build/db-health.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const fn = (o, n) => (typeof o[n] === 'function' ? o[n] : () => undefined);
const sbKey = fn(shared, 'sbKey'), sbHdr = fn(shared, 'sbHdr'), sbKeyH = fn(shared, 'sbKeyH'), sbUserH = fn(shared, 'sbUserH');

const PRE = 'sb_' + 'secret_';
const NEW = PRE + 'FAKE-' + 'for-tests-only', NEW2 = PRE + 'FAKE-' + 'the-test-project';
const OLD = 'eyJ' + 'fake.old.jwt', OLD2 = 'eyJ' + 'fake.staging.jwt';
const USER = 'eyJ' + 'user.session.token';
const same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());

console.log('\n1. sbKey: the new key first, the old one when there is no new one');
check('only the old key: the old key', sbKey({ SUPABASE_SERVICE_ROLE_KEY: OLD }) === OLD);
check('both: the new key', sbKey({ SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }) === NEW);
check('only the new key: the new key', sbKey({ SUPABASE_SECRET_KEY: NEW }) === NEW);
check('an empty new key: the old key', sbKey({ SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: OLD }) === OLD);
check('a blank new key (spaces): the old key', sbKey({ SUPABASE_SECRET_KEY: '  \n', SUPABASE_SERVICE_ROLE_KEY: OLD }) === OLD);
check('a new key pasted with a line break: trimmed', sbKey({ SUPABASE_SECRET_KEY: NEW + '\n' }) === NEW);
for (const [label, bad] of [['a publishable key', 'sb_publishable_' + 'N2ihyyjKabc'], ['an old JWT', OLD], ['wrapped in quotes', '"' + NEW + '"'], ['single quotes', "'" + NEW + "'"],
  ['a non-ASCII character inside', PRE + 'FAKE' + String.fromCharCode(0x5d0) + 'x'], ['a space inside', PRE + 'FAKE x'], ['the prefix alone', PRE], ['the word Bearer before it', 'Bearer ' + NEW],
  ['not a string', 12345], ['an object', { a: 1 }]]) {
  let got, threw = false;
  try { got = sbKey({ SUPABASE_SECRET_KEY: bad, SUPABASE_SERVICE_ROLE_KEY: OLD }); } catch (e) { threw = true; }
  check('the new variable holds ' + label + ': back to the old key, no error', !threw && got === OLD, got);
}
check('a bad new variable and no old key: empty, so the caller answers "misconfigured"', sbKey({ SUPABASE_SECRET_KEY: 'sb_publishable_' + 'N2ihyyjKabc' }) === '');
check('neither, or no env: an empty string', sbKey({}) === '' && sbKey(null) === '' && sbKey(undefined) === '');

console.log('\n2. sbKeyH: the exact headers of a server call');
check('a JWT key: apikey and Bearer, nothing else', same(sbKeyH({ SUPABASE_SERVICE_ROLE_KEY: OLD }), { apikey: OLD, Authorization: 'Bearer ' + OLD }), sbKeyH({ SUPABASE_SERVICE_ROLE_KEY: OLD }));
check('a new key: apikey only, no Authorization at all', same(sbKeyH({ SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }), { apikey: NEW }), sbKeyH({ SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }));
check('a new key that sits in the OLD variable (24/11/2026): apikey only', same(sbKeyH({ SUPABASE_SERVICE_ROLE_KEY: NEW }), { apikey: NEW }));
check('extra headers are merged (JWT)', same(sbKeyH({ SUPABASE_SERVICE_ROLE_KEY: OLD }, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
  { apikey: OLD, Authorization: 'Bearer ' + OLD, 'Content-Type': 'application/json', Prefer: 'return=minimal' }));
check('extra headers are merged (new key)', same(sbKeyH({ SUPABASE_SECRET_KEY: NEW }, { 'Content-Type': 'application/json' }), { apikey: NEW, 'Content-Type': 'application/json' }));
{
  const names = (h) => Object.keys(h).map((k) => k.toLowerCase()).sort().join(',');
  const evil = { authorization: 'Bearer other', APIKEY: 'other', ApiKey: 'x', AUTHORIZATION: 'y', 'Content-Type': 'application/json' };
  const j = sbKeyH({ SUPABASE_SERVICE_ROLE_KEY: OLD }, evil), n = sbKeyH({ SUPABASE_SECRET_KEY: NEW }, evil);
  check('extra cannot replace or double apikey / authorization in any letter case (JWT)', names(j) === 'apikey,authorization,content-type' && j.apikey === OLD && j.Authorization === 'Bearer ' + OLD, j);
  check('extra cannot ADD an authorization to a new key (lowercase would be a second header)', names(n) === 'apikey,content-type' && n.apikey === NEW, n);
  check('...and as real HTTP headers there is one value of each', new Headers(j).get('authorization') === 'Bearer ' + OLD && new Headers(j).get('apikey') === OLD && new Headers(n).get('authorization') === null);
  check('the extra object of the caller is not changed', Object.keys(evil).length === 5);
}
check('a fresh object every call (a caller may add to it)', sbKeyH({ SUPABASE_SECRET_KEY: NEW }) !== sbKeyH({ SUPABASE_SECRET_KEY: NEW }));
check('sbHdr: the same rule for a key that is not from env (the test project)', same(sbHdr(NEW2, { a: '1' }), { apikey: NEW2, a: '1' }) && same(sbHdr(OLD2), { apikey: OLD2, Authorization: 'Bearer ' + OLD2 }));
// pairs: three shapes that go as apikey only, three that keep the Bearer
for (const [k, only] of [[PRE + 'abc1', true], [PRE + 'XYZ123', true], [PRE + 'a-b_c', true], ['eyJhbGciOiJIUzI1NiJ9.x.y', false], ['sb_publishable_N2ihyyjK', false], [' ' + PRE + 'x', false]]) {
  const h = sbHdr(k) || {};
  check((only ? 'apikey only: ' : 'keeps the Bearer: ') + JSON.stringify(k.replace(PRE, 'sb_s..._')), h.apikey === k && ('Authorization' in h) === !only, h);
}

console.log('\n3. sbUserH and requireUser: the user token stays the Bearer');
check('sbUserH, JWT server key', same(sbUserH({ SUPABASE_SERVICE_ROLE_KEY: OLD }, USER), { apikey: OLD, Authorization: 'Bearer ' + USER }));
check('sbUserH, new server key', same(sbUserH({ SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }, USER), { apikey: NEW, Authorization: 'Bearer ' + USER }));
const realFetch = globalThis.fetch;
let calls = [];
const LOGIN = 'dana@' + shared.SITE.loginDomain;
globalThis.fetch = async (u, o) => {
  calls.push({ u: String(u), h: Object.assign({}, o && o.headers) });
  if (String(u).includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u1', email: LOGIN }), { status: 200 });
  if (String(u).includes('/rest/v1/app_users')) return new Response(JSON.stringify([{ role: '\u05de\u05e0\u05d4\u05dc', active: true }]), { status: 200 });
  return new Response('[]', { status: 200 });
};
const reqU = () => new Request('https://tapugan-safety.pages.dev/api/x', { method: 'POST', headers: { Authorization: 'Bearer ' + USER } });
for (const [label, env, key, bearerToo] of [
  ['old JWT key', { SUPABASE_SERVICE_ROLE_KEY: OLD }, OLD, true],
  ['new key beside the old one', { SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }, NEW, false],
  ['new key alone (after the old one is retired)', { SUPABASE_SECRET_KEY: NEW }, NEW, false]]) {
  calls = [];
  const who = await shared.requireRole(reqU(), env, ['manager']);
  const a = calls.find((c) => c.u.includes('/auth/v1/user')), r = calls.find((c) => c.u.includes('/rest/v1/app_users'));
  check(label + ': the session check passes and finds the role', who.ok === true && who.role === 'manager', who);
  check(label + ': the session check sends apikey = server key, Bearer = the USER token', !!a && same(a.h, { apikey: key, Authorization: 'Bearer ' + USER }), a && a.h);
  check(label + ': the role read sends ' + (bearerToo ? 'apikey and Bearer' : 'apikey only'), !!r && same(r.h, bearerToo ? { apikey: key, Authorization: 'Bearer ' + key } : { apikey: key }), r && r.h);
}
calls = [];
const none = await shared.requireUser(reqU(), {});
check('no key at all: 500, and no call goes out', none.ok === false && none.status === 500 && calls.length === 0, none);

console.log('\n4. a preview build never holds a live key');
const LIVE_URL = shared.SITE.supabaseUrl, TEST_URL = 'https://ldzbjbsumzqjyvtpiwqo.supabase.co';
const liveEnv = (more) => Object.assign({ SUPABASE_URL: LIVE_URL, SUPABASE_SERVICE_ROLE_KEY: OLD, SUPABASE_SECRET_KEY: NEW, STAGING_SUPABASE_URL: TEST_URL, STAGING_SUPABASE_SERVICE_ROLE_KEY: OLD2 }, more || {});
const holdsLive = (env) => Object.keys(env).filter((k) => env[k] === NEW || env[k] === OLD || env[k] === LIVE_URL);
check('SUPABASE_SECRET_KEY is on the strip list', mw.PREVIEW_STRIP.indexOf('SUPABASE_SECRET_KEY') >= 0);
{
  const env = liveEnv();
  const ok = mw.previewEnv(env);
  check('no STAGING_SUPABASE_SECRET_KEY: the preview is safe and the secret key is empty', ok === true && env.SUPABASE_SECRET_KEY === '', [ok, mw.previewWhy]);
  check('...no value of the live project is left in env', holdsLive(env).length === 0, holdsLive(env));
  check('...and the server key the helpers pick is the test project\'s', sbKey(env) === OLD2 && same(sbKeyH(env), { apikey: OLD2, Authorization: 'Bearer ' + OLD2 }), sbKeyH(env));
}
{
  const env = liveEnv({ STAGING_SUPABASE_SECRET_KEY: NEW2 });
  const ok = mw.previewEnv(env);
  check('with STAGING_SUPABASE_SECRET_KEY: it replaces the live one', ok === true && env.SUPABASE_SECRET_KEY === NEW2, [ok, mw.previewWhy]);
  check('...no value of the live project is left in env', holdsLive(env).length === 0, holdsLive(env));
  check('...and the helpers send the test project\'s new key, apikey only', same(sbKeyH(env), { apikey: NEW2 }), sbKeyH(env));
  check('...a second request on the same env stays the same (env lives across requests)', mw.previewEnv(env) === true && env.SUPABASE_SECRET_KEY === NEW2 && holdsLive(env).length === 0);
}
{
  const env = liveEnv();
  let seen = null;
  const res = await mw.onRequest({ request: new Request('https://a1b2c3.tapugan-safety.pages.dev/api/hazard-report'), env, next: async () => { seen = Object.assign({}, env); return new Response('OK'); } });
  check('through the middleware itself: the Function of a preview sees no live key', res.status === 200 && !!seen && holdsLive(seen).length === 0 && seen.SUPABASE_SECRET_KEY === '', seen && holdsLive(seen));
  const prod = liveEnv();
  await mw.onRequest({ request: Object.defineProperty(new Request('https://tapugan-safety.pages.dev/api/hazard-report'), 'cf', { value: { country: 'IL' } }), env: prod, next: async () => new Response('OK') });
  check('production is untouched: the live secret key reaches the Function', prod.SUPABASE_SECRET_KEY === NEW && prod.SUPABASE_SERVICE_ROLE_KEY === OLD && prod.SUPABASE_URL === LIVE_URL);
}
{
  const env = Object.freeze(liveEnv());
  check('env that cannot be changed: not safe (the caller answers 503)', mw.previewEnv(env) === false);
}

console.log('\n5. a /chat file link survives the key change');
const ID = 'abc123def456', EXP = Date.now() + 3600000;
const fileSigOk = fn(chat, 'fileSigOk');
const oldEnv = { SUPABASE_SERVICE_ROLE_KEY: OLD }, bothEnv = { SUPABASE_SECRET_KEY: NEW, SUPABASE_SERVICE_ROLE_KEY: OLD }, newEnv = { SUPABASE_SECRET_KEY: NEW };
const sOld = await chat.fileSig(oldEnv, ID, EXP), sNew = await chat.fileSig(bothEnv, ID, EXP);
check('the signature is 32 hex characters and changes with the key', /^[0-9a-f]{32}$/.test(sOld) && /^[0-9a-f]{32}$/.test(sNew) && sOld !== sNew, [sOld, sNew]);
check('once a new key exists, new links are signed with it', sNew === await chat.fileSig(newEnv, ID, EXP));
check('old key only: its own link is accepted', (await fileSigOk(oldEnv, ID, EXP, sOld)) === true);
check('a link signed with the OLD key is accepted after the new key is added', (await fileSigOk(bothEnv, ID, EXP, sOld)) === true);
check('a link signed with the new key is accepted', (await fileSigOk(bothEnv, ID, EXP, sNew)) === true && (await fileSigOk(newEnv, ID, EXP, sNew)) === true);
check('after the old key is removed, its links stop opening', (await fileSigOk(newEnv, ID, EXP, sOld)) === false);
const sOther = await chat.fileSig({ SUPABASE_SERVICE_ROLE_KEY: 'eyJ' + 'someone.elses.key' }, ID, EXP);
check('forged: a signature from another key is refused', (await fileSigOk(bothEnv, ID, EXP, sOther)) === false && (await fileSigOk(oldEnv, ID, EXP, sOther)) === false);
check('forged: one character off, another id, another expiry, empty', (await fileSigOk(bothEnv, ID, EXP, (sOld[0] === '0' ? '1' : '0') + sOld.slice(1))) === false
  && (await fileSigOk(bothEnv, 'zzz999zzz999', EXP, sOld)) === false && (await fileSigOk(bothEnv, ID, EXP + 1, sOld)) === false && (await fileSigOk(bothEnv, ID, EXP, '')) === false);
check('no key at all: nothing is accepted', (await fileSigOk({}, ID, EXP, sOld)) === false && (await fileSigOk({}, ID, EXP, '')) === false);
{
  // through the door itself: 403 "bad link" for a forged one; a good one gets past the signature (here: 404, no such row)
  calls = [];
  const link = (s) => new URL('https://tapugan-safety.pages.dev/api/chat-file/x.pdf?f=' + ID + '&e=' + EXP + '&s=' + s);
  const rOld = await chat.serveFile(bothEnv, link(sOld)), rNew = await chat.serveFile(bothEnv, link(sNew));
  check('serveFile: the old link and the new link both pass the signature', rOld.status === 404 && rNew.status === 404 && calls.length === 2, [rOld.status, rNew.status, calls.length]);
  calls = [];
  const rBad = await chat.serveFile(bothEnv, link(sOther));
  check('serveFile: a forged link is 403 and reads nothing', rBad.status === 403 && (await rBad.text()) === 'bad link' && calls.length === 0, [rBad.status, calls.length]);
  const rOnlyNew = await chat.serveFile(newEnv, link(sNew));
  check('serveFile: works with the new key alone (not "expired")', rOnlyNew.status !== 403, rOnlyNew.status);
}

console.log('\n6. the five places that knew the new key now ask _shared.js');
{
  calls = [];
  const f = async (u, o) => { calls.push(o.headers); return new Response('[]', { status: 200 }); };
  check('db-health, both keys: probes with the new key, apikey only', (await dbh.probe(bothEnv, f)) === true && same(calls[0], { apikey: NEW }), calls[0]);
  calls = [];
  check('db-health, old key: apikey and Bearer as before', (await dbh.probe(oldEnv, f)) === true && same(calls[0], { apikey: OLD, Authorization: 'Bearer ' + OLD }), calls[0]);
  check('db-health, no key: false without a call', (await dbh.probe({}, async () => { throw new Error('called'); })) === false);
}
globalThis.fetch = realFetch;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const files = walk(path.join(ROOT, 'functions')).map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join('/'), src: fs.readFileSync(f, 'utf8') }));
const code = (s) => s.split('\n').filter((l) => !/^\s*\/\//.test(l));
const knows = files.filter((f) => f.rel !== 'functions/_shared.js' && code(f.src).some((l) => l.includes(PRE))).map((f) => f.rel);
check('only _shared.js tests for the key prefix', knows.length === 0, knows);
for (const f of ['functions/api/db-health.js', 'functions/api/watch-health.js', 'functions/api/delivery-health.js', 'functions/_liveview.js']) {
  const s = (files.find((x) => x.rel === f) || { src: '' }).src;
  check(f + ' builds its headers with the shared helper', /\b(sbKeyH|sbH)\(/.test(s) && /\bsbKey\(env\)/.test(s) && !/SUPABASE_SERVICE_ROLE_KEY/.test(code(s).join('\n')));
}

console.log('\n7. stage 3 baseline: lines that still send the server key as a Bearer may only go down');
// The files of stage 3 are converted area by area in later PRs. New code uses sbKeyH(env); a new line of the old
// shape raises the count and fails here. Only "not above BASE" fails: two parallel PRs that each lower the count must
// both merge green (security review 25/12/2026), so a count below BASE prints a note asking to lower BASE, no failure.
// workers: 1 is sbHeaders in backup-cron.js (deployed alone, cannot import _shared.js).
const BASE = { functions: 0, files: 0, workers: 1 };
// A line counts when it sends X as a Bearer AND the same X goes as apikey within NEAR lines (the same headers object):
// by what is sent, not by the variable's name. A call to another service with a variable named key is not counted;
// a server key under any other name (svcKey) is.
const NEAR = 3;
const BEARER_RE = /Bearer (?:['"] ?\+ ?([A-Za-z_$][\w$.]*)|\$\{([A-Za-z_$][\w$.]*)\})/g;
const escRe = (x) => x.replace(/[.$]/g, '\\$&');
function oldShape(src) {
  const L = src.split('\n');
  let n = 0;
  L.forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return;
    const near = L.slice(Math.max(0, i - NEAR), i + NEAR + 1).join('\n');
    let m, hit = false;
    BEARER_RE.lastIndex = 0;
    while ((m = BEARER_RE.exec(l))) { const x = m[1] || m[2]; if (new RegExp('[\'"]?apikey[\'"]?\\s*:\\s*' + escRe(x) + '(?![\\w$.(])').test(near)) hit = true; }
    if (hit) n++;
  });
  return n;
}
function baseVerdict(count, base) { return { ok: count <= base, note: count < base ? 'lower BASE to ' + count : '' }; }
const hits = files.filter((f) => f.rel !== 'functions/_shared.js').map((f) => [f.rel, oldShape(f.src)]).filter((x) => x[1] > 0);
const lines = hits.reduce((n, x) => n + x[1], 0);
const wsrc = walk(path.join(ROOT, 'workers')).map((f) => oldShape(fs.readFileSync(f, 'utf8'))).reduce((a, b) => a + b, 0);
console.log('  measured: ' + lines + ' lines in ' + hits.length + ' files under functions/, ' + wsrc + ' under workers/');
for (const [label, n, b, key] of [['functions/ lines', lines, BASE.functions, 'functions'], ['functions/ files', hits.length, BASE.files, 'files'], ['workers/ lines', wsrc, BASE.workers, 'workers']]) {
  const v = baseVerdict(n, b);
  check(label + ': not above the baseline of ' + b, v.ok, n);
  if (v.note) console.log('  note: ' + label + ' dropped to ' + n + '. Please ' + v.note + ' (BASE.' + key + ' in sb-key-test.mjs); this is not a failure.');
}
check('below the baseline is green with a note (two parallel PRs may both lower the count)', baseVerdict(100, 110).ok === true && /lower BASE to 100/.test(baseVerdict(100, 110).note));
check('at the baseline: green, no note', baseVerdict(110, 110).ok === true && baseVerdict(110, 110).note === '');
check('above the baseline: red', baseVerdict(111, 110).ok === false);
const own = code(files.find((f) => f.rel === 'functions/_shared.js').src).filter((l) => /'Bearer ' \+ /.test(l));
check('_shared.js writes a Bearer in two lines only: sbHdr (the server key) and sbUserH (the user token)', own.length === 2 && /Bearer ' \+ key/.test(own[0]) && /sbUserH/.test(own[1]), own);
// the detector itself: what it must count and what it must not
for (const [src, want, label] of [
  ["const h = { apikey: k, Authorization: 'Bearer ' + k };", 1, 'apikey and Bearer of the same variable on one line'],
  ["headers: {\n  apikey: serviceKey,\n  Authorization: 'Bearer ' + serviceKey,\n  'Content-Type': 'application/json'\n}", 1, 'apikey one line above the Bearer'],
  ['headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` }', 1, 'a template string'],
  ["const h = { apikey: svcKey, Authorization: 'Bearer ' + svcKey };", 1, 'a server key under another name (svcKey)'],
  ["const h = { 'apikey': env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY };", 1, 'straight from env, quoted header name'],
  ["const r = await fetch(GEMINI, { headers: { Authorization: 'Bearer ' + key } });", 0, 'another service with a variable named key, no apikey'],
  ["headers: { apikey: key, Authorization: 'Bearer ' + token }", 0, 'the user token beside the server apikey (requireUser shape)'],
  ["headers: { apikey: k, Authorization: 'Bearer ' + k2 }", 0, 'a different variable that only starts the same'],
  ["const a = { apikey: k };\n\n\n\n\nconst b = { Authorization: 'Bearer ' + k };", 0, 'apikey too far away to be the same headers object'],
  ["// { apikey: k, Authorization: 'Bearer ' + k }", 0, 'a comment'],
  ['headers: sbKeyH(env)', 0, 'the shared helper']]) {
  check('detector ' + (want ? 'counts' : 'skips') + ': ' + label, oldShape(src) === want, oldShape(src));
}

console.log('\n8. every key helper a module calls is also imported there (node --check does not catch this)');
// 25/12/2026: a mechanical conversion left 13 modules calling sbHdr/sbKeyH without the import; a ReferenceError at
// run time, partly swallowed by a catch (the guess lock stopped counting). Found by the security review.
const HELPERS = ['sbKey', 'sbHdr', 'sbKeyH', 'sbUserH'];
function missingImports(src) {
  const imp = [...src.matchAll(/^import \{([^}]*)\} from '[^']*_shared\.js';/gm)].flatMap((m) => m[1].split(',').map((a) => a.trim().split(/\s+as\s+/).pop()));
  const body = code(src.replace(/^import .*$/gm, '')).join('\n');
  return HELPERS.filter((n) => new RegExp('(^|[^\\w$.]|\\.\\.\\.)' + n + '\\(', 'm').test(body) && !imp.includes(n) && !new RegExp('(const|let|function) ' + n + '\\b').test(body));
}
const noImport = files.filter((f) => f.rel !== 'functions/_shared.js').map((f) => [f.rel, missingImports(f.src)]).filter((x) => x[1].length);
check('no module calls a helper it did not import', noImport.length === 0, noImport);
check('the detector sees a spread call with no import', missingImports("const h = { ...sbHdr(k) };").join() === 'sbHdr');
check('...a plain call with no import', missingImports("const k = sbKey(env);").join() === 'sbKey');
check('...and one helper missing beside an imported one', missingImports("import { sbKey } from './_shared.js';\nconst h = sbKeyH(env);").join() === 'sbKeyH');
check('not a method of another object', missingImports("const h = mw.sbHdr(k);").length === 0);
check('not a local function of the same name', missingImports("function sbHdr(k) { return k; }\nsbHdr(1);").length === 0);
check('the detector accepts an imported helper', missingImports("import { sbHdr } from '../_shared.js';\nconst h = { ...sbHdr(k) };").length === 0);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

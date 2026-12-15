// /api/delivery-health (14/12/2026, Michael: "do it: a mail from the outside guard when delivery failures pile up").
// The key: only its SHA-256 in server_state; 2+ failed messages to Michael (15-30 minutes old) that no fail mail covered = one
// mail to his own mailbox, at most once an hour. A stranger touches nothing.
import { onRequest, resetCache, dhPlan, sha256Hex, sameHex, dhSubject, DH_KEY_HASH, DH_LAST, DH_EVENT, DH_MIN, DH_WINDOW_MIN, DH_GAP_MIN } from './_build/delivery-health.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
// Monday 14/12/2026 13:00 Israel
const NOW = Date.parse('2026-12-14T11:00:00Z');
const realNow = Date.now;
Date.now = () => NOW;
const KEY = 'k'.repeat(40);
const HASH = await sha256Hex(KEY);
const fr = (w, minAgo, x) => ({ ts: new Date(NOW - minAgo * 60000).toISOString(), payload: Object.assign({ status: 'failed', wamid: 'wamid.' + w, code: 131049, detail: 'not delivered', title: 'failed: hello ' + w, meta_at: new Date(NOW - minAgo * 60000).toISOString(), okind: 'agent' }, x || {}) });

console.log('\n1. the key');
check('sha256 hex of a known string', (await sha256Hex('abc')) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
check('same hash = true; another, short or not hex = false', sameHex(HASH, HASH.toUpperCase()) && !sameHex(HASH, await sha256Hex('x')) && !sameHex(HASH, HASH.slice(1)) && !sameHex('z'.repeat(64), 'z'.repeat(64)));

console.log('\n2. the plan');
let p = dhPlan([fr(1, 20), fr(2, 18)], [], 0, NOW);
check('two failures 15-30 minutes old, not told = mail both', p.word === 'delivery mailed' && p.send.length === 2 && p.send[0].text === 'hello 1', p);
p = dhPlan([fr(1, 20)], [], 0, NOW);
check('one failure is under the threshold (' + DH_MIN + ')', p.word !== 'delivery mailed' && !p.send.length, p);
p = dhPlan([fr(1, 5), fr(2, 10)], [], 0, NOW);
check('under 15 minutes: the server\'s own fail mail still has its chance', !p.send.length, p);
p = dhPlan([fr(1, 40), fr(2, 45)], [], 0, NOW);
check('older than 30 minutes: out of the window', !p.send.length, p);
p = dhPlan([fr(1, 20), fr(2, 18)], [{ payload: { wamids: ['wamid.1'] } }], 0, NOW);
check('a failure a fail mail already told is not counted', !p.send.length && p.word === 'delivery covered', p);
p = dhPlan([fr(1, 20), fr(2, 18)], [], NOW - 30 * 60000, NOW);
check('a mail in the last hour = no second mail', !p.send.length && p.word === 'delivery covered', p);
p = dhPlan([fr(1, 20), fr(1, 19)], [], 0, NOW);
check('the same message twice is one', !p.send.length, p);
p = dhPlan([fr(1, 20, { status: 'delivered' }), fr(2, 18, { status: 'read' })], [], 0, NOW);
check('delivered and read do not count', !p.send.length && p.word === 'delivery ok', p);
const FRI = Date.parse('2026-12-18T10:00:00Z');
const frF = (w, minAgo, kind) => ({ ts: new Date(FRI - minAgo * 60000).toISOString(), payload: { status: 'failed', wamid: 'wamid.' + w, okind: kind } });
check('weekend: only the urgent kinds count (as the fail mail)', !dhPlan([frF(1, 20, 'agent'), frF(2, 18, 'agent')], [], 0, FRI).send.length && dhPlan([frF(1, 20, 'reply'), frF(2, 18, null)], [], 0, FRI).send.length === 2);
check('subject: the number and 30 minutes, no long dash', /3/.test(dhSubject(3)) && /30/.test(dhSubject(3)) && !/—/.test(dhSubject(3)));

console.log('\n3. the endpoint (fake fetch)');
const env = { SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const world = (o) => {
  const st = Object.assign({ [DH_KEY_HASH]: HASH }, o.state || {});
  const calls = { touched: [], logs: [], writes: [] };
  globalThis.fetch = async (u, init) => {
    const m = (init && init.method) || 'GET';
    calls.touched.push(m + ' ' + u);
    if (u.includes('/rest/v1/server_state?select=value&key=eq.' + DH_KEY_HASH)) return { ok: true, json: async () => (st[DH_KEY_HASH] !== undefined ? [{ value: st[DH_KEY_HASH] }] : []) };
    if (u.includes('/rest/v1/server_state')) {
      if (m === 'PATCH' || m === 'POST') { const b = JSON.parse(init.body); const row = Array.isArray(b) ? b[0] : b; if (row && row.value !== undefined) st[DH_LAST] = row.value; calls.writes.push(row); return { ok: true, status: 200, json: async () => [{}], text: async () => '' }; }
      // casLast: what the compare-and-swap read sees (select=value,updated_at), not the first plain read: a race
      const v = o.casLast !== undefined && u.includes('select=value,updated_at') ? o.casLast : st[DH_LAST];
      return { ok: true, json: async () => (v !== undefined ? [{ value: v, updated_at: 'u' }] : []) };
    }
    if (u.includes('event_type=eq.wa_delivery')) return { ok: true, json: async () => o.fails || [] };
    if (u.includes('event_type=eq.wa_fail_mail')) return { ok: true, json: async () => o.mails || [] };
    if (u.endsWith('/rest/v1/notifications_log') && m === 'POST') { calls.logs.push(JSON.parse(init.body)[0]); return { ok: true }; }
    return { ok: false, status: 599, json: async () => ({}) };
  };
  return { st, calls };
};
const mailed = [];
const deps = { accessToken: async () => ({ token: 't', email: 'owner@x.test' }), sendMailTo: async (t, to, cc, subj, html) => { mailed.push({ to, subj, html }); } };
const req = (key, method = 'POST') => ({ request: { method, headers: { get: (h) => (h === 'x-delivery-key' ? key : null) } }, env });
const go = async (key, o, method) => { resetCache(); const w = world(o || {}); const r = await onRequest(req(key, method), deps); return { status: r.status, word: await r.text(), w }; };
let r = await go(null);
check('no key: 403, nothing read', r.status === 403 && r.w.calls.touched.length === 0, r);
r = await go('x'.repeat(40));
check('a wrong key: 403, no mail', r.status === 403 && r.word === 'forbidden' && !mailed.length, r);
r = await go(KEY, { state: { [DH_KEY_HASH]: '' } });
check('no hash stored yet: 503 "delivery off"', r.status === 503 && r.word === 'delivery off', r);
r = await go(KEY, {}, 'GET');
check('GET is refused (405)', r.status === 405);
r = await go(KEY, { fails: [] });
check('right key, nothing failed: "delivery ok", no mail', r.status === 200 && r.word === 'delivery ok' && !mailed.length, r);
r = await go(KEY, { fails: [fr(1, 20), fr(2, 18)] });
check('two failures: one mail to the owner\'s own box, logged', r.word === 'delivery mailed' && mailed.length === 1 && mailed[0].to[0] === 'owner@x.test' && r.w.calls.logs.length === 1 && r.w.calls.logs[0].event_type === DH_EVENT, { r, mailed });
check('the mail shows the message text, escaped', /hello 1/.test(mailed[0].html));
const after = r.w.st[DH_LAST];
r = await (async () => { resetCache(); const w = world({ fails: [fr(1, 20), fr(2, 18)], state: { [DH_LAST]: after } }); const x = await onRequest(req(KEY), deps); return { word: await x.text() }; })();
check('a second call within the hour: no second mail', r.word === 'delivery covered' && mailed.length === 1, r);
mailed.length = 0;
const bad = { accessToken: async () => ({ token: 't', email: 'owner@x.test' }), sendMailTo: async () => { throw new Error('graph 500'); } };
resetCache();
const w2 = world({ fails: [fr(1, 20), fr(2, 18)] });
const x2 = await onRequest(req(KEY), bad);
check('a mail that failed: 502, and the hour is given back', x2.status === 502 && Date.parse(w2.st[DH_LAST]) < NOW - 3600e3, w2.st[DH_LAST]);

mailed.length = 0;
r = await go(KEY, { fails: [fr(1, 20), fr(2, 18)], casLast: new Date(NOW - 60000).toISOString() });
check('a race: another call took the hour between the read and the claim = no mail', r.word === 'delivery covered' && mailed.length === 0, r);

resetCache();
await go('y'.repeat(40));
const w3 = world({});
for (let i = 0; i < 5; i++) await onRequest(req('z'.repeat(40)), deps);
check('five wrong-key calls within a minute: no database read (the hash is cached)', w3.calls.touched.length === 0, w3.calls.touched);

console.log('\n4. wired in');
const mw = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8');
check('a machine path (the Worker calls from outside the country gate)', /MACHINE_PATHS = \[[^\]]*'\/api\/delivery-health'/.test(mw));
const ck = fs.readFileSync(new URL('../../workers/clock.js', import.meta.url), 'utf8');
check('the Worker calls it only with DELIVERY_KEY, in a header', /env\.DELIVERY_KEY \? await call\(siteOf\(env\) \+ '\/api\/delivery-health', \{ method: 'POST', headers: \{ 'x-delivery-key': env\.DELIVERY_KEY \} \}/.test(ck));
const rdb = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
const sr = (rdb.match(/export const STATE_READ = \[[^\]]*\]/) || [''])[0];
check('the hash key is not readable by agents (not in STATE_READ)', sr.length > 50 && !sr.includes(DH_KEY_HASH) && !sr.includes(DH_LAST));
const src = fs.readFileSync(new URL('../../functions/api/delivery-health.js', import.meta.url), 'utf8');
check('no raw Hebrew in the source', !/[֐-׿]/.test(src));

// 15/12/2026 (retro): dhPlan avoids a second mail for the same failures only because the gap is longer than the window; lock the ratio so a change of one cannot bring back double mails
check('DH_GAP_MIN is longer than DH_WINDOW_MIN: a failure is inside the window for less time than the gap that blocks a second mail (no double mail for the same failure)', DH_GAP_MIN > DH_WINDOW_MIN, { DH_GAP_MIN, DH_WINDOW_MIN });
Date.now = realNow;
console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

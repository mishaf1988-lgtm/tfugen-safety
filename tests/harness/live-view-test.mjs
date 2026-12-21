// Live view of the assistant's browser (20/12/2026, DECISIONS 20/12/2026 "live view"): /api/live-view and functions/_liveview.js.
// The server_state table and Supabase auth are mocked in memory. Proves: the machine path is off without LIVE_KEY (404) and shut
// with a wrong key (403); only a real JPEG within FRAME_MAX is kept; ONE frame, replaced; pause keeps no picture; only the owner
// with the second factor reads it; stop deletes the frame at once and the browser hears "stop"; a frame is gone after its TTL
// (read, and the 5-minute scrub), and never later than 15 minutes; the stop flag survives the frame so a still-posting browser stays stopped.
import fs from 'fs';
import { onRequest } from './_build/live-view.mjs';
import { liveScrub, LIVE_TTL_MS, LIVE_MAX_MS, FRAME_MAX, isJpeg, sidOk, imgOk, FRAME_KEY, CTL_KEY } from './_build/_liveview.mjs';
import { ADMIN_EMAIL } from './_build/_shared.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };

let failDelete = false;
const store = new Map();                       // server_state: key -> value text
const users = { 'tok-owner': { email: ADMIN_EMAIL, id: 'u1' }, 'tok-other': { email: 'someone@tfugen.local', id: 'u2' } };
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), m = (o.method || 'GET').toUpperCase();
  if (u.includes('/auth/v1/user')) {
    const t = String((o.headers || {}).Authorization || '').replace('Bearer ', '');
    return users[t] ? new Response(JSON.stringify(users[t]), { status: 200 }) : new Response('{}', { status: 401 });
  }
  if (u.includes('/rest/v1/app_users')) return new Response(JSON.stringify([{ role: '\u05d0\u05d3\u05de\u05d9\u05df', active: true }]), { status: 200 });
  if (u.includes('/rest/v1/server_state')) {
    const keys = (decodeURIComponent((u.match(/key=in\.\(([^)]*)\)/) || [])[1] || '')).split(',').filter(Boolean);
    if (m === 'GET') return new Response(JSON.stringify(keys.filter((k) => store.has(k)).map((k) => ({ key: k, value: store.get(k), updated_at: 'x' }))), { status: 200 });
    if (m === 'POST') { JSON.parse(o.body).forEach((r) => store.set(r.key, r.value)); return new Response('', { status: 201 }); }
    if (m === 'DELETE' && failDelete) return new Response('{}', { status: 500 });
    if (m === 'DELETE') { keys.forEach((k) => store.delete(k)); return new Response(null, { status: 204 }); }
  }
  return new Response('{}', { status: 404 });
};

const env = { SUPABASE_SERVICE_ROLE_KEY: 'svc', LIVE_KEY: 'k-123', };
const jpeg = (n = 2000) => { const b = new Uint8Array(n); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[n - 2] = 0xff; b[n - 1] = 0xd9; return b; };
const aalTok = (t, aal) => t + '.' + btoa(JSON.stringify({ aal })).replace(/=+$/, '') + '.sig';
const SID = 'abcd1234efgh', SID2 = 'zzzz9999yyyy';
const mreq = (qs, body, key = 'k-123') => new Request('https://x/api/live-view?' + qs, { method: 'POST', headers: { 'x-live-key': key }, body });
const oreq = (qs = '', method = 'GET', tok = 'tok-owner', aal = 'aal2') => new Request('https://x/api/live-view' + (qs ? '?' + qs : ''), { method, headers: { Authorization: 'Bearer ' + aalTok(tok, aal) } });
const T0 = new Date('2026-12-20T10:00:00Z');
const at = (ms) => new Date(T0.getTime() + ms);
const call = async (r, now = T0) => { const x = await onRequest({ request: r, env }, now); return { s: x.status, j: await x.json().catch(() => null) }; };
// the owner's token is checked by Supabase by its whole string; map the aal-suffixed forms back
for (const aal of ['aal1', 'aal2']) for (const t of ['tok-owner', 'tok-other']) users[aalTok(t, aal)] = users[t];

// --- who may post
let r = await onRequest({ request: mreq('s=' + SID, jpeg()), env: { ...env, LIVE_KEY: '' } }, T0);
check('no LIVE_KEY configured: 404, nothing stored', r.status === 404 && store.size === 0, r.status);
r = await call(mreq('s=' + SID, jpeg(), 'wrong'));
check('wrong key: 403, nothing stored', r.s === 403 && store.size === 0, r);
r = await call(mreq('s=bad!', jpeg()));
check('bad session id: 400', r.s === 400, r);
r = await call(mreq('s=' + SID, new TextEncoder().encode('<html><script>alert(1)</script></html>')));
check('HTML sent as a picture: 415, nothing stored', r.s === 415 && store.size === 0, r);
r = await call(mreq('s=' + SID, jpeg(FRAME_MAX + 10)));
check('a frame over FRAME_MAX: 413, nothing stored', r.s === 413 && store.size === 0, r);
check('isJpeg and sidOk are strict', isJpeg(jpeg()) && !isJpeg(new Uint8Array([1, 2, 3, 4, 5])) && sidOk(SID) && !sidOk('A/../x'));

// --- one frame, replaced
r = await call(mreq('s=' + SID, jpeg(2000)));
check('a real JPEG: ok, stop false', r.s === 200 && r.j.ok === true && r.j.stop === false, r);
const first = JSON.parse(store.get(FRAME_KEY));
await call(mreq('s=' + SID, jpeg(3000)), at(3000));
const second = JSON.parse(store.get(FRAME_KEY));
check('the second frame replaces the first: one row, same start, new time', [...store.keys()].filter((k) => k === FRAME_KEY).length === 1 && second.started === first.started && second.at !== first.at && second.img.length > first.img.length);

// --- who may read
r = await call(oreq('', 'GET', 'tok-other'), at(3500));
check('a logged-in user who is not the owner: 403', r.s === 403, r);
r = await call(oreq('', 'GET', 'tok-owner', 'aal1'), at(3500));
check('the owner without the second factor: 401', r.s === 401, r);
r = await onRequest({ request: new Request('https://x/api/live-view'), env }, at(3500)); const anon = r.status;
check('no login at all: 401', anon === 401, anon);
r = await call(oreq(), at(3500));
check('the owner with the second factor: sees the newest frame', r.s === 200 && r.j.active === true && r.j.paused === false && typeof r.j.img === 'string' && r.j.img.length > 1000, r.s);
const stamp = r.j.at;
r = await call(oreq('since=' + encodeURIComponent(stamp)), at(3600));
check('same frame as the page already has: {same:true}, no picture again', r.s === 200 && r.j.same === true && !r.j.img, r);

// --- pause keeps no picture
r = await call(mreq('s=' + SID + '&pause=1', undefined), at(6000));
check('pause: ok, and the stored row has no picture', r.s === 200 && JSON.parse(store.get(FRAME_KEY)).img === null && JSON.parse(store.get(FRAME_KEY)).paused === true);
r = await call(oreq(), at(6100));
check('the owner sees "paused" and no picture', r.j.active && r.j.paused === true && !r.j.img, r);
await call(mreq('s=' + SID, jpeg(2500)), at(9000));

// --- stop
r = await call(oreq('stop=1', 'POST'), at(9500));
check('stop: ok, the frame is deleted at once', r.s === 200 && !store.has(FRAME_KEY) && store.has(CTL_KEY), [...store.keys()]);
r = await call(mreq('s=' + SID, jpeg()), at(12000));
check('the browser that posts after stop hears stop:true and nothing is stored', r.j.stop === true && !store.has(FRAME_KEY), r);
r = await call(oreq(), at(12100));
check('after stop the page shows no active view', r.j.active === false, r);
r = await call(mreq('s=' + SID2, jpeg()), at(20000));
check('a NEW session (another id) after a stop is not stopped', r.j.stop === false && store.has(FRAME_KEY), r);
r = await call(mreq('s=' + SID2 + '&end=1', undefined), at(21000));
check('end: its own frame is deleted, and the OTHER session\'s stop flag stays', r.j.ok && !store.has(FRAME_KEY) && JSON.parse(store.get(CTL_KEY)).stops.length === 1 && JSON.parse(store.get(CTL_KEY)).stops[0].sid === SID, [...store.keys()]);
await call(mreq('s=' + SID + '&end=1', undefined), at(21500));          // the first session ends too: its flag goes

// --- life limits
await call(mreq('s=' + SID, jpeg()), at(0));
r = await call(oreq(), at(LIVE_TTL_MS - 1000));
check('a frame just inside its TTL is shown', r.j.active === true, r);
r = await call(oreq(), at(LIVE_TTL_MS + 1000));
check('past the TTL the owner gets "no view" and the row is deleted on that read', r.j.active === false && !store.has(FRAME_KEY), [...store.keys()]);
await call(mreq('s=' + SID, jpeg()), at(0));
let sc = await liveScrub(env, at(LIVE_TTL_MS - 1000).getTime());
check('scrub inside the TTL keeps the frame', sc.scrubbed === false && store.has(FRAME_KEY));
sc = await liveScrub(env, at(LIVE_TTL_MS + 1000).getTime());
check('scrub after the TTL deletes it', sc.scrubbed === true && !store.has(FRAME_KEY));
check('TTL plus the 5-minute watch stays under the 15-minute limit', LIVE_TTL_MS + 5 * 60 * 1000 <= LIVE_MAX_MS);
await call(mreq('s=' + SID, jpeg()), at(0));
await call(oreq('stop=1', 'POST'), at(1000));
await liveScrub(env, at(LIVE_TTL_MS + 5000).getTime());
check('the stop flag outlives the frame (a browser still posting stays stopped)', store.has(CTL_KEY));
await liveScrub(env, at(LIVE_MAX_MS + 5000).getTime());
check('and is deleted after LIVE_MAX_MS', !store.has(CTL_KEY));

// --- review 20/12/2026: a failed delete is not "stopped"; a frame that raced the stop is never shown; the country gate
await call(mreq('s=' + SID, jpeg()), at(0));
failDelete = true;
r = await call(oreq('stop=1', 'POST'), at(1000));
check('stop while the delete fails: 502 (not "stopped"), the owner presses again', r.s === 502 && r.j.ok === false, r);
failDelete = false;
await call(oreq('stop=1', 'POST'), at(1500));
store.set(FRAME_KEY, JSON.stringify({ sid: SID, started: at(0).toISOString(), at: at(1600).toISOString(), paused: false, img: 'AAAA' }));   // an upload that read the state before the stop and wrote after it
r = await call(oreq(), at(1700));
check('a frame of a stopped session that raced the stop is not shown, and is deleted', r.j.active === false && !store.has(FRAME_KEY), r);
await onRequest({ request: mreq('s=' + SID + '&end=1', undefined), env }, at(1800));
const mw = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8');
check('the country gate is skipped for /api/live-view only with the machine header', /path === '\/api\/live-view'\) return !!request\.headers\.get\('x-live-key'\)/.test(mw) && !/MACHINE_PATHS = \[[^\]]*live-view/.test(mw));

// --- adversarial run 20/12/2026: proven paths
// 4. one stop flag per session: another session's stop or end never clears it
await call(mreq('s=' + SID, jpeg()), at(0));
await call(oreq('stop=1', 'POST'), at(100));                                   // SID stopped
await call(mreq('s=' + SID2, jpeg()), at(200));                                // SID2 starts (SID is stopped, SID2 is not)
await call(oreq('stop=1', 'POST'), at(300));                                   // SID2 stopped too
r = await call(mreq('s=' + SID, jpeg()), at(400));
check('two sessions stopped one after the other: the FIRST one still hears stop', r.j.stop === true, r);
await call(mreq('s=' + SID2 + '&end=1', undefined), at(500));
r = await call(mreq('s=' + SID, jpeg()), at(600));
check('"end" of the second session does not clear the first one\'s stop', r.j.stop === true, r);
await call(mreq('s=' + SID + '&end=1', undefined), at(700));
check('and "end" of the stopped session clears its own flag', !store.has(CTL_KEY), [...store.keys()]);
// a stopped session that posts again does not delete ANOTHER session's frame
await call(mreq('s=' + SID, jpeg()), at(0));
await call(oreq('stop=1', 'POST'), at(100));
await call(mreq('s=' + SID2, jpeg()), at(200));
await call(mreq('s=' + SID, jpeg()), at(300));
check('a stopped session posting again does not delete another session\'s frame', store.has(FRAME_KEY) && JSON.parse(store.get(FRAME_KEY)).sid === SID2);
await call(mreq('s=' + SID2 + '&end=1', undefined), at(400)); await call(mreq('s=' + SID + '&end=1', undefined), at(500));
// 5. a failed delete on "end" is told, not hidden
await call(mreq('s=' + SID, jpeg()), at(0));
failDelete = true;
r = await call(mreq('s=' + SID + '&end=1', undefined), at(100));
check('"end" while the delete fails: 502, not ok', r.s === 502 && r.j.ok === false, r);
failDelete = false; await call(mreq('s=' + SID + '&end=1', undefined), at(200));
// 6. corrupt rows
store.set(FRAME_KEY, JSON.stringify({ sid: SID, started: '2099-01-01T00:00:00Z', at: '2099-01-01T00:00:00Z', paused: false, img: '/9j/4AAQSkZJRgABAQ==' }));
r = await call(oreq(), at(0));
check('a frame dated in the future is not shown, and is deleted', r.j.active === false && !store.has(FRAME_KEY), r);
store.set(FRAME_KEY, JSON.stringify({ sid: SID, started: T0.toISOString(), at: T0.toISOString(), paused: false, img: '<svg onload=alert(1)>' }));
r = await call(oreq(), at(1000));
check('a row whose picture is not clean base64 never reaches the page', r.j.active === false && !('img' in r.j), r);
store.delete(FRAME_KEY);
store.set(CTL_KEY, JSON.stringify({ stops: [{ sid: SID, at: '2099-01-01T00:00:00Z' }] }));
await liveScrub(env, at(0).getTime());
check('the scrub drops a stop flag dated in the future', !store.has(CTL_KEY), [...store.keys()]);

// pairs: the picture and id filters, 3 real inputs that must pass and 3 that must not
check('sidOk: 3 real ids pass', ['abcd1234efgh', 'z9y8x7w6v5u4t3s2', 'a1b2c3d4'].every(sidOk));
check('sidOk: 3 hostile ids fail', ['A/../x', 'abcd%0a1234', 'short'].every((x) => !sidOk(x)));
check('imgOk: 3 real base64 pictures pass', ['/9j/4AAQSkZJRgABAQ==', 'QUJDREVGR0hJSktM', 'iVBORw0KGgoAAAANSUhEUg'].every(imgOk));
check('imgOk: 3 corrupt values fail', ['<svg onload=alert(1)>', { a: 1 }, 'abc'].every((x) => !imgOk(x)));

// --- key choice (20/12/2026): LIVE_KEY wins when it exists; without it the assistant's ROUTINE_KEY opens the same door; neither = off
store.clear();
let r2 = await onRequest({ request: mreq('s=' + SID, jpeg(), 'routine-k'), env: { SUPABASE_SERVICE_ROLE_KEY: 'svc', ROUTINE_KEY: 'routine-k' } }, T0);
check('no LIVE_KEY: the ROUTINE_KEY is accepted', r2.status === 200 && store.has(FRAME_KEY), r2.status);
r2 = await onRequest({ request: mreq('s=' + SID, jpeg(), 'routine-k'), env: { SUPABASE_SERVICE_ROLE_KEY: 'svc', LIVE_KEY: 'live-k', ROUTINE_KEY: 'routine-k' } }, T0);
check('with a LIVE_KEY, the ROUTINE_KEY no longer opens it (403)', r2.status === 403, r2.status);
r2 = await onRequest({ request: mreq('s=' + SID, jpeg(), 'whatever'), env: { SUPABASE_SERVICE_ROLE_KEY: 'svc' } }, T0);
check('neither key exists: 404', r2.status === 404, r2.status);
r2 = await onRequest({ request: mreq('s=' + SID, jpeg(), 'wrong'), env: { SUPABASE_SERVICE_ROLE_KEY: 'svc', ROUTINE_KEY: 'routine-k' } }, T0);
check('a wrong key with only ROUTINE_KEY set: 403', r2.status === 403, r2.status);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

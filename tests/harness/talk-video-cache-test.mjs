// The training video through our own address and Cloudflare's cache (27/12/2026: Supabase egress passed 5 GB).
// A signed link, checked before the cache; one read from Storage for many views; Range for phones.
import { talkVidLink, talkVidCheck } from './_build/_talkvid.mjs';
import { onRequest } from './_build/talk-video.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const env = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const NAME = 'talkvid-1-annual-hd.mp4';
const BYTES = new TextEncoder().encode('0123456789');
let reads = [], status = 200;
globalThis.fetch = async (u, init) => {
  reads.push({ u: String(u), h: init.headers });
  const m = /^bytes=(\d+)-(\d+)$/.exec(init.headers.Range || '');
  if (status === 200 && m) return new Response(BYTES.slice(+m[1], +m[2] + 1), { status: 206, headers: { 'Content-Range': 'bytes ' + m[1] + '-' + m[2] + '/10' } });
  return status === 200 ? new Response(BYTES, { headers: { 'Content-Length': '10' } }) : new Response('{}', { status });
};
const store = new Map();
globalThis.caches = { default: {
  put: async (k, r) => { store.set(k, { b: new Uint8Array(await r.arrayBuffer()), h: [...r.headers] }); },
  match: async (req) => {
    const v = store.get(req.url); if (!v) return undefined;
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
    if (!m) return new Response(v.b, { headers: v.h });
    const from = +m[1], to = m[2] ? +m[2] : v.b.length - 1, h = new Headers(v.h);
    h.set('Content-Range', 'bytes ' + from + '-' + to + '/' + v.b.length); h.set('Content-Length', String(to - from + 1));
    return new Response(v.b.slice(from, to + 1), { status: 206, headers: h });
  },
} };
const get = (path, headers, method) => onRequest({ env, request: new Request('https://tapugan-safety.pages.dev' + path, { headers, method: method || 'GET' }) });

console.log('\n1. the link');
const NOW = Date.UTC(2026, 11, 27, 10, 0);
const link = await talkVidLink(env, NAME, NOW);
check('our own address, signed', /^\/api\/talk-video\?f=talkvid-1-annual-hd\.mp4&e=\d+&s=[0-9a-f]{64}$/.test(link), link);
check('the same link all day (the browser can keep its copy)', link === await talkVidLink(env, NAME, NOW + 3600e3));
check('a name that is not a talk video: no link', (await talkVidLink(env, '../backups/x.json', NOW)) === '' && (await talkVidLink(env, 'sig-1.png', NOW)) === '');
for (const n of ['talkvid-1.mp4', 'talkvid-1798060085515-annual-hd.mp4', 'talkvid-1795953192509-annual-wide-hd.mp4']) check('a talk video name gets a link: ' + n, (await talkVidLink(env, n, NOW)) !== '');
for (const n of ['talkvid-1.mp4.json', 'backups/talkvid-1.mp4', 'talkvid-.mp4']) check('any other name gets none: ' + n, (await talkVidLink(env, n, NOW)) === '');
const q = new URL('https://x' + link).searchParams, e = q.get('e'), s = q.get('s');
check('valid now', await talkVidCheck(env, NAME, e, s, NOW));
check('not after it ends', !(await talkVidCheck(env, NAME, e, s, Number(e) * 1000 + 1)));
check('not for another file', !(await talkVidCheck(env, 'talkvid-2.mp4', e, s, NOW)));
check('not with a later end time', !(await talkVidCheck(env, NAME, String(Number(e) + 86400), s, NOW)));
check('not under another server key', !(await talkVidCheck({ SUPABASE_SERVICE_ROLE_KEY: 'other' }, NAME, e, s, NOW)));

console.log('\n2. the endpoint');
const live = await talkVidLink(env, NAME);
let r = await get(live);
check('first view: read from Storage with the server key, then kept', r.status === 200 && (await r.text()) === '0123456789' && r.headers.get('X-Vid-Cache') === 'MISS' && reads.length === 1
  && reads[0].u === SB + '/storage/v1/object/incidents-photos/' + NAME && reads[0].h.apikey === 'srv', { s: r.status, reads: reads.length });
r = await get(live);
check('second view: from the cache, Storage not asked', r.status === 200 && r.headers.get('X-Vid-Cache') === 'HIT' && reads.length === 1);
check('the browser may keep it a day, privately', r.headers.get('Cache-Control') === 'private, max-age=86400' && r.headers.get('Content-Type') === 'video/mp4');
r = await get(live, { Range: 'bytes=2-4' });
check('a phone asking for a part gets 206 with that part', r.status === 206 && (await r.text()) === '234' && r.headers.get('Content-Range') === 'bytes 2-4/10');
r = await get('/api/talk-video?f=' + NAME);
check('no signature: 403, even though the file is in the cache', r.status === 403 && r.headers.get('Cache-Control') === 'no-store');
r = await get(live.replace(/s=./, 's=z'));
check('a bad signature: 403', r.status === 403);
r = await get(live, {}, 'POST');
check('only GET and HEAD', r.status === 405);
console.log('\n3. the cache does not keep the file');
const put = caches.default.put;
for (const [how, fn] of [['put fails', async () => { throw new Error('no'); }], ['put keeps nothing', async (k, x) => { await x.arrayBuffer(); }]]) {
  store.clear(); caches.default.put = fn;
  r = await get(live, { Range: 'bytes=0-1' });
  check(how + ': a phone still gets 206 with its part', r.status === 206 && (await r.text()) === '01' && r.headers.get('X-Vid-Cache') === 'NONE', r.status);
  r = await get(live);
  check(how + ': a full view still gets the whole file', r.status === 200 && (await r.text()) === '0123456789');
}
caches.default.put = put; store.clear();
status = 400;
r = await get(await talkVidLink(env, 'talkvid-9.mp4'));
check('a missing file: 404, nothing kept', r.status === 404 && ![...store.keys()].some((k) => k.includes('talkvid-9')));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

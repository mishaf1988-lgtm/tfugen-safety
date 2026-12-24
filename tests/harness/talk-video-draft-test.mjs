// /api/routine-db op talk_video_draft (29/11/2026, Michael on WhatsApp: "do it: a refresher training"): a draft
// annual training with a video from the training decks folder and up to 5 questions. Only a draft of kind annual,
// one per title, the video only an .mp4 from that folder (max 50MB), copied into the photos bucket; Michael names
// and signs as the trainer and publishes in the app.
import { onRequest, talkVideoDraftCheck, TALK_DRAFT, TALK_VID_DIR, TALK_VID_MAX, talkWideCheck, talkWideObj, talkWideName, TALK_WIDE_SUFFIX, TALK_HD_SUFFIX, talkHdName, mp4Duration, TALK_DUR_TOL, odVidCheck, odVidSession, OD_VID_CHUNK, OD_VID_KEY } from './_build/routine-db.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const Q = (q, c = 1) => ({ q, a: ['אחת', 'שתיים', 'שלוש', 'ארבע'], c });
const GOOD = { op: 'talk_video_draft', agent: 'dev-fire', why: 'refresher for forklift drivers', title: 'רענון שנתי למלגזנים', video: '2026-11-20 - סרטון הדרכה - מלגזה.mp4', quiz: [Q('כל כמה זמן בודקים?')], subjects: 'מלגזות' };
// an mp4 head with a movie header (mvhd v0): timescale 1000, the length in seconds (security review 30/11/2026)
const MP4 = (sec = 600) => { const b = new Uint8Array(96); b.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70], 0); const dv = new DataView(b.buffer); b.set([0x6d, 0x76, 0x68, 0x64], 36); dv.setUint32(52, 1000); dv.setUint32(56, Math.round(sec * 1000)); return b; };

let talks = [], calls = [], video = MP4(), videoStatus = 200, upStatus = 200, noWide = false, noHd = true, baseVideo = MP4(), baseStatus = 200;
// od_put_video (30/11/2026): the waiting pieces in the bucket, the one PUT to Graph and its own state row
let vidState = null, vidTaken = false, putStatus = 201, pieceStatus = 200, pieces = new Map(), got = [];
globalThis.fetch = async (url, opt = {}) => {
  const method = opt.method || 'GET';
  calls.push({ url, method, body: opt.body });
  if (url.startsWith(SB + '/rest/v1/oauth_tokens')) return new Response(JSON.stringify([{ user_email: 'm@x', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite' }]), { status: 200 });
  if (url.startsWith(SB + '/storage/v1/object/incidents-photos/od-up/')) {
    const name = url.split('/incidents-photos/')[1];
    if (method === 'POST') { if (pieceStatus === 200) pieces.set(name, opt.body.slice()); return new Response('{}', { status: pieceStatus }); }
    return pieces.has(name) ? new Response(pieces.get(name), { status: 200 }) : new Response('no', { status: 404 });
  }
  if (url === SB + '/storage/v1/object/incidents-photos' && method === 'DELETE') { for (const n of JSON.parse(opt.body).prefixes) pieces.delete(n); return new Response('[]', { status: 200 }); }
  if (url.startsWith('https://graph.microsoft.com/') && method === 'PUT') { got.push({ url, bytes: opt.body, auth: opt.headers.Authorization }); return new Response(JSON.stringify(putStatus === 201 ? { size: opt.body.length } : {}), { status: putStatus }); }
  if (url.startsWith('https://graph.microsoft.com/') && url.includes('?select=id')) return new Response('{}', { status: vidTaken ? 200 : 404 });
  if (url.startsWith('https://graph.microsoft.com/') && noHd && decodeURIComponent(url).includes(TALK_HD_SUFFIX)) return new Response('{}', { status: 404 });
  if (url.startsWith(SB + '/rest/v1/server_state') && (decodeURIComponent(url).includes(OD_VID_KEY) || String(opt.body || '').includes(OD_VID_KEY))) {
    if (method === 'GET') return new Response(JSON.stringify(vidState === null ? [] : [{ key: OD_VID_KEY, value: vidState, updated_at: '2026-11-30T00:00:00Z' }]), { status: 200 });
    const b = JSON.parse(opt.body); vidState = Array.isArray(b) ? b[0].value : b.value; return new Response(JSON.stringify([{ key: OD_VID_KEY }]), { status: 200 });
  }
  if (url.startsWith('https://graph.microsoft.com/') && noWide && decodeURIComponent(url).includes(TALK_WIDE_SUFFIX)) return new Response('{}', { status: 404 });
  if (url.startsWith('https://graph.microsoft.com/')) return videoStatus === 200 ? new Response(video, { status: 200 }) : new Response('{}', { status: videoStatus });
  if (url.startsWith(SB + '/storage/v1/object/') && method === 'GET') return baseStatus === 200 ? new Response(baseVideo, { status: 200 }) : new Response('no', { status: baseStatus });
  if (url.startsWith(SB + '/storage/v1/object/')) return new Response(upStatus === 200 ? '{"Key":"x"}' : 'no', { status: upStatus });
  if (url.startsWith(SB + '/rest/v1/toolbox_talks')) {
    if (method === 'POST') { const r = JSON.parse(opt.body); talks.push(r); return new Response(JSON.stringify([{ ...r, ts: r.ts.replace('Z', '+00:00') }]), { status: 201 }); }
    const byId = /[?&]id=eq\.([^&]*)/.exec(url);
    if (byId) return new Response(JSON.stringify(talks.filter((x) => x.id === decodeURIComponent(byId[1]))), { status: 200 });
    const t = decodeURIComponent((/title=eq\.([^&]*)/.exec(url) || [])[1] || '');
    return new Response(JSON.stringify(talks.filter((x) => x.title === t && x.created_by === 'routine' && x.kind === 'annual')), { status: 200 });
  }
  if (url.startsWith(SB + '/rest/v1/server_state')) {
    if (method === 'GET') return new Response(JSON.stringify(made === null ? [] : [{ key: 'talk_made', value: made, updated_at: '2026-11-29T00:00:00Z' }]), { status: 200 });
    const b = JSON.parse(opt.body); made = Array.isArray(b) ? b[0].value : b.value; return new Response(JSON.stringify([{ key: 'talk_made' }]), { status: 200 });
  }
  return new Response('[]', { status: 200 });
};
let made = null;
const call = async (body, key = 'k-123') => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV });
  return { status: r.status, json: await r.json() };
};
const writes = () => calls.filter((c) => c.method !== 'GET' && !c.url.includes('oauth_tokens'));

(async () => {
  console.log('\n1. the key');
  calls = [];
  check('no key: 403, nothing read or written', (await call(GOOD, '')).status === 403 && !calls.length);
  check('wrong key: 403', (await call(GOOD, 'nope')).status === 403 && !calls.length);

  console.log('\n2. the check (pure)');
  const bad = (o, why) => { const r = talkVideoDraftCheck({ ...GOOD, ...o }); check(why, !!r.error, r); };
  check('a good request passes, kind and status are not taken from the caller', !talkVideoDraftCheck(GOOD).error && talkVideoDraftCheck(GOOD).quiz.length === 1);
  bad({ s: 'published' }, 'status from the caller: refused (only a draft)');
  bad({ kind: 'weekly' }, 'kind from the caller: refused');
  bad({ id: 'ann-2026' }, 'an id from the caller: refused (never overwrites a training)');
  bad({ video_url: 'https://evil/x.mp4' }, 'a video URL from the caller: refused');
  bad({ video: '../../x.mp4' }, 'a path out of the folder: refused');
  bad({ video: 'a/b.mp4' }, 'a sub path: refused');
  bad({ video: 'x.exe' }, 'not .mp4: refused');
  bad({ title: 'רענון — שנתי' }, 'a long dash in the title: refused');
  bad({ title: 'עובד 123456789' }, 'ID-like digits in the title: refused');
  bad({ quiz: [] }, 'no questions: refused');
  bad({ quiz: [1, 2, 3, 4, 5, 6].map(() => Q('שאלה טובה')) }, 'six questions: refused');
  bad({ quiz: [{ q: 'שאלה טובה', a: ['a', 'b', 'c'], c: 0 }] }, 'three answers: refused');
  bad({ quiz: [{ ...Q('שאלה טובה'), c: 4 }] }, 'correct answer out of range: refused');
  bad({ quiz: [{ ...Q('שאלה טובה'), x: '<script>' }] }, 'an extra key in a question: refused');
  bad({ agent: 'Bad Name' }, 'bad agent name: refused');
  bad({ why: '' }, 'no why: refused');

  console.log('\n3. the draft');
  calls = []; talks = [];
  let r = await call(GOOD);
  const row = talks[0] || {};
  check('written: one draft row, kind annual, status draft, created_by routine', r.json.ok && talks.length === 1 && row.s === TALK_DRAFT && row.kind === 'annual' && row.created_by === 'routine', r.json);
  check('the video read from the decks folder only', calls.some((c) => c.url.startsWith('https://graph.microsoft.com/') && decodeURIComponent(c.url).includes(TALK_VID_DIR + '/' + GOOD.video)));
  const up = calls.find((c) => c.url.startsWith(SB + '/storage/v1/object/'));
  check('the video copied to the photos bucket under an ascii name, no upsert', up && /\/storage\/v1\/object\/incidents-photos\/talkvid-\d+-annual\.mp4$/.test(up.url) && up.method === 'POST');
  check('video_url = the public form the worker page signs', row.video_url === up.url.replace('/storage/v1/object/', '/storage/v1/object/public/'), row.video_url);
  check('quiz and subjects kept, nothing else', row.quiz.length === 1 && row.quiz[0].c === 1 && row.subjects === GOOD.subjects && Object.keys(row).sort().join() === 'created_by,d,id,kind,quiz,s,subjects,title,ts,video_url', Object.keys(row));
  const rec = JSON.parse(made || '[]');
  check('recorded for publishing on his request (29/11/2026): id, agent, and the ts string the database returned', rec.length === 1 && rec[0].id === row.id && rec[0].agent === GOOD.agent && rec[0].ts === row.ts.replace('Z', '+00:00'), rec);
  check('no PATCH of a talk or DELETE anywhere', !calls.some((c) => (c.method === 'PATCH' && c.url.includes('toolbox_talks')) || c.method === 'DELETE'));

  console.log('\n4. a second call, and failures');
  calls = [];
  r = await call(GOOD);
  check('same title again: returns the first draft, nothing new read or written', r.json.ok && r.json.exists && r.json.id === row.id && talks.length === 1 && !writes().length, r.json);
  talks = []; calls = []; videoStatus = 404;
  r = await call(GOOD);
  check('video not in the folder: error, nothing written', !r.json.ok && /not found/.test(r.json.error) && !writes().length, r.json);
  videoStatus = 200; video = new Uint8Array(64); calls = [];
  r = await call(GOOD);
  check('not an mp4 inside: error, nothing written', !r.json.ok && /not an mp4/.test(r.json.error) && !writes().length, r.json);
  video = new Uint8Array(TALK_VID_MAX + 1); video.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70]); calls = [];
  r = await call(GOOD);
  check('over 50MB: error, nothing written', !r.json.ok && /size/.test(r.json.error) && !writes().length, r.json);
  { const real = globalThis.fetch; let read = false;
    globalThis.fetch = async (u, o) => u.startsWith('https://graph.microsoft.com/') ? { ok: true, status: 200, headers: new Headers({ 'content-length': String(TALK_VID_MAX + 1) }), arrayBuffer: async () => { read = true; return MP4().buffer; } } : real(u, o);
    calls = []; r = await call(GOOD); globalThis.fetch = real;
    check('declared size over 50MB: stops before reading the file (security review 29/11/2026)', !r.json.ok && /size/.test(r.json.error) && !read && !talks.length, r.json); }
  video = MP4(); upStatus = 500; calls = [];
  r = await call(GOOD);
  check('upload failed: error, no row', !r.json.ok && /upload/.test(r.json.error) && !talks.length, r.json);

  console.log('\n5. the wide copy (30/11/2026: a lying version for the computer)');
  upStatus = 200; video = MP4(); talks = []; calls = []; noWide = false;
  r = await call(GOOD);
  const ups = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/') && c.method === 'POST');
  check('the draft reads "<name> (wide).mp4" from the decks folder', calls.some((c) => c.url.startsWith('https://graph.microsoft.com/') && decodeURIComponent(c.url).includes(TALK_VID_DIR + '/' + talkWideName(GOOD.video))));
  check('the draft puts it beside the standing one with -wide before .mp4', r.json.ok && r.json.wide === true && ups.length === 2 && ups[1].url === ups[0].url.replace(/\.mp4$/, '-wide.mp4'), ups.map((c) => c.url));
  check('the video_url is still the standing one (no new column, no wide in the row)', talks[0].video_url.endsWith('-annual.mp4') && !JSON.stringify(talks[0]).includes('wide'), talks[0]);
  talks = []; calls = []; noWide = true;
  r = await call(GOOD);
  check('no wide file in the folder: the draft as before, one upload, wide false', r.json.ok && r.json.wide === false && calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/')).length === 1, r.json);
  noWide = false;
  const vu = talks[0].video_url;
  check('talkWideObj: our own talkvid file only', talkWideObj(vu, SB) === vu.split('/').pop().replace('.mp4', '-wide.mp4') && talkWideObj('https://evil/storage/v1/object/public/incidents-photos/talkvid-1-annual.mp4', SB) === null && talkWideObj(SB + '/storage/v1/object/public/backups/talkvid-1.mp4', SB) === null && talkWideObj(SB + '/storage/v1/object/public/incidents-photos/talkvid-1-annual-wide.mp4', SB) === null && talkWideObj(SB + '/storage/v1/object/public/incidents-photos/a/../talkvid-1.mp4', SB) === null && talkWideObj(null, SB) === null);
  const W = { op: 'talk_video_wide', agent: 'deck-video', why: 'wide copy for the computer', id: talks[0].id, video: talkWideName(GOOD.video) };
  const badW = (o, why) => { const x = talkWideCheck({ ...W, ...o }); check(why, !!x.error, x); };
  check('talk_video_wide: a good request passes', !talkWideCheck(W).error);
  badW({ video: GOOD.video }, 'wide: a file without " (wide)" refused (never the standing one)');
  badW({ video: '../x' + TALK_WIDE_SUFFIX }, 'wide: a path out of the folder refused');
  badW({ video_url: 'https://evil/x.mp4' }, 'wide: a URL from the caller refused');
  badW({ obj: 'talkvid-1.mp4' }, 'wide: an object name from the caller refused');
  badW({ id: 'a/b' }, 'wide: a bad id refused');
  badW({ video: 'a:b' + TALK_WIDE_SUFFIX }, 'wide: a colon in the name refused');
  badW({ video: 'א'.repeat(130) + TALK_WIDE_SUFFIX }, 'wide: a name over 120 characters refused');
  calls = [];
  r = await call(W);
  const wu = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/') && c.method === 'POST');
  check('talk_video_wide: one upload to the -wide name of that talk, no upsert (never swapped, security review 30/11/2026)', r.json.ok && wu.length === 1 && wu[0].url.endsWith('/incidents-photos/' + talkWideObj(vu, SB)) && !calls.some((c) => c.url.startsWith(SB + '/storage/') && /upsert/i.test(JSON.stringify(c))), r.json);
  upStatus = 409; calls = []; r = await call(W); upStatus = 200;
  check('talk_video_wide: a wide copy already there is not replaced', !r.json.ok && /already there/.test(r.json.error), r.json);
  check('talk_video_wide: no row written, patched or deleted', !calls.some((c) => c.url.includes('/rest/v1/toolbox_talks') && c.method !== 'GET') && !calls.some((c) => c.method === 'DELETE'));
  calls = []; r = await call({ ...W, id: 'nope-1' });
  check('talk_video_wide: no such training, nothing uploaded', !r.json.ok && !calls.some((c) => c.url.startsWith(SB + '/storage/')), r.json);
  talks.push({ id: 'yt-1', video_url: 'https://youtu.be/abc' }); calls = [];
  r = await call({ ...W, id: 'yt-1' });
  check('talk_video_wide: a talk whose video is not our file, nothing uploaded', !r.json.ok && !calls.some((c) => c.url.startsWith(SB + '/storage/')), r.json);
  noWide = true; calls = []; r = await call(W); noWide = false;
  check('talk_video_wide: the file not in the folder, nothing uploaded', !r.json.ok && /not found/.test(r.json.error) && !calls.some((c) => c.url.startsWith(SB + '/storage/') && c.method === 'POST'), r.json);
  video = new Uint8Array(64); calls = []; r = await call(W); video = MP4();
  check('talk_video_wide: not an mp4 inside, nothing uploaded', !r.json.ok && !calls.some((c) => c.url.startsWith(SB + '/storage/') && c.method === 'POST'), r.json);
  calls = []; r = await call(W, 'nope');
  check('talk_video_wide: wrong key, 403, nothing read', r.status === 403 && !calls.length);

  console.log('\n6. HD copies (30/11/2026, Michael: "the quality of the video is not so good")');
  noHd = false; talks = []; calls = [];
  r = await call(GOOD);
  const hups = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/') && c.method === 'POST').map((c) => c.url);
  check('the draft also reads "<name> (HD).mp4" and "<name> (wide) (HD).mp4"', calls.some((c) => decodeURIComponent(c.url).includes(TALK_VID_DIR + '/' + talkHdName(GOOD.video))) && calls.some((c) => decodeURIComponent(c.url).includes(TALK_VID_DIR + '/' + talkHdName(talkWideName(GOOD.video)))));
  check('the draft puts them at -hd and -wide-hd beside the standing one', r.json.ok && r.json.hd === true && r.json.wide_hd === true && hups.length === 4 && hups[2] === hups[0].replace(/\.mp4$/, '-hd.mp4') && hups[3] === hups[0].replace(/\.mp4$/, '-wide-hd.mp4'), hups);
  check('the row keeps the standing 8MB file (no HD in the row)', talks[0].video_url.endsWith('-annual.mp4') && !JSON.stringify(talks[0]).includes('-hd'), talks[0]);
  noHd = true; talks = []; calls = [];
  r = await call(GOOD);
  check('no HD files in the folder: hd false, wide_hd false, two uploads as before', r.json.ok && r.json.hd === false && r.json.wide_hd === false && calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/')).length === 2, r.json);
  const vh = talks[0].video_url;
  check('talkWideObj: (HD) -> -hd, (wide) (HD) -> -wide-hd, (wide) -> -wide, anything else null', talkWideObj(vh, SB, talkHdName(GOOD.video)) === vh.split('/').pop().replace('.mp4', '-hd.mp4') && talkWideObj(vh, SB, talkHdName(talkWideName(GOOD.video))) === vh.split('/').pop().replace('.mp4', '-wide-hd.mp4') && talkWideObj(vh, SB, talkWideName(GOOD.video)) === vh.split('/').pop().replace('.mp4', '-wide.mp4') && talkWideObj(vh, SB, GOOD.video) === null && talkWideObj(SB + '/storage/v1/object/public/incidents-photos/talkvid-1-annual-hd.mp4', SB, talkHdName(GOOD.video)) === null);
  const H = { op: 'talk_video_wide', agent: 'deck-video', why: 'HD copy for the workers', id: talks[0].id, video: talkHdName(GOOD.video) };
  check('talk_video_wide: an HD name passes', !talkWideCheck(H).error && !talkWideCheck({ ...H, video: talkHdName(talkWideName(GOOD.video)) }).error);
  noHd = false; calls = []; r = await call(H);
  let hu = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/') && c.method === 'POST');
  check('talk_video_wide (HD): one upload to <talkvid>-hd.mp4, no upsert', r.json.ok && hu.length === 1 && hu[0].url.endsWith('/incidents-photos/' + vh.split('/').pop().replace('.mp4', '-hd.mp4')) && !/upsert/i.test(JSON.stringify(hu[0])), r.json);
  calls = []; r = await call({ ...H, video: talkHdName(talkWideName(GOOD.video)) });
  hu = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/') && c.method === 'POST');
  check('talk_video_wide (wide HD): one upload to <talkvid>-wide-hd.mp4', r.json.ok && hu.length === 1 && hu[0].url.endsWith('-wide-hd.mp4'), r.json);
  check('mp4Duration: the mvhd length, v0 and v1; null without one', mp4Duration(MP4(629.1)) === 629.1 && mp4Duration(new Uint8Array(64)) === null && mp4Duration(null) === null && (() => { const b = new Uint8Array(80); const dv = new DataView(b.buffer); b.set([0x6d, 0x76, 0x68, 0x64], 8); b[12] = 1; dv.setUint32(32, 1000); dv.setUint32(36, 0); dv.setUint32(40, 616933); return Math.abs(mp4Duration(b) - 616.933) < 1e-9; })());
  video = MP4(612); calls = []; r = await call(H); video = MP4();
  check('talk_video_wide: a copy of another video (12s longer, the electric HD on the forklift training) is refused, nothing uploaded', !r.json.ok && /not the same video/.test(r.json.error) && !calls.some((c) => c.url.startsWith(SB + '/storage/') && c.method === 'POST'), r.json);
  video = MP4(600 + TALK_DUR_TOL - 0.2); calls = []; r = await call({ ...H, video: talkHdName(talkWideName(GOOD.video)) }); video = MP4();
  check('talk_video_wide: the same video within ' + TALK_DUR_TOL + 's (a re-encode rounds the end) passes', r.json.ok, r.json);
  baseVideo = new Uint8Array(64); calls = []; r = await call(H); baseVideo = MP4();
  check('talk_video_wide: the training file length unreadable, nothing uploaded', !r.json.ok && /length/.test(r.json.error) && !calls.some((c) => c.url.startsWith(SB + '/storage/') && c.method === 'POST'), r.json);
  baseStatus = 404; calls = []; r = await call(H); baseStatus = 200;
  check('talk_video_wide: the training file not readable, nothing uploaded', !r.json.ok && !calls.some((c) => c.url.startsWith(SB + '/storage/') && c.method === 'POST'), r.json);
  upStatus = 400; calls = []; r = await call(H); upStatus = 200;
  check('talk_video_wide (HD): an HD copy already there is never replaced', !r.json.ok && /already there/.test(r.json.error), r.json);
  check('talk_video_wide (HD): no row written', !calls.some((c) => c.url.includes('/rest/v1/toolbox_talks') && c.method !== 'GET'));
  noHd = true;

  console.log('\n7. od_put_video: an HD video into the decks folder in pieces');
  const NAME = talkHdName(GOOD.video);
  const SIZE = OD_VID_CHUNK * 2 + 1000;
  const file = new Uint8Array(SIZE); file.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70], 0);
  const b64 = (u) => Buffer.from(u).toString('base64');
  const piece = (off) => ({ op: 'od_put_video', agent: 'deck-video', why: 'HD copy of a training video', name: NAME, size: SIZE, offset: off, b64: b64(file.slice(off, Math.min(off + OD_VID_CHUNK, SIZE))) });
  const badV = (o, why) => { const x = odVidCheck({ ...piece(0), ...o }); check(why, !!x.error, x.error); };
  check('a good first piece passes', !odVidCheck(piece(0)).error);
  badV({ name: GOOD.video }, 'a name without " (HD).mp4" refused (od_put_pdf keeps the 8MB copies)');
  badV({ name: '../' + NAME }, 'a path refused');
  badV({ name: 'a/b' + TALK_HD_SUFFIX }, 'a folder in the name refused');
  badV({ name: 'x' + TALK_HD_SUFFIX + '.pdf' }, 'another type refused');
  badV({ dir: '01_x' }, 'a folder from the caller refused');
  badV({ url: 'https://evil/' }, 'an upload URL from the caller refused');
  badV({ size: TALK_VID_MAX + 1 }, 'over 50MB refused');
  badV({ offset: 1000 }, 'an offset that is not a piece boundary refused');
  badV({ offset: OD_VID_CHUNK, b64: b64(file.slice(0, 10)) }, 'a short piece in the middle refused');
  badV({ b64: b64(new Uint8Array(OD_VID_CHUNK)) }, 'a first piece that is not an mp4 refused');
  badV({ b64: 'A'.repeat(Math.ceil(OD_VID_CHUNK / 3) * 4 + 8) }, 'a piece over the size refused before decoding');
  check('odVidSession: another name, a wrong offset, an expired upload, a bad id or a missing hash = null', (() => { const ok = { name: NAME, size: SIZE, next: 0, id: 'a'.repeat(32), sha: [], exp: new Date(Date.now() + 6e4).toISOString() }; const c = { name: NAME, size: SIZE, offset: 0 }; const n = Date.now(); return !!odVidSession(JSON.stringify(ok), c, n) && !odVidSession(JSON.stringify({ ...ok, name: 'x' }), c, n) && !odVidSession(JSON.stringify(ok), { ...c, offset: OD_VID_CHUNK }, n) && !odVidSession(JSON.stringify({ ...ok, exp: '2020-01-01T00:00:00Z' }), c, n) && !odVidSession(JSON.stringify({ ...ok, id: '../x' }), c, n) && !odVidSession(JSON.stringify({ ...ok, sha: ['x'] }), c, n) && !odVidSession('{broken', c, n); })());
  const same = (u8) => u8.length === file.length && Buffer.compare(Buffer.from(u8), Buffer.from(file)) === 0;
  vidState = null; got = []; calls = [];
  r = await call(piece(OD_VID_CHUNK));
  check('a middle piece with no upload: refused, nothing sent', !r.json.ok && /start again/.test(r.json.error) && !got.length && !pieces.size, r.json);
  r = await call(piece(0));
  check('first piece: waits in the bucket, nothing to Graph yet', r.json.ok && r.json.next === OD_VID_CHUNK && pieces.size === 1 && !got.length, r.json);
  check('no upload session is asked from Microsoft', !calls.some((c) => c.url.includes('createUploadSession')));
  check('the upload is kept on the server with the piece hash', JSON.parse(vidState).next === OD_VID_CHUNK && JSON.parse(vidState).sha.length === 1, vidState);
  r = await call(piece(0));
  check('the same first piece again starts over and drops the old piece', r.json.ok && pieces.size === 1);
  r = await call(piece(OD_VID_CHUNK * 2));
  check('a piece out of order is refused', !r.json.ok && !got.length, r.json);
  r = await call(piece(OD_VID_CHUNK));
  check('second piece goes on', r.json.ok && r.json.done === false && r.json.next === OD_VID_CHUNK * 2 && pieces.size === 2, r.json);
  putStatus = 503; r = await call(piece(OD_VID_CHUNK * 2)); putStatus = 201;
  check('Graph fails on the whole file: an error, the pieces stay', !r.json.ok && /503/.test(r.json.error) && pieces.size === 2, r.json);
  got = []; r = await call(piece(OD_VID_CHUNK * 2));
  check('the last piece again: done, the size Graph reports', r.json.ok && r.json.done === true && r.json.size === SIZE, r.json);
  check('one PUT of the whole file, in order, with the token, never replacing', got.length === 1 && same(got[0].bytes) && got[0].auth === 'Bearer at' && got[0].url.endsWith(':/content?@microsoft.graph.conflictBehavior=fail') && decodeURIComponent(got[0].url).includes(TALK_VID_DIR + '/' + NAME), got.map((g) => g.url));
  check('the waiting pieces are dropped and the upload cleared', !pieces.size && JSON.stringify(JSON.parse(vidState)) === '{}', vidState);
  vidState = null; got = []; await call(piece(0)); await call(piece(OD_VID_CHUNK));
  { const key = [...pieces.keys()][0]; const bad = pieces.get(key).slice(); bad[100] ^= 1; pieces.set(key, bad); }
  r = await call(piece(OD_VID_CHUNK * 2));
  check('a waiting piece that was changed: nothing goes to OneDrive', !r.json.ok && /changed/.test(r.json.error) && !got.length, r.json);
  vidState = null; pieces.clear(); await call(piece(0)); await call(piece(OD_VID_CHUNK)); pieces.clear();
  r = await call(piece(OD_VID_CHUNK * 2));
  check('a waiting piece that is gone: nothing goes to OneDrive', !r.json.ok && !got.length, r.json);
  vidTaken = true; calls = []; r = await call(piece(0)); vidTaken = false;
  check('a name already in the folder: refused, no piece saved', !r.json.ok && /taken/.test(r.json.error) && !calls.some((c) => c.url.includes('/od-up/')), r.json);
  vidState = null; pieceStatus = 500; r = await call(piece(0)); pieceStatus = 200;
  check('the bucket refuses a piece: an error, no upload kept', !r.json.ok && /not saved/.test(r.json.error) && vidState === null, r.json);
  vidState = null; got = []; await call(piece(0)); await call(piece(OD_VID_CHUNK)); putStatus = 409; r = await call(piece(OD_VID_CHUNK * 2)); putStatus = 201;
  check('Graph refuses (a file appeared meanwhile): name taken', !r.json.ok && /taken/.test(r.json.error), r.json);
  badV({ name: 'א'.repeat(121) + TALK_HD_SUFFIX }, 'a name over 120 characters refused (talk_video_wide could not take it to Storage)');
  badV({ name: 'abc‮dcba' + TALK_HD_SUFFIX }, 'a hidden direction mark in the name refused');
  badV({ name: 'abc​d' + TALK_HD_SUFFIX }, 'a zero-width space in the name refused');
  check('talk_video_wide: a hidden mark in the name refused', !!talkWideCheck({ ...H, video: 'a‮b' + TALK_HD_SUFFIX }).error);
  calls = []; r = await call(piece(0), 'nope');
  check('od_put_video: wrong key, 403, nothing read', r.status === 403 && !calls.length);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

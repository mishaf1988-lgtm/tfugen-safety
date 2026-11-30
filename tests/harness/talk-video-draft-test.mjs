// /api/routine-db op talk_video_draft (29/11/2026, Michael on WhatsApp: "do it: a refresher training"): a draft
// annual training with a video from the training decks folder and up to 5 questions. Only a draft of kind annual,
// one per title, the video only an .mp4 from that folder (max 50MB), copied into the photos bucket; Michael names
// and signs as the trainer and publishes in the app.
import { onRequest, talkVideoDraftCheck, TALK_DRAFT, TALK_VID_DIR, TALK_VID_MAX, talkWideCheck, talkWideObj, talkWideName, TALK_WIDE_SUFFIX } from './_build/routine-db.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const Q = (q, c = 1) => ({ q, a: ['אחת', 'שתיים', 'שלוש', 'ארבע'], c });
const GOOD = { op: 'talk_video_draft', agent: 'dev-fire', why: 'refresher for forklift drivers', title: 'רענון שנתי למלגזנים', video: '2026-11-20 - סרטון הדרכה - מלגזה.mp4', quiz: [Q('כל כמה זמן בודקים?')], subjects: 'מלגזות' };
const MP4 = () => { const b = new Uint8Array(64); b.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70], 0); return b; };

let talks = [], calls = [], video = MP4(), videoStatus = 200, upStatus = 200, noWide = false;
globalThis.fetch = async (url, opt = {}) => {
  const method = opt.method || 'GET';
  calls.push({ url, method, body: opt.body });
  if (url.startsWith(SB + '/rest/v1/oauth_tokens')) return new Response(JSON.stringify([{ user_email: 'm@x', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite' }]), { status: 200 });
  if (url.startsWith('https://graph.microsoft.com/') && noWide && decodeURIComponent(url).includes(TALK_WIDE_SUFFIX)) return new Response('{}', { status: 404 });
  if (url.startsWith('https://graph.microsoft.com/')) return videoStatus === 200 ? new Response(video, { status: 200 }) : new Response('{}', { status: videoStatus });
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
  const wu = calls.filter((c) => c.url.startsWith(SB + '/storage/v1/object/'));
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
  check('talk_video_wide: the file not in the folder, nothing uploaded', !r.json.ok && /not found/.test(r.json.error) && !calls.some((c) => c.url.startsWith(SB + '/storage/')), r.json);
  video = new Uint8Array(64); calls = []; r = await call(W); video = MP4();
  check('talk_video_wide: not an mp4 inside, nothing uploaded', !r.json.ok && !calls.some((c) => c.url.startsWith(SB + '/storage/')), r.json);
  calls = []; r = await call(W, 'nope');
  check('talk_video_wide: wrong key, 403, nothing read', r.status === 403 && !calls.length);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

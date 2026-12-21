// /api/live-view (20/12/2026, Michael: "do it: a live-view page"). Two callers, one file; the rules are DECISIONS 20/12/2026.
//
//  The assistant's cloud browser (tools/live-shot.mjs), a machine path in _middleware.js (it calls from abroad), with the
//  header x-live-key checked against env.LIVE_KEY (off, 404, until the secret exists):
//    POST ?s=<sid>            body = one JPEG (<= FRAME_MAX bytes, magic bytes checked): replaces the one frame.
//    POST ?s=<sid>&pause=1    no body: the page showed a password field, the browser sent NO picture; the frame is deleted.
//    POST ?s=<sid>&end=1      no body: the viewing ended; frame and stop flag are deleted.
//    -> {ok, stop}            stop:true = the owner pressed stop; the browser must close itself.
//
//  The owner (admin account, owner email, second factor), from the "view" tab of /chat:
//    GET  [?since=<at>]       {active, paused, at, started, img (base64 JPEG)}; same frame as since = {active, same:true}.
//    POST ?stop=1             stop: the frame is deleted at once and the next upload of that session is answered stop:true.
//
// A frame is never kept: it is replaced by the next one, deleted on stop or end, and by the 5-minute watch after
// LIVE_TTL_MS (functions/_liveview.js). Nothing here writes outside server_state.
import { jsonResp, requireRole, ADMIN_EMAIL, secretOk } from '../_shared.js';
import { FRAME_MAX, aalOf, sidOk, isJpeg, toB64, expired, stopped, imgOk, addStop, removeStop, readState, dropFrame, saveFrame, saveCtl, delCtl } from '../_liveview.js';

const NOSTORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function machine(request, env, u, now) {
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, NOSTORE);
  // the machine key: LIVE_KEY when it exists, else the assistant's own ROUTINE_KEY (20/12/2026: a new secret cannot be put into the
  // sessions' network settings without the owner typing a value he cannot see, and ROUTINE_KEY already opens far more than this)
  const want = env.LIVE_KEY || env.ROUTINE_KEY;
  if (!want) return jsonResp({ error: 'not found' }, 404, NOSTORE);
  if (!(await secretOk(request.headers.get('x-live-key') || '', want))) return jsonResp({ error: 'forbidden' }, 403, NOSTORE);
  const sid = u.searchParams.get('s') || '';
  if (!sidOk(sid)) return jsonResp({ error: 'bad session' }, 400, NOSTORE);
  const { frame, ctl } = await readState(env);
  if (u.searchParams.get('end') === '1') {
    // only this session's own frame and own stop flag go: another session's are not touched. A failed delete is told, not hidden.
    const mineF = !frame || frame.sid === sid;
    if (mineF && !(await dropFrame(env))) return jsonResp({ ok: false, error: 'delete failed' }, 502, NOSTORE);
    if (stopped(ctl, sid)) {
      const left = removeStop(ctl, sid);
      if (left.stops.length) await saveCtl(env, left); else if (!(await delCtl(env))) return jsonResp({ ok: false, error: 'delete failed' }, 502, NOSTORE);
    }
    return jsonResp({ ok: true, stop: true }, 200, NOSTORE);
  }
  // a stopped session never writes, and deletes only its own frame (another session's frame is not touched)
  if (stopped(ctl, sid)) { if (frame && frame.sid === sid) await dropFrame(env); return jsonResp({ ok: true, stop: true }, 200, NOSTORE); }
  const mine = frame && frame.sid === sid && !expired(frame, now.getTime());
  const started = mine ? frame.started : now.toISOString();
  if (u.searchParams.get('pause') === '1') {
    await saveFrame(env, { sid, started, at: now.toISOString(), paused: true, img: null });
    return jsonResp({ ok: true, stop: false }, 200, NOSTORE);
  }
  const len = Number(request.headers.get('content-length') || 0);
  if (len > FRAME_MAX) return jsonResp({ error: 'too large' }, 413, NOSTORE);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > FRAME_MAX) return jsonResp({ error: 'too large' }, 413, NOSTORE);
  if (!isJpeg(bytes)) return jsonResp({ error: 'not a jpeg' }, 415, NOSTORE);
  await saveFrame(env, { sid, started, at: now.toISOString(), paused: false, img: toB64(bytes) });
  return jsonResp({ ok: true, stop: false }, 200, NOSTORE);
}

async function owner(request, env, u, now) {
  const who = await requireRole(request, env, ['admin']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status, NOSTORE);
  if (String((who.user && who.user.email) || '').toLowerCase() !== ADMIN_EMAIL) return jsonResp({ error: 'owner only' }, 403, NOSTORE);
  if (aalOf(request) !== 'aal2') return jsonResp({ error: 'mfa required' }, 401, NOSTORE);
  const { frame, ctl } = await readState(env);
  if (request.method === 'POST' && u.searchParams.get('stop') === '1') {
    if (!frame || !sidOk(frame.sid)) return jsonResp({ ok: true, active: false }, 200, NOSTORE);
    await saveCtl(env, addStop(ctl, frame.sid, now.toISOString()));
    // a delete that failed is not "stopped": the owner is told, and presses again (security review 20/12/2026)
    if (!(await dropFrame(env))) return jsonResp({ ok: false, error: 'delete failed' }, 502, NOSTORE);
    return jsonResp({ ok: true, active: false }, 200, NOSTORE);
  }
  if (request.method !== 'GET') return jsonResp({ error: 'method not allowed' }, 405, NOSTORE);
  if (!frame || expired(frame, now.getTime())) {
    if (frame) await dropFrame(env);
    return jsonResp({ active: false }, 200, NOSTORE);
  }
  // an upload that raced the stop and wrote a frame after the delete is never shown (security review 20/12/2026)
  if (stopped(ctl, frame.sid)) { await dropFrame(env); return jsonResp({ active: false }, 200, NOSTORE); }
  if (u.searchParams.get('since') === frame.at) return jsonResp({ active: true, same: true, paused: !!frame.paused }, 200, NOSTORE);
  if (!frame.paused && !imgOk(frame.img)) return jsonResp({ active: false }, 200, NOSTORE);
  return jsonResp({ active: true, paused: !!frame.paused, at: frame.at, started: frame.started, img: frame.paused ? null : frame.img }, 200, NOSTORE);
}

export async function onRequest({ request, env }, now = new Date()) {
  const u = new URL(request.url);
  try {
    return request.headers.get('x-live-key') ? await machine(request, env, u, now) : await owner(request, env, u, now);
  } catch (e) {
    return jsonResp({ error: 'server error' }, 500, NOSTORE);
  }
}

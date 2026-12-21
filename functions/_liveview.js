// Live view of the assistant's browser (20/12/2026, Michael in the questionnaire: "do it: a live-view page", limits in
// DECISIONS 20/12/2026 "live view"). The assistant's cloud browser (tools/live-shot.mjs) posts a small JPEG every 2-3
// seconds to /api/live-view; the owner's page (the "view" tab of /chat) shows the newest one.
// Nothing is kept: ONE frame, replaced by the next one; deleted when the viewing ends, when the owner presses stop, and
// at most LIVE_TTL_MS after the last frame (the 5-minute watch scrubs it, so the worst case is TTL + 5 minutes < 15).
// State is server_state (no schema change): live_view_frame = JSON {sid, started, at, paused, img}, and
// live_view_ctl = JSON {sid, stop, at}: written only by the owner's stop button, so a frame upload can never
// overwrite a stop.
import { stateGet, stateSet } from './_onedrive.js';
import { sbFrom, SB_TIMEOUT_MS, tmo } from './_shared.js';

export const FRAME_KEY = 'live_view_frame', CTL_KEY = 'live_view_ctl';
export const FRAME_MAX = 300000;                 // bytes of one JPEG; the browser side scales to fit
export const LIVE_TTL_MS = 10 * 60 * 1000;       // a frame nobody replaced for this long is deleted
export const LIVE_MAX_MS = 15 * 60 * 1000;       // the hard limit of the decision: no frame lives longer than this
export const SID_RE = /^[a-z0-9]{8,32}$/;

// the second-factor level of the session token (the same read as tokenAal in chat.js; requireRole already checked the token with Supabase)
export function aalOf(request) {
  try {
    const t = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').split('.')[1] || '';
    return JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4))).aal || null;
  } catch (e) { return null; }
}

export const sidOk = (s) => SID_RE.test(String(s || ''));

// A JPEG starts FF D8 FF and ends FF D9. Anything else (HTML, a script, a PNG named .jpg) is refused.
export function isJpeg(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function parse(raw) {
  try { const v = JSON.parse(raw); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}

// Is this frame record past its life? (pure)
export function expired(rec, nowMs) {
  if (!rec || !rec.at) return true;
  const at = Date.parse(rec.at);
  if (!Number.isFinite(at)) return true;
  // a time in the future (a corrupt row) is past its life too, otherwise it would be shown for ever
  return nowMs - at > LIVE_TTL_MS || nowMs - at > LIVE_MAX_MS || at > nowMs + 60000;
}

// A frame row returns to the owner only if the picture is clean base64 (a corrupt row never reaches the page)
export const imgOk = (v) => typeof v === 'string' && v.length > 8 && /^[A-Za-z0-9+/]+={0,2}$/.test(v);

// ctl = {stops: [{sid, at}]}: one entry per stopped session (the last STOPS_MAX), so a stop of one session is never
// lost because another session was stopped or ended after it (adversarial run 20/12/2026).
export const STOPS_MAX = 5;
export function stopList(ctl) {
  return Array.isArray(ctl && ctl.stops) ? ctl.stops.filter((x) => x && typeof x.sid === 'string') : [];
}
export function stopped(ctl, sid) {
  return stopList(ctl).some((x) => x.sid === sid);
}
export function addStop(ctl, sid, atIso) {
  return { stops: stopList(ctl).filter((x) => x.sid !== sid).concat([{ sid, at: atIso }]).slice(-STOPS_MAX) };
}
export function removeStop(ctl, sid) {
  return { stops: stopList(ctl).filter((x) => x.sid !== sid) };
}
// entries of the stop list that are still inside their life (a corrupt or future time is dropped)
export function liveStops(ctl, nowMs) {
  return stopList(ctl).filter((x) => { const t = Date.parse(x.at); return Number.isFinite(t) && t > nowMs - LIVE_MAX_MS && t <= nowMs + 60000; });
}

async function del(env, keys) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  const h = /^sb_secret_/.test(key) ? { apikey: key } : { apikey: key, Authorization: 'Bearer ' + key };
  const r = await fetch(sbFrom(env) + '/rest/v1/server_state?key=in.(' + keys.map(encodeURIComponent).join(',') + ')', { method: 'DELETE', headers: h, signal: tmo(SB_TIMEOUT_MS) });
  return r.ok;
}

export const readState = async (env) => {
  const st = await stateGet(env, [FRAME_KEY, CTL_KEY], true);
  return { frame: st[FRAME_KEY] ? parse(st[FRAME_KEY].value) : null, ctl: st[CTL_KEY] ? parse(st[CTL_KEY].value) : null };
};
export const dropFrame = (env) => del(env, [FRAME_KEY]);
export const delCtl = (env) => del(env, [CTL_KEY]);
export const saveFrame = (env, rec) => stateSet(env, { [FRAME_KEY]: JSON.stringify(rec) });
export const saveCtl = (env, rec) => stateSet(env, { [CTL_KEY]: JSON.stringify(rec) });

// The 5-minute watch (wa-morning.js, part 2): delete a frame nobody replaced. Cheap: one read when nothing is there.
export async function liveScrub(env, nowMs) {
  const { frame, ctl } = await readState(env);
  let did = false;
  if (frame && expired(frame, nowMs)) { await dropFrame(env); did = true; }
  // the stop flags outlive the frame for a while: a browser that is still posting must keep hearing "stop"
  if (ctl) {
    const keep = liveStops(ctl, nowMs);
    if (!keep.length) { if (!(await del(env, [CTL_KEY]))) throw new Error('scrub delete failed'); did = true; }
    else if (keep.length !== stopList(ctl).length) { await saveCtl(env, { stops: keep }); did = true; }
  }
  return { scrubbed: did };
}

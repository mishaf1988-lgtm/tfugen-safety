// GET /api/watch-health (14/12/2026, Michael in the questionnaire via the main chat: "do it: an outside guard as a backup"):
// did the 5-minute watch (pg_cron -> /api/wa-morning {"watch":true}) run lately? The watch stamps server_state.wa_watch_ran
// in its part 1 (wa-morning.js). The tapugan-clock Worker (workers/clock.js) calls this from outside the server, so a
// watch that stopped (pg_cron off, the function failing every time) is told to Michael even though the watch itself
// cannot say it. Like db-health: a machine path (_middleware.js MACHINE_PATHS), GET only, no input, one word out:
//   200 "watch ok"      the stamp is at most STALE_MIN minutes old
//   503 "watch stale"   older, or no stamp at all
//   503 "watch unknown" the database did not answer (db-health tells that one; the Worker does not alert on it)
import { sbFrom } from '../_shared.js';

export const STALE_MIN = 20;          // four missed ticks of the */5 cron
const CACHE_MS = 60000, TIMEOUT_MS = 8000;
let cache = null, pending = null;  // pending: one read in flight for calls that arrive together (security review 14/12/2026, as db-health)

export function verdict(stamp, nowMs) {
  const t = Date.parse(String(stamp || ''));
  if (!Number.isFinite(t)) return 'watch stale';
  return nowMs - t <= STALE_MIN * 60000 ? 'watch ok' : 'watch stale';
}

async function read(env) {
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) return { ok: false };
  try {
    const h = String(k).startsWith('sb_secret_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k };
    const r = await fetch(sbFrom(env) + '/rest/v1/server_state?key=eq.wa_watch_ran&select=value', { headers: h, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) return { ok: false };
    const rows = await r.json();
    return { ok: Array.isArray(rows), value: Array.isArray(rows) && rows[0] ? rows[0].value : null };
  } catch (e) {
    return { ok: false };
  }
}

export function resetCache() { cache = null; pending = null; }

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method', { status: 405 });
  const now = Date.now();
  if (!cache || now - cache.at > CACHE_MS) {
    if (!pending) pending = read(env).finally(() => { pending = null; });
    const r = await pending;
    cache = { at: now, word: r.ok ? verdict(r.value, now) : 'watch unknown' };
  }
  return new Response(cache.word, { status: cache.word === 'watch ok' ? 200 : 503, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
}

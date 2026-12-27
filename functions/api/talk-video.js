// GET /api/talk-video?f=<talkvid-...mp4>&e=<unix>&s=<hmac>: the training video, from Cloudflare's cache
// (functions/_talkvid.js). The signature is checked BEFORE the cache is read; the cache key holds only the name.
import { sbFrom, sbKeyH, tmo, FILE_TIMEOUT_MS } from '../_shared.js';
import { talkVidCheck } from '../_talkvid.js';

const BUCKET = 'incidents-photos';
const KEEP = 86400;

const no = (status, text) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

function out(res, how, head) {
  const h = new Headers();
  for (const n of ['Content-Length', 'Content-Range']) if (res.headers.get(n)) h.set(n, res.headers.get(n));
  h.set('Content-Type', 'video/mp4');
  h.set('Accept-Ranges', 'bytes');
  h.set('Cache-Control', 'private, max-age=' + KEEP);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Robots-Tag', 'noindex, nofollow');
  h.set('X-Vid-Cache', how);
  return new Response(head ? null : res.body, { status: res.status, headers: h });
}

export async function onRequest({ request, env }) {
  const head = request.method === 'HEAD';
  if (request.method !== 'GET' && !head) return no(405, 'method not allowed');
  const url = new URL(request.url);
  const name = url.searchParams.get('f') || '';
  if (!(await talkVidCheck(env, name, url.searchParams.get('e'), url.searchParams.get('s')))) return no(403, 'link not valid');

  const range = request.headers.get('range');
  const key = url.origin + '/api/talk-video?f=' + name;
  const ask = () => new Request(key, range ? { headers: { Range: range } } : {});
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const hit = cache ? await cache.match(ask()).catch(() => null) : null;
  if (hit) return out(hit, 'HIT', head);

  // The time limit is for Storage to ANSWER only: a slow phone may take longer than that to read the body.
  const read = async (part) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), FILE_TIMEOUT_MS);
    try {
      return await fetch(sbFrom(env) + '/storage/v1/object/' + BUCKET + '/' + name, { headers: sbKeyH(env, part ? { Range: part } : {}), signal: c.signal });
    } catch (e) { return null; } finally { clearTimeout(t); }
  };
  const bad = (r) => no(r && r.status === 416 ? 416 : (r && (r.status === 400 || r.status === 404) ? 404 : 502), 'video not available');

  if (cache) {
    const r = await read();
    if (!r || !r.ok) return bad(r);
    const h = new Headers({ 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=' + KEEP });
    if (r.headers.get('Content-Length')) h.set('Content-Length', r.headers.get('Content-Length'));
    // no tee(): the whole file would pile up in memory while the cache reads it (Workers: 128 MB)
    const stored = await cache.put(key, new Response(r.body, { status: 200, headers: h })).then(() => true, () => false);
    const again = stored ? await cache.match(ask()).catch(() => null) : null;
    if (again) return out(again, 'MISS', head);
  }
  // not kept: straight from Storage, with the part that was asked for (a phone expects 206)
  const r = await read(range);
  if (!r || !r.ok) return bad(r);
  return out(r, 'NONE', head);
}

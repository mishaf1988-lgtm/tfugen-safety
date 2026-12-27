// The training video through our own address (27/12/2026, Michael in the questionnaire: "do it: through Cloudflare").
// Supabase egress passed the free 5 GB: every open of the signing page got a new Storage link, so the 18 MB file was
// downloaded again and again. Now the page points at /api/talk-video, which keeps one copy in Cloudflare's cache.
// The link is signed (HMAC, the server key) and changes once a day, so the browser can keep its copy too.
import { sbKey } from './_shared.js';

export const TALKVID_NAME = /^talkvid-[A-Za-z0-9_-]{1,120}\.mp4$/;
const DAY = 86400;

async function mac(env, name, exp) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('talkvid|' + sbKey(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const d = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(name + '|' + exp)));
  return Array.from(d).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Valid for one to two days; the same link all of one UTC day.
export async function talkVidLink(env, name, now = Date.now()) {
  if (!sbKey(env) || !TALKVID_NAME.test(String(name || ''))) return '';
  const exp = (Math.floor(now / 1000 / DAY) + 2) * DAY;
  return '/api/talk-video?f=' + name + '&e=' + exp + '&s=' + await mac(env, name, exp);
}

export async function talkVidCheck(env, name, e, s, now = Date.now()) {
  if (!sbKey(env) || !TALKVID_NAME.test(String(name || '')) || !/^\d{9,11}$/.test(String(e || '')) || !/^[0-9a-f]{64}$/.test(String(s || ''))) return false;
  const sec = Math.floor(now / 1000);
  if (Number(e) <= sec || Number(e) > sec + 2 * DAY) return false;
  const want = await mac(env, name, Number(e));
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= want.charCodeAt(i) ^ s.charCodeAt(i);
  return diff === 0;
}

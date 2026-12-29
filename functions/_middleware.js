import { rewriteApp, buildOf } from './_appjs.js';
import { SITE } from './_site.js';
// Cloudflare Pages middleware — who is allowed to reach the front door.
//
// Michael, 2026-09-21: «צריך שהמערכת תהיה נגישה רק מישראל בלבד ולא מכל העולם».
// Every request to the site now passes through here and is answered by the
// country Cloudflare resolved for the caller's IP.
//
// WHAT THIS DOES NOT DO, and it matters more than what it does:
//
// The data does not live here. It lives in Supabase, on a different hostname
// that is not behind Cloudflare and never sees this code. The publishable key
// sits in the page source, as it is designed to -- the row-level rules in the
// database are what stand between a stranger and a record, not this file.
// Somebody in another country who has that key can still call Supabase
// directly. This closes the front door; it does not move the building.
//
// To geo-fence the data as well, Supabase network restrictions are the control
// (an IP allowlist on the project, a paid-plan feature). Until then, treat
// this as what it is: fewer people finding the login screen, not a wall.
//
// Two deliberate choices, both of which make it weaker on purpose:
//
//  * A request whose country Cloudflare could not resolve is ALLOWED. Locking
//    a safety manager out of a hazard report because a geo lookup hiccuped is
//    worse than a stranger reaching a password prompt.
//  * The list is an environment variable, not code. Michael travels, carriers
//    route oddly, and the fix has to be a field in the Cloudflare dashboard
//    that takes effect at once -- not a deploy he cannot do from a phone.

// Set ALLOWED_COUNTRIES in Cloudflare Pages to change this without a deploy.
// Comma separated ISO country codes, e.g. "IL,US".
const DEFAULT_ALLOWED = 'IL';

// Called by Supabase itself (pg_net), from Supabase's servers, which are not
// in Israel. Geo-blocking this path would silently break every hazard alert:
// the trustee's report would save and nobody would ever be told. It carries
// its own authentication and does not become weaker for being reachable.
// /api/trustee-log (2026-09-27) is the same kind of caller: the trustee_reports
// statement trigger, rebuilding the OneDrive log, with the same secret.
const MACHINE_PATHS = ['/api/trustee-notify', '/api/trustee-log', '/api/mail-inbox', '/api/hazard-file', '/api/od-read', '/api/meeting-data', '/api/hazard-deck', '/api/weekly-digest', '/api/backup-od', '/api/od-scan', '/api/xlsx-gaps', '/api/routine-db', '/api/weather', '/api/registry', '/api/wa-hook', '/api/wa-morning', '/api/db-health', '/api/watch-health', '/api/delivery-health', '/api/duet-mcp'];
// /api/live-view (20/12/2026, Michael: live view of the assistant's browser): the cloud browser posts frames from abroad; the endpoint
// answers 404 until LIVE_KEY exists and 403 without it. The owner's calls (no x-live-key) pass its own login and second factor.
// /api/duet-mcp (13/12/2026, Michael: Duet with the assistant's tools): Duet's connector calls from Anthropic's servers
// abroad. The endpoint itself refuses any call without its token (404), like routine-db with its key.
// /api/watch-health (14/12/2026, the outside guard): like db-health, GET only, no input, one word (watch ok / stale / unknown).
// /api/delivery-health (14/12/2026, the outside guard's delivery check): POST with the x-delivery-key header, checked against a
// SHA-256 in server_state; one word out, and at most one mail an hour to Michael's own mailbox.
// /api/db-health (24/11/2026, Michael: "do it: build a mail alert"): site-up.yml checks from GitHub that the server
// still reaches the database. GET only, no input, answers one word (db ok / db fail).
// /api/wa-morning (20/10/2026): pg_cron's morning update on WhatsApp, with the Vault secret like /api/weather.
// /api/wa-hook (19/10/2026): Meta's webhook calls from outside Israel. The endpoint checks Meta's
// signature (META_APP_SECRET) and Michael's number itself.
// /api/routine-db (09/10/2026, Michael: "בצע: בלי טבלת רפואה"): the Routines run in the
// cloud, outside Israel. Its own ROUTINE_KEY is the gate; it reads a fixed list of
// tables (medical ones: expiry only) and writes four server_state keys, nothing else.
// The daily Vitre import (30/09/2026) is pg_cron calling POST /api/vitre?op=sync
// with the same secret header. Only that one call is let through: the rest of
// /api/vitre (employee phones, SMS) is a browser endpoint and stays behind the
// gate. The endpoint still checks the secret itself; this only skips the country.
// Meta's crawler (19/10/2026, Michael through Chrome: "facebookexternalhit gets 403 on /privacy, so
// Meta will not publish the WhatsApp app"). It calls from abroad, so the country gate refused it.
// Only the two policy pages, only GET/HEAD, and without X-Robots-Tag on that answer. The pages are
// public text with no data; a spoofed user agent gets the same two pages and nothing else.
export const META_POLICY_PATHS = ['/privacy', '/privacy.html', '/user-data-deletion', '/user-data-deletion.html'];
const META_UA = /facebookexternalhit|Facebot/i;
// 20/10/2026: the logo under the mail signature (_site.js). Outlook and Gmail fetch a mail's pictures through
// their own servers, often abroad, so the country gate would leave a broken picture. Only this one public
// file, only GET/HEAD; it is the same logo the login page shows to anyone.
export function mailLogo(request, path) {
  return path === '/logo.jpg' && (request.method === 'GET' || request.method === 'HEAD');
}
function metaCrawler(request, path) {
  return META_POLICY_PATHS.indexOf(path) >= 0 && (request.method === 'GET' || request.method === 'HEAD')
    && META_UA.test(request.headers.get('user-agent') || '');
}
function machineCall(request, path) {
  // /api/live-view: only a call that carries the machine header skips the country gate; the owner's own calls follow the normal rule (security review 20/12/2026)
  if (path === '/api/live-view') return !!request.headers.get('x-live-key');
  if (MACHINE_PATHS.indexOf(path) >= 0) return true;
  if (path !== '/api/vitre' || request.method !== 'POST' || !request.headers.get('x-notify-secret')) return false;
  try { return new URL(request.url).searchParams.get('op') === 'sync'; } catch (e) { return false; }
}

// Security scan 10/10/2026 (Michael: "בצע: לחסום"): the Pages output directory is the repo
// root, so every file in it was a URL: /STATUS.md, /DECISIONS.md, /backups/*.json,
// /migrations/*.sql, /VITRE_~1.DOC. The app needs only these; the rest is 404. /api/* are the
// Functions (they have their own gates). Pages serves x.html also as /x, so both are listed.
export const PUBLIC_PATHS = ['/', '/index.html', '/index', '/sw.js', '/app.js', '/manifest.webmanifest', '/robots.txt',
  '/logo.jpg', '/icon.svg', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
  '/privacy.html', '/privacy', '/user-data-deletion.html', '/user-data-deletion',
  // 24/10/2026: Michael's chat with his assistant (functions/chat.js; it logs in itself)
  '/chat', '/chat-sw.js', '/chat-icon-180.png', '/chat-icon-192.png', '/chat-icon-512.png', '/chat-icon-maskable-512.png'];
export function publicPath(path) {
  // /go/<kind>/<token> (09/12/2026, functions/_golink.js): mail links that redirect to /api; same country rule as /api
  return path.indexOf('/api/') === 0 || /^\/go\/[a-z]+\/[^/]+$/.test(path) || PUBLIC_PATHS.indexOf(path) >= 0;
}
function notFound() {
  return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...MUST_HAVE } });
}

// Headers Pages applies to static assets from /_headers. A response that comes
// back through next() should still carry them, but this does not depend on
// that: the security review of May put them there and a geo rule is no reason
// to find out later that they went missing.
const MUST_HAVE = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};

function blocked(country) {
  // Says enough for the person in front of it to know what happened and who
  // to ask. Nothing about the system, its version, or what is behind it.
  const body = '<!doctype html><html lang="he" dir="rtl"><head>'
    + '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex, nofollow">'
    + '<title>' + SITE.name + '</title></head>'
    + '<body style="font-family:Arial,Heebo,sans-serif;background:#f5f7fa;margin:0;'
    + 'display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px">'
    + '<div style="background:#fff;border-radius:12px;padding:28px 24px;max-width:420px;'
    + 'box-shadow:0 4px 20px rgba(0,0,0,.08);text-align:center">'
    + '<div style="font-size:15px;font-weight:700;color:#cc1f1f;margin-bottom:10px">'
    + 'המערכת זמינה מישראל בלבד</div>'
    + '<div style="font-size:13px;color:#5a6070;line-height:1.8">'
    + 'הגישה נחסמה כי החיבור הגיע מחוץ לישראל.'
    + '<br>אם אתה בארץ ומשתמש ב-VPN, כבה אותו ונסה שוב.'
    + '<br>לגישה מחו״ל פנה לממונה הבטיחות.</div>'
    + '<div style="font-size:11px;color:#94a3b8;margin-top:14px">'
    + (country ? 'code: ' + String(country).substring(0, 4) : 'code: --') + '</div>'
    + '</div></body></html>';
  return new Response(body, {
    status: 403,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...MUST_HAVE }
  });
}

// Staging (16/10/2026, Michael: "a development and test environment"; project-files/staging/README.md).
// A preview build (<hash>.tapugan-safety.pages.dev) runs against the test database tfugen-staging
// and never reaches anything real. Michael could not pick the Preview environment in the
// Cloudflare dashboard from his phone, so the test database comes from two variables the live
// site never reads, STAGING_SUPABASE_URL and STAGING_SUPABASE_SERVICE_ROLE_KEY, and the swap is
// made here, once, before any Function runs. Production (tapugan-safety.pages.dev itself) is
// untouched: its host never matches.
// 25/12/2026 (the new Supabase keys): the server prefers SUPABASE_SECRET_KEY (sbKey in _shared.js), so a preview must
// never keep the live one: it is emptied with the outside secrets, and STAGING_SUPABASE_SECRET_KEY (optional, the test
// project's own new key) takes its place when it is set.
export const PREVIEW_HOST_RE = SITE.previewHostRe;
// Secrets that reach the outside world. On a preview they are removed, so a test can never send
// a WhatsApp, an email, a Vitre call, a GitHub write or a machine-path request for real.
export const PREVIEW_STRIP = ['DUET_MCP_TOKEN', 'META_ACCESS_TOKEN', 'META_PHONE_NUMBER_ID', 'META_WABA_ID', 'RESEND_KEY',
  'VITRE_API_KEY_ID', 'VITRE_API_KEY_SECRET', 'VITRE_PHOTO_KEY', 'ONEDRIVE_CLIENT_ID', 'ONEDRIVE_CLIENT_SECRET',
  'ONEDRIVE_TENANT_ID', 'GH_SKILLS_TOKEN', 'ROUTINE_KEY', 'TRUSTEE_NOTIFY_SECRET', 'META_APP_SECRET', 'WA_VERIFY_TOKEN', 'ASSISTANT_FIRE_TOKEN', 'ASSISTANT2_FIRE_TOKEN', 'SUPABASE_SECRET_KEY', 'PROJECT_FIRE_TOKEN', 'DEV_FIRE_TOKEN', 'WORKER_FIRE_TOKEN', 'ASSISTANT_FAST_FIRE_TOKEN'];
// Returns true when env now points at the test database (and the outside secrets are gone).
// Any failure, or a missing STAGING_ variable, returns false, and the caller refuses /api/*:
// a preview that cannot be made safe answers nothing rather than reaching the live database.
// Why the last previewEnv said no, for the 503 (names only, never a value).
export let previewWhy = '';
export function previewEnv(env) {
  previewWhy = '';
  if (!env || !env.STAGING_SUPABASE_URL || !env.STAGING_SUPABASE_SERVICE_ROLE_KEY) {
    previewWhy = 'missing: ' + ['STAGING_SUPABASE_URL', 'STAGING_SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !(env && env[k])).join(', ');
    return false;
  }
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.STAGING_SUPABASE_URL) || env.STAGING_SUPABASE_URL === SITE.supabaseUrl) { previewWhy = 'STAGING_SUPABASE_URL is not a test project URL'; return false; }
  previewWhy = 'env is read-only';
  try {
    env.SUPABASE_URL = env.STAGING_SUPABASE_URL;
    env.SUPABASE_SERVICE_ROLE_KEY = env.STAGING_SUPABASE_SERVICE_ROLE_KEY;
    PREVIEW_STRIP.forEach((k) => { env[k] = ''; });
    if (env.STAGING_SUPABASE_SECRET_KEY) env.SUPABASE_SECRET_KEY = env.STAGING_SUPABASE_SECRET_KEY;
  } catch (e) { return false; }
  const ok = env.SUPABASE_URL === env.STAGING_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY === env.STAGING_SUPABASE_SERVICE_ROLE_KEY
    && PREVIEW_STRIP.every((k) => (k === 'SUPABASE_SECRET_KEY' ? env[k] === (env.STAGING_SUPABASE_SECRET_KEY || '') : !env[k]));
  previewWhy = ok ? '' : 'env did not change';
  return ok;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  let host = '';
  try { host = new URL(request.url).hostname; } catch (e) { /* not a preview */ }
  const preview = PREVIEW_HOST_RE.test(host);
  const staged = preview && previewEnv(env);

  let path = '/';
  try { path = new URL(request.url).pathname; } catch (e) { /* keep '/' */ }
  if (preview && !staged && path.indexOf('/api/') === 0) {
    return new Response(JSON.stringify({ error: 'preview: test database not configured', why: previewWhy }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...MUST_HAVE } });
  }
  if (!preview && machineCall(request, path)) return next();
  if (!preview && mailLogo(request, path)) return next();
  if (!preview && metaCrawler(request, path)) {
    const res = await next();
    try {
      const out = new Response(res.body, res);
      Object.keys(MUST_HAVE).forEach(function (k) { if (k !== 'X-Robots-Tag' && !out.headers.get(k)) out.headers.set(k, MUST_HAVE[k]); });
      out.headers.delete('X-Robots-Tag');
      return out;
    } catch (e) { return res; }
  }

  const country = (request.cf && request.cf.country) || null;
  const allowed = String((env && env.ALLOWED_COUNTRIES) || DEFAULT_ALLOWED)
    .split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
  // A staged preview holds only sample data: Claude's cloud (US, checked 16/10/2026) may test it.
  if (staged && allowed.indexOf('US') < 0) allowed.push('US');

  // T1 is how Cloudflare labels a Tor exit. The rule below already refuses it,
  // since T1 is not a country and will not be in the list -- this line earns
  // its place only when the list is widened carelessly, which is exactly when
  // nobody is thinking about Tor. It is checked before the list, not after.
  if (country === 'T1') return blocked(country);
  if (country && allowed.indexOf(country) < 0) return blocked(country);

  if (!publicPath(path)) return notFound();

  let res = await next();
  // The page: the 1.57MB inline script goes out as /app.js (functions/_appjs.js).
  // ?inline=1 is the fallback when /app.js fails to load, and is never rewritten.
  if ((path === '/' || path === '/index.html' || path === '/index') && res.status === 200
      && /text\/html/.test(res.headers.get('Content-Type') || '') && !/[?&]inline=1/.test(new URL(request.url).search)) {
    try { res = rewriteApp(res, buildOf(env)); } catch (e) { /* the inline page is the safe default */ }
  }
  try {
    const out = new Response(res.body, res);
    Object.keys(MUST_HAVE).forEach(function (k) {
      if (!out.headers.get(k)) out.headers.set(k, MUST_HAVE[k]);
    });
    return out;
  } catch (e) {
    // Re-wrapping failed for a response that cannot be cloned. The page is
    // more important than the belt-and-braces header.
    return res;
  }
}

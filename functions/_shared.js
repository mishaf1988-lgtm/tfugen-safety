// Shared helpers for Cloudflare Pages Functions.
// (Vercel constants were removed in 2026-05-04 after the migration to
// Cloudflare Pages was finalised and the Vercel project was deleted.)

import { SITE } from './_site.js';
export { SITE };

export const CF_PROD = SITE.appUrl;
export const CF_PREVIEW_RE = SITE.previewRe;

export function defaultAllowedOrigins(env) {
  const list = [CF_PROD];
  const extra = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return [...list, ...extra];
}

export function originPasses(origin, allowed) {
  if (!origin) return false;
  if (allowed.includes(origin)) return true;
  if (CF_PREVIEW_RE.test(origin)) return true;
  return false;
}

export function corsHeaders(origin, allowed, methods = 'POST,OPTIONS') {
  const allow = originPasses(origin, allowed) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin'
  };
}

// charset=utf-8 is not optional here. Without it Safari decodes the body as
// Latin-1, so every Hebrew string and every ✓ / ⚠ in a response comes out as
// mojibake — which is exactly how the security self-test read on Michael's
// phone: «âœ"» where a tick should be. claude.js always declared it on its
// stream; this, which serves ten endpoints including trustee-notify and its
// Hebrew task names, never did.
// Time limits for outbound calls (15/10/2026, owner: "no hang"). A fetch with
// no signal waits as long as the platform lets it; these make a dead upstream
// an error the caller already handles.
export const SB_TIMEOUT_MS = 10000;
// Graph metadata 20s, a whole file up or down 60s (the same split as hazard-file.js).
export const GRAPH_TIMEOUT_MS = 20000, FILE_TIMEOUT_MS = 60000;
export const tmo = (ms) => AbortSignal.timeout(ms);
// The database a function talks to (16/10/2026, BACKLOG 14.13). On a preview build the
// middleware puts the test project in env.SUPABASE_URL; a file that kept the live address
// as a constant skipped it. Files with such a constant set it from here at the top of
// onRequest (one deployment = one env, so the module value is the same for every request).
export const SB_LIVE = SITE.supabaseUrl;
export const sbFrom = (env) => (env && env.SUPABASE_URL) || SB_LIVE;

// ---- the server's Supabase key (25/12/2026, Michael in the questionnaire: "do it: the new Supabase keys") ----------
// Supabase retires the old JWT keys (service_role) for secret keys that start with sb_secret_. A secret key is not a
// JWT: it goes in the apikey header ONLY, and is refused as a Bearer token (18/11/2026, first live call: 403).
// The plan: a new variable SUPABASE_SECRET_KEY beside the old SUPABASE_SERVICE_ROLE_KEY; the code prefers the new one.
// While only the old one is set nothing changes. On a preview build the middleware empties or swaps it (previewEnv).
const SB_NEW_KEY_RE = /^sb_secret_/;
// The new variable counts only when, trimmed, it is a whole secret key. Anything else pasted there (a publishable key,
// a JWT, a value in quotes, a stray character) falls back to the old key instead of taking the server down
// (security review 25/12/2026; 24/11/2026 was a wrong value in the old variable).
const SB_NEW_VALUE_RE = /^sb_secret_[A-Za-z0-9_-]+$/;
export function sbKey(env) {
  const s = env && typeof env.SUPABASE_SECRET_KEY === 'string' ? env.SUPABASE_SECRET_KEY.trim() : '';
  return (SB_NEW_VALUE_RE.test(s) ? s : '') || (env && env.SUPABASE_SERVICE_ROLE_KEY) || '';
}
// Headers of a server call with a given key (sbKeyH for the server's own key; this one for a key that is not in the
// two variables above, like the test project's key in routine-db staging_pw).
// extra never sets apikey or authorization, in any letter case: a lowercase "authorization" would be a second header.
export function sbHdr(key, extra) {
  const h = SB_NEW_KEY_RE.test(String(key)) ? { apikey: key } : { apikey: key, Authorization: 'Bearer ' + key };
  for (const n of Object.keys(extra || {})) if (!/^(apikey|authorization)$/i.test(n)) h[n] = extra[n];
  return h;
}
export function sbKeyH(env, extra) { return sbHdr(sbKey(env), extra); }
// A call in the USER's name (requireUser): the server key says which project, the Bearer is always the user's token.
export function sbUserH(env, token) { return { apikey: sbKey(env), Authorization: 'Bearer ' + token }; }

export function jsonResp(payload, status, cors) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function isAllowedCaller(request, allowed) {
  const origin = request.headers.get('origin') || '';
  // 25/12/2026: an Origin that is present decides alone (a foreign one used to be rescued by our Referer).
  if (origin) return originPasses(origin, allowed);
  // Safari sometimes omits Origin — fall back to Referer
  const referer = request.headers.get('referer') || '';
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (originPasses(refOrigin, allowed)) return true;
    } catch (e) {}
  }
  return false;
}

// ---- who is on the other end -------------------------------------------------
// Security review 2026-09-20. The May audit made wa-send require a JWT (H1).
// In September the app gained a no-password trustee screen, which signs in
// ANONYMOUSLY — and Supabase anonymous sign-in produces a real user, so
// /auth/v1/user returns 200 for it and the H1 gate stopped meaning anything.
// The client already knew the difference (index.html: !session.user.is_anonymous);
// the server did not. Endpoints that spend money, send from the factory's
// verified WhatsApp number, or burn an AI quota use this instead.
//
// Returns { ok, status, error, user } — never throws.
// The second factor, as the database has it (private.mfa_ok, migrations/2026-09-24_viewer_mfa_active.sql): an account
// with a verified factor needs an aal2 session. These endpoints work with the service key, so the database's rule never
// sees them. Read the claim only after Supabase accepted the token.
export function mfaMissing(user, token) {
  const f = user && user.factors;
  if (!Array.isArray(f) || !f.some((x) => x && x.status === 'verified')) return false;
  try {
    const t = String(token || '').split('.')[1] || '';
    return JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4))).aal !== 'aal2';
  } catch (e) { return true; }
}
export async function requireUser(request, env, opts) {
  const allowAnonymous = !!(opts && opts.allowAnonymous);
  if (!sbKey(env)) return { ok: false, status: 500, error: 'server misconfigured: missing SUPABASE_SERVICE_ROLE_KEY' };
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false, status: 401, error: 'missing bearer token' };
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  let resp, user;
  try {
    resp = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: sbUserH(env, token),
      signal: AbortSignal.timeout(SB_TIMEOUT_MS)
    });
  } catch (e) {
    return { ok: false, status: 502, error: 'auth check failed' };
  }
  // 15/10/2026: a 5xx (or a timeout, above) is Supabase being down, not a bad
  // token. Answering 401 there told a signed-in manager "invalid session".
  if (resp.status >= 500) return { ok: false, status: 502, error: 'auth check failed' };
  if (!resp.ok) return { ok: false, status: 401, error: 'invalid session token' };
  try { user = await resp.json(); } catch (e) { return { ok: false, status: 502, error: 'auth check failed' }; }
  // Supabase marks these explicitly. Treat a missing email as anonymous too:
  // every real account in this app signs in with one, so absence is the tell
  // even if the flag is ever dropped from the response shape.
  const anonymous = user && (user.is_anonymous === true || !user.email);
  if (anonymous && !allowAnonymous) {
    return { ok: false, status: 403, error: 'anonymous session not allowed here', anonymous: true };
  }
  if (mfaMissing(user, token)) return { ok: false, status: 401, error: 'mfa required' };
  return { ok: true, user, anonymous: !!anonymous };
}

// ---- authorization by role ---------------------------------------------------
// requireUser proves WHO is calling; it does not prove they may do the thing.
// A reporter carries a real, non-anonymous session, so requireUser admits them
// -- and until the 2026-09-24 review wa-send, claude and the trustee-notify test
// path did nothing more, so a reporter (or an attacker holding a reporter
// account) could send WhatsApp from the company number, burn the AI key, or fire
// a test message to any recipient. The role is read exactly the way
// private.is_admin_manager() reads it in the database: app_users.id is the local
// part of the login email, and a row with active=false counts as no role.
export const ADMIN_EMAIL = SITE.adminEmail;
const ROLE_MAP = {
  'אדמין': 'admin',    // admin
  'מנהל': 'manager',        // manager
  'צופה': 'viewer',         // viewer (read-only, 2026-09-24)
  'מדווח': 'reporter'  // reporter (default)
};
// The role, or null for "no role". A failed READ is not "no role" (15/10/2026):
// roleLookup reports it as {failed:true} so requireRole answers 502, not 403.
export async function userRole(env, user) {
  return (await roleLookup(env, user)).role;
}
async function roleLookup(env, user) {
  const r = await roleRead(env, user);
  return r && typeof r === 'object' ? r : { role: r };
}
async function roleRead(env, user) {
  const email = String((user && user.email) || '').toLowerCase();
  if (!email) return null;
  if (email === ADMIN_EMAIL) return 'admin';
  // 2026-09-24 red-team: the role must be bound to the FULL login email, not
  // just the local part -- otherwise <staff-username>@attacker.com resolves to
  // that staff member (matches the DB fix in is_admin_manager). Every real
  // login is <username>@tfugen.local (create-user.js, index.html _resolveEmail).
  const at = email.split('@');
  if (at.length !== 2 || at[1] !== SITE.loginDomain) return null;
  const id = at[0];
  if (!/^[a-z0-9._-]{1,60}$/.test(id)) return null;
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  if (!sbKey(env)) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/app_users?id=eq.' + encodeURIComponent(id) + '&select=role,active',
      { headers: sbKeyH(env), signal: AbortSignal.timeout(SB_TIMEOUT_MS) });
    if (!r.ok) return { role: null, failed: true };
    const rows = await r.json();
    if (!Array.isArray(rows)) return { role: null, failed: true };
    const u = rows[0] || null;
    if (!u || u.active === false) return null;
    return ROLE_MAP[u.role] || null;
  } catch (e) { return { role: null, failed: true }; }
}
// requireUser + a role gate. `allowed` is the list of roles that may proceed
// (e.g. ['admin','manager']). Returns { ok, status, error, user, role }.
export async function requireRole(request, env, allowed) {
  const who = await requireUser(request, env);
  if (!who.ok) return who;
  const look = await roleLookup(env, who.user);
  if (look.failed) return { ok: false, status: 502, error: 'role check failed', user: who.user };
  const role = look.role;
  if (!role || (Array.isArray(allowed) && allowed.indexOf(role) < 0)) {
    return { ok: false, status: 403, error: 'insufficient role', user: who.user, role: role };
  }
  return { ok: true, user: who.user, role: role };
}

// The address a lock counts by (11/10/2026, retro). IPv4 as it is. IPv6: the /64, because one home line or
// VPS holds 2^64 addresses and each would get its own ten tries. Kept whole: an IPv4 inside an IPv6
// (::ffff:1.2.3.4, 64:ff9b::1.2.3.4, or the same in hex), where the first groups are the same for everyone.
export function ipBucket(raw) {
  const s = String(raw || 'none').split('%')[0];
  if (s.indexOf(':') < 0 || s.indexOf('.') >= 0) return s;
  const [a, b] = s.split('::');
  const L = a ? a.split(':') : [], R = b === undefined ? [] : (b ? b.split(':') : []);
  if (L.length + R.length > 8) return s;
  const g = (b === undefined ? L : L.concat(Array(8 - L.length - R.length).fill('0'), R)).map((x) => (x || '0').toLowerCase().replace(/^0+(?=.)/, ''));
  if (g.length !== 8) return s;
  const mapped = g.slice(0, 5).every((x) => x === '0') && g[5] === 'ffff';
  const nat64 = g[0] === '64' && g[1] === 'ff9b' && g.slice(2, 6).every((x) => x === '0');
  return mapped || nat64 || g.slice(0, 7).every((x) => x === '0') ? g.join(':') : g.slice(0, 4).join(':');
}

// 15/11/2026 (security round, Michael: "do it: one round"): a shared secret or token from a request header, compared
// as SHA-256 digests in constant time, so the time does not tell how much of it matched. Same as keyOk in routine-db.
export async function secretOk(given, want) {
  if (!want || !given) return false;
  const h = async (x) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(x))));
  const a = await h(given), b = await h(want);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

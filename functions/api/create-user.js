// Cloudflare Pages Function — admin-only create user
// Mirrors /api/create-user.js (Vercel Edge Function).

import { defaultAllowedOrigins, corsHeaders, jsonResp, isAllowedCaller, sbFrom, SB_TIMEOUT_MS as SB_MS, tmo, SITE, SB_LIVE, mfaMissing } from '../_shared.js';

let SUPABASE_URL = SB_LIVE; // set from env in onRequest (sbFrom)
const ADMIN_EMAIL = SITE.adminEmail;
const MAX_BODY_BYTES = 5000;

function genPassword() {
  // 8-char temp password from a no-confusion alphabet (no 0/O/1/l/I,
  // no upper/lower mix, no special chars). Easy to dictate over phone
  // or copy from a WhatsApp message. Entropy ~31^8 ≈ 8.5e11 — plenty
  // because the user is forced to replace it on first login by the
  // must_change_password=true flag we set below. Supabase's per-IP
  // login rate limit makes brute-force impractical even at this length.
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let pw = '';
  for (let i = 0; i < 8; i++) pw += chars[bytes[i] % chars.length];
  return pw;
}

export async function onRequest({ request, env }) {
  SUPABASE_URL = sbFrom(env);
  const allowed = defaultAllowedOrigins(env);
  const origin = request.headers.get('origin') || '';
  const cors = corsHeaders(origin, allowed, 'POST,OPTIONS');

  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, cors);
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);

  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return jsonResp({ error: 'server misconfigured: missing SUPABASE_SERVICE_ROLE_KEY' }, 500, cors);

  const auth = request.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return jsonResp({ error: 'missing bearer token' }, 401, cors);

  const verifyResp = await fetch(SUPABASE_URL + '/auth/v1/user', {
    headers: { apikey: serviceKey, Authorization: 'Bearer ' + token }, signal: tmo(SB_MS)
  });
  if (!verifyResp.ok) return jsonResp({ error: 'invalid session token' }, 401, cors);
  const userInfo = await verifyResp.json();
  if (!userInfo || userInfo.email !== ADMIN_EMAIL) {
    return jsonResp({ error: 'admin only' }, 403, cors);
  }
  if (mfaMissing(userInfo, token)) return jsonResp({ error: 'mfa required' }, 401, cors);

  const bodyText = await request.text();
  if (bodyText.length > MAX_BODY_BYTES) return jsonResp({ error: 'body too large' }, 413, cors);
  let body;
  try { body = JSON.parse(bodyText); } catch (e) { return jsonResp({ error: 'invalid json' }, 400, cors); }

  const username = (body.username || '').trim().toLowerCase();
  const full_name = (body.full_name || '').trim();
  const role = (body.role || 'מדווח').trim();
  const dept = body.dept ? String(body.dept).trim() : null;
  const phone = body.phone ? String(body.phone).trim() : null;
  const email = body.email ? String(body.email).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;

  if (!username || !/^[a-z][a-z0-9_-]{2,29}$/.test(username)) {
    return jsonResp({ error: 'username must be 3-30 chars, start with letter, only a-z 0-9 _ -' }, 400, cors);
  }
  if (username === 'admin') return jsonResp({ error: 'username "admin" is reserved' }, 400, cors);
  if (!full_name) return jsonResp({ error: 'full_name is required' }, 400, cors);

  const authEmail = username + '@' + SITE.loginDomain;
  const password = genPassword();

  const createAuthResp = await fetch(SUPABASE_URL + '/auth/v1/admin/users', {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: authEmail,
      password,
      email_confirm: true,
      // must_change_password: forces the user to set their own password on
      // the first successful login. The browser checks this flag after
      // signIn and shows the m-force-pw-change modal before continuing.
      // The RLS policy pwchange_required reads it from app_metadata, which
      // only the service key can write (a user can rewrite their own
      // user_metadata and would otherwise release themself). The copy in
      // user_metadata stays for the client and for the transition.
      user_metadata: { username, full_name, must_change_password: true },
      app_metadata: { must_change_password: true }
    }), signal: tmo(SB_MS)
  });

  if (!createAuthResp.ok) {
    const errText = await createAuthResp.text();
    if (createAuthResp.status === 422 || /already/i.test(errText)) {
      return jsonResp({ error: 'user already exists in Auth (username taken)' }, 409, cors);
    }
    return jsonResp({ error: 'create auth failed (' + createAuthResp.status + '): ' + errText.slice(0, 300) }, 502, cors);
  }

  const upsertResp = await fetch(SUPABASE_URL + '/rest/v1/app_users', {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates'
    },
    body: JSON.stringify({ id: username, username, full_name, role, dept, phone, email, notes, active: true }), signal: tmo(SB_MS)
  });

  if (!upsertResp.ok) {
    const errText = await upsertResp.text();
    return jsonResp({
      partial: true,
      username, password,
      warning: 'auth account created but app_users row failed: ' + errText.slice(0, 300)
    }, 200, cors);
  }

  return jsonResp({ success: true, username, password }, 200, cors);
}

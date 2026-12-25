// Cloudflare Pages Function — Vitre (HBSafety) Public API, READ-ONLY bridge.
//
// Usage (GET, signed-in non-anonymous user, allowed origin):
//   GET /api/vitre?op=ping                 env vars set? Vitre reachable? keys accepted?
//   GET /api/vitre?op=employees[&limit=N]  active employees (id, externalId, name, phone, email, ...)
//   GET /api/vitre?op=tasks[&limit=N]      company tasks (id, title, priority, dueDate, responsible, closeDate)
//   GET /api/vitre?op=orgunits             org units (id, externalId, name) — maps Employee.orgUnitId to a name
//   GET /api/vitre?op=training_probe[&title=..|&id=N]  newest refresher-form task with detail, files, appointment + review result (shape discovery)
//   GET /api/vitre?op=trainings&page=N          one page (200) of tasks whose title contains the refresher needle; hasMore for paging
//   GET /api/vitre?op=training&id=N[&copy=1]    one task as a toolbox row (presenter, date, depts); copy=1 also copies the photo to our Storage
//   GET /api/vitre?op=training_photo&id=N       fresh 5-minute link to the task's photo, served from Vitre's storage
//   POST /api/vitre?op=sync                     daily refresher import, run by pg_cron (x-notify-secret) or the admin
//   GET /api/vitre?op=sync_status               staff: what the last daily import did (home-screen line)
//   GET /api/vitre?op=review_schema&id=N        admin: schema of one form (question/answer dataKeys)
//   GET /api/vitre?op=swagger[&path=/x][&q=..][&fresh=1]  admin: Vitre's own Swagger doc; no path = index of every path, path = that path + the models it references
//   POST /api/vitre?op=review_submit_test       admin: ONE submission of the notification TEST form (id locked below)
//   POST /api/vitre?op=close                    staff: { appointmentId, description } -> closes the Vitre task that the notification (appointment) generated
//   POST /api/vitre?op=notify                   staff: { to, title, details, link, photo } -> notification form -> Vitre task + SMS/email to `to`
//                                               photo = a link to OUR Storage; copied into Vitre (uploadImage) and answered under VITRE_PHOTO_KEY when that env var is set
//
// Read-only towards Vitre, with one deliberate exception: review_submit_test
// (23/09 evening) submits the test form "בדיקת התראות - למחיקה" to learn whether
// an API submission fires Vitre's SMS/email the way a manual one does. The
// review id is a constant here, so this endpoint cannot submit any other form.
// Reference for the upstream API: project-files/VITRE-API.md (Swagger summary).
//
// Secrets (Cloudflare Pages -> Settings -> Variables and Secrets, Production):
//   VITRE_API_KEY_ID      "מפתח API ציבורי"  -> header X-api-key-id
//   VITRE_API_KEY_SECRET  "מפתח סודי"        -> header X-api-key-secret
// Never in code, never in the browser. Same posture as META_ACCESS_TOKEN / RESEND_KEY.

import { defaultAllowedOrigins, corsHeaders, jsonResp, isAllowedCaller, requireUser, CF_PROD, CF_PREVIEW_RE, SB_TIMEOUT_MS as SB_MS, FILE_TIMEOUT_MS as FILE_MS, tmo, SITE, SB_LIVE, secretOk } from '../_shared.js';
import { stateGet, stateSet, stateLock, stateUnlock } from '../_onedrive.js';

const VITRE_BASE = 'https://publicapi.hbinov.com';
const API_VERSION = '1.0';
const UPSTREAM_TIMEOUT_MS = 15000;
// The only form this endpoint may ever submit: "בדיקת התראות - למחיקה", built
// by Michael on 23/09 for the notification test. Change deliberately or never.
const VITRE_TEST_REVIEW_ID = 11997;
// The production notification form "התראה מ-Tapugan Safety" (built 23/09 evening):
// questions to (employee entity, externalId) / title / details / link, task rule
// "responsible from the entity answer". Submitted in the name of the system
// employee (externalId 9001 unless VITRE_NOTIFY_CREATED_BY says otherwise), never
// in a person's name: Vitre skips the notification when creator == responsible.
const VITRE_NOTIFY_REVIEW_ID = 11998;
const VITRE_NOTIFY_CREATED_BY_DEFAULT = '9001';
const ADMIN_EMAIL = SITE.adminEmail;

// Who may use this bridge at all. requireUser admits ANY signed-in account,
// and that includes a reporter -- the role the database keeps out of every
// working table (Stage 2, 2026-04-24) and out of other people's app_users rows
// (H2). Through here the same account could read the whole company's phone
// and email directory (op=employees), presenter emails (op=training), and send
// SMS in the company's name (op=notify). Found in the 2026-09-24 review. The
// role is read the way private.is_admin_manager() reads it in the database:
// app_users.id is the local part of the login email.
async function staffRole(env, user) {
  const email = String((user && user.email) || '').toLowerCase();
  if (email === ADMIN_EMAIL) return 'admin';
  // 2026-09-24 red-team: bind to the full login email, not the local part, so
  // <staff-username>@attacker.com cannot pass as staff (see is_admin_manager).
  const at = email.split('@');
  if (at.length !== 2 || at[1] !== SITE.loginDomain) return null;
  const id = at[0];
  if (!/^[a-z0-9._-]{1,60}$/.test(id)) return null;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  if (!key) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/app_users?id=eq.' + encodeURIComponent(id) + '&select=role,active',
      { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: tmo(SB_MS) });
    if (!r.ok) return null;
    const rows = await r.json();
    const u = Array.isArray(rows) ? rows[0] : null;
    if (!u || u.active === false) return null;
    if (u.role === '\u05d0\u05d3\u05de\u05d9\u05df') return 'admin';     // admin
    if (u.role === '\u05de\u05e0\u05d4\u05dc') return 'manager';          // manager
    return null;
  } catch (e) { return null; }
}

// A link in an SMS or an email sent in the company's name is the whole of a
// phishing message. Only the app's own pages may be linked.
function ownLink(link) {
  if (!link) return true;
  let u;
  try { u = new URL(link); } catch (e) { return false; }
  return u.protocol === 'https:' && (u.origin === CF_PROD || CF_PREVIEW_RE.test(u.origin));
}

function vitreHeaders(env) {
  return {
    'X-api-key-id': env.VITRE_API_KEY_ID,
    'X-api-key-secret': env.VITRE_API_KEY_SECRET,
    'api-version': API_VERSION,
    'Accept': 'application/json'
  };
}

// GET against Vitre. Returns { status, ok, json, text, networkError } — never throws.
async function vitreGet(env, path, withAuth = true) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const resp = await fetch(VITRE_BASE + path, {
      method: 'GET',
      headers: withAuth ? vitreHeaders(env) : { 'api-version': API_VERSION, 'Accept': 'application/json' },
      signal: ctrl.signal
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    return { status: resp.status, ok: resp.ok, json, text: json ? null : text.slice(0, 300), networkError: null };
  } catch (e) {
    return { status: 0, ok: false, json: null, text: null, networkError: String(e && e.message || e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// POST (or PUT) against Vitre with a JSON body. Same return shape as vitreGet, never throws.
function vitrePost(env, path, body) { return vitreSend(env, 'POST', path, body); }
function vitrePut(env, path, body) { return vitreSend(env, 'PUT', path, body); }
async function vitreSend(env, method, path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const resp = await fetch(VITRE_BASE + path, {
      method,
      headers: Object.assign({ 'Content-Type': 'application/json' }, vitreHeaders(env)),
      body: JSON.stringify(body || {}),
      signal: ctrl.signal
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    return { status: resp.status, ok: resp.ok, json, text: json ? null : text.slice(0, 600), networkError: null };
  } catch (e) {
    return { status: 0, ok: false, json: null, text: null, networkError: String(e && e.message || e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// ---- Swagger slice (26/09) ----
// The cloud session cannot reach Vitre and Michael works from the phone, so the
// server fetches Vitre's own Swagger document and hands back one path with the
// models it references. Read-only. The document is public in Swagger UI, so it
// is asked for without the keys first and with them if Vitre says otherwise.
// Kept in the isolate for 10 minutes: one download serves a whole reading session.
const SWAGGER_PATH = '/api-docs/v1/swagger.json';
const SWAGGER_TTL_MS = 10 * 60 * 1000;
let _swaggerCache = { at: 0, json: null };
async function swaggerDoc(env, fresh) {
  if (!fresh && _swaggerCache.json && (Date.now() - _swaggerCache.at) < SWAGGER_TTL_MS) return { ok: true, json: _swaggerCache.json, cached: true };
  let r = await vitreGet(env, SWAGGER_PATH, false);
  if (!r.ok || !r.json) r = await vitreGet(env, SWAGGER_PATH, true);
  if (!r.ok || !r.json || typeof r.json !== 'object') return { ok: false, r };
  _swaggerCache = { at: Date.now(), json: r.json };
  return { ok: true, json: r.json, cached: false };
}
// '#/definitions/X' (Swagger 2) or '#/components/schemas/X' (OpenAPI 3) -> that node, or null.
function swaggerRef(sw, ref) {
  if (typeof ref !== 'string' || ref.slice(0, 2) !== '#/') return null;
  const segs = ref.slice(2).split('/').map(s => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let n = sw;
  for (const s of segs) { if (!n || typeof n !== 'object') return null; n = n[s]; }
  return n === undefined ? null : n;
}
// Every $ref under `node`, and under the models those refs name, into `models`
// keyed by the ref string. A model is registered before it is walked, so a
// self-referencing schema ends instead of looping. Capped at 60 models.
function collectRefs(sw, node, models, depth) {
  if (!node || typeof node !== 'object' || depth > 20) return;
  if (Array.isArray(node)) { node.forEach(x => collectRefs(sw, x, models, depth + 1)); return; }
  Object.keys(node).forEach(k => {
    const v = node[k];
    if (k === '$ref' && typeof v === 'string') {
      if (models[v] !== undefined || Object.keys(models).length >= 60) return;
      const target = swaggerRef(sw, v);
      models[v] = target === null ? { missing: true } : target;
      if (target) collectRefs(sw, target, models, 0);
    } else if (v && typeof v === 'object') {
      collectRefs(sw, v, models, depth + 1);
    }
  });
}

// ---- Photo inside the notification form (26/09) ----
// The shape of the media answer. Must contain {v}; anything else = plain {v}.
function photoTemplate(env) {
  const t = String(env.VITRE_PHOTO_TEMPLATE || '').slice(0, 200);
  return t.includes('{v}') ? t : '{v}';
}
// Swagger (read through op=swagger, 26/09): POST /file/uploadFile takes
// multipart/form-data with one field `file` and answers a plain STRING, the
// stored path (27/09, probe: uploadImage answers 200 with "|" and stores
// nothing; uploadFile answers "c405/files/<guid>.jpg"; raw bodies hit the WAF); /review/submit's data is { questionDataKey: string }, so that
// string is the answer to the form's image question. The question's DataKey
// lives in VITRE_PHOTO_KEY (Cloudflare): unset = the photo is left out and
// the SMS still goes, so a missing question in Vitre can never block a hazard.
const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
// Only OUR Storage may be fetched with the service key: any other host would
// receive that key in the request headers. And only one flat file in the photos
// bucket (as storagePath in hazard-file.js): the service key reads every bucket,
// and the link comes from the caller.
const PHOTO_BUCKET = 'incidents-photos';
const PHOTO_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,250}$/;
function ownStorageObject(env, link) {
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  let u;
  try { u = new URL(String(link || '')); } catch (e) { return null; }
  if (u.origin !== SUPABASE_URL) return null;
  const m = u.pathname.match(/^\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?([A-Za-z0-9._-]+)\/(.+)$/);
  if (!m || m[1] !== PHOTO_BUCKET) return null;
  let path; try { path = decodeURIComponent(m[2]); } catch (e) { return null; }
  return PHOTO_NAME.test(path) ? { bucket: m[1], path } : null;
}
async function fetchOwnPhoto(env, obj) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { ok: false, error: 'missing SUPABASE_SERVICE_ROLE_KEY' };
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  try {
    const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + obj.bucket + '/' + obj.path, { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: tmo(FILE_MS) });
    if (!r.ok) return { ok: false, error: 'storage ' + r.status };
    const ct = (r.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!/^image\//.test(ct)) return { ok: false, error: 'not an image (' + ct + ')' };
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > PHOTO_MAX_BYTES) return { ok: false, error: 'photo larger than 8MB' };
    if (!bytes.byteLength) return { ok: false, error: 'empty file' };
    return { ok: true, bytes, ct, name: obj.path.split('/').pop() || 'photo.jpg' };
  } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 200) }; }
}
// POST /file/uploadFile. Returns { ok, status, value } where value is the string
// Vitre answered (JSON-quoted or bare text), or { ok:false, error }.
// opts (photo_probe only): endpoint under /file/, multipart field name, or
// raw=true to send the bytes as the body with the image's Content-Type.
async function vitreUploadImage(env, photo, opts) {
  const o = opts || {};
  const endpoint = o.endpoint || '/file/uploadFile';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    let body, headers = vitreHeaders(env);
    if (o.raw) { body = photo.bytes; headers = Object.assign({ 'Content-Type': photo.ct }, headers); }
    else {
      body = new FormData();
      body.append(o.field || 'file', new Blob([photo.bytes], { type: photo.ct }), photo.name);
      // No Content-Type here: fetch writes the multipart boundary itself.
    }
    const resp = await fetch(VITRE_BASE + endpoint, { method: 'POST', headers, body, signal: ctrl.signal });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    if (!resp.ok) return { ok: false, status: resp.status, error: String((json && (json.message || json.description)) || text || '').slice(0, 300) };
    const value = typeof json === 'string' ? json : String(text || '').trim();
    if (!value) return { ok: false, status: resp.status, error: 'upload answered 200 with an empty body' };
    return { ok: true, status: resp.status, value };
  } catch (e) {
    return { ok: false, status: 0, error: String(e && e.message || e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// ---- Closing the Vitre task when the finding closes here (26/09) ----
// /task/get has no filter (Swagger read 26/09: PageNumber, PageSize only) and
// pages oldest-first, so the task is found in two steps: get-review-result of
// the appointment carries actionId (= the task, seen 23/09 on the refresher
// form), and /task/get/{id} confirms that task was generated by THIS
// appointment. Only then is it ours to close. Fallback: scan the pages.
const TASK_SCAN_PAGE = 200;
const TASK_SCAN_MAX_PAGES = 40;
function taskRow(d) { return d && d.task && typeof d.task === 'object' ? d.task : d; }
async function findTaskForAppointment(env, apptId) {
  const calls = [];
  const rr = await vitreGet(env, '/appointmetResult/get-review-result/' + apptId);
  const actionId = rr.ok && rr.json && Number.isInteger(rr.json.actionId) ? rr.json.actionId : null;
  calls.push({ step: 'get-review-result', status: rr.status, actionId });
  if (actionId) {
    const d = await vitreGet(env, '/task/get/' + actionId);
    const t = taskRow(d.json);
    calls.push({ step: 'task/get/' + actionId, status: d.status, generatedBy: t && t.generatedByAppointmentId });
    if (d.ok && t && t.generatedByAppointmentId === apptId) return { task: t, calls };
  }
  for (let page = 1; page <= TASK_SCAN_MAX_PAGES; page++) {
    const r = await vitreGet(env, '/task/get?PageNumber=' + page + '&PageSize=' + TASK_SCAN_PAGE);
    if (!r.ok || !Array.isArray(r.json)) { calls.push({ step: 'scan', page, status: r.status, error: r.networkError || r.text || null }); break; }
    const hit = r.json.find(t => t && t.generatedByAppointmentId === apptId);
    if (hit) { calls.push({ step: 'scan', page, found: hit.id }); return { task: hit, calls }; }
    if (r.json.length < TASK_SCAN_PAGE) { calls.push({ step: 'scan', page, end: true }); break; }
  }
  return { task: null, calls };
}

function clampLimit(raw, dflt, max) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return dflt;
  return Math.min(n, max);
}

// Vitre returns a PublicApiErrorResult on 4xx/5xx; surface message without leaking headers.
function upstreamError(r, cors) {
  const msg = (r.json && (r.json.message || r.json.description)) || r.text || r.networkError || 'upstream error';
  return jsonResp({ error: 'vitre ' + (r.status || 'unreachable'), detail: String(msg).slice(0, 300) }, r.status >= 400 ? 502 : 504, cors);
}

// Departments ticked on the refresher form. Shape seen 23/09 (task 3285307):
// reviewResult.questions[] with questionType "CheckBoxTemplate", title = the
// department name (one of SITE.tbtDepts), selectedAnswers[0].text "1" when
// ticked, "0" when not. Falls back to a generic "looks selected" walk for any
// other form shape, and returns [] rather than guessing.
function extractSelectedAnswers(rr) {
  const out = [];
  const qs = rr && Array.isArray(rr.questions) ? rr.questions : null;
  if (qs) {
    qs.forEach(q => {
      if (q.questionType !== 'CheckBoxTemplate') return;
      const on = Array.isArray(q.selectedAnswers) && q.selectedAnswers.some(a => a && (a.text === '1' || a.text === 'true' || a.text === true));
      const label = q.title && String(q.title).trim();
      if (on && label && out.indexOf(label) < 0) out.push(label);
    });
    return out;
  }
  return walkSelected(rr, out, 0);
}
function walkSelected(node, acc, depth) {
  if (!node || depth > 8) return acc;
  if (Array.isArray(node)) { node.forEach(n => walkSelected(n, acc, depth + 1)); return acc; }
  if (typeof node !== 'object') return acc;
  const picked = node.isSelected === true || node.selected === true || node.isChecked === true || node.checked === true || node.value === true;
  if (picked) {
    const label = node.text || node.title || node.name || node.answerText || node.label || node.displayName;
    if (label && typeof label === 'string' && acc.indexOf(label.trim()) < 0) acc.push(label.trim());
  }
  Object.keys(node).forEach(k => { const v = node[k]; if (v && typeof v === 'object') walkSelected(v, acc, depth + 1); });
  return acc;
}

// The form also carries the submitter's employee number ("\u05de\u05d1\u05e6\u05e2 \u05d4\u05d3\u05d9\u05d5\u05d5\u05d7" ->
// selectedAnswers[0].externalId), which is emp.ext_id on our side.
function extractPresenterExtId(rr) {
  const qs = rr && Array.isArray(rr.questions) ? rr.questions : [];
  for (const q of qs) {
    if (q.categoryId && q.questionType === 'TextOnlyTemplate' && Array.isArray(q.selectedAnswers)) {
      const a = q.selectedAnswers[0];
      if (a && a.externalId && /^\d+$/.test(String(a.externalId)) && a.text) return String(a.externalId);
    }
  }
  return null;
}

// First image attachment of a task, else the first file of any kind.
function pickImage(list) {
  return list.find(f => /\.(jpe?g|png|webp|heic)(\?|$)/i.test(String(f.name || f.url || ''))) || list[0] || null;
}

// ---- Weekly refresher: list, detail, and the daily import from the server ----
// The refresher form's tasks carry this word ("refresher") in their title.
const TR_NEEDLE = '\u05e8\u05d9\u05e2\u05e0\u05d5\u05df';
const TR_PAGE_SIZE = 200, TR_MAX_PAGES = 60;
// The same words as index.html _VITRE_TR_TOPIC and _vitreTrRow, so a row the
// server writes cannot be told apart from one the manual import wrote.
const TR_TOPIC = '\u05e8\u05d9\u05e2\u05e0\u05d5\u05df \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05d1\u05d5\u05e2\u05d9 (Vitre)';
const TR_DONE = '\u05e0\u05de\u05e1\u05e8\u05d4';
const SYNC_KEY = 'vitre_sync';
// Each new refresher costs three Vitre calls (task, review result, files), and
// a Pages Function may make 50 subrequests. 10 a run is 30 calls, plus the
// pages, the lock and the toolbox read and write; a bigger backlog finishes
// on the next runs (pending says how many are left).
const SYNC_MAX_NEW = 10;

async function trainingsPage(env, page, needle) {
  const r = await vitreGet(env, '/task/get?PageNumber=' + page + '&PageSize=' + TR_PAGE_SIZE);
  if (!r.ok || !Array.isArray(r.json)) return { ok: false, upstream: r };
  const n = String(needle || TR_NEEDLE).toLowerCase();
  const rows = r.json.filter(t => String(t.title || '').toLowerCase().includes(n)).map(t => ({
    id: t.id, title: t.title || null, createDate: t.createDate || null, closeDate: t.closeDate || null,
    responsibleUserId: t.responsibleUserId || null
  }));
  return { ok: true, rows, scanned: r.json.length, hasMore: r.json.length >= TR_PAGE_SIZE };
}

async function trainingDetail(env, id) {
  const detail = await vitreGet(env, '/task/get/' + id);
  if (!detail.ok || !detail.json) return { ok: false, upstream: detail };
  const d = detail.json;
  const out = {
    id, title: d.title || d.displayName || null, createDate: d.createDate || null, closeDate: d.closeDate || null,
    presenter: (d.createdByUser && d.createdByUser.displayName) || (d.responsibleUser && d.responsibleUser.displayName) || null,
    presenterEmail: (d.createdByUser && d.createdByUser.email) || null,
    appointmentId: d.closedByAppointmentId || d.generatedByAppointmentId || null,
    depts: [], presenterExtId: null, reviewResult: null, photoUrl: null, photoError: null, files: 0
  };
  if (out.appointmentId) {
    const rr = await vitreGet(env, '/appointmetResult/get-review-result/' + out.appointmentId);
    if (rr.ok && rr.json) {
      out.reviewResult = JSON.parse(JSON.stringify(rr.json, (k, x) => (typeof x === 'string' && x.length > 300) ? x.slice(0, 300) + '...' : x));
      out.depts = extractSelectedAnswers(rr.json);
      out.presenterExtId = extractPresenterExtId(rr.json);
    } else out.reviewError = rr.status || rr.networkError || null;
  }
  const files = await vitreGet(env, '/task/getFiles/' + id);
  const list = files.ok && files.json && Array.isArray(files.json.files) ? files.json.files : [];
  out.files = list.length;
  return { ok: true, out, list };
}

// One toolbox row, the same shape as index.html _vitreTrRow (t = list entry,
// v = trainingDetail().out). The id follows the app's gid().
function trRow(t, v) {
  const d = String(v.createDate || t.createDate || '').slice(0, 10);
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    d: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null,
    topic: TR_TOPIC, presenter: v.presenter || null, attendees: null, s: TR_DONE,
    notes: '\u05d9\u05d5\u05d1\u05d0 \u05de-Vitre, \u05de\u05e9\u05d9\u05de\u05d4 #' + t.id + (v.files ? '' : ', \u05d0\u05d9\u05df \u05e7\u05d5\u05d1\u05e5 \u05de\u05e6\u05d5\u05e8\u05e3 \u05d1-Vitre'),
    file_url: null, ts: new Date().toISOString(),
    dep: v.depts && v.depts.length ? v.depts.join(', ') : null, ext_id: String(t.id)
  };
}

// Daily import (Michael, 30/09/2026: "once a day, with no dependency on
// anything"): pg_cron calls op=sync at 06:00 Israel time. Walks every page of
// the task list (oldest-first, no date filter in the API), keeps the
// refreshers whose Vitre id is not yet in toolbox.ext_id, and inserts them.
// The result goes to server_state for the home-screen line, error included,
// so a quiet failure is visible the next morning.
async function runSync(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
  const res = { at: new Date().toISOString(), ok: false, found: 0, added: 0, failed: 0, pending: 0, newest: null, pages: 0, error: null };
  // Refreshers Vitre could not show, id -> when last tried: they wait behind the ones never tried, so
  // ten of them cannot hold the run's places for ever (24/12/2026, as maint-hook's queue).
  let tried = {};
  try {
    const prev = JSON.parse((((await stateGet(env, [SYNC_KEY]))[SYNC_KEY]) || {}).value || 'null');
    if (prev && prev.tried && typeof prev.tried === 'object') tried = prev.tried;
  } catch (e) { /* unread = list order, as before */ }
  res.tried = tried;
  try {
    if (!key) throw new Error('missing SUPABASE_SERVICE_ROLE_KEY');
    if (!env.VITRE_API_KEY_ID || !env.VITRE_API_KEY_SECRET) throw new Error('missing VITRE_API_KEY_ID / VITRE_API_KEY_SECRET');
    const all = [];
    let page = 1;
    for (;;) {
      const r = await trainingsPage(env, page, TR_NEEDLE);
      if (!r.ok) throw new Error('vitre ' + (r.upstream.status || r.upstream.networkError || 'unreachable') + ' on page ' + page);
      all.push(...r.rows);
      res.pages = page;
      if (!r.hasMore || page >= TR_MAX_PAGES) break;
      page++;
    }
    res.found = all.length;
    all.forEach(t => { const c = String(t.createDate || '').slice(0, 10); if (c && (!res.newest || c > res.newest)) res.newest = c; });
    const h = { apikey: key, Authorization: 'Bearer ' + key };
    const ex = await fetch(SUPABASE_URL + '/rest/v1/toolbox?select=ext_id&ext_id=not.is.null&limit=100000', { headers: h, signal: tmo(SB_MS) });
    if (!ex.ok) throw new Error('toolbox read ' + ex.status);
    const have = {};
    (await ex.json()).forEach(x => { if (x && x.ext_id) have[String(x.ext_id)] = 1; });
    const seen = {}, todo = [];
    all.forEach(t => { const k = String(t.id); if (!seen[k] && !have[k]) { seen[k] = 1; todo.push(t); } });
    const was = tried, at = (t) => String(was[String(t.id)] || '');
    tried = {};
    todo.forEach(t => { if (was[String(t.id)]) tried[String(t.id)] = was[String(t.id)]; }); // imported or gone = forgotten
    res.tried = tried;
    const now = todo.slice().sort((a, b) => at(a).localeCompare(at(b))).slice(0, SYNC_MAX_NEW);
    res.pending = todo.length - now.length;
    const rows = [];
    for (const t of now) {
      const v = await trainingDetail(env, t.id);
      if (v.ok) { rows.push(trRow(t, v.out)); delete tried[String(t.id)]; }
      else { res.failed++; tried[String(t.id)] = new Date().toISOString(); }
    }
    if (rows.length) {
      const ins = await fetch(SUPABASE_URL + '/rest/v1/toolbox', {
        method: 'POST', headers: { ...h, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(rows), signal: tmo(SB_MS)
      });
      if (!ins.ok) throw new Error('toolbox insert ' + ins.status + ' ' + (await ins.text()).slice(0, 200));
      res.added = rows.length;
    }
    res.ok = res.failed === 0;
    if (res.failed) res.error = res.failed + ' refresher(s) could not be read from Vitre';
  } catch (e) {
    res.error = String(e && e.message || e).slice(0, 300);
  }
  await stateSet(env, { [SYNC_KEY]: JSON.stringify(res) }).catch(() => {});
  return res;
}

// One run at a time: the cron and an admin pressing the button at the same
// minute would both see the same refreshers as new and insert them twice.
async function runSyncLeased(env) {
  const tok = await stateLock(env, SYNC_KEY + '_lock', 5 * 60 * 1000);
  if (!tok) return { ok: true, busy: true };
  try { return await runSync(env); } finally { await stateUnlock(env, SYNC_KEY + '_lock', tok); }
}

export async function onRequest({ request, env }) {
  const allowed = defaultAllowedOrigins(env);
  const origin = request.headers.get('origin') || '';
  const cors = corsHeaders(origin, allowed, 'GET,POST,OPTIONS');

  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'GET' && request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, cors);
  // The daily import (30/09/2026) comes from pg_cron: no Origin, no user, the
  // shared secret from the Vault instead, as /api/trustee-log and /api/mail-inbox.
  const url0 = new URL(request.url);
  if (request.method === 'POST' && (url0.searchParams.get('op') || '').toLowerCase() === 'sync' && !/^Bearer\s+\S/i.test(request.headers.get('authorization') || '')) {
    const want = env.TRUSTEE_NOTIFY_SECRET;
    if (!want || !(await secretOk(request.headers.get('x-notify-secret'), want))) return jsonResp({ error: 'forbidden' }, 403, cors);
    return jsonResp(await runSyncLeased(env), 200, cors);
  }
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);

  // Employee rows carry phone numbers. Trustees sign in anonymously and must
  // not reach this; a signed-in staff account is the minimum.
  const who = await requireUser(request, env);
  if (!who.ok) return jsonResp({ error: who.error }, who.status, cors);
  const role = await staffRole(env, who.user);
  if (!role) return jsonResp({ error: 'staff only' }, 403, cors);

  const url = new URL(request.url);
  const op = (url.searchParams.get('op') || 'ping').toLowerCase();
  // POST exists for the two ops that submit a form; everything else stays a GET.
  const POST_OPS = { review_submit_test: 1, notify: 1, close: 1, photo_probe: 1, sync: 1 };
  if (request.method === 'POST' && !POST_OPS[op]) return jsonResp({ error: 'method not allowed' }, 405, cors);
  if (request.method === 'GET' && POST_OPS[op]) return jsonResp({ error: 'POST required' }, 405, cors);
  // The form ops are admin-only: the schema names people, the submission writes to Vitre.
  const isAdmin = !!(who.user && who.user.email === ADMIN_EMAIL);
  if ((op === 'review_schema' || op === 'review_result' || op === 'review_submit_test' || op === 'photo_probe' || op === 'swagger' || op === 'sync') && !isAdmin) return jsonResp({ error: 'admin only' }, 403, cors);

  const ID = env.VITRE_API_KEY_ID;
  const SECRET = env.VITRE_API_KEY_SECRET;
  const configured = !!(ID && SECRET);

  if (op === 'ping') {
    const status = {
      env: {
        VITRE_API_KEY_ID: ID ? ('set (...' + String(ID).slice(-4) + ')') : 'MISSING',
        VITRE_API_KEY_SECRET: SECRET ? ('set (' + String(SECRET).length + ' chars)') : 'MISSING'
      },
      reachability: null,   // GET /System/ping, no auth: is Vitre up and reachable from CF?
      auth: null,           // GET /Employee?PageSize=1: are the keys accepted?
      next_step: null
    };
    const ping = await vitreGet(env, '/System/ping', false);
    status.reachability = { status: ping.status, ok: ping.ok, version: ping.json && ping.json.version || null, networkError: ping.networkError };
    if (!configured) {
      status.next_step = 'Add VITRE_API_KEY_ID and VITRE_API_KEY_SECRET as Secrets in Cloudflare Pages (Production), then redeploy.';
      return jsonResp(status, 200, cors);
    }
    const auth = await vitreGet(env, '/Employee?IsActive=true&PageSize=1');
    status.auth = {
      status: auth.status, ok: auth.ok,
      sample_count: Array.isArray(auth.json) ? auth.json.length : null,
      error: auth.ok ? null : ((auth.json && auth.json.message) || auth.text || auth.networkError || null)
    };
    if (!auth.ok) status.next_step = auth.status === 401 ? 'Keys rejected (401): check the values in Cloudflare match app.vitre.io/publicApiKeys, and that the key was saved there.'
      : (auth.status === 403 ? 'Keys accepted but no permission for Employee (403).' : 'Vitre did not answer as expected; see auth.error.');
    return jsonResp(status, 200, cors);
  }

  if (!configured) return jsonResp({ error: 'Vitre not configured (VITRE_API_KEY_ID / VITRE_API_KEY_SECRET missing)' }, 500, cors);

  if (op === 'employees') {
    const limit = clampLimit(url.searchParams.get('limit'), 200, 500);
    const r = await vitreGet(env, '/Employee?IsActive=true&PageSize=' + limit + '&Start=0');
    if (!r.ok || !Array.isArray(r.json)) return upstreamError(r, cors);
    const rows = r.json.map(e => ({
      id: e.id,
      externalId: e.externalId || null,
      displayName: e.displayName || null,
      phone: e.phone || null,
      email: e.email || null,
      jobTitle: e.jobTitle || null,
      orgUnitId: e.orgUnitId || null,
      locationId: e.locationId || null,
      status: e.status || null,
      isUser: !!e.isUser
    }));
    return jsonResp({ count: rows.length, limit, rows }, 200, cors);
  }

  if (op === 'tasks') {
    const limit = clampLimit(url.searchParams.get('limit'), 50, 200);
    const r = await vitreGet(env, '/task/get?PageNumber=1&PageSize=' + limit);
    if (!r.ok || !Array.isArray(r.json)) return upstreamError(r, cors);
    const rows = r.json.map(t => ({
      id: t.id,
      title: t.title || null,
      priority: t.priority || null,
      createDate: t.createDate || null,
      dueDate: t.dueDate || null,
      responsibleUserId: t.responsibleUserId || null,
      closeDate: t.closeDate || null,
      generatedByAppointmentId: t.generatedByAppointmentId || null
    }));
    const open = rows.filter(t => !t.closeDate).length;
    return jsonResp({ count: rows.length, open, limit, rows }, 200, cors);
  }

  // Employee.orgUnitId is a number; the import into emp.dep wants the unit's name.
  if (op === 'orgunits') {
    const r = await vitreGet(env, '/OrgUnit?PageSize=500&Start=0');
    if (!r.ok) return upstreamError(r, cors);
    // Swagger lists a plain array; tolerate a wrapped { items: [...] } too.
    const list = Array.isArray(r.json) ? r.json : (r.json && Array.isArray(r.json.items) ? r.json.items : null);
    if (!list) return upstreamError(r, cors);
    const rows = list.map(u => ({
      id: u.id,
      externalId: u.externalId || null,
      name: u.name || u.displayName || u.title || null,
      parentId: u.parentId || null,
      isContractor: !!u.isContractor
    }));
    return jsonResp({ count: rows.length, rows }, 200, cors);
  }

  // One-off probe for the weekly safety-refresher flow: managers submit the
  // form "טופס ביצוע ריענון בטיחות" in Vitre, which spawns a CompanyTask.
  // Returns the newest matching task with everything the API has on it (detail,
  // files, comments, the appointment and its structured review result) so the
  // shape can be read from the dashboard before the import into `toolbox` is
  // written. Read-only. Long strings are truncated so the response stays small.
  if (op === 'training_probe') {
    const needle = (url.searchParams.get('title') || 'ריענון').toLowerCase();
    const idParam = url.searchParams.get('id');
    const cut = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'string' && x.length > 400) ? x.slice(0, 400) + '...' : x));
    const grab = async (path) => { const r = await vitreGet(env, path); return r.ok ? cut(r.json) : { error: r.status, body: r.text || r.networkError || (r.json && r.json.message) || null }; };
    let task = null, listInfo = null;
    if (idParam) {
      task = { id: parseInt(idParam, 10) };
    } else {
      const list = await vitreGet(env, '/task/get?PageNumber=1&PageSize=100');
      if (!list.ok || !Array.isArray(list.json)) return upstreamError(list, cors);
      const hits = list.json.filter(t => String(t.title || '').toLowerCase().includes(needle));
      listInfo = { scanned: list.json.length, matching: hits.length, sampleTitles: list.json.slice(0, 5).map(t => t.title) };
      hits.sort((a, b) => String(b.createDate || '').localeCompare(String(a.createDate || '')));
      task = hits[0] || null;
      if (!task) return jsonResp({ list: listInfo, task: null, hint: 'no task title contains the needle; pass ?title=... or ?id=...' }, 200, cors);
    }
    const out = { list: listInfo, taskId: task.id, listRow: task.title ? cut(task) : null };
    out.detail = await grab('/task/get/' + task.id);
    out.files = await grab('/task/getFiles/' + task.id);
    out.comments = await grab('/task/getComments/' + task.id);
    const d = out.detail || {};
    // The refresher form is submitted as the task's closing appointment, so
    // closedByAppointmentId is where the review result lives (probe 23/09).
    const apptId = d.closedByAppointmentId || d.generatedByAppointmentId || (d.task && d.task.generatedByAppointmentId) || task.generatedByAppointmentId || null;
    out.appointmentId = apptId;
    if (apptId) {
      out.appointment = await grab('/appointmet/get/' + apptId);
      out.reviewResult = await grab('/appointmetResult/get-review-result/' + apptId);
      out.rawResult = await grab('/appointmetResult/get/' + apptId);
    }
    return jsonResp(out, 200, cors);
  }

  // ---- Notification test (23/09 evening): does an API submission fire SMS/email? ----
  // Step 1: the form schema, so the question/answer dataKeys can be read.
  if (op === 'review_schema') {
    const id = parseInt(url.searchParams.get('id'), 10) || VITRE_TEST_REVIEW_ID;
    const r = await vitreGet(env, '/review/getSchema?reviewId=' + id);
    if (!r.ok) return upstreamError(r, cors);
    const cut = JSON.parse(JSON.stringify(r.json, (k, x) => (typeof x === 'string' && x.length > 400) ? x.slice(0, 400) + '...' : x));
    return jsonResp({ reviewId: id, schema: cut }, 200, cors);
  }
  // One submission as Vitre stored it (admin, read-only): which answers, with
  // what values, reached the form. Added 27/09 when the photo answer of
  // appointment 3612206 showed up empty in the portal and nothing said whether
  // Vitre had dropped the string or never received it.
  if (op === 'review_result') {
    const id = parseInt(url.searchParams.get('id'), 10);
    if (!id) return jsonResp({ error: 'id (appointmentId) required' }, 400, cors);
    const r = await vitreGet(env, '/appointmetResult/get-review-result/' + id);
    if (!r.ok) return upstreamError(r, cors);
    const cut = JSON.parse(JSON.stringify(r.json, (k, x) => (typeof x === 'string' && x.length > 400) ? x.slice(0, 400) + '...' : x));
    return jsonResp({ appointmentId: id, result: cut }, 200, cors);
  }
  // Photo format probe (admin, 27/09). The media question of form 11998 stored
  // "|" for the plain uploadImage string, and the form cannot be filled from
  // the mobile app to see a real media answer. So: upload the finding's photo
  // again, PUT it onto an EXISTING submission (no new task, no new SMS from
  // the rule) in the shape `template` gives ({v} = the uploadImage string),
  // and read back what Vitre stored under VITRE_PHOTO_KEY.
  if (op === 'photo_probe') {
    if (String(env.VITRE_NOTIFY_ENABLED || '') !== '1') return jsonResp({ error: 'notify is paused (VITRE_NOTIFY_ENABLED is not 1)' }, 403, cors);
    let body = null;
    try { body = await request.json(); } catch (e) { return jsonResp({ error: 'invalid JSON body' }, 400, cors); }
    const apptId = parseInt(body && body.appointmentId, 10) || 0;
    if (!apptId && !(body && (body.put === false || body.submit))) return jsonResp({ error: 'appointmentId required' }, 400, cors);
    const photoKey = String(env.VITRE_PHOTO_KEY || '').trim();
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(photoKey)) return jsonResp({ error: 'VITRE_PHOTO_KEY unset' }, 400, cors);
    const obj = ownStorageObject(env, String((body && body.photo) || ''));
    if (!obj) return jsonResp({ error: 'photo must be a link to the app\'s own Storage' }, 400, cors);
    const template = String((body && body.template) || '{v}').slice(0, 300);
    // How to upload (27/09 round 1: the stock call answered "|", i.e. no file
    // seen): endpoint under /file/, multipart field name, or raw body; the
    // filename may be overridden (e.g. to try an extension Vitre likes).
    const endpoint = String((body && body.endpoint) || '/file/uploadFile').trim();
    if (!/^\/file\/[A-Za-z0-9_\-\/.{}]{1,80}$/.test(endpoint)) return jsonResp({ error: 'endpoint must be a /file/... path' }, 400, cors);
    const field = String((body && body.field) || 'file').trim().slice(0, 40);
    const raw = !!(body && body.raw);
    const doPut = !(body && body.put === false);
    // submit:true = a NEW submission of the notification form (PUT on an
    // existing one is refused: "Question is readonly", 27/09). Creates a task
    // for `to` through rule 17305, like op=notify does.
    const doSubmit = !!(body && body.submit);
    const to = String((body && body.to) || '599').trim();
    if (doSubmit && !/^\d{1,10}$/.test(to)) return jsonResp({ error: 'to must be an employee externalId' }, 400, cors);
    const got = await fetchOwnPhoto(env, obj);
    if (!got.ok) return jsonResp({ error: 'storage: ' + got.error }, 502, cors);
    if (body && body.filename) got.name = String(body.filename).slice(0, 80);
    const up = await vitreUploadImage(env, got, { endpoint: endpoint.split('{name}').join(encodeURIComponent(got.name)), field, raw });
    const out = { appointmentId: apptId, key: photoKey, template, bytes: got.bytes.byteLength, ct: got.ct, filename: got.name, how: { endpoint, field: raw ? null : field, raw },
      upload: { status: up.status, ok: up.ok, value: up.ok ? up.value.slice(0, 400) : null, error: up.ok ? null : up.error } };
    if (!up.ok || (!doPut && !doSubmit)) return jsonResp(out, up.ok ? 200 : 502, cors);
    const value = template.split('{v}').join(up.value);
    const createdBy = String(env.VITRE_NOTIFY_CREATED_BY || VITRE_NOTIFY_CREATED_BY_DEFAULT);
    const data = {}; data[photoKey] = value;
    let put, readId = apptId;
    if (doSubmit) {
      Object.assign(data, { to, title: '\u05d1\u05d3\u05d9\u05e7\u05ea \u05ea\u05de\u05d5\u05e0\u05d4 - \u05dc\u05de\u05d7\u05d9\u05e7\u05d4 [' + template + ']', details: '\u05d1\u05d3\u05d9\u05e7\u05ea \u05e4\u05d5\u05e8\u05de\u05d8 \u05e9\u05dc \u05ea\u05e9\u05d5\u05d1\u05ea \u05de\u05d3\u05d9\u05d4 (photo_probe)' });
      put = await vitrePost(env, '/review/submit?reviewId=' + VITRE_NOTIFY_REVIEW_ID + '&createdBy=' + encodeURIComponent(createdBy), { data });
      readId = (put.json && put.json.id) || null;
      out.submitted = { appointmentId: readId, status: put.json && put.json.status || null, previewUrl: put.json && put.json.previewUrl || null };
    } else put = await vitrePut(env, '/review/submit?createdBy=' + encodeURIComponent(createdBy) + '&appointmentId=' + apptId, { data });
    const rr = readId ? await vitreGet(env, '/appointmetResult/get-review-result/' + readId) : { ok: false, status: null };
    let stored = null;
    if (rr.ok && rr.json && Array.isArray(rr.json.questions)) {
      const q = rr.json.questions.find(x => x && x.dataKey === photoKey);
      if (q) stored = { questionType: q.questionType || null, status: q.status || null, answers: (q.selectedAnswers || []).map(a => ({ text: String(a.text == null ? '' : a.text).slice(0, 400), externalId: a.externalId || '' })) };
    }
    out.sent = value.slice(0, 400);
    out.put = { status: put.status, ok: put.ok, result: put.json, text: put.text, networkError: put.networkError };
    out.stored = stored; out.readStatus = rr.status;
    return jsonResp(out, put.ok ? 200 : 502, cors);
  }
  // The Swagger document itself, sliced (see swaggerDoc above). Without ?path:
  // an index of METHOD + path + summary (?q= filters it). With ?path: every
  // path containing it (exact match wins), with the models its $refs name.
  if (op === 'swagger') {
    const doc = await swaggerDoc(env, url.searchParams.get('fresh') === '1');
    if (!doc.ok) return upstreamError(doc.r, cors);
    const sw = doc.json;
    const paths = (sw.paths && typeof sw.paths === 'object') ? sw.paths : {};
    const METHODS = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options'];
    const spec = sw.openapi || sw.swagger || null;
    const info = sw.info ? { title: sw.info.title || null, version: sw.info.version || null } : null;
    const cut = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'string' && x.length > 600) ? x.slice(0, 600) + '...' : x));
    const want = String(url.searchParams.get('path') || '').trim().toLowerCase();
    if (!want) {
      const index = [];
      Object.keys(paths).forEach(p => {
        const item = paths[p] || {};
        METHODS.forEach(m => {
          if (!item[m]) return;
          const s = String(item[m].summary || item[m].description || '').slice(0, 120);
          index.push({ method: m.toUpperCase(), path: p, summary: s || null });
        });
      });
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const rows = q ? index.filter(x => (x.path + ' ' + (x.summary || '')).toLowerCase().includes(q)) : index;
      return jsonResp({ source: VITRE_BASE + SWAGGER_PATH, spec, info, cached: doc.cached, count: rows.length, total: index.length, paths: rows,
        hint: 'pass ?path=/file/uploadImage for one path with the models it references' }, 200, cors);
    }
    const exact = Object.keys(paths).filter(p => p.toLowerCase() === want);
    const hits = exact.length ? exact : Object.keys(paths).filter(p => p.toLowerCase().includes(want));
    if (!hits.length) return jsonResp({ error: 'path not found in swagger', path: want, hint: 'op=swagger without path lists every path' }, 404, cors);
    const models = {};
    const matched = hits.slice(0, 10).map(p => { collectRefs(sw, paths[p], models, 0); return { path: p, item: paths[p] }; });
    return jsonResp(cut({ source: VITRE_BASE + SWAGGER_PATH, spec, info, cached: doc.cached, path: want, matched, modelCount: Object.keys(models).length, models }), 200, cors);
  }
  // Step 2: one submission of the TEST form only. Body: { createdBy, data, projectId? }.
  // createdBy = the submitter's Vitre employee externalId; data = { questionDataKey: answerDataKey|value }.
  // Whatever Vitre answers (200 or 4xx) is returned verbatim so the shape can be read.
  if (op === 'review_submit_test') {
    let body = null;
    try { body = await request.json(); } catch (e) { return jsonResp({ error: 'invalid JSON body' }, 400, cors); }
    const createdBy = String((body && body.createdBy) || '').trim();
    const data = body && body.data && typeof body.data === 'object' ? body.data : null;
    if (!/^\d{1,10}$/.test(createdBy)) return jsonResp({ error: 'createdBy (employee externalId, digits) required' }, 400, cors);
    if (!data || !Object.keys(data).length) return jsonResp({ error: 'data object required' }, 400, cors);
    let qs = '/review/submit?reviewId=' + VITRE_TEST_REVIEW_ID + '&createdBy=' + encodeURIComponent(createdBy);
    if (body.projectId) qs += '&projectId=' + encodeURIComponent(String(body.projectId));
    const r = await vitrePost(env, qs, { data });
    return jsonResp({
      reviewId: VITRE_TEST_REVIEW_ID, createdBy, sent: { data }, upstreamStatus: r.status, ok: r.ok,
      result: r.json, text: r.text, networkError: r.networkError
    }, r.ok ? 200 : 502, cors);
  }

  // ---- Notification through Vitre (DECISIONS 2026-09-23: Vitre is the SMS channel) ----
  // Body: { to (recipient employee externalId), title, details, link }. Submits the
  // notification form; Vitre opens a task for the recipient and sends SMS + email
  // per that user's notification settings. Any signed-in staff account may call
  // this (it is the "send to handling" button); the form id and the submitter
  // are constants, so the call cannot reach any other form.
  // ---- Close the Vitre task when the finding closes here (26/09) ----
  // Body: { appointmentId (from the "Vitre SMS #N" note on the finding),
  // description }. Same gate as notify: the channel that opens tasks is the
  // one that closes them. The task is closed only when Vitre confirms it was
  // generated by that very appointment; an already-closed task is left alone.
  if (op === 'close') {
    if (String(env.VITRE_NOTIFY_ENABLED || '') !== '1') {
      return jsonResp({ error: 'notify is paused (VITRE_NOTIFY_ENABLED is not 1)' }, 403, cors);
    }
    let body = null;
    try { body = await request.json(); } catch (e) { return jsonResp({ error: 'invalid JSON body' }, 400, cors); }
    const apptId = parseInt(body && body.appointmentId, 10);
    if (!Number.isInteger(apptId) || apptId <= 0 || String(body.appointmentId).trim() !== String(apptId)) return jsonResp({ error: 'appointmentId (positive integer) required' }, 400, cors);
    const description = String((body && body.description) || '').trim().slice(0, 1000) || 'Closed in ' + SITE.name;
    const found = await findTaskForAppointment(env, apptId);
    if (!found.task) return jsonResp({ error: 'no Vitre task generated by appointment ' + apptId, appointmentId: apptId, lookup: found.calls }, 404, cors);
    const t = found.task;
    if (t.closeDate) return jsonResp({ ok: true, appointmentId: apptId, taskId: t.id, alreadyClosed: true, closeDate: t.closeDate }, 200, cors);
    const r = await vitrePut(env, '/task/close', { taskId: t.id, isHandled: true, taskHandled: { description } });
    if (!r.ok) return jsonResp({ error: 'vitre ' + (r.status || 'unreachable'), detail: String((r.json && (r.json.message || r.json.description)) || r.text || r.networkError || '').slice(0, 300), upstreamStatus: r.status, taskId: t.id }, r.status >= 400 ? 502 : 504, cors);
    const success = !!(r.json && r.json.success);
    if (!success) return jsonResp({ error: 'vitre did not confirm the close', taskId: t.id, result: r.json }, 502, cors);
    return jsonResp({ ok: true, appointmentId: apptId, taskId: t.id, title: t.title || null, alreadyClosed: false }, 200, cors);
  }

  if (op === 'notify') {
    // The channel was "paused" on 2026-09-23 (#796) by hiding the button and
    // setting a flag in the page. Neither is on the server, so a direct POST
    // still sent the SMS. The pause lives here now: nothing goes out until
    // VITRE_NOTIFY_ENABLED=1 is set in Cloudflare.
    if (String(env.VITRE_NOTIFY_ENABLED || '') !== '1') {
      return jsonResp({ error: 'notify is paused (VITRE_NOTIFY_ENABLED is not 1)' }, 403, cors);
    }
    let body = null;
    try { body = await request.json(); } catch (e) { return jsonResp({ error: 'invalid JSON body' }, 400, cors); }
    const to = String((body && body.to) || '').trim();
    const title = String((body && body.title) || '').trim().slice(0, 200);
    const details = String((body && body.details) || '').trim().slice(0, 4000);
    const link = String((body && body.link) || '').trim().slice(0, 500);
    if (!/^\d{1,10}$/.test(to)) return jsonResp({ error: 'to (recipient employee externalId, digits) required' }, 400, cors);
    if (!title) return jsonResp({ error: 'title required' }, 400, cors);
    if (!ownLink(link)) return jsonResp({ error: 'link must point at the app itself' }, 400, cors);
    const createdBy = String(env.VITRE_NOTIFY_CREATED_BY || VITRE_NOTIFY_CREATED_BY_DEFAULT);
    if (createdBy === to) return jsonResp({ error: 'recipient equals the system submitter; Vitre would not notify' }, 400, cors);
    const data = { to, title };
    if (details) data.details = details;
    if (link) data.link = link;
    // The finding's photo, into the form itself. A failure anywhere on this
    // path is reported in `photo` and never stops the submission.
    const photoLink = String((body && body.photo) || '').trim().slice(0, 1000);
    let photo = null;
    if (photoLink) {
      const obj = ownStorageObject(env, photoLink);
      if (!obj) return jsonResp({ error: 'photo must be a link to the app\'s own Storage' }, 400, cors);
      const photoKey = String(env.VITRE_PHOTO_KEY || '').trim();
      // The link is the report's photo_url, which the reporter writes: only a finding photo (tru-, the names a trustee
      // report gets) leaves the system, never another file of the bucket (25/12/2026). The message goes either way.
      if (!/^tru-/.test(obj.path)) {
        photo = { ok: false, skipped: true, error: 'not a finding photo: left out of the form' };
      } else if (!/^[A-Za-z0-9_-]{1,60}$/.test(photoKey)) {
        photo = { ok: false, skipped: true, error: 'VITRE_PHOTO_KEY unset: photo left out of the form' };
      } else {
        const got = await fetchOwnPhoto(env, obj);
        if (!got.ok) photo = { ok: false, error: got.error };
        else {
          const up = await vitreUploadImage(env, got);
          if (!up.ok) photo = { ok: false, error: 'uploadFile ' + (up.status || 'unreachable') + ': ' + up.error };
          else {
            // The answer's shape is not documented; VITRE_PHOTO_TEMPLATE (Cloudflare,
            // default {v}) lets it change without a deploy once the probe finds it.
            const value = photoTemplate(env).split('{v}').join(up.value);
            data[photoKey] = value; photo = { ok: true, key: photoKey, value: value.slice(0, 300), bytes: got.bytes.byteLength };
          }
        }
      }
    }
    const qs = '/review/submit?reviewId=' + VITRE_NOTIFY_REVIEW_ID + '&createdBy=' + encodeURIComponent(createdBy);
    const r = await vitrePost(env, qs, { data });
    if (!r.ok) return jsonResp({ error: 'vitre ' + (r.status || 'unreachable'), detail: String((r.json && (r.json.message || r.json.description)) || r.text || r.networkError || '').slice(0, 300), upstreamStatus: r.status, photo }, r.status >= 400 ? 502 : 504, cors);
    const j = r.json || {};
    return jsonResp({ ok: true, to, appointmentId: j.id || null, previewUrl: j.previewUrl || null, status: j.status || null, photo }, 200, cors);
  }

  // ---- Weekly safety-refresher import (Vitre task -> our toolbox row) ----
  // Managers submit "טופס ביצוע ריענון בטיחות שבועיות" in Vitre; each
  // submission is a CompanyTask closed by an appointment (the form). The task
  // list pages oldest-first, so the browser walks the pages with op=trainings
  // and then pulls each selected task with op=training, which also copies the
  // attached photo into our Storage: the Vitre file link is a 5-minute SAS URL.

  // One page of the task list, filtered by title. hasMore lets the caller loop.
  if (op === 'trainings') {
    const needle = (url.searchParams.get('title') || TR_NEEDLE).toLowerCase();
    const page = Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1);
    const r = await trainingsPage(env, page, needle);
    if (!r.ok) return upstreamError(r.upstream, cors);
    return jsonResp({ page, pageSize: TR_PAGE_SIZE, scanned: r.scanned, hasMore: r.hasMore, rows: r.rows }, 200, cors);
  }

  // One task, ready to become a toolbox row: presenter, date, ticked departments
  // (best effort from the review result), and the photo copied to our Storage.
  if (op === 'training') {
    const id = parseInt(url.searchParams.get('id'), 10);
    if (!id) return jsonResp({ error: 'id required' }, 400, cors);
    const r = await trainingDetail(env, id);
    if (!r.ok) return upstreamError(r.upstream, cors);
    const out = r.out, list = r.list;
    // Michael, 23/09: Vitre stays the storage (he pays for it); our Supabase
    // free tier does not take 236+ phone photos. So by default only COUNT the
    // attachments; the viewer fetches a fresh link with op=training_photo when
    // someone opens the row. ?copy=1 copies the first image into our bucket
    // (kept for a future "bring my photos home" button). The Vitre URL is a
    // short-lived SAS link, so a copy has to happen right after listing.
    const img = pickImage(list);
    if (img && img.url && url.searchParams.get('copy') === '1') {
      const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
      const SUPABASE_URL = env.SUPABASE_URL || SB_LIVE;
      if (!serviceKey) out.photoError = 'missing SUPABASE_SERVICE_ROLE_KEY';
      else {
        try {
          const src = await fetch(img.url, { signal: tmo(FILE_MS) });
          if (!src.ok) out.photoError = 'vitre file ' + src.status;
          else {
            const ct = src.headers.get('content-type') || 'image/jpeg';
            const ext = /png/i.test(ct) ? '.png' : (/webp/i.test(ct) ? '.webp' : '.jpg');
            const fname = 'vitre-tr-' + id + ext;
            const body = await src.arrayBuffer();
            const up = await fetch(SUPABASE_URL + '/storage/v1/object/incidents-photos/' + fname, {
              method: 'POST',
              headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': ct, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
              body, signal: tmo(FILE_MS)
            });
            if (up.ok) out.photoUrl = SUPABASE_URL + '/storage/v1/object/public/incidents-photos/' + fname;
            else out.photoError = 'storage ' + up.status + ' ' + (await up.text()).slice(0, 200);
          }
        } catch (e) { out.photoError = String(e && e.message || e).slice(0, 200); }
      }
    }
    return jsonResp(out, 200, cors);
  }

  // Fresh short-lived link to the photo attached to a refresher task. Nothing
  // is stored on our side; the browser opens the link straight from Vitre's
  // storage (Azure SAS URL, about five minutes).
  if (op === 'training_photo') {
    const id = parseInt(url.searchParams.get('id'), 10);
    if (!id) return jsonResp({ error: 'id required' }, 400, cors);
    const files = await vitreGet(env, '/task/getFiles/' + id);
    if (!files.ok) return upstreamError(files, cors);
    const list = files.json && Array.isArray(files.json.files) ? files.json.files : [];
    const img = pickImage(list);
    return jsonResp({ id, files: list.length, url: img && img.url || null, name: img && img.name || null,
      all: list.map(f => ({ name: f.name || null, url: f.url || null })) }, 200, cors);
  }

  // What the last daily import did, for the home-screen line.
  if (op === 'sync_status') {
    const st = await stateGet(env, [SYNC_KEY]).catch(() => ({}));
    let last = null;
    try { last = st[SYNC_KEY] && st[SYNC_KEY].value ? JSON.parse(st[SYNC_KEY].value) : null; } catch (e) { last = null; }
    return jsonResp({ last }, 200, cors);
  }
  if (op === 'sync') return jsonResp(await runSyncLeased(env), 200, cors);

  return jsonResp({ error: 'unknown op (ping | employees | tasks | orgunits | training_probe | trainings | training | training_photo | sync | sync_status)' }, 400, cors);
}

// Cloudflare Pages Function: the "done" link of a task, for the person responsible (01/01/2027).
//
//   POST application/json {id}   a signed-in admin or manager asks for the link of one task.
//   GET  ?k=<token>              a small page: the task, "who did it", a note, an optional photo.
//                                Nothing is written on GET (mail scanners open every link).
//   POST multipart               writes one line into tasks.notes and moves an open task to
//                                "in progress". It never closes the task: the manager checks
//                                the work and closes it in the app (ISO 45001 10.2, verification).
//
// The token has its own prefix, names one task and runs out after TTL_DAYS. Whoever holds it can
// report on that task only, REPORTS_MAX times. No schema change, nothing is deleted.
// Not in MACHINE_PATHS: a person opens it, so the Israel-only rule applies.
import { SB_TIMEOUT_MS as SB_MS, FILE_TIMEOUT_MS as FILE_MS, tmo, sbFrom, SITE, SB_LIVE, sbKey, sbHdr, requireRole, corsHeaders, defaultAllowedOrigins, jsonResp } from '../_shared.js';
import { imageInfo } from '../_xlsx.js';
import { makeLinkToken, readLinkToken } from '../_closelink.js';
import { asRead } from '../_cas.js';

let SB = SB_LIVE; // set from env in onRequest (sbFrom)
export const PREFIX = 'task-done:v1:';
export const TTL_DAYS = 30;
export const REPORTS_MAX = 3;
export const NOTES_MAX = 4000;
const BUCKET = 'incidents-photos';
const MAX_PHOTO = 8 * 1024 * 1024;
const MAX_BODY = MAX_PHOTO + 64 * 1024;
const S_OPEN = '\u05e4\u05ea\u05d5\u05d7';
const S_PROGRESS = '\u05d1\u05d4\u05ea\u05e7\u05d3\u05de\u05d5\u05ea';
const S_DONE = '\u05d4\u05d5\u05e9\u05dc\u05dd';
const CLOSED = [S_DONE, '\u05d1\u05d5\u05d8\u05dc'];
// room kept for the photo's address, added after the line is saved
const PHOTO_ROOM = 250;
export const MARK = '\u05d3\u05d5\u05d5\u05d7 \u05db\u05d1\u05d5\u05e6\u05e2 \u05de\u05e7\u05d9\u05e9\u05d5\u05e8';

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
// one line: a note cannot forge a second report line in tasks.notes
// NFKC turns full-width brackets into plain ones; then every control, format, surrogate and invisible
// character goes. Cut by code points, so an emoji is never split in half.
function clean(s, max) {
  const t = String(s == null ? '' : s).normalize('NFKC').replace(/[\[\]]/g, ' ').replace(/[\s\p{C}\p{Default_Ignorable_Code_Point}]+/gu, ' ').trim();
  return Array.from(t).slice(0, max).join('');
}
function sbH(env, extra) { return { ...sbHdr(sbKey(env)), ...(extra || {}) }; }
const todayIL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const dmy = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
export const reportCount = (notes) => String(notes || '').split('\n').filter((l) => l.startsWith(MARK)).length;

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
function page(title, inner, tone, status) {
  const color = tone === 'ok' ? '#15803d' : tone === 'err' ? '#a72920' : '#1e3a8a';
  return new Response('<!doctype html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(SITE.name) + '</title></head><body style="font-family:Arial,sans-serif;background:#f5f7fa;margin:0;padding:16px">'
    + '<div style="background:#fff;border-radius:12px;max-width:480px;margin:0 auto;overflow:hidden">'
    + '<div style="background:' + color + ';color:#fff;padding:14px 18px;font-size:17px;font-weight:700">' + esc(title) + '</div>'
    + '<div style="padding:18px;font-size:15px;line-height:1.7;color:#1f2937">' + inner + '</div></div></body></html>', { status: status || 200, headers: HEADERS });
}
const msg = (title, text, tone, status) => page(title, '<p>' + esc(text) + '</p>', tone, status);

// Only what the person needs to recognise the task: never the notes, never the assignee.
const details = (t) => '<p style="margin:0 0 12px"><strong>\u05d4\u05de\u05e9\u05d9\u05de\u05d4:</strong> ' + esc(t.title || '')
  + (t.due ? '<br><strong>\u05ea\u05d0\u05e8\u05d9\u05da \u05d9\u05e2\u05d3:</strong> ' + esc(dmy(t.due)) : '') + '</p>';

const INPUT = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #d1d5db;border-radius:8px;font-size:15px;font-family:inherit';
function formPage(tok, t, err, who, note) {
  return page('\u05d3\u05d9\u05d5\u05d5\u05d7 \u05d1\u05d9\u05e6\u05d5\u05e2', details(t)
    + (err ? '<p style="color:#a72920;font-weight:700">' + esc(err) + '</p>' : '')
    + '<form method="post" action="/api/task-done" enctype="multipart/form-data">'
    + '<input type="hidden" name="k" value="' + esc(tok) + '">'
    + '<label style="display:block;font-weight:700">\u05de\u05d9 \u05d1\u05d9\u05e6\u05e2? (\u05d7\u05d5\u05d1\u05d4)</label><input name="who" required maxlength="60" value="' + esc(who || '') + '" style="' + INPUT + ';margin-bottom:12px">'
    + '<label style="display:block;font-weight:700">\u05de\u05d4 \u05e0\u05e2\u05e9\u05d4? (\u05d7\u05d5\u05d1\u05d4)</label><textarea name="note" required maxlength="300" rows="3" style="' + INPUT + ';margin-bottom:12px">' + esc(note || '') + '</textarea>'
    + '<label style="display:block;font-weight:700">\u05ea\u05de\u05d5\u05e0\u05d4 (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)</label><input type="file" name="photo" accept="image/jpeg,image/png" style="margin-bottom:16px">'
    + '<button type="submit" style="width:100%;background:#15803d;color:#fff;border:0;border-radius:8px;padding:13px;font-size:16px;font-weight:700">\u05d3\u05d5\u05d5\u05d7 \u05e9\u05d1\u05d5\u05e6\u05e2</button></form>', 'info');
}

async function loadTask(env, id) {
  const r = await fetch(SB + '/rest/v1/tasks?id=eq.' + encodeURIComponent(id) + '&select=id,title,due,status,notes,ts', { headers: sbH(env), signal: tmo(SB_MS) });
  if (!r.ok) throw new Error('db ' + r.status);
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

// {task} when the report form may be shown, {stop: Response} otherwise.
async function openTask(env, id) {
  let t;
  try { t = await loadTask(env, id); } catch (e) { return { stop: msg('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea', '\u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 'err', 502) }; }
  if (!t) return { stop: msg('\u05d4\u05de\u05e9\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4', '\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8 \u05d3\u05d1\u05e8.', 'err', 404) };
  if (CLOSED.indexOf(t.status) >= 0) return { stop: page('\u05d4\u05de\u05e9\u05d9\u05de\u05d4 \u05db\u05d1\u05e8 \u05e0\u05e1\u05d2\u05e8\u05d4', details(t), 'ok') };
  if (reportCount(t.notes) >= REPORTS_MAX) return { stop: page('\u05d4\u05d3\u05d9\u05d5\u05d5\u05d7 \u05db\u05d1\u05e8 \u05d4\u05ea\u05e7\u05d1\u05dc', details(t) + '<p>\u05d0\u05d9\u05df \u05e6\u05d5\u05e8\u05da \u05d1\u05e4\u05e2\u05d5\u05dc\u05d4 \u05e0\u05d5\u05e1\u05e4\u05ea.</p>', 'ok') };
  return { task: t };
}

// The photo's name is random: the bucket is public, and the task id is not a secret.
async function uploadPhoto(env, file) {
  if (!file || typeof file === 'string' || !(file.size > 0)) return { url: null };
  if (file.size > MAX_PHOTO) return { url: null, lost: true };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = imageInfo(bytes);
  if (!info) return { url: null, lost: true };
  const ext = info.ext === 'png' ? 'png' : 'jpg';
  const name = 'task-done-' + crypto.randomUUID() + '.' + ext;
  try {
    const up = await fetch(SB + '/storage/v1/object/' + BUCKET + '/' + name, { method: 'POST', headers: sbH(env, { 'Content-Type': ext === 'png' ? 'image/png' : 'image/jpeg', 'x-upsert': 'false' }), body: bytes, signal: tmo(FILE_MS) });
    if (up.ok) return { url: SB + '/storage/v1/object/public/' + BUCKET + '/' + name };
  } catch (e) { /* reported without a photo rather than not reported */ }
  return { url: null, lost: true };
}

// Compare and set on what was read (ts, notes, status): a change by the app, an agent or a second tap matches
// 0 rows and nothing is overwritten.
async function save(env, id, t, patch) {
  const q = SB + '/rest/v1/tasks?id=eq.' + encodeURIComponent(id) + asRead(t, ['ts', 'notes', 'status']);
  try {
    const up = await fetch(q, { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify({ ...patch, ts: new Date().toISOString() }), signal: tmo(SB_MS) });
    if (!up.ok) return { failed: true };
    const rows = await up.json();
    return { row: Array.isArray(rows) && rows[0] ? rows[0] : null };
  } catch (e) { return { failed: true }; }
}

const thanks = (t, photo) => page('\u05d4\u05d3\u05d9\u05d5\u05d5\u05d7 \u05e0\u05e9\u05de\u05e8', details(t) + '<p>\u05ea\u05d5\u05d3\u05d4. \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d9\u05d1\u05d3\u05d5\u05e7 \u05d5\u05d9\u05e1\u05d2\u05d5\u05e8.'
    + (photo.lost ? '<br>\u05d4\u05ea\u05de\u05d5\u05e0\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4 (\u05e8\u05e7 JPG \u05d0\u05d5 PNG \u05e2\u05d3 8MB).' : '') + '</p>', 'ok');

async function report(env, tok, id, form) {
  const o = await openTask(env, id);
  if (o.stop) return o.stop;
  const t = o.task;
  const who = clean(form.get('who'), 60), note = clean(form.get('note'), 300);
  if (!who || !note) return formPage(tok, t, '\u05e6\u05e8\u05d9\u05da \u05dc\u05de\u05dc\u05d0 \u05de\u05d9 \u05d1\u05d9\u05e6\u05e2 \u05d5\u05de\u05d4 \u05e0\u05e2\u05e9\u05d4.', who, note);
  const line = MARK + ' ' + dmy(todayIL()) + ', ' + who + ': ' + note;
  // a second try after a lost answer: the same line is already there, so it is not written (or counted) twice
  if (String(t.notes || '').split('\n').some((l) => l === line || l.startsWith(line + ' | '))) return thanks(t, {});
  const notes = (t.notes ? t.notes + '\n' : '') + line;
  if (notes.length + PHOTO_ROOM > NOTES_MAX) return formPage(tok, t, '\u05d4\u05d4\u05e2\u05e8\u05d5\u05ea \u05d1\u05de\u05e9\u05d9\u05de\u05d4 \u05de\u05dc\u05d0\u05d5\u05ea. \u05d3\u05d5\u05d5\u05d7\u05d5 \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', who, note);
  // The report is saved first and the photo stored only after it: every upload has a counted report behind it,
  // so a link cannot fill the public bucket past REPORTS_MAX.
  const first = await save(env, id, t, { notes, status: t.status === S_OPEN ? S_PROGRESS : t.status });
  if (first.failed) return formPage(tok, t, '\u05d4\u05e9\u05de\u05d9\u05e8\u05d4 \u05e0\u05db\u05e9\u05dc\u05d4. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', who, note);
  if (!first.row) return formPage(tok, t, '\u05d4\u05de\u05e9\u05d9\u05de\u05d4 \u05d4\u05e9\u05ea\u05e0\u05ea\u05d4 \u05d1\u05d9\u05e0\u05ea\u05d9\u05d9\u05dd. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', who, note);
  const photo = await uploadPhoto(env, form.get('photo'));
  if (photo.url) {
    const second = await save(env, id, first.row, { notes: first.row.notes + ' | ' + photo.url });
    if (!second.row) photo.lost = true;
  }
  return thanks(t, photo);
}

async function makeLink(request, env, cors) {
  const who = await requireRole(request, env, ['admin', 'manager']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status, cors);
  let body;
  try { body = await request.json(); } catch (e) { return jsonResp({ error: 'bad json' }, 400, cors); }
  const id = String((body && body.id) || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return jsonResp({ error: 'bad id' }, 400, cors);
  const t = await loadTask(env, id);
  if (!t) return jsonResp({ error: 'not found' }, 404, cors);
  if (CLOSED.indexOf(t.status) >= 0) return jsonResp({ error: 'closed' }, 409, cors);
  if (reportCount(t.notes) >= REPORTS_MAX) return jsonResp({ error: 'used up' }, 409, cors);
  const tok = await makeLinkToken(env, PREFIX, id, TTL_DAYS);
  if (!tok) return jsonResp({ error: 'not configured' }, 500, cors);
  return jsonResp({ url: SITE.appUrl + '/api/task-done?k=' + encodeURIComponent(tok), days: TTL_DAYS }, 200, cors);
}

async function tokenOf(env, tok) {
  const t = await readLinkToken(env, PREFIX, String(tok || '').slice(0, 300));
  if (t.error === 'expired') return { stop: msg('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', '\u05d1\u05e7\u05e9\u05d5 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 'err', 410) };
  if (t.error) return { stop: msg('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df', '\u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05e0\u05d7\u05ea\u05da \u05d1\u05d4\u05e2\u05ea\u05e7\u05d4.', 'err', 400) };
  return { id: t.id };
}

export async function onRequest(context) {
  SB = sbFrom(context.env);
  const { request, env } = context;
  const isJson = /^application\/json/i.test(request.headers.get('content-type') || '');
  const cors = corsHeaders(request, defaultAllowedOrigins(env));
  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!sbKey(env)) return msg('\u05ea\u05e7\u05dc\u05d4 \u05d1\u05e9\u05e8\u05ea', '\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8.', 'err', 500);
    if (request.method === 'POST' && isJson) return await makeLink(request, env, cors);
    if (request.method === 'GET') {
      const tok = new URL(request.url).searchParams.get('k') || '';
      const a = await tokenOf(env, tok);
      if (a.stop) return a.stop;
      const o = await openTask(env, a.id);
      return o.stop || formPage(tok, o.task);
    }
    if (request.method !== 'POST') return msg('\u05e9\u05d2\u05d9\u05d0\u05d4', '\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 'err', 405);
    if (request.headers.has('content-length') && !(+request.headers.get('content-length') <= MAX_BODY)) return msg('\u05d4\u05ea\u05de\u05d5\u05e0\u05d4 \u05d2\u05d3\u05d5\u05dc\u05d4 \u05de\u05d3\u05d9', '\u05d7\u05d6\u05e8\u05d5 \u05d5\u05e6\u05e8\u05e4\u05d5 \u05ea\u05de\u05d5\u05e0\u05d4 \u05e2\u05d3 8MB.', 'err', 413);
    let form;
    try { form = await request.formData(); } catch (e) { return msg('\u05e9\u05d2\u05d9\u05d0\u05d4', '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', 'err', 400); }
    const tok = String(form.get('k') || '');
    const a = await tokenOf(env, tok);
    if (a.stop) return a.stop;
    return await report(env, tok, a.id, form);
  } catch (e) {
    return msg('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea', '\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05e2\u05e0\u05d4. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 'err', 504);
  }
}

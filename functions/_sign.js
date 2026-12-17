// Michael's signature on a PDF, only after his own "\u05d1\u05e6\u05e2" on WhatsApp (21/10/2026, Michael: "I want you to
// find a signature of mine... and pass it to the assistant, so I ask it to sign in my name", and in the
// questionnaires: "only add the company name too", "do it: a library in the server, now").
//
// The flow: an agent asks with routine-db op sign_request {path}. The request waits in server_state
// (SIGN_KEY) and Michael gets "sign in your name on <file>?" with the buttons \u05d1\u05e6\u05e2 / \u05dc\u05d0 and ref sign:<id>.
// His "1" / "\u05d1\u05e6\u05e2" on that message is caught by wa-hook's fast lane, and only then the server signs:
// it reads the PDF from OneDrive, draws the signature (the private bucket, never in the repo or in an
// agent's chat), the caption and the date, and saves a NEW file "<name> - \u05d7\u05ea\u05d5\u05dd.pdf" beside it
// (conflictBehavior=fail: the original and an earlier signed copy are never replaced). "2" / "\u05dc\u05d0" cancels;
// a request older than SIGN_TTL_MS has expired. The agent itself can never sign.
// pdf-lib 1.17.1 as it is (functions/_pdflib.js, sha256 checked in tests/harness/sign-test.mjs); in the
// server only (DECISIONS: no PDF library in the app page).
import { PDFDocument, StandardFonts, rgb } from './_pdflib.js';
import { SB_TIMEOUT_MS as SB_MS, GRAPH_TIMEOUT_MS as GRAPH_MS, FILE_TIMEOUT_MS as FILE_MS, tmo } from './_shared.js';
import { CAPTION_PNG_B64 } from './_signcaption.js';
import { SITE } from './_site.js';

export const SIGN_KEY = 'sign_requests', SIGN_MAX = 50, SIGN_TTL_MS = 24 * 3600e3;
// The signature image: the bucket "backups" is read only with the service key (and by admin managers in
// the app, migrations/2026-09-21_storage_backups_scope.sql); the nightly copy to OneDrive skips folders.
export const SIGN_BUCKET = 'backups', SIGN_OBJ = 'owner-signature/sig.png';
export const SIGN_PDF_MAX = 20 * 1024 * 1024;
export const SIGN_CHOICES = ['\u05d1\u05e6\u05e2', '\u05dc\u05d0'];
export const SIGN_SUFFIX = ' - \u05d7\u05ea\u05d5\u05dd';
export const SIGN_ID_RE = /^s[a-z0-9]{6,20}$/;
// 24/11/2026 (Michael: "when I ask it to sign in my name, sign, fill in every detail, and put it as a reply to the mail
// that came with the certificate, saying 'signed and filled in'"): an offer for ONE file may carry the original mail
// (its Outlook id, the sender's address and the subject). After Michael's own approval and a good signature, the server
// makes a reply draft in that thread with the signed copy attached (routine-db mail_draft, which only ever drafts).
export const SIGN_REPLY_TEXT = '\u05de\u05e6\u05d5\u05e8\u05e4\u05ea \u05d4\u05ea\u05e2\u05d5\u05d3\u05d4 \u05d7\u05ea\u05d5\u05de\u05d4 \u05d5\u05de\u05de\u05d5\u05dc\u05d0\u05ea \u05d1\u05db\u05dc \u05d4\u05e4\u05e8\u05d8\u05d9\u05dd.';
export const SIGN_REPLY_FIELDS = ['reply_to', 'reply_mail_to', 'reply_subject', 'reply_text'];
const REPLY_ID_RE = /^[A-Za-z0-9_=+\/-]{40,400}$/, REPLY_MAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
// { reply: null } when no reply_to; { reply: {id, to, subject, text} } or { error }. Pure.
export function signReplyCheck(b) {
  const has = SIGN_REPLY_FIELDS.some((k) => b && b[k] !== undefined && b[k] !== null && b[k] !== '');
  if (!has) return { reply: null };
  // control and direction characters are dropped from what goes into the draft (security review 24/11/2026)
  const clean = (v) => String(v || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  const id = String(b.reply_to || ''), to = String(b.reply_mail_to || '').trim(), subject = clean(b.reply_subject).replace(/\s+/g, ' ').trim();
  if (!REPLY_ID_RE.test(id)) return { error: 'reply_to: the Outlook id of the original mail (outlook_email_search "id")' };
  if (id.length % 4 === 1) return { error: 'reply_to: not a valid message id (a length of 1 mod 4 is impossible). Copy the id exactly, do not retype it' }; // 13/12/2026, as in mail_draft
  if (!REPLY_MAIL_RE.test(to)) return { error: 'reply_mail_to: one address, the sender of the original mail' };
  if (!subject || subject.length > 200) return { error: 'reply_subject 1-200 characters' };
  const text = b.reply_text === undefined || b.reply_text === null || b.reply_text === '' ? SIGN_REPLY_TEXT : clean(String(b.reply_text).replace(/\r\n/g, '\n')).trim();
  if (!text || text.length > 300) return { error: 'reply_text 1-300 characters' };
  return { reply: { id, to, subject: /^re:/i.test(subject) ? subject : 'RE: ' + subject, text } };
}

function readList(raw) {
  let list = [];
  try { list = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { list = []; }
  return Array.isArray(list) ? list : [];
}

// 17/12/2026: SHA-256 (hex) of the PDF bytes sent to Michael with the question; his yes signs only a file with the same bytes.
export const SIGN_SHA_RE = /^[0-9a-f]{64}$/;
export async function sha256Hex(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// signRun's options for a saved request: its hash when it has one, else none (an old request, before 17/12/2026). Pure.
export function signHashOpts(req) {
  return req && SIGN_SHA_RE.test(String(req.sha256 || '')) ? { sha256: req.sha256 } : undefined;
}

// A new request, or the open one for the same file (no second message for one file). Pure.
export function signAdd(raw, req, nowIso, rnd) {
  const list = readList(raw), now = Date.parse(nowIso);
  const open = list.find((x) => x && x.status === 'pending' && x.path === req.path && now - Date.parse(x.at) < SIGN_TTL_MS);
  if (open) return { id: open.id, created: false, list };
  const id = 's' + now.toString(36) + String(rnd || Math.random().toString(36).slice(2, 6)).replace(/[^a-z0-9]/g, '').slice(0, 4);
  const e = { id, at: nowIso, status: 'pending', agent: String(req.agent || ''), path: req.path, name: req.name, page: req.page || null, x: req.x === undefined ? null : req.x, y: req.y === undefined ? null : req.y, w: typeof req.w === 'number' ? req.w : null };
  if (req.reply) e.reply = req.reply;
  if (SIGN_SHA_RE.test(String(req.sha256 || ''))) e.sha256 = req.sha256; // 17/12/2026: the bytes Michael was sent
  return { id, created: true, list: list.concat([e]).slice(-SIGN_MAX) };
}

// Michael's answer to one request: yes = approved (the server then signs), no = cancelled. Only a pending
// request younger than SIGN_TTL_MS; anything else is an error and nothing is signed. Pure.
export function signTake(raw, id, yes, nowIso, wamid) {
  const list = readList(raw);
  const e = list.find((x) => x && x.id === id);
  if (!e) return { error: 'unknown', list };
  if (e.status !== 'pending') return { error: 'done', req: e, list };
  if (Date.parse(nowIso) - Date.parse(e.at) >= SIGN_TTL_MS) { e.status = 'expired'; e.done_at = nowIso; return { error: 'expired', req: e, list }; }
  e.status = yes ? 'approved' : 'cancelled'; e.done_at = nowIso; e.by = wamid || null;
  return { req: e, list };
}
export function signMark(raw, id, status, extra) {
  const list = readList(raw);
  const e = list.find((x) => x && x.id === id);
  if (e) Object.assign(e, { status }, extra || {});
  return list;
}

// Which request a WhatsApp message answers: the message it replies to (its log line carries "| ref sign:<id> |"),
// or, with no reply, the last message the assistant sent (wa_last_out ref). A reply to anything else is not
// about a signature. Pure.
export function signRefOf(about, prev) {
  const a = String(about || '');
  if (a) { const m = /\| ref sign:(s[a-z0-9]{6,20}) \|/.exec(a); return m ? m[1] : null; }
  const r = /^sign:(s[a-z0-9]{6,20})$/.exec(String((prev && prev.ref) || ''));
  return r ? r[1] : null;
}
// "1" / "\u05d1\u05e6\u05e2" (a tap or typed) = yes, "2" / "\u05dc\u05d0" = no, anything else = not an answer (goes to the assistant). Pure.
// 21/10/2026 (Michael: "no need for exact words for the approval"): a tap, "1" / "2", or a plain yes / no word,
// alone or with "1." / "2." before it. Anything longer or mixed goes to the assistant, so a question is never read
// as a yes. Pure.
const SIGN_YES_RE = /^(?:1\s*)?(?:\u05d1\u05e6\u05e2|\u05db\u05df|\u05de\u05d0\u05e9\u05e8|\u05de\u05d0\u05e9\u05e8\u05ea|\u05d0\u05e9\u05e8|\u05d0\u05d9\u05e9\u05d5\u05e8|\u05e1\u05d1\u05d1\u05d4|\u05d0\u05d5\u05e7\u05d9|\u05d0\u05d5\u05e7\u05d9\u05d9|\u05d1\u05e1\u05d3\u05e8|\u05d9\u05d0\u05dc\u05dc\u05d4|\u05d7\u05ea\u05d5\u05dd|\u05ea\u05d7\u05ea\u05d5\u05dd|ok|okay|yes|\ud83d\udc4d)(?:\s+(?:\u05d1\u05e6\u05e2|\u05db\u05df|\u05de\u05d0\u05e9\u05e8|\u05de\u05d0\u05e9\u05e8\u05ea|\u05d0\u05e9\u05e8|\u05d0\u05d9\u05e9\u05d5\u05e8|\u05e1\u05d1\u05d1\u05d4|\u05d0\u05d5\u05e7\u05d9|\u05d1\u05e1\u05d3\u05e8|\u05d9\u05d0\u05dc\u05dc\u05d4|\u05d7\u05ea\u05d5\u05dd|\u05ea\u05d7\u05ea\u05d5\u05dd|ok|okay|yes|\ud83d\udc4d))?$/i;
const SIGN_NO_RE = /^(?:2\s*)?(?:\u05dc\u05d0|\u05d1\u05d8\u05dc|\u05d1\u05d9\u05d8\u05d5\u05dc|\u05e2\u05d6\u05d5\u05d1|\u05d0\u05dc \u05ea\u05d7\u05ea\u05d5\u05dd|no)$/i;
export function signAnswer(m) {
  const raw = String((m && m.text) || '').trim().replace(/[.!,]/g, ' ').replace(/\s+/g, ' ').trim();
  const c = m && m.choice !== undefined && m.choice !== null ? String(m.choice) : '';
  if (c === '1' || raw === '1' || SIGN_YES_RE.test(raw)) return true;
  if (c === '2' || raw === '2' || SIGN_NO_RE.test(raw)) return false;
  return null;
}

export function signedName(name) { return String(name).replace(/\.pdf$/i, '') + SIGN_SUFFIX + '.pdf'; }
// Where it goes, in words. spot = { page } when the document's signature line was found (signPlace).
export function signAskText(name, folder, spot) {
  const where = spot && spot.permit ? '\u05d1\u05e2\u05de\u05d5\u05d3 2, \u05d1\u05e9\u05d5\u05e8\u05ea \u05d0\u05d9\u05e9\u05d5\u05e8 \u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea (\u05dc\u05e4\u05d9 \u05ea\u05d1\u05e0\u05d9\u05ea \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4)'
    : spot && spot.set ? '\u05d1\u05e2\u05de\u05d5\u05d3 ' + spot.page + ', \u05d1\u05de\u05e7\u05d5\u05dd \u05e9\u05d0\u05d9\u05e9\u05e8\u05ea'
    : spot && spot.page ? '\u05e2\u05dc \u05e9\u05d5\u05e8\u05ea \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05e2\u05de\u05d5\u05d3 ' + spot.page
    : '\u05d1\u05e2\u05de\u05d5\u05d3 \u05d4\u05d0\u05d7\u05e8\u05d5\u05df \u05dc\u05de\u05d8\u05d4 \u05de\u05d9\u05de\u05d9\u05df (\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05de\u05e7\u05d5\u05dd \u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05de\u05e1\u05de\u05da)';
  return '\u05dc\u05d7\u05ea\u05d5\u05dd \u05d1\u05e9\u05de\u05da \u05e2\u05dc ' + name + '?\n(' + folder + ')\n'
    + '\u05d4\u05d7\u05ea\u05d9\u05de\u05d4, "' + SITE.company + '" \u05d5\u05d4\u05ea\u05d0\u05e8\u05d9\u05da, ' + where + '. \u05e0\u05e9\u05de\u05e8 \u05db\u05e7\u05d5\u05d1\u05e5 \u05d7\u05d3\u05e9 \u05d1\u05e9\u05dd "' + signedName(name) + '", \u05d4\u05de\u05e7\u05d5\u05e8 \u05dc\u05d0 \u05de\u05e9\u05ea\u05e0\u05d4. \u05d4\u05d1\u05e7\u05e9\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3 24 \u05e9\u05e2\u05d5\u05ea.'
    // 02/11/2026: a typed yes alone no longer signs, so the question says how
    + '\n\u05dc\u05d0\u05d9\u05e9\u05d5\u05e8: \u05dc\u05d7\u05d9\u05e6\u05d4 \u05e2\u05dc "\u05d1\u05e6\u05e2" \u05d0\u05d5 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05dc\u05d4\u05d5\u05d3\u05e2\u05d4 \u05d4\u05d6\u05d5.';
}
// The signature's place from the label findSignSpot found ({page, x, y, text}): a line in the same string
// ("____ :\u05d7\u05ea\u05d9\u05de\u05d4") = on the line, from its left end; a label alone = left of it (Hebrew forms put the line
// before the label). x / y = the signature's bottom left, as stampPdf takes them. Pure.
export function signPlace(spot) {
  if (!spot || !spot.page) return null;
  const text = String(spot.text || ''), size = spot.size > 2 && spot.size < 40 ? spot.size : 12;
  const m = /_{3,}/.exec(text);
  // An underscore is about half the font size wide; the line's width from their count. A line first in the string
  // (the visual order of a Hebrew form) starts at x; after the label, it starts past the label's letters.
  if (m) {
    const lineX = spot.x + (m.index ? m.index * size * 0.55 : 0), lineW = m[0].length * size * 0.5;
    const w = Math.max(70, Math.min(SIG_W, lineW - 4));
    return { page: spot.page, x: Math.round(lineX + (lineW - w) / 2), y: Math.round(spot.y - 2), w: Math.round(w) };
  }
  return { page: spot.page, x: Math.round(Math.max(MARGIN / 2, spot.x - 6 - SIG_W)), y: Math.round(spot.y - 2) };
}
export function ilDate(nowMs) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(nowMs));
  return p; // en-GB gives DD/MM/YYYY
}

const b64bytes = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
// Sizes in PDF points (1/72 inch): a signature 150 wide, the caption 80 wide under it, the date under that.
export const SIG_W = 150, CAP_W = 80, DATE_SIZE = 10, MARGIN = 36;

// The signature, the caption and the date on one page (default: the last page, bottom right). Returns new
// bytes; the input is not changed. page is 1-based; x, y (points from the bottom left) move the signature.
export async function stampPdf(pdfBytes, sigBytes, dateText, opts) {
  const o = opts || {};
  const doc = await PDFDocument.load(pdfBytes);
  const pages = doc.getPages();
  if (!pages.length) throw new Error('no pages');
  const pg = pages[o.page ? Math.min(pages.length, Math.max(1, o.page)) - 1 : pages.length - 1];
  const { width } = pg.getSize();
  const sig = isPng(sigBytes) ? await doc.embedPng(sigBytes) : isJpg(sigBytes) ? await doc.embedJpg(sigBytes) : null;
  if (!sig) throw new Error('signature is not png or jpg');
  const cap = await doc.embedPng(b64bytes(CAPTION_PNG_B64));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let W = typeof o.w === 'number' && o.w >= 40 && o.w <= SIG_W ? o.w : SIG_W;
  // o.maxH (the signed permit, 05/11/2026): a line of a form has room for a short signature only; narrower so it is no taller.
  if (typeof o.maxH === 'number' && o.maxH > 0 && sig.height * W / sig.width > o.maxH) W = Math.max(20, o.maxH * sig.width / sig.height);
  const sh = sig.height * W / sig.width, ch = cap.height * CAP_W / cap.width;
  // o.right (the signed permit, 05/11/2026): the signature's right edge, so it ends just before the word "\u05d7\u05ea\u05d9\u05de\u05d4" whatever its width
  const right = typeof o.right === 'number' ? o.right : (typeof o.x === 'number' ? o.x : width - MARGIN - W) + W;
  const y = typeof o.y === 'number' ? o.y : MARGIN + DATE_SIZE + 4 + ch + 2;
  pg.drawImage(sig, { x: right - W, y, width: W, height: sh });
  // o.bare: the signature only; the form's own line already carries the name and the date (no stamp, no date below it)
  if (o.bare) return doc.save();
  pg.drawImage(cap, { x: right - CAP_W, y: y - ch - 2, width: CAP_W, height: ch });
  const dw = font.widthOfTextAtSize(dateText, DATE_SIZE);
  pg.drawText(dateText, { x: right - dw, y: y - ch - 2 - DATE_SIZE - 2, size: DATE_SIZE, font, color: rgb(0.1, 0.1, 0.1) });
  return doc.save();
}

// The signing itself, after Michael's yes: read, stamp, save beside, never replace. req.path is the full
// Graph path under the drive root (checked when the request was made, routine-db signRequestCheck).
// Returns {ok, name, webUrl} or {ok:false, error}.
// opts.sha256 (26/11/2026, security review of sign_now with media_id): the hex SHA-256 the bytes read here must have, so a file
// swapped at the same path after the server compared it with the WhatsApp file is not signed.
export async function signRun(env, sbUrl, token, req, nowMs, opts) {
  const G = 'https://graph.microsoft.com/v1.0/me/drive/root:/';
  const enc = (p) => String(p).split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const gh = { Authorization: 'Bearer ' + token };
  const dir = req.path.split('/').slice(0, -1).join('/');
  // 22/10/2026 (Michael asked to sign again in the right place, and the signed copy already existed): a second signing
  // gets "- חתום (2).pdf", up to (5); the earlier copy stays as it was, never overwritten.
  let out = null;
  for (let n = 1; n <= 5 && !out; n++) {
    const name = n === 1 ? signedName(req.name) : signedName(req.name).replace(/\.pdf$/i, ' (' + n + ').pdf');
    const taken = await fetch(G + enc(dir + '/' + name) + '?select=id', { headers: gh, signal: tmo(GRAPH_MS) });
    if (taken.status === 404) out = name;
    else if (!taken.ok) return { ok: false, error: 'name check ' + taken.status };
  }
  if (!out) return { ok: false, error: 'signed file exists' };
  const src = await fetch(G + enc(req.path) + ':/content', { headers: gh, signal: tmo(FILE_MS) });
  if (!src.ok) return { ok: false, error: 'read ' + src.status };
  const pdf = new Uint8Array(await src.arrayBuffer());
  if (!pdf.length || pdf.length > SIGN_PDF_MAX) return { ok: false, error: 'size' };
  if (String.fromCharCode(...pdf.slice(0, 5)) !== '%PDF-') return { ok: false, error: 'not a pdf' };
  if (opts && opts.sha256 !== undefined) {
    const hx = await sha256Hex(pdf);
    if (hx !== opts.sha256) return { ok: false, error: 'file changed since it was checked' };
  }
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  const s = await fetch(sbUrl + '/storage/v1/object/' + SIGN_BUCKET + '/' + SIGN_OBJ, { headers: { apikey: k, Authorization: 'Bearer ' + k }, signal: tmo(SB_MS) });
  if (!s.ok) return { ok: false, error: s.status === 400 || s.status === 404 ? 'no signature image' : 'signature ' + s.status };
  const sig = new Uint8Array(await s.arrayBuffer());
  let signed;
  try { signed = await stampPdf(pdf, sig, ilDate(nowMs), { page: req.page, x: req.x, y: req.y, w: req.w }); } catch (e) { return { ok: false, error: 'stamp: ' + String(e && e.message || e).slice(0, 120) }; }
  const up = await fetch(G + enc(dir + '/' + out) + ':/content?@microsoft.graph.conflictBehavior=fail', { method: 'PUT', headers: { ...gh, 'Content-Type': 'application/pdf' }, body: signed, signal: tmo(FILE_MS) });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok) return { ok: false, error: 'put ' + up.status };
  return { ok: true, name: out, webUrl: uj.webUrl || null, size: uj.size || null, bytes: signed };
}

// What Michael reads back. Keyboard characters only.
// 17/12/2026: Hebrew, keyboard characters only: "the file was replaced since I sent it to you, nothing was signed, ask again and I will send the new one"
const SIGN_CHANGED_WHY = '\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d4\u05d5\u05d7\u05dc\u05e3 \u05de\u05d0\u05d6 \u05e9\u05e9\u05dc\u05d7\u05ea\u05d9 \u05dc\u05da, \u05dc\u05d0 \u05d7\u05ea\u05de\u05ea\u05d9 \u05d0\u05d5\u05ea\u05d5. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e9\u05d5\u05d1 \u05d5\u05d0\u05e9\u05dc\u05d7 \u05d0\u05ea \u05d4\u05d2\u05e8\u05e1\u05d4 \u05d4\u05d7\u05d3\u05e9\u05d4';
export function signDoneText(r, req) {
  if (r.ok) return '\u05e0\u05d7\u05ea\u05dd: ' + r.name + ' (\u05d1\u05d0\u05d5\u05ea\u05d4 \u05ea\u05d9\u05e7\u05d9\u05d9\u05d4, \u05d4\u05de\u05e7\u05d5\u05e8 \u05dc\u05d0 \u05d4\u05e9\u05ea\u05e0\u05d4).';
  const why = { 'signed file exists': '\u05db\u05d1\u05e8 \u05d9\u05e9 \u05e7\u05d5\u05d1\u05e5 \u05d7\u05ea\u05d5\u05dd \u05d1\u05e9\u05dd \u05d4\u05d6\u05d4', 'no signature image': '\u05ea\u05de\u05d5\u05e0\u05ea \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4 \u05d1\u05e9\u05e8\u05ea', 'not a pdf': '\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d0\u05d9\u05e0\u05d5 PDF', size: '\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9', 'file changed since it was checked': SIGN_CHANGED_WHY }[r.error] || r.error;
  return '\u05dc\u05d0 \u05e0\u05d7\u05ea\u05dd: ' + (req ? req.name : '') + '. ' + why + '.';
}
export const SIGN_CANCEL_TEXT = '\u05d1\u05d5\u05d8\u05dc, \u05dc\u05d0 \u05e0\u05d7\u05ea\u05dd.';
export const SIGN_EXPIRED_TEXT = '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d4 \u05e4\u05d2\u05d4 (\u05e2\u05d1\u05e8\u05d5 24 \u05e9\u05e2\u05d5\u05ea). \u05dc\u05d0 \u05e0\u05d7\u05ea\u05dd. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e9\u05d5\u05d1.';
export const SIGN_DONE_TEXT = '\u05db\u05d1\u05e8 \u05e2\u05e0\u05d9\u05ea\u05d9 \u05e2\u05dc \u05d4\u05d1\u05e7\u05e9\u05d4 \u05d4\u05d6\u05d5, \u05dc\u05d0 \u05d7\u05ea\u05de\u05ea\u05d9 \u05e9\u05d5\u05d1.';

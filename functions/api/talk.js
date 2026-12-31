// Cloudflare Pages Function: the weekly safety talk, read and signed by each
// worker (stage 2, 03/10/2026).
//
// Michael, 03/10/2026: every worker reads the weekly talk and signs at the end,
// instead of one group signature through Vitre. Workers have no account.
// Identity: "name from the list + finger signature". Device: a personal phone
// and a shared tablet. So this is a link, not a login:
//
//   POST JSON {op:'link', id}   manager/admin only (bearer token): returns a
//                               signed link to one published talk, valid 14 days
//   GET  ?k=<token>             a light page served from here (not index.html,
//                               1.4MB, which a cheap phone on site loads slowly):
//                               the talk, a name list, a finger-signature box
//   POST form                   saves the signature PNG to Storage and one row
//                               in toolbox_reads (service key)
//
// Why a server page and not an anonymous session (DECISIONS 03/10/2026): the
// database gets no new anonymous door. The link holder can do exactly two
// things, read one published talk and sign it once per worker; the unique
// index toolbox_reads(talk_id, emp_id) refuses a second signature, so a leaked
// link writes at most one row per worker. The link shows the names of the
// workers (Michael's choice: a name from a list); it shows no phone and no id
// number. Choosing a name that already signed answers "already signed": that
// tells the link holder about one worker, and asking costs a signature in that
// worker's name when they had not signed (checker, 03/10/2026; accepted).
// Not in MACHINE_PATHS: a person opens it, so the Israel-only rule applies.
import { defaultAllowedOrigins, corsHeaders, jsonResp, isAllowedCaller, requireRole, ipBucket, sbFrom, SITE, SB_LIVE, sbKey, sbHdr, sbKeyH } from '../_shared.js';
import { makeLinkToken, readLinkToken } from '../_closelink.js';
import { goUrl } from '../_golink.js';
import { sendFailLine } from '../_sendfail.js';
import { hebrewName, hebrewText, heName, heText, plainQuotes } from '../_ai.js';
import { accessToken, putFile, sendMailTo, trashFile } from '../_onedrive.js';
import { LOGO_JPG } from '../_logo.js';
import { ownerWa, sendToOwner, ownerWindowOpen, keyboardText, waOneLine, TALK_SIGNED_REF } from '../_wa.js';
import { stateCas } from '../_cas.js';
import { talkVidLink } from '../_talkvid.js';
import { indArriveQueue, indArrivalStep } from '../_indarrive.js';
import { agentEntry, trimLog } from './routine-db.js';
import { makeEditToken, readEditToken, editUrl, EDIT_MAX, diffRow, editEntry, asSigned, correctionHtml, updateMailHtml, editLinkHtml, editFormHtml } from '../_indedit.js';
import { readRecipients } from './hazard-report.js';
import { REPORT_DEPTS, storagePath } from './hazard-file.js';
import { KIND_CTR, CTR_STATE, CTR_OK, CTR_INSTR, instrText, isInstrMissing, ctrFolder, safeName, CTR_HGT_JOB, CTR_HGT_FILE, validUntil } from '../_ctr.js';

let SB = SB_LIVE; // set from env in onRequest (sbFrom)
// Every call from this file has a time limit (15/10/2026, review of the outside pages): a slow
// database left the "saving" button spinning until Cloudflare gave up (~100s, error 524). Now the
// person gets our error page within FETCH_MS, and the draft in the phone keeps what they typed.
export const FETCH_MS = 20000;
const fetch = (u, o) => globalThis.fetch(u, o && o.signal ? o : { ...(o || {}), signal: AbortSignal.timeout(FETCH_MS) });
const APP_URL = SITE.appUrl;
export const BUCKET = 'incidents-photos';
const PREFIX = 'talk-link:v1:';
export const TALK_TTL_DAYS = 14;
// Group mode (05/10/2026, Michael: "approve"): the trainer opens the talk on their own phone
// and passes it from hand to hand, after a face-to-face briefing. The amended training
// regulations (in force 16/10/2026) make face-to-face the default and online the exception,
// so each signature records which it was (toolbox_reads.mode). A group link is made by a
// signed-in manager for the phone in their hand: its own prefix, one day, and only there
// the list marks who already signed (a shared link does not show that).
const GROUP_PREFIX = 'talk-group:v1:';
export const GROUP_TTL_DAYS = 1;
// The trainer's closing declaration (regulations: a signed declaration of the trainer). Hebrew only:
// the trainer is the manager.
export const TR_DECL = '\u05d0\u05e0\u05d9 \u05de\u05e6\u05d4\u05d9\u05e8/\u05d4 \u05e9\u05d4\u05e2\u05d1\u05e8\u05ea\u05d9 \u05d0\u05ea \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05d6\u05d5 \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05d7\u05ea\u05de\u05d5 \u05e2\u05dc\u05d9\u05d4, \u05e4\u05e0\u05d9\u05dd \u05d0\u05dc \u05e4\u05e0\u05d9\u05dd, \u05d1\u05e9\u05e4\u05d4 \u05e9\u05d4\u05dd \u05de\u05d1\u05d9\u05e0\u05d9\u05dd.';
const S_PUB = '\u05e4\u05d5\u05e8\u05e1\u05de\u05d4';
const MAX_SIG = 300 * 1024;
// Documents photographed at the induction (13/10/2026, Michael: "a place to photograph the documents
// for a new worker, it can be several"; in the questionnaire: "embedded in the PDF", "free photos").
// The phone shrinks each photo to a JPEG first (1400px, quality 0.7, a few hundred KB). They go inside the
// signed form in OneDrive and its mail, never in the database. Until the form is filed and mailed they are
// also kept in the private bucket (15/10/2026, Michael: "\u05d1\u05e6\u05e2: \u05d2\u05dd \u05d1-Storage \u05d4\u05e4\u05e8\u05d8\u05d9 \u05e2\u05d3 \u05e9\u05ea\u05d5\u05d9\u05e7"): a failed filing
// no longer loses them, and the manager sends the form again from "who signed" (op refile).
export const MAX_DOCS = 8, MAX_DOC = 900 * 1024, MAX_DOCS_TOTAL = 4 * 1024 * 1024, MAIL_ATTACH_MAX = 3 * 1024 * 1024;
// The page keeps under the server's limits (15/10/2026, A2: a photo over 900KB, or past 4MB in all, was
// dropped by the server without a word): each photo shrunk until it is at most DOC_PAGE_MAX, and a photo
// that would pass DOCS_PAGE_TOTAL is refused on the phone with a message.
export const DOC_PAGE_MAX = 600 * 1024, DOCS_PAGE_TOTAL = Math.round(3.8 * 1024 * 1024);
export function docsOf(list) {
  const out = []; let total = 0;
  for (const v of (list || [])) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(v || ''));
    if (!m) continue;
    const n = Math.floor(m[1].length * 3 / 4);
    if (n < 2048 || n > MAX_DOC || total + n > MAX_DOCS_TOTAL || out.length >= MAX_DOCS) continue;
    total += n; out.push(m[1]);
  }
  return out;
}
// Where the photos wait until the form is filed: the private bucket (incidents-photos is public), one folder
// per signature. Uploaded in parallel during the worker's request, each with its own time limit.
export const DOCS_BUCKET = 'backups', DOCS_DIR = 'induction-docs/', DOC_KEEP_MS = 10000;
export const DOCS_KEPT_NOTE = '\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e9\u05de\u05d5\u05e8\u05d9\u05dd \u05d1\u05de\u05e2\u05e8\u05db\u05ea \u05dc\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d7\u05d5\u05d6\u05e8\u05ea';
const MIN_SIG = 400;
// A worker not on the list (03/10/2026, Michael: "not always everyone is on the
// list"): an ID or passport number and a typed name, kept as emp_id
// "x:<number>:<name as typed>" (the original) and as emp_name in Hebrew letters
// (the documentation is Hebrew). The number is who it is: the same number signs
// once per talk, whatever the spelling of the name (Michael, 03/10/2026: "ID missing"). The link holder can add made-up
// names: at most MAX_OUT per talk (Michael accepted, 03/10/2026).
export const OTHER = '__other';
export const MAX_OUT = 100;
// 5 to 12 letters and digits: an Israeli ID, or a passport.
// Arabic-Indic digits (U+0660-0669, and the Persian U+06F0-06F9) typed on an Arabic keyboard are 0-9
// (15/10/2026, B5): an ID, a phone or a worker number in them was refused or emptied.
export const latinDigits = (v) => String(v == null ? '' : v).replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0));
export const idOf = (v) => { const s = latinDigits(v).replace(/[\s.-]/g, '').toUpperCase(); return /^[A-Z0-9]{5,12}$/.test(s) ? s : null; };
// The same person whatever the leading zeros (15/10/2026, A7): "012345678" on the card is "12345678" typed.
// Only for comparing; the number is kept as typed.
export const idCmp = (v) => { const s = idOf(v); return s && /^\d+$/.test(s) ? s.replace(/^0+/, '') : s; };
const oneLine = (v) => String(v || '').replace(/\s+/g, ' ').trim().substring(0, 60);

// Stage 3 (03/10/2026, Michael: "\u05e2\u05d1\u05e8\u05d9\u05ea, \u05e2\u05e8\u05d1\u05d9\u05ea, \u05e8\u05d5\u05e1\u05d9\u05ea, \u05d0\u05de\u05d4\u05e8\u05d9\u05ea/\u05d0\u05d7\u05e8"). The talk
// text comes translated from the manager's screen (body_ar / body_ru / body_am,
// first line = the title); these are the words of the page around it.
// Written by Claude, not by a native speaker: worth one look by a worker who
// reads each language (STATUS).
export const LANGS = {
  he: { name: '\u05e2\u05d1\u05e8\u05d9\u05ea', dir: 'rtl',
    errOkT: '\u05d7\u05e1\u05e8 \u05d0\u05d9\u05e9\u05d5\u05e8', errQuiz: '\u05e6\u05e8\u05d9\u05da \u05dc\u05e2\u05e0\u05d5\u05ea \u05e2\u05dc \u05db\u05dc \u05e9\u05d0\u05dc\u05d5\u05ea \u05d4\u05d4\u05d1\u05e0\u05d4, \u05d5\u05dc\u05dc\u05d7\u05d5\u05e5 \u05e9\u05d5\u05d1 \u05e2\u05dc \u05db\u05e4\u05ea\u05d5\u05e8 \u05d4\u05d7\u05ea\u05d9\u05de\u05d4.', errOk: '\u05e6\u05e8\u05d9\u05da \u05dc\u05e1\u05de\u05df \u05d0\u05ea \u05d4\u05d4\u05e6\u05d4\u05e8\u05d4 \u05e9\u05e7\u05d9\u05d1\u05dc\u05ea \u05d0\u05ea \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d5\u05d4\u05d1\u05e0\u05ea \u05d0\u05d5\u05ea\u05d4.', errNameT: '\u05d7\u05e1\u05e8 \u05e9\u05dd', errName: '\u05d1\u05d7\u05e8 \u05d0\u05ea \u05d4\u05e9\u05dd \u05e9\u05dc\u05da \u05de\u05d4\u05e8\u05e9\u05d9\u05de\u05d4.', errSigT: '\u05d7\u05e1\u05e8\u05d4 \u05d7\u05ea\u05d9\u05de\u05d4', errSig: '\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e7\u05dc\u05d8\u05d4. \u05d7\u05ea\u05d5\u05dd \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05ea\u05d5\u05da \u05d4\u05de\u05e1\u05d2\u05e8\u05ea \u05d5\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1.', errSaveT: '\u05d4\u05e9\u05de\u05d9\u05e8\u05d4 \u05e0\u05db\u05e9\u05dc\u05d4', errSave: '\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.',
    title: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea', file: '\u05e4\u05ea\u05d7 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d4\u05de\u05e6\u05d5\u05e8\u05e3', you: '\u05d4\u05e9\u05dd \u05e9\u05dc\u05da', pick: '\u05d1\u05d7\u05e8 \u05de\u05d4\u05e8\u05e9\u05d9\u05de\u05d4',
    ok: '\u05d0\u05e0\u05d9 \u05de\u05d0\u05e9\u05e8/\u05ea \u05e9\u05e7\u05d9\u05d1\u05dc\u05ea\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4 \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05e0\u05d5\u05e9\u05d0 \u05d6\u05d4, \u05d4\u05d1\u05e0\u05ea\u05d9 \u05d0\u05d5\u05ea\u05df \u05d5\u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9\u05d4\u05df.', sig: '\u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05d0\u05e6\u05d1\u05e2', clear: '\u05e0\u05e7\u05d4 \u05d7\u05ea\u05d9\u05de\u05d4', send: '\u05d7\u05ea\u05d5\u05dd \u05d5\u05e9\u05dc\u05d7', saving: '\u05e9\u05d5\u05de\u05e8...',
    noName: '\u05d1\u05d7\u05e8 \u05d0\u05ea \u05d4\u05e9\u05dd \u05e9\u05dc\u05da \u05de\u05d4\u05e8\u05e9\u05d9\u05de\u05d4', noSig: '\u05d7\u05e1\u05e8\u05d4 \u05d7\u05ea\u05d9\u05de\u05d4. \u05d7\u05ea\u05d5\u05dd \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05ea\u05d5\u05da \u05d4\u05de\u05e1\u05d2\u05e8\u05ea', auto: '',
    fillAll: '\u05d7\u05e1\u05e8 \u05e9\u05d3\u05d4 \u05d7\u05d5\u05d1\u05d4. \u05de\u05dc\u05d0\u05d5 \u05d0\u05ea \u05d4\u05e9\u05d3\u05d4 \u05d4\u05de\u05e1\u05d5\u05de\u05df \u05d1\u05d0\u05d3\u05d5\u05dd \u05d5\u05dc\u05d7\u05e6\u05d5 \u05e9\u05d5\u05d1.',
    thanks: '\u05ea\u05d5\u05d3\u05d4', saved: '\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e0\u05e9\u05de\u05e8\u05d4.', next: '\u05e2\u05d5\u05d1\u05d3 \u05d4\u05d1\u05d0 \u05d7\u05d5\u05ea\u05dd', already: '\u05db\u05d1\u05e8 \u05d7\u05ea\u05de\u05ea \u05e2\u05dc \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05d6\u05d5. \u05d0\u05d9\u05df \u05e6\u05d5\u05e8\u05da \u05dc\u05d7\u05ea\u05d5\u05dd \u05e9\u05d5\u05d1.', back: '\u05d7\u05d6\u05e8\u05d4 \u05dc\u05d4\u05d3\u05e8\u05db\u05d4',
    errT: '\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05e4\u05ea\u05d5\u05d7', expired: '\u05ea\u05d5\u05e7\u05e3 \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', badLink: '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df. \u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', closed: '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05d6\u05d5 \u05e0\u05e1\u05d2\u05e8\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d5\u05ea. \u05dc\u05e9\u05d0\u05dc\u05d5\u05ea: \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', unpub: '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05d6\u05d5 \u05dc\u05d0 \u05e4\u05d5\u05e8\u05e1\u05de\u05d4 \u05d0\u05d5 \u05d4\u05d5\u05e1\u05e8\u05d4.',
    other: '\u05d0\u05e0\u05d9 \u05dc\u05d0 \u05d1\u05e8\u05e9\u05d9\u05de\u05d4', oname: '\u05e9\u05dd \u05de\u05dc\u05d0', ocomp: '\u05d7\u05d1\u05e8\u05d4 \u05d0\u05d5 \u05de\u05d7\u05dc\u05e7\u05d4 (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)', oNeed: '\u05db\u05ea\u05d5\u05d1 \u05d0\u05ea \u05d4\u05e9\u05dd \u05d4\u05de\u05dc\u05d0 \u05e9\u05dc\u05da', errHe: '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05e0\u05d5 \u05dc\u05e8\u05e9\u05d5\u05dd \u05d0\u05ea \u05d4\u05e9\u05dd. \u05db\u05ea\u05d5\u05d1 \u05d0\u05d5\u05ea\u05d5 \u05d1\u05d0\u05d5\u05ea\u05d9\u05d5\u05ea \u05e2\u05d1\u05e8\u05d9\u05d5\u05ea \u05d0\u05d5 \u05d1\u05e7\u05e9 \u05e2\u05d6\u05e8\u05d4 \u05de\u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05e8.', heOnly: '\u05d0\u05ea \u05d4\u05e9\u05dd \u05db\u05d5\u05ea\u05d1\u05d9\u05dd \u05d1\u05d0\u05d5\u05ea\u05d9\u05d5\u05ea \u05e2\u05d1\u05e8\u05d9\u05d5\u05ea \u05d1\u05dc\u05d1\u05d3.', heEn: '\u05d0\u05ea \u05d4\u05e9\u05dd \u05db\u05d5\u05ea\u05d1\u05d9\u05dd \u05d1\u05d0\u05d5\u05ea\u05d9\u05d5\u05ea \u05e2\u05d1\u05e8\u05d9\u05d5\u05ea \u05d0\u05d5 \u05d0\u05e0\u05d2\u05dc\u05d9\u05d5\u05ea.', full: '\u05d4\u05d2\u05e2\u05e0\u05d5 \u05dc\u05de\u05e1\u05e4\u05e8 \u05d4\u05de\u05e8\u05d1\u05d9 \u05e9\u05dc \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05de\u05d7\u05d5\u05e5 \u05dc\u05e8\u05e9\u05d9\u05de\u05d4. \u05e4\u05e0\u05d4 \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', oid: '\u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea \u05d0\u05d5 \u05d3\u05e8\u05db\u05d5\u05df', oIdNeed: '\u05db\u05ea\u05d5\u05d1 \u05de\u05e1\u05e4\u05e8 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea \u05d0\u05d5 \u05d3\u05e8\u05db\u05d5\u05df', idMismatch: '\u05de\u05e1\u05e4\u05e8 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05d6\u05d4\u05d5\u05ea \u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd \u05d0\u05ea \u05d4\u05e8\u05e9\u05d5\u05dd \u05d0\u05e6\u05dc\u05e0\u05d5. \u05d1\u05d3\u05d5\u05e7 \u05d0\u05ea \u05d4\u05de\u05e1\u05e4\u05e8 \u05d0\u05d5 \u05e4\u05e0\u05d4 \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', group: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05e4\u05e0\u05d9\u05dd \u05d0\u05dc \u05e4\u05e0\u05d9\u05dd', trainerL: '\u05de\u05d3\u05e8\u05d9\u05da', signedL: '\u05d7\u05ea\u05dd' },
  ar: { name: '\u0627\u0644\u0639\u0631\u0628\u064a\u0629', dir: 'rtl',
    errOkT: '\u064a\u0646\u0642\u0635 \u0627\u0644\u062a\u0623\u0643\u064a\u062f', errQuiz: '\u064a\u062c\u0628 \u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0639\u0644\u0649 \u0643\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0641\u0647\u0645 \u062b\u0645 \u0627\u0644\u0636\u063a\u0637 \u0639\u0644\u0649 \u0632\u0631 \u0627\u0644\u062a\u0648\u0642\u064a\u0639 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.', errOk: '\u064a\u062c\u0628 \u0648\u0636\u0639 \u0639\u0644\u0627\u0645\u0629 \u0639\u0644\u0649 \u0627\u0644\u062a\u0635\u0631\u064a\u062d \u0628\u0623\u0646\u0643 \u062a\u0644\u0642\u064a\u062a \u0627\u0644\u062a\u062f\u0631\u064a\u0628 \u0648\u0641\u0647\u0645\u062a\u0647.', errNameT: '\u064a\u0646\u0642\u0635 \u0627\u0644\u0627\u0633\u0645', errName: '\u0627\u062e\u062a\u0631 \u0627\u0633\u0645\u0643 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629.', errSigT: '\u064a\u0646\u0642\u0635 \u0627\u0644\u062a\u0648\u0642\u064a\u0639', errSig: '\u0644\u0645 \u064a\u0635\u0644 \u0627\u0644\u062a\u0648\u0642\u064a\u0639. \u0648\u0642\u0651\u0639 \u0628\u0625\u0635\u0628\u0639\u0643 \u062f\u0627\u062e\u0644 \u0627\u0644\u0625\u0637\u0627\u0631 \u0648\u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.', errSaveT: '\u0641\u0634\u0644 \u0627\u0644\u062d\u0641\u0638', errSave: '\u0644\u0645 \u064a\u062a\u0645 \u062d\u0641\u0638 \u0627\u0644\u062a\u0648\u0642\u064a\u0639. \u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649 \u0628\u0639\u062f \u062f\u0642\u064a\u0642\u0629.',
    title: '\u062a\u062f\u0631\u064a\u0628 \u0627\u0644\u0633\u0644\u0627\u0645\u0629 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064a', file: '\u0627\u0641\u062a\u062d \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0631\u0641\u0642', you: '\u0627\u0633\u0645\u0643', pick: '\u0627\u062e\u062a\u0631 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629',
    ok: '\u0623\u0624\u0643\u062f \u0623\u0646\u0646\u064a \u062a\u0644\u0642\u064a\u062a \u062a\u062f\u0631\u064a\u0628\u0627 \u0639\u0644\u0649 \u062a\u0639\u0644\u064a\u0645\u0627\u062a \u0627\u0644\u0633\u0644\u0627\u0645\u0629 \u0641\u064a \u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0636\u0648\u0639\u060c \u0648\u0641\u0647\u0645\u062a\u0647\u0627 \u0648\u0633\u0623\u0639\u0645\u0644 \u0628\u0645\u0648\u062c\u0628\u0647\u0627.', sig: '\u0627\u0644\u062a\u0648\u0642\u064a\u0639 \u0628\u0627\u0644\u0625\u0635\u0628\u0639', clear: '\u0627\u0645\u0633\u062d \u0627\u0644\u062a\u0648\u0642\u064a\u0639', send: '\u0648\u0642\u0651\u0639 \u0648\u0623\u0631\u0633\u0644', saving: '\u062c\u0627\u0631 \u0627\u0644\u062d\u0641\u0638...',
    noName: '\u0627\u062e\u062a\u0631 \u0627\u0633\u0645\u0643 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629', noSig: '\u0627\u0644\u062a\u0648\u0642\u064a\u0639 \u0646\u0627\u0642\u0635. \u0648\u0642\u0651\u0639 \u0628\u0625\u0635\u0628\u0639\u0643 \u062f\u0627\u062e\u0644 \u0627\u0644\u0625\u0637\u0627\u0631', auto: '\u062a\u0631\u062c\u0645\u0629 \u0622\u0644\u064a\u0629. \u0644\u0623\u064a \u0633\u0624\u0627\u0644 \u062a\u0648\u062c\u0651\u0647 \u0625\u0644\u0649 \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.',
    fillAll: '\u0647\u0646\u0627\u0643 \u062d\u0642\u0644 \u0646\u0627\u0642\u0635. \u0623\u0643\u0645\u0644\u0648\u0627 \u0627\u0644\u062d\u0642\u0644 \u0627\u0644\u0645\u062d\u062f\u062f \u0628\u0627\u0644\u0623\u062d\u0645\u0631 \u062b\u0645 \u0627\u0636\u063a\u0637\u0648\u0627 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.',
    thanks: '\u0634\u0643\u0631\u0627', saved: '\u062a\u0645 \u062d\u0641\u0638 \u0627\u0644\u062a\u0648\u0642\u064a\u0639.', next: '\u0627\u0644\u0639\u0627\u0645\u0644 \u0627\u0644\u062a\u0627\u0644\u064a \u064a\u0648\u0642\u0651\u0639', already: '\u0644\u0642\u062f \u0648\u0642\u0651\u0639\u062a \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062a\u062f\u0631\u064a\u0628 \u0645\u0646 \u0642\u0628\u0644. \u0644\u0627 \u062d\u0627\u062c\u0629 \u0644\u0644\u062a\u0648\u0642\u064a\u0639 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.', back: '\u0627\u0644\u0639\u0648\u062f\u0629 \u0625\u0644\u0649 \u0627\u0644\u062a\u062f\u0631\u064a\u0628',
    errT: '\u0644\u0627 \u064a\u0645\u0643\u0646 \u0627\u0644\u0641\u062a\u062d', expired: '\u0627\u0646\u062a\u0647\u062a \u0635\u0644\u0627\u062d\u064a\u0629 \u0627\u0644\u0631\u0627\u0628\u0637. \u0627\u0637\u0644\u0628 \u0631\u0627\u0628\u0637\u0627 \u062c\u062f\u064a\u062f\u0627 \u0645\u0646 \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.', badLink: '\u0627\u0644\u0631\u0627\u0628\u0637 \u063a\u064a\u0631 \u0635\u0627\u0644\u062d. \u0627\u0637\u0644\u0628 \u0631\u0627\u0628\u0637\u0627 \u062c\u062f\u064a\u062f\u0627 \u0645\u0646 \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.', closed: '\u062a\u0645 \u0625\u063a\u0644\u0627\u0642 \u0647\u0630\u0627 \u0627\u0644\u062a\u062f\u0631\u064a\u0628 \u0644\u0644\u062a\u0648\u0642\u064a\u0639. \u0644\u0644\u0627\u0633\u062a\u0641\u0633\u0627\u0631: \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.', unpub: '\u0647\u0630\u0627 \u0627\u0644\u062a\u062f\u0631\u064a\u0628 \u063a\u064a\u0631 \u0645\u0646\u0634\u0648\u0631 \u0623\u0648 \u062a\u0645\u062a \u0625\u0632\u0627\u0644\u062a\u0647.',
    other: '\u0627\u0633\u0645\u064a \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f \u0641\u064a \u0627\u0644\u0642\u0627\u0626\u0645\u0629', oname: '\u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644', ocomp: '\u0627\u0644\u0634\u0631\u0643\u0629 \u0623\u0648 \u0627\u0644\u0642\u0633\u0645 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)', oNeed: '\u0627\u0643\u062a\u0628 \u0627\u0633\u0645\u0643 \u0627\u0644\u0643\u0627\u0645\u0644', errHe: '\u0644\u0645 \u0646\u062a\u0645\u0643\u0646 \u0645\u0646 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0627\u0633\u0645. \u0627\u0643\u062a\u0628\u0647 \u0628\u0623\u062d\u0631\u0641 \u0639\u0628\u0631\u064a\u0629 \u0623\u0648 \u0627\u0637\u0644\u0628 \u0627\u0644\u0645\u0633\u0627\u0639\u062f\u0629 \u0645\u0646 \u0639\u0627\u0645\u0644 \u0622\u062e\u0631.', heOnly: '\u0627\u0643\u062a\u0628 \u0627\u0644\u0627\u0633\u0645 \u0628\u0623\u062d\u0631\u0641 \u0639\u0628\u0631\u064a\u0629 \u0641\u0642\u0637.', heEn: '\u0627\u0643\u062a\u0628 \u0627\u0644\u0627\u0633\u0645 \u0628\u0623\u062d\u0631\u0641 \u0639\u0628\u0631\u064a\u0629 \u0623\u0648 \u0625\u0646\u062c\u0644\u064a\u0632\u064a\u0629.', full: '\u062a\u0645 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0627\u0644\u062d\u062f \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0645\u0648\u0642\u0639\u064a\u0646 \u0645\u0646 \u062e\u0627\u0631\u062c \u0627\u0644\u0642\u0627\u0626\u0645\u0629. \u062a\u0648\u062c\u0647 \u0625\u0644\u0649 \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.', oid: '\u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064a\u0629 \u0623\u0648 \u062c\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631', oIdNeed: '\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064a\u0629 \u0623\u0648 \u062c\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631', idMismatch: '\u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064a\u0629 \u0644\u0627 \u064a\u0637\u0627\u0628\u0642 \u0627\u0644\u0645\u0633\u062c\u0644 \u0644\u062f\u064a\u0646\u0627. \u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u0631\u0642\u0645 \u0623\u0648 \u062a\u0648\u062c\u0647 \u0625\u0644\u0649 \u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0633\u0644\u0627\u0645\u0629.', group: '\u062a\u062f\u0631\u064a\u0628 \u0648\u062c\u0647\u0627\u064b \u0644\u0648\u062c\u0647', trainerL: '\u0627\u0644\u0645\u062f\u0631\u0628', signedL: '\u0648\u0642\u0651\u0639' },
  ru: { name: '\u0420\u0443\u0441\u0441\u043a\u0438\u0439', dir: 'ltr',
    errOkT: '\u041d\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f', errQuiz: '\u041e\u0442\u0432\u0435\u0442\u044c\u0442\u0435 \u043d\u0430 \u0432\u0441\u0435 \u0432\u043e\u043f\u0440\u043e\u0441\u044b \u0438 \u043d\u0430\u0436\u043c\u0438\u0442\u0435 \u043a\u043d\u043e\u043f\u043a\u0443 \u043f\u043e\u0434\u043f\u0438\u0441\u0438 \u0435\u0449\u0451 \u0440\u0430\u0437.', errOk: '\u041d\u0443\u0436\u043d\u043e \u043e\u0442\u043c\u0435\u0442\u0438\u0442\u044c \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u0435, \u0447\u0442\u043e \u0432\u044b \u043f\u0440\u043e\u0448\u043b\u0438 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u0438 \u043f\u043e\u043d\u044f\u043b\u0438 \u0435\u0433\u043e.', errNameT: '\u041d\u0435\u0442 \u0438\u043c\u0435\u043d\u0438', errName: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0432\u043e\u0451 \u0438\u043c\u044f \u0438\u0437 \u0441\u043f\u0438\u0441\u043a\u0430.', errSigT: '\u041d\u0435\u0442 \u043f\u043e\u0434\u043f\u0438\u0441\u0438', errSig: '\u041f\u043e\u0434\u043f\u0438\u0441\u044c \u043d\u0435 \u043f\u043e\u043b\u0443\u0447\u0435\u043d\u0430. \u0420\u0430\u0441\u043f\u0438\u0448\u0438\u0442\u0435\u0441\u044c \u043f\u0430\u043b\u044c\u0446\u0435\u043c \u0432\u043d\u0443\u0442\u0440\u0438 \u0440\u0430\u043c\u043a\u0438 \u0438 \u043f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0441\u043d\u043e\u0432\u0430.', errSaveT: '\u041e\u0448\u0438\u0431\u043a\u0430 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f', errSave: '\u041f\u043e\u0434\u043f\u0438\u0441\u044c \u043d\u0435 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0430. \u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0441\u043d\u043e\u0432\u0430 \u0447\u0435\u0440\u0435\u0437 \u043c\u0438\u043d\u0443\u0442\u0443.',
    title: '\u0415\u0436\u0435\u043d\u0435\u0434\u0435\u043b\u044c\u043d\u044b\u0439 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438', file: '\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u043d\u044b\u0439 \u0444\u0430\u0439\u043b', you: '\u0412\u0430\u0448\u0435 \u0438\u043c\u044f', pick: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437 \u0441\u043f\u0438\u0441\u043a\u0430',
    ok: '\u041f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0430\u044e, \u0447\u0442\u043e \u043f\u0440\u043e\u0448\u0451\u043b(\u043b\u0430) \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u043f\u043e \u043f\u0440\u0430\u0432\u0438\u043b\u0430\u043c \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438 \u043f\u043e \u044d\u0442\u043e\u0439 \u0442\u0435\u043c\u0435, \u043f\u043e\u043d\u044f\u043b(\u0430) \u0438\u0445 \u0438 \u0431\u0443\u0434\u0443 \u0438\u0445 \u0441\u043e\u0431\u043b\u044e\u0434\u0430\u0442\u044c.', sig: '\u041f\u043e\u0434\u043f\u0438\u0441\u044c \u043f\u0430\u043b\u044c\u0446\u0435\u043c', clear: '\u0421\u0442\u0435\u0440\u0435\u0442\u044c \u043f\u043e\u0434\u043f\u0438\u0441\u044c', send: '\u041f\u043e\u0434\u043f\u0438\u0441\u0430\u0442\u044c \u0438 \u043e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c', saving: '\u0421\u043e\u0445\u0440\u0430\u043d\u044f\u044e...',
    noName: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0432\u043e\u0451 \u0438\u043c\u044f \u0438\u0437 \u0441\u043f\u0438\u0441\u043a\u0430', noSig: '\u041d\u0435\u0442 \u043f\u043e\u0434\u043f\u0438\u0441\u0438. \u0420\u0430\u0441\u043f\u0438\u0448\u0438\u0442\u0435\u0441\u044c \u043f\u0430\u043b\u044c\u0446\u0435\u043c \u0432\u043d\u0443\u0442\u0440\u0438 \u0440\u0430\u043c\u043a\u0438', auto: '\u0410\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u0438\u0439 \u043f\u0435\u0440\u0435\u0432\u043e\u0434. \u0421 \u0432\u043e\u043f\u0440\u043e\u0441\u0430\u043c\u0438 \u043e\u0431\u0440\u0430\u0449\u0430\u0439\u0442\u0435\u0441\u044c \u043a \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u043c\u0443 \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.',
    fillAll: '\u041d\u0435 \u0437\u0430\u043f\u043e\u043b\u043d\u0435\u043d\u043e \u043e\u0431\u044f\u0437\u0430\u0442\u0435\u043b\u044c\u043d\u043e\u0435 \u043f\u043e\u043b\u0435. \u0417\u0430\u043f\u043e\u043b\u043d\u0438\u0442\u0435 \u043f\u043e\u043b\u0435, \u0432\u044b\u0434\u0435\u043b\u0435\u043d\u043d\u043e\u0435 \u043a\u0440\u0430\u0441\u043d\u044b\u043c, \u0438 \u043d\u0430\u0436\u043c\u0438\u0442\u0435 \u0441\u043d\u043e\u0432\u0430.',
    thanks: '\u0421\u043f\u0430\u0441\u0438\u0431\u043e', saved: '\u041f\u043e\u0434\u043f\u0438\u0441\u044c \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0430.', next: '\u0421\u043b\u0435\u0434\u0443\u044e\u0449\u0438\u0439 \u0440\u0430\u0431\u043e\u0442\u043d\u0438\u043a', already: '\u0412\u044b \u0443\u0436\u0435 \u043f\u043e\u0434\u043f\u0438\u0441\u0430\u043b\u0438 \u044d\u0442\u043e\u0442 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436. \u041f\u043e\u0434\u043f\u0438\u0441\u044b\u0432\u0430\u0442\u044c \u0441\u043d\u043e\u0432\u0430 \u043d\u0435 \u043d\u0443\u0436\u043d\u043e.', back: '\u0412\u0435\u0440\u043d\u0443\u0442\u044c\u0441\u044f \u043a \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436\u0443',
    errT: '\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u0442\u043a\u0440\u044b\u0442\u044c', expired: '\u0421\u0440\u043e\u043a \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044f \u0441\u0441\u044b\u043b\u043a\u0438 \u0438\u0441\u0442\u0451\u043a. \u041f\u043e\u043f\u0440\u043e\u0441\u0438\u0442\u0435 \u043d\u043e\u0432\u0443\u044e \u0441\u0441\u044b\u043b\u043a\u0443 \u0443 \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u0433\u043e \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.', badLink: '\u0421\u0441\u044b\u043b\u043a\u0430 \u043d\u0435\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043b\u044c\u043d\u0430. \u041f\u043e\u043f\u0440\u043e\u0441\u0438\u0442\u0435 \u043d\u043e\u0432\u0443\u044e \u0441\u0441\u044b\u043b\u043a\u0443 \u0443 \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u0433\u043e \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.', closed: '\u041f\u043e\u0434\u043f\u0438\u0441\u0438 \u043f\u043e \u044d\u0442\u043e\u043c\u0443 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436\u0443 \u0437\u0430\u043a\u0440\u044b\u0442\u044b. \u0412\u043e\u043f\u0440\u043e\u0441\u044b: \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u044b\u0439 \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.', unpub: '\u042d\u0442\u043e\u0442 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u043d\u0435 \u043e\u043f\u0443\u0431\u043b\u0438\u043a\u043e\u0432\u0430\u043d \u0438\u043b\u0438 \u0443\u0434\u0430\u043b\u0451\u043d.',
    other: '\u041c\u0435\u043d\u044f \u043d\u0435\u0442 \u0432 \u0441\u043f\u0438\u0441\u043a\u0435', oname: '\u041f\u043e\u043b\u043d\u043e\u0435 \u0438\u043c\u044f', ocomp: '\u041a\u043e\u043c\u043f\u0430\u043d\u0438\u044f \u0438\u043b\u0438 \u043e\u0442\u0434\u0435\u043b (\u0435\u0441\u043b\u0438 \u0435\u0441\u0442\u044c)', oNeed: '\u041d\u0430\u043f\u0438\u0448\u0438\u0442\u0435 \u0441\u0432\u043e\u0451 \u043f\u043e\u043b\u043d\u043e\u0435 \u0438\u043c\u044f', errHe: '\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u043f\u0438\u0441\u0430\u0442\u044c \u0438\u043c\u044f. \u041d\u0430\u043f\u0438\u0448\u0438\u0442\u0435 \u0435\u0433\u043e \u0431\u0443\u043a\u0432\u0430\u043c\u0438 \u0438\u0432\u0440\u0438\u0442\u0430 \u0438\u043b\u0438 \u043f\u043e\u043f\u0440\u043e\u0441\u0438\u0442\u0435 \u043f\u043e\u043c\u043e\u0449\u0438 \u0443 \u0434\u0440\u0443\u0433\u043e\u0433\u043e \u0440\u0430\u0431\u043e\u0442\u043d\u0438\u043a\u0430.', heOnly: '\u041d\u0430\u043f\u0438\u0448\u0438\u0442\u0435 \u0438\u043c\u044f \u0442\u043e\u043b\u044c\u043a\u043e \u0431\u0443\u043a\u0432\u0430\u043c\u0438 \u0438\u0432\u0440\u0438\u0442\u0430.', heEn: '\u041d\u0430\u043f\u0438\u0448\u0438\u0442\u0435 \u0438\u043c\u044f \u0431\u0443\u043a\u0432\u0430\u043c\u0438 \u0438\u0432\u0440\u0438\u0442\u0430 \u0438\u043b\u0438 \u0430\u043d\u0433\u043b\u0438\u0439\u0441\u043a\u0438\u043c\u0438 \u0431\u0443\u043a\u0432\u0430\u043c\u0438.', full: '\u0414\u043e\u0441\u0442\u0438\u0433\u043d\u0443\u0442\u043e \u043c\u0430\u043a\u0441\u0438\u043c\u0430\u043b\u044c\u043d\u043e\u0435 \u0447\u0438\u0441\u043b\u043e \u043f\u043e\u0434\u043f\u0438\u0441\u0435\u0439 \u0432\u043d\u0435 \u0441\u043f\u0438\u0441\u043a\u0430. \u041e\u0431\u0440\u0430\u0442\u0438\u0442\u0435\u0441\u044c \u043a \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u043c\u0443 \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.', oid: '\u041d\u043e\u043c\u0435\u0440 \u0443\u0434\u043e\u0441\u0442\u043e\u0432\u0435\u0440\u0435\u043d\u0438\u044f \u043b\u0438\u0447\u043d\u043e\u0441\u0442\u0438 \u0438\u043b\u0438 \u043f\u0430\u0441\u043f\u043e\u0440\u0442\u0430', oIdNeed: '\u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u043d\u043e\u043c\u0435\u0440 \u0443\u0434\u043e\u0441\u0442\u043e\u0432\u0435\u0440\u0435\u043d\u0438\u044f \u043b\u0438\u0447\u043d\u043e\u0441\u0442\u0438 \u0438\u043b\u0438 \u043f\u0430\u0441\u043f\u043e\u0440\u0442\u0430', idMismatch: '\u041d\u043e\u043c\u0435\u0440 \u0443\u0434\u043e\u0441\u0442\u043e\u0432\u0435\u0440\u0435\u043d\u0438\u044f \u043d\u0435 \u0441\u043e\u0432\u043f\u0430\u0434\u0430\u0435\u0442 \u0441 \u0437\u0430\u043f\u0438\u0441\u0430\u043d\u043d\u044b\u043c \u0443 \u043d\u0430\u0441. \u041f\u0440\u043e\u0432\u0435\u0440\u044c\u0442\u0435 \u043d\u043e\u043c\u0435\u0440 \u0438\u043b\u0438 \u043e\u0431\u0440\u0430\u0442\u0438\u0442\u0435\u0441\u044c \u043a \u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u043c\u0443 \u043f\u043e \u0431\u0435\u0437\u043e\u043f\u0430\u0441\u043d\u043e\u0441\u0442\u0438.', group: '\u0418\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u043b\u0438\u0447\u043d\u043e', trainerL: '\u0418\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u043e\u0440', signedL: '\u043f\u043e\u0434\u043f\u0438\u0441\u0430\u043b' },
  am: { name: '\u12a0\u121b\u122d\u129b', dir: 'ltr',
    errOkT: '\u121b\u1228\u130b\u1308\u132b \u12ed\u130e\u12f5\u120b\u120d', errQuiz: '\u1201\u1209\u1295\u121d \u1325\u12eb\u1244\u12ce\u127d \u12ed\u1218\u120d\u1231 \u12a5\u1293 \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u1348\u122d\u1219\u1362', errOk: '\u1235\u120d\u1320\u1293\u12cd\u1295 \u12a5\u1295\u12f0\u12c8\u1230\u12f1 \u12a5\u1293 \u12a5\u1295\u12f0\u1270\u1228\u12f1\u1275 \u12e8\u121a\u1308\u120d\u1338\u12cd\u1295 \u121b\u1228\u130b\u1308\u132b \u121d\u120d\u12ad\u1275 \u12eb\u12f5\u122d\u1309\u1362', errNameT: '\u1235\u121d \u12ed\u130e\u12f5\u120b\u120d', errName: '\u1235\u121d\u12ce\u1295 \u12a8\u12dd\u122d\u12dd\u1229 \u12ed\u121d\u1228\u1321\u1362', errSigT: '\u134a\u122d\u121b \u12ed\u130e\u12f5\u120b\u120d', errSig: '\u134a\u122d\u121b\u12cd \u12a0\u120d\u12f0\u1228\u1230\u121d\u1362 \u1260\u1233\u1325\u1291 \u12cd\u1235\u1325 \u1260\u1323\u1275\u12ce \u1348\u122d\u1218\u12cd \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u121e\u12ad\u1229\u1362', errSaveT: '\u121b\u1235\u1240\u1218\u1325 \u12a0\u120d\u1270\u1233\u12ab\u121d', errSave: '\u134a\u122d\u121b\u12cd \u12a0\u120d\u1270\u1240\u1218\u1320\u121d\u1362 \u12a8\u12a0\u1295\u12f5 \u12f0\u1242\u1243 \u1260\u128b\u120b \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u121e\u12ad\u1229\u1362',
    title: '\u1233\u121d\u1295\u1273\u12ca \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1235\u120d\u1320\u1293', file: '\u12e8\u1270\u12eb\u12eb\u12d8\u12cd\u1295 \u134b\u12ed\u120d \u12ad\u1348\u1275', you: '\u1235\u121d\u12ce', pick: '\u12a8\u12dd\u122d\u12dd\u1229 \u12ed\u121d\u1228\u1321',
    ok: '\u1260\u12da\u1205 \u122d\u12d5\u1235 \u120b\u12ed \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1218\u1218\u122a\u12eb\u12ce\u127d \u1235\u120d\u1320\u1293 \u12a5\u1295\u12f0\u12c8\u1230\u12f5\u12a9\u1363 \u12a5\u1295\u12f0\u1270\u1228\u12f3\u128b\u1278\u12cd \u12a5\u1293 \u1260\u12a5\u1290\u1231 \u1218\u1230\u1228\u1275 \u12a5\u1295\u12f0\u121d\u1230\u122b \u12a0\u1228\u130b\u130d\u1323\u1208\u1201\u1362', sig: '\u1260\u1323\u1275 \u12ed\u1348\u122d\u1219', clear: '\u134a\u122d\u121b\u12cd\u1295 \u12a0\u1325\u134b', send: '\u1348\u122d\u1218\u12cd \u12ed\u120b\u12a9', saving: '\u1260\u121b\u1235\u1240\u1218\u1325 \u120b\u12ed...',
    noName: '\u12a5\u1263\u12ad\u12ce \u1235\u121d\u12ce\u1295 \u12a8\u12dd\u122d\u12dd\u1229 \u12ed\u121d\u1228\u1321', noSig: '\u134a\u122d\u121b \u12e8\u1208\u121d\u1362 \u1260\u1233\u1325\u1291 \u12cd\u1235\u1325 \u1260\u1323\u1275\u12ce \u12ed\u1348\u122d\u1219', auto: '\u1260\u121b\u123d\u1295 \u12e8\u1270\u1270\u1228\u130e\u1218\u1362 \u1325\u12eb\u1244 \u12ab\u1208\u12ce\u1275 \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u12cd\u1295 \u12ed\u1320\u12ed\u1241\u1362',
    fillAll: '\u12eb\u120d\u1270\u121e\u120b \u12a0\u1235\u1348\u120b\u130a \u1218\u1235\u12ad \u12a0\u1208\u1362 \u1260\u1240\u12ed \u12e8\u1270\u1218\u1208\u12a8\u1270\u12cd\u1295 \u121e\u120d\u1270\u12cd \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u132b\u1291\u1362',
    thanks: '\u12a5\u1293\u1218\u1230\u130d\u1293\u1208\u1295', saved: '\u134a\u122d\u121b\u12ce \u1270\u1240\u121d\u1327\u120d\u1362', next: '\u1240\u1323\u12e9 \u1230\u122b\u1270\u129b \u12ed\u1348\u122d\u121d', already: '\u1260\u12da\u1205 \u1235\u120d\u1320\u1293 \u120b\u12ed \u12a0\u1235\u1240\u12f5\u1218\u12cd \u1348\u122d\u1218\u12cb\u120d\u1362 \u12a5\u1295\u12f0\u1308\u1293 \u1218\u1348\u1228\u121d \u12a0\u12eb\u1235\u1348\u120d\u130d\u121d\u1362', back: '\u12c8\u12f0 \u1235\u120d\u1320\u1293\u12cd \u1270\u1218\u1208\u1235',
    errT: '\u1218\u12ad\u1348\u1275 \u12a0\u120d\u1270\u127b\u1208\u121d', expired: '\u12e8\u120a\u1295\u12a9 \u130a\u12dc \u12a0\u120d\u134f\u120d\u1362 \u12a8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u12cd \u12a0\u12f2\u1235 \u120a\u1295\u12ad \u12ed\u1320\u12ed\u1241\u1362', badLink: '\u120a\u1295\u12a9 \u1275\u12ad\u12ad\u120d \u12a0\u12ed\u12f0\u1208\u121d\u1362 \u12a8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u12cd \u12a0\u12f2\u1235 \u120a\u1295\u12ad \u12ed\u1320\u12ed\u1241\u1362', closed: '\u12ed\u1205 \u1235\u120d\u1320\u1293 \u1208\u134a\u122d\u121b \u1270\u12d8\u130d\u1277\u120d\u1362 \u1208\u1325\u12eb\u1244: \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u1362', unpub: '\u12ed\u1205 \u1235\u120d\u1320\u1293 \u12a0\u120d\u1273\u1270\u1218\u121d \u12c8\u12ed\u121d \u1270\u12c8\u130d\u12f7\u120d\u1362',
    other: '\u1235\u121c \u1260\u12dd\u122d\u12dd\u1229 \u12cd\u1235\u1325 \u12e8\u1208\u121d', oname: '\u1219\u1209 \u1235\u121d', ocomp: '\u12a9\u1263\u1295\u12eb \u12c8\u12ed\u121d \u12ad\u134d\u120d (\u12a0\u121b\u122b\u132d)', oNeed: '\u1219\u1209 \u1235\u121d\u12ce\u1295 \u12ed\u133b\u1349', errHe: '\u1235\u1219\u1295 \u1218\u1218\u12dd\u1308\u1265 \u12a0\u120d\u1270\u127b\u1208\u121d\u1362 \u1260\u12d5\u1265\u122b\u12ed\u1235\u1325 \u134a\u12f0\u120b\u1275 \u12ed\u133b\u1349\u1275 \u12c8\u12ed\u121d \u12a8\u120c\u120b \u1230\u122b\u1270\u129b \u12a5\u122d\u12f3\u1273 \u12ed\u1320\u12ed\u1241\u1362', heOnly: '\u1235\u1219\u1295 \u1260\u12d5\u1265\u122b\u12ed\u1235\u1325 \u134a\u12f0\u120b\u1275 \u1265\u127b \u12ed\u133b\u1349\u1275\u1362', heEn: '\u1235\u1219\u1295 \u1260\u12d5\u1265\u122b\u12ed\u1235\u1325 \u12c8\u12ed\u121d \u1260\u12a5\u1295\u130d\u120a\u12dd\u129b \u134a\u12f0\u120b\u1275 \u12ed\u133b\u1349\u1275\u1362', full: '\u12a8\u12dd\u122d\u12dd\u1229 \u12cd\u132d \u12e8\u121a\u1348\u122d\u1219 \u1230\u12ce\u127d \u12a8\u134d\u1270\u129b\u12cd \u1241\u1325\u122d \u12f0\u122d\u1237\u120d\u1362 \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u12cd\u1295 \u12eb\u1290\u130b\u130d\u1229\u1362', oid: '\u12e8\u1218\u1273\u12c8\u1242\u12eb \u12c8\u12ed\u121d \u12e8\u1353\u1235\u1356\u122d\u1275 \u1241\u1325\u122d', oIdNeed: '\u12e8\u1218\u1273\u12c8\u1242\u12eb \u12c8\u12ed\u121d \u12e8\u1353\u1235\u1356\u122d\u1275 \u1241\u1325\u122d \u12ed\u133b\u1349', idMismatch: '\u12e8\u1218\u1273\u12c8\u1242\u12eb \u1241\u1325\u1229 \u12a8\u1270\u1218\u12d8\u1308\u1260\u12cd \u130b\u122d \u12a0\u12ed\u12db\u1218\u12f5\u121d\u1362 \u1241\u1325\u1229\u1295 \u12eb\u1228\u130b\u130d\u1321 \u12c8\u12ed\u121d \u12e8\u12f0\u1205\u1295\u1290\u1275 \u1283\u120b\u134a\u12cd\u1295 \u12eb\u1290\u130b\u130d\u1229\u1362', group: '\u134a\u1275 \u1208\u134a\u1275 \u1235\u120d\u1320\u1293', trainerL: '\u12a0\u1230\u120d\u1323\u129d', signedL: '\u1348\u122d\u121f\u120d' },
  th: { name: '\u0e44\u0e17\u0e22', dir: 'ltr',
    errOkT: '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19', errQuiz: '\u0e01\u0e23\u0e38\u0e13\u0e32\u0e15\u0e2d\u0e1a\u0e04\u0e33\u0e16\u0e32\u0e21\u0e43\u0e2b\u0e49\u0e04\u0e23\u0e1a\u0e17\u0e38\u0e01\u0e02\u0e49\u0e2d \u0e41\u0e25\u0e49\u0e27\u0e01\u0e14\u0e25\u0e07\u0e0a\u0e37\u0e48\u0e2d\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07', errOk: '\u0e01\u0e23\u0e38\u0e13\u0e32\u0e17\u0e33\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2b\u0e21\u0e32\u0e22\u0e43\u0e19\u0e04\u0e33\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e27\u0e48\u0e32\u0e04\u0e38\u0e13\u0e44\u0e14\u0e49\u0e23\u0e31\u0e1a\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e41\u0e25\u0e30\u0e40\u0e02\u0e49\u0e32\u0e43\u0e08\u0e41\u0e25\u0e49\u0e27',
    errNameT: '\u0e44\u0e21\u0e48\u0e21\u0e35\u0e0a\u0e37\u0e48\u0e2d', errName: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e0a\u0e37\u0e48\u0e2d\u0e02\u0e2d\u0e07\u0e04\u0e38\u0e13\u0e08\u0e32\u0e01\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23', errSigT: '\u0e44\u0e21\u0e48\u0e21\u0e35\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19',
    errSig: '\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19 \u0e40\u0e0b\u0e47\u0e19\u0e14\u0e49\u0e27\u0e22\u0e19\u0e34\u0e49\u0e27\u0e43\u0e19\u0e01\u0e23\u0e2d\u0e1a\u0e41\u0e25\u0e49\u0e27\u0e25\u0e2d\u0e07\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07', errSaveT: '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08',
    errSave: '\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e25\u0e2d\u0e07\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e43\u0e19\u0e2b\u0e19\u0e36\u0e48\u0e07\u0e19\u0e32\u0e17\u0e35',
    title: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22\u0e1b\u0e23\u0e30\u0e08\u0e33\u0e2a\u0e31\u0e1b\u0e14\u0e32\u0e2b\u0e4c', file: '\u0e40\u0e1b\u0e34\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e41\u0e19\u0e1a', you: '\u0e0a\u0e37\u0e48\u0e2d\u0e02\u0e2d\u0e07\u0e04\u0e38\u0e13', pick: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e08\u0e32\u0e01\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23',
    ok: '\u0e02\u0e49\u0e32\u0e1e\u0e40\u0e08\u0e49\u0e32\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19\u0e27\u0e48\u0e32\u0e44\u0e14\u0e49\u0e23\u0e31\u0e1a\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e40\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e04\u0e33\u0e41\u0e19\u0e30\u0e19\u0e33\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22\u0e43\u0e19\u0e2b\u0e31\u0e27\u0e02\u0e49\u0e2d\u0e19\u0e35\u0e49 \u0e40\u0e02\u0e49\u0e32\u0e43\u0e08\u0e41\u0e25\u0e49\u0e27 \u0e41\u0e25\u0e30\u0e08\u0e30\u0e1b\u0e0f\u0e34\u0e1a\u0e31\u0e15\u0e34\u0e15\u0e32\u0e21', sig: '\u0e40\u0e0b\u0e47\u0e19\u0e14\u0e49\u0e27\u0e22\u0e19\u0e34\u0e49\u0e27', clear: '\u0e25\u0e1a\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19', send: '\u0e40\u0e0b\u0e47\u0e19\u0e41\u0e25\u0e30\u0e2a\u0e48\u0e07', saving: '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01...', noName: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e0a\u0e37\u0e48\u0e2d\u0e02\u0e2d\u0e07\u0e04\u0e38\u0e13\u0e08\u0e32\u0e01\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23', noSig: '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19 \u0e40\u0e0b\u0e47\u0e19\u0e14\u0e49\u0e27\u0e22\u0e19\u0e34\u0e49\u0e27\u0e43\u0e19\u0e01\u0e23\u0e2d\u0e1a', auto: '', fillAll: '\u0e21\u0e35\u0e0a\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e15\u0e49\u0e2d\u0e07\u0e01\u0e23\u0e2d\u0e01\u0e22\u0e31\u0e07\u0e27\u0e48\u0e32\u0e07\u0e2d\u0e22\u0e39\u0e48 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e01\u0e23\u0e2d\u0e01\u0e0a\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e40\u0e1b\u0e47\u0e19\u0e2a\u0e35\u0e41\u0e14\u0e07\u0e41\u0e25\u0e49\u0e27\u0e01\u0e14\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07', thanks: '\u0e02\u0e2d\u0e1a\u0e04\u0e38\u0e13', saved: '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e41\u0e25\u0e49\u0e27', next: '\u0e1e\u0e19\u0e31\u0e01\u0e07\u0e32\u0e19\u0e04\u0e19\u0e16\u0e31\u0e14\u0e44\u0e1b\u0e40\u0e0b\u0e47\u0e19', already: '\u0e04\u0e38\u0e13\u0e40\u0e0b\u0e47\u0e19\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e19\u0e35\u0e49\u0e41\u0e25\u0e49\u0e27 \u0e44\u0e21\u0e48\u0e15\u0e49\u0e2d\u0e07\u0e40\u0e0b\u0e47\u0e19\u0e2d\u0e35\u0e01', back: '\u0e01\u0e25\u0e31\u0e1a\u0e44\u0e1b\u0e17\u0e35\u0e48\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21', errT: '\u0e40\u0e1b\u0e34\u0e14\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49', expired: '\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e2b\u0e21\u0e14\u0e2d\u0e32\u0e22\u0e38 \u0e02\u0e2d\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e43\u0e2b\u0e21\u0e48\u0e08\u0e32\u0e01\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22', badLink: '\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e44\u0e21\u0e48\u0e16\u0e39\u0e01\u0e15\u0e49\u0e2d\u0e07 \u0e02\u0e2d\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e43\u0e2b\u0e21\u0e48\u0e08\u0e32\u0e01\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22', closed: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e19\u0e35\u0e49\u0e1b\u0e34\u0e14\u0e23\u0e31\u0e1a\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e41\u0e25\u0e49\u0e27 \u0e2b\u0e32\u0e01\u0e21\u0e35\u0e04\u0e33\u0e16\u0e32\u0e21 \u0e15\u0e34\u0e14\u0e15\u0e48\u0e2d\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22', unpub: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e19\u0e35\u0e49\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e40\u0e1c\u0e22\u0e41\u0e1e\u0e23\u0e48\u0e2b\u0e23\u0e37\u0e2d\u0e16\u0e39\u0e01\u0e25\u0e1a\u0e41\u0e25\u0e49\u0e27', other: '\u0e44\u0e21\u0e48\u0e21\u0e35\u0e0a\u0e37\u0e48\u0e2d\u0e02\u0e2d\u0e07\u0e09\u0e31\u0e19\u0e43\u0e19\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23', oname: '\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25', ocomp: '\u0e1a\u0e23\u0e34\u0e29\u0e31\u0e17\u0e2b\u0e23\u0e37\u0e2d\u0e41\u0e1c\u0e19\u0e01 (\u0e44\u0e21\u0e48\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a)', oNeed: '\u0e01\u0e23\u0e2d\u0e01\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25\u0e02\u0e2d\u0e07\u0e04\u0e38\u0e13', errHe: '\u0e40\u0e23\u0e32\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e0a\u0e37\u0e48\u0e2d\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e14\u0e49\u0e27\u0e22\u0e15\u0e31\u0e27\u0e2d\u0e31\u0e01\u0e29\u0e23\u0e2e\u0e35\u0e1a\u0e23\u0e39 \u0e2b\u0e23\u0e37\u0e2d\u0e02\u0e2d\u0e43\u0e2b\u0e49\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e19\u0e23\u0e48\u0e27\u0e21\u0e07\u0e32\u0e19\u0e0a\u0e48\u0e27\u0e22', heOnly: '\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e0a\u0e37\u0e48\u0e2d\u0e14\u0e49\u0e27\u0e22\u0e15\u0e31\u0e27\u0e2d\u0e31\u0e01\u0e29\u0e23\u0e2e\u0e35\u0e1a\u0e23\u0e39\u0e40\u0e17\u0e48\u0e32\u0e19\u0e31\u0e49\u0e19', heEn: '\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e0a\u0e37\u0e48\u0e2d\u0e14\u0e49\u0e27\u0e22\u0e15\u0e31\u0e27\u0e2d\u0e31\u0e01\u0e29\u0e23\u0e2e\u0e35\u0e1a\u0e23\u0e39\u0e2b\u0e23\u0e37\u0e2d\u0e2d\u0e31\u0e07\u0e01\u0e24\u0e29', full: '\u0e08\u0e33\u0e19\u0e27\u0e19\u0e1c\u0e39\u0e49\u0e40\u0e0b\u0e47\u0e19\u0e17\u0e35\u0e48\u0e44\u0e21\u0e48\u0e2d\u0e22\u0e39\u0e48\u0e43\u0e19\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e04\u0e23\u0e1a\u0e41\u0e25\u0e49\u0e27 \u0e15\u0e34\u0e14\u0e15\u0e48\u0e2d\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22', oid: '\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19\u0e2b\u0e23\u0e37\u0e2d\u0e2b\u0e19\u0e31\u0e07\u0e2a\u0e37\u0e2d\u0e40\u0e14\u0e34\u0e19\u0e17\u0e32\u0e07', oIdNeed: '\u0e01\u0e23\u0e2d\u0e01\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19\u0e2b\u0e23\u0e37\u0e2d\u0e2b\u0e19\u0e31\u0e07\u0e2a\u0e37\u0e2d\u0e40\u0e14\u0e34\u0e19\u0e17\u0e32\u0e07', idMismatch: '\u0e40\u0e25\u0e02\u0e1b\u0e23\u0e30\u0e08\u0e33\u0e15\u0e31\u0e27\u0e44\u0e21\u0e48\u0e15\u0e23\u0e07\u0e01\u0e31\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e02\u0e2d\u0e07\u0e40\u0e23\u0e32 \u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e1a\u0e40\u0e25\u0e02\u0e2b\u0e23\u0e37\u0e2d\u0e15\u0e34\u0e14\u0e15\u0e48\u0e2d\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e04\u0e27\u0e32\u0e21\u0e1b\u0e25\u0e2d\u0e14\u0e20\u0e31\u0e22', group: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e41\u0e1a\u0e1a\u0e15\u0e31\u0e27\u0e15\u0e48\u0e2d\u0e15\u0e31\u0e27', trainerL: '\u0e1c\u0e39\u0e49\u0e2d\u0e1a\u0e23\u0e21',
    signedL: '\u0e40\u0e0b\u0e47\u0e19\u0e41\u0e25\u0e49\u0e27' },
};
// Video and comprehension questions (10/10/2026, Michael: "\u05d9\u05e9 \u05d2\u05dd \u05e1\u05e8\u05d8\u05d5\u05e0\u05d9\u05dd"; the order approved
// 05/10/2026 in DECISIONS: a video in the page, then a question that is not required).
const VID = { he: ['\u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d4\u05d3\u05e8\u05db\u05d4', '\u05e4\u05ea\u05d7 \u05d0\u05ea \u05d4\u05e1\u05e8\u05d8\u05d5\u05df'], ar: ['\u0641\u064a\u062f\u064a\u0648 \u0627\u0644\u062a\u062f\u0631\u064a\u0628', '\u0627\u0641\u062a\u062d \u0627\u0644\u0641\u064a\u062f\u064a\u0648'], ru: ['\u0412\u0438\u0434\u0435\u043e \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436\u0430', '\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u0432\u0438\u0434\u0435\u043e'], am: ['\u12e8\u1235\u120d\u1320\u1293 \u126a\u12f2\u12ee', '\u126a\u12f2\u12ee\u12cd\u1295 \u12ad\u1348\u1275'], th: ['\u0e27\u0e34\u0e14\u0e35\u0e42\u0e2d\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21', '\u0e40\u0e1b\u0e34\u0e14\u0e27\u0e34\u0e14\u0e35\u0e42\u0e2d'] };
for (const k of Object.keys(VID)) { LANGS[k].video = VID[k][0]; LANGS[k].vOpen = VID[k][1]; }
const IND_T = { he: '\u05d4\u05d3\u05e8\u05db\u05ea \u05e7\u05dc\u05d9\u05d8\u05d4 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9', ar: '\u062a\u062f\u0631\u064a\u0628 \u0627\u0633\u062a\u064a\u0639\u0627\u0628 \u0644\u0644\u0639\u0627\u0645\u0644 \u0627\u0644\u062c\u062f\u064a\u062f', ru: '\u0412\u0432\u043e\u0434\u043d\u044b\u0439 \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u0434\u043b\u044f \u043d\u043e\u0432\u043e\u0433\u043e \u0440\u0430\u0431\u043e\u0442\u043d\u0438\u043a\u0430', am: '\u1208\u12a0\u12f2\u1235 \u1230\u122b\u1270\u129b \u12e8\u1218\u130d\u1262\u12eb \u1235\u120d\u1320\u1293', th: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e1b\u0e10\u0e21\u0e19\u0e34\u0e40\u0e17\u0e28\u0e1e\u0e19\u0e31\u0e01\u0e07\u0e32\u0e19\u0e43\u0e2b\u0e21\u0e48' };
for (const k of Object.keys(IND_T)) LANGS[k].indT = IND_T[k];
// 15/10/2026 (review of the signing pages): an ID heading for ID errors (they came under "missing name"),
// the department picker and the annual topics translated, and the pages for a failure that are not
// a dead end (a link to try again, or back to the form whose draft keeps what was typed).
const MORE = {
  he: { errIdT: '\u05de\u05e1\u05e4\u05e8 \u05d6\u05d4\u05d5\u05ea', wdep: '\u05d4\u05de\u05d7\u05dc\u05e7\u05d4 \u05e9\u05dc\u05da', wpick: '\u05d1\u05d7\u05e8 \u05de\u05d7\u05dc\u05e7\u05d4', topics: '\u05e0\u05d5\u05e9\u05d0\u05d9 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4', f2f: '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e0\u05d9\u05ea\u05e0\u05d4 \u05de\u05d5\u05dc \u05de\u05d3\u05e8\u05d9\u05da. \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05de\u05d0\u05e9\u05e8\u05ea \u05e9\u05d4\u05e9\u05ea\u05ea\u05e4\u05ea \u05d1\u05d4.',
    errLoad: '\u05d4\u05d3\u05e3 \u05dc\u05d0 \u05e0\u05d8\u05e2\u05df. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', retry: '\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1', errForm: '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0. \u05d7\u05d6\u05d5\u05e8 \u05dc\u05d8\u05d5\u05e4\u05e1 \u05d5\u05e9\u05dc\u05d7 \u05e9\u05d5\u05d1: \u05de\u05d4 \u05e9\u05de\u05d9\u05dc\u05d0\u05ea \u05e0\u05e9\u05de\u05e8.', backF: '\u05d7\u05d6\u05e8\u05d4 \u05dc\u05d8\u05d5\u05e4\u05e1' },
  ar: { errIdT: '\u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064a\u0629', wdep: '\u0642\u0633\u0645\u0643', wpick: '\u0627\u062e\u062a\u0631 \u0627\u0644\u0642\u0633\u0645', topics: '\u0645\u0648\u0627\u0636\u064a\u0639 \u0627\u0644\u062a\u062f\u0631\u064a\u0628', f2f: '\u062a\u0645 \u0627\u0644\u062a\u062f\u0631\u064a\u0628 \u0648\u062c\u0647\u0627 \u0644\u0648\u062c\u0647 \u0645\u0639 \u0645\u062f\u0631\u0628. \u0627\u0644\u062a\u0648\u0642\u064a\u0639 \u064a\u0624\u0643\u062f \u0623\u0646\u0643 \u0634\u0627\u0631\u0643\u062a \u0641\u064a\u0647.',
    errLoad: '\u0644\u0645 \u064a\u062a\u0645 \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0635\u0641\u062d\u0629. \u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649 \u0628\u0639\u062f \u062f\u0642\u064a\u0642\u0629.', retry: '\u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649', errForm: '\u0644\u0645 \u062a\u062a\u0645 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0646\u0645\u0648\u0630\u062c. \u0639\u062f \u0625\u0644\u0649 \u0627\u0644\u0646\u0645\u0648\u0630\u062c \u0648\u0623\u0631\u0633\u0644\u0647 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649: \u0645\u0627 \u0645\u0644\u0623\u062a\u0647 \u0645\u062d\u0641\u0648\u0638.', backF: '\u0627\u0644\u0639\u0648\u062f\u0629 \u0625\u0644\u0649 \u0627\u0644\u0646\u0645\u0648\u0630\u062c' },
  ru: { errIdT: '\u041d\u043e\u043c\u0435\u0440 \u0443\u0434\u043e\u0441\u0442\u043e\u0432\u0435\u0440\u0435\u043d\u0438\u044f', wdep: '\u0412\u0430\u0448 \u043e\u0442\u0434\u0435\u043b', wpick: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043e\u0442\u0434\u0435\u043b', topics: '\u0422\u0435\u043c\u044b \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436\u0430', f2f: '\u0418\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u0430\u0436 \u043f\u0440\u043e\u0432\u0435\u0434\u0435\u043d \u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0442\u043e\u0440\u043e\u043c \u043b\u0438\u0447\u043d\u043e. \u041f\u043e\u0434\u043f\u0438\u0441\u044c \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0430\u0435\u0442, \u0447\u0442\u043e \u0432\u044b \u0432 \u043d\u0435\u043c \u0443\u0447\u0430\u0441\u0442\u0432\u043e\u0432\u0430\u043b\u0438.',
    errLoad: '\u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 \u043d\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u043b\u0430\u0441\u044c. \u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0441\u043d\u043e\u0432\u0430 \u0447\u0435\u0440\u0435\u0437 \u043c\u0438\u043d\u0443\u0442\u0443.', retry: '\u041f\u043e\u043f\u0440\u043e\u0431\u043e\u0432\u0430\u0442\u044c \u0441\u043d\u043e\u0432\u0430', errForm: '\u0424\u043e\u0440\u043c\u0430 \u043d\u0435 \u043f\u0440\u043e\u0447\u0438\u0442\u0430\u043d\u0430. \u0412\u0435\u0440\u043d\u0438\u0442\u0435\u0441\u044c \u043a \u0444\u043e\u0440\u043c\u0435 \u0438 \u043e\u0442\u043f\u0440\u0430\u0432\u044c\u0442\u0435 \u0441\u043d\u043e\u0432\u0430: \u0432\u0432\u0435\u0434\u0435\u043d\u043d\u044b\u0435 \u0434\u0430\u043d\u043d\u044b\u0435 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u044b.', backF: '\u0412\u0435\u0440\u043d\u0443\u0442\u044c\u0441\u044f \u043a \u0444\u043e\u0440\u043c\u0435' },
  am: { errIdT: '\u12e8\u1218\u1273\u12c8\u1242\u12eb \u1241\u1325\u122d', wdep: '\u12e8\u12a5\u122d\u1235\u12ce \u12ad\u134d\u120d', wpick: '\u12ad\u134d\u120d \u12ed\u121d\u1228\u1321', topics: '\u12e8\u1235\u120d\u1320\u1293\u12cd \u122d\u12d5\u1236\u127d', f2f: '\u1235\u120d\u1320\u1293\u12cd \u1260\u12a0\u1230\u120d\u1323\u129d \u134a\u1275 \u1208\u134a\u1275 \u1270\u1230\u1325\u1277\u120d\u1362 \u134a\u122d\u121b\u12cd \u12a5\u1295\u12f0\u1270\u1233\u1270\u1349 \u12eb\u1228\u130b\u130d\u1323\u120d\u1362',
    errLoad: '\u1308\u1339 \u12a0\u120d\u1270\u132b\u1290\u121d\u1362 \u12a8\u12a0\u1295\u12f5 \u12f0\u1242\u1243 \u1260\u128b\u120b \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u121e\u12ad\u1229\u1362', retry: '\u12a5\u1295\u12f0\u1308\u1293 \u12ed\u121e\u12ad\u1229', errForm: '\u1245\u1339 \u12a0\u120d\u1270\u1290\u1260\u1260\u121d\u1362 \u12c8\u12f0 \u1245\u1339 \u1270\u1218\u120d\u1230\u12cd \u12a5\u1295\u12f0\u1308\u1293 \u12ed\u120b\u12a9\u1363 \u12e8\u121e\u1209\u1275 \u1270\u1240\u121d\u1327\u120d\u1362', backF: '\u12c8\u12f0 \u1245\u1339 \u1270\u1218\u1208\u1235' },
  th: { errIdT: '\u0e40\u0e25\u0e02\u0e1b\u0e23\u0e30\u0e08\u0e33\u0e15\u0e31\u0e27', wdep: '\u0e41\u0e1c\u0e19\u0e01\u0e02\u0e2d\u0e07\u0e04\u0e38\u0e13', wpick: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e41\u0e1c\u0e19\u0e01', topics: '\u0e2b\u0e31\u0e27\u0e02\u0e49\u0e2d\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21',
    f2f: '\u0e01\u0e32\u0e23\u0e2d\u0e1a\u0e23\u0e21\u0e17\u0e33\u0e15\u0e48\u0e2d\u0e2b\u0e19\u0e49\u0e32\u0e1c\u0e39\u0e49\u0e2d\u0e1a\u0e23\u0e21 \u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19\u0e27\u0e48\u0e32\u0e04\u0e38\u0e13\u0e40\u0e02\u0e49\u0e32\u0e23\u0e48\u0e27\u0e21',
    errLoad: '\u0e42\u0e2b\u0e25\u0e14\u0e2b\u0e19\u0e49\u0e32\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08 \u0e25\u0e2d\u0e07\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e43\u0e19\u0e2b\u0e19\u0e36\u0e48\u0e07\u0e19\u0e32\u0e17\u0e35', retry: '\u0e25\u0e2d\u0e07\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07',
    errForm: '\u0e2d\u0e48\u0e32\u0e19\u0e41\u0e1a\u0e1a\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49 \u0e01\u0e25\u0e31\u0e1a\u0e44\u0e1b\u0e17\u0e35\u0e48\u0e41\u0e1a\u0e1a\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e41\u0e25\u0e49\u0e27\u0e2a\u0e48\u0e07\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07 \u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e17\u0e35\u0e48\u0e01\u0e23\u0e2d\u0e01\u0e22\u0e31\u0e07\u0e2d\u0e22\u0e39\u0e48',
    backF: '\u0e01\u0e25\u0e31\u0e1a\u0e44\u0e1b\u0e17\u0e35\u0e48\u0e41\u0e1a\u0e1a\u0e1f\u0e2d\u0e23\u0e4c\u0e21' },
};
for (const k of Object.keys(MORE)) Object.assign(LANGS[k], MORE[k]);
// The manager writes the questions in Hebrew; the translate button in the form adds them in
// Arabic, Russian and Amharic (Michael, 10/10/2026: "\u05d1\u05e6\u05e2: \u05dc\u05ea\u05e8\u05d2\u05dd \u05e2\u05dd \u05d4\u05db\u05e4\u05ea\u05d5\u05e8 \u05d4\u05e7\u05d9\u05d9\u05dd"). A question
// with no translation for the page's language is left out of that page.
export const QZL = {
  he: { t: '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d1\u05e0\u05d4 (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)', ok: '\u05e0\u05db\u05d5\u05df', no: '\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4:', mt: '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d1\u05e0\u05d4: \u05d7\u05d5\u05d1\u05d4 \u05dc\u05e2\u05e0\u05d5\u05ea \u05e2\u05dc \u05db\u05dc \u05d4\u05e9\u05d0\u05dc\u05d5\u05ea',
    pick: '\u05dc\u05d7\u05e6\u05d5 \u05e2\u05dc \u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4.', must: '\u05e6\u05e8\u05d9\u05da \u05dc\u05e2\u05e0\u05d5\u05ea \u05e0\u05db\u05d5\u05df \u05e2\u05dc \u05db\u05dc \u05d4\u05e9\u05d0\u05dc\u05d5\u05ea.' },
  ar: { t: '\u0627\u062e\u062a\u0628\u0627\u0631 \u0641\u0647\u0645 (\u063a\u064a\u0631 \u0625\u0644\u0632\u0627\u0645\u064a)', ok: '\u0635\u062d\u064a\u062d', no: '\u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0627\u0644\u0635\u062d\u064a\u062d\u0629:', mt: '\u0627\u062e\u062a\u0628\u0627\u0631 \u0641\u0647\u0645: \u064a\u062c\u0628 \u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0639\u0644\u0649 \u0643\u0644 \u0627\u0644\u0623\u0633\u0626\u0644\u0629',
    pick: '\u0627\u0636\u063a\u0637\u0648\u0627 \u0639\u0644\u0649 \u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0627\u0644\u0635\u062d\u064a\u062d\u0629.', must: '\u064a\u062c\u0628 \u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0628\u0634\u0643\u0644 \u0635\u062d\u064a\u062d \u0639\u0644\u0649 \u0643\u0644 \u0627\u0644\u0623\u0633\u0626\u0644\u0629.' },
  ru: { t: '\u041f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u043f\u043e\u043d\u0438\u043c\u0430\u043d\u0438\u044f (\u043d\u0435\u043e\u0431\u044f\u0437\u0430\u0442\u0435\u043b\u044c\u043d\u043e)', ok: '\u0412\u0435\u0440\u043d\u043e', no: '\u041f\u0440\u0430\u0432\u0438\u043b\u044c\u043d\u044b\u0439 \u043e\u0442\u0432\u0435\u0442:', mt: '\u041f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u043f\u043e\u043d\u0438\u043c\u0430\u043d\u0438\u044f: \u043d\u0443\u0436\u043d\u043e \u043e\u0442\u0432\u0435\u0442\u0438\u0442\u044c \u043d\u0430 \u0432\u0441\u0435 \u0432\u043e\u043f\u0440\u043e\u0441\u044b',
    pick: '\u041d\u0430\u0436\u043c\u0438\u0442\u0435 \u043d\u0430 \u043f\u0440\u0430\u0432\u0438\u043b\u044c\u043d\u044b\u0439 \u043e\u0442\u0432\u0435\u0442.', must: '\u041d\u0443\u0436\u043d\u043e \u043f\u0440\u0430\u0432\u0438\u043b\u044c\u043d\u043e \u043e\u0442\u0432\u0435\u0442\u0438\u0442\u044c \u043d\u0430 \u0432\u0441\u0435 \u0432\u043e\u043f\u0440\u043e\u0441\u044b.' },
  am: { t: '\u12e8\u1218\u1228\u12f3\u1275 \u1325\u12eb\u1244 (\u12a0\u1235\u1308\u12f3\u1305 \u12a0\u12ed\u12f0\u1208\u121d)', ok: '\u1275\u12ad\u12ad\u120d', no: '\u1275\u12ad\u12ad\u1208\u129b\u12cd \u1218\u120d\u1235:', mt: '\u12e8\u1218\u1228\u12f3\u1275 \u1325\u12eb\u1244\u1361 \u1201\u1209\u1295\u121d \u1325\u12eb\u1244\u12ce\u127d \u1218\u1218\u1208\u1235 \u130d\u12f4\u1273 \u1290\u12cd',
    pick: '\u1275\u12ad\u12ad\u1208\u129b\u12cd\u1295 \u1218\u120d\u1235 \u12ed\u132b\u1291\u1362', must: '\u1201\u1209\u1295\u121d \u1325\u12eb\u1244\u12ce\u127d \u1260\u1275\u12ad\u12ad\u120d \u1218\u1218\u1208\u1235 \u12a0\u1208\u1265\u12ce\u1275\u1362' },
  th: { t: '\u0e17\u0e14\u0e2a\u0e2d\u0e1a\u0e04\u0e27\u0e32\u0e21\u0e40\u0e02\u0e49\u0e32\u0e43\u0e08 (\u0e44\u0e21\u0e48\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a)', ok: '\u0e16\u0e39\u0e01\u0e15\u0e49\u0e2d\u0e07', no: '\u0e04\u0e33\u0e15\u0e2d\u0e1a\u0e17\u0e35\u0e48\u0e16\u0e39\u0e01\u0e04\u0e37\u0e2d:', mt: '\u0e17\u0e14\u0e2a\u0e2d\u0e1a\u0e04\u0e27\u0e32\u0e21\u0e40\u0e02\u0e49\u0e32\u0e43\u0e08: \u0e15\u0e49\u0e2d\u0e07\u0e15\u0e2d\u0e1a\u0e17\u0e38\u0e01\u0e02\u0e49\u0e2d',
    pick: '\u0e01\u0e23\u0e38\u0e13\u0e32\u0e01\u0e14\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e04\u0e33\u0e15\u0e2d\u0e1a\u0e17\u0e35\u0e48\u0e16\u0e39\u0e01\u0e15\u0e49\u0e2d\u0e07', must: '\u0e15\u0e49\u0e2d\u0e07\u0e15\u0e2d\u0e1a\u0e43\u0e2b\u0e49\u0e16\u0e39\u0e01\u0e15\u0e49\u0e2d\u0e07\u0e17\u0e38\u0e01\u0e02\u0e49\u0e2d' },
};
export const QZ = QZL.he;
// The induction is a form the worker reads, not a talk someone gives (10/10/2026, Michael: "\u05dc\u05d4\u05d5\u05e8\u05d9\u05d3 \u05d0\u05ea
// \u05e9\u05dd \u05d4\u05de\u05d3\u05e8\u05d9\u05da, \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e6\u05d9\u05d9\u05df \u05de\u05d9 \u05d9\u05e6\u05e8 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d1\u05de\u05e7\u05d5\u05dd"). The name and qualification stay, because the
// training record needs them (regulations from 16/10/2026), under "the form was prepared by".
// The new-worker form (11/10/2026, Michael: "\u05e9\u05e4\u05d4 \u05e9\u05dc \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d7\u05d9\u05d9\u05d1\u05ea \u05dc\u05d4\u05d9\u05d5\u05ea \u05d1\u05e2\u05d1\u05e8\u05d9\u05ea", "\u05dc\u05d4\u05d5\u05e8\u05d9\u05d3 \u05e9\u05d0\u05dc\u05d5\u05df \u05d4\u05d1\u05e0\u05d4",
// "\u05dc\u05d0 \u05e6\u05e8\u05d9\u05db\u05d9\u05dd \u05d3\u05d9\u05d1\u05d5\u05d1 \u05db\u05e8\u05d2\u05e2", "\u05dc\u05d4\u05d5\u05e1\u05d9\u05e3 \u05dc\u05d8\u05d5\u05e4\u05e1 \u05de\u05e1\u05e4\u05e8 \u05e2\u05d5\u05d1\u05d3, \u05de\u05d7\u05dc\u05e7\u05d4, \u05de\u05e1\u05e4\u05e8 \u05d8\u05dc\u05e4\u05d5\u05df \u05e9\u05dc \u05e2\u05d5\u05d1\u05d3, \u05ea\u05e4\u05e7\u05d9\u05d3, \u05d1\u05de\u05d9\u05d3\u05d4 \u05e2\u05d5\u05d1\u05d3 \u05db\u05d5\u05d7 \u05d0\u05d3\u05dd
// \u05ea\u05d9\u05d1\u05d4 \u05dc\u05e8\u05e9\u05d5\u05dd \u05e9\u05dc \u05d4\u05d7\u05d1\u05e8\u05d4", "\u05d1\u05e8\u05d5\u05db\u05d9\u05dd \u05d4\u05d1\u05d0\u05d9\u05dd \u05dc\u05de\u05e4\u05e2\u05dc \u05ea\u05e2\u05e9\u05d9\u05d5\u05ea \u05ea\u05e4\u05d5\u05d2\u05df", "\u05d4\u05de\u05e4\u05e2\u05dc \u05d4\u05d5\u05d0 \u05de\u05e4\u05e2\u05dc \u05de\u05d6\u05d5\u05df \u05d7\u05d9\u05d5\u05e0\u05d9"). The worker
// reads in his language; the signed form is always in Hebrew. Keyboard characters only (CLAUDE.md).
export const IND_L = {
  he: { welcome: '\u05d1\u05e8\u05d5\u05db\u05d9\u05dd \u05d4\u05d1\u05d0\u05d9\u05dd \u05dc\u05de\u05e4\u05e2\u05dc ' + SITE.company, vital: '\u05d4\u05de\u05e4\u05e2\u05dc \u05d4\u05d5\u05d0 \u05de\u05e4\u05e2\u05dc \u05de\u05d6\u05d5\u05df \u05d7\u05d9\u05d5\u05e0\u05d9', empNo: '\u05de\u05e1\u05e4\u05e8 \u05e2\u05d5\u05d1\u05d3', dep: '\u05de\u05d7\u05dc\u05e7\u05d4', depPick: '\u05d1\u05d7\u05e8 \u05de\u05d7\u05dc\u05e7\u05d4', depOther: '\u05d0\u05d7\u05e8', phone: '\u05de\u05e1\u05e4\u05e8 \u05d8\u05dc\u05e4\u05d5\u05df', job: '\u05ea\u05e4\u05e7\u05d9\u05d3', ag: '\u05d0\u05e0\u05d9 \u05e2\u05d5\u05d1\u05d3 \u05d3\u05e8\u05da \u05d7\u05d1\u05e8\u05ea \u05db\u05d5\u05d7 \u05d0\u05d3\u05dd', agName: '\u05e9\u05dd \u05d7\u05d1\u05e8\u05ea \u05db\u05d5\u05d7 \u05d4\u05d0\u05d3\u05dd (\u05d0\u05dd \u05d9\u05e9)', errT: '\u05d7\u05e1\u05e8\u05d9\u05dd \u05e4\u05e8\u05d8\u05d9\u05dd', needNo: '\u05db\u05ea\u05d5\u05d1 \u05de\u05e1\u05e4\u05e8 \u05e2\u05d5\u05d1\u05d3', needDep: '\u05d1\u05d7\u05e8 \u05de\u05d7\u05dc\u05e7\u05d4', needPhone: '\u05db\u05ea\u05d5\u05d1 \u05de\u05e1\u05e4\u05e8 \u05d8\u05dc\u05e4\u05d5\u05df \u05ea\u05e7\u05d9\u05df', needJob: '\u05db\u05ea\u05d5\u05d1 \u05d0\u05ea \u05d4\u05ea\u05e4\u05e7\u05d9\u05d3', needAg: '\u05db\u05ea\u05d5\u05d1 \u05d0\u05ea \u05e9\u05dd \u05d7\u05d1\u05e8\u05ea \u05db\u05d5\u05d7 \u05d4\u05d0\u05d3\u05dd' },
  ar: { welcome: '\u0623\u0647\u0644\u0627 \u0648\u0633\u0647\u0644\u0627 \u0628\u0643\u0645 \u0641\u064a \u0645\u0635\u0646\u0639 \u0635\u0646\u0627\u0639\u0627\u062a \u062a\u0641\u0648\u063a\u0627\u0646', vital: '\u0627\u0644\u0645\u0635\u0646\u0639 \u0647\u0648 \u0645\u0635\u0646\u0639 \u0623\u063a\u0630\u064a\u0629 \u062d\u064a\u0648\u064a', empNo: '\u0631\u0642\u0645 \u0627\u0644\u0639\u0627\u0645\u0644', dep: '\u0627\u0644\u0642\u0633\u0645', depPick: '\u0627\u062e\u062a\u0631 \u0627\u0644\u0642\u0633\u0645', depOther: '\u0622\u062e\u0631', phone: '\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641', job: '\u0627\u0644\u0648\u0638\u064a\u0641\u0629', ag: '\u0623\u0639\u0645\u0644 \u0639\u0646 \u0637\u0631\u064a\u0642 \u0634\u0631\u0643\u0629 \u0642\u0648\u0649 \u0639\u0627\u0645\u0644\u0629', agName: '\u0627\u0633\u0645 \u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0649 \u0627\u0644\u0639\u0627\u0645\u0644\u0629 (\u0625\u0646 \u0648\u062c\u062f\u062a)', errT: '\u062a\u0641\u0627\u0635\u064a\u0644 \u0646\u0627\u0642\u0635\u0629', needNo: '\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u0639\u0627\u0645\u0644', needDep: '\u0627\u062e\u062a\u0631 \u0627\u0644\u0642\u0633\u0645', needPhone: '\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0647\u0627\u062a\u0641 \u0635\u062d\u064a\u062d', needJob: '\u0627\u0643\u062a\u0628 \u0627\u0644\u0648\u0638\u064a\u0641\u0629', needAg: '\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0649 \u0627\u0644\u0639\u0627\u0645\u0644\u0629' },
  ru: { welcome: '\u0414\u043e\u0431\u0440\u043e \u043f\u043e\u0436\u0430\u043b\u043e\u0432\u0430\u0442\u044c \u043d\u0430 \u0437\u0430\u0432\u043e\u0434 \u0422\u0430\u043f\u0443\u0433\u0430\u043d \u0418\u043d\u0434\u0430\u0441\u0442\u0440\u0438\u0437', vital: '\u0417\u0430\u0432\u043e\u0434 \u044f\u0432\u043b\u044f\u0435\u0442\u0441\u044f \u0436\u0438\u0437\u043d\u0435\u043d\u043d\u043e \u0432\u0430\u0436\u043d\u044b\u043c \u043f\u0440\u0435\u0434\u043f\u0440\u0438\u044f\u0442\u0438\u0435\u043c \u043f\u0438\u0449\u0435\u0432\u043e\u0439 \u043f\u0440\u043e\u043c\u044b\u0448\u043b\u0435\u043d\u043d\u043e\u0441\u0442\u0438', empNo: '\u0422\u0430\u0431\u0435\u043b\u044c\u043d\u044b\u0439 \u043d\u043e\u043c\u0435\u0440', dep: '\u041e\u0442\u0434\u0435\u043b', depPick: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043e\u0442\u0434\u0435\u043b', depOther: '\u0414\u0440\u0443\u0433\u043e\u0435', phone: '\u041d\u043e\u043c\u0435\u0440 \u0442\u0435\u043b\u0435\u0444\u043e\u043d\u0430', job: '\u0414\u043e\u043b\u0436\u043d\u043e\u0441\u0442\u044c', ag: '\u042f \u0440\u0430\u0431\u043e\u0442\u0430\u044e \u0447\u0435\u0440\u0435\u0437 \u043a\u0430\u0434\u0440\u043e\u0432\u043e\u0435 \u0430\u0433\u0435\u043d\u0442\u0441\u0442\u0432\u043e', agName: '\u041d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u043a\u0430\u0434\u0440\u043e\u0432\u043e\u0433\u043e \u0430\u0433\u0435\u043d\u0442\u0441\u0442\u0432\u0430 (\u0435\u0441\u043b\u0438 \u0435\u0441\u0442\u044c)', errT: '\u041d\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0434\u0430\u043d\u043d\u044b\u0445', needNo: '\u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u0442\u0430\u0431\u0435\u043b\u044c\u043d\u044b\u0439 \u043d\u043e\u043c\u0435\u0440', needDep: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043e\u0442\u0434\u0435\u043b', needPhone: '\u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u043f\u0440\u0430\u0432\u0438\u043b\u044c\u043d\u044b\u0439 \u043d\u043e\u043c\u0435\u0440 \u0442\u0435\u043b\u0435\u0444\u043e\u043d\u0430', needJob: '\u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u0434\u043e\u043b\u0436\u043d\u043e\u0441\u0442\u044c', needAg: '\u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u043d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u043a\u0430\u0434\u0440\u043e\u0432\u043e\u0433\u043e \u0430\u0433\u0435\u043d\u0442\u0441\u0442\u0432\u0430' },
  am: { welcome: '\u12c8\u12f0 \u1273\u1351\u130b\u1295 \u12a2\u1295\u12f1\u1235\u1275\u122a\u12ce\u127d \u134b\u1265\u122a\u12ab \u12a5\u1295\u12b3\u1295 \u1260\u12f0\u1205\u1293 \u1218\u1321', vital: '\u134b\u1265\u122a\u12ab\u12cd \u12a0\u1235\u1348\u120b\u130a \u12e8\u121d\u130d\u1265 \u134b\u1265\u122a\u12ab \u1290\u12cd', empNo: '\u12e8\u1220\u122b\u1270\u129b \u1241\u1325\u122d', dep: '\u12ad\u134d\u120d', depPick: '\u12ad\u134d\u120d \u12ed\u121d\u1228\u1321', depOther: '\u120c\u120b', phone: '\u1235\u120d\u12ad \u1241\u1325\u122d', job: '\u12e8\u1225\u122b \u12f5\u122d\u123b', ag: '\u12e8\u121d\u1220\u122b\u12cd \u1260\u1230\u12cd \u1283\u12ed\u120d \u12a9\u1263\u1295\u12eb \u1260\u12a9\u120d \u1290\u12cd', agName: '\u12e8\u1230\u12cd \u1283\u12ed\u120d \u12a9\u1263\u1295\u12eb\u12cd \u1235\u121d (\u12ab\u1208)', errT: '\u12dd\u122d\u12dd\u122e\u127d \u12ed\u130e\u12f5\u120b\u1209', needNo: '\u12e8\u1220\u122b\u1270\u129b \u1241\u1325\u122d \u12ed\u133b\u1349', needDep: '\u12ad\u134d\u120d \u12ed\u121d\u1228\u1321', needPhone: '\u1275\u12ad\u12ad\u1208\u129b \u1235\u120d\u12ad \u1241\u1325\u122d \u12ed\u133b\u1349', needJob: '\u12e8\u1225\u122b \u12f5\u122d\u123b\u12cd\u1295 \u12ed\u133b\u1349', needAg: '\u12e8\u1230\u12cd \u1283\u12ed\u120d \u12a9\u1263\u1295\u12eb\u12cd\u1295 \u1235\u121d \u12ed\u133b\u1349' },
  th: { welcome: '\u0e22\u0e34\u0e19\u0e14\u0e35\u0e15\u0e49\u0e2d\u0e19\u0e23\u0e31\u0e1a\u0e2a\u0e39\u0e48\u0e42\u0e23\u0e07\u0e07\u0e32\u0e19 ' + SITE.brand + ' Industries', vital: '\u0e42\u0e23\u0e07\u0e07\u0e32\u0e19\u0e19\u0e35\u0e49\u0e40\u0e1b\u0e47\u0e19\u0e42\u0e23\u0e07\u0e07\u0e32\u0e19\u0e2d\u0e32\u0e2b\u0e32\u0e23\u0e17\u0e35\u0e48\u0e08\u0e33\u0e40\u0e1b\u0e47\u0e19', empNo: '\u0e23\u0e2b\u0e31\u0e2a\u0e1e\u0e19\u0e31\u0e01\u0e07\u0e32\u0e19',
    dep: '\u0e41\u0e1c\u0e19\u0e01', depPick: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e41\u0e1c\u0e19\u0e01', depOther: '\u0e2d\u0e37\u0e48\u0e19\u0e46', phone: '\u0e2b\u0e21\u0e32\u0e22\u0e40\u0e25\u0e02\u0e42\u0e17\u0e23\u0e28\u0e31\u0e1e\u0e17\u0e4c', job: '\u0e15\u0e33\u0e41\u0e2b\u0e19\u0e48\u0e07\u0e07\u0e32\u0e19',
    ag: '\u0e09\u0e31\u0e19\u0e17\u0e33\u0e07\u0e32\u0e19\u0e1c\u0e48\u0e32\u0e19\u0e1a\u0e23\u0e34\u0e29\u0e31\u0e17\u0e08\u0e31\u0e14\u0e2b\u0e32\u0e41\u0e23\u0e07\u0e07\u0e32\u0e19', agName: '\u0e0a\u0e37\u0e48\u0e2d\u0e1a\u0e23\u0e34\u0e29\u0e31\u0e17\u0e08\u0e31\u0e14\u0e2b\u0e32\u0e41\u0e23\u0e07\u0e07\u0e32\u0e19 (\u0e16\u0e49\u0e32\u0e21\u0e35)', errT: '\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e21\u0e48\u0e04\u0e23\u0e1a',
    needNo: '\u0e01\u0e23\u0e2d\u0e01\u0e23\u0e2b\u0e31\u0e2a\u0e1e\u0e19\u0e31\u0e01\u0e07\u0e32\u0e19', needDep: '\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e41\u0e1c\u0e19\u0e01', needPhone: '\u0e01\u0e23\u0e2d\u0e01\u0e2b\u0e21\u0e32\u0e22\u0e40\u0e25\u0e02\u0e42\u0e17\u0e23\u0e28\u0e31\u0e1e\u0e17\u0e4c\u0e17\u0e35\u0e48\u0e16\u0e39\u0e01\u0e15\u0e49\u0e2d\u0e07', needJob: '\u0e01\u0e23\u0e2d\u0e01\u0e15\u0e33\u0e41\u0e2b\u0e19\u0e48\u0e07\u0e07\u0e32\u0e19',
    needAg: '\u0e01\u0e23\u0e2d\u0e01\u0e0a\u0e37\u0e48\u0e2d\u0e1a\u0e23\u0e34\u0e29\u0e31\u0e17\u0e08\u0e31\u0e14\u0e2b\u0e32\u0e41\u0e23\u0e07\u0e07\u0e32\u0e19' },
};
export const IND_OTHER_DEP = '\u05d0\u05d7\u05e8';
// Pure. The details of the new-worker form, checked: {ok, v} or {ok:false, err}. The names (job,
// agency) are put in Hebrew by the caller. A worker number is needed unless he comes from an agency.
export function indFields(form) {
  const one = (k, n) => latinDigits(form.get(k) || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().substring(0, n);
  const no = one('ino', 12).replace(/[^0-9]/g, ''), dep = one('idep', 40), phone = one('iph', 20).replace(/[^0-9+]/g, ''), job = one('ijob', 60), agency = one('iagn', 60), ag = agency.length > 0;
  const deps = TBT_DEPTS.map((x) => x[0]).concat([IND_OTHER_DEP]);
  if (!ag && !no) return { ok: false, err: 'needNo' };
  if (deps.indexOf(dep) < 0) return { ok: false, err: 'needDep' };
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 9 || digits.length > 15) return { ok: false, err: 'needPhone' };
  if (job.length < 2) return { ok: false, err: 'needJob' };
  if (ag && agency.length < 2) return { ok: false, err: 'needAg' };  // Michael 11/10/2026: a box for the agency name, not a tick
  return { ok: true, v: { emp_no: no || null, dept: dep, phone, job, agency: ag ? agency : null } };
}
// The equipment declaration (08/11/2026, Michael sent the paper form "\u05d4\u05e6\u05d4\u05e8\u05d4 \u05e2\u05dc \u05e7\u05d1\u05dc\u05ea \u05e6\u05d9\u05d5\u05d3 \u05d5\u05d4\u05d7\u05d6\u05e8\u05ea\u05d5" and in the
// questionnaire: HR fills the items and quantities, the worker signs with the same signature; HR writes to whom
// it is returned; "build it"). Items with a quantity only; none = no declaration page, and the form says so.
// The worker reads the declaration in his language; the PDF page is the Hebrew form with the logo.
export const EQ_ITEMS = ['\u05e6\'\u05d9\u05e4 \u05d0\u05d9\u05e9\u05d9', '\u05e0\u05e2\u05dc\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4', '\u05d1\u05d2\u05d3\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4', '\u05db\u05dc\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4', '\u05de\u05e4\u05ea\u05d7\u05d5\u05ea'];
// Rows signed before the declaration existed: a resend says nothing about equipment (security review 08/11/2026).
export const EQ_SINCE = '2026-11-08';
export const EQ_TOOLS = 3, EQ_FREE = 2, EQ_RET_DEF = '\u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9';
export const EQ_L = {
  he: { t: '\u05d4\u05e6\u05d4\u05e8\u05d4 \u05e2\u05dc \u05e7\u05d1\u05dc\u05ea \u05e6\u05d9\u05d5\u05d3 \u05d5\u05d4\u05d7\u05d6\u05e8\u05ea\u05d5', dear: '\u05e2\u05d5\u05d1\u05d3/\u05ea \u05d9\u05e7\u05e8/\u05d4', welcome: '\u05d1\u05e8\u05d5\u05da \u05d4\u05d1\u05d0 \u05dc' + SITE.shortName,
    intro: '\u05e2\u05dd \u05db\u05e0\u05d9\u05e1\u05ea\u05da \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05e9\u05d5\u05d1 \u05dc\u05e0\u05d5 \u05dc\u05e6\u05d9\u05d9\u05d3 \u05d0\u05d5\u05ea\u05da \u05d1\u05db\u05dc \u05de\u05d4 \u05e9\u05e0\u05d3\u05e8\u05e9 \u05dc\u05e6\u05d5\u05e8\u05da \u05e2\u05d1\u05d5\u05d3\u05d4 \u05ea\u05e7\u05d9\u05e0\u05d4 \u05d5\u05d1\u05d8\u05d5\u05d7\u05d4, \u05dc\u05d4\u05dc\u05df \u05e4\u05d9\u05e8\u05d5\u05d8 \u05d4\u05e6\u05d9\u05d5\u05d3 \u05e9\u05e7\u05d9\u05d1\u05dc\u05ea:',
    d1: '\u05d9\u05d3\u05d5\u05e2 \u05dc\u05d9 \u05db\u05d9 \u05d1\u05d0\u05d7\u05e8\u05d9\u05d5\u05ea\u05d9 \u05dc\u05e9\u05de\u05d5\u05e8 \u05e2\u05dc \u05d4\u05e6\u05d9\u05d5\u05d3 \u05d5\u05e2\u05dc \u05ea\u05e7\u05d9\u05e0\u05d5\u05ea\u05d5 \u05d5\u05d7\u05d5\u05d1\u05ea\u05d9 \u05dc\u05e2\u05d3\u05db\u05df \u05e2\u05dc \u05db\u05dc \u05d0\u05d1\u05d3\u05df \u05d0\u05d5 \u05e0\u05d6\u05e7 \u05e9\u05dc \u05e6\u05d9\u05d5\u05d3 \u05d0\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d9\u05e9\u05d9\u05e8.',
    d2: '\u05d9\u05d3\u05d5\u05e2 \u05dc\u05d9 \u05db\u05d9 \u05d1\u05e1\u05d9\u05d5\u05dd \u05e2\u05d1\u05d5\u05d3\u05ea\u05d9 \u05e2\u05dc\u05d9 \u05dc\u05d4\u05d7\u05d6\u05d9\u05e8 \u05d0\u05ea \u05db\u05dc \u05d4\u05e6\u05d9\u05d5\u05d3 \u05d1\u05de\u05dc\u05d5\u05d0\u05d5 \u05dc{ret} \u05d5\u05db\u05d9 \u05d1\u05de\u05e7\u05e8\u05d4 \u05e9\u05dc \u05d0\u05d9 \u05d4\u05d7\u05d6\u05e8\u05ea \u05e6\u05d9\u05d5\u05d3 \u05e7\u05d9\u05d9\u05de\u05ea \u05dc' + SITE.shortName + ' \u05d4\u05d6\u05db\u05d5\u05ea \u05dc\u05d7\u05d9\u05d9\u05d1 \u05d0\u05d5\u05ea\u05d9 \u05d1\u05e2\u05dc\u05d5\u05ea \u05d4\u05e6\u05d9\u05d5\u05d3 \u05e9\u05dc\u05d0 \u05d4\u05d5\u05d7\u05d6\u05e8 \u05de\u05d2\u05de\u05e8 \u05d4\u05d7\u05e9\u05d1\u05d5\u05df \u05d1\u05d9\u05e0\u05d9 \u05d5\u05d1\u05d9\u05df \u05d4\u05d7\u05d1\u05e8\u05d4.',
    sig: '\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e9\u05dc\u05de\u05d8\u05d4 \u05d4\u05d9\u05d0 \u05d2\u05dd \u05e2\u05dc \u05d4\u05e6\u05d4\u05e8\u05d4 \u05d6\u05d5, \u05db\u05e9\u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3.' },
  ar: { t: '\u0625\u0642\u0631\u0627\u0631 \u0628\u0627\u0633\u062a\u0644\u0627\u0645 \u0627\u0644\u0645\u0639\u062f\u0627\u062a \u0648\u0625\u0639\u0627\u062f\u062a\u0647\u0627',
    d1: '\u0623\u0639\u0644\u0645 \u0623\u0646\u0646\u064a \u0645\u0633\u0624\u0648\u0644 \u0639\u0646 \u0627\u0644\u062d\u0641\u0627\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0639\u062f\u0627\u062a \u0648\u0633\u0644\u0627\u0645\u062a\u0647\u0627\u060c \u0648\u0623\u0646 \u0639\u0644\u064a\u0651 \u0625\u0628\u0644\u0627\u063a \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0639\u0646 \u0623\u064a \u0641\u0642\u062f\u0627\u0646 \u0623\u0648 \u0636\u0631\u0631 \u0641\u064a \u0627\u0644\u0645\u0639\u062f\u0627\u062a.',
    d2: '\u0623\u0639\u0644\u0645 \u0623\u0646\u0647 \u0639\u0646\u062f \u0627\u0646\u062a\u0647\u0627\u0621 \u0639\u0645\u0644\u064a \u064a\u062c\u0628 \u0639\u0644\u064a\u0651 \u0625\u0639\u0627\u062f\u0629 \u062c\u0645\u064a\u0639 \u0627\u0644\u0645\u0639\u062f\u0627\u062a \u0643\u0627\u0645\u0644\u0629 (\u0625\u0644\u0649: {ret})\u060c \u0648\u0623\u0646\u0647 \u0641\u064a \u062d\u0627\u0644 \u0639\u062f\u0645 \u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0645\u0639\u062f\u0627\u062a \u064a\u062d\u0642 \u0644\u062a\u0641\u0648\u063a\u0627\u0646 \u062e\u0635\u0645 \u062a\u0643\u0644\u0641\u062a\u0647\u0627 \u0645\u0646 \u0627\u0644\u062a\u0633\u0648\u064a\u0629 \u0627\u0644\u0646\u0647\u0627\u0626\u064a\u0629 \u0628\u064a\u0646\u064a \u0648\u0628\u064a\u0646 \u0627\u0644\u0634\u0631\u0643\u0629.',
    sig: '\u0627\u0644\u062a\u0648\u0642\u064a\u0639 \u0623\u062f\u0646\u0627\u0647 \u0647\u0648 \u0623\u064a\u0636\u0627 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0625\u0642\u0631\u0627\u0631\u060c \u0639\u0646\u062f \u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0639\u062f\u0627\u062a.' },
  ru: { t: '\u0414\u0435\u043a\u043b\u0430\u0440\u0430\u0446\u0438\u044f \u043e \u043f\u043e\u043b\u0443\u0447\u0435\u043d\u0438\u0438 \u0438 \u0432\u043e\u0437\u0432\u0440\u0430\u0442\u0435 \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u044f',
    d1: '\u041c\u043d\u0435 \u0438\u0437\u0432\u0435\u0441\u0442\u043d\u043e, \u0447\u0442\u043e \u044f \u043e\u0442\u0432\u0435\u0447\u0430\u044e \u0437\u0430 \u0441\u043e\u0445\u0440\u0430\u043d\u043d\u043e\u0441\u0442\u044c \u0438 \u0438\u0441\u043f\u0440\u0430\u0432\u043d\u043e\u0441\u0442\u044c \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u044f \u0438 \u043e\u0431\u044f\u0437\u0430\u043d(\u0430) \u0441\u043e\u043e\u0431\u0449\u0430\u0442\u044c \u043d\u0435\u043f\u043e\u0441\u0440\u0435\u0434\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u043c\u0443 \u0440\u0443\u043a\u043e\u0432\u043e\u0434\u0438\u0442\u0435\u043b\u044e \u043e \u043b\u044e\u0431\u043e\u0439 \u043f\u043e\u0442\u0435\u0440\u0435 \u0438\u043b\u0438 \u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0435\u043d\u0438\u0438 \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u044f.',
    d2: '\u041c\u043d\u0435 \u0438\u0437\u0432\u0435\u0441\u0442\u043d\u043e, \u0447\u0442\u043e \u043f\u043e \u043e\u043a\u043e\u043d\u0447\u0430\u043d\u0438\u0438 \u0440\u0430\u0431\u043e\u0442\u044b \u044f \u0434\u043e\u043b\u0436\u0435\u043d(\u043d\u0430) \u0432\u0435\u0440\u043d\u0443\u0442\u044c \u0432\u0441\u0451 \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u0435 \u043f\u043e\u043b\u043d\u043e\u0441\u0442\u044c\u044e (\u043a\u043e\u043c\u0443: {ret}), \u0438 \u0447\u0442\u043e \u0432 \u0441\u043b\u0443\u0447\u0430\u0435 \u043d\u0435\u0432\u043e\u0437\u0432\u0440\u0430\u0442\u0430 \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u044f \u0422\u0430\u043f\u0443\u0433\u0430\u043d \u0432\u043f\u0440\u0430\u0432\u0435 \u0443\u0434\u0435\u0440\u0436\u0430\u0442\u044c \u0435\u0433\u043e \u0441\u0442\u043e\u0438\u043c\u043e\u0441\u0442\u044c \u0438\u0437 \u043e\u043a\u043e\u043d\u0447\u0430\u0442\u0435\u043b\u044c\u043d\u043e\u0433\u043e \u0440\u0430\u0441\u0447\u0451\u0442\u0430 \u043c\u0435\u0436\u0434\u0443 \u043c\u043d\u043e\u0439 \u0438 \u043a\u043e\u043c\u043f\u0430\u043d\u0438\u0435\u0439.',
    sig: '\u041f\u043e\u0434\u043f\u0438\u0441\u044c \u043d\u0438\u0436\u0435 \u043e\u0442\u043d\u043e\u0441\u0438\u0442\u0441\u044f \u0438 \u043a \u044d\u0442\u043e\u0439 \u0434\u0435\u043a\u043b\u0430\u0440\u0430\u0446\u0438\u0438, \u0435\u0441\u043b\u0438 \u043e\u0431\u043e\u0440\u0443\u0434\u043e\u0432\u0430\u043d\u0438\u0435 \u0432\u044b\u0434\u0430\u043d\u043e.' },
  am: { t: '\u12e8\u1218\u1223\u122a\u12eb \u1218\u1240\u1260\u12eb \u12a5\u1293 \u1218\u1218\u1208\u123b \u121b\u1228\u130b\u1308\u132b',
    d1: '\u1218\u1223\u122a\u12eb\u12cd\u1295 \u12a5\u1293 \u1275\u12ad\u12ad\u1208\u129b \u12a0\u1220\u122b\u1229\u1295 \u12e8\u1218\u1320\u1260\u1245 \u1283\u120b\u134a\u1290\u1275 \u12a5\u1295\u12f3\u1208\u1265\u129d\u1363 \u12a5\u1295\u12f2\u1201\u121d \u121b\u1295\u129b\u12cd\u1295\u121d \u12e8\u1218\u1223\u122a\u12eb \u1218\u1325\u134b\u1275 \u12c8\u12ed\u121d \u1309\u12f3\u1275 \u1208\u1245\u122d\u1265 \u12a0\u1208\u1243\u12ec \u12e8\u121b\u1233\u12c8\u1245 \u130d\u12f4\u1273 \u12a5\u1295\u12f3\u1208\u1265\u129d \u12a0\u12cd\u1243\u1208\u1201\u1362',
    d2: '\u1225\u122b\u12ec\u1295 \u1235\u1328\u122d\u1235 \u1201\u1209\u1295\u121d \u1218\u1223\u122a\u12eb\u12ce\u127d \u1219\u1209 \u1260\u1219\u1209 \u1218\u1218\u1208\u1235 \u12a5\u1295\u12f3\u1208\u1265\u129d (\u1208: {ret})\u1363 \u12a5\u1293 \u1218\u1223\u122a\u12eb \u12ab\u120d\u1270\u1218\u1208\u1230 \u1273\u1351\u130b\u1295 \u12cb\u130b\u12cd\u1295 \u12a8\u1218\u1328\u1228\u123b \u1202\u1233\u1264 \u12e8\u1218\u1240\u1290\u1235 \u1218\u1265\u1275 \u12a5\u1295\u12f3\u1208\u12cd \u12a0\u12cd\u1243\u1208\u1201\u1362',
    sig: '\u12a8\u1273\u127d \u12eb\u1208\u12cd \u134a\u122d\u121b \u1218\u1223\u122a\u12eb \u1232\u1230\u1325 \u1208\u12da\u1205 \u121b\u1228\u130b\u1308\u132b\u121d \u1290\u12cd\u1362' },
  th: { t: '\u0e04\u0e33\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e01\u0e32\u0e23\u0e23\u0e31\u0e1a\u0e41\u0e25\u0e30\u0e04\u0e37\u0e19\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c',
    d1: '\u0e02\u0e49\u0e32\u0e1e\u0e40\u0e08\u0e49\u0e32\u0e17\u0e23\u0e32\u0e1a\u0e27\u0e48\u0e32\u0e02\u0e49\u0e32\u0e1e\u0e40\u0e08\u0e49\u0e32\u0e21\u0e35\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e14\u0e39\u0e41\u0e25\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c\u0e43\u0e2b\u0e49\u0e2d\u0e22\u0e39\u0e48\u0e43\u0e19\u0e2a\u0e20\u0e32\u0e1e\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19\u0e44\u0e14\u0e49 \u0e41\u0e25\u0e30\u0e15\u0e49\u0e2d\u0e07\u0e41\u0e08\u0e49\u0e07\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e07\u0e32\u0e19\u0e42\u0e14\u0e22\u0e15\u0e23\u0e07\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c\u0e2a\u0e39\u0e0d\u0e2b\u0e32\u0e22\u0e2b\u0e23\u0e37\u0e2d\u0e40\u0e2a\u0e35\u0e22\u0e2b\u0e32\u0e22', d2: '\u0e02\u0e49\u0e32\u0e1e\u0e40\u0e08\u0e49\u0e32\u0e17\u0e23\u0e32\u0e1a\u0e27\u0e48\u0e32\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e2a\u0e34\u0e49\u0e19\u0e2a\u0e38\u0e14\u0e01\u0e32\u0e23\u0e17\u0e33\u0e07\u0e32\u0e19\u0e15\u0e49\u0e2d\u0e07\u0e04\u0e37\u0e19\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14\u0e43\u0e2b\u0e49\u0e04\u0e23\u0e1a (\u0e04\u0e37\u0e19\u0e43\u0e2b\u0e49: {ret}) \u0e41\u0e25\u0e30\u0e2b\u0e32\u0e01\u0e44\u0e21\u0e48\u0e04\u0e37\u0e19\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c ' + SITE.brand + ' \u0e21\u0e35\u0e2a\u0e34\u0e17\u0e18\u0e34\u0e4c\u0e2b\u0e31\u0e01\u0e04\u0e48\u0e32\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c\u0e08\u0e32\u0e01\u0e40\u0e07\u0e34\u0e19\u0e07\u0e27\u0e14\u0e2a\u0e38\u0e14\u0e17\u0e49\u0e32\u0e22\u0e23\u0e30\u0e2b\u0e27\u0e48\u0e32\u0e07\u0e02\u0e49\u0e32\u0e1e\u0e40\u0e08\u0e49\u0e32\u0e01\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e29\u0e31\u0e17',
    sig: '\u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e14\u0e49\u0e32\u0e19\u0e25\u0e48\u0e32\u0e07\u0e43\u0e0a\u0e49\u0e01\u0e31\u0e1a\u0e04\u0e33\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e19\u0e35\u0e49\u0e14\u0e49\u0e27\u0e22 \u0e40\u0e21\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e01\u0e32\u0e23\u0e23\u0e31\u0e1a\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c' },
};
// Pure. The equipment HR typed: {items:[{n,q,d?}], ret} or null when nothing was handed over.
export function equipFields(form) {
  const one = (k, n) => latinDigits(form.get(k) || '').replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().substring(0, n);
  const qty = (k) => { const v = one(k, 6); if (!/^[0-9]{1,3}$/.test(v)) return 0; const n = parseInt(v, 10); return n > 0 ? n : 0; };
  const items = [];
  EQ_ITEMS.forEach((n, i) => { const q = qty('eqq' + i); if (!q) return; const d = i === EQ_TOOLS ? one('eqd' + i, 80) : ''; items.push(d ? { n, q, d } : { n, q }); });
  for (let i = 0; i < EQ_FREE; i++) { const n = one('eqn' + i, 40), q = qty('eqf' + i); if (n.length >= 2 && q) items.push({ n, q }); }
  if (!items.length) return null;
  return { items, ret: one('eqr', 40) || EQ_RET_DEF };
}
const fillRet = (s, ret, f) => String(s).split('{ret}').map(f).join(ret);
// The equipment block on the worker's page: HR's table (Hebrew), then the declaration in the worker's language.
// 09/11/2026 (Michael: "מאשר", on making HR choose): an empty box was read as "no equipment" though HR may have
// skipped it. HR now picks one of two (eqc = yes / no, required on the page). Pure: null = fine, or the Hebrew error.
// A form without eqc (a page opened before this change) passes as before.
export function equipCheck(eqc, eq) {
  const c = String(eqc || '');
  if (!c) return null;
  if (c !== 'yes' && c !== 'no') return '\u05d1\u05d7\u05d9\u05e8\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d4 \u05d1\u05d4\u05e6\u05d4\u05e8\u05ea \u05d4\u05e6\u05d9\u05d5\u05d3.';
  if (c === 'yes' && !eq) return '\u05e1\u05d5\u05de\u05df "\u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3" \u05d0\u05d1\u05dc \u05dc\u05d0 \u05e0\u05e8\u05e9\u05de\u05d4 \u05db\u05de\u05d5\u05ea \u05dc\u05d0\u05e3 \u05e4\u05e8\u05d9\u05d8. \u05d9\u05e9 \u05dc\u05e8\u05e9\u05d5\u05dd \u05db\u05de\u05d5\u05ea, \u05d0\u05d5 \u05dc\u05e1\u05de\u05df "\u05dc\u05d0 \u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3".';
  if (c === 'no' && eq) return '\u05e1\u05d5\u05de\u05df "\u05dc\u05d0 \u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3" \u05d0\u05d1\u05dc \u05e0\u05e8\u05e9\u05de\u05d5 \u05db\u05de\u05d5\u05d9\u05d5\u05ea. \u05d9\u05e9 \u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05ea \u05d4\u05db\u05de\u05d5\u05d9\u05d5\u05ea, \u05d0\u05d5 \u05dc\u05e1\u05de\u05df "\u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3".';
  return null;
}
export function equipBox(lang, L) {
  const E = EQ_L[lang] || EQ_L.he, st = 'box-sizing:border-box;font-size:16px;padding:8px;border:1px solid #d1d5db;border-radius:8px';
  const qIn = (nm) => '<input name="' + nm + '" id="' + nm + '" inputmode="numeric" maxlength="3" autocomplete="off" dir="ltr" aria-label="\u05db\u05de\u05d5\u05ea" placeholder="0" style="' + st + ';width:72px;text-align:center">';
  const row = (lab, inp) => '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><div style="flex:1">' + lab + '</div>' + inp + '</div>';
  return '<div id="eqbox" style="border:2px solid #1e3a8a;border-radius:8px;padding:10px 12px;margin-bottom:12px">'
    + '<div dir="rtl" lang="he"><div style="font-weight:700;color:#1e3a8a">' + esc(EQ_L.he.t) + '</div>'
    + '<div style="font-size:13px;color:#6b7280;margin-bottom:6px">\u05de\u05de\u05dc\u05d0\u05d9\u05dd \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9. \u05d7\u05d5\u05d1\u05d4 \u05dc\u05d1\u05d7\u05d5\u05e8 \u05d0\u05d7\u05ea:</div>' + '<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-weight:700"><input type="radio" name="eqc" value="yes" required style="width:22px;height:22px">\u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3 (\u05dc\u05e8\u05e9\u05d5\u05dd \u05db\u05de\u05d5\u05ea \u05dc\u05db\u05dc \u05e4\u05e8\u05d9\u05d8)</label>' + '<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-weight:700"><input type="radio" name="eqc" value="no" required style="width:22px;height:22px">\u05dc\u05d0 \u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3</label>' + '<div style="font-size:13px;color:#6b7280;margin:6px 0">\u05db\u05de\u05d5\u05ea \u05dc\u05db\u05dc \u05e4\u05e8\u05d9\u05d8 \u05e9\u05e0\u05de\u05e1\u05e8:</div>'
    + EQ_ITEMS.map((n, i) => row('<label for="eqq' + i + '">' + esc(n) + '</label>' + (i === EQ_TOOLS ? '<input name="eqd' + i + '" id="eqd' + i + '" maxlength="80" autocomplete="off" placeholder="\u05e4\u05d9\u05e8\u05d5\u05d8 \u05db\u05dc\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4" aria-label="\u05e4\u05d9\u05e8\u05d5\u05d8 \u05db\u05dc\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4" style="' + st + ';width:100%;margin-top:4px">' : ''), qIn('eqq' + i))).join('')
    + Array.from({ length: EQ_FREE }, (_, i) => row('<input name="eqn' + i + '" id="eqn' + i + '" maxlength="40" autocomplete="off" placeholder="\u05e4\u05e8\u05d9\u05d8 \u05e0\u05d5\u05e1\u05e3" aria-label="\u05e4\u05e8\u05d9\u05d8 \u05e0\u05d5\u05e1\u05e3" style="' + st + ';width:100%">', qIn('eqf' + i))).join('')
    + '<label for="eqr" style="display:block;font-weight:700;margin:8px 0 4px">\u05de\u05d7\u05d6\u05d9\u05e8\u05d9\u05dd \u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc</label><input name="eqr" id="eqr" maxlength="40" autocomplete="off" value="' + esc(EQ_RET_DEF) + '" style="' + st + ';width:100%"></div>'
    + '<div dir="' + L.dir + '" lang="' + lang + '" style="background:#f9fafb;border-radius:6px;padding:8px 10px;margin-top:10px;font-size:14px"><div style="font-weight:700">' + esc(E.t) + '</div>'
    + '<p style="margin:6px 0">' + esc(E.d1) + '</p><p style="margin:6px 0">' + fillRet(E.d2, '<span class="eqret">' + esc(EQ_RET_DEF) + '</span>', esc) + '</p>'
    + '<div style="font-size:12px;color:#6b7280">' + esc(E.sig) + '</div></div></div>';
}
export const EQ_SCRIPT = '(function(){var r=document.getElementById("eqr");if(!r)return;var f=function(){var v=r.value.trim()||' + JSON.stringify(EQ_RET_DEF) + ';Array.prototype.forEach.call(document.querySelectorAll(".eqret"),function(s){s.textContent=v;});};r.addEventListener("input",f);f();})();';
// The declaration page of the signed PDF: the paper form, filled in, with the same signature.
export function equipPage(row, sigB64, when, readName) {
  const e = row && row.equip, H = EQ_L.he;
  if (!e || !Array.isArray(e.items) || !e.items.length) return '';
  const td = 'border:1px solid #999;padding:6px 10px';
  const tr = (k, v) => '<tr><td style="' + td + ';font-weight:bold">' + k + '</td><td style="' + td + '">' + v + '</td></tr>';
  return '<div style="page-break-before:always;break-before:page">'
    + '<img alt="' + SITE.shortName + '" style="height:56px;float:left;margin:0 0 8px 12px" src="data:image/jpeg;base64,' + LOGO_JPG + '">'
    + '<h1 style="clear:both;font-size:18px;margin:12px 0;text-align:center;text-decoration:underline">' + esc(H.t) + '</h1>'
    + '<p style="font-weight:bold;margin:4px 0">' + esc(H.dear) + '</p><p style="font-weight:bold;margin:4px 0">' + esc(H.welcome) + '</p>'
    + '<p>' + esc(H.intro) + '</p>'
    + '<table style="border-collapse:collapse;width:100%;margin:8px 0 16px"><tr><th style="' + td + '">\u05e4\u05e8\u05d9\u05d8</th><th style="' + td + ';width:90px">\u05db\u05de\u05d5\u05ea</th></tr>'
    + e.items.map((x) => '<tr><td style="' + td + '">' + esc(x.n) + (x.d ? ': ' + esc(x.d) : '') + '</td><td style="' + td + ';text-align:center">' + esc(String(x.q)) + '</td></tr>').join('') + '</table>'
    + '<div style="font-weight:bold;text-decoration:underline;margin-bottom:6px">\u05d4\u05e6\u05d4\u05e8\u05d4</div>'
    + '<p>' + esc(H.d1) + '</p><p>' + fillRet(H.d2, '<b>' + esc(e.ret || EQ_RET_DEF) + '</b>', esc) + '</p>'
    + (readName ? '<p style="color:#555">\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e7\u05e8\u05d0 \u05d0\u05ea \u05d4\u05d4\u05e6\u05d4\u05e8\u05d4 \u05d1' + esc(readName) + '.</p>' : '')
    + '<table style="border-collapse:collapse;margin:16px 0">'
    + tr('\u05ea\u05d0\u05e8\u05d9\u05da', esc(fdate(when.day))) + tr('\u05e9\u05dd', esc(row.emp_name || '')) + tr('\u05de\u05e1\' \u05ea.\u05d6.', esc(row.id_no || ''))
    + tr('\u05d7\u05ea\u05d9\u05de\u05d4', '<img alt="\u05d7\u05ea\u05d9\u05de\u05d4" style="height:90px;max-width:260px" src="data:image/png;base64,' + sigB64 + '">')
    + '</table></div>';
}
export const BY_L = { he: '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d5\u05db\u05df \u05e2\u05dc \u05d9\u05d3\u05d9', ar: '\u0623\u0639\u062f\u0651 \u0627\u0644\u0646\u0645\u0648\u0630\u062c', ru: '\u0424\u043e\u0440\u043c\u0443 \u043f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u0438\u043b', am: '\u1245\u1339\u1295 \u12eb\u12d8\u130b\u1300\u12cd', th: '\u0e08\u0e31\u0e14\u0e17\u0e33\u0e41\u0e1a\u0e1a\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e42\u0e14\u0e22' };

// Read aloud (10/10/2026, Michael: "\u05de\u05d0\u05e9\u05e8 \u05d4\u05de\u05dc\u05e6\u05d5\u05ea"). First version: the phone's own voices
// (speechSynthesis). Michael the same day: "\u05d4\u05d3\u05d9\u05d1\u05d5\u05d1 \u05dc\u05d0 \u05d8\u05d5\u05d1, \u05db\u05de\u05d5 \u05e8\u05d5\u05d1\u05d5\u05d8, \u05d7\u05d9\u05d9\u05d1 \u05dc\u05d4\u05d9\u05d5\u05ea \u05d9\u05d5\u05ea\u05e8 \u05de\u05e7\u05e6\u05d5\u05e2\u05d9 \u05db\u05de\u05d5
// \u05de\u05d3\u05e8\u05d9\u05da \u05de\u05d3\u05d1\u05e8, \u05d1\u05e0\u05d5\u05e1\u05e3 \u05d4\u05d5\u05d0 \u05de\u05e7\u05e8\u05d9\u05d0 \u05de\u05e1\u05e4\u05e8 \u05d8\u05d5\u05e4\u05e1". So the voice now comes from Gemini TTS (the key the
// server already holds; Hebrew, Arabic, Russian and Amharic, free tier, paid about $0.04 for three
// minutes): /api/talk?op=say streams it, the page plays it as it arrives, and the phone's voice is
// only the fallback when the server voice fails. What is read is speechText: no form numbers, no
// "2.1." in front of a line.
export const SPEAK = {
  he: { listen: '\u05d4\u05e7\u05e8\u05d0 \u05d1\u05e7\u05d5\u05dc', stop: '\u05e2\u05e6\u05d5\u05e8', tag: ['he', 'iw'] },
  ar: { listen: '\u0627\u0633\u062a\u0645\u0639', stop: '\u0625\u064a\u0642\u0627\u0641', tag: ['ar'] },
  ru: { listen: '\u041f\u0440\u043e\u0441\u043b\u0443\u0448\u0430\u0442\u044c', stop: '\u0421\u0442\u043e\u043f', tag: ['ru'] },
  am: { listen: '\u12a0\u12f3\u121d\u1325', stop: '\u12a0\u1241\u121d', tag: ['am'] },
  th: { listen: '\u0e1f\u0e31\u0e07\u0e40\u0e2a\u0e35\u0e22\u0e07\u0e2d\u0e48\u0e32\u0e19', stop: '\u0e2b\u0e22\u0e38\u0e14', tag: ['th'] },
};
export const TTS_MODEL = 'gemini-3.8-flash-tts';
// Charon: Gemini's "informative" voice, a calm male voice that reads like an instructor.
// TTS_VOICE / TTS_MODEL in the environment override both without a deploy.
export const TTS_VOICE = 'Charon';
export const TTS_LANG = { he: 'he-IL', ar: 'ar', ru: 'ru-RU', am: 'am-ET', th: 'th-TH' };
export const TTS_MAX = 12000;  // the full induction form 08.02.01: 7,900 characters in Hebrew, 11,500 in Russian (10/10/2026)
// The words to speak. A form number ("(\u05d8\u05d5\u05e4\u05e1 08.02.01)", "08.01") means nothing said aloud, and a
// line number ("2.1.") is read as "two point one"; both go. Each line ends in a stop, so the voice
// pauses between rules instead of running them together; " - " becomes a comma.
export function speechText(title, body) {
  const strip = (v) => String(v || '')
    .replace(/\([^()]*\d{1,2}\.\d{2}(?:\.\d{1,2})*[^()]*\)/g, ' ')
    .replace(/(?:\u05dc\u05e4\u05d9\s+)?(?:\u05d8\u05d5\u05e4\u05e1|\u05e0\u05d5\u05d4\u05dc|form|\u0444\u043e\u0440\u043c\u0430|\u0646\u0645\u0648\u0630\u062c)\s*\d{1,2}(?:\.\d{1,2})+/gi, ' ')
    .replace(/(^|[\s(])\d{1,2}\.\d{2}\.\d{1,2}(?=[\s).,]|$)/g, '$1');
  return (strip(title) + '\n' + strip(body)).split('\n')
    .map((l) => l.replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|[-*])\s+/, '').replace(/\s+-\s+/g, ', ').replace(/\s+/g, ' ').trim())
    .filter((l) => /[^\s.,:;()-]/.test(l))
    .map((l) => (/[.!?:;,\u060c\u061f\u1362]$/.test(l) ? l : l + '.'))
    .join('\n').substring(0, TTS_MAX);
}
export function spokenOf(talk, lang) { const x = textOf(talk, lang); return speechText(x.title, x.body); }
// Read aloud in parts (16/10/2026, BACKLOG 14.10): the whole induction form was one stream of
// about 10 minutes, 35MB, all decoded and queued on the phone at once. Now the page asks for
// part 0, learns how many there are (X-TTS-Parts), and asks for the next one only when less
// than about 25 seconds are left to play. A part ends at a line, or at a sentence when one line
// is longer than a part, so the voice never stops mid-word. Each part has its own cache entry.
export const SAY_PART = 1500;
export function sayParts(text, max) {
  const lim = max || SAY_PART, out = [];
  let cur = '';
  for (const line of String(text || '').split('\n')) {
    let l = line;
    while (l.length > lim) {
      let k = Math.max(l.lastIndexOf('. ', lim), l.lastIndexOf(', ', lim), l.lastIndexOf(' ', lim));
      k = k < lim / 2 ? lim : k + 1;
      if (cur) { out.push(cur); cur = ''; }
      out.push(l.substring(0, k).trim()); l = l.substring(k).trim();
    }
    if (!l) continue;
    if (cur && cur.length + 1 + l.length > lim) { out.push(cur); cur = l; } else cur = cur ? cur + '\n' + l : l;
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}
// One part of text, or the whole when part is not given (a page or player from before parts).
function sayPart(env, text, lang, ctx, part, extra) {
  if (part === null || part === undefined || part === '') return sayStream(env, text, lang, ctx, extra);
  const parts = sayParts(text), i = Number(part);
  const H = Object.assign({ 'X-TTS-Parts': String(parts.length), 'Access-Control-Expose-Headers': 'X-TTS-Parts' }, extra || {});
  if (!Number.isInteger(i) || i < 0 || i >= parts.length) return new Response('{"error":"part"}', { status: 404, headers: Object.assign({}, H, { 'Content-Type': 'application/json' }) });
  return sayStream(env, parts[i], lang, ctx, H);
}
const GEM = 'https://generativelanguage.googleapis.com/v1beta';
// The stream from Gemini, untouched: decoding base64 audio here would cost more CPU than the free
// plan's 10ms. The page decodes. The current API (interactions) first; generateContent with
// responseModalities AUDIO if that is refused, so a change on Google's side degrades, not breaks.
// The time limit is on the answer's headers only (15/10/2026, B2): with FETCH_MS on the whole fetch, the
// signal stayed on the streamed body and cut a long read-aloud at 20 seconds, with its cached copy.
export async function headFetch(u, o, ms) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms || FETCH_MS);
  try { return await fetch(u, { ...(o || {}), signal: ac.signal }); } finally { clearTimeout(tm); }
}
// mime (13/11/2026, the voice-reply trial): another output the interactions API may give (audio/mpeg, audio/ogg); the
// generateContent fallback always answers PCM, and ssePcm reports which one came.
export async function ttsUpstream(env, text, lang, mime) {
  if (!env.GEMINI_API_KEY) return { status: 503, err: 'no key' };
  const model = env.TTS_MODEL || TTS_MODEL, voice = env.TTS_VOICE || TTS_VOICE;
  const H = { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY };
  let r = await headFetch(GEM + '/interactions', { method: 'POST', headers: H, body: JSON.stringify({
    model, stream: true, input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
    response_format: mime ? { type: 'audio', mime_type: mime } : { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
    generation_config: { speech_config: [{ voice, language: TTS_LANG[lang] || 'he-IL' }] } }) });
  if (r.ok && r.body) return { r };
  const e1 = r.status + ' ' + String(await r.text().catch(() => '')).substring(0, 160);
  r = await headFetch(GEM + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse', { method: 'POST', headers: H, body: JSON.stringify({
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }) });
  if (r.ok && r.body) return { r };
  return { status: 502, err: 'interactions ' + e1 + ' | generate ' + r.status + ' ' + String(await r.text().catch(() => '')).substring(0, 160) };
}
// A whole audio file on the server (13/11/2026, ideas-lab 37: a voice reply to Michael on WhatsApp in Hebrew; the Workers AI
// models were tried first: MeloTTS refuses Hebrew, Aura-1 reads it as English, "not understood"). Pure: the SSE text of
// ttsUpstream -> {pcm, rate}, every base64 audio part wherever the API puts it (as PLAYER does), 16-bit little-endian.
export function ssePcm(sse) {
  const parts = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const m = String(o.mime_type || o.mimeType || '');
    if (typeof o.data === 'string' && o.data.length > 8 && (/audio/i.test(m) || o.type === 'audio')) {
      const r = +(o.sample_rate || o.sampleRate || 0) || +((/rate=(\d+)/.exec(m) || [])[1] || 0);
      parts.push({ d: o.data, r, m });
      return;
    }
    for (const k in o) if (k !== 'data') walk(o[k]);
  };
  String(sse || '').split('\n').forEach((l) => {
    const t = l.replace(/^data:\s*/, '').trim();
    if (!t || t[0] !== '{' && t[0] !== '[') return;
    try { walk(JSON.parse(t)); } catch (e) { /* not a JSON event */ }
  });
  const bufs = parts.map((p) => Uint8Array.from(atob(p.d), (c) => c.charCodeAt(0)));
  const n = bufs.reduce((a, b) => a + b.length, 0), pcm = new Uint8Array(n);
  let o = 0; bufs.forEach((b) => { pcm.set(b, o); o += b.length; });
  return { pcm, rate: (parts.find((p) => p.r) || {}).r || 24000, mime: ((parts[0] || {}).m || '').split(';')[0].trim().toLowerCase() };
}
// Pure: 16-bit mono PCM -> a WAV file (a 44-byte header).
export function wavOf(pcm, rate) {
  const out = new Uint8Array(44 + pcm.length), v = new DataView(out.buffer);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) out[o + i] = t.charCodeAt(i); };
  s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); s(8, 'WAVE'); s(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}
// The whole reading as a WAV file, or {error}.
export async function ttsWav(env, text, lang, mime) {
  const up = await ttsUpstream(env, text, lang || 'he', mime);
  if (!up.r) return { error: up.err || ('status ' + up.status) };
  const { pcm, rate, mime: got } = ssePcm(await up.r.text());
  if (!pcm.length) return { error: 'no audio in the answer' };
  // an encoded answer (mp3, ogg) is a file already; only raw PCM is wrapped
  if (got && !/l16|pcm|wav/.test(got)) return { bytes: pcm, rate, mime: got };
  return { bytes: wavOf(pcm, rate), rate, mime: 'audio/wav' };
}
const SAY_H = { 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
// The same text in the same voice is the same audio: kept in the edge cache for a week, so a
// department of 40 costs one generation. Best effort: no cache, no harm.
async function sayStream(env, text, lang, ctx, extra) {
  const H = Object.assign({}, SAY_H, extra || {});
  let cache = null, key = null;
  try {
    cache = (typeof caches !== 'undefined' && caches.default) || null;
    if (cache) {
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([env.TTS_MODEL || TTS_MODEL, env.TTS_VOICE || TTS_VOICE, lang, text].join('|'))));
      key = new Request('https://tts-cache.' + SITE.host + '/' + Array.from(d.slice(0, 16)).map((b) => b.toString(16).padStart(2, '0')).join(''));
      const hit = await cache.match(key);
      if (hit && hit.body) return new Response(hit.body, { headers: Object.assign({}, H, { 'X-TTS': 'cache' }) });
    }
  } catch (e) { cache = null; }
  const up = await ttsUpstream(env, text, lang);
  if (!up.r) return new Response(JSON.stringify({ error: up.err }), { status: up.status, headers: Object.assign({}, H, { 'Content-Type': 'application/json' }) });
  let body = up.r.body;
  if (cache && key && ctx && typeof ctx.waitUntil === 'function') {
    const [a, b] = body.tee();
    body = a;
    ctx.waitUntil(cache.put(key, new Response(b, { headers: { 'Content-Type': SAY_H['Content-Type'], 'Cache-Control': 'public, max-age=604800' } })).catch(() => {}));
  }
  return new Response(body, { headers: Object.assign({}, H, { 'Cache-Control': 'no-store', 'X-TTS': 'gemini' }) });
}
async function sayTalk(env, tok, want, g, ctx, cookie, part) {
  const t = await readTok(env, tok, g);
  if (t.error) return new Response('{"error":"link"}', { status: 403, headers: { 'Content-Type': 'application/json' } });
  const talk = await getTalk(env, t.id);
  if (!talk || talk.s !== S_PUB || !permOk(t, talk) || isClosed(talk) || talk.kind === KIND_CTR) return new Response('{"error":"talk"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  if (!(await codeGate(env, talk, cookie)).ok) return new Response('{"error":"code"}', { status: 403, headers: { 'Content-Type': 'application/json' } });
  const lang = textOf(talk, langOf(want)).lang;
  return sayPart(env, spokenOf(talk, lang), lang, ctx, part);
}
// The player, one copy: inlined in the worker's page and served at ?op=player to the app's
// "listen" button. Reads Server-Sent Events (or one JSON), finds every base64 audio part
// wherever the API puts it, and queues 16-bit PCM on an AudioContext as it arrives.
export const PLAYER = `(function(){if(window.tapSay)return;
function b64(s){var b=atob(s),n=b.length,u=new Uint8Array(n);for(var i=0;i<n;i++)u[i]=b.charCodeAt(i);return u;}
function audios(o,out){if(!o||typeof o!=='object')return;if(Array.isArray(o)){for(var i=0;i<o.length;i++)audios(o[i],out);return;}
var m=String(o.mime_type||o.mimeType||'');if(typeof o.data==='string'&&o.data.length>8&&(/audio/i.test(m)||o.type==='audio')){out.push({d:o.data,m:m,r:+(o.sample_rate||o.sampleRate||0)});return;}
for(var k in o)if(k!=='data')audios(o[k],out);}
window.tapSay=function(o){var AC=window.AudioContext||window.webkitAudioContext;
if(!AC){if(o.onFail)o.onFail('noaudio');return{stop:function(){}};}
try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(e){}
var ac=o.ac||new AC(),ctl=window.AbortController?new AbortController():null,at=0,got=0,live=0,done=false,stopped=false,carry=null,srcs=[];
try{ac.resume();}catch(e){}
function fin(){if(stopped)return;stopped=true;try{if(ctl)ctl.abort();}catch(e){}for(var k=0;k<srcs.length;k++){try{srcs[k].stop();}catch(e){}}srcs=[];try{ac.close();}catch(e){}}
function ended(){if(done&&!live&&!stopped){fin();if(o.onEnd)o.onEnd();}}
function play(a){var u=b64(a.d),off=0;if(stopped)return;
if(u.length>44&&u[0]===82&&u[1]===73&&u[2]===70&&u[3]===70)off=44;
if(carry){var t=new Uint8Array(carry.length+u.length-off);t.set(carry);t.set(u.subarray(off),carry.length);u=t;off=0;carry=null;}
var n=(u.length-off)>>1;if((u.length-off)&1)carry=u.slice(u.length-1);if(!n)return;
var rate=a.r||+((/rate=(\\d+)/.exec(a.m)||[])[1])||24000,buf=ac.createBuffer(1,n,rate),ch=buf.getChannelData(0),dv=new DataView(u.buffer,u.byteOffset+off,n*2);
for(var i=0;i<n;i++)ch[i]=dv.getInt16(i*2,true)/32768;
var s=ac.createBufferSource();s.buffer=buf;s.connect(ac.destination);var st=Math.max(ac.currentTime+0.08,at);s.start(st);at=st+buf.duration;got++;live++;srcs.push(s);
s.onended=function(){live--;srcs=srcs.filter(function(x){return x!==s;});ended();};}
function feed(x){var j;try{j=JSON.parse(x);}catch(e){return;}var out=[];audios(j,out);for(var i=0;i<out.length;i++)play(out[i]);}
function lines(b,last){var p=b.split('\\n'),rest=last?'':p.pop();for(var i=0;i<p.length;i++){var l=p[i].replace(/\\r$/,'');if(l.indexOf('data:')===0)feed(l.slice(5).trim());}return rest;}
var parts=1,LEAD=25;
function wait(n){if(stopped)return;if(at-ac.currentTime<LEAD)load(n);else setTimeout(function(){wait(n);},1000);}
function load(i){var q=o.req?o.req(i):{url:o.url,init:o.init},init=q.init||{};if(ctl)init.signal=ctl.signal;
fetch(q.url,init).then(function(r){if(!r.ok)throw new Error('http '+r.status);if(o.req&&!i)parts=Math.max(1,+(r.headers.get('x-tts-parts')||1)||1);var ct=r.headers.get('content-type')||'',sse=/event-stream/.test(ct);
if(!sse||!r.body||!r.body.getReader)return r.text().then(function(t){if(sse)lines(t,true);else feed(t);});
var rd=r.body.getReader(),dec=new TextDecoder(),b='';
function pump(){return rd.read().then(function(x){if(x.done){lines(b,true);return;}b=lines(b+dec.decode(x.value,{stream:true}),false);return pump();});}
return pump();}).then(function(){if(stopped)return;if(i+1<parts){wait(i+1);return;}done=true;if(!got){fin();if(o.onFail)o.onFail('empty');}else ended();},
function(e){if(stopped)return;done=true;if(!got){fin();if(o.onFail)o.onFail(String(e&&e.message||e));}else ended();});}
load(0);
return{stop:fin};};})();`;
export const speakScript = (lang, text) => `(function(){
  var b=document.getElementById('say'),f=document.getElementById('f'),S=window.speechSynthesis,AC=window.AudioContext||window.webkitAudioContext;
  if(!b||!f)return;
  var W=${JSON.stringify(SPEAK[lang] || SPEAK.he)},TX=${JSON.stringify(String(text || '')).replace(/</g, '\\u003c')},v=null,on=false,cur=null;
  var url='/api/talk?op=say&k='+encodeURIComponent(f.k.value)+'&l='+encodeURIComponent(f.l.value)+(f.g?'&g=1':'');
  function pick(){v=null;var vs=(S&&S.getVoices&&S.getVoices())||[];for(var i=0;i<vs.length&&!v;i++){var l=String(vs[i].lang||'').toLowerCase();for(var k=0;k<W.tag.length;k++)if(l.indexOf(W.tag[k])===0){v=vs[i];break;}}b.style.display=(AC&&window.tapSay)||v?'':'none';}
  pick();if(S&&S.addEventListener)S.addEventListener('voiceschanged',pick);
  function idle(){on=false;cur=null;b.textContent='\\ud83d\\udd0a '+W.listen;}
  function phone(){if(!on)return;if(!S||!v||typeof SpeechSynthesisUtterance==='undefined'){idle();return;}var u=new SpeechSynthesisUtterance(TX);u.voice=v;u.lang=v.lang;u.rate=0.95;u.onend=idle;u.onerror=idle;S.cancel();S.speak(u);}
  b.addEventListener('click',function(){
    if(on){if(cur)cur.stop();if(S)S.cancel();idle();return;}
    on=true;b.textContent='\\u23f9 '+W.stop;
    if(AC&&window.tapSay)cur=window.tapSay({url:url,req:function(i){return{url:url+'&s='+i};},onEnd:idle,onFail:function(){cur=null;phone();}});else phone();
  });
})();`;
export const langOf = (l) => (Object.prototype.hasOwnProperty.call(LANGS, l) ? l : 'he');
// The text a worker reads in lang: the translation (first line = title) when
// there is one, else the Hebrew. lang comes back as what was actually shown.
export function textOf(talk, lang) {
  const tr = lang !== 'he' && String((talk && talk['body_' + lang]) || '').trim();
  if (!tr) return { lang: 'he', title: talk.title || '', body: talk.body || '' };
  const i = tr.indexOf('\n');
  return i < 0 ? { lang, title: tr, body: '' } : { lang, title: tr.substring(0, i).trim(), body: tr.substring(i + 1).trim() };
}
// SHA-256 of the version the worker saw (Michael 03/10/2026: "hash, yes"). The app
// computes the same (_tbtTextHash) and marks a signature on an older version.
export async function textHash(talk, lang) {
  const x = textOf(talk, lang);
  const data = new TextEncoder().encode(JSON.stringify([x.lang, x.title, x.body, String((talk && talk.file_url) || '')]));
  const h = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const langsOf = (talk) => ['he'].concat(['ar', 'ru', 'am', 'th'].filter((l) => String((talk && talk['body_' + l]) || '').trim()));

export function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function sbH(env, extra) {
  const k = sbKey(env);
  return { ...sbHdr(k), ...(extra || {}) };
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).substring(2, 6); }
function fdate(d) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
export function deviceOf(ua) {
  ua = String(ua || '');
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return 'tablet';
  if (/Mobile|iPhone|Android/i.test(ua)) return 'phone';
  return 'other';
}

// Who did not sign, to the department managers (14/10/2026, Michael in the questionnaire: "\u05de\u05d9 \u05dc\u05d0 \u05d7\u05ea\u05dd
// \u05dc\u05de\u05e0\u05d4\u05dc\u05d9\u05dd"). A worker's training department (TBT_DEPTS) -> the department of the department report,
// whose managers (recipients sheet, part 1) get the mail; packing goes with production, as in
// AREA_DEPT (Michael, 29/09/2026). A worker in no training department is listed to the manager only.
export const TBT_REPORT = SITE.tbtReport;
// Leading zeros do not count (15/10/2026, A7): "012345678" on a card is "12345678" typed. index.html _tbtIdKey is the same.
export const idKey = (v) => { const s = latinDigits(v).replace(/[^0-9a-z]/gi, '').toLowerCase(); return /^\d+$/.test(s) ? s.replace(/^0+/, '') : s; };
const nameKey = (v) => plainQuotes(String(v || '').replace(/\s+/g, ' ').trim());
// Pure. emps: rows of emp (id, n, dep, eid, left_d); reads: the talk's signatures (emp_id, id_no, emp_name).
// Annual / quality: signed = the typed ID is the one on the card; otherwise by emp_id.
// A card with no ID (15/10/2026, A6) was always "did not sign": now the exact name typed counts, and a
// card with no ID and no such name is listed apart, "cannot check", not as a worker who did not sign.
export function missingByDept(talk, emps, reads, today) {
  const typed = TYPED_KINDS.indexOf(talk && talk.kind) >= 0;
  const ids = new Set(), eids = new Set(), names = new Set();
  (reads || []).forEach((x) => { if (x && x.emp_id != null) ids.add(String(x.emp_id)); if (x && x.id_no) eids.add(idKey(x.id_no)); if (x && x.emp_name) names.add(nameKey(x.emp_name)); });
  const groups = {}, noDept = [], noId = {}, noIdNoDept = [];
  (emps || []).forEach((e) => {
    if (!e || e.id == null) return;
    if (/^\d{4}-\d{2}-\d{2}/.test(String(e.left_d || '')) && String(e.left_d).slice(0, 10) <= today) return;
    if (talk && talk.dept && !deptMatch(talk.dept, e.dep)) return;
    const eid = typed ? idKey(e.eid) : '';
    if (ids.has(String(e.id)) || (typed && eid && eids.has(eid))) return;
    if (typed && !eid && e.n && names.has(nameKey(e.n))) return;
    const td = TBT_DEPTS.find((x) => x[0] === e.dep || x[1].indexOf(String(e.dep || '')) >= 0);
    const rd = td && TBT_REPORT[td[0]];
    // the card id rides along unseen (not in any JSON): two workers may share a name (26/12/2026)
    const w = Object.defineProperty({ n: e.n || '-', dep: e.dep || '' }, 'id', { value: String(e.id) });
    if (typed && !eid) { if (rd) (noId[rd] = noId[rd] || []).push(w); else noIdNoDept.push(w); return; }
    if (rd) (groups[rd] = groups[rd] || []).push(w); else noDept.push(w);
  });
  Object.values(groups).concat([noDept, noIdNoDept], Object.values(noId)).forEach((l) => l.sort((a, b) => a.n.localeCompare(b.n, 'he')));
  return { groups, noDept, noId, noIdNoDept };
}
export const NO_ID_L = '\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05d1\u05d3\u05d5\u05e7: \u05d0\u05d9\u05df \u05ea.\u05d6. \u05d1\u05db\u05e8\u05d8\u05d9\u05e1';
export function missMailHtml(talk, dept, list, url, noIdList) {
  const kind = { annual: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05e0\u05ea\u05d9\u05ea', quality: '\u05d4\u05d3\u05e8\u05db\u05ea \u05d0\u05d9\u05db\u05d5\u05ea' }[talk.kind] || '\u05d4\u05d3\u05e8\u05db\u05d4';
  const li = (w) => '<li>' + esc(w.n) + (w.dep ? ' <span style="color:#666">(' + esc(w.dep) + ')</span>' : '') + '</li>';
  const nl = Array.isArray(noIdList) ? noIdList : [];
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">'
    + '<p>\u05e9\u05dc\u05d5\u05dd,</p><p>' + kind + ' <b>' + esc(talk.title || '') + '</b>' + (talk.d ? ' (' + esc(fdate(talk.d)) + ')' : '') + ': \u05e2\u05d5\u05d1\u05d3\u05d9 \u05de\u05d7\u05dc\u05e7\u05ea ' + esc(dept) + ' \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05de\u05d5 (' + list.length + '):</p>'
    + (list.length ? '<ul style="margin:4px 0 10px">' + list.map(li).join('') + '</ul>' : '')
    + (nl.length ? '<p style="margin:4px 0">' + NO_ID_L + ' (' + nl.length + '):</p><ul style="margin:4px 0 10px;color:#555">' + nl.map(li).join('') + '</ul>' : '')
    + (url ? '<p>\u05d0\u05d9\u05da \u05d7\u05d5\u05ea\u05de\u05d9\u05dd: \u05e1\u05d5\u05e8\u05e7\u05d9\u05dd \u05d0\u05ea \u05d4-QR \u05e9\u05d1\u05db\u05e0\u05d9\u05e1\u05d4, \u05d0\u05d5 \u05e4\u05d5\u05ea\u05d7\u05d9\u05dd \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d1\u05d8\u05dc\u05e4\u05d5\u05df, \u05de\u05de\u05dc\u05d0\u05d9\u05dd \u05e9\u05dd, \u05ea"\u05d6 \u05d5\u05de\u05d7\u05dc\u05e7\u05d4 \u05d5\u05d7\u05d5\u05ea\u05de\u05d9\u05dd:<br><a href="' + esc(url) + '">' + esc(url) + '</a></p>' : '')
    + SITE.signature + '</div>';
}
// A link for a mail or a draft (09/12/2026): Microsoft drops mails holding /api/...?..., so the token goes in the path (/go/talk).
export const talkMailUrl = (tok) => goUrl(APP_URL, 'talk', tok);
export const groupMailUrl = (tok) => goUrl(APP_URL, 'group', tok); // the one-day group link, the same way (30/12/2026)
export function talkUrl(tok, lang, g, tr) { return APP_URL + '/api/talk?k=' + encodeURIComponent(tok) + (lang && lang !== 'he' ? '&l=' + lang : '') + (g ? '&g=1' : '') + (tr ? '&t=1' : ''); }
export function makeTalkToken(env, id, nowMs) { return makeLinkToken(env, PREFIX, id, TALK_TTL_DAYS, nowMs); }
export function readTalkToken(env, tok, nowMs) { return readLinkToken(env, PREFIX, tok, nowMs); }
// New-worker induction (form 08.02, Michael 10/10/2026: "\u05e8\u05e7 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d3\u05e9, \u05d0\u05d7\u05e8\u05d9\u05dd \u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9"): one
// link and one QR at the entrance that do not run out. The token carries the talk's link_v; the
// manager's "cancel link" raises it, so a leaked link stops working and a new one is printed.
const PERM_PREFIX = 'talk-perm:v1:';
export const PERM_TTL_DAYS = 3650;
export const KIND_IND = 'induction';
// The annual safety training and the quality department's training (14/10/2026, Michael: "a barcode the worker
// scans at the annual training, fills in his details, and in the end one form 08.01 with everyone who signed";
// in the questionnaire: "\u05d1\u05e6\u05e2: \u05d4\u05db\u05dc \u05d1\u05d4\u05e7\u05dc\u05d3\u05d4", "\u05d1\u05e6\u05e2: \u05dc\u05e4\u05d9 \u05d4\u05ea\u05d5\u05db\u05e0\u05d9\u05ea"). Typed: no list, the worker types name and ID
// and picks a department. Permanent link like the induction, until the manager closes it (revoke).
export const KIND_ANN = 'annual', KIND_QA = 'quality';
// A training for one new worker who starts in a field (01/12/2026, Michael: "a training for a specific worker ... a new
// worker in a certain field who starts"; in the questionnaire: "11_trainings/new worker training in a field/<field>/<year>").
// Signed like an annual one (named trainer, ticked kinds, form 08.01), but its form is filed in the field's own folder, not
// with the annual training that everyone signs. The field is kept in dept (no new column).
export const KIND_FIELD = 'field';
export const FIELD_LIST = ['\u05d9\u05d9\u05e6\u05d5\u05e8', '\u05d0\u05e8\u05d9\u05d6\u05d4', '\u05d7\u05e9\u05de\u05dc', '\u05d0\u05d7\u05d6\u05e7\u05d4'];
export const TYPED_KINDS = [KIND_ANN, KIND_QA, KIND_FIELD];
// The contractor's instructions talk (15/11/2026, functions/_ctr.js): permanent like the induction, never a factory training.
export const PERM_KINDS = [KIND_IND, KIND_ANN, KIND_QA, KIND_CTR, KIND_FIELD];
export { KIND_CTR };
// Closed for signatures (14/10/2026, Michael: "\u05e1\u05d2\u05d9\u05e8\u05d4 \u05d0\u05de\u05d9\u05ea\u05d9\u05ea"): an annual / quality training whose closed_at is set.
// The worker's page, the signature and the reading aloud all stop; the manager can reopen it.
export const isClosed = (talk) => !!talk && TYPED_KINDS.indexOf(talk.kind) >= 0 && !!talk.closed_at;
// The whole factory signs one annual training, temps included: more room than a weekly talk's 100 typed names.
export const MAX_OUT_TYPED = 600;
export const ANN_OK = '\u05d0\u05e0\u05d9 \u05de\u05d0\u05e9\u05e8/\u05ea \u05e9\u05e2\u05d1\u05e8\u05ea\u05d9 \u05d0\u05ea \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d1\u05db\u05dc \u05d4\u05e0\u05d5\u05e9\u05d0\u05d9\u05dd \u05e9\u05dc\u05de\u05e2\u05dc\u05d4, \u05d4\u05d1\u05e0\u05ea\u05d9 \u05d0\u05d5\u05ea\u05dd \u05d5\u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9\u05d4\u05dd.';
// The declaration names the topics the trainer ticked (15/10/2026, Michael: "he signs that he was trained on the
// topics we give, as the trainer fills them, or filled in by itself"; all annual safety and quality trainings).
// No topics yet: the general sentence.
export const annOk = (subjects) => { const t = topicsOf(subjects); return t.length ? '\u05d0\u05e0\u05d9 \u05de\u05d0\u05e9\u05e8/\u05ea \u05e9\u05e2\u05d1\u05e8\u05ea\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4 \u05d1\u05e0\u05d5\u05e9\u05d0\u05d9\u05dd: ' + t.join(', ') + '. \u05d4\u05d1\u05e0\u05ea\u05d9 \u05d0\u05d5\u05ea\u05dd \u05d5\u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9\u05d4\u05dd.' : ANN_OK; };
// Annual / quality: the name and a typed department in Hebrew letters only (15/10/2026). The browser refuses
// anything else before sending (leading/trailing spaces allowed, the server trims); the server checks again.
// The curly quotes and accent of an iPhone keyboard pass too (15/10/2026, B6): the browser checks the raw
// value, and the server turns them into ' and " (plainQuotes).
// (By code point: a curly quote written in a string here would read as text people see, server-keyboard-test.js.)
const CURLY = String.fromCharCode(0x2018, 0x2019, 0x201b, 0xb4, 0x201c, 0x201d, 0x201e);
export const HE_ONLY_PATTERN = ' *[\u05d0-\u05ea][\u05d0-\u05ea\u05f3\u05f4\'"' + CURLY + '. \\-]{1,60}';
const HE_ONLY_ATTR = (L) => ' dir="rtl" lang="he" pattern="' + esc(HE_ONLY_PATTERN) + '" title="' + esc(L.heOnly) + '"';
// 30/12/2026 (Michael on the card: "do it: allow a name in English", for the Thai workers at the joint training day): the worker's own
// name on an annual training is in Hebrew or in English letters, kept as typed; a dot only at the end of a word, so a name is never a web address in a mail or a message. Quality, a field training and a typed department: Hebrew only.
const CURLY_APOS = String.fromCharCode(0x2018, 0x2019, 0x201b, 0xb4);
export const NAME_EN_PATTERN = '(?:' + HE_ONLY_PATTERN + '| *[A-Za-z](?:[A-Za-z\'' + CURLY_APOS + ' \\-]|\\.(?= |$)){1,60})';
const NAME_EN_ATTR = (L) => ' dir="auto" pattern="' + esc(NAME_EN_PATTERN) + '" title="' + esc(L.heEn) + '"';
export const typedName = (kind, raw) => { const s = plainQuotes(String(raw || '').replace(/\s+/g, ' ').trim()); return heName(raw) || (kind === KIND_ANN && /^[A-Za-z](?:[A-Za-z' -]|\.(?= |$)){1,59}$/.test(s) ? s : null); };
export const DEP_OTHER_PH = '\u05e9\u05dd \u05d4\u05de\u05d7\u05dc\u05e7\u05d4';
// The training departments and the employee-card names that belong to each (index.html _TBT_DEPTS).
export const TBT_DEPTS = SITE.tbtDepts;
export function deptMatch(dept, empDep) {
  if (!dept) return true;
  const d = String(empDep || ''), row = TBT_DEPTS.find((x) => x[0] === dept);
  return d === dept || (!!row && row[1].indexOf(d) >= 0);
}
// The shared weekly talk (14/10/2026, Michael: "one shared draft for all departments, whoever fills it
// picks his department"; "each department goes over all its topics"). Its text has a section per
// department, a line "## <department>" and then that department's topics; text before the first
// section is shown to everyone. No sections = an ordinary talk.
export function sectionsOf(body) {
  const intro = [], list = []; let cur = null;
  for (const l of String(body || '').split(/\r?\n/)) {
    const m = /^##\s+(.+?)\s*$/.exec(l);
    if (m) { cur = { dept: m[1], text: [] }; list.push(cur); } else (cur ? cur.text : intro).push(l);
  }
  return { intro: intro.join('\n').trim(), list: list.map((x) => ({ dept: x.dept, text: x.text.join('\n').trim() })) };
}
export const WDEP_L = '\u05d4\u05de\u05d7\u05dc\u05e7\u05d4 \u05e9\u05dc\u05da', WDEP_PICK = '\u05d1\u05d7\u05e8 \u05de\u05d7\u05dc\u05e7\u05d4';
export const tDeptOf = (empDep) => { const r = TBT_DEPTS.find((x) => deptMatch(x[0], empDep)); return r ? r[0] : ''; };
// ttlDays (15/11/2026): a contractor's new-worker link runs out with the approval (a year, or the day after the job).
export function makePermToken(env, id, v, nowMs, ttlDays) { return makeLinkToken(env, PERM_PREFIX, id + '-v' + (v || 0), ttlDays || PERM_TTL_DAYS, nowMs); }
export async function readPermToken(env, tok, nowMs) {
  const r = await readLinkToken(env, PERM_PREFIX, tok, nowMs);
  if (r.error) return r;
  const m = /^(.+)-v(\d{1,5})$/.exec(r.id);
  return m ? { id: m[1], perm: true, v: +m[2] } : { error: 'bad' };
}
// The HR code in front of the induction page (10/10/2026, Michael: "\u05d4\u05d8\u05d5\u05e4\u05e1 \u05e6\u05e8\u05d9\u05da \u05dc\u05d4\u05d9\u05d5\u05ea \u05de\u05d5\u05d2\u05df \u05d1\u05e1\u05d9\u05e1\u05de\u05d4
// \u05d1\u05d6\u05de\u05df \u05d1\u05d9\u05e6\u05d5\u05e2 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05dc hr", and in the questionnaire: "\u05d6\u05d4 \u05e6\u05e8\u05d9\u05da \u05dc\u05e2\u05d1\u05d5\u05d3 \u05e7\u05d1\u05d5\u05e2", no code handed out each
// time). One code, in server_state 'induction_code' (service key only, RLS without policies), typed
// once on a device: the device keeps a signed cookie for a year. Changing the code signs every device
// out, because the cookie carries a hash of it. No code set = closed, not open. A wrong guess waits,
// as the trustee code does (trustee-gate.js): a Worker keeps no count without a store.
export const IND_CODE_KEY = 'induction_code';
export const IND_CODE_COOKIE = 'tsind';
export const IND_CODE_DAYS = 365;
const CODE_PREFIX = 'talk-indcode:v1:';
const WRONG_CODE_DELAY_MS = 800;
async function indCode(env) {
  try {
    const r = await fetch(SB + '/rest/v1/server_state?key=eq.' + IND_CODE_KEY + '&select=value', { headers: sbH(env) });
    if (!r.ok) return '';
    const rows = await r.json();
    return String((Array.isArray(rows) && rows[0] && rows[0].value) || '').trim().toLowerCase();
  } catch (e) { return ''; }
}
async function codeTag(code) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ind-code|' + code)));
  return Array.from(d.slice(0, 6)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function makeCodeCookie(env, talkId, code) { return makeLinkToken(env, CODE_PREFIX, talkId + '-' + (await codeTag(code)), IND_CODE_DAYS); }
const cookieOf = (h) => { const m = /(?:^|;\s*)tsind=([^;]+)/.exec(String(h || '')); return m ? m[1] : ''; };
// { ok } for every talk that is not the induction; for the induction, ok only with this code's cookie.
async function codeGate(env, talk, cookieHeader) {
  if (!talk || talk.kind !== KIND_IND) return { ok: true };
  const code = await indCode(env);
  if (!code) return { ok: false, closed: true };
  const c = cookieOf(cookieHeader);
  if (!c) return { ok: false };
  const r = await readLinkToken(env, CODE_PREFIX, c);
  return { ok: !r.error && r.id === talk.id + '-' + (await codeTag(code)) };
}
// The guessing lock (10/10/2026, the security review: a wrong guess only waited, and a script in
// parallel could try every six-digit code in hours). Every attempt counts before the code is checked,
// in one atomic upsert (guess_hit, migration 2026-10-10_guess_lock.sql); over GUESS_LIMIT in an hour
// from the same address = refused without a check; the right code clears the count. The first lock
// of an address lands in server_state 'guess_locks', which the weekly mail reports. If the count
// cannot be read the check goes on (the lock must not shut HR out when the database blinks).
// The same block sits in talk.js and trustee-gate.js; a shared module would need a build entry in
// every test that loads either file.
export const GUESS_LIMIT = 10;
let GUESS_SB = SB_LIVE; // set from env in onRequest (sbFrom)
const guessH = (env) => ({ ...sbKeyH(env), 'Content-Type': 'application/json' });
export async function guessKey(scope, request) {
  const ip = ipBucket(request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip'));
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('guess|' + ip)));
  return 'guess:' + scope + ':' + Array.from(d.slice(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function guessHit(env, key) {
  try {
    const r = await fetch(GUESS_SB + '/rest/v1/rpc/guess_hit', { method: 'POST', headers: guessH(env), body: JSON.stringify({ p_key: key }) });
    if (!r.ok) return 0;
    const n = await r.json();
    return typeof n === 'number' ? n : 0;
  } catch (e) { return 0; }
}
async function guessClear(env, key) {
  try { await fetch(GUESS_SB + '/rest/v1/rpc/guess_clear', { method: 'POST', headers: guessH(env), body: JSON.stringify({ p_key: key }) }); } catch (e) { /* the code was right */ }
}
async function guessLocked(env, scope) {
  // 20/11/2026 (stateCas): two addresses locked in the same second both stay in the list
  try {
    await stateCas(GUESS_SB, guessH(env), 'guess_locks', (v) => {
      let list = []; try { list = JSON.parse(v || '[]'); } catch (e) { list = []; }
      return { value: JSON.stringify((Array.isArray(list) ? list : []).concat([{ at: new Date().toISOString(), s: scope }]).slice(-50)) };
    }, () => AbortSignal.timeout(10000));
  } catch (e) { /* the lock holds anyway */ }
}
// A mail to Michael the moment an address is locked (11/10/2026, Michael: "\u05d1\u05e6\u05e2: \u05de\u05d9\u05d9\u05dc \u05dc\u05da \u05d5\u05db\u05e4\u05ea\u05d5\u05e8
// \u05e4\u05ea\u05d9\u05d7\u05d4"): the lock is per address, and HR and the trustees on the factory WiFi share one, so a lock
// may shut out his own people. Which password, when; the unlock is in "\u05de\u05e9\u05ea\u05de\u05e9\u05d9\u05dd \u05d5\u05e1\u05d9\u05e1\u05de\u05d0\u05d5\u05ea". Never the address.
const LOCK_LABEL = { ind: '\u05e1\u05d9\u05e1\u05de\u05ea \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 (\u05d8\u05d5\u05e4\u05e1 \u05e7\u05dc\u05d9\u05d8\u05d4)', tru: '\u05e1\u05d9\u05e1\u05de\u05ea \u05e0\u05d0\u05de\u05e0\u05d9 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea' };
export function lockMailHtml(scope, atIso) {
  const d = new Date(atIso);
  const day = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Jerusalem' }), hm = d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false });
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px">'
    + '<p><b>' + (LOCK_LABEL[scope] || scope) + '</b>: 10 \u05e0\u05d9\u05e1\u05d9\u05d5\u05e0\u05d5\u05ea \u05e9\u05d2\u05d5\u05d9\u05d9\u05dd \u05d1\u05e9\u05e2\u05d4 \u05de\u05d0\u05d5\u05ea\u05d4 \u05db\u05ea\u05d5\u05d1\u05ea, \u05d1-' + day + ' \u05d1\u05e9\u05e2\u05d4 ' + hm + '. \u05d4\u05db\u05ea\u05d5\u05d1\u05ea \u05e0\u05e2\u05d5\u05dc\u05d4 \u05dc\u05e9\u05e2\u05d4.</p>'
    + '<p>\u05d0\u05dd \u05d0\u05dc\u05d4 \u05d0\u05e0\u05e9\u05d9\u05dd \u05e9\u05dc\u05db\u05dd (\u05dc\u05de\u05e9\u05dc \u05de\u05d4-WiFi \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc): \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e4\u05ea\u05d5\u05d7 \u05de\u05d9\u05d3 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, "\u05de\u05e9\u05ea\u05de\u05e9\u05d9\u05dd \u05d5\u05e1\u05d9\u05e1\u05de\u05d0\u05d5\u05ea", \u05db\u05e4\u05ea\u05d5\u05e8 "\u05e4\u05ea\u05d7 \u05e2\u05db\u05e9\u05d9\u05d5".</p>'
    + '<p>\u05d0\u05dd \u05d6\u05d4 \u05dc\u05d0 \u05de\u05d5\u05db\u05e8 \u05dc\u05db\u05dd: \u05db\u05d3\u05d0\u05d9 \u05dc\u05d4\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05e1\u05d9\u05e1\u05de\u05d4 \u05d1\u05d0\u05d5\u05ea\u05d5 \u05de\u05e7\u05d5\u05dd.</p>'
    + '<p style="color:#666;font-size:12px">\u05e0\u05e9\u05dc\u05d7 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d9\u05ea \u05e0\u05d9\u05d4\u05d5\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05dc ' + SITE.company + '.</p></div>';
}
async function lockMail(env, scope) {
  try {
    const od = await accessToken(env);
    // 09/12/2026: a lock alert that did not go out is one line in the morning update (functions/_sendfail.js)
    if (!od || !od.email) { await sendFailLine(env, 'talk-lock'); return; }
    await sendMailTo(od.token, [od.email], [], '\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e2\u05dc \u05e0\u05d9\u05d7\u05d5\u05e9 \u05e1\u05d9\u05e1\u05de\u05d4: ' + (LOCK_LABEL[scope] || scope), lockMailHtml(scope, new Date().toISOString()), []);
  } catch (e) { await sendFailLine(env, 'talk-lock'); /* the lock holds anyway */ }
}
// n attempts so far in the window, including this one; true = refuse without checking.
export async function guessGate(env, scope, request) {
  if (!sbKey(env)) return { key: null, locked: false };
  const key = await guessKey(scope, request);
  const n = await guessHit(env, key);
  if (n === GUESS_LIMIT + 1) { await guessLocked(env, scope); await lockMail(env, scope); }
  return { key, locked: n > GUESS_LIMIT };
}
// The weekly-talk link reaches every worker for 14 days, and "not on the list" with a name not in
// Hebrew letters is a Gemini call per box (name, company, job, agency) from anyone holding the link
// (BACKLOG 13.9, 13/10/2026). Each such call counts first in the same counter, scope "tlk", per
// address: over TLK_AI_LIMIT in an hour the name is not sent, and the page asks for it in Hebrew
// letters (errHe), which needs no call. A name already in Hebrew is never counted. The factory WiFi
// is one address, so the limit is far above a department signing at once; a database that cannot
// count lets the call go (a worker must not be stopped when it blinks). codes.js skips "tlk".
export const TLK_AI_LIMIT = 300;
// Free text that is not a name (job, agency, company: "\u05de\u05e4\u05e2\u05d9\u05dc \u05e7\u05d5 3", "\u05d9\u05d9\u05e6\u05d5\u05e8/\u05d0\u05e8\u05d9\u05d6\u05d4"): Hebrew letters with digits
// and common punctuation are kept as typed. heName refused them, the assistant was asked, and when
// its answer kept the digit the whole form came back refused (15/10/2026).
// heText lives in _ai.js since 15/10/2026, beside hebrewText; exported here for the tests.
export { heText };
export async function nameHe(env, request, raw) {
  const direct = heName(raw);
  if (direct) return direct;
  if (sbKey(env) && (await guessHit(env, await guessKey('tlk', request))) > TLK_AI_LIMIT) return null;
  return hebrewName(env, raw);
}
// The same for a job, an agency or a company (15/10/2026, B7): the answer is checked as text, digits kept.
export async function textHe(env, request, raw) {
  const direct = heText(raw);
  if (direct) return direct;
  if (sbKey(env) && (await guessHit(env, await guessKey('tlk', request))) > TLK_AI_LIMIT) return null;
  return hebrewText(env, raw);
}
export async function guessOk(env, g) { if (g && g.key) await guessClear(env, g.key); }
const sameCode = (a, b) => { const x = String(a || ''), y = String(b || ''); let d = x.length === y.length ? 0 : 1; for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0); return d === 0; };
function codePage(tok, lang, wrong, closed, locked, edit) {
  const inner = '<p>\u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4 \u05e4\u05d5\u05ea\u05d7\u05d9\u05dd \u05e2\u05dd \u05d4\u05e1\u05d9\u05e1\u05de\u05d4 \u05e9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9. \u05de\u05e7\u05dc\u05d9\u05d3\u05d9\u05dd \u05d0\u05d5\u05ea\u05d4 \u05e4\u05e2\u05dd \u05d0\u05d7\u05ea, \u05d5\u05d4\u05de\u05db\u05e9\u05d9\u05e8 \u05d6\u05d5\u05db\u05e8.</p>'
    + '<p dir="auto" style="font-size:14px;color:#6b7280;margin-top:-4px">\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0644\u062f\u0649 \u0642\u0633\u0645 \u0627\u0644\u0645\u0648\u0627\u0631\u062f \u0627\u0644\u0628\u0634\u0631\u064a\u0629 | \u041f\u0430\u0440\u043e\u043b\u044c \u0443 \u043e\u0442\u0434\u0435\u043b\u0430 \u043a\u0430\u0434\u0440\u043e\u0432 | \u12e8\u12ed\u1208\u134d \u1243\u1209 \u1260\u1230\u12cd \u1200\u1265\u1275 \u12ad\u134d\u120d \u1290\u12cd</p>'
    + (locked ? '<p style="color:#b91c1c;font-weight:700">\u05d9\u05d5\u05ea\u05e8 \u05de\u05d3\u05d9 \u05e0\u05d9\u05e1\u05d9\u05d5\u05e0\u05d5\u05ea \u05de\u05d4\u05de\u05db\u05e9\u05d9\u05e8 \u05d4\u05d6\u05d4. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05e9\u05e2\u05d4.</p>' : closed ? '<p style="color:#b91c1c;font-weight:700">\u05d4\u05e1\u05d9\u05e1\u05de\u05d4 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05d2\u05d3\u05e8\u05d4. \u05e4\u05e0\u05d5 \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.</p>'
      : (wrong ? '<p style="color:#b91c1c;font-weight:700">\u05e1\u05d9\u05e1\u05de\u05d4 \u05e9\u05d2\u05d5\u05d9\u05d4. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.</p>' : '')
      + '<form id="icf" method="POST" action="/api/talk' + (edit ? '?op=edit' : '') + '"><input type="hidden" name="' + (edit ? 'e' : 'k') + '" value="' + esc(tok) + '">' + (edit ? '' : '<input type="hidden" name="l" value="' + esc(langOf(lang)) + '">')
      + '<label for="icode" style="display:block;font-weight:700;margin-bottom:4px">\u05e1\u05d9\u05e1\u05de\u05d4</label>'
      + '<input id="icode" name="icode" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="32" required dir="ltr" style="width:100%;box-sizing:border-box;font-size:20px;letter-spacing:2px;text-align:center;padding:12px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:12px">'
      + '<button type="submit" id="icode-go" style="display:block;width:100%;padding:14px;border:0;border-radius:10px;background:#1e3a8a;color:#fff;font-size:18px;font-weight:700">\u05db\u05e0\u05d9\u05e1\u05d4</button></form>');
  // One press sends once (15/10/2026, C11): a second tap while the first waits counted as a second guess.
  const nonce = newId() + newId();
  const once = '<script nonce="' + nonce + '">(function(){var f=document.getElementById("icf"),b=document.getElementById("icode-go");if(!f||!b)return;f.addEventListener("submit",function(){b.disabled=true;setTimeout(function(){b.disabled=false;},45000);});window.addEventListener("pageshow",function(e){if(e.persisted)b.disabled=false;});})();</script>';
  return page('\u05e1\u05d9\u05e1\u05de\u05ea \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9', inner + once, closed || wrong || locked ? 'err' : '', locked ? 429 : (closed ? 503 : (wrong ? 403 : 200)), nonce, 'he');
}
async function codeSubmit(env, form, request) {
  const tok = String(form.get('k') || ''), lang = langOf(String(form.get('l') || ''));
  const t = await readTok(env, tok, false);
  if (t.error === 'expired') return errL('expired', lang, 410);
  if (t.error) return errL('badLink', lang, 403);
  const talk = await getTalk(env, t.id);
  if (!talk || talk.s !== S_PUB || !permOk(t, talk) || talk.kind !== KIND_IND) return errL('badLink', lang, 403);
  const code = await indCode(env);
  if (!code) return codePage(tok, lang, false, true);
  const gg = await guessGate(env, 'ind', request);
  if (gg.locked) return codePage(tok, lang, false, false, true);
  if (!sameCode(String(form.get('icode') || '').trim().toLowerCase(), code)) { await new Promise((r) => setTimeout(r, WRONG_CODE_DELAY_MS)); return codePage(tok, lang, true, false); }
  await guessOk(env, gg);
  const c = await makeCodeCookie(env, talk.id, code);
  if (!c) return errPage('\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8.', 500);
  return new Response(null, { status: 303, headers: { Location: talkUrl(tok, lang), 'Cache-Control': 'no-store',
    'Set-Cookie': IND_CODE_COOKIE + '=' + c + '; Path=/api/talk; Max-Age=' + IND_CODE_DAYS * 86400 + '; HttpOnly; Secure; SameSite=Lax' } });
}
// A permanent token opens only an induction talk, and only while its version is the current one.
export const permOk = (t, talk) => !t.perm || (!!talk && PERM_KINDS.indexOf(talk.kind) >= 0 && (talk.link_v || 0) === t.v);
export function makeGroupToken(env, id, nowMs) { return makeLinkToken(env, GROUP_PREFIX, id, GROUP_TTL_DAYS, nowMs); }
export function readGroupToken(env, tok, nowMs) { return readLinkToken(env, GROUP_PREFIX, tok, nowMs); }
async function readTok(env, tok, g) {
  if (g) return readGroupToken(env, tok);
  const t = await readTalkToken(env, tok);
  if (t.error !== 'bad') return t;
  const p = await readPermToken(env, tok);
  return p.error ? t : p;
}

function headers(nonce) {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; "
      + (nonce ? "script-src 'nonce-" + nonce + "'; " : '')
      // The talk video (10/10/2026): a file from our Storage, or YouTube without cookies.
      + "media-src 'self' " + SB + "; frame-src https://www.youtube-nocookie.com; "
      // The read-aloud voice (10/10/2026): fetched from this same endpoint, played with Web Audio.
      + "connect-src 'self'; "
      + "form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  };
}

export function page(title, inner, tone, status, nonce, lang) {
  const L = LANGS[langOf(lang)];
  const color = tone === 'ok' ? '#15803d' : tone === 'err' ? '#cc1f1f' : '#1e3a8a';
  const html = '<!doctype html><html lang="' + langOf(lang) + '" dir="' + L.dir + '"><head><meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow">'
    + '<title>' + esc(title || L.title) + '</title>'  // the page's own title, not "weekly training" on every page (15/10/2026)
    // Desktop gets the full width (29/11/2026, Michael on WhatsApp: "on the computer it looks like a phone"); a phone keeps
    // the 560px card. Media query only, so nothing changes below 900px.
    // The video on a computer fills the screen (30/11/2026, Michael: "on the computer the video on the full screen, not half
    // a screen"): the card spreads to 96% of the window and the video takes the window's height, letterboxed.
    // The wide copy (30/11/2026) is hidden below 900px, so a phone shows the standing video as before; this rule comes
    // first, so the one inside the media query (also !important) wins on a computer.
    + '<style>.tk-vw{display:none!important}@media (min-width:900px){body.tk{padding:24px}.tk-card{max-width:min(1600px,96vw)!important}.tk-in{font-size:17px!important;padding:22px 32px!important}'
    + '.tk-vid{height:calc(100vh - 140px)!important;object-fit:contain}.tk-vt{display:none!important}.tk-vw{display:block!important}}</style></head>'
    + '<body class="tk" style="font-family:Arial,Heebo,sans-serif;background:#f5f7fa;margin:0;padding:12px">'
    + '<div class="tk-card" style="background:#fff;border-radius:12px;max-width:560px;margin:0 auto;box-shadow:0 4px 20px rgba(0,0,0,.08);overflow:hidden">'
    + '<div style="background:' + color + ';color:#fff;padding:14px 18px;font-size:18px;font-weight:700">' + esc(title) + '</div>'
    + '<div class="tk-in" style="padding:16px 18px;font-size:16px;line-height:1.7;color:#1f2937">' + inner + '</div>'
    + '<div dir="rtl" style="padding:10px 18px;background:#f9fafb;font-size:11px;color:#9ca3af">' + SITE.company + ' - \u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea</div>'
    + '</div></body></html>';
  return new Response(html, { status: status || 200, headers: headers(nonce) });
}
export function ytId(v) {
  const m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(String(v || '').trim());
  return m ? m[1] : '';
}
const ansOk = (a) => typeof a === 'string' && a.trim() !== '';
// Up to 5 questions; each needs a text, two answers and a right answer that is not empty.
export function quizOf(talk, lang) {
  const q = Array.isArray(talk && talk.quiz) ? talk.quiz : [];
  const base = q.filter((x) => x && ansOk(x.q) && Array.isArray(x.a) && x.a.filter(ansOk).length >= 2
    && Number.isInteger(x.c) && x.c >= 0 && x.c < x.a.length && ansOk(x.a[x.c])).slice(0, 5);
  if (!lang || lang === 'he') return base;
  // A translation counts only with the same answers in the same places, so the right answer stays right.
  return base.map((x) => {
    const t = x.t && x.t[lang];
    if (!t || !ansOk(t.q) || !Array.isArray(t.a) || t.a.length !== x.a.length || x.a.some((a, j) => ansOk(a) !== ansOk(t.a[j]))) return null;
    return { q: t.q, a: t.a, c: x.c };
  }).filter(Boolean);
}
// The first answer to each question, "0:2,1:0". Changing it after seeing the right answer does
// not count: the score is evidence of understanding (procedure 8, 5.5.5).
// Every question with the answer the worker chose first (10/10/2026, Michael: "\u05d7\u05e1\u05e8... \u05db\u05d5\u05dc\u05dc \u05d4\u05e9\u05d0\u05dc\u05d5\u05ea
// \u05e9\u05e0\u05e2\u05e0\u05d5"): for the signed induction form. In the language the worker answered in; when every
// question was translated (same count) the Hebrew comes along, the answers sit in the same places.
export function quizAnswers(talk, lang, raw) {
  const quiz = quizOf(talk, lang);
  if (!quiz.length) return [];
  const he = lang && lang !== 'he' ? quizOf(talk, 'he') : [];
  const first = {};
  for (const p of String(raw || '').split(',')) { const m = /^(\d):(\d)$/.exec(p.trim()); if (m && !(m[1] in first) && +m[1] < quiz.length) first[m[1]] = +m[2]; }
  return quiz.map((x, i) => {
    const pick = i in first && ansOk(x.a[first[i]]) ? first[i] : null;
    const h = he.length === quiz.length ? he[i] : null;
    return { q: x.q, a: pick === null ? null : x.a[pick], right: x.a[x.c], ok: pick === x.c,
      he: h ? { q: h.q, a: pick === null ? null : h.a[pick], right: h.a[h.c] } : null };
  });
}
const answered = (raw, n) => new Set(String(raw || '').split(',').map((p) => /^(\d):\d$/.exec(p.trim())).filter((m) => m && +m[1] < n).map((m) => m[1])).size;
export function quizScore(quiz, raw) {
  if (!quiz.length) return null;
  const first = {};
  for (const p of String(raw || '').split(',')) { const m = /^(\d):(\d)$/.exec(p.trim()); if (m && !(m[1] in first) && +m[1] < quiz.length) first[m[1]] = +m[2]; }
  const keys = Object.keys(first);
  if (!keys.length) return null;
  return { ok: keys.filter((k) => first[k] === quiz[+k].c).length, n: quiz.length };
}
// A lying copy for the computer (30/11/2026, Michael in the questionnaire: "do it: a lying version for the computer, a
// standing one for the phone"; DECISIONS 30/11/2026). No column: the wide copy is a file beside the standing one in Storage,
// the same name with -wide before .mp4 (routine-db talk_video_draft / talk_video_wide put it there). A sign call for a
// file that is not there fails, and the page is as before.
export const wideOf = (v) => (new RegExp('/storage/v1/object/public/' + BUCKET + '/talkvid-[A-Za-z0-9_-]+\\.mp4$').test(String(v || '')) ? String(v).replace(/\.mp4$/, '-wide.mp4') : '');
// The HD copies (30/11/2026, Michael: "the quality of the video is not so good"): -hd beside the standing file, -wide-hd
// beside the wide one (routine-db talk_video_draft / talk_video_wide). Played when there; else the old file as before.
export const hdOf = (v) => (/\.mp4$/.test(String(v || '')) ? String(v).replace(/\.mp4$/, '-hd.mp4') : '');
// Pure: [standing, wide] from the four signed links; HD first, each falling back to its 8MB copy.
export const pickVideo = (tall, tallHd, wide, wideHd) => [tallHd || tall || '', wideHd || wide || ''];
const VSTYLE = 'display:block;width:100%;border-radius:8px;background:#000;margin-bottom:12px';
// Pure. Two players when there is a wide copy, only one shown (page() CSS: .tk-vw from 900px, .tk-vt below); both load
// nothing until VID_PICK gives the shown one its metadata, so a phone does not fetch the computer's file.
export function videoTags(tall, wide) {
  if (!wide) return '<video class="tk-vid" controls playsinline preload="metadata" src="' + esc(tall) + '" style="' + VSTYLE + '"></video>';
  return '<video class="tk-vid tk-vt" controls playsinline preload="none" src="' + esc(tall) + '" style="' + VSTYLE + ';aspect-ratio:9/16"></video>'
    + '<video class="tk-vid tk-vw" controls playsinline preload="none" src="' + esc(wide) + '" style="' + VSTYLE + ';aspect-ratio:16/9"></video>';
}
export const VID_PICK = '(function(){var v=document.querySelectorAll("video.tk-vid");for(var i=0;i<v.length;i++)if(v[i].offsetWidth)v[i].preload="metadata";})();';
// Our Storage link -> our cached address (_talkvid.js); any other name keeps the Storage link.
async function ownVideo(env, signed) {
  const m = new RegExp('/storage/v1/object/sign/' + BUCKET + '/([^/?]+)\\?').exec(String(signed || ''));
  return (m && await talkVidLink(env, m[1])) || signed || '';
}
async function videoHtml(env, talk, L) {
  const v = String(talk.video_url || '').trim();
  if (!v) return '';
  const head = '<div style="font-weight:700;margin:4px 0 6px">\ud83c\udfac ' + esc(L.video) + '</div>';
  const id = ytId(v);
  if (id) return head + '<div style="position:relative;padding-top:56.25%;margin-bottom:12px"><iframe src="https://www.youtube-nocookie.com/embed/' + id + '?rel=0" title="' + esc(L.video) + '" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;border-radius:8px"></iframe></div>';
  const w = wideOf(v);
  const [signed, tallHd, wide, wideHd] = await Promise.all([signedFiles(env, v), w ? signedFiles(env, hdOf(v)) : [], w ? signedFiles(env, w) : [], w ? signedFiles(env, hdOf(w)) : []]);
  const [tall, wv] = await Promise.all(pickVideo(signed[0], tallHd[0], wide[0], wideHd[0]).map((u) => ownVideo(env, u)));
  if (tall) return head + videoTags(tall, wv || undefined);
  if (/^https:\/\//.test(v)) return head + '<p><a href="' + esc(v) + '" target="_blank" rel="noopener" style="color:#1e3a8a;font-weight:700">\u25b6 ' + esc(L.vOpen) + '</a></p>';
  return '';
}
// must (23/12/2026, Michael: "questions that have to be answered; a wrong answer shows the right one and asks to press
// it"): in an annual / quality training every question is answered, and ends on the right answer, before signing.
function quizHtml(quiz, lang, must) {
  if (!quiz.length) return '';
  const T = QZL[lang] || QZ;
  return '<div id="qz" dir="' + ((LANGS[lang] || LANGS.he).dir) + '" style="border-top:1px solid #e5e7eb;padding-top:12px;margin-top:8px"><div style="font-weight:700;margin-bottom:8px">\u2753 ' + esc(must ? T.mt : T.t) + '</div>'
    + quiz.map((x, i) => '<fieldset data-q="' + i + '" style="border:1px solid #e5e7eb;border-radius:8px;padding:8px 12px;margin:0 0 10px"><legend style="font-weight:700;padding:0 4px">' + (i + 1) + '. ' + esc(x.q) + '</legend>'
      + x.a.map((a, j) => (ansOk(a) ? '<label style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="radio" name="q' + i + '" value="' + j + '" style="width:22px;height:22px;flex:none">' + esc(a) + '</label>' : '')).join('')
      + '<div class="qr" style="font-size:14px;font-weight:700"></div></fieldset>').join('') + '</div>';
}
const quizScript = (quiz, lang, must) => `(function(){
var K=${JSON.stringify(quiz.map((x) => x.c))},A=${JSON.stringify(quiz.map((x) => x.a[x.c]))},T=${JSON.stringify(QZL[lang] || QZ)},first={},M=${must ? 1 : 0},now={};
window.__qzReset=function(){first={};now={};};
var pick=function(){Array.prototype.forEach.call(document.querySelectorAll('fieldset[data-q] input:checked'),function(r){now[r.name.slice(1)]=+r.value;});};
if(M)document.addEventListener('submit',function(e){pick();K.some(function(k,i){if(now[i]===k)return false;e.preventDefault();e.stopPropagation();alert(T.must);var f=document.querySelector('fieldset[data-q="'+i+'"]');if(f)f.scrollIntoView({block:'center'});return true;});},true);
Array.prototype.forEach.call(document.querySelectorAll('fieldset[data-q]'),function(f){var i=+f.getAttribute('data-q');
f.addEventListener('change',function(e){var v=+e.target.value;now[i]=v;
if(!(i in first)){first[i]=v;document.getElementById('qa').value=Object.keys(first).map(function(k){return k+':'+first[k];}).join(',');}
var r=f.querySelector('.qr');if(v===K[i]){r.style.color='#15803d';r.textContent='\\u2713 '+T.ok;}else{r.style.color='#cc1f1f';r.textContent='\\u2717 '+T.no+' '+A[i]+(M?'. '+T.pick:'');}});});
})();`.replace(/</g, '\\u003c');

// The signed induction form (10/10/2026, Michael: "\u05dc\u05d0\u05d7\u05e8 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d5\u05ea\u05dd \u05d5\u05d4\u05d8\u05d5\u05e4\u05e1 \u05e6\u05e8\u05d9\u05da \u05dc\u05d4\u05d2\u05d9\u05e2 \u05dc-2
// \u05de\u05d9\u05d9\u05dc\u05d9\u05dd, \u05d0\u05dc\u05d9\u05d9 \u05d5\u05dc\u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9, \u05dc\u05ea\u05d9\u05d5\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4". Questionnaire: to him and hr-tap@, filed under
// 11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea/12_\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd/<year>). An HTML page with the text the worker read, the details
// and the signature; Graph turns it into a PDF (the HTML is filed when that fails); one mail with
// the form attached. The source HTML stays in the app folder: nothing is ever deleted in OneDrive.
export const IND_HR = SITE.hrEmail;
export const IND_ROOT = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea/12_\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd';
export const IND_SRC = SITE.odRoot + '/\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd - \u05de\u05e7\u05d5\u05e8';
const GRAPH_ROOT = 'https://graph.microsoft.com/v1.0/me/drive/root:/';
const fileSafe = (v) => String(v || '').replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 60);
function b64(u8) { let out = ''; for (let i = 0; i < u8.length; i += 0x8000) out += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(out); }
export function inductionHtml(talk, row, sigB64, lang, when, answers, docs) {
  const x = textOf(talk, 'he'), read = textOf(talk, lang).lang, L = LANGS.he, RL = LANGS[read] || LANGS.he;
  const tr = (k, v) => '<tr><td style="border:1px solid #999;padding:6px 10px;font-weight:bold">' + k + '</td><td style="border:1px solid #999;padding:6px 10px">' + v + '</td></tr>';
  return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>' + esc(x.title) + '</title></head>'
    + '<body style="font-family:Arial,sans-serif;font-size:13px;line-height:1.5;margin:24px;color:#111">'
    + '<img alt="' + SITE.shortName + '" style="height:56px;float:left;margin:0 0 8px 12px" src="data:image/jpeg;base64,' + LOGO_JPG + '">'
    + '<div style="font-size:11px;color:#555">' + SITE.company + ' - \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05db\u05e0\u05e1\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05de\u05e9\u05de\u05e8\u05ea, \u05d8\u05d5\u05e4\u05e1 08.02.01</div>'
    + '<h1 style="font-size:18px;margin:4px 0 8px">' + esc(x.title) + '</h1>'
    + '<div style="font-size:16px;font-weight:bold;margin:2px 0">' + esc(IND_L.he.welcome) + '</div><div style="margin-bottom:8px">' + esc(IND_L.he.vital) + '</div>'
    + (read !== 'he' ? '<div style="margin-bottom:6px">\u05e9\u05e4\u05ea \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e7\u05e8\u05d0: ' + esc(RL.name) + '</div>' : '')
    + '<div dir="' + L.dir + '" style="white-space:pre-wrap;border:1px solid #ccc;padding:10px">' + esc(x.body) + '</div>'
    + '<p dir="' + L.dir + '" style="font-weight:bold">' + esc(L.ok) + '</p>'
    + '<table style="border-collapse:collapse;margin:12px 0">'
    + tr('\u05ea\u05d0\u05e8\u05d9\u05da \u05d5\u05e9\u05e2\u05d4', esc(fdate(when.day)) + ' ' + esc(when.hm))
    + tr('\u05e9\u05dd', esc(row.emp_name || ''))
    + tr('\u05de\u05e1\' \u05ea.\u05d6.', esc(row.id_no || ''))
    + (row.emp_no ? tr('\u05de\u05e1\u05e4\u05e8 \u05e2\u05d5\u05d1\u05d3', esc(row.emp_no)) : '')
    + tr('\u05de\u05d7\u05dc\u05e7\u05d4', esc(row.dept || '-'))
    + (row.phone ? tr('\u05d8\u05dc\u05e4\u05d5\u05df', '<span dir="ltr">' + esc(row.phone) + '</span>') : '')
    + (row.job ? tr('\u05ea\u05e4\u05e7\u05d9\u05d3', esc(row.job)) : '')
    + (row.agency ? tr('\u05d7\u05d1\u05e8\u05ea \u05db\u05d5\u05d7 \u05d0\u05d3\u05dd', esc(row.agency)) : '')
    + (row.equip || !row.read_at || String(row.read_at) >= EQ_SINCE ? tr('\u05d4\u05e6\u05d4\u05e8\u05ea \u05e6\u05d9\u05d5\u05d3', row.equip && row.equip.items && row.equip.items.length ? '\u05e0\u05d7\u05ea\u05de\u05d4, \u05d1\u05e2\u05de\u05d5\u05d3 \u05d4\u05d4\u05e6\u05d4\u05e8\u05d4' : '\u05dc\u05d0 \u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3 \u05d1\u05e7\u05dc\u05d9\u05d8\u05d4') : '')
    + (row.quiz_n ? tr('\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d1\u05e0\u05d4', row.quiz_ok + '/' + row.quiz_n + ' \u05e0\u05db\u05d5\u05e0\u05d5\u05ea') : '')
    + (talk.trainer ? tr('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d5\u05db\u05df \u05e2\u05dc \u05d9\u05d3\u05d9', esc(talk.trainer) + (talk.trainer_qual ? ', ' + esc(talk.trainer_qual) : '')) : '')
    + tr('\u05d7\u05ea\u05d9\u05de\u05d4', '<img alt="\u05d7\u05ea\u05d9\u05de\u05d4" style="height:90px;max-width:260px" src="data:image/png;base64,' + sigB64 + '">')
    + '</table>'
    + (Array.isArray(answers) && answers.length ? '<div style="font-weight:bold;margin:12px 0 4px">\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d1\u05e0\u05d4: \u05d4\u05e9\u05d0\u05dc\u05d5\u05ea \u05d5\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e9\u05d4\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d7\u05e8</div>'
      + '<table style="border-collapse:collapse;margin:0 0 12px;width:100%">' + answers.map((x, n) => '<tr>'
        + '<td style="border:1px solid #999;padding:6px 10px;vertical-align:top;width:45%"><b>' + (n + 1) + '. ' + esc(x.q) + '</b>' + (x.he && x.he.q !== x.q ? '<div style="color:#555">' + esc(x.he.q) + '</div>' : '') + '</td>'
        + '<td style="border:1px solid #999;padding:6px 10px;vertical-align:top">' + (x.a === null ? '\u05dc\u05d0 \u05e0\u05e2\u05e0\u05ea\u05d4' : esc(x.a) + (x.he && x.he.a !== x.a ? '<div style="color:#555">' + esc(x.he.a) + '</div>' : '')) + '</td>'
        + '<td style="border:1px solid #999;padding:6px 10px;vertical-align:top;white-space:nowrap;font-weight:bold;color:' + (x.ok ? '#15803d">\u2713 \u05e0\u05db\u05d5\u05df' : '#b91c1c">\u2717 \u05e9\u05d2\u05d5\u05d9') + '</td></tr>'
        + (x.ok ? '' : '<tr><td colspan="3" style="border:1px solid #999;padding:4px 10px;color:#555">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4: ' + esc(x.he ? x.he.right : x.right) + '</td></tr>')).join('') + '</table>' : '')
    + equipPage(row, sigB64, when, read !== 'he' ? RL.name : '')
    + (Array.isArray(docs) && docs.length ? docs.map((d, n) => '<div style="page-break-before:always;break-before:page"><div style="font-weight:bold;margin:0 0 8px">\u05de\u05e1\u05de\u05da \u05e9\u05e6\u05d5\u05dc\u05dd \u05d1\u05e7\u05dc\u05d9\u05d8\u05d4 ' + (n + 1) + ' \u05de\u05ea\u05d5\u05da ' + docs.length + ' - ' + esc(row.emp_name || '') + '</div>'
      + '<img alt="' + (n + 1) + '" style="max-width:100%;max-height:900px" src="data:image/jpeg;base64,' + d + '"></div>').join('') : '')
    + '<div style="font-size:11px;color:#555">\u05e0\u05d7\u05ea\u05dd \u05d1\u05d8\u05dc\u05e4\u05d5\u05df \u05d3\u05e8\u05da \u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d9\u05ea \u05e0\u05d9\u05d4\u05d5\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea. \u05de\u05d6\u05d4\u05d4 \u05e8\u05e9\u05d5\u05de\u05d4: ' + esc(row.id || '') + '</div></body></html>';
}
// Graph's PDF conversion and its reading get their own, longer limit (15/10/2026, B3): 20 seconds cut a
// form with photos. The induction runs inside waitUntil (30 seconds after the answer); 08.01 on a request.
export const PDF_MS_IND = 25000, PDF_MS_0801 = 60000;
export async function graphPdf(token, seg, ms) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(GRAPH_ROOT + seg + ':/content?format=pdf', { headers: { Authorization: 'Bearer ' + token }, signal: ac.signal });
    if (!r.ok) return null;
    const pdf = new Uint8Array(await r.arrayBuffer());
    return pdf.length > 800 && pdf[0] === 0x25 && pdf[1] === 0x50 && pdf[2] === 0x44 && pdf[3] === 0x46 ? pdf : null;
  } finally { clearTimeout(tm); }
}
// The status is written in steps (15/10/2026, A3): the HTML filed, then the PDF filed, then the mail. A run
// cut in the middle (waitUntil has 30 seconds) used to leave "being sent" forever; now the row shows the
// last step that was done. dropped: photos the server could not take (too big), noted in doc_err.
// kept: photos waiting in Storage; when the form did not go out, the row says they are kept for a resend.
// 09/11/2026 (Michael in the questionnaire: "בצע: וואטסאפ מיד"): an induction with equipment whose mail did not go out
// whole (no mail, the PDF not attached, an HTML instead of a PDF, no signature) was seen by no one. Pure: the
// WhatsApp text, or null when all is well or there is no equipment. One message per filing; held on the weekend (kind fault).
export function equipAlertText(row, out, sigLen) {
  const e = row && row.equip;
  if (!e || !Array.isArray(e.items) || !e.items.length) return null;
  const bad = [];
  if (!(sigLen > 0)) bad.push('\u05d0\u05d9\u05df \u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05d8\u05d5\u05e4\u05e1');
  if (!out.mailed) bad.push('\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05d9\u05e6\u05d0' + (out.err ? ' (' + waOneLine(keyboardText(String(out.err)), 80) + ')' : ''));
  else if (!out.attached) bad.push('\u05d4-PDF \u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9 \u05d5\u05dc\u05d0 \u05e6\u05d5\u05e8\u05e3 \u05dc\u05de\u05d9\u05d9\u05dc, \u05e0\u05e9\u05dc\u05d7 \u05e8\u05e7 \u05e7\u05d9\u05e9\u05d5\u05e8');
  if (out.mailed && !out.pdf) bad.push('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05e0\u05e9\u05de\u05e8 \u05db-HTML \u05d5\u05dc\u05d0 \u05db-PDF');
  if (!bad.length) return null;
  return '\u05e7\u05dc\u05d9\u05d8\u05d4 \u05e2\u05dd \u05d4\u05e6\u05d4\u05e8\u05ea \u05e6\u05d9\u05d5\u05d3 \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d4 \u05ea\u05e7\u05d9\u05e0\u05d4, ' + waOneLine(keyboardText(row.emp_name || ''), 80) + ':\n' + bad.map((b) => '- ' + b).join('\n') + (out.mailed ? '' : '\n\u05d0\u05e4\u05e9\u05e8 \u05dc\u05dc\u05d7\u05d5\u05e5 "\u05e9\u05dc\u05d7 \u05e9\u05d5\u05d1" \u05dc\u05d9\u05d3 \u05e9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3 \u05d1\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05d1\u05e7\u05dc\u05d9\u05d8\u05d4.');
}
// Review 09/11/2026: one message an hour at most (a worker with the link could file many forms with big photos, each
// one "not attached"), and no wa_last_out: the worker's name must not reach the assistant's context as Michael's last message.
export const EQUIP_ALERT_KEY = 'induction_equip_alert', EQUIP_ALERT_MS = 3600000;
export async function equipAlert(env, text, ref, nowMs, opts) {
  try {
    if (!text || !env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return null;
    const now = nowMs || Date.now();
    const H = Object.assign({ 'Content-Type': 'application/json' }, sbH(env)), U = SB;
    // The hour is taken atomically BEFORE the send (stateCas), so many signings at once send one message; it is given back
    // when nothing went out (no number, a refusal, an error). Retro 09/11/2026: a stamp written after the send left a race
    // of seconds; a stamp before it burned the hour on a failure.
    let prev;
    // opts {key, ms} (02/12/2026): the digital form 08.01's alert, with its own key and window (digital0801Alert).
    const KEY = (opts && opts.key) || EQUIP_ALERT_KEY, MS = (opts && opts.ms) || EQUIP_ALERT_MS;
    const got = await stateCas(U, H, KEY, (raw) => {
      prev = raw;
      const last = Date.parse(raw || '');
      if (last && now - last < MS) return { write: false };
      return { value: new Date(now).toISOString() };
    });
    if (!got.written) return { ok: false, skipped: 'hour' };
    const give = async () => { try { await stateCas(U, H, KEY, () => ({ value: prev || '1970-01-01T00:00:00.000Z' })); } catch (e) { /* the hour stays used */ } };
    const to = await ownerWa(env, SB);
    if (!to) { await give(); return null; }
    const sent = await sendToOwner(env, to, text, { kind: 'fault', ref, windowOpen: await ownerWindowOpen(env, SB) });
    if (!(sent && sent.ok)) await give();
    return sent;
  } catch (e) { return null; }
}
// 09/12/2026: did the induction mail reach Michael's inbox (functions/_indarrive.js); the alert goes through equipAlert (kind fault)
export const inductionArrivalStep = (env, nowMs, deps) => indArrivalStep(env, nowMs, Object.assign({ alert: equipAlert }, deps || {}));
// pre (09/12/2026, Michael: "it must go out like the induction was"): {bytes, name, url} of the form already filed at the
// signature, photos included. A resend then mails that same file instead of building a new one: the photos are dropped from
// Storage after the first send, so a rebuilt form had none (09/12/2026, a mail Microsoft swallowed, resent without photos).
export async function fileInduction(env, talk, row, sig, lang, nowMs, answers, docs, dropped, kept, pre) {
  const out = { pdf: false, url: null, mailed: false, attached: false, err: null, name: null };
  const note = dropped > 0 ? dropped + ' \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05d0 \u05e0\u05db\u05e0\u05e1\u05d5 \u05dc\u05d8\u05d5\u05e4\u05e1 (\u05d2\u05d3\u05d5\u05dc\u05d9\u05dd \u05de\u05d3\u05d9)' : null;
  const mark = async (b) => {
    try { await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(b) }); } catch (e) { /* the signature is saved */ }
  };
  try {
    const od = await accessToken(env);
    const now = new Date(nowMs || Date.now());
    const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const hm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem', hour12: false });
    // The file name: date, name and the last 4 digits of the ID only (11/10/2026, Michael: "\u05d1\u05e6\u05e2: \u05e9\u05dd \u05d1\u05dc\u05d9 \u05ea.\u05d6. \u05de\u05dc\u05d0\u05d4").
    // A file name shows in folder listings, search and sharing; the full ID stays inside the signed form.
    const idTail = String(row.id_no || '').replace(/\D/g, '').slice(-4);
    // 24/11/2026 (security review): a forced resend of a form already filed gets its own name, so the signed PDF with the photos is not replaced
    const base = day.split('-').reverse().join('-') + ' - ' + fileSafe(row.emp_name) + (idTail ? ' - ' + idTail : '') + (row.file_suffix || '');
    let bytes, name, type;
    if (pre && pre.bytes && pre.name) {
      // the original signed form, as filed at the signature: mailed as is, nothing filed again
      bytes = pre.bytes; name = pre.name; type = /\.pdf$/i.test(name) ? 'application/pdf' : 'text/html'; out.pdf = type === 'application/pdf'; out.url = pre.url || null; out.original = true;
    } else {
    // a test to Michael is the filed original or nothing: never rebuilt, filed or sent to HR (security review 09/12/2026)
    if (pre && pre.ownerOnly) throw new Error('no original form filed');
    const hb = new TextEncoder().encode(inductionHtml(talk, row, b64(sig), lang, { day, hm }, answers, docs));
    bytes = hb; name = base + '.html'; type = 'text/html';
    try {
      const src = await putFile(od.token, IND_SRC, base + '.html', hb, 'text/html; charset=utf-8');
      // Step 1: the signed form exists in OneDrive (the source HTML), whatever happens next.
      if (src && src.webUrl) await mark({ doc_url: src.webUrl, doc_err: note });
      const seg = (IND_SRC + '/' + base + '.html').split('/').map(encodeURIComponent).join('/');
      const pdf = await graphPdf(od.token, seg, PDF_MS_IND);
      if (pdf) { bytes = pdf; name = base + '.pdf'; type = 'application/pdf'; out.pdf = true; }
    } catch (e) { /* the HTML is filed and sent instead */ }
    out.name = name;
    const filed = await putFile(od.token, IND_ROOT + '/' + day.slice(0, 4), name, bytes, type);
    out.url = filed.webUrl || null;
    // Step 2: filed in the induction folder (the PDF, or the HTML).
    if (out.url) await mark({ doc_url: out.url, doc_err: note });
    }
    out.name = name;
    // 09/12/2026 (Michael: "send only to me, to check"): a test resend of the original goes to the connected account only
    const ownerOnly = !!(pre && pre.ownerOnly && out.original);
    const to = ownerOnly ? [od.email].filter(Boolean) : [od.email, IND_HR].filter((v, i, a) => v && a.indexOf(v) === i);
    if (!to.length) throw new Error('no recipient');
    // 24/11/2026 (Michael): a link in the mail to add or correct (functions/_indedit.js); null without the link secret = no line
    const editTok = await makeEditToken(env, row.id, nowMs);
    const cell = (k, v) => '<tr><td style="padding:4px 10px;font-weight:bold">' + k + '</td><td style="padding:4px 10px">' + v + '</td></tr>';
    const mail = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px">'
      + '<p>\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05db\u05e0\u05e1\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05de\u05e9\u05de\u05e8\u05ea (\u05d8\u05d5\u05e4\u05e1 08.02.01). \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d7\u05ea\u05d5\u05dd \u05de\u05e6\u05d5\u05e8\u05e3.</p>'
      + '<table>' + cell('\u05e9\u05dd', esc(row.emp_name || '')) + cell('\u05de\u05e1\' \u05ea.\u05d6.', esc(row.id_no || '')) + (row.emp_no ? cell('\u05de\u05e1\u05e4\u05e8 \u05e2\u05d5\u05d1\u05d3', esc(row.emp_no)) : '') + cell('\u05de\u05d7\u05dc\u05e7\u05d4', esc(row.dept || '-')) + (row.phone ? cell('\u05d8\u05dc\u05e4\u05d5\u05df', esc(row.phone)) : '') + (row.job ? cell('\u05ea\u05e4\u05e7\u05d9\u05d3', esc(row.job)) : '') + (row.agency ? cell('\u05d7\u05d1\u05e8\u05ea \u05db\u05d5\u05d7 \u05d0\u05d3\u05dd', esc(row.agency)) : '') + cell('\u05ea\u05d0\u05e8\u05d9\u05da', esc(fdate(day)) + ' ' + esc(hm))
      + (row.quiz_n ? cell('\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d1\u05e0\u05d4', row.quiz_ok + '/' + row.quiz_n) : '') + '</table>'
      + (out.url ? '<p>\u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4: <a href="' + esc(out.url) + '">' + esc(name) + '</a></p>' : '')
      + (editTok ? editLinkHtml(editUrl(editTok)) : '')
      + '<p style="color:#666;font-size:12px">\u05e0\u05e9\u05dc\u05d7 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d9\u05ea \u05e0\u05d9\u05d4\u05d5\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05dc ' + SITE.company + '.</p>' + SITE.signature + '</div>';
    const subj = (ownerOnly ? '\u05d1\u05d3\u05d9\u05e7\u05d4 - ' : '') + '\u05d8\u05d5\u05e4\u05e1 \u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05d7\u05ea\u05d5\u05dd: ' + (row.emp_name || '') + ', ' + fdate(day);
    await sendMailTo(od.token, to, [], subj, mail,
      // A form with many photos can pass what a mail carries: then the link above only.
      bytes.length <= MAIL_ATTACH_MAX ? [{ '@odata.type': '#microsoft.graph.fileAttachment', name, contentType: type, contentBytes: b64(bytes) }] : []);
    out.mailed = true;
    out.attached = bytes.length <= MAIL_ATTACH_MAX;
    // a test to Michael: no arrival watch, and the row is not marked (below)
    if (ownerOnly) return out;
    // 09/12/2026: a 202 from Graph is not a mail in the inbox; the watch checks that it arrived (indArrivalStep)
    await indArriveQueue(env, { id: row.id, subject: subj, at: new Date(nowMs || Date.now()).toISOString(), name: row.emp_name || '', url: out.url }).catch(() => null);
  } catch (e) { out.err = String((e && e.message) || e).substring(0, 200); }
  // a test to Michael never writes the row, also when it failed (security review 09/12/2026: a failed test cleared mailed_at)
  if (pre && pre.ownerOnly) return out;
  // Step 3, shown next to the signature in "who signed": filed, mailed, or why not.
  const keptNote = kept > 0 && !(out.url && out.mailed) ? kept + ' ' + DOCS_KEPT_NOTE : null;
  const err = [out.err, note, keptNote].filter(Boolean).join('; ') || null;
  await mark(Object.assign(out.url ? { doc_url: out.url } : {}, { mailed_at: out.mailed ? new Date().toISOString() : null, doc_err: err }));
  // The alert text only: the callers send it after dropping the photos (review 09/11/2026), within waitUntil's time.
  out.alertText = equipAlertText(row, out, sig ? sig.length : 0);
  return out;
}

// ---- correcting a sent induction (24/11/2026, functions/_indedit.js; DECISIONS 24/11/2026) ----
// The link in the induction mail opens a form (op=edit) for HR and Michael: the HR code first (the same code and cookie as the
// induction page), then details, equipment and photos. The signed copy is never touched: the change is written on the row
// (toolbox_reads.edits keeps before and after), a correction page is filed beside the signed form and a mail goes to both.
const EDIT_BAD = '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e7\u05d7\u05ea \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05d0\u05d7\u05e8\u05d5\u05df \u05e9\u05dc \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4.';
async function editLoad(env, tok, cookie) {
  const t = await readEditToken(env, tok);
  if (t.error === 'expired') return { err: errPage('\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3 \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df (14 \u05d9\u05d5\u05dd). \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e7\u05d7\u05ea \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05de\u05d9\u05d9\u05dc \u05ea\u05d9\u05e7\u05d5\u05df, \u05d0\u05d5 \u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 410) };
  if (t.error) return { err: errPage(EDIT_BAD, 403) };
  const r = await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(t.id) + '&select=*', { headers: sbH(env) });
  if (!r.ok) return { err: errPage('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 502) };
  const rows = await r.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  const talk = row ? await getTalk(env, row.talk_id) : null;
  if (!row || !talk || talk.kind !== KIND_IND) return { err: errPage(EDIT_BAD, 403) };
  // 26/11/2026 (Michael: "\u05d1\u05dc\u05d9 \u05e1\u05d9\u05e1\u05de\u05d4"): the signed link is the key, no HR code (DECISIONS 26/11/2026); the cookie is no longer read here
  return { row, talk, gate: { ok: true } };
}
async function editShow(env, tok, cookie) {
  const L = await editLoad(env, tok, cookie);
  if (L.err) return L.err;
  if (!L.gate.ok) return codePage(tok, 'he', false, !!L.gate.closed, false, true);
  const nonce = newId() + newId();
  return page('\u05ea\u05d9\u05e7\u05d5\u05df \u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9', editFormHtml(L.row, { tok, depts: TBT_DEPTS.map((x) => x[0]), otherDep: IND_OTHER_DEP, items: EQ_ITEMS, tools: EQ_TOOLS, free: EQ_FREE, retDef: EQ_RET_DEF, nonce }), '', 200, nonce, 'he');
}
async function editPost(env, request, ctx) {
  const form = await request.formData();
  const tok = String(form.get('e') || '');
  const L = await editLoad(env, tok, request.headers.get('cookie'));
  if (L.err) return L.err;
  if (!L.gate.ok) return codePage(tok, 'he', false, !!L.gate.closed, false, true);
  const row = L.row, back = '<p><a href="' + esc(editUrl(tok)) + '">\u05d7\u05d6\u05e8\u05d4 \u05dc\u05d8\u05d5\u05e4\u05e1 \u05d4\u05ea\u05d9\u05e7\u05d5\u05df</a></p>';
  const fail = (m, st) => page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>' + esc(m) + '</p>' + back, 'err', st || 400, '', 'he');
  const prior = Array.isArray(row.edits) ? row.edits : [];
  if (prior.length >= EDIT_MAX) return fail('\u05d1\u05d5\u05e6\u05e2\u05d5 \u05db\u05d1\u05e8 ' + EDIT_MAX + ' \u05ea\u05d9\u05e7\u05d5\u05e0\u05d9\u05dd \u05d1\u05e8\u05e9\u05d5\u05de\u05d4 \u05d4\u05d6\u05d5. \u05d9\u05e9 \u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 429);
  const f = indFields(form);
  if (!f.ok) return fail(IND_L.he[f.err]);
  const rawName = oneLine(form.get('ename')), oid = idOf(form.get('eid'));
  if (rawName.length < 2) return fail('\u05d7\u05e1\u05e8 \u05e9\u05dd.');
  if (!oid) return fail('\u05de\u05e1\u05e4\u05e8 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05d6\u05d4\u05d5\u05ea \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.');
  const eqc = String(form.get('eqc') || ''), eq = equipFields(form);
  if (eqc !== 'yes' && eqc !== 'no') return fail('\u05d9\u05e9 \u05dc\u05d1\u05d7\u05d5\u05e8 \u05d0\u05dd \u05e0\u05de\u05e1\u05e8 \u05e6\u05d9\u05d5\u05d3.');
  const eqErr = equipCheck(eqc, eq);
  if (eqErr) return fail(eqErr);
  // The Hebrew conversion only for what HR changed: no AI call for a field left as it was
  const nm = rawName === row.emp_name ? row.emp_name : await nameHe(env, request, rawName);
  const job = f.v.job === row.job ? row.job : await textHe(env, request, f.v.job);
  const agency = f.v.agency ? (f.v.agency === row.agency ? row.agency : await textHe(env, request, f.v.agency)) : null;
  if (!nm || !job || (f.v.agency && !agency)) return fail('\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05d4\u05d9\u05d4 \u05dc\u05e2\u05d1\u05d3 \u05d0\u05ea \u05d4\u05d8\u05e7\u05e1\u05d8 \u05d1\u05e2\u05d1\u05e8\u05d9\u05ea. \u05d1\u05d3\u05e7\u05d5 \u05d5\u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', 422);
  const next = { emp_name: nm, id_no: oid, emp_no: f.v.emp_no, dept: f.v.dept, phone: f.v.phone, job, agency };
  const changes = diffRow(row, next);
  const docs = docsOf(form.getAll('doc').filter((v) => String(v || '').length > 0));
  const entry = editEntry(changes, row.equip, eq, docs.length);
  if (!changes.length && !entry.equip && !docs.length) return page('\u05dc\u05d0 \u05e9\u05d5\u05e0\u05d4 \u05d3\u05d1\u05e8', '<p>\u05dc\u05d0 \u05e9\u05d5\u05e0\u05d4 \u05d3\u05d1\u05e8 \u05d1\u05e8\u05e9\u05d5\u05de\u05d4.</p>' + back, '', 200, '', 'he');
  const patch = {};
  changes.forEach((c) => { patch[c.k] = next[c.k]; });
  if (entry.equip) patch.equip = eq;
  patch.edits = prior.concat([entry]);
  // Two corrections at the same moment (security review 24/11/2026, improvement; Michael: "build both"): the write is conditional on
  // `edits` still being what this request read, so the second one is refused instead of erasing the first one's history line.
  // 27/11/2026 (retro 25/11/2026 item 2, Michael approved): the condition is "nobody added a line since the read" (element N of
  // the history, N = the lines read, is still missing), not the whole history in the address: that grew with every correction
  // until the gateway cut it (about 26k characters) and the worker's corrections got a permanent 502. History is only appended.
  const same = row.edits == null ? 'edits=is.null' : 'edits->>' + prior.length + '=is.null';
  const up = await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id) + '&' + same, { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(patch) });
  if (!up.ok) return fail('\u05d4\u05e9\u05de\u05d9\u05e8\u05d4 \u05e0\u05db\u05e9\u05dc\u05d4. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 502);
  const upRows = await up.json().catch(() => null);
  if (!Array.isArray(upRows) || !upRows.length) return fail('\u05de\u05d9\u05e9\u05d4\u05d5 \u05ea\u05d9\u05e7\u05df \u05d0\u05ea \u05d0\u05d5\u05ea\u05d4 \u05e8\u05e9\u05d5\u05de\u05d4 \u05d1\u05e8\u05d2\u05e2 \u05d6\u05d4. \u05e0\u05d0 \u05dc\u05e8\u05e2\u05e0\u05df \u05d0\u05ea \u05d4\u05d3\u05e3 \u05d5\u05dc\u05d1\u05d3\u05d5\u05e7 \u05de\u05d4 \u05e9\u05d5\u05e0\u05d4 \u05dc\u05e4\u05e0\u05d9 \u05ea\u05d9\u05e7\u05d5\u05df \u05e0\u05d5\u05e1\u05e3.', 409);
  // The photos wait in the private bucket until the correction page is filed and mailed (as the induction's photos do)
  const kept = docs.length ? await keepDocs(env, row.id + '-c' + prior.length, docs) : [];
  // One more try when nothing was filed (a passing Graph error); when it still fails, the photos stay in the private bucket
  // and their folder is written on the row, so they are not left there unseen (review 24/11/2026, small improvement).
  const job2 = (async () => {
    const r2 = Object.assign({}, row, patch);
    let out = await fileCorrection(env, r2, entry, docs);
    if (!out.url) {
      out = await fileCorrection(env, r2, entry, docs);
      // The second try filed and mailed: the first try's error goes off the row, back to what it was before (deep review 25/11/2026).
      if (out.url && out.mailed && !out.err) {
        try { await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ doc_err: r2.doc_err || null }) }); } catch (e) { /* the page is filed and mailed */ }
      }
    }
    if (out.url && out.mailed && kept.length) await dropDocs(env, kept);
    else if (kept.length) {
      try { await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ doc_err: ((out.err ? out.err + '; ' : '') + 'photos kept: ' + DOCS_BUCKET + '/' + DOCS_DIR + row.id + '-c' + prior.length + '/').substring(0, 400) }) }); } catch (e) { /* doc_err already says the filing failed */ }
    }
  })().catch(() => null);
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job2); else await job2;
  return page('\u05d4\u05ea\u05d9\u05e7\u05d5\u05df \u05e0\u05e9\u05de\u05e8', '<p>\u05d4\u05ea\u05d9\u05e7\u05d5\u05df \u05e0\u05e9\u05de\u05e8 \u05d1\u05e8\u05e9\u05d5\u05de\u05d4 \u05e9\u05dc ' + esc(row.emp_name || '') + '. \u05d3\u05e3 \u05ea\u05d9\u05e7\u05d5\u05df \u05d9\u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4, \u05d5\u05de\u05d9\u05d9\u05dc \u05e2\u05d3\u05db\u05d5\u05df \u05d9\u05d9\u05e9\u05dc\u05d7 \u05d0\u05dc\u05d9\u05da \u05d5\u05dc\u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 \u05d1\u05d3\u05e7\u05d5\u05ea \u05d4\u05e7\u05e8\u05d5\u05d1\u05d5\u05ea.</p>' + back, 'ok', 200, '', 'he');
}
// The correction page filed beside the signed form (the PDF, or the HTML when the conversion fails) and the update mail.
// A failure is written on the row (doc_err), the photos stay in the private bucket.
export async function fileCorrection(env, row, entry, docs, nowMs) {
  const out = { pdf: false, url: null, mailed: false, err: null, name: null };
  const now = new Date(nowMs || Date.now());
  const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const idTail = String(row.id_no || '').replace(/\D/g, '').slice(-4);
  try {
    const od = await accessToken(env);
    const hm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem', hour12: false });
    const hms = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Jerusalem', hour12: false }).replace(/:/g, '-');
    const base = day.split('-').reverse().join('-') + ' - ' + fileSafe(row.emp_name) + (idTail ? ' - ' + idTail : '') + ' - \u05ea\u05d9\u05e7\u05d5\u05df ' + hms;
    const hb = new TextEncoder().encode(correctionHtml(row, entry, docs, { day, hm }));
    let bytes = hb, name = base + '.html', type = 'text/html';
    try {
      await putFile(od.token, IND_SRC, base + '.html', hb, 'text/html; charset=utf-8');
      const pdf = await graphPdf(od.token, (IND_SRC + '/' + base + '.html').split('/').map(encodeURIComponent).join('/'), PDF_MS_IND);
      if (pdf) { bytes = pdf; name = base + '.pdf'; type = 'application/pdf'; out.pdf = true; }
    } catch (e) { /* the HTML is filed and sent instead */ }
    out.name = name;
    const filed = await putFile(od.token, IND_ROOT + '/' + day.slice(0, 4), name, bytes, type);
    out.url = filed.webUrl || null;
    const to = [od.email, IND_HR].filter((v, i, a) => v && a.indexOf(v) === i);
    const eTok = await makeEditToken(env, row.id, nowMs);
    const send = () => sendMailTo(od.token, to, [], '\u05ea\u05d9\u05e7\u05d5\u05df \u05d1\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9: ' + (row.emp_name || '') + ', ' + fdate(day),
      updateMailHtml(row, entry, out.url, eTok ? editUrl(eTok) : null, SITE.signature),
      bytes.length <= MAIL_ATTACH_MAX ? [{ '@odata.type': '#microsoft.graph.fileAttachment', name, contentType: type, contentBytes: b64(bytes) }] : []);
    // 27/11/2026 (retro 25/11/2026 item 4, Michael: "do it: a second try and a line in the morning"): the page is filed, so only
    // the mail is tried again (filing again would put a second correction page beside the first). Same recipients, same mail.
    // A timeout is not retried (security review 27/11/2026): Graph may have taken the mail already, and a second send would reach HR twice.
    try { await send(); } catch (e1) { if (!mailRetryable(e1)) throw e1; await new Promise((r) => setTimeout(r, MAIL_RETRY_MS)); await send(); }
    out.mailed = true;
  } catch (e) { out.err = String((e && e.message) || e).substring(0, 200); }
  if (out.err || !out.url) {
    try { await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ doc_err: ((row.doc_err ? row.doc_err + '; ' : '') + (out.url ? '\u05d3\u05e3 \u05ea\u05d9\u05e7\u05d5\u05df \u05ea\u05d5\u05d9\u05e7, \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7: ' : '\u05d3\u05e3 \u05ea\u05d9\u05e7\u05d5\u05df \u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7: ') + (out.err || '\u05dc\u05dc\u05d0 \u05e7\u05d5\u05d1\u05e5')).substring(0, 400) }) }); } catch (e) { /* the correction is saved on the row */ }
  }
  // Filed but the mail failed twice: one line in Michael's morning update (agent_log for_michael, as dev_done writes it).
  if (out.url && !out.mailed) await morningLine(env, corrMailLine(idTail, day), now.toISOString());
  return out;
}
export const MAIL_RETRY_MS = 1000;
export const mailRetryable = (e) => !/abort|timeout|timed out/i.test(String((e && e.name) || '') + ' ' + String((e && e.message) || e));
// The morning line: fixed words, the ID's last 4 digits and the day. No name or other text typed on the public page, since
// agent_log is also read by the assistant (review 09/11/2026: a worker's text must not reach its context). Pure.
export function corrMailLine(idTail, day) {
  return '\u05ea\u05d9\u05e7\u05d5\u05df \u05d1\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9' + (idTail ? ' (\u05ea.\u05d6. \u05e9\u05de\u05e1\u05ea\u05d9\u05d9\u05de\u05ea \u05d1-' + idTail + ')' : '')
    + ' \u05de-' + fdate(day) + ' \u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4, \u05d0\u05d1\u05dc \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05d2\u05dd \u05d1\u05e0\u05d9\u05e1\u05d9\u05d5\u05df \u05e9\u05e0\u05d9.';
}
// ok:true on purpose: an ok:false entry would also list "induction" as a failed agent and open a fault (_faults.js), which
// is more than the one line Michael chose. A failed log write is not a failure of the correction (it is on the row, doc_err).
async function morningLine(env, text, nowIso) {
  try {
    const ent = agentEntry({ agent: 'induction', ok: true, line: 'correction mail failed twice', for_michael: text }, nowIso);
    await stateCas(SB, Object.assign({ 'Content-Type': 'application/json' }, sbH(env)), 'agent_log', (cur) => {
      let log = []; try { log = JSON.parse(cur || '[]'); } catch (x) { log = []; }
      if (!Array.isArray(log)) log = [];
      log.push(ent);
      return { value: JSON.stringify(trimLog(log)) };
    });
  } catch (e) { /* doc_err on the row still says the mail was not sent */ }
}

// ---- a contractor's worker (15/11/2026, functions/_ctr.js) ----
// The name of a contractor's worker as typed, in any letters (Hebrew, Arabic, Latin, Cyrillic...): 2-60 characters.
export function ctrName(raw) {
  const s = plainQuotes(String(raw || '').replace(/\s+/g, ' ').trim());
  return /^[\p{L}][\p{L}\p{M}'". -]{1,59}$/u.test(s) ? s : null;
}
// A contractor's worker at height (16/11/2026, DECISIONS "five additions"): he ticks it, photographs his height
// certificate (the induction's photo box, JPEG on the phone) and types until when it is valid. The box shows when ticked.
const CTR_HGT_BOX = '<label style="display:flex;gap:8px;align-items:center;margin:4px 0 10px;font-weight:700"><input type="checkbox" name="hgt" id="hgt" value="1" style="width:22px;height:22px;flex:none">\u05d0\u05e0\u05d9 \u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4</label>'
  + '<div id="hbox" style="display:none;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;margin-bottom:12px">'
  + '<label for="he" style="display:block;font-weight:700;margin-bottom:4px">\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05d9 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3</label><input type="date" name="he" id="he" dir="ltr" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:10px">';
// the toggle, and the check before the send (capture: before the page's own send handler disables the button)
const CTR_HGT_JS = '(function(){var c=document.getElementById("hgt"),b=document.getElementById("hbox"),f=document.getElementById("f");if(!c||!b||!f)return;'
  + 'var t=function(){b.style.display=c.checked?"block":"none";};c.addEventListener("change",t);t();'
  + 'f.addEventListener("submit",function(e){if(!c.checked)return;var m="";if(!document.querySelectorAll("#dbox input[name=doc]").length)m=' + JSON.stringify('\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4: \u05e6\u05e8\u05d9\u05da \u05dc\u05e6\u05dc\u05dd \u05d0\u05ea \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4.') + ';else if(!document.getElementById("he").value)m=' + JSON.stringify('\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4: \u05e6\u05e8\u05d9\u05da \u05dc\u05db\u05ea\u05d5\u05d1 \u05e2\u05d3 \u05de\u05ea\u05d9 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3.') + ';if(m){e.preventDefault();e.stopImmediatePropagation();alert(m);}},true);})();';
export const CTR_HGT_ERR = { docs: '\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4: \u05e6\u05e8\u05d9\u05da \u05dc\u05e6\u05dc\u05dd \u05d0\u05ea \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4.', date: '\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4: \u05d7\u05e1\u05e8 \u05ea\u05d0\u05e8\u05d9\u05da "\u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3" \u05e9\u05dc \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8, \u05d0\u05d5 \u05e9\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3.' };
const ctrNotReady = () => page('\u05d4\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d5\u05db\u05e0\u05d5\u05ea', '<p>\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05d6\u05e0\u05d5 \u05d1\u05de\u05e2\u05e8\u05db\u05ea, \u05d5\u05dc\u05db\u05df \u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05ea\u05d5\u05dd \u05db\u05e8\u05d2\u05e2. \u05e4\u05e0\u05d5 \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc.</p>', 'err', 503);
// The instructions text Michael set (server_state ctr_instructions) into a talk that was made before it was there.
// Only on a contractor talk; true when the talk now has the text.
async function ctrBodyFix(env, talk) {
  try {
    const r = await fetch(SB + '/rest/v1/server_state?key=eq.' + encodeURIComponent(CTR_INSTR) + '&select=value', { headers: sbH(env) });
    const rows = r.ok ? await r.json() : [];
    const text = instrText(rows && rows[0] && rows[0].value);
    if (!text) return false;
    const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id) + '&kind=eq.' + KIND_CTR, { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ body: text }) });
    if (!p.ok) return false;
    talk.body = text;
    return true;
  } catch (e) { return false; }
}
// The signed confirmation: the company, the worker, the instructions he read, the declaration and the signature.
export function ctrSignHtml(talk, row, sigB64, when) {
  const cell = (k, v) => '<tr><td style="padding:4px 10px;font-weight:bold;white-space:nowrap">' + k + '</td><td style="padding:4px 10px">' + v + '</td></tr>';
  return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><title>' + esc(talk.title || '') + '</title></head>'
    + '<body style="font-family:Arial,sans-serif;font-size:13px;direction:rtl;text-align:right;margin:24px">'
    + '<h2 style="margin:0 0 4px">' + esc(talk.title || '') + '</h2><div style="color:#555;margin-bottom:12px">' + esc(SITE.company) + '</div>'
    + '<table style="border-collapse:collapse;margin-bottom:12px">' + cell('\u05d4\u05d7\u05d1\u05e8\u05d4', esc(talk.dept || '-')) + cell('\u05e9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3', esc(row.emp_name || '')) + cell('\u05de\u05e1\u05e4\u05e8 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea \u05d0\u05d5 \u05d3\u05e8\u05db\u05d5\u05df', esc(row.id_no || ''))
    + cell('\u05ea\u05d0\u05e8\u05d9\u05da \u05d5\u05e9\u05e2\u05d4', esc(fdate(when.day) + ' ' + when.hm)) + '</table>'
    + '<div style="white-space:pre-wrap;border:1px solid #ccc;border-radius:6px;padding:10px;margin-bottom:12px">' + esc(talk.body || '') + '</div>'
    + '<p style="font-weight:bold">' + esc(CTR_OK) + '</p>'
    + '<div>\u05d7\u05ea\u05d9\u05de\u05d4:</div><img alt="" style="max-width:320px;max-height:120px;border-bottom:1px solid #333" src="data:image/png;base64,' + sigB64 + '">'
    + '</body></html>';
}
export const ctrSignDeps = { accessToken, putFile, sendMailTo, graphPdf };
// Filed in the contractor's folder (the PDF, or the HTML when the PDF did not come), then a short mail to Michael.
// The ID number stays inside the document: the file name and the mail carry its last 4 digits only.
// hgt = {docs: [base64 JPEG], e} of a worker at height: each photo filed beside his confirmation, named by him.
export async function fileCtrSign(env, talk, row, sig, nowMs, deps, hgt) {
  const d = deps || ctrSignDeps;
  const out = { url: null, mailed: false, err: null, name: null, folder: null };
  const mark = async (b) => {
    try { await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(b) }); } catch (e) { /* the signature is saved */ }
  };
  try {
    const od = await d.accessToken(env);
    const now = new Date(nowMs || Date.now());
    const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const hm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem', hour12: false });
    const idTail = String(row.id_no || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
    const base = day.split('-').reverse().join('-') + ' - ' + safeName(row.emp_name, 40) + (idTail ? ' - ' + idTail : '');
    // the event of this contractor (ctr_links, its talk is 'ctr-<rid>'): an event with its own folder files there too
    let ev = null;
    try {
      const sr = await fetch(SB + '/rest/v1/server_state?select=value&key=eq.' + CTR_STATE, { headers: sbH(env) });
      const sj = sr.ok ? await sr.json() : [];
      let l = sj && sj[0] ? sj[0].value : null;
      if (typeof l === 'string') l = JSON.parse(l);
      const e = Array.isArray(l) ? l.find((x) => x && 'ctr-' + x.id === talk.id) : null;
      ev = e && e.ev ? String(e.ev) : null;
    } catch (e) { /* the year's folder, as before */ }
    const folder = ctrFolder(talk.dept, day.slice(0, 4), ev);
    out.folder = folder;
    const hb = new TextEncoder().encode(ctrSignHtml(talk, row, b64(sig), { day, hm }));
    let bytes = hb, name = base + '.html', type = 'text/html';
    try {
      const src = folder + '/\u05de\u05e7\u05d5\u05e8';
      // 24/12/2026: the same name already there is renamed by OneDrive; the PDF is made from that name, not from the older file
      const s = await d.putFile(od.token, src, base + '.html', hb, 'text/html; charset=utf-8', 'rename');
      const pdf = await d.graphPdf(od.token, (src + '/' + (s.name || base + '.html')).split('/').map(encodeURIComponent).join('/'), PDF_MS_IND);
      if (pdf) { bytes = pdf; name = base + '.pdf'; type = 'application/pdf'; }
    } catch (e) { /* the HTML is filed instead */ }
    const filed = await d.putFile(od.token, folder, name, bytes, type, 'rename');
    out.url = filed.webUrl || null; out.name = name;
    if (out.url) await mark({ doc_url: out.url, doc_err: null });
    const certs = []; let certsLost = 0;
    if (hgt && hgt.docs && hgt.docs.length) {
      const cbase = day.split('-').reverse().join('-') + ' - ' + CTR_HGT_FILE + ' - ' + safeName(row.emp_name, 40);
      for (let i = 0; i < hgt.docs.length; i++) {
        // one photo that fails is counted in the mail, never the end of the others or of the mail (security review 16/11/2026)
        try {
          const u8 = Uint8Array.from(atob(hgt.docs[i]), (c) => c.charCodeAt(0));
          const r = await d.putFile(od.token, folder, cbase + ' - ' + (i + 1) + '.jpg', u8, 'image/jpeg', 'rename');
          if (r && r.webUrl) certs.push(r.webUrl); else certsLost++;
        } catch (e) { certsLost++; }
      }
      await mark({ equip: { hgt: true, e: hgt.e, files: certs } });
    }
    const html = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px">'
      + '<p>\u05e2\u05d5\u05d1\u05d3 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df ' + esc(talk.dept || '') + ' \u05e7\u05e8\u05d0 \u05d5\u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5.</p>'
      + '<p>\u05e9\u05dd: ' + esc(row.emp_name || '') + (idTail ? '<br>\u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea \u05d0\u05d5 \u05d3\u05e8\u05db\u05d5\u05df: \u05de\u05e1\u05ea\u05d9\u05d9\u05dd \u05d1-' + esc(idTail) : '') + '<br>\u05ea\u05d0\u05e8\u05d9\u05da: ' + esc(fdate(day) + ' ' + hm) + '</p>'
      + (hgt ? '<p>\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4, \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + esc(fdate(hgt.e)) + (certs.length ? ': ' + certs.map((x, i) => '<a href="' + esc(x) + '">' + (i + 1) + '</a>').join(', ') : '') + (certsLost ? '. <b style="color:#b91c1c">' + certsLost + ' \u05e6\u05d9\u05dc\u05d5\u05de\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d5 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4, \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05d5\u05d1</b>' : '') + '</p>' : '')
      + (out.url ? '<p>\u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df: <a href="' + esc(out.url) + '">' + esc(name) + '</a></p>' : '')
      + '<p style="color:#666;font-size:12px">\u05e0\u05e9\u05dc\u05d7 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d9\u05ea \u05e0\u05d9\u05d4\u05d5\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05dc ' + esc(SITE.company) + '.</p></div>';
    await d.sendMailTo(od.token, [od.email], [], '\u05e7\u05d1\u05dc\u05df ' + String(talk.dept || '').slice(0, 60) + ': \u05e2\u05d5\u05d1\u05d3 \u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', html, []);
    out.mailed = true;
  } catch (e) { out.err = String((e && e.message) || e).substring(0, 200); }
  await mark(Object.assign(out.url ? { doc_url: out.url } : {}, { mailed_at: out.mailed ? new Date().toISOString() : null, doc_err: out.err }));
  return out;
}

const errPage = (msg, status) => page('\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05e4\u05ea\u05d5\u05d7', '<p>' + esc(msg) + '</p>', 'err', status || 400);
// The same pages in the language the worker chose: an expired link is the error every worker meets.
const errL = (k, lang, status) => { const L = LANGS[langOf(lang)]; return page(L.errT, '<p>' + esc(L[k]) + '</p>', 'err', status, '', langOf(lang)); };

// Form 08.01 "\u05ea\u05d9\u05e2\u05d5\u05d3 \u05d1\u05d9\u05e6\u05d5\u05e2 \u05d4\u05d3\u05e8\u05db\u05d4" (14/10/2026, Michael: "I want the tables here filled with every worker who
// went through, and the signature here", one form, not one per worker; in the questionnaire: "PDF to
// the folder + print"). The layout of his Word form: logo and form number, the topics, date, duration,
// trainer and signature, the participants (#, name, department, ID, signature), the effectiveness check.
// 20 participants per page, as on the paper; the header repeats on each page.
export const F0801_ROOT = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea';
export const F0801_SUB = { annual: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05e0\u05ea\u05d9\u05ea', quality: '\u05d4\u05d3\u05e8\u05db\u05ea \u05d0\u05d9\u05db\u05d5\u05ea', induction: '\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd - \u05d8\u05d5\u05e4\u05e1 08.01' };
// A form filed again after a reopen (05/11/2026): the one filed before moves here, as od_trash does.
export const F0801_TRASH = F0801_ROOT.replace(/\/[^/]+$/, '') + '/\u05dc\u05de\u05d7\u05d9\u05e7\u05d4';
export const F0801_WEEKLY = '\u05d4\u05d3\u05e8\u05db\u05d5\u05ea \u05e9\u05d1\u05d5\u05e2\u05d9\u05d5\u05ea';
export const F0801_FIELD = '\u05d4\u05d3\u05e8\u05db\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05d1\u05ea\u05d7\u05d5\u05dd';
// 24/12/2026 (Michael: "this is the training for 2027", signed from December 2026): an annual / quality title that says
// "for the year 20NN" files under that year, only the training's own year or the next. The dates on the form stay the real ones.
export function talkForYear(talk) {
  if (!talk || (talk.kind !== KIND_ANN && talk.kind !== KIND_QA)) return null;
  const m = /(?:^|[\s(])\u05dc\u05e9\u05e0\u05ea\s+(20\d{2})(?!\d)/.exec(String(talk.title || '')), own = Number(String(talk.d || '').slice(0, 4));
  return m && own && (Number(m[1]) === own || Number(m[1]) === own + 1) ? m[1] : null;
}
// The folder of a filed form 08.01: <kind's folder>/<year>; a new worker's field training: <its folder>/<field>/<year>.
// 30/12/2026 (Michael: "I want us to do our own internal trial"): a training whose title starts with the word trial goes through
// everything, but its forms are filed in a folder of their own, and it does not count in the yearly plan (weekly-digest planDone, index.html _tpDone).
export const isTrialTalk = (t) => /^\s*\u05e0\u05d9?\u05e1\u05d9\u05d5\u05df(?![\u05d0-\u05ea])/.test(String((t && t.title) || ''));
export function f0801Folder(talk, day) {
  if (isTrialTalk(talk)) return F0801_ROOT + '/\u05e0\u05d9\u05e1\u05d9\u05d5\u05df';
  const year = talkForYear(talk) || String((talk && talk.d) || day).slice(0, 4);
  if (talk && talk.kind === KIND_FIELD) return F0801_ROOT + '/' + F0801_FIELD + '/' + // security review 01/12/2026: only a field from the list names a folder ('..' or free text would not)
    (FIELD_LIST.indexOf(talk.dept) >= 0 ? talk.dept : '\u05db\u05dc\u05dc\u05d9') + '/' + year;
  return F0801_ROOT + '/' + (F0801_SUB[talk && talk.kind] || F0801_WEEKLY) + '/' + year;
}
export const F0801_SRC = SITE.odRoot + '/\u05d8\u05e4\u05e1\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e7\u05d5\u05e8';
export const F0801_ROWS = 20;
// 30/12/2026 (Michael: "not one form, several, and on each the subject of the training, the date, the stamp and all"): every
// sheet stands alone, with the topics, date, trainer and his signature. A joint annual training (safety, environment, quality)
// has many topics: they go in 3 columns, and a sheet takes 15 participants, so the last one with the effectiveness check fits one A4 page.
export const F0801_ROWS_MANY = 15, F0801_TOPICS_MANY = 5;
// 30/12/2026 (Michael: "the signature is in the app, in one place, but in the end there are different forms for quality,
// environment and safety"): one annual training, signed once; its form 08.01 comes out per field, each with its own topics,
// page numbers and everyone who signed. The field of a topic is by these lists (the same as _TBT_SUBJ in index.html, a test
// compares them); a free topic goes to safety. A training of one field stays one form.
export const TOPICS_QA = ['GMP \u05d5\u05d4\u05d9\u05d2\u05d9\u05d9\u05e0\u05d4 \u05d0\u05d9\u05e9\u05d9\u05ea','\u05d0\u05dc\u05e8\u05d2\u05e0\u05d9\u05dd','CCP','HACCP','\u05d4\u05d3\u05e8\u05db\u05ea \u05d1\u05d9\u05d8\u05d7\u05d5\u05df','\u05d4\u05d7\u05d6\u05e8\u05d4 \u05d9\u05d6\u05d5\u05de\u05d4','\u05d4\u05d2\u05e0\u05ea \u05de\u05d6\u05d5\u05df','\u05e9\u05d1\u05e8 \u05d6\u05db\u05d5\u05db\u05d9\u05ea \u05d5\u05e4\u05dc\u05e1\u05d8\u05d9\u05e7'];
export const TOPICS_ENV = ['\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4','\u05d4\u05e4\u05e8\u05d3\u05ea \u05e4\u05e1\u05d5\u05dc\u05ea \u05d5\u05de\u05d9\u05d7\u05d6\u05d5\u05e8','\u05e4\u05e1\u05d5\u05dc\u05ea \u05de\u05e1\u05d5\u05db\u05e0\u05ea','\u05de\u05e0\u05d9\u05e2\u05ea \u05d3\u05dc\u05d9\u05e4\u05d5\u05ea \u05d5\u05e9\u05e4\u05da','\u05e9\u05e4\u05db\u05d9\u05dd','\u05d7\u05d9\u05e1\u05db\u05d5\u05df \u05d1\u05d0\u05e0\u05e8\u05d2\u05d9\u05d4 \u05d5\u05d1\u05de\u05d9\u05dd'];
export const F0801_PARTS = { safety: '\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', env: '\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4', quality: '\u05d0\u05d9\u05db\u05d5\u05ea' };
export function partsOf(talk) {
  if (!talk || talk.kind !== KIND_ANN) return null;
  const by = { safety: [], env: [], quality: [] };
  topicsOf(talk.subjects).forEach((t) => by[TOPICS_QA.indexOf(t) >= 0 ? 'quality' : TOPICS_ENV.indexOf(t) >= 0 ? 'env' : 'safety'].push(t));
  const ps = Object.keys(by).filter((k) => by[k].length);
  // The quality form is filed with the quality trainings. Its own trainer signs it (30/12/2026, Michael on the card: the quality
  // manager signs the quality form, he signs safety and environment): qa_tr {name, qual, sig_url, at}.
  // The quality form is always that trainer's own: never the main trainer's name or signature there, also when nobody is named
  // yet (30/12/2026, Michael: "I do not want my name to appear on the quality form"). A signature counts only for the topics it
  // was given on (subj): other quality topics = signed again.
  const q = talk.qa_tr && String(talk.qa_tr.name || '').trim() ? talk.qa_tr : {}, ok = !!(q.name && q.sig_url && q.at && q.subj === by.quality.join('\n'));
  return ps.length < 2 ? null : ps.map((k) => ({ part: k, name: F0801_PARTS[k], talk: Object.assign({}, talk, { part: k, fileTitle: talk.title, kind: k === 'quality' ? KIND_QA : KIND_ANN, subjects: by[k].join('\n'), title: String(talk.title || '').substring(0, 110) + ' - ' + F0801_PARTS[k] }, k === 'quality' ? { own: true, own_sig: ok ? q.sig_url : null, trainer_note: null, trainer: q.name || '', trainer_qual: q.qual || '', eff_by: ok ? q.name : null } : {}) }));
}
export function topicsOf(body) {
  return String(body || '').split(/\r?\n/).map((l) => l.replace(/^\s*(\d+[.)]|[-*])\s*/, '').trim()).filter((l) => l.length > 1);
}
// A signature that could not be loaded is said so in its cell, never a blank cell (15/10/2026, A1): a blank
// signature box on the training record reads as "did not sign".
export const F0801_MISS = '\u0000miss';
export const F0801_MISS_HTML = '<span style="color:#c00000;font-size:10px;font-weight:bold">\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05d8\u05e2\u05e0\u05d4 (\u05e9\u05de\u05d5\u05e8\u05d4 \u05d1\u05de\u05e2\u05e8\u05db\u05ea)</span>';
// The form is built in the manager's browser (15/10/2026, A1): the server sends this same HTML with a
// placeholder in each signature's src, the browser loads the signatures with the manager's token and puts
// them in, and posts the finished HTML back. One builder, here.
export const F0801_PH = 'data:tap-sig,';
export const F0801_TAG = ['<img class="sig" alt="" src="', '">'];
// A joint training: its quality form names its own trainer before it opens for signing (qaUnnamed), and she signs it before it
// is closed and filed (qaUnsigned), in the app or on her own personal link (30/12/2026, Michael: "I do not want my name to
// appear on the quality form"; the QR works also before she signed, and an unsigned quality form is never filed at a close).
const qaPart = (talk) => ((partsOf(talk) || []).find((p) => p.part === 'quality') || {}).talk || null;
export const qaUnsigned = (talk) => { const p = qaPart(talk); return !!p && !p.own_sig; };
export const qaUnnamed = (talk) => qaUnsigned(talk) && !(talk.qa_tr && String(talk.qa_tr.name || '').trim() && String(talk.qa_tr.qual || '').trim());
export const QA_CLOSE_MSG = '\u05de\u05d3\u05e8\u05d9\u05db\u05ea \u05d4\u05d0\u05d9\u05db\u05d5\u05ea \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05de\u05d4 \u05e2\u05dc \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea. \u05e7\u05d5\u05d3\u05dd \u05d4\u05d9\u05d0 \u05d7\u05d5\u05ea\u05de\u05ea \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d0\u05d9\u05e9\u05d9 \u05e9\u05dc\u05d4, \u05d5\u05d0\u05d6 \u05e1\u05d5\u05d2\u05e8\u05d9\u05dd.';
// A joint annual training in one document: its forms one after the other, each complete (the preview, and a digital training).
// qaSig: the signature of the quality form's own trainer. noQa: without the quality form (she has not signed it yet).
export function form0801Html(talk, reads, sigOf, trSig, qaSig, noQa) {
  const css = 'body{font-family:Arial,sans-serif;font-size:12px;direction:rtl;margin:0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #000;padding:3px 5px;vertical-align:middle}'
    + 'th{background:#d9d9d9;font-weight:normal}.pg{page-break-after:always;padding:8px 4px}.pg:last-child{page-break-after:auto}.h1{font-size:17px;font-weight:bold;text-align:center}'
    + '.sig{height:26px;max-width:120px}.lbl{font-weight:bold}.t2{color:#c00000;font-weight:bold;text-decoration:underline;margin:10px 0 4px}';
  const out = (partsOf(talk) || [{ talk }]).filter((p) => !(noQa && p.part === 'quality')).map((p) => form0801Pages(p.talk, reads, sigOf, p.talk.own ? qaSig : trSig)).join('');
  return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><title>08.01</title><style>' + css + '</style></head><body>' + out + '</body></html>';
}
function form0801Pages(talk, reads, sigOf, trSig) {
  const e = esc, dt = fdate(talk.d), yn = (v) => (v === true ? '\u05db\u05df' : v === false ? '\u05dc\u05d0' : '');
  // The kinds of training ticked before publishing (subjects, 14/10/2026), else the topics of the text.
  const topics = topicsOf(talk.subjects || talk.body); while (topics.length < 4) topics.push('');
  const img = (v) => (String(v).indexOf('data:') === 0 ? v : 'data:image/png;base64,' + v);
  const sigCell = (v) => (v === F0801_MISS ? F0801_MISS_HTML : v ? F0801_TAG[0] + img(v) + F0801_TAG[1] : '');
  const many = topics.length >= F0801_TOPICS_MANY, per = many || talk.part ? F0801_ROWS_MANY : F0801_ROWS, cols = many ? 3 : 1;
  const pages = Math.max(1, Math.ceil(reads.length / per));
  const head = (n) => '<table><tr><td rowspan="2" style="width:110px;text-align:center"><img alt="' + SITE.shortName + '" style="height:44px" src="data:image/jpeg;base64,' + LOGO_JPG + '"></td>'
    + '<td colspan="3" class="h1">\u05ea\u05d9\u05e2\u05d5\u05d3 \u05d1\u05d9\u05e6\u05d5\u05e2 \u05d4\u05d3\u05e8\u05db\u05d4</td></tr><tr><td style="font-size:11px">\u05d8\u05d5\u05e4\u05e1 08.01 \u05ea.\u05e2\u05d3\u05db\u05d5\u05df: 04/09/2012</td><td style="font-size:11px">\u05e2\u05de\u05d5\u05d3 ' + n + ' \u05de\u05ea\u05d5\u05da ' + pages + '</td><td style="font-size:11px">' + e(talk.title || '') + '</td></tr></table>';
  const lines = Math.ceil(topics.length / cols), topicTd = (i) => '<td style="width:24px;text-align:center">' + (i < topics.length ? i + 1 : '') + '</td><td>' + e(topics[i] || '') + '</td>';
  const top = '<table style="margin-top:10px">' + Array.from({ length: lines }, (_, r) => '<tr>' + (r ? '' : '<td rowspan="' + lines + '" style="width:110px;text-align:center">\u05e0\u05d5\u05e9\u05d0\u05d9 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4</td>')
    + Array.from({ length: cols }, (_, c) => topicTd(r + c * lines)).join('') + '</tr>').join('') + '</table>'
    + '<table style="margin-top:10px"><tr><td class="lbl" style="width:22%">\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05d4\u05d3\u05e8\u05db\u05d4:</td><td>' + e(dt) + '</td><td class="lbl" style="width:22%">\u05de\u05e9\u05da \u05d4\u05d4\u05d3\u05e8\u05db\u05d4:</td><td>' + e(talk.dur || '') + '</td></tr>'
    + '<tr><td class="lbl">\u05e9\u05dd \u05d4\u05de\u05d3\u05e8\u05d9\u05da:</td><td>' + e(talk.trainer || '') + (talk.trainer_qual ? ', ' + e(talk.trainer_qual) : '')
    // 30/12/2026 (Michael: "write in the notes that I trained and also an outside trainer, but the signature is mine"): form 08.01 has
    // no notes field, so the line sits in the trainer's cell and the controlled form does not change
    + (talk.trainer_note ? '<div style="font-size:11px">' + e(talk.trainer_note) + '</div>' : '') + '</td><td class="lbl">\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da:</td><td>' + sigCell(trSig) + '</td></tr></table>';
  const eff = '<div class="t2">\u05d1\u05d3\u05d9\u05e7\u05ea \u05d0\u05e4\u05e7\u05d8\u05d9\u05d1\u05d9\u05d5\u05ea</div><table><tr><td class="lbl">\u05e0\u05d3\u05e8\u05e9\u05ea: ' + yn(talk.eff_req) + '</td><td class="lbl">\u05d0\u05e4\u05e7\u05d8\u05d9\u05d1\u05d9: ' + yn(talk.eff_ok) + '</td></tr>'
    + '<tr><td><span class="lbl">\u05ea\u05d0\u05e8\u05d9\u05da:</span> ' + e(fdate(talk.eff_d)) + '</td><td><span class="lbl">\u05d4\u05de\u05e9\u05da \u05d8\u05d9\u05e4\u05d5\u05dc (\u05d0\u05dd \u05e0\u05d3\u05e8\u05e9):</span> ' + e(talk.eff_next || '') + '</td></tr>'
    + '<tr><td><span class="lbl">\u05ea\u05d0\u05d5\u05e8 \u05d4\u05d1\u05d3\u05d9\u05e7\u05d4:</span> ' + e(talk.eff_desc || '') + '</td><td><span class="lbl">\u05d7\u05ea\u05d9\u05de\u05d4:</span> ' + e(talk.eff_by || '') + (talk.eff_by && trSig ? ' ' + sigCell(trSig) : '') + '</td></tr></table>';
  let out = '';
  for (let p = 0; p < pages; p++) {
    const part = reads.slice(p * per, (p + 1) * per);
    const rows = part.map((x, i) => '<tr><td style="text-align:center">' + (p * per + i + 1) + '</td><td>' + (/^[A-Za-z]/.test(x.emp_name || '') ? '<bdi>' + e(x.emp_name) + '</bdi>' : e(x.emp_name || '')) + '</td><td>' + e(x.dept || '') + '</td><td dir="ltr" style="text-align:right">' + e(x.id_no || '') + '</td><td>' + sigCell(sigOf(x)) + '</td></tr>');
    while (rows.length < per && p === pages - 1) rows.push('<tr><td style="height:22px"></td><td></td><td></td><td></td><td></td></tr>');
    out += '<div class="pg">' + head(p + 1) + top
      + '<div class="t2">\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05de\u05e9\u05ea\u05ea\u05e4\u05d9\u05dd</div><table><tr><th style="width:36px">\u05de\u05e1"\u05d3</th><th>\u05e9\u05dd \u05e2\u05d5\u05d1\u05d3</th><th>\u05de\u05d7\u05dc\u05e7\u05d4</th><th>\u05de\u05e1\' \u05d6\u05d4\u05d5\u05ea</th><th style="width:130px">\u05d7\u05ea\u05d9\u05de\u05d4</th></tr>' + rows.join('') + '</table>'
      + (p === pages - 1 ? eff : '') + '</div>';
  }
  return out;
}
// Security 24/12/2026: read with the service key from an address written in a row; one with ../ reached a table or the users
// list and came back in the preview of form 08.01. Only one flat file of our photos bucket passes (storagePath).
async function storageU8(env, url) {
  const sp = storagePath(url, SB);
  if (!sp) return null;
  try {
    const r = await fetch(SB + '/storage/v1/object/' + sp.bucket + '/' + encodeURIComponent(sp.path), { headers: sbH(env) });
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch (e) { return null; }
}
async function storageB64(env, url) {
  try {
    const u8 = await storageU8(env, url);
    if (!u8 || !u8.length) return null;   // an empty file is "not loaded", never a blank cell
    // A signature drawn in the app is uploaded as JPEG (_fileUpload compresses images), the workers' as PNG.
    return 'data:' + (u8[0] === 0xFF && u8[1] === 0xD8 ? 'image/jpeg' : 'image/png') + ';base64,' + b64(u8);
  } catch (e) { return null; }
}
// The induction photos kept until the form is filed (15/10/2026). A failed upload never fails the signature:
// the photo still goes into the form, it is only not kept for a resend.
const docPath = (id, i) => DOCS_DIR + id + '/' + (i + 1) + '.jpg';
function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
export async function keepDocs(env, id, docs) {
  const done = await Promise.all((docs || []).map(async (d, i) => {
    try {
      const r = await headFetch(SB + '/storage/v1/object/' + DOCS_BUCKET + '/' + docPath(id, i), { method: 'POST', headers: sbH(env, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }), body: unb64(d) }, DOC_KEEP_MS);
      return r.ok ? docPath(id, i) : null;
    } catch (e) { return null; }
  }));
  return done.filter(Boolean);
}
export async function dropDocs(env, paths) {
  if (!paths || !paths.length) return false;
  try {
    const r = await headFetch(SB + '/storage/v1/object/' + DOCS_BUCKET, { method: 'DELETE', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) }, DOC_KEEP_MS);
    return r.ok;
  } catch (e) { return false; }
}
// The kept photos of one signature, in their order (1.jpg, 2.jpg ...), at most MAX_DOCS.
async function loadDocs(env, id) {
  const dir = DOCS_DIR + id + '/';
  const r = await headFetch(SB + '/storage/v1/object/list/' + DOCS_BUCKET, { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ prefix: dir, limit: 20 }) }, DOC_KEEP_MS);
  if (!r.ok) throw new Error('docs list ' + r.status);
  const names = ((await r.json()) || []).map((x) => String((x && x.name) || '')).filter((n) => /^\d+\.jpg$/.test(n))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).slice(0, MAX_DOCS);
  const docs = [], paths = [];
  for (const n of names) {
    const d = await headFetch(SB + '/storage/v1/object/' + DOCS_BUCKET + '/' + dir + n, { headers: sbH(env) }, DOC_KEEP_MS);
    if (!d.ok) throw new Error('docs read ' + d.status);
    docs.push(b64(new Uint8Array(await d.arrayBuffer()))); paths.push(dir + n);
  }
  return { docs, paths };
}
// The server builds the form itself only for a small training (15/10/2026, A1): Cloudflare's free plan allows
// 50 calls out of one request, and each signature is one. Above this, the app builds it in the browser.
export const F0801_SERVER_MAX = 20;
export const F0801_MAX_BYTES = 25 * 1024 * 1024;
// The message names the cap that was passed (retro 02/12/2026: the digital path, capped at 12, said "more than 20").
export const f0801BigMsg = (max) => '\u05d9\u05d5\u05ea\u05e8 \u05de-' + max + ' \u05d7\u05d5\u05ea\u05de\u05d9\u05dd: \u05dc\u05d4\u05e4\u05d9\u05e7 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 08.01 \u05de\u05d4\u05de\u05e1\u05da "\u05de\u05d9 \u05d7\u05ea\u05dd" \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4';
export const F0801_BIG_MSG = f0801BigMsg(F0801_SERVER_MAX);
// A form produced while a digital annual / quality training is still open does not stop the "open for more than a week" warning
// (form_at): signatures after it are filed without a mail until the close (review 24/12/2026).
export const f0801MidWay = (talk) => isDigital(talk) && f0801MailAtClose(talk) && !isClosed(talk);
async function f0801MailFailed(env, talk, out) { if (out && !out.mailed && isDigital(talk)) await digital0801Alert(env, talk, out, undefined, 'close_').catch(() => null); }
// POST /api/talk?op=form0801&id=<talk>&miss=<n>, Content-Type text/html: the finished form from the manager's
// browser (15/10/2026, A1). Manager or admin, as every op here; the body is checked to be the 08.01 page and
// not over F0801_MAX_BYTES, and is filed and mailed as it came (no parsing: the free plan's CPU).
export async function form0801Upload(env, request) {
  const allowed = defaultAllowedOrigins(env);
  const cors = corsHeaders(request.headers.get('origin') || '', allowed, 'POST,OPTIONS');
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);
  const who = await requireRole(request, env, ['admin', 'manager']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status || 401, cors);
  const q = new URL(request.url).searchParams, id = String(q.get('id') || ''), miss = Math.max(0, parseInt(q.get('miss') || '0', 10) || 0);
  const len = +(request.headers.get('content-length') || 0);
  if (len > F0801_MAX_BYTES) return jsonResp({ error: 'too large', max: F0801_MAX_BYTES }, 413, cors);
  const hb = new Uint8Array(await request.arrayBuffer());
  if (hb.length > F0801_MAX_BYTES) return jsonResp({ error: 'too large', max: F0801_MAX_BYTES }, 413, cors);
  const head = new TextDecoder().decode(hb.subarray(0, 2048));
  if (!/^<!doctype html>/i.test(head) || head.indexOf('<title>08.01</title>') < 0) return jsonResp({ error: 'not a form 08.01' }, 400, cors);
  const [tr, rr] = await Promise.all([
    fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(id) + '&select=*', { headers: sbH(env) }),
    fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(id) + '&select=id,emp_name&order=read_at.asc', { headers: sbH(env) }),
  ]);
  const t = tr.ok ? ((await tr.json()) || [])[0] : null;
  if (!t) return jsonResp({ error: 'not found' }, 404, cors);
  const reads = rr.ok ? await rr.json() : null;
  if (!Array.isArray(reads)) return jsonResp({ error: 'reads' }, 502, cors);
  if (!reads.length) return jsonResp({ error: 'no signatures yet' }, 409, cors);
  if (qaUnsigned(t)) return jsonResp({ error: 'qa_unsigned' }, 409, cors);
  // Built before she signed, or before she signed again on other topics (refutation 30/12/2026): the browser builds it again.
  if (qaPart(t) && q.get('qa') !== String(t.qa_tr.at)) return jsonResp({ error: 'qa_changed' }, 409, cors);
  // The forms of a joint annual training come in one body, their sizes in the address (parts=safety:<bytes>,env:<bytes>...).
  const cut = q.get('parts') ? f0801Cut(t, q.get('parts'), hb) : null;
  if (cut && cut.error) return jsonResp({ error: cut.error }, 400, cors);
  try {
    const names = reads.map((x) => x.emp_name);
    const out = cut ? await fileParts0801(env, t, cut.list, reads.length, miss) : await fileForm0801(env, t, hb, reads.length, miss, undefined, names);
    await f0801SettleSafe(env, t, reads.length, undefined, out);
    // Review 24/12/2026: this is now the only mail of the training, so a failed one is told on WhatsApp (it said only "filed").
    await f0801MailFailed(env, t, out);
    if (f0801MidWay(t)) return jsonResp(Object.assign({ ok: true, form_at: null }, out), 200, cors);
    const at = new Date().toISOString();
    const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(t.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ form_at: at }) }).catch(() => null);
    return jsonResp(Object.assign({ ok: true, form_at: p && p.ok ? at : null }, out), 200, cors);
  } catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e).substring(0, 160) }, 502, cors); }
}
// The body cut into the training's own parts: every part once, in order, each a form 08.01, and nothing left over.
export function f0801Cut(talk, spec, hb) {
  const ps = partsOf(talk) || [], want = String(spec).split(',').map((x) => /^([a-z]+):(\d{1,9})$/.exec(x));
  if (!ps.length || want.length !== ps.length || want.some((m, i) => !m || m[1] !== ps[i].part)) return { error: 'parts' };
  let at = 0; const list = [];
  for (let i = 0; i < ps.length; i++) {
    const b = hb.subarray(at, at + (+want[i][2])), head = new TextDecoder().decode(b.subarray(0, 2048));
    if (b.length !== +want[i][2] || !/^<!doctype html>/i.test(head) || head.indexOf('<title>08.01</title>') < 0) return { error: 'parts' };
    at += b.length; list.push(Object.assign({ bytes: b }, ps[i]));
  }
  return at === hb.length ? { list } : { error: 'parts' };
}
// The copy kept while a digital training was open held all the forms together: the separate ones replace it.
async function dropJoint0801(od, talk, nowMs) {
  if (!isDigital(talk) || !partsOf(talk)) return; // one form: the same name as the form just filed
  const day = new Date(nowMs || Date.now()).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }), folder = f0801Folder(talk, day);
  for (const ext of ['.pdf', '.html']) { const name = f0801Base(talk, day) + ext; await trashFile(od.token, folder + '/' + name, F0801_TRASH, folder.split('/').pop() + ' - ' + name).catch(() => null); }
}
// Files each part on its own and mails them all once. One that fails stops here with its name: no mail, no form_at, and the
// next try files them all again (the ones already filed go to the to-delete folder, as on any filing again).
export async function fileParts0801(env, talk, list, n, miss, nowMs) {
  const files = [];
  for (const p of list) {
    try {
      const o = await fileForm0801(env, p.talk, p.bytes, n, miss, nowMs, undefined, { defer: async (out, bytes, type) => { files.push({ part: p.part, title: p.name, name: out.name, url: out.url, pdf: out.pdf, bytes, type }); return true; } });
      if (o.prevErr) files[files.length - 1].prevErr = o.prevErr;
    } catch (e) { throw new Error(p.name + ': ' + String((e && e.message) || e).substring(0, 120)); }
  }
  const out = { pdf: files.every((f) => f.pdf), url: files[0].url, name: files[0].name, mailed: false, n, miss: miss || 0 };
  const od = await accessToken(env);
  await dropJoint0801(od, talk, nowMs);
  await mail0801(od, talk, out, null, null, null, files);
  out.parts = files.map((f) => ({ part: f.part, title: f.title, name: f.name, url: f.url, pdf: f.pdf, prevErr: f.prevErr }));
  return out;
}
// The signatures in parallel; a signature that is not there is F0801_MISS, counted, never a blank cell.
// 23/12/2026 (Michael: more than 12 signers, automatic): one subrequest per signature was the cap (Cloudflare allows
// 50 a request), so a copy of each signature is kept in toolbox_sigs (service role only) and read in one request.
// A signature that is not there yet is fetched from Storage and kept. With more than `budget` of those, nothing is
// built: `budget` of them are kept for the next try and the caller is told (never a form with signatures left out).
// Security review and refutation 23/12/2026: a time limit on both calls (a stuck write held the worker's own request),
// and no copy of an oversized image (150 of them would not fit the Worker's memory; a real signature is 10-30K).
export const F0801_SIG_KEEP_MAX = 120000, SIGS_READ = 100;
export function keepSigs(env, list) {
  const rows = list.filter((x) => x.b64.length <= F0801_SIG_KEEP_MAX);
  if (!rows.length) return Promise.resolve(null);
  return fetch(SB + '/rest/v1/toolbox_sigs?on_conflict=read_id', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(rows), signal: AbortSignal.timeout(4000) }).catch(() => null);
}
async function keptSigs(env, reads) {
  const out = new Map(), ids = reads.filter((x) => x.sig_url).map((x) => encodeURIComponent(x.id)), some = [];
  // 30/12/2026: in groups, so the address of the request stays short also with hundreds of signers
  for (let i = 0; i < ids.length; i += SIGS_READ) some.push(ids.slice(i, i + SIGS_READ));
  await Promise.all(some.map(async (g) => {
    try {
      const r = await fetch(SB + '/rest/v1/toolbox_sigs?select=read_id,b64&read_id=in.(' + g.join(',') + ')', { headers: sbH(env), signal: AbortSignal.timeout(8000) });
      const rows = r.ok ? await r.json() : [];
      (Array.isArray(rows) ? rows : []).forEach((x) => { if (x && /^data:image/.test(String(x.b64))) out.set(x.read_id, x.b64); });
    } catch (e) { /* no copy: fetched from Storage */ }
  }));
  return out;
}
async function sigsOf(env, talk, reads, budget) {
  const kept = await keptSigs(env, reads);
  const need = reads.filter((x) => x.sig_url && !kept.has(x.id));
  // Shuffled when over the budget: the same unreadable files at the head of the list must not use it up every time.
  const now = budget && need.length > budget ? need.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, budget).map((x) => x[1]) : need;
  const got = await Promise.all(now.map((x) => storageB64(env, x.sig_url)));
  const fresh = [];
  now.forEach((x, i) => { if (got[i]) { kept.set(x.id, got[i]); fresh.push({ read_id: x.id, b64: got[i] }); } });
  await keepSigs(env, fresh);
  if (now.length < need.length) return { over: true, left: need.length - fresh.filter((x) => x.b64.length <= F0801_SIG_KEEP_MAX).length };
  const all = reads.map((x) => kept.get(x.id) || null);
  const sigs = {}; let miss = 0;
  reads.forEach((x, i) => { sigs[x.id] = x.sig_url ? (all[i] || F0801_MISS) : null; if (x.sig_url && !all[i]) miss++; });
  let trSig = null;
  if (talk.trainer_sig_url) { trSig = await storageB64(env, talk.trainer_sig_url); if (!trSig) { trSig = F0801_MISS; miss++; } }
  const qaUrl = (qaPart(talk) || {}).own_sig; let qaSig = null;
  if (qaUrl) { qaSig = await storageB64(env, qaUrl); if (!qaSig) { qaSig = F0801_MISS; miss++; } }
  return { sigs, trSig, qaSig, miss };
}
export async function file0801(env, talk, reads, nowMs, budget) {
  if (qaUnsigned(talk)) throw new Error(QA_CLOSE_MSG);
  const s = await sigsOf(env, talk, reads, budget);
  if (s.over) throw new Error(F0801_WARM_MSG);
  const page = (tk) => new TextEncoder().encode(form0801Html(tk, reads, (x) => s.sigs[x.id], s.trSig, s.qaSig)), ps = partsOf(talk);
  const out = ps ? await fileParts0801(env, talk, ps.map((p) => Object.assign({ bytes: page(p.talk) }, p)), reads.length, s.miss, nowMs)
    : await fileForm0801(env, talk, page(talk), reads.length, s.miss, nowMs, reads.map((x) => x.emp_name));
  await f0801SettleSafe(env, talk, reads.length, nowMs, out);
  return out;
}
// A digital training (01/12/2026, Michael after signing the electricians' video training: "I did not get a mail with the
// form, and it was not filed"; in the questionnaire: "both filing and mail"): an annual / quality training with a video
// is signed alone on a phone, with no manager closing it. After every signature its form 08.01 is built here, filed
// (the previous copy goes to the trash folder, as on a close) and mailed. form_at is not set: the training stays open.
export const isDigital = (talk) => !!talk && TYPED_KINDS.indexOf(talk.kind) >= 0 && !!talk.video_url;
// Security review 01/12/2026: the sign request already made its own calls out, so the cap is lower than a close's
// (F0801_SERVER_MAX); a closed training is not filed again; and when a signature arrived while this form was being built,
// this (older) form is not filed: the newer signature's own job files the fuller one, never the other way round.
export const F0801_DIGITAL_MAX = 150;   // signers of one form (size and CPU)
export const F0801_CLOSE_FETCH = 15;    // the same for a close on the server (under 50 calls with room)
export const F0801_DIGITAL_FETCH = 10;  // signatures with no copy that one signature's job still fetches
export const F0801_WARM_MSG = '\u05d8\u05d5\u05e4\u05e1 08.01 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7: \u05dc\u05d4\u05e4\u05d9\u05e7 \u05d0\u05d5\u05ea\u05d5 \u05de\u05d4\u05de\u05e1\u05da "\u05de\u05d9 \u05d7\u05ea\u05dd"';
export const F0801_DIGITAL_BIG_MSG = f0801BigMsg(F0801_DIGITAL_MAX);
async function readsOf(env, id) {
  const rr = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + id + '&select=id,emp_name,dept,id_no,sig_url,read_at&order=read_at.asc', { headers: sbH(env) });
  if (!rr.ok) return null;
  const reads = await rr.json();
  return Array.isArray(reads) ? reads : null;
}
// 24/12/2026 (Michael: "I do not want a mail every time a worker finishes, one at the end with everyone"): an annual or quality
// training is signed over days, so a signature files the form and mails nothing (a short WhatsApp instead, talkSignedStep). The mail goes once, at the close in the app,
// or when he asks for it (routine-db talk_file0801). A new worker's field training (one signer) still mails after ten minutes.
export const f0801MailAtClose = (talk) => !!talk && (talk.kind === KIND_ANN || talk.kind === KIND_QA);
export async function fileDigital0801(env, talkId, nowMs, opts) {
  const id = encodeURIComponent(String(talkId || ''));
  const reads = await readsOf(env, id);
  if (!reads) return { error: 'reads' };
  if (!reads.length) return { error: 'no signatures' };
  if (reads.length > F0801_DIGITAL_MAX) return { error: F0801_DIGITAL_BIG_MSG };
  const full = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + id + '&select=*', { headers: sbH(env) });
  const t = full.ok ? ((await full.json()) || [])[0] : null;
  if (!t || !isDigital(t) || t.s !== S_PUB) return { error: 'not a published digital training' };
  if (isClosed(t)) return { error: 'closed' };
  const sg = await sigsOf(env, t, reads, F0801_DIGITAL_FETCH);
  if (sg.over) return { error: F0801_WARM_MSG };
  // the quality form waits for its own trainer's signature: until then the file holds the other forms only (security review 30/12/2026)
  const noQa = qaUnsigned(t), html = form0801Html(t, reads, (x) => sg.sigs[x.id], sg.trSig, sg.qaSig, noQa);
  // 24/12/2026: defer writes the waiting note once the form is filed. When it could not be written nobody would mail the form:
  // false = mail it now, with the file at hand. An annual / quality training has no mail before its close (Michael,
  // 24/12/2026): there it stays an alert.
  const defer = opts && opts.defer ? async (o) => {
    try { if (await f0801Queue(env, t, o)) o.queueHeld = true; return true; } catch (e) { o.queueErr = String((e && e.message) || e).substring(0, 120); return f0801MailAtClose(t); }
  } : null;
  // Deep review 16/12/2026: the "newer signature" check runs right before the form goes into the folder (gate), not
  // before the PDF: a slow signer's job (5 signers) used to pass it, convert, and then trash the faster signer's form
  // (6 signers, same file name), and the deferred mail attached the 5. A failed read files as before.
  // 24/12/2026: null = the signers could not be read (falsy at the first check, but a filed form is then never replaced).
  const gate = async () => { const again = await readsOf(env, id).catch(() => null); return again ? again.length > reads.length : null; };
  const out = await fileForm0801(env, t, new TextEncoder().encode(html), reads.length, sg.miss, nowMs, reads.map((x) => x.emp_name), { defer, gate });
  if (out.skipped) return { error: 'newer signature', skipped: true };
  if (noQa) out.quality_form = 'waits for the quality trainer signature';
  // told up to the last signer in THIS form, not up to now: one who signed while it was mailed is still told (review 24/12/2026)
  // and after a mail in place of the note: a write that was saved though its answer was lost must not mail again
  if (!defer || out.mailed) await f0801SettleSafe(env, t, reads.length, nowMs, out, reads[reads.length - 1].read_at);
  return out;
}
// One mail per training, not one per signer (02/12/2026, Michael on WhatsApp after the forklift training: two workers
// signed one after the other on one phone, and two mails "form 08.01" came at 12:41 and 12:42: "there is no way it
// should arrive twice"). After a signature the form is still built and filed at once (the same file, with everyone so
// far), but the mail waits: the filing leaves a note in server_state (one key per training), and the five-minute watch
// (wa-morning, digital0801MailStep) mails the filed form once nobody signed for F0801_MAIL_QUIET_MS. Both the group
// link and the personal link. A later signer (another shift) files again and gets one more mail, with everyone.
// routine-db talk_file0801 (on request) still mails at once, and marks the waiting note sent (f0801Settle).
export const F0801_MAIL_KEY = 'talk_0801_mail_';
export const F0801_MAIL_QUIET_MS = 10 * 60000;
export const F0801_MAIL_WINDOW_MS = 3 * 86400000;
export const F0801_LATE_MAX_MS = 30 * 86400000; // a note older than F0801_MAIL_WINDOW_MS is no longer mailed, it is told (f0801LateStep), up to this age
export const F0801_MAIL_TRIES = 3;
export const f0801MailKey = (id) => F0801_MAIL_KEY + String(id || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 60);
// retro 10/12/2026: a slow signer's filing (n=5) must not overwrite the note of a faster one (n=6), nor a note already sent
// at the same or a higher n (a second mail). Anything unreadable or older is replaced as before.
export function f0801QueueWrite(cur, n) {
  let c = null;
  try { c = cur ? JSON.parse(cur) : null; } catch (e) { c = null; }
  if (!c || typeof c !== 'object') return true;
  const cn = Number(c.n) || 0;
  if (cn > n) return false;
  if (c.sent && cn >= n) return false;
  return true;
}
// Deep review 16/12/2026: a note held back on purpose (a faster signer's newer note, or one already sent) is not an error:
// returns true and Michael gets no "the mail will not be sent" alert (that mail does go out, with everyone). Only a real
// failed write (a status, or still a conflict after the tries) throws and reaches queueErr.
// The signers already told on WhatsApp (toldAt = the newest read_at told) stay known when a newer note replaces the old one.
export function f0801Told(cur) {
  let c = null; try { c = JSON.parse(cur || 'null'); } catch (e) { c = null; }
  return c && c.toldAt && !isNaN(Date.parse(c.toldAt)) ? { toldAt: c.toldAt } : {};
}
async function f0801Queue(env, talk, out) {
  const base = { id: talk.id, folder: out.folder, name: out.name, n: out.n, miss: out.miss || 0, url: out.url || null };
  let held = false;
  const w = await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), f0801MailKey(talk.id), (cur) => { held = !f0801QueueWrite(cur, out.n); return held ? { write: false } : { value: JSON.stringify(Object.assign({}, base, f0801Told(cur))) }; });
  if (w.written) return false;
  if (held && !w.status && !w.conflict) return true;
  throw new Error('queue ' + (w.status || 'conflict'));
}
// Deep review 09/12/2026: a mail sent at once (routine-db talk_file0801) left the signature's note unsent, and ten quiet
// minutes later the watch mailed the same form again. A mail at once with n signers settles a note of n or fewer
// (it already went out with them); a note of a newer signer (more than n) stays and is mailed by the watch.
export function f0801SettleValue(cur, n, atIso, toldAt) {
  let v = null; try { v = JSON.parse(cur || 'null'); } catch (e) { v = null; }
  if (!v || v.sent || (v.n || 0) > n) return null;
  return JSON.stringify(Object.assign({}, v, { sent: atIso, via: 'now' }, toldAt ? { toldAt } : {}));
}
// Every mail at once settles it: routine-db talk_file0801, the app's "form 08.01 with all signers" button (server-built
// or browser-built) and a close. Only a digital training (the only one with a note; one or two calls out more), only
// after the mail went out; a failure is reported in out.settleErr, never thrown.
async function f0801SettleSafe(env, talk, n, nowMs, out, toldAt) {
  if (!out || !out.mailed || !talk || !talk.id || !isDigital(talk)) return;
  try { await f0801Settle(env, talk.id, n, nowMs, toldAt); } catch (e) { out.settleErr = String((e && e.message) || e).substring(0, 120); }
}
async function f0801Settle(env, talkId, n, nowMs, toldAt) {
  const at = new Date(nowMs || Date.now()).toISOString();
  return stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), f0801MailKey(talkId), (cur) => {
    const value = f0801SettleValue(cur, n, at, toldAt);
    return value ? { value } : { write: false };
  });
}
// Pure: which queued note to mail now. rows = server_state rows (key, value, updated_at) already older than the quiet
// time; a note already sent, or broken, is passed over. The oldest first, one per tick (the watch's budget of calls).
export function f0801MailPick(rows) {
  for (const x of Array.isArray(rows) ? rows : []) {
    let v = null; try { v = JSON.parse(x.value || 'null'); } catch (e) { v = null; }
    if (v && !v.sent && v.id && v.folder && v.name) return { key: x.key, raw: x.value, q: v };
  }
  return null;
}
// Wait while a signature newer than the filed note came in during the quiet time (its own filing is on the way).
export function f0801MailWait(q, reads, nowMs) {
  if (!Array.isArray(reads) || reads.length <= (q.n || 0)) return false;
  const last = reads.reduce((m, x) => Math.max(m, Date.parse(x.read_at) || 0), 0);
  return nowMs - last < F0801_MAIL_QUIET_MS;
}
// 24/12/2026 (Michael: "a short WhatsApp that worker so and so did it, and how many did the training so far"): an annual or
// quality training has no mail until its close; the same waiting note sends one short message with who signed since the last
// one. Workers who sign one after another come in one message. Kind done: kept for the morning at night and on the weekend.
export const TALK_SIGNED_NAMES = 15;
export function talkSignedText(talk, reads, toldAt) {
  const from = Date.parse(toldAt || '') || 0, all = Array.isArray(reads) ? reads : [];
  const fresh = all.filter((x) => (Date.parse(x.read_at) || 0) > from);
  if (!fresh.length) return null;
  const nm = fresh.map((x) => waOneLine(keyboardText(x.emp_name || ''), 40)).filter(Boolean), more = fresh.length - Math.min(nm.length, TALK_SIGNED_NAMES);
  return '\u05d4\u05d3\u05e8\u05db\u05d4: ' + waOneLine(keyboardText(talk.title || ''), 60) + '\n\u05e1\u05da \u05d4\u05db\u05d5\u05dc \u05e2\u05d1\u05e8\u05d5: ' + all.length // before the names: the morning list cuts a long line
    + '\n\u05e1\u05d9\u05d9\u05de\u05d5 \u05e2\u05db\u05e9\u05d9\u05d5: ' + nm.slice(0, TALK_SIGNED_NAMES).join(', ') + (more > 0 ? ' \u05d5\u05e2\u05d5\u05d3 ' + more : '');
}
// 24/12/2026: a worker signed while the message was being sent, his note replaced the claimed one and took its "told up to",
// and then the message failed: the names in it were never told. The newer note goes back to the time told before. Pure.
export function f0801Untold(cur, claimV, before) {
  let c = null, k = null; try { c = JSON.parse(cur || 'null'); k = JSON.parse(claimV || 'null'); } catch (e) { return null; }
  if (!c || !k || !k.toldAt || c.toldAt !== k.toldAt) return null;
  const v = Object.assign({}, c, { toldAt: before }); if (!before) delete v.toldAt;
  return JSON.stringify(v);
}
async function talkSignedStep(env, talk, pick, reads, now) {
  const { key, raw, q } = pick, H = sbH(env, { 'Content-Type': 'application/json' }), sentIso = new Date(now).toISOString();
  const text = talkSignedText(talk, reads, q.toldAt);
  const last = reads.reduce((m, x) => Math.max(m, Date.parse(x.read_at) || 0), 0);
  // claimed before the send, as the mail: a failed write never sends the same names every five minutes
  const claimV = JSON.stringify(Object.assign({}, q, { sent: sentIso, n: Math.max(q.n || 0, reads.length) }, last ? { toldAt: new Date(last).toISOString() } : {}));
  const claim = await stateCas(SB, H, key, (cur) => cur === raw ? { value: claimV } : { write: false }).catch(() => ({ written: false }));
  if (!claim.written) return { id: q.id, wait: true, claim: false };
  if (!text) return { id: q.id, skip: 'told' };
  let sent = null;
  try { const to = await ownerWa(env, SB); if (to) sent = await sendToOwner(env, to, text, { kind: 'done', ref: TALK_SIGNED_REF, windowOpen: await ownerWindowOpen(env, SB) }); } catch (e) { sent = null; }
  if (sent && sent.ok) return { id: q.id, told: true, n: reads.length };
  // not sent: given back up to three times; after that these names come with the next signer (toldAt stays the old one)
  const tries = (q.tries || 0) + 1;
  await stateCas(SB, H, key, (cur) => {
    if (cur === claimV) return { value: JSON.stringify(Object.assign({}, q, { tries }, tries >= F0801_MAIL_TRIES ? { sent: sentIso, failed: true } : {})) };
    const value = f0801Untold(cur, claimV, q.toldAt);
    return value ? { value } : { write: false };
  }).catch(() => null);
  return { id: q.id, told: false, tries };
}
// The close on request (24/12/2026, Michael: "I will tell the assistant when to close, and then I get the updated form";
// 30/12/2026: "when I talk to you here or through the assistant and say close the forms, it can do it"). His tap (routine-db
// talk_close_ask -> talk_close) only closes and leaves a job; the five-minute watch (wa-morning) files the forms one by one,
// mails them and writes to him. One request has about 30 seconds, and three forms of 170 signers may need more: each form filed
// is kept in the job, so a run that was cut goes on from there. The app's own close is not changed.
export const TALK_CLOSE_JOB = 'talk_close_job_', TALK_CLOSE_TRIES = 6, F0801_CLOSE_MAX = 400, TALK_CLOSE_LEASE_MS = 3 * 60000;
export const TALK_CLOSE_SETTLE_MS = 60000, TALK_CLOSE_STEP_MS = 9000, TALK_CLOSE_PDF_MS = 20000;
export const talkCloseKey = (id) => TALK_CLOSE_JOB + String(id || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 60);
export const talkMailTo = (talk) => String((talk && talk.mail_cc) || '').split(/[,;\s]+/).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 5);
// Pure: what Michael saw in the question. Any change until the forms went out stops it (security review 30/12/2026: a mail_cc
// edited after the tap would have received every worker's ID number). closed_at is compared apart.
export function talkCloseFp(r) {
  return JSON.stringify(['title', 'd', 'kind', 'subjects', 'trainer', 'trainer_qual', 'trainer_note', 'trainer_signed_at', 'trainer_sig_url', 'dur', 'eff_desc', 'eff_ok', 'mail_cc', 'qa_tr'].map((k) => (r && r[k] !== undefined ? r[k] : null)));
}
const closeParts = (talk) => partsOf(talk) || [{ part: 'all', name: null, talk }];
// Why this training cannot be closed on request, or null.
export function talkCloseWhy(t) {
  if (!t || !f0801MailAtClose(t) || t.s !== S_PUB) return 'only a published annual / quality training';
  if (qaUnsigned(t)) return QA_CLOSE_MSG;
  return null;
}
export async function talkCloseStart(env, t, nowMs) {
  SB = sbFrom(env);
  const why = talkCloseWhy(t);
  if (why) return { error: why };
  if (t.closed_at && t.form_at) return { already: true, closed_at: t.closed_at };
  const at = new Date(nowMs || Date.now()).toISOString(), H = sbH(env, { 'Content-Type': 'application/json' });
  // the job first: a close whose job was not written would leave a closed training with no form
  const w = await stateCas(SB, H, talkCloseKey(t.id), (cur) => {
    let v = null; try { v = JSON.parse(cur || 'null'); } catch (e) { v = null; }
    return v && !v.done && t.closed_at ? { write: false } : { value: JSON.stringify({ id: t.id, at, closed: t.closed_at || at, fp: talkCloseFp(t), tries: 0, files: [] }) };
  }).catch(() => null);
  if (!w || (!w.written && (w.status || w.conflict))) return { error: 'the job was not saved, nothing was closed' };
  if (t.closed_at) return { closed_at: t.closed_at, queued: true };
  const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(t.id) + '&closed_at=is.null', { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(t.first_closed_at ? { closed_at: at } : { closed_at: at, first_closed_at: at }) }).catch(() => null);
  const won = p && p.ok ? await p.json().catch(() => null) : null;
  if (!Array.isArray(won)) return { error: 'close ' + (p ? p.status : 'no answer'), retry: true };
  return won.length ? { closed_at: at, queued: true } : { error: 'close conflict, try again', retry: true };
}
export function talkCloseText(talk, job, err) {
  const head = '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 "' + waOneLine(keyboardText(talk.title || ''), 80) + '" ';
  if (err) return head + '\u05e1\u05d2\u05d5\u05e8\u05d4, \u05d0\u05d1\u05dc ' + (job.sent ? '\u05e8\u05e7 ' + job.sent + ' \u05de\u05ea\u05d5\u05da ' + job.files.length + ' \u05d4\u05d8\u05e4\u05e1\u05d9\u05dd \u05e0\u05e9\u05dc\u05d7\u05d5' : '\u05d4\u05d8\u05e4\u05e1\u05d9\u05dd \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d5') + ' (' + waOneLine(keyboardText(String(err)), 100) + ').\n\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e4\u05d9\u05e7 \u05d0\u05d5\u05ea\u05dd \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4: \u05de\u05e1\u05da "\u05de\u05d9 \u05d7\u05ea\u05dd", \u05db\u05e4\u05ea\u05d5\u05e8 "\u05d8\u05d5\u05e4\u05e1 08.01 \u05e2\u05dd \u05db\u05dc \u05d4\u05d7\u05d5\u05ea\u05de\u05d9\u05dd".';
  const names = job.files.map((f) => f.title).filter(Boolean);
  return head + '\u05e0\u05e1\u05d2\u05e8\u05d4. \u05d7\u05ea\u05de\u05d5: ' + job.n + '.\n' + (names.length ? '\u05d4\u05d8\u05e4\u05e1\u05d9\u05dd \u05ea\u05d5\u05d9\u05e7\u05d5: ' + names.join(', ') : '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05ea\u05d5\u05d9\u05e7') + '.\n\u05d4\u05de\u05d9\u05d9\u05dc \u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc: ' + ['\u05d0\u05dc\u05d9\u05da'].concat(talkMailTo(talk)).join(', ') + '.'
    + (job.big && job.big.length ? '\n\u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9 \u05dc\u05e6\u05d9\u05e8\u05d5\u05e3, \u05d1\u05de\u05d9\u05d9\u05dc \u05e8\u05e7 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05e0\u05e4\u05ea\u05d7 \u05d0\u05e6\u05dc\u05da: ' + job.big.join(', ') : '') + (job.miss ? '\n\u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05e9\u05dc\u05d0 \u05e0\u05d8\u05e2\u05e0\u05d5 \u05dc\u05d8\u05d5\u05e4\u05e1: ' + job.miss : '');
}
export const talkCloseStopText = (talk, why, job) => '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 "' + waOneLine(keyboardText((talk && talk.title) || ''), 80) + '" \u05e1\u05d2\u05d5\u05e8\u05d4. ' + why + (job && job.sent ? ' (' + job.sent + ' \u05de\u05ea\u05d5\u05da ' + job.files.length + ' \u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7\u05d5)' : '') + '.\n\u05dc\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d7\u05d5\u05d6\u05e8\u05ea: \u05dc\u05d1\u05e7\u05e9 \u05de\u05de\u05e0\u05d9 \u05e9\u05d5\u05d1 \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05ea \u05d4\u05d8\u05e4\u05e1\u05d9\u05dd.';
// 31/12/2026: did this step use the call's time? Forms built or mail sent (by the result, or by the clock for a failure after
// the heavy work). A failed read, a wait or a message retry leaves the rest of the clock's steps to run on the same tick.
export const talkCloseTookCall = (tc, ms) => !!tc && (ms > 5000 || !!(tc.mailed || tc.filed || tc.warm || tc.again));
export async function talkCloseJobStep(env, nowMs) {
  SB = sbFrom(env);
  const now = nowMs || Date.now(), t0 = Date.now(), H = sbH(env, { 'Content-Type': 'application/json' });
  const r = await fetch(SB + '/rest/v1/server_state?select=key,value,updated_at&key=like.' + TALK_CLOSE_JOB + '*&value=not.like.' + encodeURIComponent('*"done"*') + '&order=updated_at.asc&limit=5', { headers: sbH(env) });
  if (!r.ok) return { error: 'read ' + r.status };
  const rows = await r.json();
  for (const row of Array.isArray(rows) ? rows : []) {
    let job = null; try { job = JSON.parse(row.value || 'null'); } catch (e) { job = null; }
    if (!job || !job.id || job.done || (job.busy && now - Date.parse(job.busy) < TALK_CLOSE_LEASE_MS) || now - Date.parse(job.at) < TALK_CLOSE_SETTLE_MS) continue;
    return talkCloseJob(env, row, job, now, t0, H);
  }
  return null;
}
async function talkCloseJob(env, row, job, now, t0, H) {
  let raw = row.value;
  // written only while the job is still the one read: a second close, or another run, is never overwritten
  const save = async (extra) => {
    const next = JSON.stringify(Object.assign({}, job, extra));
    const w = await stateCas(SB, H, row.key, (cur) => cur === raw ? { value: next } : { write: false }).catch(() => ({ written: false }));
    if (!w.written) throw new Error('job changed');
    raw = next; job = JSON.parse(next);
  };
  const tell = async (text) => {
    try { const to = await ownerWa(env, SB); const s = to ? await sendToOwner(env, to, text, { kind: 'sign', ref: 'talkclose-done', windowOpen: await ownerWindowOpen(env, SB) }) : null; return !!(s && (s.ok || s.duplicate)); } catch (e) { return false; }
  };
  // stop: he is told once, and this job never runs again (his next tap makes a new one)
  const stop = async (err, text) => {
    const ok = await tell(text);
    await save(ok ? { done: true, busy: null, failed: true, err } : { say: text, busy: null, tries: 0, err }).catch(() => null);
    return { id: job.id, failed: true, error: err };
  };
  // counted before the work, so a run that was cut counts too; every form filed starts the count again
  try { await save({ busy: new Date(now).toISOString(), tries: (job.tries || 0) + 1 }); } catch (e) { return { id: job.id, wait: true }; }
  if (job.say) { const ok = await tell(job.say); await save(ok || now - Date.parse(job.at) > 3 * 86400000 ? { done: true, busy: null, told: ok } : { busy: null }).catch(() => null); return { id: job.id, told: ok }; }
  const id = encodeURIComponent(job.id);
  let talk = null;
  try {
    const g = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + id + '&select=*', { headers: sbH(env) });
    if (!g.ok) throw new Error('read ' + g.status);
    talk = ((await g.json()) || [])[0] || null;
    // not closed: the close was not written (a tap may still do it), or it was opened again in the app. Never closed from here.
    if (talk && !talk.closed_at && now - Date.parse(job.at) < 10 * 60000) { await save({ busy: null, tries: 0 }); return { id: job.id, wait: true }; }
    // opened again, or opened and closed again in the app: that close files its own forms
    const same = !!talk && !!talk.closed_at && Date.parse(talk.closed_at) === Date.parse(job.closed);
    if (!same || (talk.form_at && !job.mailed)) { await save({ done: true, busy: null, skip: !talk ? 'gone' : !talk.closed_at ? 'open' : same ? 'filed' : 'other close' }); return { id: job.id, skip: true }; }
    // a mail that was on its way when the run was cut: nobody knows if it went out, so it is never sent again by itself
    if (job.sending !== undefined && job.sending !== null) return await stop('mail unknown', talkCloseStopText(talk, '\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e8 \u05d0\u05dd \u05d4\u05de\u05d9\u05d9\u05dc \u05e2\u05dd \u05d4\u05d8\u05e4\u05e1\u05d9\u05dd \u05d9\u05e6\u05d0. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05ea\u05d9\u05d1\u05d4', job));
    if (!job.mailed && talkCloseFp(talk) !== job.fp) return await stop('changed', talkCloseStopText(talk, '\u05e4\u05e8\u05d8\u05d9 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05e9\u05ea\u05e0\u05d5 \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d2\u05d9\u05e8\u05d4, \u05d5\u05dc\u05db\u05df \u05d4\u05e9\u05dc\u05d9\u05d7\u05d4 \u05e0\u05e2\u05e6\u05e8\u05d4', job));
    if (job.tries > TALK_CLOSE_TRIES) return await stop(job.err || 'cut', talkCloseText(talk, job, job.err || '\u05d4\u05d1\u05e0\u05d9\u05d9\u05d4 \u05e0\u05e7\u05d8\u05e2\u05d4 \u05e9\u05d5\u05d1 \u05d5\u05e9\u05d5\u05d1'));
    if (qaUnsigned(talk)) throw new Error(QA_CLOSE_MSG);
    const reads = await readsOf(env, id);
    if (!reads) throw new Error('reads');
    if (!reads.length) { await save({ done: true, busy: null, skip: 'nobody' }); return { id: job.id, skip: true }; }
    if (reads.length > F0801_CLOSE_MAX) throw new Error(f0801BigMsg(F0801_CLOSE_MAX));
    const parts = closeParts(talk);
    // a signature saved in the moment of the close, after a form was built: all the forms again, with everyone
    if (!job.mailed && job.n && job.n !== reads.length) await save({ files: [], sent: 0 });
    if (!job.mailed && job.files.length < parts.length) {
      const s = await sigsOf(env, talk, reads, F0801_CLOSE_FETCH * (job.stall ? 4 : 1));
      // some signatures had no copy: this run kept a few more, the next goes on. Fewer left = progress. The same number left
      // (images that cannot be read or kept) = the next run reads more at once, and it counts as a try, so it ends (30/12/2026).
      if (s.over) { const up = job.left === undefined || s.left < job.left; await save(Object.assign({ busy: null, left: s.left, stall: !up || !!job.stall, err: F0801_WARM_MSG }, up ? { tries: 0 } : {})); return { id: job.id, warm: true }; }
      const od0 = await accessToken(env);
      while (job.files.length < parts.length) {
        const p = parts[job.files.length], hb = new TextEncoder().encode(form0801Html(p.talk, reads, (x) => s.sigs[x.id], s.trSig, s.qaSig));
        const o = await fileForm0801(env, p.talk, hb, reads.length, s.miss, now, reads.map((x) => x.emp_name), { pdfMs: TALK_CLOSE_PDF_MS, defer: async () => true });
        await save({ n: reads.length, miss: s.miss, tries: 0, files: job.files.concat([{ title: p.name, name: o.name, folder: o.folder, url: o.url }]) });
        if (Date.now() - t0 > TALK_CLOSE_STEP_MS && job.files.length < parts.length) { await save({ busy: null }); return { id: job.id, filed: job.files.length, of: parts.length }; }
      }
      await dropJoint0801(od0, talk, now);
      if (Date.now() - t0 > TALK_CLOSE_STEP_MS) { await save({ busy: null }); return { id: job.id, filed: job.files.length, of: parts.length }; }
    }
    if (!job.mailed) {
      const od = await accessToken(env), files = await Promise.all(job.files.map(async (f) => {
        const seg = (f.folder + '/' + f.name).split('/').filter(Boolean).map(encodeURIComponent).join('/');
        const x = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + seg + ':/content', { headers: { Authorization: 'Bearer ' + od.token }, signal: AbortSignal.timeout(15000) });
        if (!x.ok) throw new Error('onedrive ' + x.status);
        return { title: f.title, name: f.name, url: f.url, type: 'application/pdf', bytes: new Uint8Array(await x.arrayBuffer()) };
      }));
      const again = await readsOf(env, id), g2 = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + id + '&select=*', { headers: sbH(env) });
      if (!again || !g2.ok) throw new Error('reads');
      // opened again or changed while the forms were built: the next run sees it and stops, nothing is mailed
      const t2 = ((await g2.json()) || [])[0] || null;
      if (!t2 || t2.closed_at !== talk.closed_at || talkCloseFp(t2) !== job.fp) { await save({ busy: null, tries: 0 }); return { id: job.id, again: true }; }
      if (again.length !== job.n) { await save({ files: [], sent: 0, busy: null, tries: 0 }); return { id: job.id, again: true }; }
      // one mail with all the forms, or one for each when together they are too big. Claimed before it goes and marked after, so
      // a form that went out is never mailed again; a refusal of the mail server gives the claim back.
      const mails = files.reduce((x, f) => x + f.bytes.length, 0) <= MAIL_ATTACH_MAX ? [files] : files.map((f) => [f]), out = { mailed: true };
      for (let i = job.sent || 0; i < mails.length; i++) {
        await save({ sending: i });
        const o = { url: mails[i][0].url, n: job.n, miss: job.miss || 0, mailed: false };
        await mail0801(od, mails.length > 1 ? partMail(talk, mails[i][0]) : talk, o, null, null, null, mails[i]);
        if (!o.mailed && !/^outlook (?!504)\d{3}/.test(o.mailErr || '')) return await stop('mail unknown', talkCloseStopText(talk, '\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e8 \u05d0\u05dd \u05d4\u05de\u05d9\u05d9\u05dc \u05e2\u05dd \u05d4\u05d8\u05e4\u05e1\u05d9\u05dd \u05d9\u05e6\u05d0. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05ea\u05d9\u05d1\u05d4', job));
        if (!o.mailed) { await save({ sending: null }); throw new Error(o.mailErr); }
        await save({ sending: null, sent: i + 1 });
      }
      await save({ big: files.filter((f) => f.bytes.length > MAIL_ATTACH_MAX).map((f) => f.title || f.name) });
      await save({ mailed: true });
      await f0801SettleSafe(env, talk, job.n, now, out);
    }
    const pw = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + id + '&closed_at=eq.' + encodeURIComponent(talk.closed_at), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ form_at: new Date(now).toISOString() }) });
    if (!pw.ok) throw new Error('form_at ' + pw.status);
    const text = talkCloseText(talk, job), ok = await tell(text);
    await save(ok ? { done: true, busy: null } : { say: text, busy: null, tries: 0 });
    return { id: job.id, mailed: true, n: job.n, told: ok };
  } catch (e) {
    const err = String((e && e.message) || e).substring(0, 160);
    if (job.tries < TALK_CLOSE_TRIES) { await save({ busy: null, err }).catch(() => null); return { id: job.id, error: err }; }
    return stop(err, talkCloseText(talk || {}, job, job.mailed ? null : err)); // mailed: only the time of the form was not written
  }
}
// 24/12/2026: a note that waited three days (F0801_MAIL_WINDOW_MS) used to leave the query with no word to anyone. Now one
// WhatsApp says so, and only then the note is marked done. Not sent = the note stays for the next tick, and null lets the
// tick go on to the fresh notes.
export function f0801LateText(talk, q) {
  const t = talk || {};
  return '\u05d8\u05d5\u05e4\u05e1 08.01 \u05e9\u05dc \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 "' + waOneLine(keyboardText(t.title || ''), 80) + '"' + (t.d ? ' (' + fdate(t.d) + ')' : '') + ' \u05ea\u05d5\u05d9\u05e7, \u05d0\u05d1\u05dc '
    + (f0801MailAtClose(t) ? '\u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e2\u05dc \u05de\u05d9 \u05e9\u05d7\u05ea\u05dd \u05dc\u05d0 \u05d9\u05e6\u05d0\u05d4' : '\u05d4\u05de\u05d9\u05d9\u05dc \u05e2\u05dd \u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05d9\u05e6\u05d0') + ' \u05db\u05d1\u05e8 3 \u05d9\u05de\u05d9\u05dd, \u05d5\u05d4\u05de\u05e2\u05e8\u05db\u05ea \u05d4\u05e4\u05e1\u05d9\u05e7\u05d4 \u05dc\u05e0\u05e1\u05d5\u05ea.\n\u05d7\u05ea\u05de\u05d5: ' + (q.n || 0) + (q.url ? '\n' + q.url : '');
}
async function f0801LateStep(env, pick, now) {
  const { key, raw, q } = pick;
  const talk = await getTalk(env, q.id), gone = !talk || isClosed(talk);
  if (!gone) {
    const a = await equipAlert(env, f0801LateText(talk, q), 'talk0801 late ' + q.id, now, { key: 'talk_0801_alert_late_' + String(q.id).substring(0, 60), ms: F0801_ALERT_MS });
    if (!a || (!a.ok && !a.skipped)) return null;
  }
  await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), key, (cur) => cur === raw ? { value: JSON.stringify(Object.assign({}, q, { sent: new Date(now).toISOString() }, gone ? { skip: 'closed' } : { late: true })) } : { write: false });
  return gone ? { id: q.id, skip: 'closed' } : { id: q.id, late: true };
}
export async function digital0801MailStep(env, nowMs) {
  SB = sbFrom(env);
  const now = nowMs || Date.now();
  const iso = (ms) => encodeURIComponent(new Date(ms).toISOString());
  // The new notes and the three-days-old ones are read apart: in one list, oldest first, twenty old ones filled the
  // limit and a new note was never read (24/12/2026). The new one goes first; an old one when nothing new went out.
  const read = async (range) => {
    const r = await fetch(SB + '/rest/v1/server_state?select=key,value,updated_at&key=like.' + F0801_MAIL_KEY + '*&' + range
      + '&value=not.like.' + encodeURIComponent('*"sent"*') + '&order=updated_at.asc&limit=20', { headers: sbH(env) });
    if (!r.ok) return { error: 'read ' + r.status };
    const rows = await r.json();
    return { pick: f0801MailPick(rows) };
  };
  const fresh = await read('updated_at=lt.' + iso(now - F0801_MAIL_QUIET_MS) + '&updated_at=gt.' + iso(now - F0801_MAIL_WINDOW_MS));
  if (fresh.error) return { error: fresh.error };
  const done = fresh.pick ? await f0801FreshStep(env, fresh.pick, now) : null;
  if (done && !done.wait) return done;
  const old = await read('updated_at=lt.' + iso(now - F0801_MAIL_WINDOW_MS + 1) + '&updated_at=gt.' + iso(now - F0801_LATE_MAX_MS));
  if (old.error) return done || { error: old.error };
  return (old.pick && await f0801LateStep(env, old.pick, now)) || done;
}
async function f0801FreshStep(env, pick, now) {
  const { key, raw, q } = pick;
  // Written only if the note is still the one read: a signature filed in between keeps its own (fuller) note.
  const mark = (extra) => stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), key, (cur) => cur === raw ? { value: JSON.stringify(Object.assign({}, q, extra)) } : { write: false });
  const talk = await getTalk(env, q.id);
  // Closed in the app: the close mailed its own form.
  if (!talk || isClosed(talk)) { await mark({ sent: new Date(now).toISOString(), skip: 'closed' }); return { id: q.id, skip: 'closed' }; }
  const reads = await readsOf(env, encodeURIComponent(q.id));
  // Retro 03/12/2026 (2): a failed read (null) is not "nobody signed lately": wait for the next tick, never mail blind.
  if (reads === null) return { id: q.id, wait: true, readErr: true };
  if (f0801MailWait(q, reads, now)) return { id: q.id, wait: true };
  if (f0801MailAtClose(talk)) return talkSignedStep(env, talk, { key, raw, q }, reads, now);
  // Retro 03/12/2026 (1): claim the note BEFORE the mail (sent + claim), so a failed write after a mail that went out can
  // no longer leave the note unsent and mail the same form every five minutes. The claim is not written (a newer note
  // replaced it, a conflict, or the write failed) = no mail this tick. A mail that fails gives the claim back below.
  const claimV = JSON.stringify(Object.assign({}, q, { sent: new Date(now).toISOString(), claim: true }));
  const claim = await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), key, (cur) => cur === raw ? { value: claimV } : { write: false }).catch(() => ({ written: false }));
  if (!claim.written) return { id: q.id, wait: true, claim: false };
  const out = { url: q.url, n: q.n, miss: q.miss, mailed: false };
  try {
    const od = await accessToken(env);
    const seg = (q.folder + '/' + q.name).split('/').filter(Boolean).map(encodeURIComponent).join('/');
    const f = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + seg + ':/content', { headers: { Authorization: 'Bearer ' + od.token }, signal: AbortSignal.timeout(20000) });
    if (!f.ok) throw new Error('onedrive ' + f.status);
    const bytes = new Uint8Array(await f.arrayBuffer());
    await mail0801(od, talk, out, bytes, /\.pdf$/i.test(q.name) ? 'application/pdf' : 'text/html', q.name);
  } catch (e) { out.mailErr = String((e && e.message) || e).substring(0, 160); }
  if (out.mailed) return { id: q.id, mailed: true, n: q.n };
  const tries = (q.tries || 0) + 1;
  const give = (v) => stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), key, (cur) => cur === claimV ? { value: JSON.stringify(v) } : { write: false });
  const back = await give(tries >= F0801_MAIL_TRIES ? Object.assign({}, q, { tries, sent: new Date(now).toISOString(), failed: true }) : Object.assign({}, q, { tries })).catch(() => ({ written: false }));
  // The claim could not be given back: the note stays "sent" and nobody would mail it, so say so.
  if (tries >= F0801_MAIL_TRIES || !back.written) await digital0801Alert(env, talk, out, now, back.written ? '' : 'claim_').catch(() => null);
  return { id: q.id, mailed: false, tries, error: (/^outlook \d+/.exec(String(out.mailErr || '')) || [out.mailErr ? 'mail error' : 'no recipient'])[0] };
}
// Retro 02/12/2026: after a signature the digital form's result was dropped (.catch(() => null)), so a training with
// more than F0801_DIGITAL_MAX signers, or a failed filing or mail, was seen by no one. Pure: the WhatsApp text, or null
// when all is well or nothing was meant to be filed (a newer signature's job files it, closed, not published).
export const F0801_ALERT_QUIET = ['closed', 'not a published digital training'];
const F0801_ALERT_SAY = { reads: '\u05e7\u05e8\u05d9\u05d0\u05ea \u05d4\u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05de\u05d4\u05de\u05e1\u05d3 \u05e0\u05db\u05e9\u05dc\u05d4', 'no signatures': '\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d5 \u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05d1\u05de\u05e1\u05d3' };
export function digital0801AlertText(talk, res) {
  if (res && res.error && (res.skipped || F0801_ALERT_QUIET.indexOf(res.error) >= 0)) return null;
  const bad = [];
  if (!res) bad.push('\u05e9\u05d2\u05d9\u05d0\u05d4 \u05d1\u05d1\u05e0\u05d9\u05d9\u05d4 \u05d0\u05d5 \u05d1\u05ea\u05d9\u05d5\u05e7 \u05e9\u05dc \u05d4\u05d8\u05d5\u05e4\u05e1');
  else if (res.error) bad.push(F0801_ALERT_SAY[res.error] || waOneLine(keyboardText(String(res.error)), 120));
  else {
    if (!res.url) bad.push('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4');
    if (res.queueErr && res.deferred) bad.push(f0801MailAtClose(talk) ? '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05ea\u05d5\u05d9\u05e7, \u05d0\u05d1\u05dc \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e2\u05dc \u05de\u05d9 \u05e9\u05d7\u05ea\u05dd \u05dc\u05d0 \u05ea\u05d9\u05e9\u05dc\u05d7' : '\u05e4\u05ea\u05e7 \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05ea\u05d5\u05e8 \u05dc\u05d0 \u05e0\u05db\u05ea\u05d1, \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05d9\u05d9\u05e9\u05dc\u05d7');
    if (!res.mailed && !res.deferred) bad.push('\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05d9\u05e6\u05d0' + (res.mailErr ? ' (' + ((/^outlook \d+/.exec(String(res.mailErr)) || ['error'])[0]) + ')' : ''));
  }
  if (!bad.length) return null;
  const t = talk || {};
  return '\u05d8\u05d5\u05e4\u05e1 08.01 \u05e9\u05dc \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 "' + waOneLine(keyboardText(t.title || ''), 80) + '"' + (t.d ? ' (' + fdate(t.d) + ')' : '') + ' \u05dc\u05d0 \u05d9\u05e6\u05d0 \u05ea\u05e7\u05d9\u05df:\n' + bad.map((b) => '- ' + b).join('\n')
    + (res && res.error === F0801_DIGITAL_BIG_MSG ? '' : '\n\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e4\u05d9\u05e7 \u05d0\u05d5\u05ea\u05d5 \u05d1\u05db\u05e4\u05ea\u05d5\u05e8 "\u05d8\u05d5\u05e4\u05e1 08.01 \u05e2\u05dd \u05db\u05dc \u05d4\u05d7\u05d5\u05ea\u05de\u05d9\u05dd" \u05d1\u05de\u05e1\u05da "\u05de\u05d9 \u05d7\u05ea\u05dd" \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4.');
}
// The mail error says only its status (security review 02/12/2026: Graph's text may hold a recipient's address).
// One message per training a day (its own key, not the induction's hour): the 13th, 14th... signer would raise it again.
export const F0801_ALERT_MS = 86400000;
export async function digital0801Alert(env, talk, res, nowMs, keyExtra) {
  const text = digital0801AlertText(talk, res);
  if (!text || !talk || !talk.id) return null;
  return equipAlert(env, text, 'talk0801 ' + talk.id, nowMs, { key: 'talk_0801_alert_' + (keyExtra || '') + String(talk.id).substring(0, 60), ms: F0801_ALERT_MS });
}
// File and mail a finished form 08.01 (built here, or in the manager's browser): a handful of calls out.
// The file name of a filed form 08.01: <DD-MM-YYYY> - <title> - 08.01. A new worker's field training (01/12/2026, Michael in
// the questionnaire: "do it: the worker's name in the file name") adds who signed: one or two names, or the first and how many more.
export function f0801Base(talk, day, names) {
  const head = (talk.d || day).split('-').reverse().join('-') + ' - ' + fileSafe((talk.part ? talk.fileTitle : talk.title) || '08.01')
    // review 30/12/2026: fileSafe cuts at 60, and a long title lost the field's name: two forms of one name, and the second moved the first to the to-delete folder
    + (talk.part ? ' - ' + F0801_PARTS[talk.part] : '');
  const nm = talk.kind === KIND_FIELD && Array.isArray(names) ? names.map((x) => fileSafe(x)).filter(Boolean) : [];
  const who = !nm.length ? '' : nm.length <= 2 ? nm.join(' \u05d5') : nm[0] + ' \u05d5\u05e2\u05d5\u05d3 ' + (nm.length - 1);
  return (head + (who ? ' - ' + who : '')).substring(0, 150) + ' - 08.01';
}
export async function fileForm0801(env, talk, hb, n, miss, nowMs, names, opts) {
  const out = { pdf: false, url: null, name: null, mailed: false, n, miss: miss || 0 };
  const od = await accessToken(env);
  const now = new Date(nowMs || Date.now());
  const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const base = f0801Base(talk, day, names);
  let bytes = hb, name = base + '.html', type = 'text/html';
  try {
    // 24/12/2026: its own temporary name for every job. Two signatures at the same moment wrote one source, and one job got
    // the PDF of the other's signers. The filed form and the attachment keep the clean name.
    const tmp = base + ' - ' + crypto.randomUUID().substring(0, 8) + '.html';
    await putFile(od.token, F0801_SRC, tmp, hb, 'text/html; charset=utf-8');
    const seg = (F0801_SRC + '/' + tmp).split('/').map(encodeURIComponent).join('/');
    const pdf = await graphPdf(od.token, seg, (opts && opts.pdfMs) || PDF_MS_0801);
    if (pdf) { bytes = pdf; name = base + '.pdf'; type = 'application/pdf'; out.pdf = true; }
  } catch (e) { /* the HTML is filed instead */ }
  if (opts && opts.pdfMs && !out.pdf) throw new Error('pdf'); // a close on request files a PDF or tries again, never an HTML
  out.name = name;
  // A newer signature came in while this form was built: its own job files the fuller form; this one stops here.
  if (opts && opts.gate && await opts.gate()) { out.skipped = true; return out; }
  const folder = f0801Folder(talk, day);
  // Filed again after a reopen (05/11/2026, DECISIONS "\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05e0\u05e4\u05ea\u05d7\u05d4 \u05de\u05d7\u05d3\u05e9"): the new form, with everyone who signed,
  // takes the name, and the one filed before goes to the to-delete folder. If that move fails, both stay (rename):
  // a form is never overwritten. Calls out only when a form of that name is there (the free plan's budget).
  // 24/12/2026: two signers together. The gate above passes, the faster signer's fuller form takes the name, and this older
  // one moved it away. So the gate is asked again after the id of the form in the way is read and before it moves (by id).
  let filed = null, newer = false;
  const fuller = opts && opts.gate ? async () => { const g = await opts.gate(); if (g === null) throw new Error('signers read'); newer = g; return g; } : undefined;
  for (let i = 0; i < 3 && !filed; i++) {
    try { filed = await putFile(od.token, folder, name, bytes, type, 'fail'); } catch (e) {
      if (e.status !== 409) { if (!i) throw e; out.prevErr = String(e.message || e).substring(0, 160); break; }
      if (i === 2) { out.prevErr = 'name taken again'; break; }
      try { out.prev = (await trashFile(od.token, folder + '/' + name, F0801_TRASH, folder.split('/').pop() + ' - ' + name, fuller)) || out.prev; }
      catch (e2) { const why = String((e2 && e2.message) || e2); if (why === 'trash source 404') continue; out.prevErr = why.substring(0, 160); break; } // 404: another job just moved it
      if (newer) { out.skipped = true; return out; }
    }
  }
  if (!filed) filed = await putFile(od.token, folder, name, bytes, type, 'rename');
  out.url = filed.webUrl || null;
  out.folder = folder;
  // The name OneDrive gave (a 'rename' after a failed move to the to-delete folder): the deferred mail downloads this one.
  if (filed.name) out.name = filed.name;
  // A digital training's signature: the mail waits for the five-minute watch (fileDigital0801, one mail per training).
  // defer writes the waiting note; false = it was not written, and the mail goes now.
  if (opts && opts.defer && await opts.defer(out, bytes, type)) { out.deferred = true; return out; }
  await mail0801(od, talk, out, bytes, type, name);
  return out;
}
// The mail of a filed form 08.01 (out: url, n, miss; sets mailed / mailErr). files: the forms of a joint training, one mail.
const partMail = (talk, f) => Object.assign({}, talk, { title: String(talk.title || '').substring(0, 60) + ' - ' + (f.title || f.name) });
async function mail0801(od, talk, out, bytes, type, name, files) {
  const all = files || [{ bytes, type, name, url: out.url }];
  const n = out.n;
  // To the connected account, and to the address on the training (the quality department).
  const cc = talkMailTo(talk);
  const to = [od.email].concat(cc).filter((v, i, a) => v && a.indexOf(v) === i);
  if (to.length) {
    const mail = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px"><p>\u05d8\u05d5\u05e4\u05e1 08.01 \u05de\u05d5\u05dc\u05d0: <b>' + esc(talk.title || '') + '</b> (' + esc(fdate(talk.d)) + ')</p><p>\u05d7\u05ea\u05de\u05d5: ' + n + '</p>'
      + (out.miss ? '<p style="color:#b91c1c;font-weight:bold">\u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05e9\u05dc\u05d0 \u05e0\u05d8\u05e2\u05e0\u05d5 \u05dc\u05d8\u05d5\u05e4\u05e1: ' + out.miss + ' (\u05de\u05e1\u05d5\u05de\u05e0\u05d5\u05ea \u05d1\u05d8\u05d5\u05e4\u05e1, \u05e9\u05de\u05d5\u05e8\u05d5\u05ea \u05d1\u05de\u05e2\u05e8\u05db\u05ea)</p>' : '')
      + all.filter((f) => f.url).map((f) => '<p><a href="' + esc(f.url) + '">' + (f.title ? '\u05d8\u05d5\u05e4\u05e1 ' + esc(f.title) : '\u05e4\u05ea\u05d7 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4') + '</a></p>').join('') + SITE.signature + '</div>';
    // 30/12/2026: with 170 signers the three forms together pass the size of one mail, and the quality department cannot open
    // Michael's folder: then each form that fits goes in a mail of its own.
    if (all.length > 1 && all.reduce((a, f) => a + f.bytes.length, 0) > MAIL_ATTACH_MAX) {
      for (const f of all) { const o = { url: f.url, n, miss: out.miss }; await mail0801(od, partMail(talk, f), o, null, null, null, [f]); if (o.mailErr) { out.mailErr = o.mailErr; return; } }
      out.mailed = true; return;
    }
    const att = all.reduce((a, f) => a + f.bytes.length, 0) <= MAIL_ATTACH_MAX ? all.map((f) => ({ '@odata.type': '#microsoft.graph.fileAttachment', name: f.name, contentType: f.type, contentBytes: b64(f.bytes) })) : [];
    try { await sendMailTo(od.token, to, [], '\u05d8\u05d5\u05e4\u05e1 08.01: ' + String(talk.title || '').substring(0, 80), mail, att); out.mailed = true; } catch (e) { out.mailErr = String((e && e.message) || e).substring(0, 160); }
  }
}

async function getTalk(env, id) {
  const r = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(id) + '&select=id,d,title,body,body_ar,body_ru,body_am,body_th,th_ok,file_url,s,trainer,trainer_qual,trainer_note,trainer_signed_at,trainer_sig_url,video_url,quiz,kind,link_v,dept,dur,mail_cc,subjects,closed_at,first_closed_at,qa_tr', { headers: sbH(env) });
  if (!r.ok) throw new Error('talk read ' + r.status);
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? thaiGate(rows[0]) : null;
}
// 23/12/2026 (DECISIONS: Thai only after a Thai speaker approved it): th_ok = {by, at, he, body, quiz}
// is a copy of what was approved. Anything that differs now (the Hebrew, the Thai text, a Thai question)
// and the page has no Thai at all. The one place that decides: the buttons, the read aloud and the signature follow.
export function thaiGate(talk) {
  const ok = talk && talk.th_ok, quiz = Array.isArray(talk && talk.quiz) ? talk.quiz : [];
  if (ok && String(ok.by || '').trim() && ok.body === talk.body_th && ok.he === (talk.title || '') + '\n' + (talk.body || '')
    && JSON.stringify(ok.quiz || []) === JSON.stringify(thaiQuiz(quiz))) return talk;
  return Object.assign({}, talk, { body_th: null, quiz: quiz.map((x) => { if (!x || !x.t || !x.t.th) return x; const t = Object.assign({}, x.t); delete t.th; return Object.assign({}, x, { t }); }) });
}
// Arrays only, never the stored object: jsonb does not keep the order of keys.
export const thaiQuiz = (quiz) => quiz.map((x) => (x && x.t && x.t.th ? [x.t.th.q, x.t.th.a, x.c] : null));
// Someone who left (emp.left_d up to today, Michael 03/10/2026) is not on the list and cannot sign.
async function getEmps(env) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const r = await fetch(SB + '/rest/v1/emp?select=id,n,dep,eid&or=(left_d.is.null,left_d.gt.' + today + ')&order=n.asc', { headers: sbH(env) });
  if (!r.ok) throw new Error('emp read ' + r.status);
  const rows = await r.json();
  return (Array.isArray(rows) ? rows : []).filter((e) => e && e.id && e.n);
}

// A file on the talk sits in the private bucket under the app's public-form
// URL; the worker gets a signed link for 12 hours (15/10/2026, C9: one hour ran out while a page lay open
// through a shift, and the video or the file stopped). All at once, not one after another (C7).
export const FILE_LINK_SEC = 43200;
async function signedFiles(env, fileUrl) {
  const paths = String(fileUrl || '').split(',').map((x) => storagePath(x.trim(), SB)).filter(Boolean).map((x) => x.path);
  const all = await Promise.all(paths.map(async (path) => {
    try {
      const r = await fetch(SB + '/storage/v1/object/sign/' + BUCKET + '/' + encodeURIComponent(path), { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: FILE_LINK_SEC }) });
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.signedURL ? SB + '/storage/v1' + j.signedURL : null;
    } catch (e) { return null; /* the text still shows */ }
  }));
  return all.filter(Boolean);
}

// The finger pad, one copy for the worker and the trainer (15/10/2026, B10: pointer events only, so a phone
// without them could not sign; there, touch events, and the mouse).
export const PAD_JS = `var c=document.getElementById('pad'),x=c.getContext('2d'),drawn=false,down=false,padUp=function(){};
function fit(){var r=c.getBoundingClientRect();c.width=r.width;c.height=180;x.lineWidth=2.5;x.lineCap='round';x.strokeStyle='#111';drawn=false;}
fit();
function pt(e){var r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};}
function pdn(e){down=true;var p=pt(e);x.beginPath();x.moveTo(p.x,p.y);}
function pmv(e){if(!down)return;var p=pt(e);x.lineTo(p.x,p.y);x.stroke();drawn=true;}
function pup(){if(!down)return;down=false;padUp();}
if(window.PointerEvent){
c.addEventListener('pointerdown',function(e){pdn(e);try{c.setPointerCapture(e.pointerId);}catch(q){}e.preventDefault();});
c.addEventListener('pointermove',function(e){pmv(e);e.preventDefault();});
c.addEventListener('pointerup',pup);c.addEventListener('pointercancel',pup);
}else{
c.addEventListener('touchstart',function(e){if(e.touches&&e.touches[0])pdn(e.touches[0]);e.preventDefault();},{passive:false});
c.addEventListener('touchmove',function(e){if(e.touches&&e.touches[0])pmv(e.touches[0]);e.preventDefault();},{passive:false});
c.addEventListener('touchend',pup);c.addEventListener('touchcancel',pup);
c.addEventListener('mousedown',pdn);c.addEventListener('mousemove',pmv);window.addEventListener('mouseup',pup);
}`;
// A button that waits for an answer that never comes is let go after this (15/10/2026, B8).
export const SEND_RETRY_MS = 45000;
// The draft (15/10/2026): 90 minutes on a personal link (C1: a worker who stepped away came back to an empty
// form), 15 in group mode, where the phone goes from hand to hand. Saved half a second after typing stops
// (C3), the quiz answers with it (C2), the photos under their own key, as many as fit (C3). A restore does
// not save until the signature image is drawn back (C4), and does not shrink the photos again (C5).
export const DRAFT_TTL_MS = 90 * 60000, DRAFT_TTL_GROUP_MS = 15 * 60000;
const sigScript = (L, dk, g) => `(function(){
var T=${JSON.stringify({ noName: L.noName, fillAll: L.fillAll, noSig: L.noSig, saving: L.saving, send: L.send, oNeed: L.oNeed, oIdNeed: L.oIdNeed }).replace(/</g, '\\u003c')};
${PAD_JS}
var f=document.getElementById('f'),go=document.getElementById('go'),busy=0;
function obox(){document.getElementById('obox').style.display=document.getElementById('emp').value==='__other'?'block':'none';}
document.getElementById('emp').addEventListener('change',obox);obox();
function lat(v){return String(v).replace(/[\\u0660-\\u0669\\u06f0-\\u06f9]/g,function(ch){var k=ch.charCodeAt(0);return String(k>=0x6f0?k-0x6f0:k-0x660);});}
function norm(id){var el=document.getElementById(id);if(el){var v=lat(el.value);if(v!==el.value)el.value=v;}}
['oid','ino','iph'].forEach(function(id){var el=document.getElementById(id);if(el)el.addEventListener('input',function(){norm(id);});});
f.noValidate=true;var fe=document.getElementById('ferr');
function firstBad(){var els=f.elements;for(var i=0;i<els.length;i++){var el=els[i];if(el.willValidate&&!el.checkValidity())return el;}return null;}
f.addEventListener('input',function(ev){if(ev.target&&ev.target.style)ev.target.style.outline='';if(fe)fe.style.display='none';});
f.addEventListener('submit',function(e){
  ['oid','ino','iph'].forEach(norm);
  var bd=firstBad();if(bd){e.preventDefault();if(fe){fe.textContent=T.fillAll;fe.style.display='block';}try{bd.style.outline='2px solid #dc2626';bd.scrollIntoView({block:'center'});bd.focus({preventScroll:true});}catch(q){}return;}

  if(!document.getElementById('emp').value){e.preventDefault();alert(T.noName);return;}
  if(document.getElementById('emp').value==='__other'&&document.getElementById('oname').value.trim().length<2){e.preventDefault();alert(T.oNeed);return;}
  if(!/^[A-Za-z0-9]{5,12}$/.test(document.getElementById('oid').value.replace(/[\\s.-]/g,''))){e.preventDefault();alert(T.oIdNeed);return;}
  if(!drawn){e.preventDefault();alert(T.noSig);return;}
  document.getElementById('sig').value=c.toDataURL('image/png');
  clearTimeout(st);keepAt=0;save();
  go.disabled=true;go.textContent=T.saving;
  clearTimeout(busy);busy=setTimeout(function(){go.disabled=false;go.textContent=T.send;},${SEND_RETRY_MS});
});
var DK=${JSON.stringify(dk)},G=${g ? 1 : 0},TTL=G?${DRAFT_TTL_GROUP_MS}:${DRAFT_TTL_MS},restoring=false,st=0,pending=false,keepAt=0;
function fields(){return Array.prototype.filter.call(f.elements,function(el){return el.name&&el.type!=='hidden'&&el.type!=='file'&&el.type!=='submit'&&el.type!=='button';});}
function qzOn(){var o={};Array.prototype.forEach.call(document.querySelectorAll('#qz input[type=radio]:checked'),function(r){o[r.name]=r.value;});return o;}
function save(){if(restoring)return;pending=false;try{var qa=document.getElementById('qa'),o={at:keepAt||Date.now(),v:{},sig:drawn?c.toDataURL('image/png'):'',qa:qa?qa.value:'',qt:qzOn()};
fields().forEach(function(el){o.v[el.name]=el.type==='checkbox'?(el.checked?'1':''):el.value;});
sessionStorage.setItem(DK,JSON.stringify(o));}catch(e){}}
function saveSoon(){if(restoring)return;keepAt=0;pending=true;clearTimeout(st);st=setTimeout(save,500);}
function saveDocs(){if(restoring)return;try{var d=[];Array.prototype.forEach.call(document.querySelectorAll('input[name=doc]'),function(i){d.push(i.value);});
for(var n=d.length;n>=0;n--){try{if(n)sessionStorage.setItem(DK+':d',JSON.stringify(d.slice(0,n)));else sessionStorage.removeItem(DK+':d');break;}catch(q){}}}catch(e){}}
padUp=saveSoon;
f.addEventListener('input',saveSoon);f.addEventListener('change',saveSoon);
var wd=document.getElementById('wdep');if(wd)wd.addEventListener('change',saveSoon);
var qz=document.getElementById('qz');if(qz)qz.addEventListener('change',saveSoon);
document.getElementById('clr').addEventListener('click',function(){fit();keepAt=0;save();});
var box=document.getElementById('dbox');if(box&&window.MutationObserver)new MutationObserver(saveDocs).observe(box,{childList:true});
window.addEventListener('pagehide',function(){if(pending){clearTimeout(st);save();}});
window.addEventListener('pageshow',function(e){if(!e.persisted)return;clearTimeout(busy);go.disabled=false;go.textContent=T.send;
  if(!G)return;
  // Group mode, back from the browser's cache: the last worker's name, ID and signature must not wait for the next one (C6).
  try{sessionStorage.removeItem(DK);sessionStorage.removeItem(DK+':d');}catch(q){}
  f.reset();fit();var qa=document.getElementById('qa');if(qa)qa.value='';if(box)box.innerHTML='';
  Array.prototype.forEach.call(document.querySelectorAll('#qz input[type=radio]'),function(r){r.checked=false;});
  Array.prototype.forEach.call(document.querySelectorAll('#qz .qr'),function(r){r.textContent='';});
  if(window.__qzReset)window.__qzReset();
  ['emp','wdep'].forEach(function(id){var el=document.getElementById(id);if(el)el.dispatchEvent(new Event('change'));});});
document.addEventListener('DOMContentLoaded',function(){var o=null,dd=null;try{o=JSON.parse(sessionStorage.getItem(DK)||'null');dd=JSON.parse(sessionStorage.getItem(DK+':d')||'null');}catch(e){}
if(!o||!(Date.now()-o.at<TTL)){try{sessionStorage.removeItem(DK);sessionStorage.removeItem(DK+':d');}catch(e){}return;}
restoring=true;keepAt=o.at;
fields().forEach(function(el){if(!(el.name in o.v))return;if(el.type==='checkbox')el.checked=o.v[el.name]==='1';else el.value=o.v[el.name];el.dispatchEvent(new Event('change'));});
var pick=function(n,v){if(!/^q\\d$/.test(n)||!/^\\d$/.test(String(v)))return;var r=document.querySelector('#qz input[name='+n+'][value="'+v+'"]');if(r&&!r.checked){r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));}};
String(o.qa||'').split(',').forEach(function(p){var m=/^(\\d):(\\d)$/.exec(p);if(m)pick('q'+m[1],m[2]);});
if(o.qt)Object.keys(o.qt).forEach(function(n){pick(n,o.qt[n]);});
if(Array.isArray(dd)&&window.__tlkAdd)dd.forEach(function(d){window.__tlkAdd(d,true);});
if(o.sig){var im=new Image();im.onload=function(){x.drawImage(im,0,0,c.width,c.height);drawn=true;restoring=false;save();};im.onerror=function(){restoring=false;};im.src=o.sig;}
else{restoring=false;}});
})();`;
// The draft goes when the signature is saved (or was already there): the next worker on the
// same phone starts empty. Keyed by the link, as sigScript writes it.
const draftKey = (tok, g) => 'tlkd:' + (g ? 'g:' : '') + String(tok || '').slice(-40);
const clearDraft = (tok, g, nonce) => '<script nonce="' + nonce + '">try{sessionStorage.removeItem(' + JSON.stringify(draftKey(tok, g)) + ');}catch(e){}</script>';

async function signedIds(env, talkId) {
  const r = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(talkId) + '&select=emp_id', { headers: sbH(env) });
  if (!r.ok) return new Set();
  const rows = await r.json();
  return new Set((Array.isArray(rows) ? rows : []).map((x) => String(x.emp_id)));
}
const trScript = `(function(){
${PAD_JS}
document.getElementById('clr').addEventListener('click',function(){fit();});
document.getElementById('f').addEventListener('submit',function(e){if(!drawn){e.preventDefault();alert('\u05d7\u05e1\u05e8\u05d4 \u05d7\u05ea\u05d9\u05de\u05d4');return;}document.getElementById('sig').value=c.toDataURL('image/png');var b=document.getElementById('go');b.disabled=true;setTimeout(function(){b.disabled=false;},${SEND_RETRY_MS});});
window.addEventListener('pageshow',function(e){if(e.persisted)document.getElementById('go').disabled=false;});
})();`;
// The first trainer signature stays (13/10/2026, BACKLOG 13.9): the group link sits on the
// manager's phone for a day, and anyone holding it could sign again in the trainer's place.
// A wrong signature is fixed by the safety officer, not from the link.
function trSignedMsg(at) {
  const d = at && new Date(at), when = d && !isNaN(d) ? ' \u05d1-' + d.toLocaleDateString('en-GB', { timeZone: 'Asia/Jerusalem' }) + ' \u05d1\u05e9\u05e2\u05d4 ' + d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  return '\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da \u05db\u05d1\u05e8 \u05e0\u05e9\u05de\u05e8\u05d4' + when + '. \u05dc\u05ea\u05d9\u05e7\u05d5\u05df \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05d9\u05e9 \u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.';
}
// The trainer closes the group talk with a signed declaration, on the same phone.
function trainerPage(tok, talk) {
  const nonce = newId() + newId();
  const inner = '<h2 style="margin:4px 0 8px;font-size:20px">' + esc(talk.title) + '</h2>'
    + '<div style="font-size:14px;margin-bottom:10px">\u05de\u05d3\u05e8\u05d9\u05da: ' + esc(talk.trainer || '-') + (talk.trainer_qual ? ', ' + esc(talk.trainer_qual) : '') + '</div>'
    + (talk.trainer_signed_at ? '<p style="color:#15803d;font-weight:700">' + trSignedMsg(talk.trainer_signed_at) + '</p>' : '')
    + (talk.trainer_signed_at ? '' : '<form id="f" method="POST" action="/api/talk"><input type="hidden" name="k" value="' + esc(tok) + '"><input type="hidden" name="g" value="1"><input type="hidden" name="t" value="1"><input type="hidden" name="sig" id="sig">'
    + '<label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" name="ok" value="1" required style="width:22px;height:22px;flex:none">' + esc(TR_DECL) + '</label>'
    + '<div style="font-weight:700;margin-bottom:4px">\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da</div>'
    + '<canvas id="pad" style="width:100%;height:180px;border:2px dashed #9ca3af;border-radius:8px;touch-action:none;background:#fff"></canvas>'
    + '<button type="button" id="clr" style="margin:6px 0 14px;padding:6px 14px;border:1px solid #d1d5db;border-radius:8px;background:#fff;font-size:14px">\u05e0\u05e7\u05d4</button>'
    + '<button type="submit" id="go" style="display:block;width:100%;padding:14px;border:0;border-radius:10px;background:#15803d;color:#fff;font-size:18px;font-weight:700">\u05d7\u05ea\u05d5\u05dd \u05d5\u05e1\u05d9\u05d9\u05dd</button></form>')
    + '<p><a href="' + esc(talkUrl(tok, 'he', true)) + '" style="color:#1e3a8a">\u05d7\u05d6\u05e8\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd</a></p>'
    + (talk.trainer_signed_at ? '' : '<script nonce="' + nonce + '">' + trScript + '</script>');
  return page('\u05e1\u05d9\u05d5\u05dd \u05d4\u05d4\u05d3\u05e8\u05db\u05d4', inner, '', 200, nonce, 'he');
}
async function signTrainer(env, form, tok, talk) {
  const back = '<p><a href="' + esc(talkUrl(tok, 'he', true, true)) + '" style="color:#1e3a8a;font-weight:700">\u05d7\u05d6\u05e8\u05d4</a></p>';
  const already = (at) => page('\u05db\u05d1\u05e8 \u05e0\u05d7\u05ea\u05dd', '<p>' + trSignedMsg(at) + '</p>' + back, 'err', 409, '', 'he');
  if (talk.trainer_signed_at) return already(talk.trainer_signed_at);
  // a closed training takes no trainer signature from the link, even after an admin reset (security review 05/11/2026)
  if (isClosed(talk)) return page('\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4', '<p>\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d5\u05ea. \u05dc\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da \u05d9\u05e9 \u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.</p>' + back, 'err', 410, '', 'he');
  if (String(form.get('ok') || '') !== '1') return page('\u05d7\u05e1\u05e8 \u05d0\u05d9\u05e9\u05d5\u05e8', '<p>\u05e6\u05e8\u05d9\u05da \u05dc\u05e1\u05de\u05df \u05d0\u05ea \u05d4\u05d4\u05e6\u05d4\u05e8\u05d4.</p>' + back, 'err', 400, '', 'he');
  const sig = sigBytes(form.get('sig'));
  if (!sig) return page('\u05d7\u05e1\u05e8\u05d4 \u05d7\u05ea\u05d9\u05de\u05d4', '<p>\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e7\u05dc\u05d8\u05d4. \u05d7\u05ea\u05d5\u05dd \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05ea\u05d5\u05da \u05d4\u05de\u05e1\u05d2\u05e8\u05ea.</p>' + back, 'err', 400, '', 'he');
  // A name per attempt and no upsert: a second signer racing the first never writes over its PNG.
  const name = 'sig-' + talk.id + '-trainer-' + newId() + '.png';
  const up = await fetch(SB + '/storage/v1/object/' + BUCKET + '/' + name, { method: 'POST', headers: sbH(env, { 'Content-Type': 'image/png', 'x-upsert': 'false' }), body: sig });
  const fail = () => page('\u05d4\u05e9\u05de\u05d9\u05e8\u05d4 \u05e0\u05db\u05e9\u05dc\u05d4', '<p>\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 502, '', 'he');
  if (!up.ok) return fail();
  const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id) + '&trainer_signed_at=is.null', { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ trainer_sig_url: SB + '/storage/v1/object/public/' + BUCKET + '/' + name, trainer_signed_at: new Date().toISOString(), eff_by: talk.trainer || null }) });
  if (!p.ok) return fail();
  const rows = await p.json().catch(() => null);
  if (Array.isArray(rows) && !rows.length) return already(null);
  return page('\u05ea\u05d5\u05d3\u05d4', '<p>\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da \u05e0\u05e9\u05de\u05e8\u05d4. \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4.</p>', 'ok', 200, '', 'he');
}

async function showTalk(env, tok, want, g, tr, cookie) {
  const t = await readTok(env, tok, g);
  if (t.error === 'expired') return errL('expired', want, 410);
  if (t.error) return errL('badLink', want, 403);
  const talk = await getTalk(env, t.id);
  if (!talk || talk.s !== S_PUB) return errL('unpub', want, 404);
  if (!permOk(t, talk)) return errL('badLink', want, 403);
  if (isClosed(talk)) return errL('closed', want, 410);
  const ctr = talk.kind === KIND_CTR;
  // A contractor's talk whose instructions text was not in yet: take it now if Michael set it; else no signing
  // on a placeholder (it would record a training that did not happen).
  if (ctr && isInstrMissing(talk.body) && !(await ctrBodyFix(env, talk))) return ctrNotReady();
  const x = textOf(talk, langOf(want));
  const lang = x.lang, L = LANGS[lang];
  const ind = talk.kind === KIND_IND, IL = IND_L[lang] || IND_L.he, typed = TYPED_KINDS.indexOf(talk.kind) >= 0;
  const trP = !!(g && tr);
  // The reads that do not depend on each other, at once (15/10/2026, C7: five or six one after another).
  // The induction and the annual/quality pages ask for the name typed: no list to read (15/10/2026),
  // so a hall scanning one code does not wait on, or fail with, the whole workers table.
  // Group mode only: who already signed, so the phone moves on to the next worker.
  const [gate, emps, files, vid, signed] = await Promise.all([
    codeGate(env, talk, cookie),
    ind || typed || trP || ctr ? [] : getEmps(env),
    trP ? [] : signedFiles(env, talk.file_url),
    trP ? '' : videoHtml(env, talk, L),
    g && !trP ? signedIds(env, talk.id) : new Set(),
  ]);
  if (!gate.ok) return codePage(tok, want, false, !!gate.closed);
  if (trP) return trainerPage(tok, talk);
  const quiz = ind || ctr ? [] : quizOf(talk, lang);
  // The shared weekly talk's sections are matched by their place, not their heading (15/10/2026, A4): a
  // translation that translated "## <department>" offered Arabic department names, the row kept them, and
  // the list hid every worker. The value is always the Hebrew heading; the label is the translated one.
  const heSecs = ind || typed || ctr ? { intro: '', list: [] } : sectionsOf(talk.body);
  let secs = heSecs, secLabels = heSecs.list.map((c) => c.dept);
  if (lang !== 'he' && heSecs.list.length) {
    const trS = sectionsOf(x.body);
    if (trS.list.length === heSecs.list.length) { secs = { intro: trS.intro, list: heSecs.list.map((c, i) => ({ dept: c.dept, text: trS.list[i].text })) }; secLabels = trS.list.map((c) => c.dept); }
  }
  const sectioned = secs.list.length > 0;
  const tal = L.dir === 'ltr' ? 'left' : 'right';
  // A talk for one department lists its workers (10/10/2026); "not on the list" stays for anyone else,
  // and the signature still checks against the whole list, so a worker who moved can sign.
  const listed = talk.dept ? emps.filter((e) => deptMatch(talk.dept, e.dep)) : emps;
  const byDep = {};
  for (const e of (listed.length ? listed : emps)) { const d = e.dep || '\u05d0\u05d7\u05e8'; (byDep[d] = byDep[d] || []).push(e); }
  const opts = Object.keys(byDep).sort((a, b) => a.localeCompare(b, 'he')).map((d) =>
    '<optgroup label="' + esc(d) + '">' + byDep[d].map((e) => (signed.has(String(e.id)) ? '<option value="" disabled>\u2713 ' + esc(e.n) + ' (' + esc(L.signedL) + ')</option>' : '<option value="' + esc(e.id) + '" data-t="' + esc(tDeptOf(e.dep)) + '">' + esc(e.n) + '</option>')).join('') + '</optgroup>').join('');
  const avail = langsOf(talk);
  const bar = avail.length < 2 ? '' : '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">' + avail.map((l) =>
    l === lang ? '<span style="padding:6px 12px;border-radius:16px;background:#1e3a8a;color:#fff;font-size:14px;font-weight:700">' + esc(LANGS[l].name) + '</span>'
      : '<a href="' + esc(talkUrl(tok, l, g)) + '" style="padding:6px 12px;border-radius:16px;border:1px solid #1e3a8a;color:#1e3a8a;font-size:14px;text-decoration:none">' + esc(LANGS[l].name) + '</a>').join('') + '</div>';
  const nonce = newId() + newId();
  const inner = bar
    + (ind ? '<div style="background:#eff6ff;border-radius:8px;padding:10px 12px;margin-bottom:10px"><div style="font-size:18px;font-weight:700;color:#1e3a8a">' + esc(IL.welcome) + '</div><div style="font-size:14px;color:#374151;margin-top:2px">' + esc(IL.vital) + '</div></div>' : '')
    + '<div style="font-size:13px;color:#6b7280">' + esc(fdate(talk.d)) + '</div>'
    + '<h2 id="th" style="margin:4px 0 12px;font-size:20px">' + esc(x.title) + '</h2>'
    + (ctr && talk.dept ? '<div style="font-size:15px;font-weight:700;color:#1e3a8a;margin-bottom:10px">\u05d4\u05d7\u05d1\u05e8\u05d4: ' + esc(talk.dept) + '</div>' : '')
    + (g ? '<div style="font-size:14px;font-weight:700;color:#1e3a8a;background:#eff6ff;border-radius:6px;padding:6px 10px;margin-bottom:8px">\ud83d\udc65 ' + esc(L.group) + '</div>' : '')
    + (talk.trainer ? '<div style="font-size:14px;color:#374151;margin-bottom:10px">' + (talk.kind === KIND_IND ? esc(BY_L[lang] || BY_L.he) + ': ' + esc(talk.trainer) + (talk.trainer_qual ? ', ' + esc(talk.trainer_qual) : '') : esc(L.trainerL) + ': ' + esc(talk.trainer)) + '</div>' : '')
    + (L.auto ? '<div style="font-size:12px;color:#92400e;background:#fef3c7;border-radius:6px;padding:6px 10px;margin-bottom:10px">' + esc(L.auto) + '</div>' : '')
    + (typed ? '<div id="tp" style="background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px"><div style="font-weight:700;margin-bottom:4px">' + esc(L.topics) + '</div>'
        + topicsOf(talk.subjects).map((l) => '<div dir="rtl" lang="he">' + esc(l) + '</div>').join('') + (talk.video_url ? '' : '<div style="font-size:13px;color:#6b7280;margin-top:6px">' + esc(L.f2f) + '</div>') + '</div>' : '')
    + (x.body && !ind && !sectioned && !typed && !ctr ? '<button type="button" id="say" style="display:none;margin:0 0 8px;padding:8px 16px;border:1px solid #1e3a8a;border-radius:8px;background:#eff6ff;color:#1e3a8a;font-size:16px;font-weight:700">\ud83d\udd0a ' + esc((SPEAK[lang] || SPEAK.he).listen) + '</button>'
      : '') + (sectioned ? (secs.intro ? '<div style="white-space:pre-wrap;background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px">' + esc(secs.intro) + '</div>' : '')
        + '<label for="wdep" style="display:block;font-weight:700;margin-bottom:4px">' + esc(L.wdep) + '</label><select name="wdep" id="wdep" form="f" required dir="' + L.dir + '" style="width:100%;font-size:16px;padding:10px;border:2px solid #1e3a8a;border-radius:8px;margin-bottom:12px"><option value="">' + esc(L.wpick) + '</option>' + secs.list.map((c, i) => '<option value="' + esc(c.dept) + '">' + esc(secLabels[i]) + '</option>').join('') + '</select>'
        + secs.list.map((c) => '<div class="wsec" data-dep="' + esc(c.dept) + '" style="display:none;white-space:pre-wrap;background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px">' + esc(c.text) + '</div>').join('')
      : x.body && !typed ? '<div id="tb" style="white-space:pre-wrap;background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px">' + esc(x.body) + '</div>' : '')
    + vid
    + files.map((u, i) => '<p><a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:#1e3a8a;font-weight:700">' + esc(L.file) + (files.length > 1 ? ' ' + (i + 1) : '') + '</a></p>').join('')
    + quizHtml(quiz, lang, typed)
    + '<form id="f" method="POST" action="/api/talk" style="border-top:1px solid #e5e7eb;padding-top:12px;margin-top:8px">'
    + '<input type="hidden" name="k" value="' + esc(tok) + '">' + (g ? '<input type="hidden" name="g" value="1">' : '') + '<input type="hidden" name="l" value="' + lang + '"><input type="hidden" name="sig" id="sig"><input type="hidden" name="qa" id="qa">'
    // 13/10/2026 (Michael: "I don't want the list of existing workers, only the new worker being taken in"):
    // the induction asks for the new worker's name and ID only; "emp" is always "not on the list".
    + (ind || typed || ctr ? '<input type="hidden" name="emp" id="emp" value="' + OTHER + '"><label for="oname" style="display:block;font-weight:700;margin-bottom:4px">' + esc(L.oname) + '</label>'
      : '<label for="emp" style="display:block;font-weight:700;margin-bottom:4px">' + esc(L.you) + '</label>'
    + '<select name="emp" id="emp" required dir="rtl" style="width:100%;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:12px"><option value="">' + esc(L.pick) + '</option><option value="' + OTHER + '">' + esc(L.other) + '</option>' + opts + '</select>')
    // Not on the list: the name first, then the ID like everyone (review 03/10/2026: the ID came between the list and the name).
    + '<div id="obox" style="display:none;margin:-4px 0 12px"><input name="oname" id="oname" maxlength="60" autocomplete="off"' + (ind || typed || ctr ? ' required' : '') + (talk.kind === KIND_ANN ? NAME_EN_ATTR(L) : typed ? HE_ONLY_ATTR(L) : '') + ' placeholder="' + esc(L.oname) + '" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:8px">' + (typed ? '<div id="heonly" style="font-size:13px;color:#6b7280;margin:-4px 0 8px">' + esc(talk.kind === KIND_ANN ? L.heEn : L.heOnly) + '</div>' : '') + (ind || typed || ctr ? '' : '<input name="ocomp" maxlength="60" autocomplete="off" placeholder="' + esc(L.ocomp) + '" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px">') + '</div>'
    + '<label for="oid" style="display:block;font-weight:700;margin-bottom:4px">' + esc(L.oid) + '</label><input name="oid" id="oid" maxlength="20" autocomplete="off" dir="ltr" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:12px;text-align:' + tal + '">'
    + (typed ? (() => { const st = 'width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:12px';
      return '<label for="idep" style="display:block;font-weight:700;margin-bottom:4px">' + esc(IL.dep) + '</label><select name="idep" id="idep" required dir="rtl" style="' + st + '"><option value="">' + esc(IL.depPick) + '</option>' + TBT_DEPTS.map((d) => '<option value="' + esc(d[0]) + '">' + esc(d[0]) + '</option>').join('') + '<option value="' + esc(IND_OTHER_DEP) + '">' + esc(IL.depOther) + '</option></select>'
        + '<input name="idepo" id="idepo" maxlength="40" autocomplete="off"' + HE_ONLY_ATTR(L) + ' placeholder="' + esc(DEP_OTHER_PH) + '" style="' + st + ';display:none">'; })() : '')
    + (ind ? (() => { const st = 'width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:12px', lb = (f, t) => '<label for="' + f + '" style="display:block;font-weight:700;margin-bottom:4px">' + esc(t) + '</label>';
      return lb('ino', IL.empNo) + '<input name="ino" id="ino" maxlength="12" inputmode="numeric" autocomplete="off" dir="ltr" style="' + st + ';text-align:' + tal + '">'
        + lb('idep', IL.dep) + '<select name="idep" id="idep" required dir="rtl" style="' + st + '"><option value="">' + esc(IL.depPick) + '</option>' + TBT_DEPTS.map((d) => '<option value="' + esc(d[0]) + '">' + esc(d[0]) + '</option>').join('') + '<option value="' + esc(IND_OTHER_DEP) + '">' + esc(IL.depOther) + '</option></select>'
        + lb('iph', IL.phone) + '<input name="iph" id="iph" type="tel" inputmode="tel" maxlength="20" required autocomplete="off" dir="ltr" style="' + st + ';text-align:' + tal + '">'
        + lb('ijob', IL.job) + '<input name="ijob" id="ijob" maxlength="60" required autocomplete="off" style="' + st + '">'
        + lb('iagn', IL.agName) + '<input name="iagn" id="iagn" maxlength="60" autocomplete="off" style="' + st + '">'; })() : '')
    + (ind || ctr ? (ctr ? CTR_HGT_BOX : '') + '<div style="font-weight:700;margin-bottom:4px">' + (ctr ? '\u05e6\u05d9\u05dc\u05d5\u05dd \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc\u05da (\u05d0\u05e4\u05e9\u05e8 \u05db\u05de\u05d4)' : '\u05e6\u05d9\u05dc\u05d5\u05dd \u05de\u05e1\u05de\u05db\u05d9\u05dd (\u05dc\u05e9\u05d9\u05de\u05d5\u05e9 \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9, \u05d0\u05e4\u05e9\u05e8 \u05db\u05de\u05d4, \u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)') + '</div><div id="dbox" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px"></div>'
      // A <label> opens the picker natively: in-app browsers (WhatsApp, Gmail) and some phones ignore a
      // script click on a hidden input (13/10/2026, Michael: "it does not let me open the camera").
      // The second label has no capture: the gallery, or the camera from the phone's own menu.
      + '<label id="dadd" style="display:block;width:100%;box-sizing:border-box;text-align:center;padding:12px;margin-bottom:6px;border:2px solid #1e3a8a;border-radius:8px;background:#eff6ff;color:#1e3a8a;font-size:17px;font-weight:700;cursor:pointer"><input type="file" id="dfile" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden">\ud83d\udcf7 \u05e6\u05dc\u05dd \u05de\u05e1\u05de\u05da</label>'
      + '<label id="dgal" style="display:block;width:100%;box-sizing:border-box;text-align:center;padding:12px;margin-bottom:6px;border:1px solid #1e3a8a;border-radius:8px;background:#eff6ff;color:#1e3a8a;font-size:15px;font-weight:700;cursor:pointer"><input type="file" id="dfile2" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden">\u05d0\u05d5 \u05d1\u05d7\u05e8 \u05ea\u05de\u05d5\u05e0\u05d4 \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df</label>'
      + '<div id="dcnt" style="font-size:13px;color:#374151;margin-bottom:12px"></div>' + (ctr ? '</div>' : '') : '')
    + (ind ? equipBox(lang, L) : '')
    + '<label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" name="ok" value="1" required style="width:22px;height:22px;flex:none">' + esc(ctr ? CTR_OK : typed && lang === 'he' ? annOk(talk.subjects) : L.ok) + '</label>'
    + '<div style="font-weight:700;margin-bottom:4px">' + esc(L.sig) + '</div>'
    + '<canvas id="pad" style="width:100%;height:180px;border:2px dashed #9ca3af;border-radius:8px;touch-action:none;background:#fff"></canvas>'
    + '<button type="button" id="clr" style="margin:6px 0 14px;padding:6px 14px;border:1px solid #d1d5db;border-radius:8px;background:#fff;font-size:14px">' + esc(L.clear) + '</button>'
    + '<div id="ferr" role="alert" style="display:none;margin:0 0 10px;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #dc2626;color:#b91c1c;font-weight:700"></div>'
    + '<button type="submit" id="go" style="display:block;width:100%;padding:14px;border:0;border-radius:10px;background:#15803d;color:#fff;font-size:18px;font-weight:700">' + esc(L.send) + '</button>'
    + '</form>'
    + (g ? '<p style="border-top:1px solid #e5e7eb;margin-top:16px;padding-top:12px" dir="rtl"><a href="' + esc(talkUrl(tok, 'he', true, true)) + '" style="color:#1e3a8a;font-weight:700">' + (talk.trainer_signed_at ? '\u2713 \u05d4\u05de\u05d3\u05e8\u05d9\u05da \u05d7\u05ea\u05dd \u05e2\u05dc \u05e1\u05d9\u05d5\u05dd \u05d4\u05d4\u05d3\u05e8\u05db\u05d4' : '\u270d\ufe0f \u05e1\u05d9\u05d5\u05dd \u05d4\u05d4\u05d3\u05e8\u05db\u05d4: \u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05de\u05d3\u05e8\u05d9\u05da') + '</a></p>' : '')
    + '<script nonce="' + nonce + '">' + sigScript(L, draftKey(tok, g), g) + '</script>'
    + (quiz.length ? '<script nonce="' + nonce + '">' + quizScript(quiz, lang, typed) + '</script>' : '')
    + (vid.indexOf('tk-vw') >= 0 ? '<script nonce="' + nonce + '">' + VID_PICK + '</script>' : '')
    // The camera inside the page (13/10/2026, Michael on a Chrome tablet: the gallery opens, the
    // camera does not): getUserMedia, shutter and done. No mediaDevices = the label opens the file input.
    // Blocked (13/10/2026, the tablet said "blocked" without asking): the site permission or the
    // device's own camera switch, told apart with permissions.query, and a camera busy in another app.
    + (ctr ? '<script nonce="' + nonce + '">' + CTR_HGT_JS + '</script>' : '')
    + (ind || ctr ? '<script nonce="' + nonce + '">(function(){var b=document.getElementById("dadd"),f=document.getElementById("dfile"),f2=document.getElementById("dfile2"),g2=document.getElementById("dgal"),box=document.getElementById("dbox"),c=document.getElementById("dcnt");if(!b||!f||!f2||!g2||!box)return;var cnt=function(){var n=box.children.length;c.textContent=n?"\u05e6\u05d5\u05dc\u05de\u05d5 "+n+" \u05de\u05e1\u05de\u05db\u05d9\u05dd":"";};var full=function(){if(box.children.length>=' + MAX_DOCS + '){alert("\u05d0\u05e4\u05e9\u05e8 \u05e2\u05d3 ' + MAX_DOCS + ' \u05de\u05e1\u05de\u05db\u05d9\u05dd");return true;}return false;};var MB=' + DOC_PAGE_MAX + ',TB=' + DOCS_PAGE_TOTAL + ',sz=function(d){return Math.floor((d.length-d.indexOf(",")-1)*3/4);},used=function(){var n=0;Array.prototype.forEach.call(box.querySelectorAll("input[name=doc]"),function(h){n+=sz(h.value);});return n;};var put=function(d){if(used()+sz(d)>TB){alert("\u05d0\u05d9\u05df \u05de\u05e7\u05d5\u05dd \u05dc\u05e2\u05d5\u05d3 \u05ea\u05de\u05d5\u05e0\u05d4: \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d2\u05d9\u05e2 \u05dc\u05d2\u05d5\u05d3\u05dc \u05d4\u05de\u05e8\u05d1\u05d9. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e1\u05d9\u05e8 \u05ea\u05de\u05d5\u05e0\u05d4 \u05d5\u05dc\u05e6\u05dc\u05dd \u05e9\u05d5\u05d1.");return;}var w=document.createElement("div"),im=document.createElement("img"),h=document.createElement("input"),x=document.createElement("button");w.style.cssText="position:relative";im.src=d;im.style.cssText="height:90px;border:1px solid #9ca3af;border-radius:6px";h.type="hidden";h.name="doc";h.value=d;x.type="button";x.textContent="\u05d4\u05e1\u05e8";x.style.cssText="display:block;margin-top:2px;width:100%;padding:4px;font-size:13px;border:1px solid #d1d5db;border-radius:6px;background:#fff";x.addEventListener("click",function(){w.remove();cnt();});w.appendChild(im);w.appendChild(h);w.appendChild(x);box.appendChild(w);cnt();};var add=function(src,keep){if(keep){put(src);return;}var img=new Image();img.onload=function(){var k=Math.min(1,1400/Math.max(img.width,img.height)),q=0.7,d="",cv=document.createElement("canvas");for(var i=0;i<12;i++){cv.width=Math.max(1,Math.round(img.width*k));cv.height=Math.max(1,Math.round(img.height*k));cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);d=cv.toDataURL("image/jpeg",q);if(sz(d)<=MB)break;if(q>0.45)q-=0.1;else k*=0.8;}if(sz(d)>MB){alert("\u05d4\u05ea\u05de\u05d5\u05e0\u05d4 \u05d2\u05d3\u05d5\u05dc\u05d4 \u05de\u05d3\u05d9 \u05d2\u05dd \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e7\u05d8\u05e0\u05d4. \u05dc\u05e6\u05dc\u05dd \u05e9\u05d5\u05d1, \u05e7\u05e8\u05d5\u05d1 \u05d9\u05d5\u05ea\u05e8 \u05dc\u05de\u05e1\u05de\u05da.");return;}put(d);};img.onerror=function(){alert("\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05ea\u05de\u05d5\u05e0\u05d4");};img.src=src;};window.__tlkAdd=add;var onf=function(){var fl=this.files&&this.files[0];this.value="";if(!fl)return;var r=new FileReader();r.onload=function(){add(r.result);};r.readAsDataURL(fl);};f.addEventListener("change",onf);f2.addEventListener("change",onf);g2.addEventListener("click",function(e){if(full())e.preventDefault();});var md=navigator.mediaDevices;var mk=function(t,bg,fg){var x=document.createElement("button");x.type="button";x.textContent=t;x.style.cssText="flex:1;padding:14px;font-size:18px;font-weight:700;border:2px solid #fff;border-radius:8px;background:"+bg+";color:"+fg;return x;};var openCam=function(){var ov=document.createElement("div"),v=document.createElement("video"),bar=document.createElement("div"),msg=document.createElement("div"),shot=mk("\u05e6\u05dc\u05dd","#1e3a8a","#fff"),done=mk("\u05e1\u05d9\u05d5\u05dd","#fff","#111"),stream=null;ov.id="camov";ov.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;z-index:99;background:#000;display:flex;flex-direction:column";v.setAttribute("playsinline","");v.muted=true;v.autoplay=true;v.style.cssText="flex:1;width:100%;min-height:0;object-fit:contain;background:#000";msg.id="cammsg";msg.style.cssText="color:#fff;padding:8px 12px;font-size:16px;text-align:center;min-height:22px";bar.style.cssText="display:flex;gap:10px;padding:12px";shot.id="camshot";done.id="camdone";shot.disabled=true;bar.appendChild(shot);bar.appendChild(done);ov.appendChild(v);ov.appendChild(msg);ov.appendChild(bar);document.body.appendChild(ov);var stop=function(){if(stream)stream.getTracks().forEach(function(t){t.stop();});ov.remove();};done.addEventListener("click",stop);shot.addEventListener("click",function(){if(full()){stop();return;}var w=v.videoWidth,h=v.videoHeight;if(!w||!h)return;var cv=document.createElement("canvas");cv.width=w;cv.height=h;cv.getContext("2d").drawImage(v,0,0,w,h);add(cv.toDataURL("image/jpeg",0.9));msg.textContent="\u05e6\u05d5\u05dc\u05dd. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e6\u05dc\u05dd \u05e2\u05d5\u05d3 \u05de\u05e1\u05de\u05da, \u05d0\u05d5 \u05e1\u05d9\u05d5\u05dd";});md.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false}).then(function(s){stream=s;v.srcObject=s;var p=v.play();if(p&&p.catch)p.catch(function(){});shot.disabled=false;msg.textContent="\u05dc\u05db\u05d5\u05d5\u05df \u05d0\u05ea \u05d4\u05de\u05e1\u05de\u05da \u05d5\u05dc\u05dc\u05d7\u05d5\u05e5 \u05e6\u05dc\u05dd";}).catch(function(err){shot.style.display="none";var n=err&&err.name,say=function(t){msg.textContent=t+" \u05d1\u05d9\u05e0\u05ea\u05d9\u05d9\u05dd \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05d7\u05d5\u05e8 \u05ea\u05de\u05d5\u05e0\u05d4 \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df (\u05d4\u05db\u05e4\u05ea\u05d5\u05e8 \u05d4\u05e9\u05e0\u05d9).";};if(n==="NotReadableError"||n==="AbortError"){say("\u05d4\u05de\u05e6\u05dc\u05de\u05d4 \u05ea\u05e4\u05d5\u05e1\u05d4 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 \u05d0\u05d7\u05e8\u05ea. \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05d5\u05ea\u05d4 \u05d5\u05dc\u05e0\u05e1\u05d5\u05ea \u05e9\u05d5\u05d1.");return;}if(n==="NotFoundError"||n==="OverconstrainedError"){say("\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4 \u05de\u05e6\u05dc\u05de\u05d4 \u05d1\u05de\u05db\u05e9\u05d9\u05e8.");return;}if(n!=="NotAllowedError"){say("\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e4\u05ea\u05d5\u05d7 \u05d0\u05ea \u05d4\u05de\u05e6\u05dc\u05de\u05d4.");return;}var site="\u05d4\u05d0\u05ea\u05e8 \u05d7\u05e1\u05d5\u05dd \u05d1\u05de\u05e6\u05dc\u05de\u05d4. \u05dc\u05dc\u05d7\u05d5\u05e5 \u05e2\u05dc \u05d4\u05e1\u05de\u05dc \u05e9\u05de\u05e9\u05de\u05d0\u05dc \u05dc\u05db\u05ea\u05d5\u05d1\u05ea, \u05d4\u05e8\u05e9\u05d0\u05d5\u05ea, \u05de\u05e6\u05dc\u05de\u05d4, \u05dc\u05d0\u05e4\u05e9\u05e8, \u05d5\u05dc\u05e8\u05e2\u05e0\u05df \u05d0\u05ea \u05d4\u05d3\u05e3.",os="\u05d4\u05de\u05e6\u05dc\u05de\u05d4 \u05db\u05d1\u05d5\u05d9\u05d4 \u05d1\u05d4\u05d2\u05d3\u05e8\u05d5\u05ea \u05d4\u05de\u05db\u05e9\u05d9\u05e8. \u05d1\u05d4\u05d2\u05d3\u05e8\u05d5\u05ea: \u05e4\u05e8\u05d8\u05d9\u05d5\u05ea, \u05d2\u05d9\u05e9\u05d4 \u05dc\u05de\u05e6\u05dc\u05de\u05d4, \u05dc\u05d4\u05e4\u05e2\u05d9\u05dc. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d2\u05dd \u05de\u05ea\u05d2 \u05d0\u05d5 \u05de\u05e7\u05e9 \u05de\u05e6\u05dc\u05de\u05d4. \u05d0\u05d7\u05e8 \u05db\u05da \u05dc\u05e8\u05e2\u05e0\u05df \u05d0\u05ea \u05d4\u05d3\u05e3.";if(!navigator.permissions||!navigator.permissions.query){say(site);return;}navigator.permissions.query({name:"camera"}).then(function(r){say(r.state==="denied"?site:os);},function(){say(site);});});};b.addEventListener("click",function(e){if(full()){e.preventDefault();return;}if(!md||!md.getUserMedia)return;e.preventDefault();openCam();});})();</script>' : '')
    + (typed ? '<script nonce="' + nonce + '">(function(){var s=document.getElementById("idep"),o=document.getElementById("idepo");if(!s||!o)return;var f=function(){var on=s.value===' + JSON.stringify(IND_OTHER_DEP) + ';o.style.display=on?"block":"none";o.required=on;};s.addEventListener("change",f);f();})();</script>' : '')
    + (ind ? '<script nonce="' + nonce + '">' + EQ_SCRIPT + '</script>' : '')
    + (ind ? '<script nonce="' + nonce + '">(function(){var n=document.getElementById("iagn"),o=document.getElementById("ino"),f=function(){o.required=!n.value.trim();};n.addEventListener("input",f);n.addEventListener("change",f);f();})();</script>' : '')
    + (sectioned ? '<script nonce="' + nonce + '">(function(){var s=document.getElementById("wdep"),e=document.getElementById("emp");if(!s)return;var f=function(){var v=s.value;Array.prototype.forEach.call(document.querySelectorAll(".wsec"),function(d){d.style.display=d.getAttribute("data-dep")===v?"block":"none";});if(e)Array.prototype.forEach.call(e.querySelectorAll("option[data-t]"),function(o){o.hidden=!!v&&o.getAttribute("data-t")!==v;});};s.addEventListener("change",f);f();})();</script>' : '')
    + (x.body && !ind && !sectioned && !ctr ? '<script nonce="' + nonce + '">' + PLAYER + '</script><script nonce="' + nonce + '">' + speakScript(lang, speechText(x.title, x.body)) + '</script>' : '');
  return page(talk.kind === KIND_IND ? L.indT : typed || ctr ? x.title : L.title, inner, '', 200, nonce, lang);
}

// The PNG from canvas.toDataURL, checked: the right header, not empty, not huge.
export function sigBytes(dataUrl) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  let bin;
  try { bin = atob(m[1]); } catch (e) { return null; }
  if (bin.length < MIN_SIG || bin.length > MAX_SIG) return null;
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  if (u8[0] !== 0x89 || u8[1] !== 0x50 || u8[2] !== 0x4E || u8[3] !== 0x47) return null;
  return u8;
}

// Storage answers an existing name with 409, or (older versions) with 400 and
// statusCode "409" / error "Duplicate" in the body.
async function isDuplicate(r) {
  if (r.status === 409) return true;
  if (r.status !== 400) return false;
  const t = await r.text().catch(() => '');
  return /"409"|Duplicate|already exists/i.test(t);
}

// One deadline for the whole signature (15/10/2026, C8): each call had its own 20 seconds, so a slow day
// could add up to minutes. Past it, or on any error, the worker gets the error page in his language with
// the link back to the form, whose draft keeps what he typed (B4: it was a Hebrew-only page, no way back).
export const SIGN_MS = 25000;
// The language of a page that could not even read the form: the browser's own (Accept-Language).
export function langOfAccept(h) {
  for (const p of String(h || '').split(',')) { const l = p.trim().slice(0, 2).toLowerCase(); if (l === 'iw') return 'he'; if (l !== 'th' && LANGS[l]) return l; }
  return 'he';
}
function formErrPage(request) {
  const lang = langOfAccept(request.headers.get('accept-language')), L = LANGS[lang], nonce = newId() + newId();
  return page(L.errT, '<p>' + esc(L.errForm) + '</p><p><button type="button" id="bk" style="display:block;width:100%;padding:12px;border:0;border-radius:10px;background:#1e3a8a;color:#fff;font-size:17px;font-weight:700">' + esc(L.backF) + '</button></p>'
    + '<script nonce="' + nonce + '">document.getElementById("bk").addEventListener("click",function(){history.back();});</script>', 'err', 400, nonce, lang);
}
// A page that did not load (the database slow or down): in the worker's language, with "try again".
function errRetry(lang, url) {
  const l = langOf(lang), L = LANGS[l];
  return page(L.errT, '<p>' + esc(L.errLoad) + '</p><p><a id="retry" href="' + esc(url) + '" style="display:block;text-align:center;padding:12px;border-radius:10px;background:#1e3a8a;color:#fff;font-weight:700;text-decoration:none">' + esc(L.retry) + '</a></p>', 'err', 503, '', l);
}
async function signTalk(env, request, ctx) {
  let form;
  try { form = await request.formData(); } catch (e) { return formErrPage(request); }
  if (form.has('icode')) return codeSubmit(env, form, request);
  if (form.has('q')) return await qaSign(env, form);
  const tok = String(form.get('k') || '');
  const g = String(form.get('g') || '') === '1';
  const lang = langOf(String(form.get('l') || '')), L = LANGS[lang];
  const back = '<p><a href="' + esc(talkUrl(tok, lang, g)) + '" style="color:#1e3a8a;font-weight:700">' + esc(L.back) + '</a></p>';
  const bad = (t, m, st) => page(L[t], '<p>' + esc(L[m]) + '</p>' + back, 'err', st || 400, '', lang);
  let timer = null;
  try {
    return await Promise.race([
      signCore(env, request, ctx, form, { tok, g, lang, L, back, bad }),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('deadline')), SIGN_MS); }),
    ]);
  } catch (e) {
    return bad('errSaveT', 'errSave', 503);
  } finally { if (timer) clearTimeout(timer); }
}
async function signCore(env, request, ctx, form, c) {
  const { tok, g, lang, L, back, bad } = c;
  const t = await readTok(env, tok, g);
  if (t.error === 'expired') return errL('expired', form.get('l'), 410);
  if (t.error) return errL('badLink', form.get('l'), 403);
  const talk0 = g && String(form.get('t') || '') === '1' ? await getTalk(env, t.id) : null;
  if (talk0) return talk0.s === S_PUB ? signTrainer(env, form, tok, talk0) : errL('unpub', 'he', 404);
  if (String(form.get('ok') || '') !== '1') return bad('errOkT', 'errOk');
  const talk = await getTalk(env, t.id);
  if (!talk || talk.s !== S_PUB) return errL('unpub', lang, 404);
  if (!permOk(t, talk)) return errL('badLink', lang, 403);
  if (isClosed(talk)) return errL('closed', lang, 410);
  const gate = await codeGate(env, talk, request.headers.get('cookie'));
  if (!gate.ok) return codePage(tok, lang, false, !!gate.closed);
  // A Thai page whose approval was withdrawn while it was open (23/12/2026): the worker read Thai, so
  // nothing is saved as a Hebrew signature; the link opens the page as it is now.
  if (lang === 'th' && textOf(talk, lang).lang !== 'th') return page(L.errSaveT, '<p>' + esc(L.errSave) + '</p><p><a href="' + esc(talkUrl(tok, 'he', g)) + '">' + esc(L.back) + '</a></p>', 'err', 409, '', lang);
  // The induction is for a new worker only (13/10/2026): never a worker from the list.
  // A contractor's worker (15/11/2026): types name and ID like the induction; the company is the talk's (dept).
  const typed = TYPED_KINDS.indexOf(talk.kind) >= 0, ind = talk.kind === KIND_IND, ctr = talk.kind === KIND_CTR, weekly = !typed && !ind && !ctr;
  if (ctr && isInstrMissing(talk.body)) return ctrNotReady();
  const empId = ind || typed || ctr ? OTHER : String(form.get('emp') || '');
  const sig = sigBytes(form.get('sig'));
  // Michael, 03/10/2026: "an ID is always needed", for a worker on the list too.
  const oid = idOf(form.get('oid'));
  let emp;
  if (empId === OTHER) {
    const raw = oneLine(form.get('oname')), comp = oneLine(form.get('ocomp'));
    if (raw.length < 2) return bad('errNameT', 'oNeed');
    if (!oid) return bad('errIdT', 'oIdNeed');
    if (!sig) return bad('errSigT', 'errSig');
    // A worker on the list who signed as "not on the list" (15/10/2026, A5): on a weekly talk the ID he typed
    // is on a card, so he signs as that card, whatever spelling of the name he typed (the ID wins). Before,
    // the signature stayed outside the list and his card showed the talk as not signed.
    const card = weekly ? (await getEmps(env)).find((e) => idCmp(e.eid) && idCmp(e.eid) === idCmp(oid)) : null;
    if (card) emp = { ...card };
    else {
      // Annual / quality: Hebrew letters only, no translation (15/10/2026, Michael: "no option at all to write in
      // another language, only Hebrew"); the annual one takes English letters too (30/12/2026). No AI call, so fifty at once never wait on it or hit its rate limit.
      if (typed && !typedName(talk.kind, raw)) return bad('errNameT', talk.kind === KIND_ANN ? 'heEn' : 'heOnly', 422);
      // The name and the company together (C8). A company that cannot be put in Hebrew is left out, not a
      // reason to refuse the signature (B7: the box is optional).
      // A contractor's worker: the name as typed, in any letters (no AI call from an outside link).
      const [n, dep] = await Promise.all([ctr ? heName(raw) || ctrName(raw) : typed ? typedName(talk.kind, raw) : nameHe(env, request, raw), comp && weekly ? textHe(env, request, comp) : null]);
      if (!n) return bad('errNameT', ctr ? 'oNeed' : 'errHe', 422);
      emp = { id: 'x:' + oid + ':' + raw.toLowerCase(), key: 'x:' + oid + ':', n, dep: ctr ? (talk.dept || null) : dep || null, out: true };
    }
    // Annual / quality: the department picked from the list, or typed under "other" (14/10/2026).
    if (typed) {
      const pick = oneLine(form.get('idep')), deps = TBT_DEPTS.map((x) => x[0]);
      const typedDep = pick === IND_OTHER_DEP ? oneLine(form.get('idepo')).substring(0, 40) : '';
      if (deps.indexOf(pick) < 0 && !(pick === IND_OTHER_DEP && typedDep.length >= 2)) return page((IND_L[lang] || IND_L.he).errT, '<p>' + esc((IND_L[lang] || IND_L.he).needDep) + '</p>' + back, 'err', 400, '', lang);
      if (pick === IND_OTHER_DEP && !heName(typedDep)) return bad('errNameT', 'heOnly', 422);
      emp.dep = pick === IND_OTHER_DEP ? heName(typedDep) : pick;
    }
  } else {
    const emps = await getEmps(env);
    emp = emps.find((e) => String(e.id) === empId);
    if (!emp) return bad('errNameT', 'errName');
    if (!oid) return bad('errIdT', 'oIdNeed');
    // An ID on the employee card must match: no signing in another worker's name. Leading zeros do not
    // count (A7: "012345678" on the card and "12345678" typed are the same number).
    const onCard = idCmp(emp.eid);
    if (onCard && onCard !== idCmp(oid)) return bad('errIdT', 'idMismatch', 403);
    // Regulation 6 as amended (in force 16/10/2026): an ID for every participant, already typed by
    // everyone (03/10/2026). Michael, 09/10/2026: a card with no ID gets the typed number, unless
    // that number is on another worker's card (no signing in their name).
    if (!onCard) {
      if (emps.some((e) => e !== emp && idCmp(e.eid) === idCmp(oid))) return bad('errIdT', 'idMismatch', 403);
      emp = { ...emp, fill: true };
    }
  }
  if (!sig) return bad('errSigT', 'errSig');
  // A contractor's worker at height (16/11/2026): his certificate's photos and its date, checked before anything is written
  let hgt = null;
  if (ctr && String(form.get('hgt') || '') === '1') {
    const hd = docsOf(form.getAll('doc'));
    const he = validUntil(form.get('he'), new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }));
    const hErr = (m) => page(L.errSaveT || '', '<p>' + esc(m) + '</p>' + back, 'err', 400, '', lang);
    if (!hd.length) return hErr(CTR_HGT_ERR.docs);
    if (!he) return hErr(CTR_HGT_ERR.date);
    hgt = { docs: hd, e: he };
  }
  // The shared weekly talk: the department picked must be one of its sections, and it goes on the row.
  // Always the Hebrew headings (A4): the page sends the Hebrew one whatever language it shows.
  const wsecs = weekly ? sectionsOf(talk.body).list.map((x) => x.dept) : [];
  const wdep = wsecs.length ? oneLine(form.get('wdep')) : '';
  if (wsecs.length && wsecs.indexOf(wdep) < 0) return page((IND_L[lang] || IND_L.he).errT, '<p>' + esc((IND_L[lang] || IND_L.he).needDep) + '</p>' + back, 'err', 400, '', lang);
  let indV = null;
  if (ind) {
    const IL = IND_L[lang] || IND_L.he, f = indFields(form);
    if (!f.ok) return page(IL.errT, '<p>' + esc(IL[f.err]) + '</p>' + back, 'err', 400, '', lang);
    // Job and agency are text, not names (B7), and asked together (C8).
    const [job, agency] = await Promise.all([textHe(env, request, f.v.job), f.v.agency ? textHe(env, request, f.v.agency) : null]);
    if (!job || (f.v.agency && !agency)) return bad('errNameT', 'errHe', 422);
    indV = { ...f.v, job, agency };
    const eqErr = equipCheck(form.get('eqc'), equipFields(form));
    if (eqErr) return page(IL.errT, '<p>' + esc(eqErr) + '</p>' + back, 'err', 400, '', lang);
  }

  const who = emp.out ? '&emp_id=like.' + encodeURIComponent(emp.key + '*') : '&emp_id=eq.' + encodeURIComponent(emp.id);
  const dn = newId() + newId();
  const done = (name) => page(L.thanks + ', ' + name, '<p>' + esc(L.already) + '</p>' + back + clearDraft(tok, g, dn), 'ok', 200, dn, lang);
  const dup = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(talk.id) + who + '&select=id', { headers: sbH(env) });
  if (dup.ok) { const rows = await dup.json(); if (Array.isArray(rows) && rows.length) return done(emp.n); }
  if (emp.out) {
    const outs = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(talk.id) + '&emp_id=like.' + encodeURIComponent('x:*') + '&select=id', { headers: sbH(env) });
    if (!outs.ok) return bad('errSaveT', 'errSave', 502);
    // security review 15/11/2026: a contractor's link is held by outsiders for a year; each signature files 2 files and
    // mails Michael, so its cap is the weekly 100 (MAX_OUT), not the annual training's 600
    const n = await outs.json();
    if (Array.isArray(n) && n.length >= (typed ? MAX_OUT_TYPED : MAX_OUT)) return bad('errSaveT', 'full', 429);
  }

  // One file name per worker and talk, uploaded without upsert: of two sends at
  // the same moment the second is refused by Storage before its insert, so no
  // orphan file (checker finding 8, 03/10/2026). A file with no row (an earlier
  // insert that failed, or a row removed in the app) is overwritten once.
  const id = newId();
  // A typed name can be any script: its file name is a hash of the name, the same for the same name.
  const tag = emp.out ? 'x' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(emp.key)))).slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('') : String(emp.id).replace(/[^A-Za-z0-9_-]/g, '');
  const name = 'sig-' + talk.id + '-' + tag + '.png';
  const upload = (upsert) => fetch(SB + '/storage/v1/object/' + BUCKET + '/' + name, { method: 'POST', headers: sbH(env, { 'Content-Type': 'image/png', 'x-upsert': upsert }), body: sig });
  let up = await upload('false');
  if (!up.ok && await isDuplicate(up)) {
    const again = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(talk.id) + who + '&select=id', { headers: sbH(env) });
    if (!again.ok) return bad('errSaveT', 'errSave', 502);
    const rows = await again.json();
    if (Array.isArray(rows) && rows.length) return done(emp.n);
    up = await upload('true');
  }
  if (!up.ok) return bad('errSaveT', 'errSave', 502);
  const row = {
    id, talk_id: talk.id, emp_id: String(emp.id), emp_name: emp.n, id_no: oid, dept: wdep || emp.dep || null, lang: textOf(talk, lang).lang, text_hash: await textHash(talk, lang),
    sig_url: SB + '/storage/v1/object/public/' + BUCKET + '/' + name,
    device: deviceOf(request.headers.get('user-agent')), read_at: new Date().toISOString(), mode: g ? 'group' : 'link',
  };
  if (indV) Object.assign(row, indV);
  if (ind) row.equip = equipFields(form);
  if (hgt) { row.job = CTR_HGT_JOB; row.equip = { hgt: true, e: hgt.e, files: [] }; }
  const asked = indV ? [] : quizOf(talk, textOf(talk, lang).lang);
  const qs = indV ? null : quizScore(asked, form.get('qa'));
  // The page blocks it too: a form sent without an answer to every question is not a signature of this training.
  if (TYPED_KINDS.indexOf(talk.kind) >= 0 && asked.length && (!qs || answered(form.get('qa'), asked.length) < asked.length)) return bad('errSaveT', 'errQuiz', 400);
  if (qs) { row.quiz_ok = qs.ok; row.quiz_n = qs.n; }
  const ins = await fetch(SB + '/rest/v1/toolbox_reads', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(row) });
  if (ins.status === 409) return done(emp.n);
  if (!ins.ok) return bad('errSaveT', 'errSave', 502);
  // The copy the form is built from (sigsOf). A failure here only means it is fetched from Storage later.
  if (!ind && (isDigital(talk) || f0801MailAtClose(talk))) await keepSigs(env, [{ read_id: id, b64: 'data:image/png;base64,' + b64(sig) }]);
  // Induction: file the signed form and mail it, after the worker already sees "saved". Photos the server
  // could not take are counted and written next to the signature (A2), never dropped without a word.
  if (ind) {
    const sent = form.getAll('doc').filter((v) => String(v || '').length > 0), docs = docsOf(sent);
    // The photos into the private bucket first, in this request (15/10/2026): filing can fail or be cut, and
    // they exist nowhere else. Deleted once the form is filed and mailed; kept for a resend otherwise.
    const kept = docs.length ? await keepDocs(env, row.id, docs) : [];
    const job = fileInduction(env, talk, row, sig, lang, undefined, [], docs, sent.length - docs.length, kept.length)
      .then(async (out) => { if (out.url && out.mailed && kept.length) await dropDocs(env, kept); if (out.alertText) await equipAlert(env, out.alertText, 'induction ' + row.id); }).catch(() => null);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job); else await job;
  }
  // A digital training: the form 08.01 again with this signature, filed and mailed after the worker sees "saved".
  if (!ind && !ctr && isDigital(talk) && !isClosed(talk)) {
    const job = fileDigital0801(env, talk.id, undefined, { defer: true }).catch(() => null).then((res) => digital0801Alert(env, talk, res)).catch(() => null);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job); else await job;
  }
  // A contractor's worker: the signed confirmation into the contractor's folder and a short mail to Michael, after
  // the worker already sees "saved" (as the induction).
  if (ctr) {
    const job = fileCtrSign(env, talk, row, sig, undefined, undefined, hgt).catch(() => null);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job); else await job;
  }
  // The typed number onto the card, only while the card is still empty (never over a number
  // the manager wrote). A failed write costs the card, not the signature.
  if (emp.fill) {
    try { await fetch(SB + '/rest/v1/emp?id=eq.' + encodeURIComponent(emp.id) + '&or=(eid.is.null,eid.eq.)', { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ eid: oid }) }); } catch (e) { /* the signature is saved */ }
  }
  return page(L.thanks + ', ' + emp.n, '<p>' + esc(L.saved) + '</p><p style="color:#6b7280;font-size:14px">' + esc(textOf(talk, lang).title) + '</p>'
    + '<p><a href="' + esc(talkUrl(tok, lang, g)) + '" style="display:block;text-align:center;padding:12px;border-radius:10px;background:#1e3a8a;color:#fff;font-weight:700;text-decoration:none">' + esc(L.next) + '</a></p>' + clearDraft(tok, g, dn), 'ok', 200, dn, lang);
}

async function makeLink(env, request, ctx) {
  const allowed = defaultAllowedOrigins(env);
  const cors = corsHeaders(request.headers.get('origin') || '', allowed, 'POST,OPTIONS');
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);
  const who = await requireRole(request, env, ['admin', 'manager']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status || 401, cors);
  let b = {};
  try { b = await request.json(); } catch (e) { b = {}; }
  // The manager hears the talk before publishing it (10/10/2026): the text from the form, unsaved.
  if (b && b.op === 'say') {
    const lang = langOf(b.lang), text = speechText(b.title, b.body);
    if (!text) return jsonResp({ error: 'empty' }, 400, cors);
    return sayPart(env, text, lang, ctx, b.part, cors);
  }
  // Who did not sign, to the department managers (14/10/2026): preview (nothing sent), test (to the
  // connected account only), or the real send; annual / quality, published and still open.
  if (b && b.op === 'missMail') {
    const t = await getTalk(env, String(b.id || ''));
    if (!t) return jsonResp({ error: 'not found' }, 404, cors);
    if (TYPED_KINDS.indexOf(t.kind) < 0) return jsonResp({ error: 'not an annual / quality training' }, 409, cors);
    if (t.s !== S_PUB) return jsonResp({ error: 'not published' }, 409, cors);
    if (isClosed(t)) return jsonResp({ error: 'closed' }, 409, cors);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const [er, rr] = await Promise.all([
      fetch(SB + '/rest/v1/emp?select=id,n,dep,eid,left_d', { headers: sbH(env) }),
      fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(t.id) + '&select=emp_id,id_no,emp_name', { headers: sbH(env) }),
    ]);
    const emps = er.ok ? await er.json() : null, reads = rr.ok ? await rr.json() : null;
    if (!Array.isArray(emps) || !Array.isArray(reads)) return jsonResp({ error: 'read' }, 502, cors);
    const m = missingByDept(t, emps, reads, today);
    let od, rc;
    try { od = await accessToken(env); rc = await readRecipients(od.token); }
    catch (e) { return jsonResp({ error: 'recipients: ' + String((e && e.message) || e).substring(0, 120) }, 502, cors); }
    const want = Array.isArray(b.depts) ? b.depts : null;
    // A department goes out when it has workers who did not sign, or cards with no ID to check (A6).
    const depts = REPORT_DEPTS.filter((d) => ((m.groups[d] && m.groups[d].length) || (m.noId[d] && m.noId[d].length)) && (!want || want.indexOf(d) >= 0));
    const plan = depts.map((d) => ({ dept: d, to: rc.depts[d] || [], cc: rc.cc || [], names: (m.groups[d] || []).map((w) => w.n), noId: (m.noId[d] || []).map((w) => w.n) }));
    const wn = (w) => w.n + (w.dep ? ' (' + w.dep + ')' : '');
    if (b.preview === true) return jsonResp({ ok: true, preview: true, plan, noDept: m.noDept.map(wn), noIdNoDept: m.noIdNoDept.map(wn) }, 200, cors);
    const test = b.test === true;
    if (test && !od.email) return jsonResp({ error: 'no connected account' }, 409, cors);
    const pt = await makePermToken(env, t.id, t.link_v || 0);
    const url = pt ? talkMailUrl(pt) : null;
    const sent = [], skipped = [], failed = [];
    for (const p of plan) {
      if (!test && !p.to.length) { skipped.push({ dept: p.dept, why: 'no recipient' }); continue; }
      const html = (test ? '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:13px;background:#fff8e1;border:1px solid #e0c46c;padding:8px;margin-bottom:10px">\u05de\u05d9\u05d9\u05dc \u05d1\u05d3\u05d9\u05e7\u05d4. \u05d1\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d4\u05d0\u05de\u05d9\u05ea\u05d9\u05ea \u05d9\u05d2\u05d9\u05e2 \u05d0\u05dc: ' + esc(p.to.join(', ') || '-') + '</div>' : '') + missMailHtml(t, p.dept, m.groups[p.dept] || [], url, m.noId[p.dept] || []);
      const subj = (test ? '\u05d1\u05d3\u05d9\u05e7\u05d4 - ' : '') + '\u05dc\u05d0 \u05d7\u05ea\u05de\u05d5 \u05e2\u05dc ' + String(t.title || '').substring(0, 60) + ' - ' + p.dept;
      try { await sendMailTo(od.token, test ? [od.email] : p.to, test ? [] : p.cc, subj, html, []); sent.push({ dept: p.dept, n: p.names.length, test }); }
      catch (e) { failed.push({ dept: p.dept, error: String((e && e.message) || e).substring(0, 160) }); }
    }
    return jsonResp({ ok: !failed.length, sent, skipped, failed }, 200, cors);
  }
  // Send an induction form again (15/10/2026): the row, its signature and the photos kept in Storage, filed and
  // mailed as on the worker's send. About 10 + 8 photos calls out, under the free plan's 50.
  if (b && b.op === 'refile') {
    const x = await refileInduction(env, b.id, b.force === true);
    return jsonResp(x.body, x.status, cors);
  }
  // Form 08.01 with everyone who signed (14/10/2026): any kind, published or closed.
  if (b && b.op === 'form0801') {
    const r = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(String(b.id || '')) + '&select=*', { headers: sbH(env) });
    const t = r.ok ? ((await r.json()) || [])[0] : null;
    if (!t) return jsonResp({ error: 'not found' }, 404, cors);
    const rr = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(t.id) + '&select=id,emp_name,dept,id_no,sig_url,read_at&order=read_at.asc', { headers: sbH(env) });
    const reads = rr.ok ? await rr.json() : null;
    if (!Array.isArray(reads)) return jsonResp({ error: 'reads' }, 502, cors);
    // Preview (14/10/2026, Michael: "see the form before publishing"): the same HTML, nothing filed or mailed,
    // also before anyone signed; the signatures there are, and the trainer's.
    // The form for the browser to finish (15/10/2026, A1): the same HTML with a placeholder in each signature's
    // src, and where each signature is. Nothing loaded here, so 600 signers cost this request two reads.
    if (b.shell === true) {
      const ph = (id) => F0801_PH + encodeURIComponent(id);
      const ps = partsOf(t), qaUrl = (qaPart(t) || {}).own_sig;
      const page = (tk) => form0801Html(tk, reads, (x) => (x.sig_url ? ph(x.id) : null), t.trainer_sig_url ? ph('trainer') : null, qaUrl ? ph('trainer-qa') : null);
      const html = page(t);
      const sigs = reads.filter((x) => x.sig_url).map((x) => ({ ph: ph(x.id), url: x.sig_url }));
      if (t.trainer_sig_url) sigs.push({ ph: ph('trainer'), url: t.trainer_sig_url });
      if (qaUrl) sigs.push({ ph: ph('trainer-qa'), url: qaUrl });
      return jsonResp({ ok: true, shell: true, qa: qaUrl ? String(t.qa_tr.at) : null, n: reads.length, html, parts: ps ? ps.map((p) => ({ part: p.part, name: p.name, html: page(p.talk) })) : null, sigs, ph: F0801_PH, tag: F0801_TAG, missHtml: F0801_MISS_HTML }, 200, cors);
    }
    // The server fills the signatures itself only for a small training (A1); a signature it cannot load is
    // marked in its cell and counted (miss), never a blank cell.
    if (reads.length > F0801_SERVER_MAX) return jsonResp({ error: 'too many signatures for the server', max: F0801_SERVER_MAX, n: reads.length }, 413, cors);
    if (b.preview === true) {
      const s = await sigsOf(env, t, reads);
      return jsonResp({ ok: true, preview: true, n: reads.length, miss: s.miss, html: form0801Html(t, reads, (x) => s.sigs[x.id], s.trSig, s.qaSig) }, 200, cors);
    }
    if (!reads.length) return jsonResp({ error: 'no signatures yet' }, 409, cors);
    if (qaUnsigned(t)) return jsonResp({ error: 'qa_unsigned' }, 409, cors);
    // form_at (14/10/2026): when the form was filed, so the training screen stops warning "open more than a week".
    try {
      const out = await file0801(env, t, reads);
      await f0801MailFailed(env, t, out);
      if (f0801MidWay(t)) return jsonResp(Object.assign({ ok: true, form_at: null }, out), 200, cors);
      const at = new Date().toISOString();
      const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(t.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ form_at: at }) }).catch(() => null);
      return jsonResp(Object.assign({ ok: true, form_at: p && p.ok ? at : null }, out), 200, cors);
    }
    catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e).substring(0, 160) }, 502, cors); }
  }
  if (!b || (b.op !== 'link' && b.op !== 'group' && b.op !== 'revoke' && b.op !== 'close' && b.op !== 'reopen' && b.op !== 'qa_link')) return jsonResp({ error: 'unknown op' }, 400, cors);
  const talk = await getTalk(env, String(b.id || ''));
  if (!talk) return jsonResp({ error: 'not found' }, 404, cors);
  if (b.op === 'qa_link') {
    const w = qaLinkWhy(talk);
    if (w) return jsonResp({ error: w }, 409, cors);
    const u = await qaLink(env, talk);
    return u ? jsonResp({ url: u, name: talk.qa_tr.name, days: QA_TTL_DAYS }, 200, cors) : jsonResp({ error: 'not configured' }, 503, cors);
  }
  if (talk.s !== S_PUB) return jsonResp({ error: 'not published' }, 409, cors);
  // Close / reopen an annual or quality training (14/10/2026): closed_at, nothing else changes; who signed stays.
  // 05/11/2026 (DECISIONS "\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05e0\u05e4\u05ea\u05d7\u05d4 \u05de\u05d7\u05d3\u05e9"): reopen also clears form_at, so the next close files a new 08.01 with
  // everyone; a close of a training that is already closed keeps its date and files nothing (already: true).
  // first_closed_at is written once, at the first close, and never cleared: the yearly plan counts the training by it.
  if (b.op === 'close' || b.op === 'reopen') {
    if (TYPED_KINDS.indexOf(talk.kind) < 0) return jsonResp({ error: 'not an annual / quality training' }, 409, cors);
    if (b.op === 'close' && talk.closed_at) return jsonResp({ ok: true, closed_at: talk.closed_at, already: true, filed: null, fileErr: null }, 200, cors);
    if (b.op === 'close' && qaUnsigned(talk)) return jsonResp({ error: 'qa_unsigned' }, 409, cors);
    const at = b.op === 'close' ? new Date().toISOString() : null;
    // A close only takes a training that is still open (closed_at=is.null): two clicks at once file one form (security review 05/11/2026).
    const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id) + (b.op === 'close' ? '&closed_at=is.null' : ''), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: b.op === 'close' ? 'return=representation' : 'return=minimal' }), body: JSON.stringify(b.op === 'close' ? (talk.first_closed_at ? { closed_at: at } : { closed_at: at, first_closed_at: at }) : { closed_at: null, form_at: null }) });
    if (!p.ok) return jsonResp({ error: b.op + ' failed' }, 502, cors);
    if (b.op === 'close') { const won = await p.json().catch(() => null); if (Array.isArray(won) && !won.length) return jsonResp({ ok: true, closed_at: null, already: true, filed: null, fileErr: null }, 200, cors); }
    // Closing files form 08.01 with everyone who signed and mails it (15/10/2026, Michael: "once I close it,
    // all the forms arrive by mail"). A failure there leaves the training closed and says why.
    let filed = null, fileErr = null;
    // file:false (15/10/2026, A1): the app files the form itself, built in the manager's browser. An older app
    // without it gets the server's form only for a small training; above, a clear message instead of a form
    // with blank signatures.
    if (b.op === 'close' && b.file !== false) {
      try {
        const rr = await fetch(SB + '/rest/v1/toolbox_reads?talk_id=eq.' + encodeURIComponent(talk.id) + '&select=id,emp_name,dept,id_no,sig_url,read_at&order=read_at.asc', { headers: sbH(env) });
        const reads = rr.ok ? await rr.json() : [];
        if (Array.isArray(reads) && reads.length > F0801_DIGITAL_MAX) fileErr = F0801_DIGITAL_BIG_MSG;
        else if (Array.isArray(reads) && reads.length) {
          const full = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id) + '&select=*', { headers: sbH(env) });
          const t = full.ok ? ((await full.json()) || [])[0] : null;
          filed = await file0801(env, t || talk, reads, undefined, F0801_CLOSE_FETCH);
          await f0801MailFailed(env, t || talk, filed);
          const fa = new Date().toISOString();
          const q = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ form_at: fa }) }).catch(() => null);
          if (q && q.ok) filed.form_at = fa;
        }
      } catch (e) { fileErr = String((e && e.message) || e).substring(0, 160); }
    }
    return jsonResp({ ok: true, closed_at: at, filed, fileErr }, 200, cors);
  }
  if (isClosed(talk)) return jsonResp({ error: 'closed' }, 409, cors);
  // Annual / quality (14/10/2026, Michael: "the trainer signs the training and the effectiveness check, and the
  // kinds of training are ticked, before the form opens"): no link until both are there.
  if (TYPED_KINDS.indexOf(talk.kind) >= 0 && b.op !== 'revoke' && (!talk.trainer_signed_at || !String(talk.subjects || '').trim() || qaUnnamed(talk))) return jsonResp({ error: 'incomplete' }, 409, cors);
  // Group: for the phone in the manager's hand, one day; the shared link's expiry (link_at) is untouched.
  if (b.op === 'group') {
    const gt = await makeGroupToken(env, talk.id);
    if (!gt) return jsonResp({ error: 'not configured' }, 503, cors);
    return jsonResp({ url: groupMailUrl(gt), days: GROUP_TTL_DAYS }, 200, cors);
  }
  // Induction: the permanent link; "revoke" raises link_v first, so the old link and QR stop.
  if (PERM_KINDS.indexOf(talk.kind) >= 0) {
    let v = talk.link_v || 0;
    if (b.op === 'revoke') {
      v += 1;
      const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ link_v: v }) });
      if (!p.ok) return jsonResp({ error: 'revoke failed' }, 502, cors);
    }
    const pt = await makePermToken(env, talk.id, v);
    if (!pt) return jsonResp({ error: 'not configured' }, 503, cors);
    return jsonResp({ url: talkUrl(pt), perm: true, link_v: v }, 200, cors);
  }
  if (b.op === 'revoke') return jsonResp({ error: 'not a permanent-link talk' }, 409, cors);
  const tok = await makeTalkToken(env, talk.id);
  if (!tok) return jsonResp({ error: 'not configured' }, 503, cors);
  // When the newest link runs out (03/10/2026, Michael chose a column): the weekly
  // mail warns before it does. A failed write costs the reminder, not the link.
  const at = new Date().toISOString();
  let saved = false;
  try {
    const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(talk.id), { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ link_at: at }) });
    saved = p.ok;
  } catch (e) { saved = false; }
  return jsonResp({ url: talkMailUrl(tok), days: TALK_TTL_DAYS, link_at: saved ? at : null }, 200, cors);
}

// Send an induction form again (15/10/2026): the row, its signature and the photos kept in Storage, filed and mailed as on the
// worker's send. 24/11/2026: a function of its own, so the server action of the routine key (routine-db ind_refile) sends the same
// mail (with the fresh correction link) to the same two people. {status, body}.
// The base name the signature filed the form under (fileInduction): the signing day in Israel, the name, the last 4 ID digits.
export function indBaseName(row) {
  const at = Date.parse(row && row.read_at || '');
  if (!at) return null;
  const day = new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const idTail = String(row.id_no || '').replace(/\D/g, '').slice(-4);
  return { day, base: day.split('-').reverse().join('-') + ' - ' + fileSafe(row.emp_name) + (idTail ? ' - ' + idTail : '') };
}
// The original signed form (PDF, or HTML when Microsoft made no PDF), read back from the induction folder; null if not there.
// security review 09/12/2026: a short wait (4 reads at most before a rebuild) and no file far over what a mail can carry
export const IND_ORIG_MS = 8000;
export async function originalInduction(token, row) {
  const b = indBaseName(row);
  if (!b) return null;
  for (const ext of ['.pdf', '.html']) {
    const path = IND_ROOT + '/' + b.day.slice(0, 4) + '/' + b.base + ext;
    const seg = path.split('/').map(encodeURIComponent).join('/');
    try {
      const r = await fetch(GRAPH_ROOT + seg + ':/content', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(IND_ORIG_MS) });
      if (!r.ok) continue;
      if (+(r.headers.get('content-length') || 0) > MAIL_ATTACH_MAX * 4) continue;
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length < 800) continue;
      if (ext === '.pdf' && !(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) continue;
      const u = await fetch(GRAPH_ROOT + seg + '?select=webUrl', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(IND_ORIG_MS) }).then((x) => (x.ok ? x.json() : {})).catch(() => ({}));
      return { bytes, name: b.base + ext, url: u.webUrl || null };
    } catch (e) { /* the next shape, or a rebuild */ }
  }
  return null;
}
export async function refileInduction(env, id, force, ownerOnly) {
  SB = sbFrom(env);
    const rr = await fetch(SB + '/rest/v1/toolbox_reads?id=eq.' + encodeURIComponent(String(id || '')) + '&select=*', { headers: sbH(env) });
    const row0 = rr.ok ? ((await rr.json()) || [])[0] : null;
    if (!row0) return { status: 404, body: { error: 'not found' } };
    // The signed form is rebuilt from what the worker signed, not from the corrected row (security review 24/11/2026)
    const row = asSigned(row0);
    if (row0.mailed_at && force) row.file_suffix = ' - '+'\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d7\u05d5\u05d6\u05e8\u05ea '+new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem', hour12: false }).replace(':', '-');
    const tr = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(String(row.talk_id || '')) + '&select=*', { headers: sbH(env) });
    const t = tr.ok ? ((await tr.json()) || [])[0] : null;
    if (!t) return { status: 404, body: { error: 'not found' } };
    if (t.kind !== KIND_IND) return { status: 409, body: { error: 'not an induction' } };
    // A form already mailed is not sent again: a second click, or a stale screen, would mail HR twice.
    if (row.mailed_at && !force && !ownerOnly) return { status: 409, body: { error: 'already sent', mailed_at: row.mailed_at } };
    // At most one resend an hour (security review 24/11/2026, improvement; Michael: "build both"): every send mails the form with the ID and phone
    if (row0.mailed_at && Date.now() - Date.parse(row0.mailed_at) < 3600e3) return { status: 429, body: { error: 'sent less than an hour ago', mailed_at: row0.mailed_at } };
    const sig = row.sig_url ? await storageU8(env, row.sig_url) : null;
    if (!sig) return { status: 502, body: { error: 'signature not loaded' } };
    let kept;
    try { kept = await loadDocs(env, row.id); } catch (e) { return { status: 502, body: { error: String((e && e.message) || e).substring(0, 120) } }; }
    // The note on photos the server could not take, kept from the first send.
    const dm = /(\d+) \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05d0 \u05e0\u05db\u05e0\u05e1\u05d5/.exec(String(row.doc_err || ''));
    // 09/12/2026: the form filed at the signature, photos included, is what goes out again; rebuilt only when it is not there
    let pre = null;
    try { const od = await accessToken(env); pre = od && od.token ? await originalInduction(od.token, row) : null; } catch (e) { pre = null; }
    // owner only: the original as filed, or nothing (no form is rebuilt or filed, the row and the photos stay as they are)
    if (ownerOnly) {
      if (!pre || !pre.bytes) return { status: 409, body: { error: 'no original form filed' } };
      const o = await fileInduction(env, t, row, sig, row.lang, undefined, [], kept.docs, 0, 0, Object.assign({}, pre, { ownerOnly: true }));
      return { status: o.mailed ? 200 : 502, body: { ok: !!o.mailed, mailed: o.mailed, owner_only: true, original: !!o.original, error: o.err } };
    }
    const out = await fileInduction(env, t, row, sig, row.lang, undefined, [], kept.docs, dm ? +dm[1] : 0, kept.paths.length, pre);
    // the original sent as is counts when mailed even if its link could not be read (security review 09/12/2026)
    const ok = !!(out.mailed && (out.url || out.original));
    if (ok && kept.paths.length) await dropDocs(env, kept.paths);
    // no WhatsApp here: Michael pressed the button and sees the answer (retro 09/11/2026); a resend must not use up the hour.
    return { status: ok ? 200 : 502, body: { ok, url: out.url, mailed: out.mailed, docs: kept.docs.length, original: !!out.original, error: out.err } };
}
// The quality form's own trainer signs on her own phone or computer (30/12/2026, Michael: "I want her to have the option to sign
// on her own device or on the computer"): a personal link, without a user. It opens this one signature in this one training:
// a prefix of its own, bound to the training and to the name Michael wrote there (another name = the old link stops). The name
// and qualification are shown, not typed. The first signature stays; a closed training takes none.
const QA_PREFIX = 'talk-qa:v1:';
export const QA_TTL_DAYS = 30;
const qaPrefix = (talk) => QA_PREFIX + String(talk.qa_tr.name).trim() + ':';
export function qaLinkWhy(talk) {
  if (!qaPart(talk)) return 'not a joint training';
  if (qaUnnamed(talk)) return 'qa_unnamed';
  if (isClosed(talk)) return 'closed';
  return qaUnsigned(talk) ? '' : 'qa_signed';
}
export async function qaLink(env, talk) {
  const t = await makeLinkToken(env, qaPrefix(talk), talk.id, QA_TTL_DAYS);
  return t ? goUrl(APP_URL, 'qa', t) : null;
}
const qaPage = (msg, tone, status) => page('\u05d7\u05ea\u05d9\u05de\u05d4 \u05e2\u05dc \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea', '<p>' + esc(msg) + '</p>', tone, status, '', 'he');
// {talk} for a link that is good now, else {res}
async function qaOpen(env, tok) {
  const bad = { res: qaPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df \u05d0\u05d5 \u05e9\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e4\u05d5. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05de\u05d9\u05db\u05d0\u05dc \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.', 'err', 403) };
  const id = String(tok || '').split('.')[0];
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return bad;
  const talk = await getTalk(env, id);
  if (!talk || !talk.qa_tr || !String(talk.qa_tr.name || '').trim()) return bad;
  const t = await readLinkToken(env, qaPrefix(talk), tok);
  if (t.error || t.id !== talk.id) return bad;
  const w = qaLinkWhy(talk);
  if (w === 'qa_signed') return { res: qaPage('\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e9\u05dc\u05da \u05db\u05d1\u05e8 \u05e0\u05e9\u05de\u05e8\u05d4. \u05d0\u05d9\u05df \u05e6\u05d5\u05e8\u05da \u05dc\u05e2\u05e9\u05d5\u05ea \u05e2\u05d5\u05d3 \u05de\u05e9\u05d4\u05d5.', 'ok', 200) };
  if (w === 'closed') return { res: qaPage('\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d5\u05ea. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05d9\u05db\u05d0\u05dc.', 'err', 410) };
  return w ? bad : { talk };
}
export async function qaShow(env, tok) {
  const o = await qaOpen(env, tok);
  if (o.res) return o.res;
  const t = o.talk, nonce = newId() + newId(), mine = qaPart(t);
  const row = (k, v) => '<div><b>' + k + ':</b> ' + esc(v || '-') + '</div>';
  return page('\u05d7\u05ea\u05d9\u05de\u05d4 \u05e2\u05dc \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea', '<div style="max-width:640px;margin:0 auto"><h2 style="margin:4px 0 8px;font-size:20px">' + esc(t.title) + '</h2>'
    + row('\u05ea\u05d0\u05e8\u05d9\u05da', fdate(t.d)) + row('\u05e9\u05dd', t.qa_tr.name) + row('\u05ea\u05e4\u05e7\u05d9\u05d3', t.qa_tr.qual)
    + '<div style="margin-top:8px"><b>\u05e0\u05d5\u05e9\u05d0\u05d9 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea \u05e9\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05d7\u05dc\u05d4 \u05e2\u05dc\u05d9\u05d4\u05dd:</b><ul style="margin:4px 0 12px">' + topicsOf(mine.subjects).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>'
    + '<form id="f" method="POST" action="/api/talk"><input type="hidden" name="q" value="' + esc(tok) + '"><input type="hidden" name="subj" value="' + esc(qaTopics(t)) + '"><input type="hidden" name="sig" id="sig">'
    + '<label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" name="ok" value="1" required style="width:22px;height:22px;flex:none">\u05d0\u05e0\u05d9 \u05d7\u05d5\u05ea\u05de\u05ea \u05db\u05de\u05d3\u05e8\u05d9\u05db\u05ea \u05d4\u05d0\u05d9\u05db\u05d5\u05ea \u05e2\u05dc \u05d4\u05e0\u05d5\u05e9\u05d0\u05d9\u05dd \u05d4\u05d0\u05dc\u05d4.</label>'
    + '<div style="font-weight:700;margin-bottom:4px">\u05d7\u05ea\u05d9\u05de\u05d4, \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05d8\u05dc\u05e4\u05d5\u05df \u05d0\u05d5 \u05d1\u05e2\u05db\u05d1\u05e8 \u05d1\u05de\u05d7\u05e9\u05d1</div>'
    + '<canvas id="pad" style="display:block;box-sizing:border-box;width:100%;height:180px;border:2px dashed #9ca3af;border-radius:8px;touch-action:none;background:#fff"></canvas>'
    + '<button type="button" id="clr" style="margin:6px 0 14px;padding:6px 14px;border:1px solid #d1d5db;border-radius:8px;background:#fff;font-size:14px">\u05e0\u05e7\u05d4</button>'
    + '<button type="submit" id="go" style="display:block;width:100%;padding:14px;border:0;border-radius:10px;background:#15803d;color:#fff;font-size:18px;font-weight:700">\u05e9\u05de\u05d9\u05e8\u05ea \u05d4\u05d7\u05ea\u05d9\u05de\u05d4</button></form>'
    + '<p style="font-size:13px;color:#6b7280">\u05d4\u05e9\u05dd \u05d0\u05d5 \u05d4\u05ea\u05e4\u05e7\u05d9\u05d3 \u05dc\u05d0 \u05e0\u05db\u05d5\u05e0\u05d9\u05dd? \u05dc\u05d0 \u05dc\u05d7\u05ea\u05d5\u05dd, \u05d5\u05dc\u05e4\u05e0\u05d5\u05ea \u05dc\u05de\u05d9\u05db\u05d0\u05dc.</p></div><script nonce="' + nonce + '">' + trScript + '</script>', 'info', 200, nonce, 'he');
}
// one line, so a browser cannot change the line ends on the way
const qaTopics = (talk) => qaPart(talk).subjects.split('\n').join(' | ');
async function qaSign(env, form) {
  const tok = String(form.get('q') || ''), o = await qaOpen(env, tok);
  if (o.res) return o.res;
  const t = o.talk;
  if (String(form.get('subj') || '') !== qaTopics(t)) return qaPage('\u05e0\u05d5\u05e9\u05d0\u05d9 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea \u05d4\u05e9\u05ea\u05e0\u05d5 \u05de\u05d0\u05d6 \u05e9\u05d4\u05d3\u05e3 \u05e0\u05e4\u05ea\u05d7. \u05dc\u05e4\u05ea\u05d5\u05d7 \u05e9\u05d5\u05d1 \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8, \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d5\u05dc\u05d7\u05ea\u05d5\u05dd.', 'err', 409);
  if (String(form.get('ok') || '') !== '1') return qaPage('\u05e6\u05e8\u05d9\u05da \u05dc\u05e1\u05de\u05df \u05d0\u05ea \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e4\u05e0\u05d9 \u05d4\u05e9\u05de\u05d9\u05e8\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05d6\u05d5\u05e8 \u05d0\u05d7\u05d5\u05e8\u05d4 \u05d5\u05dc\u05e0\u05e1\u05d5\u05ea \u05e9\u05d5\u05d1.', 'err', 400);
  const sig = sigBytes(form.get('sig'));
  if (!sig) return qaPage('\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e7\u05dc\u05d8\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05d6\u05d5\u05e8 \u05d0\u05d7\u05d5\u05e8\u05d4 \u05d5\u05dc\u05d7\u05ea\u05d5\u05dd \u05e9\u05d5\u05d1 \u05d1\u05ea\u05d5\u05da \u05d4\u05de\u05e1\u05d2\u05e8\u05ea.', 'err', 400);
  const fail = () => qaPage('\u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05d6\u05d5\u05e8 \u05d0\u05d7\u05d5\u05e8\u05d4 \u05d5\u05dc\u05e0\u05e1\u05d5\u05ea \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 'err', 502);
  const name = 'sig-' + t.id + '-trainer-qa-' + newId() + '.png';
  const up = await fetch(SB + '/storage/v1/object/' + BUCKET + '/' + name, { method: 'POST', headers: sbH(env, { 'Content-Type': 'image/png', 'x-upsert': 'false' }), body: sig });
  if (!up.ok) return fail();
  // Written only over the same name, in the state that was read (unsigned, or signed on other topics), in an open training. ts moves, so an app tab that still holds the row without
  // her signature meets a conflict instead of writing over it.
  const now = new Date().toISOString();
  const p = await fetch(SB + '/rest/v1/toolbox_talks?id=eq.' + encodeURIComponent(t.id) + '&closed_at=is.null&qa_tr->>name=eq.' + encodeURIComponent(t.qa_tr.name) + '&qa_tr->>qual=eq.' + encodeURIComponent(t.qa_tr.qual) + '&qa_tr->>at=' + (t.qa_tr.at ? 'eq.' + encodeURIComponent(t.qa_tr.at) : 'is.null'),
    { method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ qa_tr: { name: t.qa_tr.name, qual: t.qa_tr.qual, sig_url: SB + '/storage/v1/object/public/' + BUCKET + '/' + name, at: now, subj: qaPart(t).subjects }, ts: now }) });
  if (!p.ok) return fail();
  const rows = await p.json().catch(() => null);
  if (!Array.isArray(rows)) return fail();
  if (!rows.length) return (await qaOpen(env, tok)).res || fail();
  return qaPage('\u05ea\u05d5\u05d3\u05d4, \u05d4\u05d7\u05ea\u05d9\u05de\u05d4 \u05e0\u05e9\u05de\u05e8\u05d4 \u05d1\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05ea \u05d4\u05d3\u05e3.', 'ok', 200);
}

export async function onRequest(context) {
  SB = sbFrom(context.env); GUESS_SB = sbFrom(context.env);
  const { request, env } = context;
  try {
    if (request.method === 'OPTIONS') {
      const allowed = defaultAllowedOrigins(env);
      return new Response(null, { headers: corsHeaders(request.headers.get('origin') || '', allowed, 'POST,OPTIONS') });
    }
    if (!sbKey(env)) return errPage('\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8.', 500);
    if (request.method === 'GET') {
      const q = new URL(request.url).searchParams;
      if (q.has('q')) return await qaShow(env, q.get('q'));
      if (q.get('op') === 'say') return await sayTalk(env, q.get('k') || '', q.get('l') || '', q.get('g') === '1', context, request.headers.get('cookie'), q.get('s'));
      if (q.get('op') === 'player') return new Response(PLAYER, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
      // A page that cannot load says so in the worker's language, with "try again" (B4).
      if (q.get('op') === 'edit') { try { return await editShow(env, q.get('e') || '', request.headers.get('cookie')); } catch (e) { return errPage('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 500); } }
      try { return await showTalk(env, q.get('k') || '', q.get('l') || '', q.get('g') === '1', q.get('t') === '1', request.headers.get('cookie')); }
      catch (e) { const u = new URL(request.url); return errRetry(q.get('l') || '', u.pathname + u.search); }
    }
    if (request.method !== 'POST') return errPage('\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 405);
    if (new URL(request.url).searchParams.get('op') === 'form0801') return await form0801Upload(env, request);
    if (new URL(request.url).searchParams.get('op') === 'edit') return await editPost(env, request, context);
    if (/application\/json/i.test(request.headers.get('content-type') || '')) return await makeLink(env, request, context);
    return await signTalk(env, request, context);
  } catch (e) {
    return errPage('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 500);
  }
}

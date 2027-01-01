// Cloudflare Pages Function: the weekly list of works for Friday (05/11/2026, Michael in the questionnaire:
// "a link the maintenance coordinator fills with all the works, and at the end it comes to me for approval").
// Until now maintenance answered his weekly mail in free text and the coordinator filled the paper permit by hand.
//
//   GET  ?k=<token>   the page: the Friday; the plant representative, his phone and the first-aider of that day;
//                     the works already sent (editable until Michael approves), add / remove rows; the form's 8 kinds
//                     of work (Michael's permit forms, safety folder 18, high-risk works), each with its safety
//                     measures, ticked automatically by words in the text; the gas test of a confined space, the fire
//                     watch of hot work, lock-out / tag-out of electrical and energy-isolation work; attachments; and,
//                     once Michael approved, closing the permit from the phone.
//   POST op=list      the submit: every work is a row in ptw, status S_PEND, id wk-<friday>-<n> (a resubmit updates
//                     the same rows while they are open; a row removed from the list becomes S_CANCEL, never deleted).
//                     Red flags, missing-for-approval and notes are lines in ptw.safety, computed here (assess).
//                     Michael gets one WhatsApp (at most one per NOTIFY_GAP_MIN per week).
//   POST op=file      one attachment (PDF / JPG / PNG by its bytes, never by its name) to a saved work, until it is closed.
//   POST op=close     the supervisor closes an approved permit: "finished, place clean and safe", end time, the
//                     30-minute check of hot work; refused while a lock is still open.
//   POST (json)       a signed-in manager / admin: {op:'link'} this week's link ({week:'last'}: the Friday that passed); {op:'files', id} a work's attachments
//                     as links that open for an hour.
//
// The token: works-link:v1, id = the Friday (YYYY-MM-DD), WORKS_TTL_DAYS. The token is the only gate of the page,
// like /api/talk; whoever holds the link can read and change this week's open works, nothing else. The list itself
// can be changed until the Friday; attachments and closing until the token runs out.
// No new column (05/11/2026): everything about a work beyond the permit's own columns is a line in ptw.safety.
// The weekly mail on Wednesday, the Thursday reminder and the Sunday "not closed" message run from the 5-minute
// clock (wa-morning.js, worksTick).
// Stage B (05/11/2026, DECISIONS "\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4 \u05dc\u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05d0\u05d5\u05e9\u05e8\u05d4"): when Michael approves a work from the mail, the
// server fills the factory's own work permit and safety permit (functions/_permit.js), signs and files them (folder 18,
// "02_\u05d4\u05e8\u05e9\u05d0\u05d5\u05ea \u05d7\u05ea\u05d5\u05de\u05d5\u05ea/<YYYY-MM>") and mails the PDF to maintenance with a copy to him (works_permit_to, only while
// works_mail_on; else to his own mailbox, marked as a trial). When maintenance closes the permit in the link, the closed
// version is filed beside it and mailed to him. Both run after the decision is saved (waitUntil) and never undo it: a
// failure goes to server_state works_permit_err; the filed path is a line "[\u05d4\u05e8\u05e9\u05d0\u05d4] " / "[\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e1\u05d2\u05d5\u05e8\u05d4] " in ptw.safety.
import { defaultAllowedOrigins, corsHeaders, jsonResp, isAllowedCaller, requireRole, sbFrom, SITE, SB_LIVE, tmo, sbKey, sbHdr } from '../_shared.js';
import { makeLinkToken, readLinkToken } from '../_closelink.js';
import { ownerWa, sendToOwner, ownerWindowOpen, noteLastOut } from '../_wa.js';
import { accessToken, sendMailTo } from '../_onedrive.js';
import { buildPermit, pdfAttachment, ATTACH_MAX } from '../_permit.js';
import { ilDate } from '../_sign.js';
import { goUrl } from '../_golink.js';
import { stateCas } from '../_cas.js';
// The mail functions the request path uses (the approval mail); a test replaces them.
export const mailDeps = { accessToken, sendMailTo };

let SB = SB_LIVE; // set from env in onRequest and in worksTick (sbFrom)
export const FETCH_MS = 10000, FILE_MS = 60000;
const fetch = (u, o) => globalThis.fetch(u, o && o.signal ? o : { ...(o || {}), signal: AbortSignal.timeout(FETCH_MS) });

export const WORKS_PREFIX = 'works-link:v1:';
export const WORKS_TTL_DAYS = 8;
export const MAX_ROWS = 20, MAX_N = 99, MAX_BODY = 120 * 1024;
export const S_PEND = '\u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8', S_REJ = '\u05e0\u05d3\u05d7\u05d4', S_CANCEL = '\u05de\u05d1\u05d5\u05d8\u05dc', S_CLOSED = '\u05e1\u05d2\u05d5\u05e8';
export const EDITABLE = [S_PEND, S_REJ];
export const NOT_APPROVED = [S_PEND, S_REJ, S_CANCEL, S_CLOSED];
export const EMP_LABEL = '\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05de\u05e4\u05e2\u05dc';
// the lines of ptw.safety that are not a block (the app reads the first four: _PTW_* in index.html)
export const CHECK_MARK = '[\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4] ', GATE_MARK = '[\u05d7\u05e1\u05e8 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8] ', NOTE_LINE = '[\u05d4\u05e2\u05e8\u05d4] ', REJ_MARK = '[\u05e0\u05d3\u05d7\u05d4] ', FILES_MARK = '[\u05e7\u05d1\u05e6\u05d9\u05dd] ';
// Michael's notes on an approved work (05/11/2026, Michael: "notes are not always a rejection; I approve with my notes").
export const OKN_MARK = '[\u05d4\u05e2\u05e8\u05d5\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4] ';
// The signed permit filed for the work, and its closed version (stage B): the path under the safety folder.
// The day of the approval, DD/MM/YYYY (06/11/2026): the closed permit's signature line keeps it.
export const OKD_MARK = '[\u05d0\u05d5\u05e9\u05e8 \u05d1-] ';
// The day the permit was closed (06/12/2026, Michael on WK-0412-1: "not clear where it says the permit was closed"): the
// closed permit's banner prints it; rows closed before have none and the banner takes the day the PDF is made.
export const CLD_MARK = '[\u05e0\u05e1\u05d2\u05e8 \u05d1-] ';
export const PERMIT_MARK = '[\u05d4\u05e8\u05e9\u05d0\u05d4] ', PERMIT_C_MARK = '[\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e1\u05d2\u05d5\u05e8\u05d4] ';
export const NOTE_MARK = '\n\u05d4\u05e2\u05e8\u05d5\u05ea: ';
export const STATE_SUB = 'works_sub';           // {friday, at, n, none, notified_at, held_at}
export const NOTIFY_GAP_MIN = 15;
const TZ = 'Asia/Jerusalem';

// The 8 kinds of Michael's permit form (the same names as the app's permit form, svPtw), each with its keywords and
// the safety measures to tick. fields = what is typed: [key, label, kind] (t text, n number, h time), max length.
// Every kind has "other". Hot work: the fire watch. Confined space: the gas test, the attendant, the rescue plan.
export const CATS = [
  { k: 'hot', t: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05de\u05d5\u05ea', kw: ['\u05e8\u05d9\u05ea\u05d5\u05da', '\u05e8\u05d9\u05ea\u05da', '\u05d7\u05d9\u05ea\u05d5\u05da', '\u05d4\u05e9\u05d7\u05d6\u05d4', '\u05d4\u05dc\u05d7\u05de\u05d4', '\u05de\u05d1\u05e2\u05e8', '\u05dc\u05d4\u05d1\u05d4'],
    items: ['\u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d7\u05d5\u05dd', '\u05d4\u05e8\u05d7\u05e7\u05ea \u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05d3\u05dc\u05d9\u05e7\u05d9\u05dd \u05dc\u05e8\u05d3\u05d9\u05d5\u05e1 10 \u05de\u05d8\u05e8 \u05d0\u05d5 \u05db\u05d9\u05e1\u05d5\u05d9 \u05d1\u05e9\u05de\u05d9\u05db\u05ea \u05e8\u05d9\u05ea\u05d5\u05da', '\u05de\u05d8\u05e3 \u05db\u05d9\u05d1\u05d5\u05d9 \u05d1\u05d0\u05ea\u05e8', '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d6\u05d5\u05d2\u05d5\u05ea', '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d0\u05d6\u05d5\u05e8 \u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df \u05d0\u05d9\u05e9\u05d9', '\u05d1\u05d3\u05d9\u05e7\u05d4 \u05e1\u05d5\u05e4\u05d9\u05ea 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd', '\u05d4\u05e6\u05d9\u05d5\u05d3 \u05ea\u05e7\u05d9\u05df', '\u05d1\u05d9\u05d3\u05d5\u05d3 \u05d4\u05d0\u05d6\u05d5\u05e8'],
    fields: [['fw', '\u05e6\u05d5\u05e4\u05d4 \u05d4\u05d0\u05e9 (\u05e9\u05dd)', 't']] },
  { k: 'hgt', t: '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4', kw: ['\u05d2\u05d5\u05d1\u05d4', '\u05e1\u05d5\u05dc\u05dd', '\u05e1\u05d5\u05dc\u05de\u05d5\u05ea', '\u05d1\u05de\u05d4', '\u05d1\u05de\u05ea', '\u05e4\u05d9\u05d2\u05d5\u05dd', '\u05d6\u05e8\u05d5\u05e2'],
    items: ['\u05e8\u05ea\u05de\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', '\u05e7\u05e1\u05d3\u05d4', '\u05e1\u05d5\u05dc\u05de\u05d5\u05ea \u05ea\u05e7\u05d9\u05e0\u05d9\u05dd', '\u05d1\u05de\u05ea \u05d4\u05e8\u05de\u05d4 \u05e2\u05dd \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd \u05d1\u05ea\u05d5\u05e7\u05e3', '\u05e4\u05d9\u05d2\u05d5\u05dd \u05e2\u05dd \u05d0\u05d9\u05e9\u05d5\u05e8', '\u05dc\u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05d3\u05e8\u05db\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3', '\u05e6\u05d9\u05d5\u05d3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05ea\u05e7\u05d9\u05df', '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d6\u05d5\u05d2\u05d5\u05ea', '\u05d1\u05d9\u05d3\u05d5\u05d3 \u05d4\u05d0\u05d6\u05d5\u05e8'] },
  { k: 'elc', t: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05e9\u05de\u05dc', kw: ['\u05d7\u05e9\u05de\u05dc', '\u05dc\u05d5\u05d7'],
    items: ['\u05ea\u05d9\u05d0\u05d5\u05dd \u05e2\u05dd \u05d4\u05d7\u05e9\u05de\u05dc\u05d0\u05d9 \u05d4\u05de\u05d5\u05e1\u05de\u05da \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc \u05dc\u05e0\u05d9\u05ea\u05d5\u05e7'], fields: [['mot', '\u05de\u05e1\u05e4\u05e8 \u05d4\u05de\u05e0\u05d5\u05e2 \u05d0\u05d5 \u05d4\u05de\u05db\u05d5\u05e0\u05d4 \u05e9\u05e0\u05d5\u05ea\u05e7\u05d5', 't'], ['ele', '\u05e9\u05dd \u05d4\u05d7\u05e9\u05de\u05dc\u05d0\u05d9', 't']] },
  { k: 'eng', t: '\u05e0\u05d9\u05ea\u05d5\u05e7 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4',
    // 24/12/2026: steam, ammonia and hot-oil lines are isolation work (a UK food plant was fined for a steam gasket changed
    // without a lock). Narrow words on purpose: "tap" or "gasket" alone would also catch a sink and a fridge door.
    kw: ['\u05e0\u05d9\u05ea\u05d5\u05e7', '\u05e0\u05e2\u05d9\u05dc\u05d4', '\u05e0\u05e2\u05d9\u05dc\u05ea', '\u05e7\u05d9\u05d8\u05d5\u05e8', '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4', '\u05e9\u05de\u05df \u05d7\u05dd', '\u05e9\u05de\u05df \u05d4\u05d7\u05dd', '\u05e6\u05e0\u05e8\u05ea \u05e9\u05de\u05df', '\u05e6\u05e0\u05e8\u05ea \u05d4\u05e9\u05de\u05df', '\u05d3\u05d5\u05d3 \u05e9\u05de\u05df', '\u05d3\u05d5\u05d3 \u05d4\u05e9\u05de\u05df', '\u05e9\u05de\u05df \u05ea\u05e8\u05de\u05d9', '\u05e7\u05d5 \u05e9\u05de\u05df', '\u05e7\u05d5 \u05d4\u05e9\u05de\u05df', '\u05e7\u05d5\u05d5\u05d9 \u05e9\u05de\u05df', '\u05e7\u05d5\u05d5\u05d9 \u05d4\u05e9\u05de\u05df', '\u05de\u05e9\u05d0\u05d1\u05ea \u05e9\u05de\u05df', '\u05de\u05e9\u05d0\u05d1\u05ea \u05d4\u05e9\u05de\u05df', '\u05d3\u05d5\u05d5\u05d3\u05d9\u05dd', '\u05e7\u05d5 \u05de\u05d9\u05dd \u05d7\u05de\u05d9\u05dd', '\u05e6\u05e0\u05e8\u05ea \u05de\u05d9\u05dd \u05d7\u05de\u05d9\u05dd'],
    items: ['\u05e0\u05d9\u05ea\u05d5\u05e7 \u05d2\u05d6', '\u05e0\u05d9\u05ea\u05d5\u05e7 \u05d0\u05d5\u05d5\u05d9\u05e8 \u05d3\u05d7\u05d5\u05e1', '\u05e0\u05d9\u05ea\u05d5\u05e7 \u05de\u05d9\u05dd', '\u05e6\u05d9\u05d5\u05d3 \u05e0\u05d9\u05d9\u05d3 \u05e0\u05d1\u05d3\u05e7 \u05e2\u05dc \u05d9\u05d3\u05d9 \u05d4\u05e7\u05d1\u05dc\u05df'] },
  { k: 'lft', t: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05e0\u05e4\u05d4', kw: ['\u05d4\u05e0\u05e4\u05d4', '\u05de\u05e0\u05d5\u05e3', '\u05e2\u05d2\u05d5\u05e8\u05df'],
    items: ['\u05e0\u05d9\u05d4\u05d5\u05dc \u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd \u05e2\u05dd \u05db\u05dc \u05d4\u05d2\u05d5\u05e8\u05de\u05d9\u05dd', '\u05d4\u05ea\u05e7\u05d1\u05dc\u05d5 \u05db\u05dc \u05d4\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd (\u05e0\u05e1\u05e4\u05d7)', '\u05d0\u05d6\u05d5\u05e8 \u05d4\u05d4\u05e0\u05e4\u05d4 \u05de\u05d2\u05d5\u05d3\u05e8 \u05d5\u05de\u05e9\u05d5\u05dc\u05d8 \u05e2\u05d3 \u05d4\u05e1\u05d9\u05d5\u05dd'] },
  { k: 'chm', t: '\u05e7\u05e8\u05d1\u05ea \u05db\u05d9\u05de\u05d9\u05e7\u05dc\u05d9\u05dd', kw: ['\u05db\u05d9\u05de\u05d9\u05e7\u05dc', '\u05db\u05d9\u05de\u05d9\u05e7\u05dc\u05d9\u05dd', '\u05de\u05de\u05e1', '\u05d3\u05dc\u05d9\u05e7', '\u05d3\u05dc\u05d9\u05e7\u05d9\u05dd'],
    items: ['\u05d4\u05e2\u05e8\u05db\u05ea \u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd \u05dc\u05e4\u05e0\u05d9 \u05ea\u05d7\u05d9\u05dc\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05d2\u05d9\u05d3\u05d5\u05e8, \u05e9\u05d9\u05dc\u05d5\u05d8 \u05d5\u05d1\u05d9\u05d3\u05d5\u05d3', '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df \u05d0\u05d9\u05e9\u05d9 \u05de\u05ea\u05d0\u05d9\u05dd', '\u05d0\u05de\u05e6\u05e2\u05d9 \u05db\u05d9\u05d1\u05d5\u05d9 \u05d0\u05e9', '\u05d4\u05e8\u05d7\u05e7\u05ea \u05de\u05e4\u05d2\u05e2\u05d9\u05dd'] },
  { k: 'cnf', t: '\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3', kw: ['\u05de\u05d9\u05db\u05dc', '\u05d1\u05d5\u05e8', '\u05d7\u05dc\u05dc', '\u05d1\u05d9\u05d5\u05d1', '\u05e1\u05d9\u05dc\u05d5'],
    items: ['\u05de\u05d5\u05e0\u05d4 \u05d0\u05d7\u05e8\u05d0\u05d9', '\u05d4\u05e2\u05e8\u05db\u05ea \u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd \u05e2\u05dd \u05d4\u05d2\u05d5\u05e8\u05de\u05d9\u05dd \u05d4\u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9\u05d9\u05dd', '\u05d4\u05d3\u05e8\u05db\u05d4', '\u05d4\u05d9\u05ea\u05e8 \u05dc\u05e4\u05e0\u05d9 \u05ea\u05d7\u05d9\u05dc\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05db\u05dc\u05d9\u05dd \u05de\u05d5\u05ea\u05d0\u05de\u05d9\u05dd \u05dc\u05d0\u05d5\u05d5\u05d9\u05e8\u05d4 \u05e0\u05e4\u05d9\u05e6\u05d4', '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df \u05d0\u05d9\u05e9\u05d9', '\u05e6\u05d9\u05d5\u05d3 \u05e2\u05d6\u05e8\u05d4 \u05e8\u05d0\u05e9\u05d5\u05e0\u05d4 \u05d5\u05d7\u05d9\u05dc\u05d5\u05e5'],
    fields: [['o2', '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd: \u05d7\u05de\u05e6\u05df O2 (%)', 'n'], ['lel', '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd: \u05d3\u05dc\u05d9\u05e7\u05d5\u05ea LEL (%)', 'n'], ['h2s', '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd: H2S (ppm)', 'n'], ['co', '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd: CO (ppm)', 'n'],
      ['gat', '\u05e9\u05e2\u05ea \u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d2\u05d6\u05d9\u05dd', 'h'], ['gby', '\u05de\u05d9 \u05d1\u05d3\u05e7 \u05d0\u05ea \u05d4\u05d2\u05d6\u05d9\u05dd', 't'], ['att', '\u05d4\u05e9\u05d5\u05de\u05e8 \u05d1\u05d7\u05d5\u05e5 (\u05e9\u05dd)', 't'], ['rsc', '\u05ea\u05db\u05e0\u05d9\u05ea \u05d4\u05d7\u05d9\u05dc\u05d5\u05e5 (\u05e9\u05d5\u05e8\u05d4)', 't']] },
  { k: 'rof', t: '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dc \u05d2\u05d2\u05d5\u05ea', kw: ['\u05d2\u05d2', '\u05d2\u05d2\u05d5\u05ea'],
    items: ['\u05e9\u05d9\u05dc\u05d5\u05d8', '\u05e7\u05d5 \u05d7\u05d9\u05d9\u05dd \u05ea\u05e7\u05d9\u05df', '\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d1\u05d3', '\u05d4\u05d3\u05e8\u05db\u05d4', '\u05d4\u05e2\u05e8\u05db\u05ea \u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd', '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05e4\u05d9 \u05d4\u05d4\u05e1\u05de\u05db\u05d4 \u05d5\u05ea\u05e7\u05e0\u05d5\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dc \u05d2\u05d2\u05d5\u05ea'] },
];
// Lock-out / tag-out of electrical and energy-isolation work (Michael in the questionnaire 05/11/2026): the points, who
// locked, the zero-energy check, who released and when. The permit is not closed while a lock is open.
export const LOTO = { k: 'loto', t: '\u05e0\u05e2\u05d9\u05dc\u05d4 \u05d5\u05ea\u05d9\u05d5\u05d2', items: ['\u05d1\u05d3\u05d9\u05e7\u05ea \u05d0\u05e4\u05e1 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4 \u05d1\u05d5\u05e6\u05e2\u05d4'],
  fields: [['pts', '\u05e0\u05e7\u05d5\u05d3\u05d5\u05ea \u05d4\u05e0\u05d9\u05ea\u05d5\u05e7 (\u05e8\u05e9\u05d9\u05de\u05d4)', 't'], ['lby', '\u05de\u05d9 \u05e0\u05e2\u05dc', 't'], ['rby', '\u05de\u05d9 \u05e9\u05d7\u05e8\u05e8 \u05d0\u05ea \u05d4\u05e0\u05e2\u05d9\u05dc\u05d4', 't'], ['rat', '\u05e9\u05e2\u05ea \u05d4\u05e9\u05d7\u05e8\u05d5\u05e8', 'h']] };
export const LOTO_KINDS = ['elc', 'eng'];
// The Friday itself (the same on every work of the week): the plant representative on site and his phone.
// 05/11/2026 (Michael: "the first-aider on the form is not relevant"): removed; the representative and his phone stay.
export const WEEK = { k: 'week', t: '\u05d1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', items: [], fields: [['rep', '\u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc \u05d1\u05d0\u05ea\u05e8', 't'], ['rph', '\u05d4\u05e0\u05d9\u05d9\u05d3 \u05e9\u05dc \u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc', 't']] };
// Closing, from the link, after the work: what the form's last box says.
export const CLOSE = { k: 'close', t: '\u05e1\u05d2\u05d9\u05e8\u05d4', items: ['\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4, \u05d4\u05de\u05e7\u05d5\u05dd \u05e0\u05e7\u05d9 \u05d5\u05d1\u05d8\u05d5\u05d7'], fields: [['end', '\u05e9\u05e2\u05ea \u05d4\u05e1\u05d9\u05d5\u05dd', 'h'], ['c30', '\u05d1\u05d3\u05d9\u05e7\u05d4 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd (\u05e9\u05e2\u05d4)', 'h'], ['by', '\u05de\u05d9 \u05e1\u05d2\u05e8', 't']] };
export const BLOCKS = CATS.concat([LOTO, WEEK, CLOSE]);
export const BLK = Object.fromEntries(BLOCKS.map((c) => [c.k, c]));
export const OTHER_L = '\u05d0\u05d7\u05e8';
// The gas thresholds (proposal, 05/11/2026). OFF until Michael approves the numbers (STATUS): until then the values are
// recorded and required, but nothing is red because of them.
// on: Michael approved the thresholds in the questionnaire 05/11/2026 ("\u05d1\u05e6\u05e2: \u05d4\u05e1\u05e4\u05d9\u05dd \u05d4\u05de\u05e7\u05d5\u05d1\u05dc\u05d9\u05dd").
export const GAS_LIMITS = { on: true, o2: [19.5, 23.5], lel: [null, 10], h2s: [null, 10], co: [null, 25] };
export const GAS_KEYS = ['o2', 'lel', 'h2s', 'co', 'gat', 'gby', 'att', 'rsc'];
const NUM_MAX = { o2: 100, lel: 100, h2s: 1000, co: 1000 };
// Kinds whose certificates Michael wants attached (a yellow note when none is, not a block).
export const ATTACH_KINDS = ['hgt', 'cnf', 'lft'];
export const FILE_KINDS = [['cert', '\u05ea\u05e2\u05d5\u05d3\u05d5\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd'], ['insp', '\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d0\u05d5 \u05d1\u05d3\u05d9\u05e7\u05d4'], ['ins', '\u05d1\u05d9\u05d8\u05d5\u05d7'], ['other', '\u05d0\u05d7\u05e8']];
export const MAX_FILE = 4 * 1024 * 1024, MAX_FILES = 6, MAX_FILES_TOTAL = 15 * 1024 * 1024;
export const FILE_BUCKET = 'incidents-photos', FILE_DIR = 'works/';

// A keyword as a word: the start or a non-letter before it, up to three Hebrew prefix letters (vav, bet, lamed,
// he, mem, shin, kaf), any ending after it: "avur" (for) is not "bor" (pit), "be-ritukh" is "ritukh" (welding).
const HE = '\u05d0-\u05ea';
export const kwSource = (c) => '(^|[^' + HE + '])[\u05d5\u05d1\u05dc\u05d4\u05de\u05e9\u05db]{0,3}(' + c.kw.join('|') + ')';
const KW_RE = Object.fromEntries(CATS.map((c) => [c.k, new RegExp(kwSource(c))]));
export function kindsIn(text) { const s = String(text || ''); return CATS.filter((c) => KW_RE[c.k].test(s)).map((c) => c.k); }

// The departments: SITE (the hazard register and the trustees' areas), and maintenance.
export const DEPTS = Array.from(new Set([].concat(SITE.depts || [], Object.values(SITE.areaDept || {}).filter(Boolean))));

// ---- small helpers ----
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function sbH(env, extra) { const k = sbKey(env); return { ...sbHdr(k), ...(extra || {}) }; }
export const dmy = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
export const ilDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// The Friday of this week: today when it is Friday, else the next one (Saturday -> the Friday after).
export function fridayOf(now) { const t = ilDay(now); const w = new Date(t + 'T00:00:00Z').getUTCDay(); return addDays(t, (5 - w + 7) % 7); }
// Text typed by people: no control or direction characters, keyboard characters only (people-text.md).
export const clean = (v, max, multi) => String(v == null ? '' : v)
  .replace(/[\u2013\u2014\u05be]/g, '-').replace(/[\u201c\u201d\u05f4]/g, '"').replace(/[\u2018\u2019\u05f3]/g, "'").replace(/\u2026/g, '...')
  .replace(multi ? /[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g : /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, multi ? '' : ' ')
  .replace(multi ? /[ \t]+/g : /\s+/g, ' ').trim().slice(0, max + 1);
// A contractor's name for matching: no quotes, dots or dashes, no "Ltd" (be'am), one space.
export const ctrKey = (v) => String(v || '').toLowerCase().replace(/["'\u05f3\u05f4\u201c\u201d.]/g, '').replace(/[,()\-_/]/g, ' ').replace(/(^|\s)\u05d1\u05e2\u05de(\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

export function makeWorksToken(env, friday, nowMs) { return makeLinkToken(env, WORKS_PREFIX, friday, WORKS_TTL_DAYS, nowMs); }
export async function readWorksToken(env, tok, nowMs) {
  const t = await readLinkToken(env, WORKS_PREFIX, tok, nowMs);
  if (t.error) return t;
  return /^\d{4}-\d{2}-\d{2}$/.test(t.id) ? t : { error: 'bad' };
}
// 09/12/2026: through /go (functions/go/[kind]/[tok].js): Microsoft drops a mail with a link to /api/...?...
export const worksUrl = (tok) => goUrl(SITE.appUrl, 'works', tok);
export const rowId = (friday, n) => 'wk-' + friday + '-' + n;
// Approval from the mail (Michael 05/11/2026 in the questionnaire: "do it: a mail with approve buttons"): one signed
// link per work, its own prefix, its row id only. Opening it (GET, which mail scanners also do) only shows the work;
// approving or rejecting is a POST from that page. An approval goes through only while the work is pending and has
// no "missing before approval" line (gas test, fire watch), exactly as the app's button.
export const OK_PREFIX = 'works-ok:v1:', OK_TTL_DAYS = 8, S_OK = '\u05e4\u05ea\u05d5\u05d7';
export function makeOkToken(env, id, nowMs) { return makeLinkToken(env, OK_PREFIX, id, OK_TTL_DAYS, nowMs); }
export async function readOkToken(env, tok, nowMs) { const r = await readLinkToken(env, OK_PREFIX, tok, nowMs); return r.error || WK_ID_RE.test(r.id) ? r : { error: 'bad' }; }
export const okUrl = (tok) => goUrl(SITE.appUrl, 'ok', tok);
export const nOf = (id, friday) => { const m = new RegExp('^wk-' + friday + '-(\\d{1,2})$').exec(String(id || '')); return m ? Number(m[1]) : 0; };
export const WK_ID_RE = /^wk-(\d{4}-\d{2}-\d{2})-(\d{1,2})$/;

// ---- the contractor register ----
// '' = fine; otherwise why Michael should look (the same checks as _ptwConIssue in index.html).
export function ctrIssue(name, ctrRows, day) {
  const k = ctrKey(name);
  if (!k) return '\u05dc\u05d0 \u05e0\u05db\u05ea\u05d1 \u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05df';
  const c = (ctrRows || []).find((x) => x && ctrKey(x.n) === k);
  if (!c) return '\u05d4\u05e7\u05d1\u05dc\u05df ' + name + ' \u05dc\u05d0 \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd';
  const w = [];
  if (/^\s*(\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc|\u05de\u05d5\u05e9\u05e2\u05d4|\u05d7\u05e1\u05d5\u05dd)/.test(String(c.s || ''))) w.push('\u05e1\u05d8\u05d8\u05d5\u05e1: ' + c.s);
  const e = String(c.e || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) w.push('\u05d0\u05d9\u05df \u05ea\u05d0\u05e8\u05d9\u05da \u05ea\u05d5\u05e7\u05e3 \u05dc\u05d4\u05e1\u05db\u05dd');
  else if (e < day) w.push('\u05d4\u05d4\u05e1\u05db\u05dd \u05e4\u05d2 \u05d1-' + dmy(e));
  if (c.tr && c.tr !== '\u05d4\u05d5\u05db\u05e9\u05e8') w.push('\u05d4\u05d3\u05e8\u05db\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea: ' + c.tr);
  // 15/11/2026 (Michael in the interview: "do it: contractor insurance", "a red flag, you decide"): the insurance end date
  const ins = String(c.ins || '').slice(0, 10);
  // Michael 15/11/2026: insurance only where the contractor needs it, so no date is not a flag; an expired one is
  if (/^\d{4}-\d{2}-\d{2}$/.test(ins) && ins < day) w.push('\u05d4\u05d1\u05d9\u05d8\u05d5\u05d7 \u05e4\u05d2 \u05d1-' + dmy(ins));
  return w.length ? '\u05d4\u05e7\u05d1\u05dc\u05df ' + c.n + ': ' + w.join(', ') : '';
}

// ---- the plant shutdown: no permit for a contractor who is not approved or a worker who did not sign ----
// 11/12/2026 (Michael in the questionnaire: "do it: only in the shutdown dates (recommended)"; DECISIONS 11/12/2026
// "עצירת מפעל: חסימת היתר"). A contractor's work whose dates touch an event below lacks, before approval: an approved
// contractor (an approved request of the contractor link, or the register without a red flag), the names of his
// workers, and every one of them signed on the contractor instructions (a row of a ctr-<request> talk of that company).
// Outside the dates the register stays a red flag as before. Checked when the list is sent (so maintenance sees it) and
// again, with fresh data, when Michael approves (decideCore): a stored line of this kind never blocks by itself.
export const CTR_GATE_EVENTS = [{ ev: 'stop-2027-01', ds: '2027-01-11', de: '2027-01-31' }];
export const CG_MARK = '\u05e2\u05e6\u05d9\u05e8\u05d4: ';
export const gateEvent = (w) => (w && w.who === 'ctr' ? CTR_GATE_EVENTS.find((g) => String(w.ds || '') <= g.de && String(w.de || w.ds || '') >= g.ds) || null : null);
const nameKey = (s) => String(s || '').replace(/["'\u05f4\u05f3.,()\-_/\\]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const nameSet = (s) => nameKey(s).split(' ').filter(Boolean).sort().join(' ');
export const workerNames = (wkr) => Array.from(new Set(String(wkr || '').split(/[,;&\/\n]|\s\u05d5\s/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)));
// Pure. links = ctr_links; reads = [{talk_id, emp_name}]; ctrRows = the register. [] = fine, else gate lines.
export function ctrGate(w, links, reads, ctrRows) {
  const g = gateEvent(w);
  if (!g) return [];
  const k = ctrKey(w.con), out = [];
  const mine = (links || []).filter((e) => e && ctrKey(e.company) === k && k);
  const ok = mine.some((e) => e.status === 'approved' && String(e.until || e.de || '9999') >= String(w.ds || ''));
  if (!ok && ctrIssue(w.con, ctrRows, w.ds)) out.push(CG_MARK + '\u05d4\u05e7\u05d1\u05dc\u05df ' + (w.con || '') + ' \u05dc\u05d0 \u05de\u05d0\u05d5\u05e9\u05e8. \u05e6\u05e8\u05d9\u05da \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df \u05e9\u05dc\u05dd \u05d5\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05de\u05de\u05d5\u05e0\u05d4.');
  const names = workerNames(w.wkr);
  if (!names.length) { out.push(CG_MARK + '\u05d7\u05e1\u05e8\u05d9\u05dd \u05e9\u05de\u05d5\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df, \u05db\u05d3\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05e9\u05db\u05d5\u05dc\u05dd \u05d7\u05ea\u05de\u05d5 \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.'); return out; }
  // security review 11/12/2026: only the signatures of an approved request count (the company name is typed by the contractor)
  const talks = new Set(mine.filter((e) => e.status === 'approved').map((e) => e.talk).filter(Boolean));
  const signed = new Set((reads || []).filter((r) => talks.has(r.talk_id)).map((r) => nameSet(r.emp_name)));
  const not = names.filter((n) => !signed.has(nameSet(n)));
  if (not.length) out.push(CG_MARK + '\u05dc\u05d0 \u05d7\u05ea\u05de\u05d5 \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: ' + not.slice(0, 10).join(', ') + '. \u05d4\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d5\u05ea\u05dd \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df.');
  return out;
}
// The data ctrGate needs, read only when a work is in an event (null = could not read: said as a gate line).
export async function ctrGateData(env, works) {
  if (!(works || []).some((w) => gateEvent(w))) return { links: [], reads: [], ctr: [] };
  const st = await sbGet(env, 'server_state?select=value&key=eq.ctr_links');
  let links = []; try { const v = st && st[0] && st[0].value; links = Array.isArray(v) ? v : JSON.parse(v || '[]'); } catch (e) { links = []; }
  const keys = new Set(works.filter((w) => gateEvent(w)).map((w) => ctrKey(w.con)));
  const talks = links.filter((e) => e && keys.has(ctrKey(e.company)) && /^ctr-c[0-9a-z]{6,16}$/.test(String(e.talk || ''))).map((e) => e.talk);
  const reads = talks.length ? await sbGet(env, 'toolbox_reads?select=talk_id,emp_name&limit=5000&talk_id=in.(' + talks.slice(0, 80).join(',') + ')') : [];
  const ctr = await sbGet(env, 'ctr?select=n,e,s,tr,ins&limit=500');
  return { links, reads: reads || [], ctr: ctr || [] };
}
export const CG_UNREAD = CG_MARK + '\u05dc\u05d0 \u05e0\u05d1\u05d3\u05e7 \u05de\u05d5\u05dc \u05e8\u05d9\u05e9\u05d5\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05dc\u05e2\u05e6\u05d9\u05e8\u05d4 (\u05ea\u05e7\u05dc\u05d4 \u05d1\u05e7\u05e8\u05d9\u05d0\u05d4). \u05dc\u05e0\u05e1\u05d5\u05ea \u05e9\u05d5\u05d1.';
// 20/12/2026 (dev-20261220125621-yaxb, Michael approved a contractor for hot work in the January shutdown with his own
// conditions): conditions Michael set on a contractor's approval (ctr_links entry .cond, routine-db ctr_cond_ask and his
// tap) go into every work of that contractor while the approval is valid, as the same COND_MARK line as works_cond_ask:
// first in the mail to maintenance, under the description in the PDF, and closing needs the supervisor's "done".
// Pure. Adds, never removes: the work's own conditions stay, a line said twice is kept once (condNorm), up to COND_MAX.
export function condMerge(a, b) {
  const out = [], seen = new Set();
  for (const x of (a || []).concat(b || [])) {
    const s = String(x || '').trim(), k = condNorm(s);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(s);
  }
  return out.slice(0, COND_MAX);
}
// Pure. The conditions of the approved requests of this work's contractor, valid on the work's first day.
export function ctrCondFor(w, links) {
  if (!w || w.who !== 'ctr') return [];
  const k = ctrKey(w.con);
  if (!k) return [];
  const ds = String(w.ds || '');
  return condMerge([], (links || []).filter((e) => e && e.status === 'approved' && ctrKey(e.company) === k && Array.isArray(e.cond)
    && (!e.until || !ds || String(e.until) >= ds)).reduce((a, e) => a.concat(e.cond.map((x) => String(x || '').slice(0, COND_LEN))), []));
}
// Pure. At approval (decideCore): the stored safety with the contractor's conditions valid now merged into its COND_MARK
// line, or null when nothing is new (the line stays as stored). Only the COND_MARK line changes, every other line as is.
export function condFresh(safety, w, links) {
  const lines = String(safety || '').split('\n');
  const at = lines.findIndex((x) => x.indexOf(COND_MARK) === 0);
  const had = at >= 0 ? parseSafety(lines[at]).cond : [];
  const all = condMerge(had, ctrCondFor(w, links));
  if (all.length === had.length) return null;
  const line = COND_MARK + all.map(noSemi).join('; ');
  if (at >= 0) lines[at] = line; else lines.unshift(line);
  return lines.filter(Boolean).join('\n');
}
// The ctr_links list alone (for the conditions of works outside a shutdown). null = could not read.
async function ctrLinksOf(env) {
  const st = await sbGet(env, 'server_state?select=value&key=eq.ctr_links');
  try { const v = st[0] && st[0].value; const l = Array.isArray(v) ? v : JSON.parse(v || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
export const CC_UNREAD = '\u05dc\u05d0 \u05e0\u05d1\u05d3\u05e7\u05d5 \u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05de\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df (\u05ea\u05e7\u05dc\u05d4 \u05d1\u05e7\u05e8\u05d9\u05d0\u05d4)';

// ---- ptw.safety: blocks and marked lines ----
// A block is one line "title: measure; measure; label: value; other: ...". "; " separates, so a measure with a comma
// stays whole; a typed value loses its ";". Then [files] N, the flags, missing-for-approval, notes, rejection.
const noSemi = (s) => String(s || '').replace(/;/g, ',');
function blockLine(c, x) {
  const parts = (x.items || []).map((i) => c.items[i]);
  (c.fields || []).forEach(([fk, fl]) => { if (x[fk]) parts.push(fl + ': ' + noSemi(x[fk])); });
  if (x.other) parts.push(OTHER_L + ': ' + noSemi(x.other));
  return c.t + ': ' + parts.join('; ');
}
// st = {blocks: [keys in order], chk: {key: {items, field..., other}}, files, flags[], gate[], notes[], rej}
export function buildSafety(st) {
  const lines = st.blocks.filter((k) => BLK[k] && st.chk[k]).map((k) => blockLine(BLK[k], st.chk[k]));
  if (st.files) lines.push(FILES_MARK + st.files);
  if (st.flags && st.flags.length) lines.push(CHECK_MARK + st.flags.map(noSemi).join('; '));
  if (st.gate && st.gate.length) lines.push(GATE_MARK + st.gate.map(noSemi).join('; '));
  if (st.notes && st.notes.length) lines.push(NOTE_LINE + st.notes.map(noSemi).join('; '));
  if (st.permit) lines.push(PERMIT_MARK + st.permit);
  if (st.permitc) lines.push(PERMIT_C_MARK + st.permitc);
  if (st.cond && st.cond.length) lines.unshift(COND_MARK + st.cond.map(noSemi).join('; '));
  if (st.rej) lines.unshift(REJ_MARK + st.rej);
  if (st.cld) lines.unshift(CLD_MARK + st.cld);
  if (st.okd) lines.unshift(OKD_MARK + st.okd);
  if (st.okn) lines.unshift(OKN_MARK + st.okn);
  return lines.join('\n');
}
// A measure whose wording changed: a permit saved with the old wording keeps its tick (01/01/2027, the 10 metres of
// hot work, work instruction 200).
const ITEM_WAS = { '\u05d4\u05e8\u05d7\u05e7\u05ea \u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05d3\u05dc\u05d9\u05e7\u05d9\u05dd': '\u05d4\u05e8\u05d7\u05e7\u05ea \u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05d3\u05dc\u05d9\u05e7\u05d9\u05dd \u05dc\u05e8\u05d3\u05d9\u05d5\u05e1 10 \u05de\u05d8\u05e8 \u05d0\u05d5 \u05db\u05d9\u05e1\u05d5\u05d9 \u05d1\u05e9\u05de\u05d9\u05db\u05ea \u05e8\u05d9\u05ea\u05d5\u05da' };
export function parseSafety(safety) {
  const st = { blocks: [], chk: {}, files: 0, flags: [], gate: [], notes: [], rej: '', okn: '', okd: '', cld: '', permit: '', permitc: '', cond: [] };
  const list = (s) => s.split('; ').map((p) => p.trim()).filter(Boolean);
  String(safety || '').split('\n').forEach((line) => {
    if (line.indexOf(PERMIT_MARK) === 0) { st.permit = line.slice(PERMIT_MARK.length); return; }
    if (line.indexOf(PERMIT_C_MARK) === 0) { st.permitc = line.slice(PERMIT_C_MARK.length); return; }
    if (line.indexOf(REJ_MARK) === 0) { st.rej = line.slice(REJ_MARK.length); return; }
    if (line.indexOf(OKN_MARK) === 0) { st.okn = line.slice(OKN_MARK.length); return; }
    if (line.indexOf(COND_MARK) === 0) { st.cond = list(line.slice(COND_MARK.length)); return; }
    if (line.indexOf(OKD_MARK) === 0) { st.okd = line.slice(OKD_MARK.length).trim(); return; }
    if (line.indexOf(CLD_MARK) === 0) { st.cld = line.slice(CLD_MARK.length).trim(); return; }
    if (line.indexOf(CHECK_MARK) === 0) { st.flags = list(line.slice(CHECK_MARK.length)); return; }
    if (line.indexOf(GATE_MARK) === 0) { st.gate = list(line.slice(GATE_MARK.length)); return; }
    if (line.indexOf(NOTE_LINE) === 0) { st.notes = list(line.slice(NOTE_LINE.length)); return; }
    if (line.indexOf(FILES_MARK) === 0) { st.files = Math.min(99, parseInt(line.slice(FILES_MARK.length), 10) || 0); return; }
    const c = BLOCKS.find((x) => line.indexOf(x.t + ': ') === 0 || line === x.t + ':');
    if (!c) return;
    const x = { items: [] };
    list(line.slice(c.t.length + 1)).forEach((p) => {
      const i = c.items.indexOf(ITEM_WAS[p] || p);
      if (i >= 0) { x.items.push(i); return; }
      if (p.indexOf(OTHER_L + ': ') === 0) { x.other = p.slice(OTHER_L.length + 2); return; }
      (c.fields || []).forEach(([fk, fl]) => { if (p.indexOf(fl + ': ') === 0) x[fk] = p.slice(fl.length + 2); });
    });
    st.blocks.push(c.k); st.chk[c.k] = x;
  });
  return st;
}
export const lockOpen = (st) => { const l = st.chk.loto; return !!(l && l.lby && !(l.rby && l.rat)); };
// What the work still lacks before Michael can approve it (gate), what is red (gas out of range, when the thresholds
// are on), what is a yellow note (no attachment for height / confined / lifting; lock-out not filled). Pure.
// w (optional, {wkr, ts, te}): the contradictions of the form itself (03/12/2026, WK-0412-1 went out with "no work alone"
// ticked and one worker, and with no hours): they block the approval too. Without w, as before.
export const workerCount = (wkr) => new Set(String(wkr || '').split(/[,;&\/\n]|\s\u05d5\s/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)).size;
export function assess(st, cats, w) {
  const gate = [], red = [], notes = [];
  if (w) {
    const loneIdx = BLK.rof.items.indexOf('\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d1\u05d3');
    if (st.chk.rof && (st.chk.rof.items || []).indexOf(loneIdx) >= 0 && workerCount(w.wkr) < 2) gate.push('\u05e1\u05d5\u05de\u05df "\u05d7\u05dc \u05d0\u05d9\u05e1\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05ea \u05d9\u05d7\u05d9\u05d3" \u05d0\u05d1\u05dc \u05e8\u05e9\u05d5\u05dd \u05e4\u05d7\u05d5\u05ea \u05de\u05e9\u05e0\u05d9 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd');
    if (!w.ts || !w.te) gate.push('\u05d7\u05e1\u05e8\u05d5\u05ea \u05e9\u05e2\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 (\u05d4\u05ea\u05d7\u05dc\u05d4 \u05d5\u05e1\u05d9\u05d5\u05dd)');
  }
  if (cats.indexOf('hot') >= 0 && !(st.chk.hot && st.chk.hot.fw)) gate.push('\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05de\u05d5\u05ea: \u05d7\u05e1\u05e8 \u05e6\u05d5\u05e4\u05d4 \u05d0\u05e9');
  if (cats.indexOf('cnf') >= 0) {
    const g = st.chk.cnf || {}, miss = GAS_KEYS.filter((k) => !g[k]);
    if (miss.length) gate.push('\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3: \u05d7\u05e1\u05e8\u05d4 \u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd \u05de\u05dc\u05d0\u05d4 (' + miss.map((k) => BLK.cnf.fields.find((f) => f[0] === k)[1].replace(/^\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd: /, '')).join(', ') + ')');
    if (GAS_LIMITS.on) ['o2', 'lel', 'h2s', 'co'].forEach((k) => {
      if (!g[k]) return;
      const v = Number(g[k]), [lo, hi] = GAS_LIMITS[k];
      if ((lo != null && v < lo) || (hi != null && v >= hi)) red.push('\u05d1\u05d3\u05d9\u05e7\u05ea \u05d2\u05d6\u05d9\u05dd \u05de\u05d7\u05d5\u05e5 \u05dc\u05d8\u05d5\u05d5\u05d7: ' + k.toUpperCase() + ' ' + g[k]);
    });
  }
  if (cats.some((k) => LOTO_KINDS.indexOf(k) >= 0)) {
    const l = st.chk.loto || {};
    if (!l.pts || !l.lby) notes.push('\u05e0\u05e2\u05d9\u05dc\u05d4 \u05d5\u05ea\u05d9\u05d5\u05d2: \u05d7\u05e1\u05e8\u05d5\u05ea \u05e0\u05e7\u05d5\u05d3\u05d5\u05ea \u05d4\u05e0\u05d9\u05ea\u05d5\u05e7 \u05d0\u05d5 \u05de\u05d9 \u05e0\u05e2\u05dc');
    if ((l.items || []).indexOf(0) < 0) notes.push('\u05e0\u05e2\u05d9\u05dc\u05d4 \u05d5\u05ea\u05d9\u05d5\u05d2: \u05dc\u05d0 \u05e1\u05d5\u05de\u05df \u05e9\u05d1\u05d5\u05e6\u05e2\u05d4 \u05d1\u05d3\u05d9\u05e7\u05ea \u05d0\u05e4\u05e1 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4');
  }
  if (cats.some((k) => ATTACH_KINDS.indexOf(k) >= 0) && !st.files) notes.push('\u05dc\u05d0 \u05e6\u05d5\u05e8\u05e4\u05d5 \u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd (\u05ea\u05e2\u05d5\u05d3\u05d5\u05ea, \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd)');
  return { gate, red, notes };
}

// ---- a work <-> a ptw row ----
export function rowToWork(r, friday) {
  const st = parseSafety(r.safety);
  const d = String(r.desc || ''), at = d.lastIndexOf(NOTE_MARK);
  const isEmp = r.con === EMP_LABEL;
  const pend = r.s === S_PEND ? assess(st, CATS.filter((c) => st.chk[c.k]).map((c) => c.k), r).gate : [];  // a row saved before a gate existed is checked again now
  pend.forEach((g) => { if (st.gate.indexOf(g) < 0) st.gate.push(g); });
  return { n: nOf(r.id, friday), num: r.num && !/^WK-/.test(r.num) ? r.num : '', ds: r.ds || friday, de: r.de || friday, ts: r.ts || '', te: r.te || '',
    who: isEmp ? 'emp' : 'ctr', con: isEmp ? '' : (r.con || ''), sup: r.sup || '', ph: r.ph || '', wkr: r.wkr || '', dep: r.dep || '', area: r.area || '',
    desc: at >= 0 ? d.slice(0, at) : d, note: at >= 0 ? d.slice(at + NOTE_MARK.length) : '',
    cats: CATS.filter((c) => st.chk[c.k]).map((c) => c.k), st, s: r.s || '', locked: EDITABLE.indexOf(r.s) < 0 };
}
export function workToRow(w, friday) {  // ver: the database trigger moves it (DECISIONS 16/10/2026)
  return { id: rowId(friday, w.n), num: w.num || ('WK-' + friday.slice(8, 10) + friday.slice(5, 7) + '-' + w.n), con: w.who === 'emp' ? EMP_LABEL : w.con,
    sup: w.sup, ph: w.ph, wkr: w.wkr, area: w.area, dep: w.dep, ds: w.ds, de: w.de, ts: w.ts, te: w.te,
    types: w.cats.map((k) => BLK[k].t).join(', '), safety: buildSafety(w.st), desc: w.desc + (w.note ? NOTE_MARK + w.note : ''), s: S_PEND };
}

// ---- reading the forms (strict: a value out of bounds refuses the whole post, naming the work and the field) ----
export const LIM = { num: 20, con: 80, sup: 60, ph: 20, wkr: 300, area: 80, desc: 600, note: 300, other: 120, field: 80, long: 200 };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/, NUM_RE = /^\d{1,4}(\.\d{1,2})?$/, PHONE_RE = /^[0-9+\- ]{6,20}$/;
// One block from a form: prefix = 'chk_<i>_<k>' style names. Returns {x} or {error}.
function readBlock(form, c, i, L) {
  const get = (k) => (form.get(k) == null ? '' : String(form.get(k)));
  const x = { items: [] };
  for (const v of form.getAll('chk_' + i + '_' + c.k).map(String)) {
    if (!/^\d{1,2}$/.test(v) || Number(v) >= c.items.length) return { error: L + '\u05d0\u05de\u05e6\u05e2\u05d9 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05d0 \u05de\u05d5\u05db\u05e8.' };
    if (x.items.indexOf(Number(v)) < 0) x.items.push(Number(v));
  }
  x.items.sort((a, b) => a - b);
  const oth = clean(get('oth_' + i + '_' + c.k), LIM.other); if (oth.length > LIM.other) return { error: L + '\u05d4\u05d8\u05e7\u05e1\u05d8 \u05d0\u05e8\u05d5\u05da \u05de\u05d3\u05d9.' }; if (oth) x.other = oth;
  for (const [fk, fl, kind] of (c.fields || [])) {
    const lim = fk === 'pts' || fk === 'rsc' ? LIM.long : LIM.field;
    const v = clean(get('f_' + i + '_' + c.k + '_' + fk), lim);
    if (v.length > lim) return { error: L + '\u05d4\u05d8\u05e7\u05e1\u05d8 \u05d0\u05e8\u05d5\u05da \u05de\u05d3\u05d9.' };
    if (!v) continue;
    if (kind === 'h' && !TIME_RE.test(v)) return { error: L + fl + ': \u05e9\u05e2\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d4.' };
    if (kind === 'n' && (!NUM_RE.test(v) || Number(v) > NUM_MAX[fk])) return { error: L + fl + ': \u05de\u05e1\u05e4\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.' };
    if (fk === 'rph' && !PHONE_RE.test(v)) return { error: fl + ': \u05de\u05e1\u05e4\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.' };
    x[fk] = v;
  }
  return { x };
}
// 15/11/2026 (Michael in the interview: "do it: a clash in the same area"): hot work and a confined space in the same
// department (the list's own select, so it cannot be spelled two ways) on overlapping days are a red flag on both rows.
// Two rows with no department are compared by the place typed, cleaned. Pure: adds to w.flags and w.st.flags.
export const placeKey = (v) => String(v || '').toLowerCase().replace(/["'\u05f3\u05f4.,()\-_/]/g, ' ').replace(/\s+/g, ' ').trim();
export function clashFlags(rows) {
  const where = (w) => (w.dep ? 'd:' + w.dep : w.area ? 'a:' + placeKey(w.area) : '');
  const hot = rows.filter((w) => w.cats.indexOf('hot') >= 0), cnf = rows.filter((w) => w.cats.indexOf('cnf') >= 0);
  for (const a of hot) for (const b of cnf) {
    if (a === b || !where(a) || where(a) !== where(b) || a.de < b.ds || b.de < a.ds) continue;
    const place = a.dep || a.area;
    const add = (w, other) => { const f = '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05de\u05d4 \u05d5\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3 \u05d1\u05d0\u05d5\u05ea\u05d5 \u05d0\u05d6\u05d5\u05e8 (' + place + ') \u05d1\u05d0\u05d5\u05ea\u05d4 \u05ea\u05e7\u05d5\u05e4\u05d4, \u05e2\u05dd \u05e2\u05d1\u05d5\u05d3\u05d4 "' + String(other.desc || '').slice(0, 40) + '"';
      if (w.flags.indexOf(f) < 0) w.flags.push(f); };
    add(a, b); add(b, a);
  }
  return rows;
}
export function readWorks(form, friday, ctrRows) {
  const get = (k) => (form.get(k) == null ? '' : String(form.get(k)));
  const rows = [];
  const week = readBlock(form, WEEK, 'w', '');
  if (week.error) return week;
  const idx = Array.from(new Set(Array.from(form.keys()).map((k) => (/^desc_(\d{1,3})$/.exec(k) || [])[1]).filter(Boolean))).map(Number).sort((a, b) => a - b);
  if (idx.length > MAX_ROWS) return { error: '\u05d0\u05e4\u05e9\u05e8 \u05e2\u05d3 ' + MAX_ROWS + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d1\u05e8\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea.' };
  for (const i of idx) {
    const L = '\u05e2\u05d1\u05d5\u05d3\u05d4 ' + (rows.length + 1) + ': ';
    const f = {};
    const txt = (k, lim, multi) => { const v = clean(get(k + '_' + i), lim, multi); if (v.length > lim) throw new Error(L + '\u05d4\u05d8\u05e7\u05e1\u05d8 \u05d0\u05e8\u05d5\u05da \u05de\u05d3\u05d9.'); return v; };
    try {
      f.desc = txt('desc', LIM.desc, true);
      f.note = txt('note', LIM.note, true);
      f.num = txt('num', LIM.num); f.con = txt('con', LIM.con); f.sup = txt('sup', LIM.sup); f.ph = txt('ph', LIM.ph);
      f.wkr = txt('wkr', LIM.wkr, true); f.area = txt('area', LIM.area); f.dep = txt('dep', LIM.area);
    } catch (e) { return { error: e.message }; }
    const anything = f.desc || f.con || f.sup || f.wkr || f.area;
    if (!anything) continue;  // an empty row left at the end
    if (!f.desc) return { error: L + '\u05d7\u05e1\u05e8 \u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4.' };
    if (f.num && !/^[A-Za-z0-9\u05d0-\u05ea\-\/ ]+$/.test(f.num)) return { error: L + '\u05de\u05e1\u05e4\u05e8 \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.' };
    if (f.ph && !PHONE_RE.test(f.ph)) return { error: L + '\u05de\u05e1\u05e4\u05e8 \u05d4\u05e0\u05d9\u05d9\u05d3 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.' };
    if (f.dep && DEPTS.indexOf(f.dep) < 0) return { error: L + '\u05de\u05d7\u05dc\u05e7\u05d4 \u05dc\u05d0 \u05de\u05d5\u05db\u05e8\u05ea.' };
    const who = get('who_' + i);
    if (who !== 'emp' && who !== 'ctr') return { error: L + '\u05d7\u05e1\u05e8 \u05de\u05d9 \u05de\u05d1\u05e6\u05e2 (\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05de\u05e4\u05e2\u05dc \u05d0\u05d5 \u05e7\u05d1\u05dc\u05df).' };
    if (who === 'ctr' && !f.con) return { error: L + '\u05d7\u05e1\u05e8 \u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05df.' };
    if (!f.sup) return { error: L + '\u05d7\u05e1\u05e8 \u05e9\u05dd \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d1\u05de\u05e7\u05d5\u05dd.' };
    const ds = get('ds_' + i) || friday, de = get('de_' + i) || ds;
    if (!DATE_RE.test(ds) || !DATE_RE.test(de) || ds < addDays(friday, -6) || de > addDays(friday, 7) || de < ds) return { error: L + '\u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d9\u05dd.' };
    const ts = get('ts_' + i), te = get('te_' + i);
    if ((ts && !TIME_RE.test(ts)) || (te && !TIME_RE.test(te))) return { error: L + '\u05d4\u05e9\u05e2\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d4.' };
    const cats = form.getAll('cat_' + i).map(String);
    if (cats.some((k) => !CATS.find((c) => c.k === k)) || new Set(cats).size !== cats.length) return { error: L + '\u05e1\u05d5\u05d2 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05de\u05d5\u05db\u05e8.' };
    const ordered = CATS.map((c) => c.k).filter((k) => cats.indexOf(k) >= 0);
    const st = { blocks: [], chk: {}, files: 0, flags: [], gate: [], notes: [], rej: '' };
    for (const k of ordered) { const b = readBlock(form, BLK[k], i, L); if (b.error) return b; st.blocks.push(k); st.chk[k] = b.x; }
    if (ordered.some((k) => LOTO_KINDS.indexOf(k) >= 0)) { const b = readBlock(form, LOTO, i, L); if (b.error) return b; st.blocks.push('loto'); st.chk.loto = b.x; }
    // the red flags: a kind the text names and nobody ticked, a kind with no measure, the contractor
    const flags = [];
    const named = kindsIn([f.desc, f.area, f.note].join(' ')).filter((k) => ordered.indexOf(k) < 0);
    if (named.length) flags.push('\u05d1\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d9\u05e9 ' + named.map((k) => BLK[k].t).join(', ') + ', \u05d5\u05dc\u05d0 \u05e1\u05d5\u05de\u05df');
    ordered.forEach((k) => { const x = st.chk[k]; if (!x.items.length && !x.other) flags.push(BLK[k].t + ': \u05dc\u05d0 \u05e1\u05d5\u05de\u05df \u05d0\u05e3 \u05d0\u05de\u05e6\u05e2\u05d9 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea'); });
    if (who === 'ctr') { const ci = ctrIssue(f.con, ctrRows, ds); if (ci) flags.push(ci); }
    st.flags = flags;
    const rid = get('rid_' + i);
    rows.push({ ...f, who, ds, de, ts, te, cats: ordered, st, flags, rid: /^\d{1,2}$/.test(rid) ? Number(rid) : 0 });
  }
  clashFlags(rows);
  const none = get('none') === '1';
  if (rows.length && !(week.x.rep && week.x.rph)) return { error: '\u05d7\u05e1\u05e8\u05d9\u05dd \u05e4\u05e8\u05d8\u05d9 \u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: \u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc \u05d1\u05d0\u05ea\u05e8 \u05d5\u05d4\u05e0\u05d9\u05d9\u05d3 \u05e9\u05dc\u05d5.' };
  return { rows, none, week: week.x };
}
// Which number each work gets: its own when it is an open row of this week, the next free one otherwise.
// Locked rows (Michael approved) are not touched; open rows that were removed from the list are cancelled.
export function planWrite(works, existing, friday) {
  const byN = {}; (existing || []).forEach((r) => { const n = nOf(r.id, friday); if (n) byN[n] = r; });
  const used = new Set(Object.keys(byN).map(Number)), keep = new Set(), out = [], skipped = [];
  let next = 1;
  const free = () => { while (used.has(next) || keep.has(next)) next++; return next; };
  for (const w of works) {
    const ex = w.rid && byN[w.rid];
    if (ex && EDITABLE.indexOf(ex.s) < 0) { skipped.push(w.rid); keep.add(w.rid); continue; }
    const n = ex && !keep.has(w.rid) ? w.rid : free();
    if (n > MAX_N) return { error: '\u05d9\u05d5\u05ea\u05e8 \u05de\u05d3\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05e9\u05d1\u05d5\u05e2.' };
    keep.add(n); out.push({ ...w, n, isNew: !ex || n !== w.rid, prev: ex && n === w.rid ? ex : null });
  }
  // a row approved or closed is never cancelled from the list
  const cancel = Object.keys(byN).map(Number).filter((n) => !keep.has(n) && EDITABLE.indexOf(byN[n].s) >= 0).map((n) => byN[n].id);
  return { write: out, cancel, skipped };
}

// ---- the WhatsApp texts ----
const kb = (s) => clean(s, 400);
export function submitText(friday, works, again) {
  const head = '\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday);
  if (!works.length) return head + ': \u05de\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e0\u05de\u05e1\u05e8 \u05e9\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea.';
  const cnt = CATS.map((c) => [c.t, works.filter((w) => w.cats.indexOf(c.k) >= 0).length]).filter((x) => x[1]);
  const lines = [head + (again ? ' \u05e2\u05d5\u05d3\u05db\u05e0\u05d4' : ' \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4') + ': ' + works.length + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea' + (cnt.length ? ' (' + cnt.map((x) => x[0] + ' ' + x[1]).join(', ') + ').' : '.')];
  const red = works.filter((w) => w.st.flags.length || w.st.gate.length);
  if (red.length) {
    lines.push('\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4:');
    red.slice(0, 5).forEach((w) => lines.push('- ' + kb(w.desc).slice(0, 50) + ' - ' + kb(w.st.flags.concat(w.st.gate).join('; ')).slice(0, 160)));
    if (red.length > 5) lines.push('\u05d5\u05e2\u05d5\u05d3 ' + (red.length - 5) + '.');
  } else lines.push('\u05d0\u05d9\u05df \u05d3\u05d2\u05dc\u05d9\u05dd \u05d0\u05d3\u05d5\u05de\u05d9\u05dd.');
  const yel = works.filter((w) => w.st.notes.length).length;
  if (yel) lines.push('\u05d4\u05e2\u05e8\u05d5\u05ea (\u05dc\u05d0 \u05d7\u05d5\u05e1\u05dd): \u05d1-' + yel + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea, \u05dc\u05de\u05e9\u05dc \u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05e9\u05dc\u05d0 \u05e6\u05d5\u05e8\u05e4\u05d5.');
  lines.push('\u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d1\u05de\u05e1\u05da \u05d4\u05d9\u05ea\u05e8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' + SITE.appUrl + '/#ptw');
  return lines.join('\n').slice(0, 900);
}
export const remindText = (friday) => '\u05e2\u05d3 \u05e2\u05db\u05e9\u05d9\u05d5 \u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday)
  + ' \u05de\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4. \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc\u05d9\u05d4\u05dd \u05d1\u05d9\u05d5\u05dd \u05e8\u05d1\u05d9\u05e2\u05d9. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d4\u05d6\u05db\u05d9\u05e8 \u05dc\u05d4\u05dd, \u05d0\u05d5 \u05dc\u05d4\u05e2\u05ea\u05d9\u05e7 \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05de\u05d7\u05d3\u05e9 \u05d1\u05de\u05e1\u05da \u05d4\u05d9\u05ea\u05e8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' + SITE.appUrl + '/#ptw';
// 25/12/2026 (integration matrix, gap 13): a permit still open after its end day. worksTick below says it once, on the
// Sunday after, and only for the permits of last Friday's list (wk-<friday>-*). A permit made in the app, or one of an
// older Friday that nobody closed, was never said again. This is the count for the daily 07:00 update (wa-morning.js),
// over every permit: open = any state outside NOT_APPROVED (so "in work" too), and the end day (the start day when it has
// none) is before today. A count and the age of the oldest; no contractor and no description (the read does not ask).
// Pure; rows null (not read) or nothing past its day = null, and no line.
// 25/12/2026 (review of the gaps PR): open = the two states the app gives an open permit, "open" and "in work" (as
// wa-topics/ops.md says), trimmed; any other text is not counted. A day that is no day is left out. One day is said in
// words (daysHe; the morning update uses it too).
export const S_WORK = '\u05d1\u05d1\u05d9\u05e6\u05d5\u05e2', PTW_OPEN = [S_OK, S_WORK];
export const daysHe = (n) => (n === 1 ? '\u05d9\u05d5\u05dd \u05d0\u05d7\u05d3' : n === 2 ? '\u05d9\u05d5\u05de\u05d9\u05d9\u05dd' : n + ' \u05d9\u05de\u05d9\u05dd');
export const PTW_OVERDUE_Q = 'ptw?select=id,ds,de,s&s=not.in.(' + NOT_APPROVED.map(encodeURIComponent).join(',') + ')&limit=500';
export function ptwOverdue(rows, today) {
  if (!Array.isArray(rows)) return null;
  const days = rows.filter((r) => r && r.id != null && PTW_OPEN.indexOf(String(r.s || '').trim()) >= 0)
    .map((r) => String(r.de || r.ds || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + 'T00:00:00Z')) && d < today);
  if (!days.length) return null;
  const since = days.slice().sort()[0];
  return { n: days.length, since, oldest: Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(since + 'T00:00:00Z')) / 86400000) };
}
const agoHe = (n) => (n === 1 ? '\u05d0\u05ea\u05de\u05d5\u05dc' : '\u05dc\u05e4\u05e0\u05d9 ' + daysHe(n));
export const ptwOverdueLine = (o) => (!o || !o.n ? '' : o.n === 1 ? '\u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d5 \u05e2\u05d1\u05e8 ' + agoHe(o.oldest) + '.'
  : '\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d4\u05dd \u05e2\u05d1\u05e8: ' + o.n + '. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: ' + agoHe(o.oldest) + '.');
// url (06/12/2026, Michael: the Sunday link opened the app, where nothing closes): the signed link of that Friday's week,
// WORKS_TTL_DAYS counted from that Friday (covers Sunday to the next Friday); no token (no secret) = the app screen as before.
export function openText(friday, rows, url) {
  const lines = ['\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ' \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05e1\u05d2\u05e8\u05d5: ' + rows.length + '.'];
  rows.slice(0, 5).forEach((r) => { const w = rowToWork(r, friday); lines.push('- ' + kb(w.desc).slice(0, 60) + (lockOpen(w.st) ? ' (\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e2\u05d5\u05d3 \u05e4\u05ea\u05d5\u05d7\u05d4)' : '')); });
  if (rows.length > 5) lines.push('\u05d5\u05e2\u05d5\u05d3 ' + (rows.length - 5) + '.');
  if (url) lines.push('\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8\u05d9\u05dd (\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05d0\u05d7\u05e8\u05d0\u05d9): ' + url);
  else lines.push('\u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05e1\u05d5\u05d2\u05e8 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 ("\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8"). \u05d4\u05de\u05e1\u05da: ' + SITE.appUrl + '/#ptw');
  return lines.join('\n').slice(0, 900);
}

async function stateGet(env, key) {
  const r = await fetch(SB + '/rest/v1/server_state?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: sbH(env) });
  if (!r.ok) throw new Error('state ' + r.status);
  const rows = await r.json();
  return rows && rows[0] ? rows[0].value : null;
}
// cas-ok below: whole values. The once-a-week marks (works_*_last) are written by the clock only, and works_mail_last is
// claimed with its own compare-and-swap (claimWeek). works_sub is read before it is written: two submits in the same
// second can both notify Michael (two messages, nothing lost); accepted, the rows themselves are saved in ptw.
async function stateSet(env, key, value) {
  const r = await fetch(SB + '/rest/v1/server_state?on_conflict=key', { method: 'POST', /* cas-ok: whole values, see above */ headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify([{ key, value, updated_at: new Date().toISOString() }]), signal: tmo(8000) });
  if (!r.ok) throw new Error('state ' + r.status);
}
const parseJson = (v) => { try { const o = JSON.parse(v || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
// Pure (retro 08/11/2026): a send kept for Sunday (weekend quiet, wa.held) is not "Michael was told". It is noted as
// held_at, never notified_at; the gap between two sends counts from either, so resubmits within NOTIFY_GAP_MIN do not pile up held lines (after the gap a resubmit is held again: held_at moves, and a line is added only when its text differs, weekendAdd keeps the same text once; retro 10/11/2026).
// sendToOwner answers ok:true also when nothing went out now (held for Sunday, or a duplicate): only this is "told".
export function waTold(wa) { return !!(wa && wa.ok && !wa.held && !wa.duplicate); }
export function subNoteSend(sub, wa, nowIso) {
  if (wa && wa.ok && wa.held) sub.held_at = nowIso;
  else if (wa && wa.ok) sub.notified_at = nowIso;
  return sub;
}
export function subDue(prev, friday, nowMs) {
  if (!prev || prev.friday !== friday) return true;
  const last = Math.max(Date.parse(prev.notified_at || '') || 0, Date.parse(prev.held_at || '') || 0);
  return !last || nowMs - last >= NOTIFY_GAP_MIN * 60000;
}
async function waOwner(env, text, ref, nowMs) {
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { ok: false, error: 'whatsapp not configured' };
  const to = await ownerWa(env, SB);
  if (!to) return { ok: false, error: 'no owner number' };
  const r = await sendToOwner(env, to, text, { kind: 'works', ref, windowOpen: await ownerWindowOpen(env, SB, nowMs) });
  if (r.ok && !r.held) await noteLastOut(env, SB, text, ref);
  return r;
}

// ---- the page ----
function headers(nonce) {
  return { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; " + (nonce ? "script-src 'nonce-" + nonce + "'; " : '') + "form-action 'self'; base-uri 'none'; frame-ancestors 'none'" };
}
const CSS = 'body{font-family:Arial,Heebo,sans-serif;background:#f5f7fa;margin:0;padding:10px;color:#1f2937}'
  + '.box{background:#fff;border-radius:12px;max-width:640px;margin:0 auto;box-shadow:0 4px 20px rgba(0,0,0,.08);overflow:hidden}'
  + '.hd{color:#fff;padding:14px 16px;font-size:18px;font-weight:700}.in{padding:14px 16px;font-size:16px;line-height:1.6}'
  + '.w{border:1px solid #d1d5db;border-radius:10px;padding:10px;margin:0 0 14px;background:#fafafa}.w.lk{background:#ecfdf5}'
  + 'label{display:block;font-size:14px;font-weight:700;margin:8px 0 2px}input[type=text],input[type=tel],input[type=date],input[type=time],input[type=file],select,textarea{width:100%;box-sizing:border-box;padding:9px;font-size:16px;border:1px solid #9ca3af;border-radius:8px;background:#fff}'
  + 'textarea{min-height:64px}.two{display:flex;gap:8px}.two>div{flex:1}.ck{display:flex;gap:8px;align-items:flex-start;font-weight:400;margin:6px 0}.ck input{width:22px;height:22px;flex:none}'
  + '.cat{border-top:1px dashed #d1d5db;margin-top:6px;padding-top:4px}.ms{margin:0 30px 6px 0;display:none}.ms.on{display:block}.sec{border-top:2px solid #d1d5db;margin-top:10px;padding-top:6px}'
  + '.btn{display:block;width:100%;padding:12px;border:0;border-radius:10px;font-size:17px;font-weight:700;margin:8px 0}.p{background:#1e3a8a;color:#fff}.s{background:#e5e7eb;color:#111}.d{background:#fee2e2;color:#991b1b}.g{background:#15803d;color:#fff}'
  + '.red{color:#b91c1c;font-weight:700}.yel{color:#92400e}.ft{padding:10px 16px;background:#f9fafb;font-size:11px;color:#9ca3af}';
export function page(title, inner, tone, status, nonce, script) {
  const color = tone === 'ok' ? '#15803d' : tone === 'err' ? '#cc1f1f' : '#1e3a8a';
  const html = '<!doctype html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex, nofollow"><title>' + esc(title) + '</title><style>' + CSS + '</style></head><body><div class="box">'
    + '<div class="hd" style="background:' + color + '">' + esc(title) + '</div><div class="in">' + inner + '</div>'
    + '<div class="ft">' + esc(SITE.company) + ' - \u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea</div></div>' + (script && nonce ? '<script nonce="' + nonce + '">' + script + '</script>' : '') + '</body></html>';
  return new Response(html, { status: status || 200, headers: headers(nonce) });
}
const errPage = (msg, status) => page('\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05e4\u05ea\u05d5\u05d7', '<p>' + esc(msg) + '</p>', 'err', status || 400);
const newNonce = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');

// One block's inputs (measures, typed fields, other). form = the id of the form the inputs belong to ('' = the list).
function blockHtml(i, c, x, dis, opts) {
  const o = opts || {};
  let h = '';
  c.items.forEach((it, j) => { h += '<label class="ck"><input type="checkbox" name="chk_' + i + '_' + c.k + '" value="' + j + '"' + ((x.items || []).indexOf(j) >= 0 ? ' checked' : '') + dis + '> ' + esc(it) + '</label>'; });
  (c.fields || []).forEach(([fk, fl, kind]) => {
    const type = kind === 'h' ? 'time' : 'text', mode = kind === 'n' ? ' inputmode="decimal"' : '';
    h += '<label>' + esc(fl) + '</label><input type="' + type + '"' + mode + ' name="f_' + i + '_' + c.k + '_' + fk + '" maxlength="' + (fk === 'pts' || fk === 'rsc' ? LIM.long : LIM.field) + '" value="' + esc(x[fk] || '') + '"' + dis + '>';
  });
  if (!o.noOther) h += '<label>' + OTHER_L + '</label><input type="text" name="oth_' + i + '_' + c.k + '" maxlength="' + LIM.other + '" value="' + esc(x.other || '') + '"' + dis + '>';
  return h;
}
const linesHtml = (st) => (st.flags.length ? '<p class="red">\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4: ' + esc(st.flags.join('; ')) + '</p>' : '')
  + (st.gate.length ? '<p class="red">\u05d7\u05e1\u05e8 \u05dc\u05e4\u05e0\u05d9 \u05d0\u05d9\u05e9\u05d5\u05e8: ' + esc(st.gate.join('; ')) + '</p>' : '')
  + (st.notes.length ? '<p class="yel">\u05d4\u05e2\u05e8\u05d4: ' + esc(st.notes.join('; ')) + '</p>' : '');
function rowHtml(i, w, friday, canEdit) {
  const v = (k) => esc(w ? w[k] : '');
  const lk = !canEdit || (w && w.locked);
  const dis = lk ? ' disabled' : '';
  const st = w ? w.st : { chk: {}, flags: [], gate: [], notes: [], files: 0 };
  let h = '<div class="w' + (w && w.locked ? ' lk' : '') + '" data-i="' + i + '">';
  h += '<div style="font-weight:700">\u05e2\u05d1\u05d5\u05d3\u05d4 <span class="no">' + (i + 1) + '</span>' + (w && w.s === S_CLOSED ? ' - \u05e0\u05e1\u05d2\u05e8\u05d4' : w && w.locked ? ' - \u05d0\u05d5\u05e9\u05e8\u05d4' : '') + '</div>';
  if (w && st.rej) h += '<p class="red">\u05e0\u05d3\u05d7\u05ea\u05d4: ' + esc(st.rej) + '. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05ea\u05e7\u05df \u05d5\u05dc\u05e9\u05dc\u05d5\u05d7 \u05e9\u05d5\u05d1.</p>';
  if (w && st.okn) h += '<p><b>\u05d4\u05e2\u05e8\u05d5\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4: </b>' + esc(st.okn) + '</p>';
  if (w) h += linesHtml(st);
  if (!lk) h += '<input type="hidden" name="rid_' + i + '" value="' + (w ? w.n : '') + '">';
  h += '<label>\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 *</label><textarea name="desc_' + i + '" maxlength="' + LIM.desc + '" class="kw"' + dis + '>' + v('desc') + '</textarea>';
  h += '<div class="two"><div><label>\u05de\u05d7\u05dc\u05e7\u05d4</label><select name="dep_' + i + '"' + dis + '><option value="">-</option>'
    + DEPTS.map((d) => '<option' + (w && w.dep === d ? ' selected' : '') + '>' + esc(d) + '</option>').join('') + '</select></div>'
    + '<div><label>\u05de\u05e7\u05d5\u05dd \u05de\u05d3\u05d5\u05d9\u05e7</label><input type="text" name="area_' + i + '" maxlength="' + LIM.area + '" class="kw" value="' + v('area') + '"' + dis + '></div></div>';
  const who = w ? w.who : '';
  h += '<label>\u05de\u05d9 \u05de\u05d1\u05e6\u05e2 *</label><div class="two"><label class="ck"><input type="radio" name="who_' + i + '" value="ctr"' + (who === 'ctr' ? ' checked' : '') + dis + '> \u05e7\u05d1\u05dc\u05df</label>'
    + '<label class="ck"><input type="radio" name="who_' + i + '" value="emp"' + (who === 'emp' ? ' checked' : '') + dis + '> \u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05de\u05e4\u05e2\u05dc</label></div>';
  h += '<label>\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05df</label><input type="text" name="con_' + i + '" list="ctrl" maxlength="' + LIM.con + '" value="' + v('con') + '"' + dis + '>';
  h += '<div class="two"><div><label>\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d1\u05de\u05e7\u05d5\u05dd *</label><input type="text" name="sup_' + i + '" maxlength="' + LIM.sup + '" value="' + v('sup') + '"' + dis + '></div>'
    + '<div><label>\u05e0\u05d9\u05d9\u05d3 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9</label><input type="tel" name="ph_' + i + '" maxlength="' + LIM.ph + '" value="' + v('ph') + '"' + dis + '></div></div>';
  h += '<label>\u05e9\u05de\u05d5\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd</label><input type="text" name="wkr_' + i + '" maxlength="' + LIM.wkr + '" value="' + v('wkr') + '"' + dis + '>';
  h += '<div class="two"><div><label>\u05de\u05ea\u05d0\u05e8\u05d9\u05da</label><input type="date" name="ds_' + i + '" value="' + esc((w && w.ds) || friday) + '"' + dis + '></div>'
    + '<div><label>\u05e2\u05d3 \u05ea\u05d0\u05e8\u05d9\u05da</label><input type="date" name="de_' + i + '" value="' + esc((w && w.de) || friday) + '"' + dis + '></div></div>';
  h += '<div class="two"><div><label>\u05de\u05e9\u05e2\u05d4</label><input type="time" name="ts_' + i + '" value="' + v('ts') + '"' + dis + '></div>'
    + '<div><label>\u05e2\u05d3 \u05e9\u05e2\u05d4</label><input type="time" name="te_' + i + '" value="' + v('te') + '"' + dis + '></div></div>';
  h += '<label>\u05de\u05e1\u05e4\u05e8 \u05d4\u05e8\u05e9\u05d0\u05d4 (\u05d0\u05dd \u05d9\u05e9)</label><input type="text" name="num_' + i + '" maxlength="' + LIM.num + '" value="' + v('num') + '"' + dis + '>';
  h += '<label>\u05e1\u05d5\u05d2 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d5\u05d0\u05de\u05e6\u05e2\u05d9 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea</label>';
  CATS.forEach((c) => {
    const on = !!(w && w.cats.indexOf(c.k) >= 0);
    h += '<div class="cat"><label class="ck"><input type="checkbox" class="cat-k" name="cat_' + i + '" value="' + c.k + '"' + (on ? ' checked' : '') + dis + '> ' + esc(c.t) + '</label>';
    h += '<div class="ms' + (on ? ' on' : '') + '">' + blockHtml(i, c, st.chk[c.k] || {}, dis) + '</div></div>';
  });
  const lotoOn = !!(w && w.cats.some((k) => LOTO_KINDS.indexOf(k) >= 0));
  h += '<div class="cat loto ms' + (lotoOn ? ' on' : '') + '"><b>' + esc(LOTO.t) + '</b>' + blockHtml(i, LOTO, st.chk.loto || {}, dis, { noOther: true }) + '</div>';
  h += '<label>\u05d4\u05e2\u05e8\u05d5\u05ea</label><textarea name="note_' + i + '" maxlength="' + LIM.note + '" class="kw"' + dis + '>' + v('note') + '</textarea>';
  if (!lk) h += '<button type="button" class="btn d rm">\u05d4\u05e1\u05e8 \u05d0\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4</button>';
  return h + '</div>';
}
// After the list is saved: attachments (any open work), closing (an approved work). Their inputs sit in the work's
// box but belong to small forms outside the list (the form attribute), so one page holds them all.
function afterHtml(w, tok) {
  if (!w || w.s === S_CLOSED || w.s === S_CANCEL) return '';
  const fid = 'fu' + w.n, cid = 'fc' + w.n;
  let h = '<div class="sec"><b>\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05de\u05e6\u05d5\u05e8\u05e4\u05d9\u05dd</b> (\u05ea\u05e2\u05d5\u05d3\u05d5\u05ea, \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd, \u05d1\u05d9\u05d8\u05d5\u05d7): ' + (w.st.files ? w.st.files + ' \u05e7\u05d1\u05e6\u05d9\u05dd' : '\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e6\u05d5\u05e8\u05e4\u05d5') + '.'
    + '<div class="two"><div><select name="kind" form="' + fid + '">' + FILE_KINDS.map((x) => '<option value="' + x[0] + '">' + esc(x[1]) + '</option>').join('') + '</select></div>'
    + '<div><input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required form="' + fid + '"></div></div>'
    + '<button type="submit" class="btn s" form="' + fid + '">\u05e6\u05d9\u05e8\u05d5\u05e3 \u05d4\u05e7\u05d5\u05d1\u05e5</button><div style="font-size:12px;color:#6b7280">PDF, JPG \u05d0\u05d5 PNG, \u05e2\u05d3 4MB \u05dc\u05e7\u05d5\u05d1\u05e5, \u05e2\u05d3 ' + MAX_FILES + ' \u05e7\u05d1\u05e6\u05d9\u05dd \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4.</div></div>';
  if (NOT_APPROVED.indexOf(w.s) < 0) {
    const hot = w.cats.indexOf('hot') >= 0, lo = w.st.chk.loto;
    if (w.st.permit) h += '<p>\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4 \u05e0\u05e9\u05dc\u05d7\u05d4 \u05d1\u05de\u05d9\u05d9\u05dc \u05d5\u05ea\u05d5\u05d9\u05e7\u05d4 \u05d0\u05e6\u05dc \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.</p>';
    h += '<div class="sec"><b>\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8</b> (\u05d1\u05e1\u05d5\u05e3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4, \u05e2\u05dc \u05d9\u05d3\u05d9 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9)';
    h += '<label class="ck"><input type="checkbox" name="done" value="1" form="' + cid + '"> ' + esc(CLOSE.items[0]) + '</label>';
    h += '<div class="two"><div><label>\u05e9\u05e2\u05ea \u05d4\u05e1\u05d9\u05d5\u05dd *</label><input type="time" name="end" form="' + cid + '"></div>'
      + (hot ? '<div><label>\u05d1\u05d3\u05d9\u05e7\u05d4 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd *</label><input type="time" name="c30" form="' + cid + '"></div>' : '') + '</div>';
    if (w.st.cond && w.st.cond.length) h += '<p class="red"><b>' + esc(COND_TITLE) + ':</b></p><ol>' + w.st.cond.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>'
      + '<label class="ck"><input type="checkbox" name="cond" value="1" form="' + cid + '"> \u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05e7\u05d1\u05e2 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d5\u05e6\u05e2\u05d5</label>';
    h += '<label>\u05de\u05d9 \u05e1\u05d5\u05d2\u05e8 *</label><input type="text" name="by" maxlength="' + LIM.field + '" form="' + cid + '">';
    if (lo && lo.lby && !(lo.rby && lo.rat)) h += '<p class="red">\u05d4\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e9\u05dc ' + esc(lo.lby) + ' \u05e2\u05d5\u05d3 \u05e4\u05ea\u05d5\u05d7\u05d4. \u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e1\u05d2\u05d5\u05e8 \u05dc\u05e4\u05e0\u05d9 \u05e9\u05d7\u05e8\u05d5\u05e8:</p>'
      + '<div class="two"><div><label>\u05de\u05d9 \u05e9\u05d7\u05e8\u05e8 \u05d0\u05ea \u05d4\u05e0\u05e2\u05d9\u05dc\u05d4</label><input type="text" name="rby" maxlength="' + LIM.field + '" form="' + cid + '"></div>'
      + '<div><label>\u05e9\u05e2\u05ea \u05d4\u05e9\u05d7\u05e8\u05d5\u05e8</label><input type="time" name="rat" form="' + cid + '"></div></div>';
    h += '<button type="submit" class="btn g" form="' + cid + '">\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8</button></div>';
  }
  return h;
}
function afterForms(w, tok) {
  if (!w || w.s === S_CLOSED || w.s === S_CANCEL) return '';
  return '<form id="fu' + w.n + '" method="post" action="/api/works" enctype="multipart/form-data"><input type="hidden" name="op" value="file"><input type="hidden" name="k" value="' + esc(tok) + '"><input type="hidden" name="n" value="' + w.n + '"></form>'
    + (NOT_APPROVED.indexOf(w.s) < 0 ? '<form id="fc' + w.n + '" method="post" action="/api/works"><input type="hidden" name="op" value="close"><input type="hidden" name="k" value="' + esc(tok) + '"><input type="hidden" name="n" value="' + w.n + '"></form>' : '');
}
// The page script: add / remove a work (a copy of the empty template row, renumbered), open a kind's measures when
// ticked (and lock-out / tag-out with electrical or energy isolation), tick a kind when its word is typed (once: a kind
// the coordinator unticked stays unticked).
const pageScript = (kw) => `(function(){
var KW=${JSON.stringify(kw)},RE={},LK=${JSON.stringify(LOTO_KINDS)};for(var k in KW)RE[k]=new RegExp(KW[k]);
var L=document.getElementById('ls'),T=document.getElementById('tpl');if(!L)return;var n=+L.getAttribute('data-n'),MAX=${MAX_ROWS};
function nums(){var a=L.querySelectorAll('.w .no');for(var i=0;i<a.length;i++)a[i].textContent=i+1;}
function loto(w){var on=false;Array.prototype.forEach.call(w.querySelectorAll('.cat-k'),function(c){if(c.checked&&LK.indexOf(c.value)>=0)on=true;});var b=w.querySelector('.loto');if(b)b.className='cat loto ms'+(on?' on':'');}
function wire(w){
  var rm=w.querySelector('.rm');if(rm)rm.addEventListener('click',function(){w.parentNode.removeChild(w);nums();});
  Array.prototype.forEach.call(w.querySelectorAll('.cat-k'),function(c){c.addEventListener('change',function(){c.parentNode.nextSibling.className='ms'+(c.checked?' on':'');c.setAttribute('data-u','1');loto(w);});});
  Array.prototype.forEach.call(w.querySelectorAll('.kw'),function(t){t.addEventListener('input',function(){
    var s='';Array.prototype.forEach.call(w.querySelectorAll('.kw'),function(x){s+=' '+x.value;});
    Array.prototype.forEach.call(w.querySelectorAll('.cat-k'),function(c){if(!c.checked&&!c.getAttribute('data-u')&&RE[c.value].test(s)){c.checked=true;c.parentNode.nextSibling.className='ms on';}});
    loto(w);
  });});
}
Array.prototype.forEach.call(L.querySelectorAll('.w'),wire);
var add=document.getElementById('add');if(add)add.addEventListener('click',function(){
  if(L.querySelectorAll('.w').length>=MAX)return;
  var d=document.createElement('div');d.innerHTML=T.innerHTML.replace(/__I__/g,String(n++));var w=d.firstChild;L.appendChild(w);wire(w);nums();w.scrollIntoView();
});
var f=document.getElementById('f');if(f)f.addEventListener('submit',function(){var b=document.getElementById('go');b.disabled=true;b.textContent='\u05e9\u05d5\u05dc\u05d7...';});
})();`;
async function sbGet(env, path) {
  const r = await fetch(SB + '/rest/v1/' + path, { headers: sbH(env) });
  if (!r.ok) throw new Error('read ' + r.status);
  return r.json();
}
export const WEEK_COLS = 'id,num,con,sup,ph,wkr,area,dep,ds,de,ts,te,types,safety,desc,s';
const weekRows = (env, friday) => sbGet(env, 'ptw?id=like.' + encodeURIComponent('wk-' + friday + '-*') + '&select=' + WEEK_COLS + '&order=id.asc&limit=100');
const ctrRowsOf = (env) => sbGet(env, 'ctr?select=n,e,s,tr,ins&limit=500');
// Can the list itself still be changed: until the Friday (Israel); attachments and closing until the token runs out.
const listOpen = (friday, nowMs) => ilDay(new Date(nowMs)) <= friday;

async function showPage(env, tok, nowMs) {
  const t = await readWorksToken(env, tok, nowMs);
  if (t.error === 'expired') return errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 403);
  if (t.error) return errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.', 403);
  const friday = t.id, canEdit = listOpen(friday, nowMs);
  const [rows, ctr] = await Promise.all([weekRows(env, friday), canEdit ? ctrRowsOf(env).catch(() => []) : Promise.resolve([])]);
  const works = rows.filter((r) => r.s !== S_CANCEL).map((r) => rowToWork(r, friday)).filter((w) => w.n).sort((a, b) => a.n - b.n);
  if (!canEdit && !works.length) return errPage('\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ' \u05db\u05d1\u05e8 \u05e2\u05d1\u05e8, \u05d5\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05e9\u05dc\u05d5 \u05e0\u05e1\u05d2\u05e8\u05d4.', 410);
  const nonce = newNonce();
  const wk = (works.find((w) => w.st.chk.week) || { st: { chk: {} } }).st.chk.week || {};
  let h = canEdit
    ? '<p>\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05de\u05ea\u05d5\u05db\u05e0\u05e0\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 <b>' + dmy(friday) + '</b>. \u05dc\u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4: \u05de\u05d4, \u05d0\u05d9\u05e4\u05d4, \u05de\u05d9 \u05de\u05d1\u05e6\u05e2 \u05d5\u05de\u05d9 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9, \u05d5\u05e1\u05d5\u05d2 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dd \u05d0\u05de\u05e6\u05e2\u05d9 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea. \u05d1\u05e1\u05d5\u05e3 \u05dc\u05d5\u05d7\u05e6\u05d9\u05dd "\u05e9\u05dc\u05d9\u05d7\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8".</p>'
    : '<p>\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ' \u05e2\u05d1\u05e8, \u05d5\u05d0\u05ea \u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05db\u05d1\u05e8 \u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05e0\u05d5\u05ea. \u05db\u05d0\u05df \u05de\u05e6\u05e8\u05e4\u05d9\u05dd \u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05d5\u05e1\u05d5\u05d2\u05e8\u05d9\u05dd \u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8\u05d9\u05dd.</p>';
  if (canEdit && works.length) h += '<p style="background:#eff6ff;border-radius:8px;padding:8px">\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05ea\u05e7\u05df \u05d5\u05dc\u05e9\u05dc\u05d5\u05d7 \u05e9\u05d5\u05d1 \u05e2\u05d3 \u05e9\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05de\u05d0\u05e9\u05e8.</p>';
  h += '<form id="f" method="post" action="/api/works"><input type="hidden" name="op" value="list"><input type="hidden" name="k" value="' + esc(tok) + '">';
  if (canEdit) h += '<datalist id="ctrl">' + Array.from(new Set((ctr || []).map((c) => c && c.n).filter(Boolean))).slice(0, 300).map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>';
  h += '<div class="w"><b>\u05d1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4</b> (\u05d7\u05d5\u05d1\u05d4 \u05db\u05e9\u05d9\u05e9 \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea)' + blockHtml('w', WEEK, wk, canEdit ? '' : ' disabled', { noOther: true }) + '</div>';
  const list = works.length ? works : [null];
  // the after-sections go inside each work's box; their small forms after the list form
  h += '<div id="ls" data-n="' + list.length + '">' + list.map((w, i) => rowHtml(i, w, friday, canEdit).replace(/<\/div>$/, afterHtml(w, tok) + '</div>')).join('') + '</div>';
  if (canEdit) {
    h += '<template id="tpl">' + rowHtml('__I__', null, friday, true).replace('<span class="no">__I__1</span>', '<span class="no"></span>') + '</template>';
    h += '<button type="button" id="add" class="btn s">+ \u05e2\u05d5\u05d3 \u05e2\u05d1\u05d5\u05d3\u05d4</button>';
    h += '<label class="ck" style="margin-top:12px"><input type="checkbox" name="none" value="1"> \u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea \u05d1\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 \u05d4\u05d6\u05d4</label>';
    h += '<button type="submit" id="go" class="btn p">\u05e9\u05dc\u05d9\u05d7\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8</button>';
  }
  h += '</form>' + works.map((w) => afterForms(w, tok)).join('');
  const kw = Object.fromEntries(CATS.map((c) => [c.k, kwSource(c)]));
  return page('\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday), h, '', 200, nonce, pageScript(kw));
}

const backLink = (tok) => '<p><a href="' + esc(worksUrl(tok)) + '" style="color:#1e3a8a;font-weight:700">\u05d7\u05d6\u05e8\u05d4 \u05dc\u05e8\u05e9\u05d9\u05de\u05d4</a></p>';
async function submitList(env, form, tok, friday, nowMs) {
  const back = backLink(tok);
  if (!listOpen(friday, nowMs)) return errPage('\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ' \u05db\u05d1\u05e8 \u05e2\u05d1\u05e8, \u05d5\u05d0\u05ea \u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05db\u05d1\u05e8 \u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05e0\u05d5\u05ea.', 410);
  const [existing, ctr] = await Promise.all([weekRows(env, friday), ctrRowsOf(env).catch(() => null)]);
  const parsed = readWorks(form, friday, ctr || []);
  if (parsed.error) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>' + esc(parsed.error) + '</p><p>\u05d7\u05d6\u05e8\u05d5 \u05d0\u05d7\u05d5\u05e8\u05d4 \u05d1\u05d3\u05e4\u05d3\u05e4\u05df, \u05d4\u05e4\u05e8\u05d8\u05d9\u05dd \u05e9\u05de\u05d9\u05dc\u05d0\u05ea\u05dd \u05e0\u05e9\u05de\u05e8\u05d5 \u05e9\u05dd.</p>' + back, 'err', 400);
  if (!parsed.rows.length && !parsed.none) return page('\u05dc\u05d0 \u05e0\u05d5\u05e1\u05e4\u05d5 \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea', '<p>\u05dc\u05d0 \u05e0\u05db\u05ea\u05d1\u05d4 \u05d0\u05e3 \u05e2\u05d1\u05d5\u05d3\u05d4. \u05d0\u05dd \u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea \u05d1\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9, \u05e1\u05de\u05e0\u05d5 "\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea".</p>' + back, 'err', 400);
  const plan = planWrite(parsed.rows, existing, friday);
  if (plan.error) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>' + esc(plan.error) + '</p>' + back, 'err', 400);
  // each work: the Friday's details, its attachments so far, then what it lacks (assess; in a shutdown, ctrGate)
  const gd = await ctrGateData(env, plan.write).catch(() => null);
  // 20/12/2026: Michael's conditions on the contractor's approval (ctrCondFor); in a shutdown the list ctrGate read
  const anyCtr = plan.write.some((w) => w.who === 'ctr'), anyGate = plan.write.some((w) => gateEvent(w));
  const links = !anyCtr ? [] : anyGate ? (gd ? gd.links : null) : await ctrLinksOf(env).catch(() => null);
  plan.write.forEach((w) => {
    if (w.who === 'ctr') { if (!links) w.st.flags.push(CC_UNREAD); else { const cc = ctrCondFor(w, links); if (cc.length) w.st.cond = condMerge(w.st.cond, cc); } }
    if (!ctr && w.who === 'ctr') w.st.flags.push('\u05dc\u05d0 \u05e0\u05d1\u05d3\u05e7 \u05de\u05d5\u05dc \u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd (\u05ea\u05e7\u05dc\u05d4 \u05d1\u05e7\u05e8\u05d9\u05d0\u05d4)');
    w.st.blocks.push('week'); w.st.chk.week = Object.assign({ items: [] }, parsed.week);
    w.st.files = w.prev ? parseSafety(w.prev.safety).files : 0;
    const a = assess(w.st, w.cats, w);
    w.st.flags = w.st.flags.concat(a.red); w.st.gate = a.gate.concat(gd ? ctrGate(w, gd.links, gd.reads, gd.ctr) : (gateEvent(w) ? [CG_UNREAD] : [])); w.st.notes = a.notes;
  });
  // New works are inserted (a number taken meanwhile = 409, "try again"); an open work is updated only while it is
  // still open (s=in.(...)), so an approval that lands between the read and the write is never turned back to pending.
  const fresh = plan.write.filter((w) => w.isNew), upd = plan.write.filter((w) => !w.isNew);
  if (fresh.length) {
    const r = await fetch(SB + '/rest/v1/ptw', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify(fresh.map((w) => workToRow(w, friday))) });
    if (!r.ok) return page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 503);
  }
  for (const w of upd) {
    const row = workToRow(w, friday); delete row.id;
    const r = await fetch(SB + '/rest/v1/ptw?id=eq.' + encodeURIComponent(rowId(friday, w.n)) + '&s=in.(' + EDITABLE.map(encodeURIComponent).join(',') + ')', {
      method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(row) });
    if (!r.ok) return page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>\u05d7\u05dc\u05e7 \u05de\u05d4\u05e9\u05d9\u05e0\u05d5\u05d9\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d5 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 503);
  }
  if (plan.cancel.length) {
    const r = await fetch(SB + '/rest/v1/ptw?id=in.(' + plan.cancel.map(encodeURIComponent).join(',') + ')&s=in.(' + EDITABLE.map(encodeURIComponent).join(',') + ')', {
      method: 'PATCH', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ s: S_CANCEL }) });
    if (!r.ok) return page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>\u05d7\u05dc\u05e7 \u05de\u05d4\u05e9\u05d9\u05e0\u05d5\u05d9\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d5 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 503);
  }
  // Michael hears about it: the first submit of the week at once, a change at most once per NOTIFY_GAP_MIN.
  const nowIso = new Date(nowMs).toISOString();
  let prev = null; try { prev = parseJson(await stateGet(env, STATE_SUB)); } catch (e) { prev = null; }
  const again = !!(prev && prev.friday === friday);
  const due = subDue(prev, friday, nowMs);
  const sub = { friday, at: nowIso, n: plan.write.length, none: !plan.write.length, notified_at: again ? prev.notified_at || null : null, mailed_at: again ? prev.mailed_at || null : null, held_at: again ? prev.held_at || null : null };
  if (due) {
    const wa = await waOwner(env, submitText(friday, plan.write, again), 'works ' + friday, nowMs).catch(() => ({ ok: false }));
    subNoteSend(sub, wa, nowIso);
    if (plan.write.length) { try { await approvalMail(env, friday, plan.write, again, nowMs, mailDeps); sub.mailed_at = nowIso; } catch (e) { sub.mail_error = String((e && e.message) || e).slice(0, 120); } }
  }
  try { await stateSet(env, STATE_SUB, JSON.stringify(sub)); } catch (e) { /* the rows are saved; only the reminder may ask again */ }
  const red = plan.write.filter((w) => w.st.flags.length || w.st.gate.length).length;
  return page('\u05e0\u05e9\u05dc\u05d7 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8', '<p>' + (plan.write.length ? '\u05e0\u05e9\u05dc\u05d7\u05d5 ' + plan.write.length + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '. \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d9\u05e2\u05d1\u05d5\u05e8 \u05e2\u05dc\u05d9\u05d4\u05df \u05d5\u05d9\u05d0\u05e9\u05e8.' : '\u05e0\u05de\u05e1\u05e8 \u05e9\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea \u05d1\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '.') + '</p>'
    + (plan.skipped.length ? '<p>\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e9\u05db\u05d1\u05e8 \u05d0\u05d5\u05e9\u05e8\u05d5 \u05dc\u05d0 \u05e9\u05d5\u05e0\u05d5.</p>' : '') + (red ? '<p class="red">\u05d1-' + red + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05e1\u05e8\u05d9\u05dd \u05e4\u05e8\u05d8\u05d9\u05dd \u05d0\u05d5 \u05e9\u05d9\u05e9 \u05de\u05d4 \u05dc\u05d1\u05d3\u05d5\u05e7. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.</p>' : '')
    + '<p>\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05d6\u05d5\u05e8 \u05dc\u05e7\u05d9\u05e9\u05d5\u05e8, \u05dc\u05ea\u05e7\u05df \u05d5\u05dc\u05e6\u05e8\u05e3 \u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05e2\u05d3 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8.</p>' + back, 'ok', 200);
}

async function oneRow(env, friday, n) {
  const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(rowId(friday, n)) + '&select=' + WEEK_COLS);
  return rows && rows[0] ? rows[0] : null;
}
// What a file is, by its first bytes (never by its name or its declared type).
export function fileType(u8) {
  if (u8.length > 4 && u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46) return ['pdf', 'application/pdf'];
  if (u8.length > 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return ['jpg', 'image/jpeg'];
  if (u8.length > 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => u8[i] === b)) return ['png', 'image/png'];
  return null;
}
const filesDir = (friday, n) => FILE_DIR + friday + '/' + n + '/';
async function listFiles(env, friday, n) {
  const r = await fetch(SB + '/storage/v1/object/list/' + FILE_BUCKET, { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix: filesDir(friday, n), limit: 50, sortBy: { column: 'name', order: 'asc' } }) });
  if (!r.ok) throw new Error('list ' + r.status);
  const j = await r.json();
  return (Array.isArray(j) ? j : []).filter((x) => x && x.name && /^[a-z]+-[a-z0-9]+\.(pdf|jpg|png)$/.test(x.name)).map((x) => ({ name: x.name, size: Number((x.metadata && x.metadata.size) || 0) }));
}
// Re-assess a saved row after its attachments changed (only the notes move) and write safety back while it is open.
async function rewriteSafety(env, row, friday, st) {
  const w = rowToWork(row, friday);
  st.notes = assess(st, w.cats, w).notes;
  const r = await fetch(SB + '/rest/v1/ptw?id=eq.' + encodeURIComponent(row.id) + '&s=neq.' + encodeURIComponent(S_CLOSED), { method: 'PATCH',
    headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ safety: buildSafety(st) }) });
  if (!r.ok) throw new Error('patch ' + r.status);
}
async function submitFile(env, request, nowMs) {
  const len = Number(request.headers.get('content-length') || 0);
  if (!len || len > MAX_FILE + 64 * 1024) return errPage('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9 (\u05e2\u05d3 4MB).', 413);
  let form; try { form = await request.formData(); } catch (e) { return errPage('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05e8\u05d0\u05d5\u05d9. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', 400); }
  const tok = String(form.get('k') || '');
  const t = await readWorksToken(env, tok, nowMs);
  if (t.error) return errPage(t.error === 'expired' ? '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2.' : '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.', 403);
  const friday = t.id, back = backLink(tok), n = Number(form.get('n'));
  const kind = String(form.get('kind') || '');
  if (!(n >= 1 && n <= MAX_N) || !FILE_KINDS.find((x) => x[0] === kind)) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d7\u05e1\u05e8 \u05e1\u05d5\u05d2 \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d0\u05d5 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4.</p>' + back, 'err', 400);
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05dc\u05d0 \u05e0\u05d1\u05d7\u05e8 \u05e7\u05d5\u05d1\u05e5.</p>' + back, 'err', 400);
  const u8 = new Uint8Array(await file.arrayBuffer());
  if (u8.length > MAX_FILE) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9 (\u05e2\u05d3 4MB).</p>' + back, 'err', 413);
  const ft = fileType(u8);
  if (!ft) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d0\u05e4\u05e9\u05e8 \u05dc\u05e6\u05e8\u05e3 \u05e8\u05e7 PDF, JPG \u05d0\u05d5 PNG.</p>' + back, 'err', 415);
  const row = await oneRow(env, friday, n);
  if (!row || row.s === S_CANCEL) return page('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', '<p>\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4. \u05e9\u05d5\u05dc\u05d7\u05d9\u05dd \u05e7\u05d5\u05d3\u05dd \u05d0\u05ea \u05d4\u05e8\u05e9\u05d9\u05de\u05d4, \u05d5\u05d0\u05d6 \u05de\u05e6\u05e8\u05e4\u05d9\u05dd.</p>' + back, 'err', 404);
  if (row.s === S_CLOSED) return page('\u05d4\u05d4\u05d9\u05ea\u05e8 \u05e0\u05e1\u05d2\u05e8', '<p>\u05d4\u05d4\u05d9\u05ea\u05e8 \u05db\u05d1\u05e8 \u05e0\u05e1\u05d2\u05e8, \u05d5\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e6\u05e8\u05e3 \u05d0\u05dc\u05d9\u05d5 \u05e7\u05d1\u05e6\u05d9\u05dd.</p>' + back, 'err', 409);
  const have = await listFiles(env, friday, n);
  if (have.length >= MAX_FILES) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05db\u05d1\u05e8 \u05e6\u05d5\u05e8\u05e4\u05d5 ' + MAX_FILES + ' \u05e7\u05d1\u05e6\u05d9\u05dd \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d6\u05d5.</p>' + back, 'err', 409);
  if (have.reduce((a, x) => a + x.size, 0) + u8.length > MAX_FILES_TOTAL) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d4\u05e7\u05d1\u05e6\u05d9\u05dd \u05e9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d6\u05d5 \u05db\u05d1\u05e8 \u05d2\u05d3\u05d5\u05dc\u05d9\u05dd \u05de\u05d3\u05d9 \u05d9\u05d7\u05d3.</p>' + back, 'err', 413);
  const name = kind + '-' + nowMs.toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, '0')).join('') + '.' + ft[0];
  const up = await fetch(SB + '/storage/v1/object/' + FILE_BUCKET + '/' + filesDir(friday, n) + name, { method: 'POST',
    headers: sbH(env, { 'Content-Type': ft[1], 'x-upsert': 'false' }), body: u8, signal: AbortSignal.timeout(FILE_MS) });
  if (!up.ok) return page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>\u05d4\u05e7\u05d5\u05d1\u05e5 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 503);
  // Uploads sent at the same time all saw the old list (security review 05/11/2026): count again after the upload,
  // and an upload past the limits removes its own file (only the file this request just wrote).
  const after = await listFiles(env, friday, n).catch(() => null);
  if (after && (after.length > MAX_FILES || after.reduce((a, x) => a + x.size, 0) > MAX_FILES_TOTAL)) {
    await fetch(SB + '/storage/v1/object/' + FILE_BUCKET + '/' + filesDir(friday, n) + name, { method: 'DELETE', headers: sbH(env), signal: AbortSignal.timeout(FILE_MS) }).catch(() => null);
    return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05db\u05d1\u05e8 \u05e6\u05d5\u05e8\u05e4\u05d5 \u05de\u05e1\u05e4\u05d9\u05e7 \u05e7\u05d1\u05e6\u05d9\u05dd \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d6\u05d5.</p>' + back, 'err', 409);
  }
  const st = parseSafety(row.safety); st.files = after ? after.length : have.length + 1;
  try { await rewriteSafety(env, row, friday, st); } catch (e) { /* the file is kept; the count catches up on the next one */ }
  return page('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e6\u05d5\u05e8\u05e3', '<p>\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e6\u05d5\u05e8\u05e3 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 ' + n + ' (' + st.files + ' \u05e7\u05d1\u05e6\u05d9\u05dd). \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d9\u05e8\u05d0\u05d4 \u05d0\u05d5\u05ea\u05d5 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4.</p>' + back, 'ok', 200);
}
// Closing from the phone: only an approved permit, "finished, clean and safe" ticked, the end time, the 30-minute check
// of hot work, who closes; never while a lock is still open (a release typed here counts).
export function closeCheck(st, cats, c) {
  if (!c.done) return '\u05e6\u05e8\u05d9\u05da \u05dc\u05e1\u05de\u05df \u05e9\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4 \u05d5\u05d4\u05de\u05e7\u05d5\u05dd \u05e0\u05e7\u05d9 \u05d5\u05d1\u05d8\u05d5\u05d7.';
  if (!TIME_RE.test(c.end)) return '\u05d7\u05e1\u05e8\u05d4 \u05e9\u05e2\u05ea \u05d4\u05e1\u05d9\u05d5\u05dd.';
  if (cats.indexOf('hot') >= 0 && !TIME_RE.test(c.c30)) return '\u05d1\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05de\u05d4 \u05e6\u05e8\u05d9\u05da \u05d0\u05ea \u05e9\u05e2\u05ea \u05d4\u05d1\u05d3\u05d9\u05e7\u05d4 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd.';
  if (st.cond && st.cond.length && !c.cond) return '\u05e6\u05e8\u05d9\u05da \u05dc\u05d0\u05e9\u05e8 \u05e9\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05e7\u05d1\u05e2 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d5\u05e6\u05e2\u05d5.';
  if (!c.by) return '\u05d7\u05e1\u05e8 \u05de\u05d9 \u05e1\u05d5\u05d2\u05e8.';
  const l = st.chk.loto;
  if (l && l.lby && !((l.rby || c.rby) && (l.rat || c.rat))) return '\u05d4\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e9\u05dc ' + l.lby + ' \u05e2\u05d5\u05d3 \u05e4\u05ea\u05d5\u05d7\u05d4. \u05e6\u05e8\u05d9\u05da \u05dc\u05e8\u05e9\u05d5\u05dd \u05de\u05d9 \u05e9\u05d7\u05e8\u05e8 \u05d5\u05de\u05ea\u05d9.';
  if ((c.rat && !TIME_RE.test(c.rat))) return '\u05e9\u05e2\u05ea \u05d4\u05e9\u05d7\u05e8\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d4.';
  return '';
}
async function submitClose(env, form, tok, friday, nowMs, bg) {
  const back = backLink(tok), n = Number(form.get('n'));
  if (!(n >= 1 && n <= MAX_N)) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4.</p>' + back, 'err', 400);
  const g = (k) => clean(form.get(k), LIM.field);
  const c = { done: String(form.get('done') || '') === '1', cond: String(form.get('cond') || '') === '1', end: g('end'), c30: g('c30'), by: g('by'), rby: g('rby'), rat: g('rat') };
  if (Object.values(c).some((v) => typeof v === 'string' && v.length > LIM.field)) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05ea\u05e7\u05df', '<p>\u05d4\u05d8\u05e7\u05e1\u05d8 \u05d0\u05e8\u05d5\u05da \u05de\u05d3\u05d9.</p>' + back, 'err', 400);
  const row = await oneRow(env, friday, n);
  if (!row || row.s === S_CANCEL) return page('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', '<p>\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4.</p>' + back, 'err', 404);
  if (row.s === S_CLOSED) return page('\u05d4\u05d4\u05d9\u05ea\u05e8 \u05e0\u05e1\u05d2\u05e8', '<p>\u05d4\u05d4\u05d9\u05ea\u05e8 \u05db\u05d1\u05e8 \u05e0\u05e1\u05d2\u05e8.</p>' + back, 'ok', 200);
  if (NOT_APPROVED.indexOf(row.s) >= 0) return page('\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d0\u05d5\u05e9\u05e8', '<p>\u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e1\u05d2\u05d5\u05e8 \u05e8\u05e7 \u05d0\u05d7\u05e8\u05d9 \u05e9\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d0\u05d9\u05e9\u05e8 \u05d0\u05d5\u05ea\u05d5.</p>' + back, 'err', 409);
  const w = rowToWork(row, friday), st = w.st;
  const why = closeCheck(st, w.cats, c);
  if (why) return page('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e1\u05d2\u05d5\u05e8 \u05e2\u05d3\u05d9\u05d9\u05df', '<p>' + esc(why) + '</p><p>\u05d7\u05d6\u05e8\u05d5 \u05d0\u05d7\u05d5\u05e8\u05d4 \u05d1\u05d3\u05e4\u05d3\u05e4\u05df \u05d5\u05d4\u05e9\u05dc\u05d9\u05de\u05d5.</p>' + back, 'err', 409);
  if (st.chk.loto && st.chk.loto.lby) { if (c.rby && !st.chk.loto.rby) st.chk.loto.rby = c.rby; if (c.rat && !st.chk.loto.rat) st.chk.loto.rat = c.rat; }
  st.blocks = st.blocks.filter((k) => k !== 'close').concat(['close']);
  st.chk.close = { items: [0], end: c.end, c30: c.c30 || '', by: c.by };
  st.cld = ilDate(nowMs);
  const r = await fetch(SB + '/rest/v1/ptw?id=eq.' + encodeURIComponent(row.id) + '&s=not.in.(' + NOT_APPROVED.map(encodeURIComponent).join(',') + ')', { method: 'PATCH',
    headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ s: S_CLOSED, te: c.end, safety: buildSafety(st) }) });
  if (!r.ok) return page('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8', '<p>\u05d4\u05e1\u05d2\u05d9\u05e8\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05de\u05e8\u05d4 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>' + back, 'err', 503);
  // the closed permit to Michael (stage B), after the closing is saved; it never undoes it. Only by the request that
  // actually closed the row (security review 05/11/2026: two clicks at once = one closed permit, not two).
  const closedRows = await r.json().catch(() => null);
  if (Array.isArray(closedRows) && closedRows.length) await permitLater(env, row.id, true, nowMs, bg);
  return page('\u05d4\u05d4\u05d9\u05ea\u05e8 \u05e0\u05e1\u05d2\u05e8', '<p>\u05d4\u05d9\u05ea\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 ' + n + ' \u05e0\u05e1\u05d2\u05e8 \u05d1\u05e9\u05e2\u05d4 ' + esc(c.end) + '. \u05ea\u05d5\u05d3\u05d4.</p>' + back, 'ok', 200);
}

async function submit(env, request, nowMs, bg) {
  const ct = request.headers.get('content-type') || '';
  if (/multipart\/form-data/i.test(ct)) return submitFile(env, request, nowMs);
  if (!/application\/x-www-form-urlencoded/i.test(ct)) return errPage('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05e8\u05d0\u05d5\u05d9. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8.', 415);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return errPage('\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05d0\u05e8\u05d5\u05db\u05d4 \u05de\u05d3\u05d9.', 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return errPage('\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05d0\u05e8\u05d5\u05db\u05d4 \u05de\u05d3\u05d9.', 413);
  const form = new URLSearchParams(raw);
  if (form.get('op') === 'decide') return submitDecide(env, form, nowMs, bg);
  if (form.get('op') === 'send') return submitSend(env, form, nowMs);
  const tok = String(form.get('k') || '');
  const t = await readWorksToken(env, tok, nowMs);
  if (t.error === 'expired') return errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 403);
  if (t.error) return errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.', 403);
  const op = String(form.get('op') || 'list');
  if (op === 'close') return submitClose(env, form, tok, t.id, nowMs, bg);
  if (op !== 'list') return errPage('\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 400);
  return submitList(env, form, tok, t.id, nowMs);
}

// The app (a manager / admin): this week's link; a work's attachments as links that open for an hour.
export const SIGN_SEC = 3600;
// The approval mail of one changed work, counted per work (guess_hit, scope wkask; codes.js RATE_SCOPES keeps it out of
// the lock count). A failed count reads 0: the mail goes only to Michael, so it fails open.
export const REASK_HOUR = 3;
async function reaskCount(env, id) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('wkask|' + id)));
  const key = 'guess:wkask:' + Array.from(d.slice(0, 8)).map((x) => x.toString(16).padStart(2, '0')).join('');
  try {
    const r = await fetch(SB + '/rest/v1/rpc/guess_hit', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_key: key, p_window_s: 3600 }), signal: AbortSignal.timeout(8000) });
    const n = r.ok ? await r.json() : 0;
    return typeof n === 'number' ? n : 0;
  } catch (e) { return 0; }
}
const aal2 = (request) => {
  try {
    const t = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim().split('.')[1] || '';
    return JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4))).aal === 'aal2';
  } catch (e) { return false; }
};
async function appOp(env, request, nowMs, bg) {
  const allowed = defaultAllowedOrigins(env);
  const cors = corsHeaders(request.headers.get('origin') || '', allowed, 'POST,OPTIONS');
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);
  const who = await requireRole(request, env, ['admin', 'manager']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status || 401, cors);
  let b = {}; try { b = await request.json(); } catch (e) { b = {}; }
  if (b && b.op === 'link') {
    // week:'last' (06/12/2026): the Friday that passed, to close its permits; the list itself stays locked (listOpen).
    const friday = addDays(fridayOf(new Date(nowMs)), b.week === 'last' ? -7 : 0);
    const tok = await makeWorksToken(env, friday, nowMs);
    if (!tok) return jsonResp({ error: 'not configured' }, 500, cors);
    return jsonResp({ url: worksUrl(tok), friday, days: WORKS_TTL_DAYS }, 200, cors);
  }
  if (b && b.op === 'files') {
    const m = WK_ID_RE.exec(String(b.id || ''));
    if (!m) return jsonResp({ error: 'bad id' }, 400, cors);
    const files = await listFiles(env, m[1], Number(m[2]));
    if (!files.length) return jsonResp({ files: [] }, 200, cors);
    const paths = files.map((x) => filesDir(m[1], Number(m[2])) + x.name);
    const r = await fetch(SB + '/storage/v1/object/sign/' + FILE_BUCKET, { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: SIGN_SEC, paths }) });
    const j = r.ok ? await r.json() : [];
    const url = (p) => { const e = (Array.isArray(j) ? j : []).find((x) => x && x.path === p && x.signedURL); return e ? (/^https?:/.test(e.signedURL) ? e.signedURL : SB + '/storage/v1' + e.signedURL) : null; };
    return jsonResp({ files: files.map((x, i) => ({ kind: (FILE_KINDS.find((k) => x.name.indexOf(k[0] + '-') === 0) || FILE_KINDS[3])[1], type: x.name.split('.').pop(), size: x.size, url: url(paths[i]) })) }, 200, cors);
  }
  if (b && b.op === 'reask') {
    // 11/12/2026 (Michael: "בצע: שינוי מחזיר לאישור"): a manager changed an approved work in the app, the database set it
    // back to pending (ptw_open_gate v3), and the app asks for the approval mail of that one work again. Michael's own
    // mailbox only (approvalMail), only for a pending row, and at most REASK_HOUR times an hour per work.
    const id = String(b.id || '');
    const m = WK_ID_RE.exec(id);
    if (!m) return jsonResp({ error: 'bad id' }, 400, cors);
    const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(id) + '&select=' + WEEK_COLS + ',ver');
    if (!rows || !rows[0]) return jsonResp({ error: 'missing' }, 404, cors);
    if (rows[0].s !== S_PEND) return jsonResp({ error: 'not pending' }, 409, cors);
    if (new Date(nowMs).toLocaleDateString('en-CA', { timeZone: TZ }) > m[1]) return jsonResp({ error: 'friday passed' }, 409, cors);
    if (await reaskCount(env, id) > REASK_HOUR) return jsonResp({ error: 'too many' }, 429, cors);
    try {
      const r = await approvalMail(env, m[1], [rowToWork(rows[0], m[1])], true, nowMs, mailDeps);
      return jsonResp({ ok: true, to: r.to }, 200, cors);
    } catch (e) { return jsonResp({ error: 'mail: ' + String((e && e.message) || e).slice(0, 80) }, 502, cors); }
  }
  if (b && b.op === 'decide') {
    const id = String(b.id || ''), act = String(b.act || '');
    if (!WK_ID_RE.test(id)) return jsonResp({ error: 'bad id' }, 400, cors);
    if (act !== 'approve' && act !== 'reject') return jsonResp({ error: 'bad act' }, 400, cors);
    const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(id) + '&select=' + WEEK_COLS + ',ver');
    if (!rows || !rows[0]) return jsonResp({ error: 'missing' }, 404, cors);
    // Security review 06/11/2026: (1) the approval signs with Michael's signature, so only the admin (Michael) approves;
    // a manager may return a work for a fix. (2) The decision is about the version the screen showed: maintenance may
    // send the list again after the app loaded it, so a changed row is refused (as the mail link does with v).
    if (act === 'approve' && who.role !== 'admin') return jsonResp({ error: 'only the safety officer approves' }, 403, cors);
    if (rows[0].ver && String(b.ver || '') !== String(rows[0].ver)) return jsonResp({ error: 'changed' }, 409, cors);
    const d = { id, row: rows[0], w: rowToWork(rows[0], WK_ID_RE.exec(id)[1]), friday: WK_ID_RE.exec(id)[1] };
    const res = await decideCore(env, d, act, b.why || '', nowMs, bg);
    if (res.err) {
      const M = { friday: ['friday passed', 409], state: ['already handled: ' + d.row.s, 409], gate: ['gate: ' + d.w.st.gate.join('; '), 409], why: ['reason needed', 400], act: ['bad act', 400], save: ['save failed', 503], gone: ['already handled', 409] }[res.err];
      return jsonResp({ error: M[0] }, M[1], cors);
    }
    return jsonResp({ ok: true, s: res.s, safety: res.safety, mailed: res.mailed && res.mailed.to ? { to: res.mailed.to, trial: !!res.mailed.trial } : { error: (res.mailed && res.mailed.error) || 'no mail' }, permit: res.permit || '' }, 200, cors);
  }
  if (b && (b.op === 'mail_state' || b.op === 'mail_send')) {
    // 25/12/2026 (Michael in a questionnaire: "do it: a send button in the app"): the weekly mail to maintenance from the app,
    // so the signed send link can leave the backup mail (an agent that reads his mailbox could open it). Only the admin
    // (Michael, signed in; requireRole asks for his second factor), never a manager: the mail leaves his mailbox. The send is
    // the same worksMailNow as the send page: the list from the database, this Friday still open, once per Friday. Nothing
    // of the mail comes from the caller; friday only says which week the screen showed.
    if (who.role !== 'admin') return jsonResp({ error: 'only the safety officer sends' }, 403, cors);
    // Security review 25/12/2026: requireRole asks for the second factor only of an account that has one. This send asks for it
    // always (an aal2 session, read from the token Supabase has just accepted), so an admin account without a factor cannot send.
    if (!aal2(request)) return jsonResp({ error: 'mfa required' }, 401, cors);
    const now = new Date(nowMs), friday = fridayOf(now);
    try {
      if (b.op === 'mail_state') {
        const rows = await sbGet(env, 'server_state?key=in.(' + MAIL_KEYS.join(',') + ')&select=key,value');
        const st = {}; (Array.isArray(rows) ? rows : []).forEach((x) => { st[x.key] = x.value; });
        const list = mailList(st.works_mail_to);
        return jsonResp({ friday, on: String(st.works_mail_on || '').trim() === 'true' && !!list, open: listOpen(friday, nowMs), sent: st.works_mail_last === friday,
          maybe: st.works_mail_last === friday && st.works_mail_maybe === friday, to: list ? list.to : [], cc: list ? list.cc : [] }, 200, cors);
      }
      if (typeof b.friday !== 'string' || b.friday !== friday) return jsonResp({ error: 'another week' }, 409, cors);
      const r = await worksMailNow(env, now, mailDeps);
      if (r.ok) return jsonResp({ ok: true, friday: r.friday, to: r.to, cc: r.cc }, 200, cors);
      if (r.maybe_sent) return jsonResp({ error: 'maybe sent', maybe_sent: true }, 502, cors);
      if (/^already sent/.test(r.error || '')) return jsonResp({ error: 'already sent' }, 409, cors);
      if (/^(weekly mail is off|no recipients|friday passed)/.test(r.error || '')) return jsonResp({ error: 'off' }, 409, cors);
      return jsonResp({ error: 'not sent' }, 502, cors);
    } catch (e) { return jsonResp({ error: 'not sent' }, 503, cors); }
  }
  return jsonResp({ error: 'unknown op' }, 400, cors);
}

export async function onRequest(context) {
  SB = sbFrom(context.env);
  const { request, env } = context;
  const nowMs = Date.now();
  // the signed permit runs after the answer is sent (Cloudflare keeps the request alive for it)
  const bg = typeof context.waitUntil === 'function' ? (p) => context.waitUntil(p) : null;
  try {
    if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(request.headers.get('origin') || '', defaultAllowedOrigins(env), 'POST,OPTIONS') });
    if (!sbKey(env)) return errPage('\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8.', 500);
    if (request.method === 'GET' && new URL(request.url).searchParams.get('a')) return await showDecide(env, new URL(request.url).searchParams.get('a'), nowMs);
    if (request.method === 'GET' && new URL(request.url).searchParams.get('s')) return await showSend(env, new URL(request.url).searchParams.get('s'), nowMs);
    if (request.method === 'GET') return await showPage(env, new URL(request.url).searchParams.get('k') || '', nowMs);
    if (request.method !== 'POST') return errPage('\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 405);
    if (/application\/json/i.test(request.headers.get('content-type') || '')) return await appOp(env, request, nowMs, bg);
    return await submit(env, request, nowMs, bg);
  } catch (e) {
    return errPage('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 503);
  }
}

// ---- the send page of reminder mode (05/11/2026) ----
async function sendState(env, tok, nowMs) {
  const t = await readSendToken(env, String(tok || '').slice(0, 300), nowMs);
  if (t.error === 'expired') return { err: page('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2', '<p>\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d0\u05d5 \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4.</p>', 'err', 403) };
  if (t.error) return { err: errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.', 403) };
  const friday = t.id;
  if (friday !== fridayOf(new Date(nowMs)) || !listOpen(friday, nowMs)) return { err: page('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e9\u05d1\u05d5\u05e2 \u05d0\u05d7\u05e8', '<p>\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d6\u05d4 \u05e9\u05d9\u05d9\u05da \u05dc\u05e9\u05d1\u05d5\u05e2 \u05e9\u05db\u05d1\u05e8 \u05e2\u05d1\u05e8. \u05d4\u05de\u05d9\u05d9\u05dc \u05e9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2 \u05d4\u05e0\u05d5\u05db\u05d7\u05d9 \u05e0\u05e9\u05dc\u05d7 \u05de\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.</p>', 'err', 410) };
  const rows = await sbGet(env, 'server_state?key=in.(' + MAIL_KEYS.join(',') + ')&select=key,value');
  const st = {}; (rows || []).forEach((x) => { st[x.key] = x.value; });
  return { friday, st, list: mailList(st.works_mail_to) };
}
async function showSend(env, tok, nowMs) {
  const d = await sendState(env, tok, nowMs);
  if (d.err) return d.err;
  const head = '<p><b>' + esc('\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4: \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(d.friday)) + '</b></p>';
  if (d.st.works_mail_last === d.friday) return page('\u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7', head + '<p>\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05e9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2 \u05d4\u05d6\u05d4 \u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7. \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05e9\u05d5\u05d1.</p>', 'ok', 200);
  if (String(d.st.works_mail_on || '').trim() !== 'true' || !d.list) return page('\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05db\u05d1\u05d5\u05d9', head + '<p>\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05db\u05d1\u05d5\u05d9, \u05d0\u05d5 \u05e9\u05d0\u05d9\u05df \u05e8\u05e9\u05d9\u05de\u05ea \u05e0\u05de\u05e2\u05e0\u05d9\u05dd. \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05dc\u05d5\u05dd.</p>', 'err', 409);
  const form = '<form method="post" action="/api/works"><input type="hidden" name="op" value="send"><input type="hidden" name="s" value="' + esc(tok) + '">'
    + '<button type="submit" class="btn g">\u05e9\u05dc\u05d7 \u05e2\u05db\u05e9\u05d9\u05d5</button></form>';
  return page('\u05e9\u05dc\u05d9\u05d7\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9', head + '<p>\u05d0\u05dc: ' + esc(d.list.to.join(', ')) + '</p>' + (d.list.cc.length ? '<p>\u05e2\u05d5\u05ea\u05e7: ' + esc(d.list.cc.join(', ')) + '</p>' : '')
    + '<p>\u05d1\u05dc\u05d7\u05d9\u05e6\u05d4 \u05d4\u05de\u05d9\u05d9\u05dc \u05d9\u05d5\u05e6\u05d0 \u05de\u05d4\u05ea\u05d9\u05d1\u05d4 \u05e9\u05dc\u05da, \u05e2\u05dd \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05de\u05d9\u05dc\u05d5\u05d9 \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea, \u05db\u05de\u05d5 \u05d1\u05db\u05dc \u05e9\u05d1\u05d5\u05e2.</p>' + form, '', 200);
}
async function submitSend(env, form, nowMs) {
  const tok = String(form.get('s') || '');
  const d = await sendState(env, tok, nowMs);
  if (d.err) return d.err;
  const r = await worksMailNow(env, new Date(nowMs), mailDeps);
  if (r.ok) return page('\u05d4\u05de\u05d9\u05d9\u05dc \u05e0\u05e9\u05dc\u05d7', '<p>\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc: ' + esc(r.to.concat(r.cc).join(', ')) + '.</p>', 'ok', 200);
  if (r.maybe_sent) return page('\u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d4\u05de\u05d9\u05d9\u05dc \u05e0\u05e9\u05dc\u05d7', '<p>\u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05d1\u05e8\u05d5\u05e8\u05d4 \u05de-Outlook, \u05d5\u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d4\u05de\u05d9\u05d9\u05dc \u05d9\u05e6\u05d0. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5 \u05dc\u05e4\u05e0\u05d9 \u05e0\u05d9\u05e1\u05d9\u05d5\u05df \u05e0\u05d5\u05e1\u05e3. \u05d4\u05e9\u05d1\u05d5\u05e2 \u05e1\u05d5\u05de\u05df \u05db\u05e0\u05e9\u05dc\u05d7 \u05db\u05d3\u05d9 \u05e9\u05dc\u05d0 \u05d9\u05d9\u05e6\u05d0 \u05de\u05d9\u05d9\u05dc \u05db\u05e4\u05d5\u05dc.</p>');
  if (/already sent/.test(r.error || '')) return page('\u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7', '<p>\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05e9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2 \u05d4\u05d6\u05d4 \u05db\u05d1\u05e8 \u05e0\u05e9\u05dc\u05d7, \u05d0\u05d5 \u05e0\u05e9\u05dc\u05d7 \u05de\u05de\u05e9 \u05e2\u05db\u05e9\u05d9\u05d5. \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05e9\u05d5\u05d1. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d5\u05d5\u05d3\u05d0 \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5.</p>', 'ok', 200);
  return page('\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7', '<p>\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.</p>', 'err', 503);
}

// ---- approval from the mail (05/11/2026) ----
export const APPROVE_SUBJECT = (friday, again) => '\u05dc\u05d0\u05d9\u05e9\u05d5\u05e8: \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + (again ? ' (\u05e2\u05d5\u05d3\u05db\u05e0\u05d4)' : '');
const lineOf = (w) => [w.desc, [w.dep, w.area].filter(Boolean).join(' - '), w.who === 'emp' ? '\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05de\u05e4\u05e2\u05dc' : w.con].filter(Boolean).join(' | ');
// To Michael's own mailbox only (the connected account): every work of the list, its flags, and one button each.
export function approvalHtml(friday, items, again) {
  const p = (x, st) => '<p style="margin:0 0 8px' + (st || '') + '">' + x + '</p>';
  const work = (it) => {
    const w = it.w, kinds = w.cats.map((k) => BLK[k].t).join(', ');
    const red = w.st.flags.concat(w.st.gate), yel = w.st.notes;
    return '<div style="border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;margin:0 0 10px">'
      + p('<b>' + esc(w.n + '. ' + lineOf(w)) + '</b>') + (kinds ? p(esc(kinds), ';color:#374151') : '')
      + red.map((x) => p(esc(x), ';color:#b91c1c;font-weight:700')).join('') + yel.map((x) => p(esc(x), ';color:#92400e')).join('')
      + (w.st.gate.length ? p('\u05d7\u05e1\u05e8 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8: \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d4\u05e2\u05e8\u05d5\u05ea \u05d0\u05d5 \u05dc\u05d7\u05db\u05d5\u05ea \u05e9\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05d9\u05e9\u05dc\u05d9\u05de\u05d5.', ';color:#b91c1c') : '')
      + '<a href="' + esc(it.url) + '" style="display:inline-block;background:#15803d;color:#fff;padding:8px 16px;border-radius:8px;text-decoration:none;font-weight:700">\u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d0\u05d5 \u05dc\u05d3\u05d7\u05d9\u05d9\u05d4</a></div>';
  };
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937">'
    + p(esc('\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + (again ? ' \u05e2\u05d5\u05d3\u05db\u05e0\u05d4' : ' \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05de\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4') + ': ' + items.length + ' \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea.'))
    + items.map(work).join('')
    + p('<a href="' + esc(SITE.appUrl + '/#ptw') + '">\u05de\u05e1\u05da \u05d4\u05d9\u05ea\u05e8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4</a>') + '</div>';
}
export async function approvalMail(env, friday, works, again, nowMs, deps) {
  const items = [];
  for (const w of works.slice(0, MAX_ROWS)) {
    const tok = await makeOkToken(env, rowId(friday, w.n), nowMs);
    if (!tok) throw new Error('no secret');
    items.push({ w, url: okUrl(tok) });
  }
  const od = await deps.accessToken(env);
  if (!od || !od.email) throw new Error('no connected mailbox');
  await sendOut(deps, od.token, [od.email], [], APPROVE_SUBJECT(friday, again), approvalHtml(friday, items, again));
  return { to: od.email, n: items.length };
}
async function decideRow(env, tok, nowMs) {
  const t = await readOkToken(env, tok, nowMs);
  if (t.error) return { error: t.error };
  const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(t.id) + '&select=' + WEEK_COLS + ',ver');
  if (!rows || !rows[0]) return { error: 'missing' };
  const m = WK_ID_RE.exec(t.id);
  return { id: t.id, row: rows[0], w: rowToWork(rows[0], m[1]), friday: m[1] };
}
const decideErr = (e) => errPage(e === 'expired' ? '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d0\u05e9\u05e8 \u05d1\u05de\u05e1\u05da \u05d4\u05d9\u05ea\u05e8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4.' : e === 'missing' ? '\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0\u05d4 (\u05d0\u05d5\u05dc\u05d9 \u05d1\u05d5\u05d8\u05dc\u05d4).' : '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df.', e === 'missing' ? 404 : 403);
function decideSummary(d) {
  const w = d.w, red = w.st.flags.concat(w.st.gate);
  return '<p><b>' + esc(lineOf(w)) + '</b></p><p>\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + esc(dmy(d.friday)) + (w.ts ? ', ' + esc(w.ts) + (w.te ? '-' + esc(w.te) : '') : '') + '</p>'
    + (w.cats.length ? '<p>' + esc(w.cats.map((k) => BLK[k].t).join(', ')) + '</p>' : '')
    + (w.sup ? '<p>\u05d0\u05d7\u05e8\u05d0\u05d9: ' + esc(w.sup) + (w.ph ? ' ' + esc(w.ph) : '') + '</p>' : '')
    + red.map((x) => '<p class="red">' + esc(x) + '</p>').join('') + w.st.notes.map((x) => '<p>' + esc(x) + '</p>').join('');
}
async function showDecide(env, tok, nowMs) {
  const d = await decideRow(env, String(tok || '').slice(0, 300), nowMs);
  if (d.error) return decideErr(d.error);
  const state = d.row.s === S_PEND ? '' : '<p class="red">\u05de\u05e6\u05d1 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' + esc(d.row.s) + '. \u05d0\u05d9\u05df \u05de\u05d4 \u05dc\u05d0\u05e9\u05e8 \u05db\u05d0\u05df.</p>';
  const gate = d.w.st.gate.length;
  const form = d.row.s !== S_PEND ? '' : '<form method="post" action="/api/works"><input type="hidden" name="op" value="decide"><input type="hidden" name="a" value="' + esc(tok) + '"><input type="hidden" name="v" value="' + esc(d.row.ver || '') + '">'
    + (gate ? '' : '<p><button type="submit" name="act" value="approve" style="background:#15803d;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-size:16px;font-weight:700">\u05de\u05d0\u05e9\u05e8 \u05d0\u05ea \u05ea\u05d7\u05d9\u05dc\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4</button> <span style="font-size:13px;color:#6b7280">(\u05e2\u05dd \u05d4\u05d4\u05e2\u05e8\u05d5\u05ea, \u05d0\u05dd \u05db\u05ea\u05d1\u05ea)</span></p>')
    + '<p><label>\u05d4\u05d4\u05e2\u05e8\u05d5\u05ea \u05e9\u05dc\u05da \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4 \u05d1\u05d0\u05d9\u05e9\u05d5\u05e8; \u05d7\u05d5\u05d1\u05d4 \u05db\u05e9\u05de\u05d7\u05d6\u05d9\u05e8\u05d9\u05dd \u05dc\u05ea\u05d9\u05e7\u05d5\u05df):<br><textarea name="why" maxlength="200" rows="3" style="width:100%"></textarea></label></p>'
    + '<p><button type="submit" name="act" value="reject" style="background:#b91c1c;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-size:16px">\u05de\u05d7\u05d6\u05d9\u05e8 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df</button></p></form>';
  return page('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4', decideSummary(d) + state + (gate && d.row.s === S_PEND ? '<p class="red">\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d0\u05e9\u05e8 \u05e2\u05d3\u05d9\u05d9\u05df: \u05d7\u05e1\u05e8 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8.</p>' : '') + form, '', 200);
}
// One decision, for the mail page and for the app (06/11/2026): checks, the pending-only save, the mail to maintenance and
// the signed permit. Returns { err } (a code the caller words) or { s, safety, mailed, permit }.
async function decideCore(env, d, act, whyRaw, nowMs, bg) {
  if (new Date(nowMs).toLocaleDateString('en-CA', { timeZone: TZ }) > d.friday) return { err: 'friday' };
  if (d.row.s !== S_PEND) return { err: 'state' };
  let body;
  if (act === 'approve') {
    // 11/12/2026 (the shutdown): the contractor's lines are taken fresh now, never from what the list stored
    const base = d.w.st.gate.filter((x) => x.indexOf(CG_MARK) !== 0);
    let cg = [];
    let gd0 = null;
    if (gateEvent(d.w)) { gd0 = await ctrGateData(env, [d.w]).catch(() => null); cg = gd0 ? ctrGate(d.w, gd0.links, gd0.reads, gd0.ctr) : [CG_UNREAD]; }
    // security review 20/12/2026 (#3685): a condition Michael set on the contractor after the list was sent goes in now
    let ccSafety = null;
    if (d.w.who === 'ctr') {
      const links = gateEvent(d.w) ? (gd0 ? gd0.links : null) : await ctrLinksOf(env).catch(() => null);
      if (!links) cg.push(CC_UNREAD); else ccSafety = condFresh(d.row.safety, d.w, links);
      if (ccSafety !== null) d.w.st.cond = parseSafety(ccSafety).cond; // the mail to maintenance shows them too
    }
    d.w.st.gate = base.concat(cg);
    if (d.w.st.gate.length) return { err: 'gate', why: d.w.st.gate.join('; ') };
    const okn = clean(whyRaw || '', 200);
    const rest = String(ccSafety !== null ? ccSafety : d.row.safety || '').split('\n').filter((x) => x && x.indexOf(OKN_MARK) !== 0 && x.indexOf(OKD_MARK) !== 0);
    const okd = OKD_MARK + ilDate(nowMs);
    body = { s: S_OK, safety: (okn ? [OKN_MARK + okn, okd] : [okd]).concat(rest).join('\n') };
  } else if (act === 'reject') {
    const why = clean(whyRaw || '', 200);
    if (!why) return { err: 'why' };
    const rest = String(d.row.safety || '').split('\n').filter((x) => x && x.indexOf(REJ_MARK) !== 0);
    body = { s: S_REJ, safety: [REJ_MARK + why].concat(rest).join('\n') };
  } else return { err: 'act' };
  // Only while still pending: a decision made meanwhile in the app (or a second click) is never overwritten.
  const r = await fetch(SB + '/rest/v1/ptw?id=eq.' + encodeURIComponent(d.id) + '&s=eq.' + encodeURIComponent(S_PEND) + (d.row.ver ? '&ver=eq.' + encodeURIComponent(String(d.row.ver)) : ''), { method: 'PATCH',
    headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(body) });
  const got = r.ok ? await r.json().catch(() => null) : null;
  if (!r.ok) return { err: 'save' };
  if (Array.isArray(got) && !got.length) return { err: 'gone' };
  // Maintenance hears about it by mail (05/11/2026): the notes and the link. A failed mail never undoes the decision.
  let mailed = null;
  try { mailed = await decisionMail(env, d, act, clean(whyRaw || '', 200), nowMs, mailDeps); } catch (e) { mailed = { error: String((e && e.message) || e).slice(0, 80) }; }
  // The signed permit (stage B): after the decision is saved and maintenance told; it never undoes the approval.
  const permit = act === 'approve' ? await permitLater(env, d.id, false, nowMs, bg) : '';
  return { s: body.s, safety: body.safety !== undefined ? body.safety : String(d.row.safety || ''), mailed, permit };
}
async function submitDecide(env, form, nowMs, bg) {
  const tok = String(form.get('a') || '').slice(0, 300), act = String(form.get('act') || '');
  const d = await decideRow(env, tok, nowMs);
  if (d.error) return decideErr(d.error);
  // The version Michael saw (security review 05/11/2026): maintenance may send the list again between his reading and
  // his click; the decision is about what he read, so a changed work is shown again instead. A Friday already past
  // is not approved from the mail.
  const v = String(form.get('v') || '');
  if (d.row.ver && v !== String(d.row.ver)) return page('\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e9\u05ea\u05e0\u05ea\u05d4', '<p>\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3\u05db\u05e0\u05d5 \u05d0\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d0\u05d7\u05e8\u05d9 \u05e9\u05e4\u05ea\u05d7\u05ea \u05d0\u05ea \u05d4\u05d3\u05e3. \u05e4\u05ea\u05d7 \u05e9\u05d5\u05d1 \u05d0\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05de\u05d4\u05de\u05d9\u05d9\u05dc \u05d5\u05e8\u05d0\u05d4 \u05d0\u05ea \u05d4\u05d2\u05e8\u05e1\u05d4 \u05d4\u05d7\u05d3\u05e9\u05d4.</p>', 'err', 409);
  const res = await decideCore(env, d, act, form.get('why') || '', nowMs, bg);
  if (res.err) {
    const e = res.err;
    if (e === 'friday') return page('\u05d4\u05d9\u05d5\u05dd \u05d4\u05d6\u05d4 \u05e2\u05d1\u05e8', '<p>\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05db\u05d1\u05e8 \u05e2\u05d1\u05e8. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d8\u05e4\u05dc \u05d1\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05de\u05e1\u05da \u05d4\u05d9\u05ea\u05e8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4.</p>', 'err', 409);
    if (e === 'state') return page('\u05db\u05d1\u05e8 \u05d8\u05d5\u05e4\u05dc', '<p>\u05de\u05e6\u05d1 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' + esc(d.row.s) + '.</p>', '', 409);
    if (e === 'gate') return page('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d0\u05e9\u05e8', '<p class="red">' + esc(d.w.st.gate.join('; ')) + '</p>', 'err', 409);
    if (e === 'why') return page('\u05e6\u05e8\u05d9\u05da \u05d4\u05e2\u05e8\u05d5\u05ea', '<p>\u05db\u05d3\u05d9 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d4\u05e2\u05e8\u05d5\u05ea \u05e6\u05e8\u05d9\u05da \u05dc\u05db\u05ea\u05d5\u05d1 \u05d0\u05d5\u05ea\u05df. \u05d7\u05d6\u05d5\u05e8 \u05dc\u05d3\u05e3 \u05d4\u05e7\u05d5\u05d3\u05dd.</p>', 'err', 400);
    if (e === 'act') return errPage('\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 400);
    if (e === 'save') return errPage('\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8 \u05d1\u05d2\u05dc\u05dc \u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 503);
    return page('\u05db\u05d1\u05e8 \u05d8\u05d5\u05e4\u05dc', '<p>\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05de\u05de\u05ea\u05d9\u05e0\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8.</p>', '', 409);
  }
  const { mailed, permit } = res;
  const permitLine = !permit ? '' : permit === 'failed' ? '<p class="red">\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4 \u05dc\u05d0 \u05e0\u05d5\u05e6\u05e8\u05d4. \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e0\u05e9\u05de\u05e8, \u05d5\u05d4\u05ea\u05e7\u05dc\u05d4 \u05e0\u05e8\u05e9\u05de\u05d4 (\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d9\u05e6\u05d5\u05e8 \u05d0\u05d5\u05ea\u05d4 \u05e9\u05d5\u05d1).</p>'
    : '<p>' + (permit === 'done' ? '\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4 \u05ea\u05d5\u05d9\u05e7\u05d4 \u05d5\u05e0\u05e9\u05dc\u05d7\u05d4 \u05d1\u05de\u05d9\u05d9\u05dc.' : '\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4 \u05ea\u05ea\u05d5\u05d9\u05e7 \u05d5\u05ea\u05d9\u05e9\u05dc\u05d7 \u05d1\u05de\u05d9\u05d9\u05dc \u05d1\u05d3\u05e7\u05d5\u05ea \u05d4\u05e7\u05e8\u05d5\u05d1\u05d5\u05ea.') + '</p>';
  const mailLine = mailed && mailed.to ? '<p>\u05e0\u05e9\u05dc\u05d7 \u05de\u05d9\u05d9\u05dc \u05dc: ' + esc(mailed.to.join(', ')) +
    (mailed.trial ? ' (\u05e0\u05d9\u05e1\u05d9\u05d5\u05df: \u05e8\u05e7 \u05d0\u05dc\u05d9\u05da, \u05db\u05dc \u05e2\u05d5\u05d3 \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05db\u05d1\u05d5\u05d9)' : '') + '</p>'
    : '<p class="red">\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 (' + esc((mailed && mailed.error) || '') + ').</p>';
  return page(act === 'approve' ? '\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d0\u05d5\u05e9\u05e8\u05d4' : '\u05d4\u05d4\u05e2\u05e8\u05d5\u05ea \u05e0\u05e9\u05dc\u05d7\u05d5 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4',
    '<p><b>' + esc(lineOf(d.w)) + '</b></p><p>'
    + (act === 'approve' ? '\u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05e1\u05d5\u05d2\u05e8 \u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4.'
      : '\u05d4\u05d0\u05d7\u05d6\u05e7\u05d4 \u05d9\u05e8\u05d0\u05d5 \u05d0\u05ea \u05d4\u05d4\u05e2\u05e8\u05d5\u05ea \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8, \u05d9\u05ea\u05e7\u05e0\u05d5 \u05d5\u05d9\u05e9\u05dc\u05d7\u05d5 \u05e9\u05d5\u05d1, \u05d5\u05d9\u05d2\u05d9\u05e2 \u05d0\u05dc\u05d9\u05da \u05de\u05d9\u05d9\u05dc \u05d7\u05d3\u05e9.') + '</p>' + mailLine + permitLine, 'ok', 200);
}

// The decision to maintenance (05/11/2026): approved (with Michael's notes, if any) or back for a fix with his notes, and
// the week's link either way (fix and send again / close the permit at the end). To the weekly list only while the
// weekly mail is on (works_mail_on + works_mail_to); until then to Michael's own mailbox, marked as a trial.
export const DECIDE_SUBJECT = (ok, w, friday) => (ok ? '\u05d0\u05d5\u05e9\u05e8\u05d4: ' : '\u05dc\u05ea\u05d9\u05e7\u05d5\u05df: ') + String(w.desc || '').slice(0, 60) + ' (\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ')';
export function decisionHtml(ok, w, friday, note, url) {
  const p = (x, st) => '<p style="margin:0 0 10px' + (st || '') + '">' + x + '</p>';
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937">'
    + p('\u05e9\u05dc\u05d5\u05dd,') + (ok ? condBlock(w.st) : '')
    + p((ok ? '\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d0\u05d5\u05e9\u05e8\u05d4: ' : '\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05d6\u05e8\u05d4 \u05d0\u05dc\u05d9\u05db\u05dd \u05dc\u05ea\u05d9\u05e7\u05d5\u05df: ') + '<b>' + esc(lineOf(w)) + '</b>, \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '.')
    + (note ? p('<b>\u05d4\u05e2\u05e8\u05d5\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4: </b>' + esc(note), ok ? '' : ';color:#b91c1c') : '')
    + p(ok ? '\u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05e1\u05d5\u05d2\u05e8 \u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.'
      : '\u05de\u05ea\u05e7\u05e0\u05d9\u05dd \u05d5\u05e9\u05d5\u05dc\u05d7\u05d9\u05dd \u05e9\u05d5\u05d1 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8, \u05e2\u05d3 \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '. \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05d5\u05d6\u05e8\u05ea \u05d0\u05dc\u05d9\u05d9 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8.')
    + '<p style="margin:0 0 14px"><a href="' + esc(url) + '" style="display:inline-block;background:#1e3a8a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">\u05dc\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea</a></p>'
    + SITE.signature + '</div>';
}
async function decisionMail(env, d, act, note, nowMs, deps) {
  const ok = act === 'approve';
  let on = '', raw = null;
  try { on = String(await stateGet(env, 'works_mail_on') || '').trim(); raw = await stateGet(env, 'works_mail_to'); } catch (e) { on = ''; }
  const list = on === 'true' ? mailList(raw) : null;
  const tok = await makeWorksToken(env, d.friday, nowMs);
  if (!tok) throw new Error('no secret');
  const od = await deps.accessToken(env);
  if (!od || !od.email) throw new Error('no connected mailbox');
  const to = list ? list.to : [od.email], cc = list ? list.cc : [];
  await sendOut(deps, od.token, to, cc, (list ? '' : TRY_PREFIX) + DECIDE_SUBJECT(ok, d.w, d.friday), decisionHtml(ok, d.w, d.friday, note, worksUrl(tok)), [], !!list);
  return { to, trial: !list };
}

// ---- the signed permit (stage B, 05/11/2026) ----
// To maintenance with a copy to Michael: server_state works_permit_to ({to: [], cc: []}, company domain only, like
// works_mail_to), only while works_mail_on is "true"; otherwise to Michael's own mailbox, marked as a trial. The closed
// version: to Michael only. A failure of any step: server_state works_permit_err, never a change to the decision.
export const PERMIT_TO = 'works_permit_to', PERMIT_ERR = 'works_permit_err';
export const PERMIT_INLINE_MS = 25000;
export const PERMIT_SUBJECT = (w, friday, closed) => (closed ? '\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e1\u05d2\u05d5\u05e8\u05d4: ' : '\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d7\u05ea\u05d5\u05de\u05d4: ') + String(w.desc || '').replace(/\s+/g, ' ').slice(0, 60) + ' (\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ')';
export function permitHtml(w, friday, closed, name, webUrl, attached) {
  const p = (x, st) => '<p style="margin:0 0 10px' + (st || '') + '">' + x + '</p>';
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937">'
    + p('\u05e9\u05dc\u05d5\u05dd,') + condBlock(w.st)
    + p((closed ? '\u05de\u05e6\u05d5\u05e8\u05e4\u05ea \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05e1\u05d2\u05d5\u05e8\u05d4 (\u05e9\u05e2\u05ea \u05d4\u05e1\u05d9\u05d5\u05dd \u05d5\u05de\u05d9 \u05e1\u05d2\u05e8) \u05e9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' : '\u05de\u05e6\u05d5\u05e8\u05e4\u05d5\u05ea \u05d4\u05e8\u05e9\u05d0\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d5\u05d4\u05e8\u05e9\u05d0\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, \u05d7\u05ea\u05d5\u05de\u05d5\u05ea, \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4: ') + '<b>' + esc(lineOf(w)) + '</b>, \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '.')
    + (closed ? '' : p('\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e0\u05de\u05e6\u05d0\u05ea \u05d1\u05d0\u05ea\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d6\u05de\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4. \u05d1\u05e1\u05d9\u05d5\u05dd, \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05e1\u05d5\u05d2\u05e8 \u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea.'))
    + (attached ? p('\u05d4\u05e7\u05d5\u05d1\u05e5: ' + esc(name) + ' (\u05de\u05ea\u05d5\u05d9\u05e7 \u05d2\u05dd \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d4\u05e8\u05e9\u05d0\u05d5\u05ea \u05d4\u05d7\u05ea\u05d5\u05de\u05d5\u05ea).', ';color:#374151')
      : p('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05d2\u05d3\u05d5\u05dc \u05dc\u05e6\u05d9\u05e8\u05d5\u05e3. \u05d4\u05d5\u05d0 \u05de\u05ea\u05d5\u05d9\u05e7 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d4\u05e8\u05e9\u05d0\u05d5\u05ea \u05d4\u05d7\u05ea\u05d5\u05de\u05d5\u05ea: ' + (webUrl ? '<a href="' + esc(webUrl) + '">' + esc(name) + '</a>' : esc(name)) + '.'))
    + SITE.signature + '</div>';
}
// The filed path on the row: one line, replaced on a rerun; only while the row is as it was read (a closing between the
// read and this write is never overwritten: the row is read again once).
// allowed (11/12/2026, security review): the states the permit is still valid in. A manager change sends an approved work
// back to pending (ptw_open_gate v3) while the PDF is built; then the mark is not written and 'withdrawn' comes back.
async function markPermit(env, row, mark, path, allowed) {
  let cur = row;
  for (let i = 0; i < 2; i++) {
    if (i) { const rr = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(row.id) + '&select=safety,s,ver'); cur = rr && rr[0]; if (!cur) return false; if (allowed && allowed.indexOf(cur.s) < 0) return 'withdrawn'; }
    const lines = String(cur.safety || '').split('\n').filter((x) => x && x.indexOf(mark) !== 0).concat([mark + path]);
    const r = await fetch(SB + '/rest/v1/ptw?id=eq.' + encodeURIComponent(row.id) + '&s=eq.' + encodeURIComponent(cur.s) + (cur.ver ? '&ver=eq.' + encodeURIComponent(String(cur.ver)) : ''), { method: 'PATCH',
      headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ safety: lines.join('\n') }) });
    if (!r.ok) return false;
    const got = await r.json().catch(() => null);
    if (!Array.isArray(got) || got.length) return true;
  }
  return false;
}
// One permit: closed = the closed version (the row must be closed); else the approved one (approved or closed).
// deps = {accessToken, sendMailTo}. Returns {ok, path, spot, recorded, mailed: {to, cc, trial, attached} | {error}}.
export async function permitRun(env, id, closed, nowMs, deps, ownerOnly) {
  const m = WK_ID_RE.exec(String(id || ''));
  if (!m) return { ok: false, error: 'bad id' };
  const friday = m[1];
  const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(id) + '&select=' + WEEK_COLS + ',ver');
  const row = rows && rows[0];
  if (!row) return { ok: false, error: 'missing' };
  if (closed ? row.s !== S_CLOSED : [S_OK, S_CLOSED].indexOf(row.s) < 0) return { ok: false, error: 'status: ' + row.s };
  const w = rowToWork(row, friday);
  const od = await deps.accessToken(env);
  if (!od || !od.token || !od.email) return { ok: false, error: 'no connected mailbox' };
  const b = await buildPermit(env, SB, od.token, { w, num: row.num, friday, closed, nowMs, kinds: CATS, loto: LOTO });
  const valid = closed ? [S_CLOSED] : [S_OK, S_CLOSED];
  const recorded = await markPermit(env, row, closed ? PERMIT_C_MARK : PERMIT_MARK, b.path, valid).catch(() => false);
  // 11/12/2026 (security review): the signed permit goes out only while the work is still approved; a change in the app
  // that sent it back to pending in the meantime stops the mail (the PDF stays filed, the next approval files a new one).
  if (recorded === 'withdrawn') return { ok: false, error: 'withdrawn', path: b.path };
  if (!recorded) {
    const again = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(id) + '&select=s');
    if (!again || !again[0] || valid.indexOf(again[0].s) < 0) return { ok: false, error: 'withdrawn', path: b.path };
  }
  let list = null;
  if (!closed && !ownerOnly) {
    try { if (String(await stateGet(env, 'works_mail_on') || '').trim() === 'true') list = mailList(await stateGet(env, PERMIT_TO)); } catch (e) { list = null; }
  }
  const me = String(od.email).toLowerCase();
  const to = list ? list.to : [me], cc = list ? list.cc.filter((x) => x !== me && to.indexOf(x) < 0).concat(to.indexOf(me) < 0 ? [me] : []) : [];
  const attached = b.bytes.length <= ATTACH_MAX;
  let mailed;
  try {
    await sendOut(deps, od.token, to, cc, (list || closed ? '' : TRY_PREFIX) + PERMIT_SUBJECT(w, friday, closed), permitHtml(w, friday, closed, b.name, b.webUrl, attached), attached ? [pdfAttachment(b.name, b.bytes)] : [], !!list);
    mailed = { to, cc, trial: !list && !closed, attached };
  } catch (e) { mailed = { error: String((e && e.message) || e).slice(0, 120) }; }
  return { ok: true, path: b.path, spot: b.spot, missing: b.missing, recorded, mailed };
}
// Pure: the error key after a good run of the same work (24/12/2026: it was never cleared and read as a current failure).
// The old value stays beside it as last. null = leave it: no error, another work, an error newer than this run, the closed
// version failed and only the approved one ran, or a mail to maintenance failed and this run mailed Michael only.
export function permitErrClear(raw, id, closed, startMs, ownerOnly, nowMs) {
  const v = parseJson(raw);
  if (!v || !v.error || v.id !== id || Date.parse(v.at) > startMs || (v.closed && !closed)) return null;
  if (ownerOnly && !closed && !v.closed && String(v.error).indexOf('mail: ') === 0) return null;
  return JSON.stringify({ at: new Date(nowMs).toISOString(), error: null, last: { id: v.id, closed: v.closed, at: v.at, error: v.error } });
}
const permitFault = (r) => (!r.ok ? r.error : r.mailed && r.mailed.error ? 'mail: ' + r.mailed.error : !r.recorded ? 'not recorded on the row: ' + r.path : '');
async function permitCleared(env, id, closed, startMs, ownerOnly) {
  try {
    await stateCas(sbFrom(env), sbH(env, { 'Content-Type': 'application/json' }), PERMIT_ERR,
      (cur) => { const v = permitErrClear(cur, id, closed, startMs, ownerOnly, Date.now()); return v ? { value: v } : { write: false }; }, () => tmo(10000));
  } catch (e) { /* the permit is filed; the old error stays */ }
}
// Never throws: a failure (or a filed permit whose mail did not go) is kept in server_state for Michael and the agents.
async function permitJob(env, id, closed, nowMs) {
  let r;
  try { r = await permitRun(env, id, closed, nowMs, mailDeps); } catch (e) { r = { ok: false, error: String((e && e.message) || e).slice(0, 200) }; }
  const err = permitFault(r);
  if (!err) await permitCleared(env, id, !!closed, nowMs, false);
  else { try { await stateSet(env, PERMIT_ERR, JSON.stringify({ id, closed: !!closed, at: new Date(nowMs).toISOString(), error: String(err).slice(0, 200) })); } catch (e) { /* nothing more to do */ } }
  return r;
}
// After the answer when the platform allows it (waitUntil), else inline with a cap. 'later' | 'done' | 'failed'.
async function permitLater(env, id, closed, nowMs, bg) {
  const job = permitJob(env, id, closed, nowMs);
  if (bg) { bg(job); return 'later'; }
  let t;
  const r = await Promise.race([job, new Promise((res) => { t = setTimeout(() => res({ ok: false, error: 'timeout' }), PERMIT_INLINE_MS); })]);
  clearTimeout(t);
  return r.ok ? 'done' : 'failed';
}
// routine-db op works_permit (testing and recovery): one work again; the same recipients rule.
export async function worksPermit(env, id, closed, deps) {
  SB = sbFrom(env);
  // The routine-db op: Michael's mailbox only, marked as a trial (security review 05/11/2026: mail to a person waits for him).
  const start = Date.now();
  const r = await permitRun(env, id, !!closed, start, deps, true);
  if (!permitFault(r)) await permitCleared(env, id, !!closed, start, true);
  return r;
}

// ---- Michael's conditions on a work, filled by the WhatsApp assistant (03/12/2026, DECISIONS "\u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d4\u05e8\u05e9\u05d0\u05d4") ----
// Maintenance sent a work with measures or the fire watch missing. Michael tells the assistant (text or voice) what to
// add; the assistant asks with routine-db works_cond_ask, which checks that every value is in Michael's own recent
// messages (condSaid) and that a person's name is a worker (fwMatch), and shows him the permit as it will go out. Only his
// tap on that very message approves, signs and sends it (wa-hook fastWorksCond -> worksCondApprove): one write, guarded by
// the row's version (condFp), through the same decideCore as the mail link and the app. The conditions are a line
// COND_MARK in ptw.safety; the mail to maintenance shows them first (condBlock), the PDF under the description
// (_permit.js), and closing the permit in the link needs the supervisor to confirm they were done (closeCheck).
export const COND_MARK = '[\u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4] ';
export const COND_TITLE = '\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05e7\u05d1\u05e2 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea';
export const COND_MAX = 8, COND_LEN = 200, FW_LEN = 60;
const NIKUD = /[\u0591-\u05c7]/g, INVIS = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
export const condNorm = (s) => String(s || '').replace(INVIS, '').replace(NIKUD, '').replace(/["'\u05f3\u05f4\u201c\u201d\u2018\u2019.,;:()\[\]\-_/\\!?*]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
// Refutation 03/12/2026 (run, not read): a negation up to three words before the phrase, also with a prefix letter
// ("\u05e9\u05d0\u05e1\u05d5\u05e8", "\u05d5\u05e9\u05dc\u05d0"), "\u05dc\u05d4\u05d9\u05de\u05e0\u05e2 \u05de...", a phrase he asked as a question, and a "no" right after it ("...? \u05de\u05de\u05e9 \u05dc\u05d0",
// "..., \u05d0\u05e0\u05d9 \u05dc\u05d0 \u05de\u05e1\u05db\u05d9\u05dd") are the opposite of what he said.
const COND_NEG = ['\u05dc\u05d0', '\u05d0\u05dc', '\u05d0\u05d9\u05df', '\u05d1\u05dc\u05d9', '\u05dc\u05dc\u05d0', '\u05d0\u05e1\u05d5\u05e8', '\u05d0\u05e1\u05d5\u05e8\u05d4', '\u05d0\u05e1\u05d5\u05e8\u05d9\u05dd', '\u05de\u05d1\u05dc\u05d9', '\u05dc\u05d4\u05d9\u05de\u05e0\u05e2', '\u05d4\u05d9\u05de\u05e0\u05e2', '\u05d4\u05d9\u05de\u05e0\u05e2\u05d5', '\u05ea\u05d9\u05de\u05e0\u05e2', '\u05e0\u05de\u05e0\u05e2', '\u05dc\u05de\u05e0\u05d5\u05e2', '\u05d1\u05de\u05e7\u05d5\u05dd', '\u05d7\u05d5\u05e5',
  // security review 20/12/2026 (#3685): a measure he gave up or someone else's claim ("\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d5\u05d5\u05ea\u05e8 \u05e2\u05dc \u05de\u05d8\u05e3", "\u05d4\u05e7\u05d1\u05dc\u05df \u05d8\u05d5\u05e2\u05df \u05e9\u05e6\u05e8\u05d9\u05da \u05de\u05d8\u05e3") is not his ask
  '\u05dc\u05d5\u05d5\u05ea\u05e8', '\u05d5\u05d9\u05ea\u05e8\u05ea\u05d9', '\u05d5\u05d5\u05d9\u05ea\u05e8\u05ea\u05d9', '\u05de\u05d5\u05d5\u05ea\u05e8', '\u05de\u05d5\u05d5\u05ea\u05e8\u05d9\u05dd', '\u05d5\u05d9\u05ea\u05d5\u05e8', '\u05d1\u05d9\u05d8\u05dc\u05ea\u05d9', '\u05dc\u05d1\u05d8\u05dc', '\u05de\u05d1\u05d8\u05dc', '\u05d1\u05d8\u05dc', '\u05d8\u05d5\u05e2\u05df', '\u05d8\u05d5\u05e2\u05e0\u05ea', '\u05d8\u05d5\u05e2\u05e0\u05d9\u05dd', '\u05d8\u05e2\u05df'];
const PFX = /^[\u05d5\u05d1\u05dc\u05d4\u05de\u05e9\u05db]{1,2}(?=[\u05d0-\u05ea]{2})/;
const isNeg = (x) => COND_NEG.indexOf(x) >= 0 || COND_NEG.indexOf(x.replace(PFX, '')) >= 0;
const AFTER_NO = ['\u05dc\u05d0', '\u05de\u05de\u05e9', '\u05d1\u05e9\u05d5\u05dd', '\u05d0\u05d5\u05e4\u05df', '\u05d0\u05e0\u05d9', '\u05de\u05e1\u05db\u05d9\u05dd', '\u05de\u05e1\u05db\u05d9\u05de\u05d4', '\u05d7\u05e1', '\u05d5\u05d7\u05dc\u05d9\u05dc\u05d4', '\u05dc\u05e2\u05d5\u05dc\u05dd', '\u05d1\u05d8\u05d5\u05d7', '\u05db\u05df', '\u05de\u05de\u05e9'];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The message in clauses, each with the mark that ends it.
const clauses = (t) => {
  const raw = String(t || '').replace(INVIS, ''), out = [];
  const re = /([^.?!\n;,:]*)([.?!\n;,:]*)/g;
  let m;
  while ((m = re.exec(raw)) && m[0]) out.push({ n: condNorm(m[1]), end: m[2] });
  return out.filter((c) => c.n || c.end);
};
// Two negations that are an ask ("\u05d0\u05dc \u05ea\u05e9\u05db\u05d7 \u05de\u05d8\u05e3", "\u05d0\u05d9\u05df \u05dc\u05d5\u05d5\u05ea\u05e8 \u05e2\u05dc \u05de\u05d8\u05e3"), and a cancelled energy source next to an ask
// ("\u05d9\u05e9 \u05dc\u05d1\u05d8\u05dc \u05d7\u05e9\u05de\u05dc \u05d5\u05dc\u05d4\u05e6\u05d9\u05d1 \u05de\u05d8\u05e3"), 24/12/2026. A closed list (lesson 327): the words before the phrase are exactly one of the
// frames, and every other word of the whole message is in ASK_WORDS. Any word not known ("\u05d1\u05e2\u05e6\u05dd \u05e2\u05d6\u05d5\u05d1", "\u05e0\u05d7\u05d5\u05dd \u05d0\u05de\u05e8") or a
// question mark = not his ask, as before.
const ASK_VERB = '\u05dc\u05d4\u05d1\u05d9\u05d0|\u05dc\u05e9\u05d9\u05dd|\u05dc\u05d4\u05e6\u05d9\u05d1|\u05dc\u05d4\u05d5\u05e1\u05d9\u05e3|\u05dc\u05d4\u05db\u05d9\u05df';
const ASK_FRAMES = '[\u05d5]?(?:(?:\u05d0\u05dc \u05ea\u05e9\u05db\u05d7|\u05d0\u05dc \u05ea\u05e9\u05db\u05d7\u05d5|\u05d0\u05dc \u05ea\u05e9\u05db\u05d7\u05d9|\u05dc\u05d0 \u05dc\u05e9\u05db\u05d5\u05d7)(?: (?:' + ASK_VERB + '))?(?: \u05d0\u05ea)?'
  + '|(?:\u05d0\u05d9\u05df|\u05d0\u05e1\u05d5\u05e8|\u05dc\u05d0|\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8) \u05dc\u05d5\u05d5\u05ea\u05e8 \u05e2\u05dc|(?:\u05d0\u05dc \u05ea\u05d5\u05d5\u05ea\u05e8|\u05d0\u05dc \u05ea\u05d5\u05d5\u05ea\u05e8\u05d5|\u05d0\u05dc \u05ea\u05d5\u05d5\u05ea\u05e8\u05d9|\u05dc\u05d0 \u05de\u05d5\u05d5\u05ea\u05e8\u05d9\u05dd) \u05e2\u05dc)';
const ASK_CUT = '(?:(?:\u05d9\u05e9|\u05e6\u05e8\u05d9\u05da|\u05d7\u05d5\u05d1\u05d4|\u05e0\u05d0) )?\u05dc\u05d1\u05d8\u05dc (?:\u05d0\u05ea )?\u05d4?(?:\u05d7\u05e9\u05de\u05dc|\u05de\u05ea\u05d7|\u05e7\u05d9\u05d8\u05d5\u05e8|\u05d2\u05d6)';
const ASK_FRAME = new RegExp('^(?:(.*?) )??(?:' + ASK_FRAMES + '|' + ASK_CUT + ' \u05d5(?:' + ASK_VERB + ')(?: \u05d0\u05ea)?)$');
const ASK_FRAME_CUT = new RegExp('^(?:(.*?) )??' + ASK_CUT + '$'), ASK_STARTS = new RegExp('^(?:' + ASK_VERB + ')(?= |$)');
const ASK_WORDS = new RegExp('^[\u05d5\u05d4\u05d1\u05dc]{0,2}(?:\u05e0\u05d0|\u05d1\u05d1\u05e7\u05e9\u05d4|\u05ea\u05d5\u05d3\u05d4|\u05e8\u05d1\u05d4|\u05e9\u05dc\u05d5\u05dd|\u05d1\u05d5\u05e7\u05e8|\u05d8\u05d5\u05d1|\u05ea\u05d0\u05e9\u05e8|\u05ea\u05d0\u05e9\u05e8\u05d5|\u05ea\u05d5\u05e1\u05d9\u05e3|\u05ea\u05d5\u05e1\u05d9\u05e4\u05d5|\u05ea\u05e0\u05d0\u05d9|\u05ea\u05e0\u05d0\u05d9\u05dd|\u05d0\u05ea|\u05e9\u05dc|\u05e2\u05dc|\u05d9\u05d3|\u05dc\u05d9\u05d3|\u05dc\u05e4\u05e0\u05d9|\u05d4\u05d9\u05ea\u05e8|\u05d4\u05e8\u05e9\u05d0\u05d4|\u05e2\u05d1\u05d5\u05d3\u05d4|\u05e8\u05d9\u05ea\u05d5\u05da|\u05d0\u05ea\u05e8|\u05d2\u05d2|\u05e7\u05e8\u05d1\u05ea|\u05de\u05e7\u05d5\u05dd'
  + '|\u05de\u05d8\u05e3|\u05de\u05d8\u05e4\u05d9\u05dd|\u05db\u05d9\u05d1\u05d5\u05d9|\u05d0\u05e9|\u05e9\u05de\u05d9\u05db\u05d4|\u05e9\u05de\u05d9\u05db\u05d5\u05ea|\u05e9\u05de\u05d9\u05db\u05ea|\u05e8\u05ea\u05de\u05d4|\u05e8\u05ea\u05de\u05ea|\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea|\u05e7\u05d5|\u05d7\u05d9\u05d9\u05dd|\u05d2\u05d9\u05d3\u05d5\u05e8|\u05e9\u05d9\u05dc\u05d5\u05d8|' + ASK_VERB + ')$');
const askWords = (n) => String(n || '').split(' ').filter(Boolean).every((x) => ASK_WORDS.test(x));
function askFrame(cs, i, at, hit, p) {
  if (cs.some((c, k) => /\?/.test(c.end) || (k !== i && !askWords(c.n)))) return false;
  const n = cs[i].n, pre = hit.trim().slice(0, -p.length), before = n.slice(0, at).trim();
  if (!askWords(n.slice(at + hit.length))) return false;
  const f = pre === '' || pre === '\u05d4' ? ASK_FRAME.exec(before) : (pre === '\u05d5' && ASK_STARTS.test(p) ? ASK_FRAME_CUT.exec(before) : null);
  return !!f && askWords(f[1]);
}
// A phrase Michael said: the whole phrase, as words, in one of his messages, with a prefix letter or two (\u05d5, \u05d4, \u05d1, \u05dc, \u05de,
// \u05e9, \u05db) allowed before it ("\u05d5\u05dc\u05e9\u05d9\u05dd \u05de\u05d8\u05e3" holds "\u05dc\u05e9\u05d9\u05dd \u05de\u05d8\u05e3"); not negated, not a question, not followed by a "no".
// pfx: which prefix letters may come before it (a name takes only \u05d5).
export function condSaid(texts, phrase, pfx) {
  const p = condNorm(phrase);
  if (!p) return false;
  const re = new RegExp('(^| )[' + (pfx || '\u05d5\u05d1\u05dc\u05d4\u05de\u05e9\u05db') + ']{0,2}' + reEsc(p) + '(?= |$)', 'g');
  return (texts || []).some((t) => {
    const cs = clauses(t);
    return cs.some((c, i) => {
      if (/\?/.test(c.end)) return false;
      const nx = cs[i + 1], prev = cs[i - 1];
      if (nx && nx.n && nx.n.split(' ').every((x) => AFTER_NO.indexOf(x) >= 0) && nx.n.split(' ').some((x) => x === '\u05dc\u05d0')) return false;
      if (prev && prev.n && prev.n.split(' ').length <= 2 && prev.n.split(' ').every(isNeg)) return false;
      for (const m of c.n.matchAll(re)) {
        const before = c.n.slice(0, m.index).trim().split(' ').filter(Boolean).slice(-3);
        if (!before.some(isNeg)) return true;
        if (!pfx && askFrame(cs, i, m.index, m[0], p)) return true;
      }
      return false;
    });
  });
}
// A measure of the form (CATS items): two words of it in a row as he said them ("\u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05d3\u05dc\u05d9\u05e7\u05d9\u05dd", "\u05e7\u05d5 \u05d7\u05d9\u05d9\u05dd"), or one of the
// few words that name one measure alone ("\u05de\u05d8\u05e3", "\u05e8\u05ea\u05de\u05d4"); each by condSaid, so "\u05d1\u05dc\u05d9 \u05de\u05d8\u05e3" is not a measure (refutation
// 03/12/2026: one word of any kind matched "\u05d1\u05d0\u05ea\u05e8", "\u05d7\u05d9\u05d9\u05dd", "\u05d0\u05d9\u05e9\u05d9").
const ITEM_WORDS = ['\u05de\u05d8\u05e3', '\u05de\u05d8\u05e4\u05d9\u05dd', '\u05e8\u05ea\u05de\u05d4', '\u05e8\u05ea\u05de\u05ea', '\u05e7\u05e1\u05d3\u05d4', '\u05e4\u05d9\u05d2\u05d5\u05dd', '\u05e9\u05d9\u05dc\u05d5\u05d8', '\u05d2\u05d9\u05d3\u05d5\u05e8', '\u05d1\u05d6\u05d5\u05d2\u05d5\u05ea', '\u05d3\u05dc\u05d9\u05e7\u05d9\u05dd', '\u05e1\u05d5\u05dc\u05de\u05d5\u05ea', '\u05d1\u05d9\u05d6\u05d5\u05d3', '\u05e7\u05e1\u05d3\u05d5\u05ea'];
export function itemSaid(texts, label) {
  const w = condNorm(label).split(' ');
  const keys = [];
  for (let i = 0; i + 1 < w.length; i++) keys.push(w[i] + ' ' + w[i + 1]);
  w.forEach((x) => { if (ITEM_WORDS.indexOf(x) >= 0) keys.push(x); });
  if (w.length === 1) keys.push(w[0]);
  return keys.some((k) => condSaid(texts, k));
}
// The fire watch as Michael said it: the name, with only \u05d5 before it, in a message that speaks of the fire watch
// (refutation 03/12/2026: "\u05d1\u05e6\u05d3 \u05d4\u05de\u05d6\u05e8\u05d7\u05d9 \u05e9\u05dc \u05d4\u05d2\u05d2" gave the worker "\u05de\u05d6\u05e8\u05d7\u05d9").
export function fwSaid(texts, name) {
  return (texts || []).filter((t) => /(^| )[\u05d5]?(\u05e6\u05d5\u05e4\u05d4|\u05e6\u05d5\u05e4\u05ea|\u05e6\u05d5\u05e4\u05d9|\u05e9\u05d5\u05de\u05e8 \u05d0\u05e9|\u05e9\u05de\u05d9\u05e8\u05ea \u05d0\u05e9)/.test(condNorm(t))).some((t) => condSaid([t], name, '\u05d5'));
}
// The fire watch (a person): the workers of emp first; one match there (an exact one wins) is the name, more than one is
// "many" whatever maintenance typed. Only when no worker matches, the work's own workers (a contractor's) typed by
// maintenance count, and only when they look like a name (security review 03/12/2026). Every word of the name given is a
// word of the match. { name } | { error: 'not_found' | 'many', near: [names] }.
export const nameLike = (x) => !!x && x.length <= 40 && !/\d/.test(x) && x.split(/\s+/).length <= 4;
function poolMatch(q, pool) {
  const qw = q.split(' ');
  const exact = pool.filter((n) => condNorm(n) === q);
  if (exact.length === 1) return { name: exact[0] };
  const hit = pool.filter((n) => { const nw = condNorm(n).split(' '); return qw.every((x) => nw.indexOf(x) >= 0); });
  if (hit.length === 1) return { name: hit[0] };
  if (hit.length > 1) return { error: 'many', near: hit.slice(0, 6) };
  return null;
}
export function fwMatch(name, empNames, wkr) {
  const q = condNorm(name);
  if (!q || q.length < 2) return { error: 'not_found', near: [] };
  const emp = Array.from(new Set((empNames || []).map((x) => String(x || '').trim()).filter(Boolean)));
  const own = Array.from(new Set(String(wkr || '').split(/[,;\n]/).map((x) => x.trim()).filter(nameLike)));
  const r = poolMatch(q, emp) || poolMatch(q, own);
  if (r) return r;
  const qw = q.split(' ');
  const near = emp.concat(own).filter((n) => condNorm(n).split(' ').some((x) => qw.indexOf(x) >= 0 || (x.length >= 3 && qw.some((y) => y.length >= 3 && (x.indexOf(y) === 0 || y.indexOf(x) === 0))))).slice(0, 6);
  return { error: 'not_found', near };
}
// What the ask may change and what Michael's tap signs: the row as it was when he was asked.
export function condFp(r) {
  return JSON.stringify(['id', 'ver', 's', 'safety', 'desc', 'sup', 'wkr', 'con', 'area', 'dep', 'ds', 'de', 'ts', 'te'].map((k) => (r && r[k] !== undefined ? r[k] : null)));
}
// Pure: the work with Michael's additions. a = { items: { kind: [index of CATS item] }, fw, cond: [lines] }.
// { st } (the new state: gate and notes again, "no measure" flags gone where a measure is now ticked) | { error }.
// 22/12/2026 (dev-20261222115751-24oq): fresh = the lines not stored on the work before (only they must be in his recent
// words); cut = lines of the ask that did not get in (over COND_MAX, or marks only), which the ask refuses.
export function condBuild(w, a) {
  const items = a.items && typeof a.items === 'object' && !Array.isArray(a.items) ? a.items : {};
  for (const k of Object.keys(items)) {
    if (w.cats.indexOf(k) < 0) return { error: 'items: ' + k + ' is not a kind of this work (' + w.cats.join(', ') + ')' };
    const l = items[k];
    if (!Array.isArray(l) || !l.length || l.some((i) => !Number.isInteger(i) || i < 0 || i >= BLK[k].items.length)) return { error: 'items.' + k + ': indexes 0-' + (BLK[k].items.length - 1) };
  }
  const fw = a.fw === undefined || a.fw === null ? '' : clean(a.fw, FW_LEN + 1);
  if (fw && (w.cats.indexOf('hot') < 0 || fw.length > FW_LEN)) return { error: 'fw: only on hot work, up to ' + FW_LEN + ' characters' };
  const cond = a.cond === undefined ? [] : a.cond;
  if (!Array.isArray(cond) || cond.length > COND_MAX) return { error: 'cond: a list of up to ' + COND_MAX + ' lines' };
  const lines = cond.map((x) => noSemi(clean(x, COND_LEN + 1).replace(/[\r\n]+/g, ' ')));
  if (lines.some((x) => x.length < 3 || x.length > COND_LEN)) return { error: 'cond: each line 3-' + COND_LEN + ' characters' };
  if (!Object.keys(items).length && !fw && !lines.length) return { error: 'nothing to add' };
  const st = JSON.parse(JSON.stringify(w.st));
  for (const k of Object.keys(items)) {
    const x = st.chk[k] || { items: [] };
    x.items = Array.from(new Set((x.items || []).concat(items[k]))).sort((p, q) => p - q);
    st.chk[k] = x;
    if (st.blocks.indexOf(k) < 0) st.blocks.push(k);
  }
  if (fw) { st.chk.hot = st.chk.hot || { items: [] }; st.chk.hot.fw = fw; }
  const had = new Set((st.cond || []).map(condNorm));
  if (lines.length) st.cond = condMerge(st.cond, lines); // 20/12/2026: the contractor's conditions (ctrCondFor) stay
  const now = new Set((st.cond || []).map(condNorm));
  const fresh = (st.cond || []).filter((x) => !had.has(condNorm(x))), cut = lines.filter((x) => !now.has(condNorm(x)));
  const none = (k) => BLK[k].t + ': \u05dc\u05d0 \u05e1\u05d5\u05de\u05df \u05d0\u05e3 \u05d0\u05de\u05e6\u05e2\u05d9 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea';
  st.flags = (st.flags || []).filter((f) => !w.cats.some((k) => f === none(k) && st.chk[k] && ((st.chk[k].items || []).length || st.chk[k].other)));
  const as = assess(st, w.cats, w);
  st.gate = as.gate; st.notes = as.notes;
  return { st, fresh, cut };
}
// Pure: the question Michael taps, the permit as it will go out. k opens the text (two questions never look the same).
export function condAskText(w, friday, st, k, added, fresh) {
  // 22/12/2026: the lines added now are marked when others were already on the work (only the new ones are checked)
  const isNew = (x) => !!fresh && fresh.length < st.cond.length && fresh.indexOf(x) >= 0 ? ' (\u05d7\u05d3\u05e9)' : '';
  const lines = ['[' + k + '] \u05dc\u05d0\u05e9\u05e8 \u05d0\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dd \u05d4\u05ea\u05d5\u05e1\u05e4\u05d5\u05ea \u05e9\u05dc\u05da?', lineOf(w) + ', \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + (w.ts ? ' ' + w.ts + (w.te ? '-' + w.te : '') : '')];
  if (w.sup) lines.push('\u05d0\u05d7\u05e8\u05d0\u05d9: ' + w.sup);
  w.cats.forEach((k) => { if (st.chk[k]) lines.push(blockLine(BLK[k], st.chk[k])); });
  if (st.cond && st.cond.length) { lines.push(COND_TITLE + ':'); st.cond.forEach((x, i) => lines.push((i + 1) + '. ' + x + isNew(x))); }
  if (added) lines.push('\u05d4\u05d5\u05e1\u05e4\u05ea: ' + added);
  if (st.flags && st.flags.length) lines.push('\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4: ' + st.flags.join('; '));
  if (st.notes && st.notes.length) lines.push('\u05d4\u05e2\u05e8\u05d4: ' + st.notes.join('; '));
  lines.push('\u05d1"\u05d1\u05e6\u05e2" \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05d0\u05d5\u05e9\u05e8\u05ea, \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e0\u05d7\u05ea\u05de\u05ea \u05d1\u05e9\u05de\u05da \u05d5\u05e0\u05e9\u05dc\u05d7\u05ea \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05dd \u05d4\u05ea\u05e0\u05d0\u05d9\u05dd. \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d9\u05d0\u05e9\u05e8 \u05d1\u05e1\u05d2\u05d9\u05e8\u05d4 \u05e9\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05d1\u05d5\u05e6\u05e2\u05d5.');
  return lines.join('\n');
}
// The conditions block of a mail to maintenance: first, highlighted.
export function condBlock(st) {
  const c = (st && st.cond) || [], fw = st && st.chk && st.chk.hot && st.chk.hot.fw;
  if (!c.length) return '';
  return '<div style="border:2px solid #b91c1c;background:#fef2f2;border-radius:8px;padding:10px 12px;margin:0 0 12px">'
    + '<p style="margin:0 0 6px;font-weight:700;color:#b91c1c">' + esc(COND_TITLE) + ' (\u05d7\u05d5\u05d1\u05d4 \u05d1\u05e2\u05d1\u05d5\u05d3\u05d4):</p>'
    + '<ol style="margin:0 0 6px;padding-right:22px">' + c.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>'
    + (fw ? '<p style="margin:0 0 6px"><b>\u05e6\u05d5\u05e4\u05d4 \u05d4\u05d0\u05e9:</b> ' + esc(fw) + '</p>' : '')
    + '<p style="margin:0;font-size:13px;color:#374151">\u05d1\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05de\u05d0\u05e9\u05e8 \u05e9\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05d1\u05d5\u05e6\u05e2\u05d5.</p></div>';
}
// Michael's tap (wa-hook fastWorksCond): the ask as kept, the row unchanged since, then the one decision.
export async function worksCondApprove(env, a, nowMs) {
  SB = sbFrom(env);
  const m = WK_ID_RE.exec(String((a && a.id) || ''));
  if (!m) return { err: 'id' };
  const rows = await sbGet(env, 'ptw?id=eq.' + encodeURIComponent(a.id) + '&select=' + WEEK_COLS + ',ver');
  const row = rows && rows[0];
  if (!row) return { err: 'missing' };
  if (condFp(row) !== a.fp) return { err: 'changed' };
  const w = rowToWork(row, m[1]);
  const b = condBuild(w, a);
  if (b.error) return { err: 'bad', why: b.error };
  // a stored shutdown line is not final: decideCore takes them fresh (security review 11/12/2026)
  const bg = b.st.gate.filter((x) => x.indexOf(CG_MARK) !== 0);
  if (bg.length) return { err: 'gate', why: bg.join('; ') };
  const row2 = Object.assign({}, row, { safety: buildSafety(b.st) });
  const d = { id: a.id, row: row2, w: rowToWork(row2, m[1]), friday: m[1] };
  return decideCore(env, d, 'approve', '', nowMs, null);
}

// ---- the 5-minute clock (wa-morning.js watch) ----
// Wednesday from 18:00 Israel: the link to maintenance, only when server_state works_mail_on is "true" (off until
// Michael approves the text) and works_mail_to holds the addresses ({to:[], cc:[]}, the company's domain only;
// kept in the database, not in this public code). Once per Friday (works_mail_last, written after the send).
// Thursday from 12:00: nothing came for this Friday (works_sub) = one WhatsApp to Michael (works_remind_last); only
// while the mail is on. Sunday from 08:00: approved permits of the Friday before that are not closed = one WhatsApp
// (works_open_last), whether the mail is on or not (the permits exist). Outside these hours the tick costs nothing.
export const MAIL_KEYS = ['works_mail_on', 'works_mail_to', 'works_mail_last', 'works_mail_maybe', 'works_maybe_told', 'works_remind_last', 'works_open_last', 'works_mail_mode', 'works_ask_last', STATE_SUB];
export const ilDow = (d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(d));
export const ilHour = (d) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(d));
export const mailDue = (now) => ilDow(now) === 3 && ilHour(now) >= 18 && ilHour(now) < 23;
export const remindDue = (now) => ilDow(now) === 4 && ilHour(now) >= 12 && ilHour(now) < 20;
export const openDue = (now) => ilDow(now) === 0 && ilHour(now) >= 8 && ilHour(now) < 20;
export const MAIL_SUBJECT = (friday) => '\u05e8\u05e9\u05d9\u05de\u05ea \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday);
export function mailHtml(friday, url) {
  const p = (s) => '<p style="margin:0 0 10px">' + s + '</p>';
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937">'
    + p('\u05e9\u05dc\u05d5\u05dd,')
    + p('\u05d0\u05d1\u05e7\u05e9 \u05dc\u05e7\u05d1\u05dc \u05d0\u05ea \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05de\u05ea\u05d5\u05db\u05e0\u05e0\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ', \u05db\u05d3\u05d9 \u05e9\u05d0\u05d5\u05db\u05dc \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d5\u05dc\u05d0\u05e9\u05e8 \u05de\u05e8\u05d0\u05e9 \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea: \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4, \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05de\u05d5\u05ea (\u05e8\u05d9\u05ea\u05d5\u05da, \u05d7\u05d9\u05ea\u05d5\u05da, \u05d4\u05e9\u05d7\u05d6\u05d4), \u05db\u05e0\u05d9\u05e1\u05d4 \u05dc\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3, \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05e9\u05de\u05dc \u05d5\u05d4\u05e0\u05e4\u05d4.')
    + p('\u05dc\u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4: \u05de\u05d4 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4, \u05d0\u05d9\u05e4\u05d4, \u05de\u05d9 \u05de\u05d1\u05e6\u05e2 (\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05de\u05e4\u05e2\u05dc \u05d0\u05d5 \u05e7\u05d1\u05dc\u05df, \u05d5\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05df) \u05d5\u05de\u05d9 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d1\u05de\u05e7\u05d5\u05dd, \u05d5\u05d0\u05de\u05e6\u05e2\u05d9 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea. \u05d1\u05e0\u05d5\u05e1\u05e3: \u05de\u05d9 \u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc \u05d1\u05d0\u05ea\u05e8 \u05d1\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 \u05d5\u05d4\u05e0\u05d9\u05d9\u05d3 \u05e9\u05dc\u05d5.')
    + p('\u05de\u05de\u05dc\u05d0\u05d9\u05dd \u05d4\u05db\u05dc \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d6\u05d4, \u05d2\u05dd \u05de\u05d4\u05d8\u05dc\u05e4\u05d5\u05df, \u05d5\u05de\u05e6\u05e8\u05e4\u05d9\u05dd \u05d1\u05d5 \u05d0\u05ea \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd (\u05ea\u05e2\u05d5\u05d3\u05d5\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd, \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd):')
    + '<p style="margin:0 0 14px"><a href="' + esc(url) + '" style="display:inline-block;background:#1e3a8a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">\u05dc\u05de\u05d9\u05dc\u05d5\u05d9 \u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea</a></p>'
    + p('\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d7\u05d6\u05d5\u05e8 \u05dc\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d5\u05dc\u05ea\u05e7\u05df \u05e2\u05d3 \u05e9\u05d0\u05d0\u05e9\u05e8, \u05d5\u05dc\u05db\u05dc \u05d4\u05de\u05d0\u05d5\u05d7\u05e8 \u05e2\u05d3 \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + '. \u05d1\u05e1\u05d5\u05e3 \u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d0\u05d7\u05e8\u05d0\u05d9 \u05e1\u05d5\u05d2\u05e8 \u05d0\u05ea \u05d4\u05d4\u05d9\u05ea\u05e8 \u05d1\u05d0\u05d5\u05ea\u05d5 \u05e7\u05d9\u05e9\u05d5\u05e8. \u05d0\u05dd \u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05de\u05d9\u05d5\u05d7\u05d3\u05d5\u05ea \u05d1\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9, \u05de\u05e1\u05de\u05e0\u05d9\u05dd \u05d6\u05d0\u05ea \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.')
    // Michael's own Outlook signature, as on every mail the server sends for him (05/11/2026: "with my stamp, Tapugan, title").
    + SITE.signature
    + '</div>';
}
// Reminder and approval (05/11/2026, Michael: "the assistant sends me a reminder that it is time to send, and the moment
// I approve, it is sent"). server_state works_mail_mode: "auto" = the clock mails on Wednesday as before; anything
// else (the default, also when the key is missing) = on Wednesday 18:00 Michael gets one WhatsApp (and, if WhatsApp
// fails, one mail to his own mailbox) with a signed link of its own prefix. Opening the link (GET, which link previews
// and mail scanners also do) only shows what will be sent and to whom; the send is a POST from that page, through
// worksMailNow (mail on, the list in the database, this Friday still open, once per Friday).
export const SEND_PREFIX = 'works-send:v1:', SEND_TTL_DAYS = 3;
export const MODE_AUTO = 'auto';
export function makeSendToken(env, friday, nowMs) { return makeLinkToken(env, SEND_PREFIX, friday, SEND_TTL_DAYS, nowMs); }
export async function readSendToken(env, tok, nowMs) { const r = await readLinkToken(env, SEND_PREFIX, tok, nowMs); return r.error || /^\d{4}-\d{2}-\d{2}$/.test(r.id) ? r : { error: 'bad' }; }
export const sendUrl = (tok) => goUrl(SITE.appUrl, 'send', tok);
const names = (list) => list.to.concat(list.cc).map((x) => x.split('@')[0]).join(', ');
export const askText = (friday, list, url) => '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d4\u05d2\u05d9\u05e2 \u05d4\u05d6\u05de\u05df \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 (\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ') \u05d0\u05dc: ' + names(list) + '.\n\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4 \u05d5\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d1\u05dc\u05d7\u05d9\u05e6\u05d4 \u05d0\u05d7\u05ea: ' + url;
export const ASK_SUBJECT = (friday) => '\u05dc\u05d0\u05d9\u05e9\u05d5\u05e8\u05da: \u05e9\u05dc\u05d9\u05d7\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday);
export function askHtml(friday, list, url) {
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937"><p style="margin:0 0 10px">'
    + esc('\u05d4\u05d2\u05d9\u05e2 \u05d4\u05d6\u05de\u05df \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 (\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ') \u05d0\u05dc: ' + names(list) + '.')
    + '</p><p style="margin:0 0 10px"><a href="' + esc(url) + '" style="display:inline-block;background:#15803d;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">\u05dc\u05d1\u05d3\u05d9\u05e7\u05d4 \u05d5\u05e9\u05dc\u05d9\u05d7\u05d4</a></p></div>';
}
export function mailList(raw) {
  const o = parseJson(raw);
  const ok = (a) => (Array.isArray(a) ? a : []).map((x) => String(x || '').trim().toLowerCase())
    .filter((x) => /^[a-z0-9._-]{1,40}@[a-z0-9.-]{3,60}$/.test(x) && x.endsWith(String(SITE.mailDomain || '').toLowerCase()));
  const to = ok(o && o.to).slice(0, 6), cc = ok(o && o.cc).slice(0, 4);
  return to.length ? { to, cc } : null;
}
// The only call that sends mail from this file (graph-writes-test counts it): the weekly link and the approval mail.
// The signed permit (05/11/2026, DECISIONS "\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4") goes through it too, with the PDF attached.
// save = a mail to maintenance (the weekly link, a decision, a signed permit): kept in Michael's Sent Items for the record
// (05/11/2026, Michael: "it must reach me and also be in Sent Items, for the record"); his own copies are not.
const sendOut = (deps, token, to, cc, subject, html, att, save) => deps.sendMailTo(token, to, cc, subject, html, att || [], save ? { save: true } : undefined);
// The one place that mails the link: the weekly mail and Michael's trial copy (05/11/2026). list = {to, cc}, or null
// for the connected account only (Michael's own mailbox; nobody else).
async function mailWeek(env, friday, list, prefix, nowMs, deps) {
  const tok = await makeWorksToken(env, friday, nowMs);
  if (!tok) return { error: 'no secret' };
  const od = await deps.accessToken(env);
  const to = list ? list.to : [od.email], cc = list ? list.cc : [];
  if (!to.length || !to[0]) return { error: 'no recipients' };
  await sendOut(deps, od.token, to, cc, prefix + MAIL_SUBJECT(friday), mailHtml(friday, worksUrl(tok)), [], !!list);
  return { to };
}
// A trial (Michael 05/11/2026: "send me the link by mail as maintenance would get it, and I fill it in myself"):
// the same mail, subject marked as a trial, to the connected account only. The weekly switch is not touched.
export const TRY_PREFIX = '\u05e0\u05d9\u05e1\u05d9\u05d5\u05df: ';
export async function worksTryMail(env, now, deps) {
  SB = sbFrom(env);
  const friday = fridayOf(now);
  const r = await mailWeek(env, friday, null, TRY_PREFIX, now.getTime(), deps);
  return r.error ? { ok: false, error: r.error } : { ok: true, friday, to: r.to };
}
// The approval mail again, for the works of this Friday still waiting (05/11/2026: the trial work was sent at 10:08,
// before the approval mail existed at 10:33, so no mail came). Michael's own mailbox only, the same buttons and tokens.
export async function worksApproveMail(env, now, deps) {
  SB = sbFrom(env);
  const friday = fridayOf(now);
  const rows = await weekRows(env, friday);
  if (!Array.isArray(rows)) return { ok: false, error: 'read failed' };
  const works = rows.filter((r) => r.s === S_PEND).map((r) => rowToWork(r, friday));
  if (!works.length) return { ok: true, friday, n: 0 };
  const r = await approvalMail(env, friday, works, false, now.getTime(), deps);
  return { ok: true, friday, n: r.n, to: r.to };
}
// The weekly link to maintenance now, not on Wednesday 18:00 (05/11/2026, Michael: "you can send Alina, Nahum and
// Shlomi the request now", the Wednesday of that week already past). Only with the weekly mail on and its list set (the
// same recipients the clock uses; nobody else), only while this Friday is still open, and once per Friday
// (works_mail_last, like the clock: the Wednesday run will not send it again).
// A failed send gives the Friday back: the value before, or 'none' when there was no row (never '', which a later
// compare-and-swap would have to match as an empty filter; security review 05/11/2026).
// Pure: was the mail maybe sent? Only when the request was handed to Outlook and its answer is lost or unclear (a timeout, an
// abort, a broken connection, a 5xx that is not "busy"). Outlook's own refusal (4xx), "busy" (503) and a connection that never
// opened (refused, no DNS) are "not sent": the week is given back and a new try may send (round 2 of the review: a 503 locked
// the week). e = the error as thrown, or its message.
export function unclearSend(e, tried) {
  if (!e || !tried) return false;
  const msg = String((e && e.message) || e), code = String((e && e.cause && e.cause.code) || '');
  if (/^outlook (4\d\d|503)\b/.test(msg)) return false;
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT)$/.test(code)) return false;
  if (!code && /^fetch failed$/i.test(msg) && !/abort|timeout/i.test(String((e && e.name) || ''))) return false;
  return true;
}
export const REMIND_MAYBE = ' \u05e9\u05d9\u05dd \u05dc\u05d1: \u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05dc\u05d0 \u05d9\u05e6\u05d0 \u05d4\u05e9\u05d1\u05d5\u05e2 (\u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05d1\u05e8\u05d5\u05e8\u05d4 \u05de-Outlook). \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5.';
// The backup of that message in Michael's own mailbox: the same words, no link at all.
export function maybeHtml(friday) { return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px">' + esc(MAYBE_SENT_TEXT(friday)) + '</div>'; }
export const MAYBE_SUBJECT = (friday) => '\u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05de\u05d9\u05d9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05d9\u05e6\u05d0: \u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday);
export const MAYBE_SENT_TEXT = (friday) => '\u05de\u05d9\u05d9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9 \u05dc\u05d9\u05d5\u05dd \u05e9\u05d9\u05e9\u05d9 ' + dmy(friday) + ': \u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05d1\u05e8\u05d5\u05e8\u05d4 \u05de-Outlook, \u05d5\u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d4\u05de\u05d9\u05d9\u05dc \u05d9\u05e6\u05d0. \u05dc\u05d0 \u05d0\u05e9\u05dc\u05d7 \u05e9\u05d5\u05d1 \u05dc\u05d1\u05d3. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5 \u05d1-Outlook, \u05d5\u05d0\u05dd \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05e9\u05dd, \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05d5\u05ea\u05d5 \u05d1\u05d9\u05d3.';
const giveBack = (env, prev) => stateSet(env, 'works_mail_last', prev || 'none').catch(() => {});
// works_mail_last from prev to friday, only if it still holds prev (no row yet: insert, ignored if one appeared).
async function claimWeek(env, friday, prev, key) {
  key = key || 'works_mail_last';
  const at = new Date().toISOString();
  const r = prev == null
    ? await fetch(SB + '/rest/v1/server_state?on_conflict=key', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }),
      body: JSON.stringify([{ key, value: friday, updated_at: at }]) })
    : await fetch(SB + '/rest/v1/server_state?key=eq.' + key + '&value=eq.' + encodeURIComponent(prev), { method: 'PATCH',
      headers: sbH(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: friday, updated_at: at }) });
  if (!r.ok) throw new Error('state ' + r.status);
  const got = await r.json().catch(() => null);
  return Array.isArray(got) && got.length > 0;
}
// The one send of the weekly mail, with the answer sorted (security review 25/12/2026): {} = sent, {error} = not sent,
// {error, unclear: true} = handed to Outlook and no clear answer (the mail may have gone). On unclear the week is marked
// (works_mail_maybe), so the question "send again" exists only then.
// 25/12/2026: the mark is the only way out of a week held after a failed send, so one failed write is not the end.
async function markMaybe(env, friday) {
  for (let i = 0; i < 3; i++) { try { await stateSet(env, 'works_mail_maybe', friday); return true; } catch (e) { if (i < 2) await new Promise((r) => setTimeout(r, 300 * (i + 1))); } }
  return false;
}
async function sendWeek(env, friday, list, now, deps) {
  let tried = false, sent;
  const hand = deps.sendMailTo; // the same one sender, only marked as reached (not a new mail)
  const d2 = Object.assign({}, deps, { sendMailTo: (...a) => { tried = true; return hand(...a); } });
  try { sent = await mailWeek(env, friday, list, '', now.getTime(), d2); } catch (e) { sent = { error: String((e && e.message) || e).slice(0, 120), unclear: unclearSend(e, tried) }; }
  if (sent.error && sent.unclear) await markMaybe(env, friday);
  return sent.error ? { error: sent.error, unclear: !!sent.unclear } : {};
}
export async function worksMailNow(env, now, deps) {
  SB = sbFrom(env);
  const friday = fridayOf(now);
  const rows = await sbGet(env, 'server_state?key=in.(' + MAIL_KEYS.join(',') + ')&select=key,value');
  const st = {}; (rows || []).forEach((x) => { st[x.key] = x.value; });
  if (String(st.works_mail_on || '').trim() !== 'true') return { ok: false, error: 'weekly mail is off (works_mail_on)' };
  const list = mailList(st.works_mail_to);
  if (!list) return { ok: false, error: 'no recipients (works_mail_to)' };
  if (!listOpen(friday, now.getTime())) return { ok: false, error: 'friday passed' };
  const maybe = st.works_mail_last === friday && st.works_mail_maybe === friday;
  // deps.again (round 2 of the review: an unclear answer locked the week with no way out): Michael looked in his Sent Items, the
  // mail is not there, and he approved "send again" (its own question and ref). Only for a week marked "maybe sent"; the mark
  // is taken with compare and set, so two calls send one mail.
  if (deps.again) {
    if (!maybe) return { ok: false, error: 'nothing to send again: this week is not marked "may have gone"' };
    if (deps.gate && !(await deps.gate())) return { ok: false, gate: false, error: 'not approved' };
    if (!(await claimWeek(env, 'none', friday, 'works_mail_maybe'))) return { ok: false, error: 'already sent again for ' + friday };
    const again = await sendWeek(env, friday, list, now, deps);
    if (again.error && again.unclear) return { ok: false, maybe_sent: true, friday, error: again.error };
    if (again.error) { await markMaybe(env, friday); return { ok: false, error: again.error }; }
    return { ok: true, friday, to: list.to, cc: list.cc, again: true };
  }
  if (st.works_mail_last === friday) return { ok: false, error: 'already sent for ' + friday + (maybe ? ' (marked "may have gone": no clear answer from Outlook)' : ''), ...(maybe ? { maybe_sent: true } : {}) };
  // The Friday is taken before the send (security review 05/11/2026: two clicks on the send page at once = one mail):
  // only the request whose swap changed the row sends; a failed send gives the Friday back.
  const prev = st.works_mail_last == null || st.works_mail_last === '' ? null : String(st.works_mail_last);
  // 25/12/2026: the routine-db op hands a gate (Michael's own "do it", used once); it is asked last, so a refusal above does not
  // spend it. The send page (a signed link he opened himself) hands none.
  if (deps.gate && !(await deps.gate())) return { ok: false, gate: false, error: 'not approved' };
  if (!(await claimWeek(env, friday, prev))) return { ok: false, error: 'already sent for ' + friday };
  // security review 25/12/2026: a clear "not sent" gives the Friday back; an unclear answer may be a mail that went, so the
  // Friday is NOT given back (a second try would send it twice), and the answer says so.
  const sent = await sendWeek(env, friday, list, now, deps);
  if (sent.error && sent.unclear) return { ok: false, maybe_sent: true, friday, error: sent.error };
  if (sent.error) { await giveBack(env, prev); return { ok: false, error: sent.error }; }
  return { ok: true, friday, to: list.to, cc: list.cc };
}
// Reminder mode on Wednesday: the WhatsApp with the send link, once per Friday (works_ask_last); if WhatsApp fails,
// the same link to Michael's own mailbox (the connected account only). Nothing goes to maintenance from here.
async function askOwner(env, friday, list, st, now, deps) {
  if (st.works_ask_last === friday) return null;
  const tok = await makeSendToken(env, friday, now.getTime());
  if (!tok) return { ask: true, error: 'no secret' };
  const url = sendUrl(tok);
  const wa = await waOwner(env, askText(friday, list, url), 'works ask ' + friday, now.getTime()).catch((e) => ({ ok: false, error: String((e && e.message) || e).slice(0, 80) }));
  let mailed = false;
  if (!wa.ok) {
    try { const od = await deps.accessToken(env); if (od && od.email) { await sendOut(deps, od.token, [od.email], [], ASK_SUBJECT(friday), askHtml(friday, list, url)); mailed = true; } } catch (e) { mailed = false; }
  }
  if (wa.ok || mailed) await stateSet(env, 'works_ask_last', friday);
  return { ask: true, wa: waTold(wa), held: !!wa.held, mailed, error: wa.ok || mailed ? null : (wa.error || 'not sent') };
}
// The one message "the weekly mail may have gone" of the automatic send, kept until it is delivered (round 3 of the review: with
// WhatsApp down or no owner number it was lost, and nobody knew). works_maybe_told = the Friday once delivered, "<friday>#<n>"
// after n failed tries. From the second try on, a failed WhatsApp falls back to a mail to Michael's own mailbox, with NO signed link.
async function tellMaybe(env, friday, told, now, deps) {
  const fails = Number(String(told || '').split('#')[1]) || 0;
  const wa = await waOwner(env, MAYBE_SENT_TEXT(friday), 'works maybe sent ' + friday, now.getTime()).catch((e) => ({ ok: false, error: String((e && e.message) || e).slice(0, 80) }));
  let mailed = false;
  if (!wa.ok && fails >= 1) {
    try { const od = await deps.accessToken(env); if (od && od.email) { await sendOut(deps, od.token, [od.email], [], MAYBE_SUBJECT(friday), maybeHtml(friday)); mailed = true; } } catch (e) { mailed = false; }
  }
  await stateSet(env, 'works_maybe_told', wa.ok || mailed ? friday : friday + '#' + (fails + 1)).catch(() => {});
  return { wa: waTold(wa), held: !!wa.held, mailed, told: !!(wa.ok || mailed) };
}
// deps = {accessToken, sendMailTo} from _onedrive.js (wa-morning passes them; a test passes its own).
// deps.due (tests only, 28/11/2026): {mail, remind, open} in place of mailDue/remindDue/openDue, to run a path on another day.
export async function worksTick(env, now, deps) {
  const due = (deps && deps.due) || {};
  const m = (due.mail || mailDue)(now), r = (due.remind || remindDue)(now), o = (due.open || openDue)(now);
  if (!m && !r && !o) return null;
  SB = sbFrom(env);
  const friday = fridayOf(now);
  const rows = await sbGet(env, 'server_state?key=in.(' + MAIL_KEYS.join(',') + ')&select=key,value');
  const st = {}; (rows || []).forEach((x) => { st[x.key] = x.value; });
  if (o) {
    const last = addDays(friday, -7);
    if (st.works_open_last === last) return null;
    const open = await sbGet(env, 'ptw?id=like.' + encodeURIComponent('wk-' + last + '-*') + '&s=not.in.(' + NOT_APPROVED.map(encodeURIComponent).join(',') + ')&select=' + WEEK_COLS + '&order=id.asc&limit=100');
    if (!open.length) { await stateSet(env, 'works_open_last', last); return { open: 0 }; }
    // counted from that Friday, not from now (security review 06/12/2026): open to the Saturday after, as long as the week's own link
    const lt = await makeWorksToken(env, last, Date.parse(last + 'T00:00:00Z'));
    const wa = await waOwner(env, openText(last, open, lt ? worksUrl(lt) : ''), 'works open ' + last, now.getTime());
    if (wa.ok) await stateSet(env, 'works_open_last', last);
    return { open: open.length, sent: waTold(wa), held: !!wa.held, error: wa.error || null };
  }
  if (String(st.works_mail_on || '').trim() !== 'true') return { off: true };
  if (m) {
    // round 3 of the review: the "may have gone" message that did not reach Michael is tried again by the next ticks (the message
    // only, never the mail), until it is delivered
    if (st.works_mail_last === friday && st.works_mail_maybe === friday && String(st.works_maybe_told || '').indexOf(friday + '#') === 0) return Object.assign({ mail: false, maybe_sent: true, friday, retold: true }, await tellMaybe(env, friday, st.works_maybe_told, now, deps));
    if (st.works_mail_last === friday) return null;
    const list = mailList(st.works_mail_to);
    if (!list) return { mail: false, error: 'no recipients' };
    if (String(st.works_mail_mode || '').trim() !== MODE_AUTO) return askOwner(env, friday, list, st, now, deps);
    // the same claim as the send page (security review 05/11/2026: a click on the send link while the mode turns to auto)
    const prev = st.works_mail_last == null || st.works_mail_last === '' ? null : String(st.works_mail_last);
    if (!(await claimWeek(env, friday, prev))) return null;
    // Michael, 25/12/2026 (questionnaire: "do it: do not send again, tell me"): the same rule as worksMailNow. An unclear answer
    // of Outlook after the send was handed over = the mail may have gone: the Friday stays taken (no second mail from the next
    // tick), and Michael gets ONE WhatsApp, with no send link, to look in his Sent Items. A clear "not sent" (unclearSend)
    // gives the Friday back and the next tick tries again, as before.
    const sent = await sendWeek(env, friday, list, now, deps);
    if (sent.error && sent.unclear) {
      const told = await tellMaybe(env, friday, '', now, deps);
      return Object.assign({ mail: false, maybe_sent: true, friday, error: sent.error }, told);
    }
    if (sent.error) { await giveBack(env, prev); return { mail: false, error: sent.error }; }
    return { mail: true, friday, to: list.to.length, cc: list.cc.length };
  }
  if (st.works_remind_last === friday) return null;
  // the mail of this Friday was not sent (reminder mode, not approved yet): no "nothing came from maintenance"
  if (st.works_mail_last !== friday) return null;
  const sub = parseJson(st[STATE_SUB]);
  if (sub && sub.friday === friday) return null;
  // round 2 of the review: with the week marked "may have gone" the reminder does not imply the mail reached maintenance
  const text = remindText(friday) + (st.works_mail_maybe === friday ? REMIND_MAYBE : '');
  const wa = await waOwner(env, text, 'works remind ' + friday, now.getTime());
  if (wa.ok) await stateSet(env, 'works_remind_last', friday);
  return { remind: true, sent: waTold(wa), held: !!wa.held, error: wa.error || null };
}

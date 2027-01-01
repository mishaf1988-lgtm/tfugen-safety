import { readFileSync } from 'node:fs';
// /api/routine-db (09/10/2026, Michael: "בצע: דרך האתר שלנו", "בצע: בלי טבלת רפואה"):
// the Routines' way to the database without the Supabase connector. One key, a fixed
// list of tables, medical tables expiry only, trustee reports without text or names,
// four server_state keys to write, nothing deleted.
import { pdfHasFont, ocrCheck, ocrMark, OCR_UNVERIFIED, ocrCross, ocrCrossLine, OCR_CROSS_OK } from './_build/_ocr.mjs';
import fs from 'fs';
import { SITE } from './_build/_shared.mjs';
import { smallSpend, secondLog, secondSendGate, secondValve, SECOND_UNVERIFIED, SECOND_GATE_MAX, SECOND_GATE_MS, SECOND_GATE_KEY, secondCheckGate, waTwin, languageGate, honestNotFound, missingDocClaim, missingFolderCheck, folderRel, incAddRow, incReportedCheck, incReceiptInFolder, thzAddRow, thzClaim, thzUnclaim, THZ_CLAIM_KEY, THZ_CLAIM_MS, THZ_SRC_FROM, THZ_TRAINING_RE, ilInstant, incFilePrefix, dataGaps, equipDups, equipFolderMatch, EQUIP_FOLDERS_CATS, GAP_INC_DAYS, delRefOf, delAskText, DEL_ASK_KEY, DEL_TABLES, ccittPng, calInviteRefOf, calInviteAskText, calInviteRuns, CAL_INVITE_DATES_MAX, CAL_INVITE_FIELDS, asksApiCredit, triageGate, mentionsQuoteValidity, cardQuery, cardLines, cardBefore, CARD_BEFORE_N, CARD_INV_N, linkRow, autoLinkRow, LINK_RELS, calMoveRefOf, calMoveAskText, calMoveRuns, calMoveManyAskText, CAL_MOVE_MAX, CAL_MOVE_ASK_TEXT_MAX, CAL_MOVE_ASK_KEY, CAL_SERVER_ONLY, CAL_INVITE_ASK_KEY, calInviteCheck, OD_CAL_INVITE, CAL_INVITED_KEY, devEta, projectEta, firedSessionId, TOUR_CLOSE_KEY, tourRefOf, OD_AUTO, OD_AUTO_DIRS, overlapReply, OVERLAP_MS, draftTrashCheck, draftTrashHits, draftDoneId, mailIdSame, OD_DRAFT_DONE, draftThreadGate, draftVsLastOut, draftSubj, draftMadeLine, draftsArr, scrubPii, agentEntry, agentArchive, leftWaits, quotaMode, quotaLive, agentsPause, PAUSE_KEY, PAUSE_MAX_DAYS, QUOTA_KEY, QUOTA_DRY_UNTIL, DRAFTS_TEXT_KEY, DRAFTS_TEXT_MAX, OD_DRAFT_TRASH, DRAFTS_MADE_KEY, DRAFTS_TRASHED_KEY, draftSentGate, asksOwnerToDelete, asksOwnerToAttach, refusesWithoutFlow, staleRefuses, staleReply, STALE_GAP_MS, asksApprovalNoButtons, devInboxTold, DEV_REF, calMoveCheck, calLogAdd, factsApply, factsFind, FACTS_KEY, nameCheck, nameKnown, hasPassport, incSimilar, incWords, INC_SIM_N, OD_CAL_MOVE, CAL_MOVED_KEY, STATE_READ, odDedupeCheck, odDedupeVerdict, OD_TRIGGER_DIRS, sourceUrl, htmlText, skillPath, SKILL_BASE, onRequest, cleanQuery, keyOk, TABLES, COLUMNS, STATE_WRITE, STAMP_AT, LIVE_NOTE_MAX, DOC_SPECS_MAX, stampAt, AGENT_LOG_MAX, AGENT_LOG_KEEP, trimLog, expiryPatch, clientErrors, EXPIRY_TABLES, FILE_URL_PREFIX, odMoveCheck, odExactUnescape, odInboxMatch, OD_INV_TOP, addYear, plainMarks, odMkdirCheck, OD_MKDIR_DEPTH, skipNameOk, OD_ROOT, OD_INBOX, OD_SKIP, OD_REQ, OD_DRAFT, MAIL_REQ_ID, draftAttach, odPutPdfCheck, odPdfCheck, OD_PUT_MAX, odArchiveCheck, archiveStampName, OD_ARCHIVE_DIR, equipAddRow, EQUIP_FIT, equipFilePrefix, docsAddRow, docsFilePrefix, DOC_STATES, odExpireCheck, OD_VALID_DIR, OD_EXPIRED_DIR, devInboxAdd, devRequestOpen, devInboxDone, DEV_INBOX_MAX, skipMovedAdd, SKIP_MOVED_DAYS, SKIP_MOVED_MAX, CLAIM_KEY, CLAIM_HOURS, claimApply, claimItem, claimSession, pdfReadCheck, PDF_READ_MAX, waPhoneBody, WA_PHONE_STEPS, ocrTxtCheck, ocrTxtName, taskAddCheck, TASK_ADD_MAX, taskOpenDup, TASK_SOURCES, ocrLines, OD_OCR_DIR, pdfJpegs, pdfDct, ocrOne, pdfCcitt, g4Gray, grayPng, OCR_MODELS, odTrashCheck, OD_LEAD_MARKS, OD_TRASH_EXTRA, OD_TRASH_DIR, OD_REPORTS_DIR, OD_ROOT_BACKUP, odPullCheck, odSwapCheck, OD_DESKTOP, ISO_DRIVE, ISO_SWAP_ROOT, ISO_SWAP_ROOTS, ISO_FLOW_ROOTS, ISO_FLOW_MISSING, isoSwapRequest, isoUpCheck, OD_ISO_SWAP, ISO_SITE_URL, mailGotCheck, mailGotList, MAIL_GOT_MAX } from './_build/routine-db.mjs';
const { openSugCards } = await import('../../functions/_open.js');

import { draftTwinMs, DRAFT_AGAIN_MS } from './_build/routine-db.mjs';
import { sameTopic, autoSupersedeHits, autoSupersedeStep, AUTO_SUP_MS, draftFileCheck, draftTrashAgain, trashPending, draftTwin, DRAFT_TWIN_MS } from './_build/routine-db.mjs';
import { smallApproval, pdfAgainGate } from './_build/routine-db.mjs';
import { incPDone, incActionOf, incPDoneWrite, incPDoneArgs } from './_build/routine-db.mjs';
import { draftStatusCheck, draftStatusPick, draftStatusRow, DRAFT_STATUS_MAX } from './_build/routine-db.mjs';
import { docReadCheck, docReadSensitive, docReadText, docReadPage, docReadGuard, docReadMed, DOC_READ_CUT, DOC_READ_CHARS, DOC_READ_OFFSET_MAX } from './_build/routine-db.mjs';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)
import { pinClock } from './lib/pin-clock.mjs';
pinClock('2027-01-15T10:00:00Z'); // the day the fixtures were written for
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
// WEEKEND_QUIET off: these suites test the send itself on any day (weekend-owner-test.mjs tests the weekend)
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', WEEKEND_QUIET: 'off' };
let calls = [], state = {}, stateVer = {}, raceOnce = null, raceRow = null, slowPost = 0, fires = [], fireSession = 'cse_01POSTMAN';
let mediaBody = null, ghCalls = [], mediaMeta = null, claudeReads = [], ownerIn = null;
let empMock = null;
let asstOut = null; // security review 25/12/2026: the assistant lines of the log a test sets ([{ts, ref, wamid}]); null = the default answer
globalThis.fetch = async (url, opt = {}) => {
  if (String(url).startsWith('https://www.nevo.co.il/law_html/')) { const b = new TextEncoder().encode('<html><head><meta charset="utf-8"><script>x()</script></head><body><p>75. (\u05d0) \u05dc\u05e4\u05d7\u05d5\u05ea \u05d0\u05d7\u05ea \u05dc\u05e9\u05e9\u05d4 \u05d7\u05d3\u05e9\u05d9\u05dd</p></body></html>'); const res = new Response(b, { status: 200, headers: { 'content-type': 'text/html' } }); Object.defineProperty(res, 'url', { value: String(url) }); return res; }
  if (String(url).startsWith('https://graph.facebook.com/v25.0/90000001')) return new Response(JSON.stringify(mediaMeta), { status: 200 });
  if (String(url).startsWith('https://lookaside.fbsbx.com/') || String(url).startsWith('https://evil.example/')) return new Response(mediaBody != null ? new TextEncoder().encode(mediaBody) : new Uint8Array([0xff, 0xd8, 0xff, 0x01]), { status: 200 });
  if (String(url).startsWith('https://api.github.com/repos/mishaf1988-lgtm/michael-skills/contents/')) { ghCalls.push({ url: String(url), auth: (opt.headers || {}).Authorization }); return new Response('# law\nsection 81: 14 months', { status: 200 }); }
  calls.push({ url, method: opt.method || 'GET', body: opt.body });
  if (url.startsWith(SB + '/rest/v1/server_state')) {
    // 30/10/2026 (ideas-lab 12): a version per key (updated_at), PATCH only when it is the one read, POST that ignores a duplicate
    if ((opt.method || 'GET') === 'PATCH') {
      const kk = decodeURIComponent(/key=eq\.([^&]*)/.exec(url)[1]), byVal = /[?&]value=eq\.([^&]*)/.exec(url);
      // works.js claims a key by its value (25/12/2026: "send again" swaps works_mail_maybe from the Friday to none)
      if (byVal) { if (!(kk in state) || String(state[kk]) !== decodeURIComponent(byVal[1])) return new Response('[]', { status: 200 }); const b0 = JSON.parse(opt.body); state[kk] = b0.value; stateVer[kk] = b0.updated_at; return new Response(JSON.stringify([{ key: kk, value: b0.value }]), { status: 200 }); }
      const vv = decodeURIComponent(/updated_at=eq\.([^&]*)/.exec(url)[1]);
      if (raceOnce) { const f = raceOnce; raceOnce = null; f(kk); }
      if (!(kk in state) || (stateVer[kk] || 'v0') !== vv) return new Response('[]', { status: 200 });
      const b = JSON.parse(opt.body); state[kk] = b.value; stateVer[kk] = b.updated_at; return new Response(JSON.stringify([{ key: kk, value: b.value }]), { status: 200 });
    }
    if ((opt.method || 'GET') === 'POST') {
      const dup = /ignore-duplicates/.test((opt.headers || {}).Prefer || '');
      const rowsIn = JSON.parse(opt.body), out = [];
      rowsIn.forEach((r) => { if (dup && r.key in state) return; state[r.key] = r.value; stateVer[r.key] = r.updated_at; out.push(r); });
      return new Response(dup ? JSON.stringify(out) : '', { status: 201 });
    }
    const keys = decodeURIComponent((/key=(?:in\.\(([^)]*)\)|eq\.(.*))/.exec(url) || []).slice(1).filter(Boolean)[0] || '').split(',');
    return new Response(JSON.stringify(keys.filter((k) => k in state).map((k) => ({ key: k, value: state[k], updated_at: stateVer[k] || 'v0' }))), { status: 200 });
  }
  if (asstOut && String(url).startsWith(SB + '/rest/v1/notifications_log') && /event_type=eq\.assistant/.test(url) && (opt.method || 'GET') === 'GET') {
    const q = new URL(String(url)).searchParams, g = (k) => q.get(k) || '';
    const byW = g('payload->>wamid').replace(/^eq\./, ''), byId = g('id').replace(/^eq\./, ''), ref = g('payload->>ref'), lim = Number(g('limit')) || 100;
    const ts = q.getAll('ts');
    const r = asstOut.filter((x) => (!byW || x.wamid === byW) && (!byId || x.id === byId)
      && (!ref || (ref.indexOf('eq.') === 0 ? x.ref === ref.slice(3) : ref.indexOf('in.(') === 0 ? ref.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).indexOf(x.ref) >= 0 : false))
      && ts.every((t) => (t.indexOf('lt.') === 0 ? x.ts < t.slice(3) : t.indexOf('gte.') === 0 ? x.ts >= t.slice(4) : true))).sort((a, b) => (a.ts < b.ts ? 1 : -1));
    return new Response(JSON.stringify(r.slice(0, lim)), { status: 200 });
  }
  // ownerIn: the owner_in rows a test sets (wa_me stale, 26/10/2026 retro); null = the default row below
  if (ownerIn && url.startsWith(SB + '/rest/v1/notifications_log') && /event_type=eq\.owner_in/.test(url)) {
    // security review 25/12/2026: the mock obeys the time (ts=gte) and channel filters of the read, as the database does, so a
    // test of an old message or of another channel is real. A row with no channel is a WhatsApp one.
    const since = decodeURIComponent((/[?&]ts=gte\.([^&]*)/.exec(url) || [])[1] || ''), chan = (/[?&]channel=in\.\(([^)]*)\)/.exec(url) || [])[1];
    const ctxIn = new URL(String(url)).searchParams.get('payload->>ctx'), ctxs = ctxIn ? ctxIn.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, '')) : null; // 25/12/2026: "did he answer this question"
    return new Response(JSON.stringify(ownerIn.filter((r) => !r || ((!since || !r.ts || r.ts >= since) && (!chan || chan.split(',').indexOf(r.channel || 'whatsapp') >= 0) && (!ctxs || ctxs.indexOf(r.ctx) >= 0)))), { status: 200 });
  }
  if (url.startsWith(SB + '/rest/v1/notifications_log') && /id=eq\.ch/.test(url)) return new Response(JSON.stringify(chatLine(url)), { status: 200 });
  if (url.startsWith(SB + '/rest/v1/oauth_tokens')) return new Response(JSON.stringify([{ user_email: 'm', refresh_token: 'r', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite' }]), { status: 200 });
  if (/\/rest\/v1\/emp\?select=n$/.test(String(url)) && empMock !== null) return empMock === 'fail' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(empMock), { status: 200 });
  if (url.startsWith('https://graph.microsoft.com/')) return graph(url, opt);
  if (url === 'https://api.anthropic.com/v1/messages') { const b = JSON.parse(opt.body); claudeReads.push({ key: opt.headers['x-api-key'], b }); if (b.messages[0].content[1].text === 'make it fail') return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }), { status: 400 }); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'not written: only work at height. TEXT: ...' }] }), { status: 200 }); }
  if (url.startsWith('https://api.anthropic.com/')) { fires.push({ url, auth: opt.headers.Authorization, body: JSON.parse(opt.body) }); return new Response(JSON.stringify({ claude_code_session_id: fireSession }), { status: 200 }); }
  // expiry_set: a small docs / equip_inspections table (rows[table] = [...])
  const m = /\/rest\/v1\/(docs|equip_inspections|tour_hazards|trustee_reports|inc|tasks|ctr|near_miss|ppe|tr|auds|leg|hzm|drl|wst|env)(?:\?(.*))?$/.exec(url);
  if (m && rows[m[1]]) {
    if (opt.method === 'POST' && slowPost) await new Promise((r) => setTimeout(r, slowPost)); // a slow insert: two calls overlap for real
    if ((opt.method || 'GET') === 'POST') { const r = JSON.parse(opt.body); const rs = m[1] === 'tasks' && Array.isArray(r) ? r : [r]; rs.forEach((x) => rows[m[1]].push(x)); return new Response(JSON.stringify(rs), { status: 201 }); }
    const any = /or=\(code\.ilike\.([^,]*),report_number\.eq\.([^)]*)\)/.exec(m[2] || '');
    if (any) { const [cd, rn] = [decodeURIComponent(any[1]), decodeURIComponent(any[2])]; return new Response(JSON.stringify(rows[m[1]].filter((r) => String(r.code).toLowerCase() === cd.toLowerCase() || r.report_number === rn)), { status: 200 }); }
    const wq = /^select=id,w,dt&w=eq\.([^&]*)&/.exec(m[2] || '');
    const dq = /^select=dept,dept_group/.exec(m[2] || '');
    if (dq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.dept).map((r) => ({ dept: r.dept, dept_group: r.dept_group }))), { status: 200 });
    if (wq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.w === decodeURIComponent(wq[1])).map((r) => ({ id: r.id, w: r.w, dt: r.dt }))), { status: 200 });
    const nq = /^select=id,n,e&n=eq\.(.*)$/.exec(m[2] || '');
    if (nq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.n === decodeURIComponent(nq[1])).map((r) => ({ id: r.id, n: r.n, e: r.e }))), { status: 200 });
    const rq = /^select=id&report_number=eq\.(.*)$/.exec(m[2] || '');
    if (rq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.report_number === decodeURIComponent(rq[1])).map((r) => ({ id: r.id }))), { status: 200 });
    // 11/12/2026 (ctr_add, nm_add, ppe_add, tr_add): the duplicate check, select=id&col=eq.value&col=eq.value, and the task owners already used
    const eqs = /^select=id&((?:[a-z_]+=eq\.[^&]*&?)+)$/.exec(m[2] || '');
    if (eqs) { const pairs = eqs[1].split('&').filter(Boolean).map((x) => { const i = x.indexOf('=eq.'); return [x.slice(0, i), decodeURIComponent(x.slice(i + 4))]; }); return new Response(JSON.stringify(rows[m[1]].filter((r) => pairs.every(([k, v]) => String(r[k]) === v)).map((r) => ({ id: r.id }))), { status: 200 }); }
    if (m[1] === 'tasks' && m[2] === 'select=assignee&assignee=not.is.null') return new Response(JSON.stringify(rows.tasks.filter((r) => r.assignee).map((r) => ({ assignee: r.assignee }))), { status: 200 });
    const tq = /source_table=eq\.([^&]*)&source_id=eq\.([^&]*)/.exec(m[2] || '');
    if (tq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.source_table === decodeURIComponent(tq[1]) && r.source_id === decodeURIComponent(tq[2])).map((r) => ({ id: r.id, status: r.status, title: r.title }))), { status: 200 });
    const lq = /select=id,n,s,src_ref&src=eq\.investigation&src_ref=like\.([^&]*)/.exec(m[2] || ''); // 20/12/2026: inc_action_done (action), the findings of one accident
    if (lq) { const pre = decodeURIComponent(lq[1]).replace(/\*$/, ''); return new Response(JSON.stringify(rows[m[1]].filter((r) => r.src === 'investigation' && String(r.src_ref || '').startsWith(pre)).map((r) => ({ id: r.id, n: r.n, s: r.s, src_ref: r.src_ref }))), { status: 200 }); }
    const sq = /src_ref=eq\.([^&]*)/.exec(m[2] || '');
    if (sq) return new Response(JSON.stringify(rows[m[1]].filter((r) => r.src_ref === decodeURIComponent(sq[1])).map((r) => ({ id: r.id, n: r.n, s: r.s }))), { status: 200 });
    if (/^select=id,dt,dept,l,d,rc,p,s,w&/.test(m[2] || '')) return new Response(JSON.stringify(rows[m[1]].map((r) => ({ id: r.id, dt: r.dt, dept: r.dept, l: r.l, d: r.d, rc: r.rc, p: r.p, s: r.s, w: r.w }))), { status: 200 });
    if (/^select=code,report_number,previous_report_number/.test(m[2] || '')) return new Response(JSON.stringify(rows[m[1]].map((r) => ({ code: r.code, report_number: r.report_number, previous_report_number: r.previous_report_number }))), { status: 200 });
    if (/^select=id,code,n,d,e,s,file_url|^select=id,dt,created_at,s,dy|^select=id,n,file_url&limit=/.test(m[2] || '')) return new Response(JSON.stringify(rows[m[1]].map((r) => ({ ...r }))), { status: 200 });
    if (/^select=id,resp/.test(m[2] || '')) return new Response(JSON.stringify(rows[m[1]].map((r) => ({ id: r.id, resp: r.resp, resp2: r.resp2, s: r.s }))), { status: 200 });
    if (/^select=n&order=n\.desc/.test(m[2] || '')) return new Response(JSON.stringify(rows[m[1]].map((r) => ({ n: r.n })).sort((x, y) => y.n - x.n).slice(0, 1)), { status: 200 });
    const id = decodeURIComponent((/id=eq\.([^&]*)/.exec(m[2] || '') || [])[1] || '');
    const stq = /&status=eq\.([^&]*)/.exec(m[2] || '');
    if (opt.method === 'PATCH' && raceRow) { const f = raceRow; raceRow = null; const rr = rows[m[1]].find((r) => String(r.id) === id); f(rr); if (m[1] === 'tour_hazards') tourVer.set(rr, Number(tourVer.get(rr) || 700) + 1); }
    // 24/12/2026: a PATCH obeys every filter in its address (eq, is.null, like head*tail), as the database does
    const holds = (r) => opt.method !== 'PATCH' || [...new URLSearchParams(m[2])].every(([k, v]) => { const x = r[k] === undefined ? null : r[k];
      if (k === 'xmin') return true; // the row version, compared below
      if (v === 'is.null') return x === null;
      if (v.startsWith('eq.')) return x !== null && String(x) === v.slice(3);
      if (v.startsWith('like.')) { const [a, b] = v.slice(5).replace(/\\([\\%_])/g, '$1').split('*'); return x !== null && String(x).startsWith(a) && String(x).endsWith(b); }
      return true; });
    const hit = rows[m[1]].filter((r) => String(r.id) === id && (!stq || r.status === decodeURIComponent(stq[1])) && holds(r));
    // 24/12/2026: tour_hazards has Postgres' row version (xmin): it is read only when asked for, and a PATCH bumps it
    if (m[1] === 'tour_hazards') {
      const ver = (r) => String(tourVer.get(r) || 700);
      if ((opt.method || 'GET') === 'PATCH') {
        if (tourRace) { const f = tourRace; tourRace = null; const x = f(hit[0]); if (x) return x; }
        const vq = /&xmin=eq\.(\d+)/.exec(m[2]), sq2 = /&s=eq\.([^&]*)/.exec(m[2]);
        const h2 = hit.filter((r) => (!vq || ver(r) === vq[1]) && (!sq2 || r.s === decodeURIComponent(sq2[1])));
        h2.forEach((r) => { Object.assign(r, JSON.parse(opt.body)); tourVer.set(r, Number(ver(r)) + 1); });
        return new Response(JSON.stringify(h2), { status: 200 });
      }
      return new Response(JSON.stringify(hit.map((r) => (/[,=]xmin(&|$)/.test(m[2]) ? { ...r, xmin: ver(r) } : { ...r }))), { status: 200 });
    }
    if ((opt.method || 'GET') === 'PATCH') { hit.forEach((r) => Object.assign(r, JSON.parse(opt.body))); return new Response(JSON.stringify(hit), { status: 200 }); }
    return new Response(JSON.stringify(hit.map((r) => ({ ...r }))), { status: 200 });
  }
  return new Response(JSON.stringify([{ id: 1 }]), { status: 200 });
};
let rows = {};
const tourVer = new Map(); let tourRace = null; // tourRace(row): once, between the read and the write; it may return the answer itself
let graph = async () => new Response('{}', { status: 500 });
let chatLine = () => [];
const call = async (body, key = 'k-123', method = 'POST', env = ENV) => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method, headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined }), env });
  return { status: r.status, json: await r.json() };
};
// retro 27/10/2026 (c): an *_ask op keeps its pending action only after the question went out; this call sends it
const callSent = async (body) => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const url = String(u);
    if (url.includes('/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]), { status: 200 });
    if (url.startsWith('https://graph.facebook.com/') && (o || {}).method === 'POST') return new Response(JSON.stringify({ messages: [{ id: 'wamid.ask' }] }), { status: 200 });
    return real(u, o);
  };
  try { return await call(body, 'k-123', 'POST', { ...ENV, META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' }); } finally { globalThis.fetch = real; }
};
// 11/12/2026: equip_add and docs_add need Michael's own "בצע" like the five small ops; every write here gets its own approval message
let goSeq = 0;
const goG = (b, extra) => { ownerIn = [{ ts: new Date(Date.now() + (1000 + (++goSeq)) * 1000).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }]; return call(b); };
// cal_move / cal_invite run only from wa-hook, in process (26/10/2026 retro)
const callIn = async (body) => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV, internal: true });
  return { status: r.status, json: await r.json() };
};

(async () => {
  console.log('\n1. the key');
  calls = [];
  check('no key: 403, nothing fetched', (await call({ op: 'select', table: 'docs' }, '')).status === 403 && !calls.length);
  check('wrong key: 403', (await call({ op: 'select', table: 'docs' }, 'nope')).status === 403 && !calls.length);
  check('no ROUTINE_KEY in Cloudflare: every call refused', (await call({ op: 'select', table: 'docs' }, '', 'POST', { SUPABASE_SERVICE_ROLE_KEY: 'srv' })).status === 403);
  check('GET: 405', (await call(null, 'k-123', 'GET')).status === 405);
  check('keyOk: same / different', (await keyOk('a', 'a')) && !(await keyOk('a', 'b')) && !(await keyOk('', '')));

  console.log('\n2. select: only the listed tables, no embedding');
  let r = await call({ op: 'select', table: 'docs', query: 'select=id,n,e&e=lte.2026-12-31' });
  check('docs: read, the query passed on', r.json.ok && calls.some((c) => c.url === SB + '/rest/v1/docs?select=id%2Cn%2Ce&e=lte.2026-12-31'), calls.map((c) => c.url));
  check('select with q instead of query: refused, nothing fetched', await (async () => { const n = calls.length; const x = await call({ op: 'select', table: 'docs', q: 'select=id&id=eq.x' }); return x.status === 400 && /field not allowed: q/.test(x.json.error) && calls.length === n; })());
  check('select with agent: allowed', (await call({ op: 'select', table: 'docs', query: 'select=id', agent: 'folder-audit' })).json.ok === true);
  check('app_users: refused', (await call({ op: 'select', table: 'app_users', query: 'select=*' })).status === 400);
  check('server_state through select: refused', (await call({ op: 'select', table: 'server_state' })).status === 400);
  check('embedding another table: refused', cleanQuery('select=id,app_users(*)', 'docs') === null);
  check('in.() filter on a plain table: allowed', cleanQuery('select=id&s=in.(a,b)', 'tasks') !== null);
  check('the table list has no users / auth / backup table', !TABLES.some((t) => /user|auth|backup|server_state/.test(t)));
  // 20/11/2026: the registers the assistant said it had no tool for; every one of them has a column list
  check('new registers (ptw, hzm, train_plan, wst, auds, drl, rsk, env, ins): listed, each with a column list',
    ['ptw', 'hzm', 'train_plan', 'wst', 'auds', 'drl', 'rsk', 'env', 'ins'].every((t) => TABLES.indexOf(t) >= 0 && Array.isArray(COLUMNS[t]) && COLUMNS[t].length > 0));
  check('ptw: open permits by date are read', cleanQuery('select=num,con,area,ds,de,types,s&de=gte.2026-11-20&order=ds', 'ptw') !== null && (await call({ op: 'select', table: 'ptw', query: 'select=num,con,s&s=neq.x' })).json.ok === true);
  check('ptw: no phone, workers, signers or safety text: select, filter and order all refused',
    cleanQuery('select=num,ph', 'ptw') === null && cleanQuery('select=*', 'ptw') === null && cleanQuery('select=num,wkr', 'ptw') === null && cleanQuery('select=num,sg1n', 'ptw') === null
    && cleanQuery('select=num,safety', 'ptw') === null && cleanQuery('select=num&ph=like.05*', 'ptw') === null && cleanQuery('select=num&order=ph', 'ptw') === null && cleanQuery('select=num&or=(ph.like.05*)', 'ptw') === null);
  check('a cast is one plain word: "num::x:ph" and "num::text::ph" refused, "e::text" and "num::text" allowed',
    cleanQuery('select=num::x:ph', 'ptw') === null && cleanQuery('select=num::text::ph', 'ptw') === null && cleanQuery('select=num::text,con', 'ptw') !== null && cleanQuery('select=id,e::text', 'med') !== null && cleanQuery('select=x:ph', 'ptw') === null);
  check('hzm and train_plan: data columns read; a column outside the list refused', cleanQuery('select=n,un,loc,em,h', 'hzm') !== null && cleanQuery('select=n,t,who,aud,q,done&yr=eq.2026', 'train_plan') !== null && cleanQuery('select=n,location_id', 'hzm') === null && cleanQuery('select=id', 'emp') !== null && TABLES.indexOf('emp') < 0 && TABLES.indexOf('invoices') < 0);

  console.log('\n3. medical tables: expiry only; trustee reports: no text, no names');
  check('toolbox_reads: counts per talk and department allowed (23/10/2026)', cleanQuery('select=id,talk_id,dept&talk_id=eq.w20261018', 'toolbox_reads') !== null);
  check('toolbox_reads: name, ID number, phone, signature refused', ['emp_name', 'id_no', 'phone', 'sig_url', 'emp_no', 'emp_id'].every((c) => cleanQuery('select=' + c, 'toolbox_reads') === null) && cleanQuery('select=*', 'toolbox_reads') === null && cleanQuery('select=id&emp_name=eq.x', 'toolbox_reads') === null);
  check('med select=e: allowed', cleanQuery('select=e&e=lte.2026-12-31', 'med') !== null);
  check('med select=*: refused', cleanQuery('select=*', 'med') === null);
  check('med without select: refused', cleanQuery('e=lte.2026-12-31', 'med') === null);
  check('med select=w,e (the worker): refused', cleanQuery('select=w,e', 'med') === null);
  check('med alias of a hidden column: refused', cleanQuery('select=x:d', 'med') === null);
  check('med filter on a hidden column: refused', cleanQuery('select=e&w=eq.x', 'med') === null);
  check('med or=(): refused', cleanQuery('select=e&or=(w.eq.x,e.is.null)', 'med') === null);
  check('med order by a hidden column: refused', cleanQuery('select=e&order=w.asc', 'med') === null);
  check('hearing_tests: expiry only', cleanQuery('select=e', 'hearing_tests') !== null && cleanQuery('select=emp_name,e', 'hearing_tests') === null);
  check('trustee_reports: place, status, dates', cleanQuery('select=loc,s,ts,closed_d&ts=gte.2026-07-01', 'trustee_reports') !== null);
  check('trustee_reports: free text, photo and notes refused', ['f', 'mgr_note', 'verified_by', 'photo_url', 'action', 'resp', 'ref', 'tour'].every((c) => cleanQuery('select=' + c, 'trustee_reports') === null));
  check('trustee_reports: who, month, task and date for the committee (28/10/2026)', cleanQuery('select=u,m,t,d&m=eq.2026-10', 'trustee_reports') !== null);
  check('trustees: name, department, active; phone and notes refused', cleanQuery('select=id,n,dep,active&active=is.true', 'trustees') !== null && ['ph', 'notes', '*'].every((c) => cleanQuery('select=' + c, 'trustees') === null) && cleanQuery('select=n&ph=eq.1', 'trustees') === null);
  check('trustee_tasks and trustee_winners: only their listed columns', cleanQuery('select=n,t,active', 'trustee_tasks') !== null && cleanQuery('select=how', 'trustee_tasks') === null && cleanQuery('select=m,u,pts', 'trustee_winners') !== null && cleanQuery('select=note', 'trustee_winners') === null);
  check('a trustee table without select= is refused (whole rows would leak the phone)', cleanQuery('', 'trustees') === null && cleanQuery('limit=5', 'trustee_winners') === null);
  check('the medical lists hold nothing but id and e', ['med', 'hearing_tests'].every((t) => COLUMNS[t].every((c) => c === 'id' || c === 'e')));
  calls = [];
  r = await call({ op: 'select', table: 'med', query: 'select=*' });
  check('med select=* through the endpoint: 400, nothing fetched', r.status === 400 && !calls.length, r);

  console.log('\n4. server_state: four keys to write, read back');
  state = { quote_track: '{}', weekly_digest: 'x' };
  r = await call({ op: 'state_get', keys: ['quote_track', 'weekly_digest'] });
  check('state_get: only the allowed key comes back', r.json.ok && r.json.rows.length === 1 && r.json.rows[0].key === 'quote_track', r.json);
  r = await call({ op: 'state_set', key: 'quote_track', value: { 'Q-eq-1-261101': { stage: 'sent', sent: '2026-10-11' } } });
  check('state_set: written and read back equal', r.json.ok && JSON.parse(state.quote_track)['Q-eq-1-261101'].stage === 'sent', r.json);
  check('state_set of another key (weekly_digest): refused, untouched', (await call({ op: 'state_set', key: 'weekly_digest', value: 'y' })).status === 400 && state.weekly_digest === 'x');
  check('wa_phone: SMS in Hebrew, a 6-digit code only, the PIN from the secret first, else the request (24/10/2026)', WA_PHONE_STEPS.join() === 'request_code,verify_code,register,deregister' && JSON.stringify(waPhoneBody('deregister', {}).body) === '{}' && waPhoneBody('request_code', {}).body.code_method === 'SMS' && waPhoneBody('request_code', {}).body.language === 'he' && waPhoneBody('verify_code', { code: '123-456' }).body.code === '123456' && !!waPhoneBody('verify_code', { code: '12345' }).error && waPhoneBody('register', { pin: '111111' }, undefined).body.pin === '111111' && !!waPhoneBody('register', {}, undefined).error && waPhoneBody('register', { pin: '111111' }, '654321').body.pin === '654321');
  { const T0 = '2026-11-01', ok = { op: 'task_add', agent: 'routine-validity', why: 'בדיקה מתוכננת בינואר', source_table: 'equip_inspections', source_id: 'eq-1', title: 'נצילות TO-23919: לתאם בדיקה', due: '2027-01-15' };
    const r = taskAddCheck(ok, T0);
    check('task_add: an expiry row, title, due within a year; open, normal, the reason in notes (01/11/2026)', r.row && r.row.status === 'פתוח' && r.row.priority === 'רגיל' && r.row.source_id === 'eq-1' && r.row.due === '2027-01-15' && /routine-validity 01\/11\/2026: בדיקה מתוכננת/.test(r.row.notes), r);
    check('task_add: refuses a table that is not an expiry table, a past or far due, an extra field, a two-line title, no why',
      !!taskAddCheck({ ...ok, source_table: 'trustee_reports' }, T0).error && !!taskAddCheck({ ...ok, due: '2026-10-01' }, T0).error && !!taskAddCheck({ ...ok, due: '2028-01-01' }, T0).error
      && !!taskAddCheck({ ...ok, status: 'הושלם' }, T0).error && !!taskAddCheck({ ...ok, title: 'שורה\nשנייה ארוכה' }, T0).error && !!taskAddCheck({ ...ok, why: '' }, T0).error && TASK_ADD_MAX === 10);
    check('task_add: the note shows the day as DD/MM/YYYY (24/12/2026)', / \d{2}\/\d{2}\/\d{4}: /.test(r.row.notes) && !/\d{4}-\d{2}-\d{2}/.test(r.row.notes), r.row.notes);
    check('task_add: no assignee from an agent, no prototype key as table, hidden characters cleaned from notes (security review)', !!taskAddCheck({ ...ok, assignee: 'יוסי' }, T0).error && !!taskAddCheck({ ...ok, source_table: 'constructor' }, T0).error && r.row.assignee === null && !/[\u202e<]/.test(taskAddCheck({ ...ok, notes: 'a\u202eb<c' }, T0).row.notes));
    const inc = { ...ok, agent: 'routine-wa-assistant', why: 'תחקיר 29/10/2026, נוהל של מנהל הייצור', source_table: 'inc', source_id: 'a261029-6c4b4e', title: 'נוהל ניקוי במיכל האיזון: לכתוב ולהדריך את העובדים (אחראי: מנהל הייצור)' };
    delete inc.due;
    const ri = taskAddCheck(inc, T0);
    check('task_add on inc (03/11/2026): a procedure from an investigation is a task on the accident, no due, no assignee', ri.row && ri.row.source_table === 'inc' && ri.row.due === null && ri.row.assignee === null && TASK_SOURCES.inc === 1 && !TASK_SOURCES.tour_hazards, ri);
    { // committee (07/11/2026, Michael: "do it: a meeting recording to a protocol + tasks")
      const { TASK_BY_TITLE, taskOpenDup, isPiiKey, PII_KEY_DIR, draftAttach, empNamesCheck, empNamesRows, TABLES } = await import('./_build/routine-db.mjs');
      check('emp_names: names and department only, never the ID, phone or mail; emp stays out of select; extra fields refused',
        JSON.stringify(empNamesRows([{ n: ' \u05d3\u05e0\u05d9  \u05db\u05d4\u05df ', dep: '\u05d9\u05d9\u05e6\u05d5\u05e8', eid: '011111119', ph: '0521234567' }, { n: '' }])) === JSON.stringify([{ n: '\u05d3\u05e0\u05d9 \u05db\u05d4\u05df', dep: '\u05d9\u05d9\u05e6\u05d5\u05e8' }])
        && TABLES.indexOf('emp') < 0 && !!empNamesCheck({ op: 'emp_names', agent: 'x1', why: 'protocol owners', select: 'eid' }).error && !empNamesCheck({ op: 'emp_names', agent: 'routine-wa-assistant', why: 'protocol owners' }).error);
      const cm = { op: 'task_add', agent: 'routine-wa-assistant', why: '\u05e4\u05e8\u05d5\u05d8\u05d5\u05e7\u05d5\u05dc \u05d5\u05e2\u05d3\u05d4 \u05e9\u05d0\u05d5\u05e9\u05e8', source_table: 'committee', source_id: '2026-10-28', title: '\u05dc\u05d4\u05d7\u05dc\u05d9\u05e3 \u05de\u05d8\u05e4\u05d9\u05dd \u05d1\u05de\u05d7\u05e1\u05df 3' };
      const rc = taskAddCheck(cm, T0);
      check('task_add on committee: the meeting day as source_id, no assignee, open', rc.row && rc.row.source_table === 'committee' && rc.row.assignee === null && TASK_SOURCES.committee === 1, rc);
      check('task_add on committee: a source_id that is not a day, or a future day, is refused', !!taskAddCheck({ ...cm, source_id: 'mtg-1' }, T0).error && !!taskAddCheck({ ...cm, source_id: '2026-12-01' }, T0).error && !!taskAddCheck({ ...cm, source_id: '2026-02-30' }, T0).error);
      check('committee: several decisions of one meeting are several tasks; the same title again is the duplicate', TASK_BY_TITLE.committee === 1 && !taskOpenDup([{ status: '\u05e4\u05ea\u05d5\u05d7', title: '\u05d0\u05d7\u05e8' }], rc.row) && !!taskOpenDup([{ status: '\u05e4\u05ea\u05d5\u05d7', title: rc.row.title }], rc.row));
      const KEY = PII_KEY_DIR + '/\u05e9\u05de\u05d9\u05e2\u05d4 2026 (\u05de\u05e4\u05ea\u05d7).xlsx';
      check('pairs: the key of a hidden copy is never attached (the key folder, "(key)" in the name, a spaced variant); the hidden copy and an ordinary file are',
        isPiiKey(KEY) && isPiiKey('10_x/a (\u05de\u05e4\u05ea\u05d7).xlsx') && isPiiKey('10_x/a ( \u05de\u05e4\u05ea\u05d7 ).xlsx')
        && !isPiiKey('10_x/a (\u05de\u05d5\u05e1\u05ea\u05e8).xlsx') && !isPiiKey('10_x/\u05de\u05e4\u05ea\u05d7 \u05d1\u05e8\u05d6\u05d9\u05dd.xlsx') && !isPiiKey('13_x/report.pdf')
        && /key of a hidden/.test(draftAttach([KEY]).error || '') && /key of a hidden/.test(draftAttach(['10_x/a (\u05de\u05e4\u05ea\u05d7).xlsx'], true).error || '') && !draftAttach(['10_x/a (\u05de\u05d5\u05e1\u05ea\u05e8).xlsx']).error);
    }
    check('pairs, the duplicate: on inc only an open task with the same title (3 match: same title open, in progress, with spaces around); not a closed one, not a cancelled one, not another procedure of the same accident',
      !!taskOpenDup([{ status: 'פתוח', title: ri.row.title }], ri.row) && !!taskOpenDup([{ status: 'בהתקדמות', title: ri.row.title }], ri.row) && !!taskOpenDup([{ status: 'פתוח', title: '  ' + ri.row.title + ' ' }], ri.row)
      && !taskOpenDup([{ status: 'הושלם', title: ri.row.title }], ri.row) && !taskOpenDup([{ status: 'בוטל', title: ri.row.title }], ri.row) && !taskOpenDup([{ status: 'פתוח', title: 'נוהל אחר' }], ri.row));
    check('the duplicate on an expiry row is still any open task on the row, whatever its title', !!taskOpenDup([{ status: 'פתוח', title: 'משהו אחר' }], r.row)); }
  check('ocrTxtName: the inbox keeps <name>.txt; elsewhere the folders are added, so two form.pdf do not share a txt (31/10/2026)',
    ocrTxtName(OD_INBOX + '/2026-10-22 0532 - a.pdf') === '2026-10-22 0532 - a.txt' && ocrTxtName('a.pdf') === 'a.txt'
    && ocrTxtName('X/form.pdf') === 'form (X).txt' && ocrTxtName('X/' + OD_ARCHIVE_DIR + '/form.PDF') === 'form (X - ' + OD_ARCHIVE_DIR + ').txt'
    && ocrTxtName('X/form.pdf') !== ocrTxtName('Y/form.pdf') && ocrTxtName(Array(5).fill('d'.repeat(200)).join('/') + '/f.pdf').length <= 255 && ocrTxtCheck({ paths: ['X/form.pdf'] }).files[0].txt === 'form (X).txt');
  check('ocr_txt: PDFs only, txt named after the PDF, lines joined page by page; the answer never carries the text (24/10/2026)', (() => {
    const ok = ocrTxtCheck({ paths: ['_\u05e0\u05db\u05e0\u05e1 \u05de\u05d4\u05de\u05d9\u05d9\u05dc/2026-10-22 0532 - a.pdf'] });
    const lines = ocrLines({ analyzeResult: { readResults: [{ lines: [{ text: 'x' }, { text: 'y' }] }, { lines: [{ text: 'z' }] }] } });
    return ok.files && ok.files[0].txt === '2026-10-22 0532 - a.txt' && !!ocrTxtCheck({ paths: ['a.docx'] }).error && !!ocrTxtCheck({}).error && lines === 'x\ny\n\nz' && OD_OCR_DIR.length > 3
      && !/text: text|answer: text/.test(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8').split("body.op === 'ocr_txt'")[1].split("body.op === 'pdf_read'")[0]);
  })());
  check('pdfJpegs: finds each JPEG (FFD8FF..FFD9) in a PDF body, skips tiny ones, stops at max (24/10/2026)', (() => {
    const jpg = (n) => [0xFF, 0xD8, 0xFF].concat(new Array(n).fill(7), [0xFF, 0xD9]);
    const buf = Uint8Array.from([].concat([37, 80, 68, 70], jpg(3000), [10, 10], jpg(10), [1], jpg(2500), jpg(2600)));
    const got = pdfJpegs(buf, 2);
    return got.length === 2 && got[0].length === 3005 && got[1].length === 2505 && pdfJpegs(Uint8Array.from([1, 2, 3]), 3).length === 0 && OCR_MODELS.length >= 2;
  })());
  // 27/10/2026 (inspector scans from OmniPage): each page JPEG inside /Filter [/FlateDecode /DCTDecode]. The raw FFD8 search
  // found nothing in a filed page and one false "JPEG" in the 6-page original; and only the first 3 pages were ever read.
  await (async () => {
    const zlib = await import('zlib');
    const jpg = (n, v) => Buffer.from([0xFF, 0xD8, 0xFF].concat(new Array(n).fill(v), [0xFF, 0xD9]));
    const obj = (id, dict, data) => Buffer.concat([Buffer.from(id + ' 0 obj\r\n<</Subtype /Image ' + dict + ' >> stream\r\n', 'latin1'), data, Buffer.from('\r\nendstream\r\nendobj\r\n', 'latin1')]);
    const pages = [1, 2, 3, 4].map((k) => jpg(3000 + k, k));
    const flat = (k) => zlib.deflateSync(pages[k]);
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n9 0 obj\r\n<</Length 5>> stream\r\n\xff\xd8\xff\x00\x00\r\nendstream\r\n', 'latin1'),
      obj(1, '/Filter [/FlateDecode /DCTDecode ] /Length ' + flat(0).length, flat(0)), obj(2, '/Filter /DCTDecode /Length 7 0 R', pages[1]),
      Buffer.from('7 0 obj\r\n' + pages[1].length + '\r\nendobj\r\n', 'latin1'), obj(3, '/Filter [/FlateDecode /DCTDecode] /Length ' + flat(2).length, flat(2)),
      obj(4, '/Filter /DCTDecode /Length ' + pages[3].length, pages[3]), obj(5, '/Filter [/LZWDecode /DCTDecode] /Length 4', Buffer.from('abcd'))]);
    const got = await pdfDct(new Uint8Array(pdf));
    check('pdfDct: page JPEGs in file order, Flate+DCT inflated, indirect /Length, other filter chains skipped (27/10/2026)',
      got.length === 4 && got.every((g, i) => Buffer.compare(Buffer.from(g), pages[i]) === 0), got.map((g) => g.length));
    const bomb = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF]), Buffer.alloc(20 * 1024 * 1024)]), zb = zlib.deflateSync(bomb);
    const bombPdf = Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1'), obj(1, '/Filter [/FlateDecode /DCTDecode] /Length ' + zb.length, zb)]);
    const bombErr = await pdfDct(new Uint8Array(bombPdf)).then(() => '', (e) => String(e.message));
    const many = Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1')].concat(new Array(80).fill(0).map((x, i) => obj(i + 1, '/Filter /DCTDecode /Length ' + pages[0].length, pages[0]))));
    const capped = await pdfDct(new Uint8Array(many), 60, 0, 3);
    const empty = await pdfDct(new Uint8Array(Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1'), obj(1, '/Filter [] /DCTDecode /Length 4', Buffer.from('abcd'))])));
    check('pdfDct, the PDF is untrusted: a deflate bomb stops at 8 MB, at most 60 images and only the asked pages read, an empty /Filter [] does not throw (27/10/2026 review)',
      /over 8 MB/.test(bombErr) && capped.length === 60 && capped.slice(0, 3).every(Boolean) && capped.slice(3).every((x) => x === null) && Array.isArray(empty), { bombErr, n: capped.length });
    const saved = {}, real = globalThis.fetch;
    globalThis.fetch = async (u, o) => {
      const url = String(u);
      if (o && o.method === 'PUT') { saved.text = String(o.body); saved.puts = (saved.puts || 0) + 1; return new Response('{}', { status: 201 }); }
      if (saved.readFail && /\.txt:\/content/.test(decodeURIComponent(url))) return new Response('x', { status: 500 });
      if (/\.txt:\/content/.test(decodeURIComponent(url))) return new Response(saved.text || '', { status: saved.text ? 200 : 404 });
      return new Response(saved.pdf || pdf, { status: 200 });
    };
    const seen = [];
    const env = { AI: { run: async (m, inp) => { const b64 = inp.messages[0].content[1].image_url.url.split(',')[1]; const b = Buffer.from(b64, 'base64'); seen.push(b[5]); return { response: 'p' + b[5] }; } } };
    try {
      const a = await ocrOne(env, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0]);
      const b = await ocrOne(env, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], a.next);
      const c = await ocrOne(env, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 9);
      check('ocrOne: 3 pages a call with `next`, the next call appends with page headers; past the end = an error naming the page count (27/10/2026)',
        a.ok && a.pages === 3 && a.of === 4 && a.next === 4 && b.ok && b.pages === 1 && b.next === undefined && seen.join() === '1,2,3,4'
        && /\u05e2\u05de\u05d5\u05d3 1 ---\np1[\s\S]*\u05e2\u05de\u05d5\u05d3 3 ---\np3\n\n--- \u05e2\u05de\u05d5\u05d3 4 ---\np4$/.test(saved.text) && !c.ok && /4 pages/.test(c.error),
        { a, b, c, text: saved.text });
      // 28/10/2026 retro: an earlier-pages read that fails must not replace pages 1-3 with 4-6 (and the chain retries the same pages);
      // a scan the model read as empty writes nothing: in the middle of a PDF it is not a failure (next), at the end of a short one it is
      const before = saved.text, putsBefore = saved.puts, seenBefore = seen.length; saved.readFail = true;
      const f1 = await ocrOne(env, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 4); saved.readFail = false;
      const emptyAi = { AI: { run: async () => ({ response: '' }) } };
      const f2 = await ocrOne(emptyAi, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0]);
      const f3 = await ocrOne(emptyAi, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 4);
      check('ocrOne: a failed read of the earlier pages = an error with retry and no write; blank pages in the middle = ok, skipped, next, no write (the chain goes on); blank to the end after earlier pages = ok skipped (28/10/2026 retro)',
        !f1.ok && f1.retry === true && f1.next === 4 && /not overwritten/.test(f1.error) && f2.ok && f2.skipped === true && f2.next === 4 && f3.ok && f3.skipped === true && f3.next === undefined
        && saved.puts === putsBefore && saved.text === before && seen.length === seenBefore, { f1, f2, f3, puts: saved.puts, putsBefore, ai: seen.length - seenBefore });
      // 03/11/2026 (OCR experiment): the automatic inbox read (skipText) skips a PDF with its own text (a font), with no AI
      // call and no txt; a scan (no font) is read as before; the ocr_txt op (no skipText) reads even a PDF with a font
      const putsS = saved.puts, seenS = seen.length;
      saved.pdf = Buffer.concat([Buffer.from(pdf), Buffer.from('\n5 0 obj << /Type /Font /Subtype /Type0 >> endobj\n')]);
      const t1 = await ocrOne(env, 't', 'x/quote.pdf', 'quote.pdf', OCR_MODELS[0], 1, undefined, true);
      const t2 = await ocrOne(env, 't', 'x/quote.pdf', 'quote.pdf', OCR_MODELS[0], 1);
      saved.pdf = null;
      const t3 = await ocrOne(env, 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 1, undefined, true);
      check('ocrOne skipText: a PDF with a font = ok, skipped, text_layer, no AI read and no txt; without skipText it is read; a scan with skipText is read (03/11/2026)',
        t1.ok && t1.skipped === true && t1.text_layer === true && /read_resource/.test(t1.note) && t2.ok && !t2.skipped && t3.ok && !t3.skipped && t3.pages === 3
        && pdfHasFont(new Uint8Array(Buffer.from('<< /Font << /F1 3 0 R >> >>'))) && !pdfHasFont(new Uint8Array(Buffer.from('<< /XObject << /Im1 3 0 R >> >>')))
        && !pdfHasFont(new Uint8Array(Buffer.from('<< /FontDescriptor 5 0 R /FontFile2 6 0 R /FontName /X >>'))) && pdfHasFont(new Uint8Array(Buffer.from('/Font/F1'))),
        { t1, t2, t3 });
      // 27/11/2026 (DECISIONS 17/11/2026 "OCR invents documents", Michael: "do it: written with 'unverified'"): 3 texts that
      // belong to their file and 3 that do not (an invented ministry letter, the year 2029, unrelated text)
      const NOW = Date.UTC(2026, 10, 27);
      const pass = [
        ['תסקירים/תסקיר מלגזה 4417.pdf', '--- עמוד 1 ---\nבודק מוסמך\nמספר סידורי 4417\nכשיר', 'number'],
        ['_נכנס מהמייל/2026-11-20 0901 - scan.pdf', 'לכבוד תפוגן תעשיות בע"מ\nטל\' 052-0000123\nהנדון: הזמנה', 'company'],
        ['היתרים/היתר עבודה בגובה.pdf', 'היתר לעבודה בגובה\nשם העובד: ____\nחתימה', 'word'],
        ['תסקירים/תסקיר מלגזה 4417.pdf', 'תסקיר מלגזה 4417\nבתוקף עד 15/06/2029', 'number'],
        ['תסקירים/תסקיר מלגזה 4417.pdf', 'תסקיר מלגזה 4417\nבתוקף עד:\n15/06/2029', 'number'],
      ];
      const fail = [
        ['היתרים/טופס 4+5.pdf', 'משרד החקלאות ופיתוח הכפר\nהנדון: בקשה לרישיון ייבוא\nתאריך 12/03/2025', /מספר או מילה/],
        ['תסקירים/תסקיר מלגזה 4417.pdf', 'תסקיר מלגזה 4417\nבתוקף עד 2034', /2034/],
        ['תסקירים/תסקיר מלגזה 4417.pdf', 'תסקיר מלגזה 4417\nנבדק בשנת 2029', /2029/],
        ['היתרים/טופס 4+5.pdf', 'משרד הפנים\nבתוקף סמכותי לפי הסעיפים הבאים:\n\nאושר בשנת 2029', /2029/],
        ['_נכנס מהמייל/2026-11-20 0902 - אישור בדיקת מנוף.pdf', 'Chocolate cake: 3 eggs, 200 g flour, bake 40 minutes', /מספר או מילה/],
      ];
      const pr = pass.map((p) => ocrCheck(p[1], p[0], NOW)), fr = fail.map((p) => ocrCheck(p[1], p[0], NOW));
      check('ocrCheck: a number from the name, "תפוגן" (a phone 052-2029... is no year), a word of the form name = verified; an invented ministry letter, unrelated text = not, with the reason; a year up to +6 on or under a validity word ("בתוקף עד 15/06/2029") passes, 2034 beside it, 2029 with no validity word (even with the right number) and a validity word two lines away fail (Fable 27/11/2026); a date from the name in another format counts (27/11/2026)',
        pr.every((r, i) => r.ok && r.by === pass[i][2]) && fr.every((r, i) => !r.ok && fail[i][2].test(r.reason))
        && ocrCheck('נבדק ב-24/10/26', 'בדיקת OCR - 24.10.2026.pdf', NOW).by === 'date'
        && ocrMark('x').indexOf(OCR_UNVERIFIED) === 0 && OCR_UNVERIFIED === '[לא מאומת', { pr, fr });
      // through ocrOne: an invented text is still written, with the mark as its first line, and verified:false; a later call
      // (from 4) keeps one mark, not two; a text about the file has no mark and verified:true
      const say = (txt) => ({ AI: { run: async () => ({ response: txt }) } });
      saved.text = undefined;
      const u1 = await ocrOne(say('משרד הפנים\nשנת 2029'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0]);
      const t1u = saved.text;
      const u2 = await ocrOne(say('סוף המכתב'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 4);
      const t2u = saved.text;
      const v1 = await ocrOne(say('תפוגן בע"מ - סריקה'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0]);
      check('ocrOne: an invented text is written with "[לא מאומת: ...]" first and verified:false; the next pages keep one mark; a text about the file = verified:true, no mark (27/11/2026)',
        u1.ok && u1.verified === false && /2029/.test(u1.unverified) && t1u.indexOf(OCR_UNVERIFIED) === 0 && /משרד הפנים/.test(t1u)
        && u2.ok && u2.verified === false && t2u.split(OCR_UNVERIFIED).length === 2 && t2u.indexOf(OCR_UNVERIFIED) === 0 && /סוף המכתב$/.test(t2u)
        && v1.ok && v1.verified === true && saved.text.indexOf(OCR_UNVERIFIED) < 0, { u1, u2, v1, t1u, t2u });
      // security review 27/11/2026 (1): each call is checked on its own pages: a real first part does not certify an invented
      // next one, and a real next part does not remove the mark of invented earlier pages
      const u4 = await ocrOne(say('משרד החקלאות\nהנדון: רישיון ייבוא'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 4);
      const t4u = saved.text;
      await ocrOne(say('משרד הפנים\nשנת 2029'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0]);
      const v3 = await ocrOne(say('תפוגן בע"מ - המשך'), 't', 'x/scan.pdf', 'scan.pdf', OCR_MODELS[0], 4);
      check('ocrOne per call: real pages 1-3 + invented page 4 = marked; invented pages 1-3 + real page 4 = the mark stays, one mark, verified:false (security review 27/11/2026)',
        u4.verified === false && t4u.indexOf(OCR_UNVERIFIED) === 0 && /תפוגן/.test(t4u)
        && v3.verified === false && /earlier pages/.test(v3.unverified) && saved.text.indexOf(OCR_UNVERIFIED) === 0 && saved.text.split(OCR_UNVERIFIED).length === 2 && /2029/.test(saved.text.split('\n')[0]), { u4, v3, t4u, t: saved.text });
      // 11/12/2026: two engines. A date or number only the first engine has = unverified; "<" or ">" next to a digit = unverified;
      // too few details = unverified; dates match across 12/03/2026 and 12.03.26.
      const nums = (from, n) => Array.from({ length: n }, (_, k) => String(10000 + (from + k) * 7)).join(' ');
      const x1 = ocrCross('תעודה 12/03/2026\nמספר 4417 כמות 250', 'תעודה 12.03.26 מספר 4417 כמות 250 ועוד');
      const x2 = ocrCross('מכתב משרד הפנים שנת 2029', 'כלום 123 ו 456');
      const x3 = ocrCross('ערך <5 מספר 4417 כמות 250', 'ערך >5 מספר 4417 כמות 250');
      const x5 = ocrCross('מספר 4417', '  ');
      check('ocrCross: same details = ok; invented number = not ok; "<" vs ">" does not fail alone but sets angle (a note for the eye); empty second text = not ok (11/12/2026)',
        x1.ok && x1.matched === 3 && !x2.ok && x2.missing.indexOf('2029') >= 0 && x3.ok && x3.angle && !x5.ok
        && ocrCrossLine(3).indexOf(OCR_CROSS_OK) === 0 && OCR_CROSS_OK === '[נבדק בשני מנועים', { x1, x2, x3, x5 });
      // 11/12/2026 (the 9 scans of 10/12/2026 were all "unverified", 5 falsely): 5 pairs that must verify and 4 that must not, built from the
      // real causes: a number split by a space, O for a zero, one digit more, a URL, handwriting read at 62%; and the invented ones at 0-12%
      const okPairs = [['מספר 80 150 בתעודה', 'מספר 80150 בתעודה'], ['קוד 07866 ומספר 4417', 'קוד O7866 ומספר 4417'], ['ח.פ. 519999999 תאריך 12/03/2026', 'ח.פ. 5199999990 תאריך 12.03.26'],
        ['ראו https://x.co/a?id=267&v=3 ומספר 4417 וגם 250', 'מספר 4417 וגם 250'], [nums(0, 8), nums(0, 5)]];
      const badPairs = [[nums(0, 11), nums(0, 1)], [nums(0, 26), nums(0, 3)], ['תעודת אנליזה בלי מספרים', 'משהו אחר'], ['מספר 4417', ' ']];
      const ok5 = okPairs.map((q) => ocrCross(q[0], q[1])), bad4 = badPairs.map((q) => ocrCross(q[0], q[1]));
      check('ocrCross pairs: 5 that must verify do (spaced number, O for zero, extra digit, URL ignored, 62% handwriting), 4 that must not do not (1 of 11, 3 of 26, nothing to compare, empty)',
        ok5.every((r) => r.ok) && bad4.every((r) => !r.ok), { ok5, bad4 });
      check('routine-db has the ocr_cross op, logged, and the tool pins the model to 2.2.0 (2.0 and 2.1 are not for commercial use)',
        /body\.op === 'ocr_cross'/.test(readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')) && /ocr_cross:/.test(readFileSync(new URL('../../functions/_claudelog.js', import.meta.url), 'utf8'))
        && /MODEL_VERSION = "2\.2\.0"/.test(readFileSync(new URL('../../tools/ocr-second.py', import.meta.url), 'utf8')));
      // (2): a word of the name counts only whole, 4+ letters, with one Hebrew prefix letter at most
      check('ocrCheck words: "the" of a name is no match, "ארון" is not found inside "הארונות", "בארון" (prefix) counts (security review 27/11/2026)',
        !ocrCheck('the weather is nice there', 'x/the forklift report.pdf', NOW).ok && !ocrCheck('הארונות במחסן', 'דוחות/ארון.pdf', NOW).ok
        && ocrCheck('נבדק בארון החשמל', 'דוחות/ארון.pdf', NOW).by === 'word' && ocrCheck('the forklift was checked', 'x/the forklift report.pdf', NOW).by === 'word');
    } finally { globalThis.fetch = real; }
  })();
  // 26/10/2026 (dev request: a copier scan, "no scanned page image"): black and white pages are CCITT Group 4.
  // SYN_G4 is a synthetic 300x200 page made by PIL (a filled box, a ring, lines, a frame), saved by ImageMagick with -compress Group4.
  await (async () => {
    const SYN_G4 = 'JVBERi0xLjMgCjEgMCBvYmoKPDwKL1BhZ2VzIDIgMCBSCi9UeXBlIC9DYXRhbG9nCj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovS2lkcyBbIDMgMCBSIF0KL0NvdW50IDEKPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1BhcmVudCAyIDAgUgovUmVzb3VyY2VzIDw8Ci9YT2JqZWN0IDw8IC9JbTAgOCAwIFIgPj4KL1Byb2NTZXQgNiAwIFIgPj4KL01lZGlhQm94IFswIDAgMzAwIDIwMF0KL0Nyb3BCb3ggWzAgMCAzMDAgMjAwXQovQ29udGVudHMgNCAwIFIKL1RodW1iIDExIDAgUgo+PgplbmRvYmoKNCAwIG9iago8PAovTGVuZ3RoIDUgMCBSCj4+CnN0cmVhbQpxCjMwMCAwIDAgMjAwIDAgMCBjbQovSW0wIERvClEKCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iagozMQplbmRvYmoKNiAwIG9iagpbIC9QREYgL1RleHQgL0ltYWdlQiBdCmVuZG9iago3IDAgb2JqCjw8Cj4+CmVuZG9iago4IDAgb2JqCjw8Ci9UeXBlIC9YT2JqZWN0Ci9TdWJ0eXBlIC9JbWFnZQovTmFtZSAvSW0wCi9GaWx0ZXIgWyAvQ0NJVFRGYXhEZWNvZGUgXQovRGVjb2RlUGFybXMgWyA8PCAvSyAtMSAvQmxhY2tJczEgZmFsc2UgL0NvbHVtbnMgMzAwIC9Sb3dzIDIwMCA+PiBdCi9XaWR0aCAzMDAKL0hlaWdodCAyMDAKL0NvbG9yU3BhY2UgMTAgMCBSCi9CaXRzUGVyQ29tcG9uZW50IDEKL0xlbmd0aCA5IDAgUgo+PgpzdHJlYW0KJqC2CpKblf////////////IwDw1f/////////zsIGPzusMv87DDT/BA/wg/wQP8Iho1D/CIMKw/wiGBIP9Agb/CCDD/QIG/wggw/0m/0EG/0EG/0m/0EG/wkw/0m/6f9Jv9Jv9Jv9Jv9Jv9Jv+n/Sb/Sb//9Jv9Jv//0m/6f9b/p/1v+n/W/6f9b/p///W/6f//1v+n//xW/p/////Sb///////0m//////////////////////20vM82jiM82jiM82jiM0cRxGaOI4jNHEcRmjiOLOI4jNHEcRmjiOIzRxHEZo4jeZo4gpdHEb/DBMq4YJlXDBMqEz2VCZ4pM8UmeKV4SZVwkyrhJlQglpBBaQR36QQXhojrDCZToMJgsMF4YTKdBgtIMFhKiP6CZTpBMp0EF4QTKdBBMp0EF6QILwbSDQQWHSDQIEkHSaBAkmFoLDC0mFhJhQ2CSCC4ekEF4T8MYYwxhsMYbb224hNsKL2F4YYbbDbu7dVSCQSCSCC+ER6ER6ER5BEeQRHkiPpEdYSI6CRHQSI6CRHQSI6CCI6iER1+0R7aI+lCL6UIvpQi6QSCLoIJIj9hWcgEFZRAIKyiAQVlEAgSwQIEuCBL/YIxpMIvbBBnomCDPRbOdbPQLDKxYZVFso4STKoElhBbKoCSZU3+kyrN1lWfkyrP/DPyZVn9YZXrZ4eyvC2V62VwSTK8JLCCSwl/srj3wz3ZWHtMrirWGeFs9rDKjsq0kyrC8ILZUBJMqwksI46/2V4JJleCSZXAkmVwJJleUOEyvKHWyh+yhwtlDhJMocJLCBJYIJJhbK0+z+2VN4fD77W3tbC77StJAl/wyuCL7K8Ivsr0R5leiPsrgi/oIutFPwgi6SCRHSSCLpIIIusIIjpIEER1X+yshmsroZ8KxAz3SDPlIM90mfISfQTKyEEyuhJlYggtIIJlYggTKv+kyrgwTKtBnsq4YJlWgzxSDKsq0GeKCjCTKuEEyrQQTKuEEyrQILSCC1/2U6DRHWGFpBhMp0GEynTBYSDBYSaQTKigmVEIJlOggmU6CBMp0CC6/2Fg2kDaQdIOkHQToLCTQSYJIILSCC0ggtIIE7KD+4Yw2Gw2Gw3YbbbbblD//YbDhw7TcKkkEgglr/oj8ER0R9AiOiPQRHRH0UOEXQQIjoj6KHCLqGinRHQQIjoj4IER0R0EccIjoECI6I6QQQ/0sMohMIvJMEY0mEX0mEzzCwz+mEzzRHQSSZUwsMrwSTKmEkypgktJr/SZR0yrPllWfFhnxYZ8WGVgWGVhx2R0EFs9hJMqwkmVYSTKsJJlIS/+yqWVh3TKw7plYd0ysO6ZWHdbOOE7OOFhlDhbKHC2UOC2UOCSwlX/sr0yusruGsNYawwrDCStK0rSTSZXhKyiPpMrrK5Ef4RfZXIj7KwIv6CLrCRH3CRH8IIusIIukgQRHSQQIuktKv0tlWmVaDBMq0GeyrQZ7pBniEme6CDPDDKuEEyrQQTKuECZVoIJlWmVaX/2VFlOgYTKdBgtIMLSDCZThBgsJBlO2VFBMFhBMp0EEynQILS0kv9JpoN4bSBtIOkHQTtBINBBMKGwobBJMEl/+HcGwbDYbDYbDbcQohNWv/pEdLDQaCI8kR0EwmFBQgiOgkqoIuv9LZSAi6RTojyKhEfShF8IJIj6KcIvhHcp4Rxwi+Edwi6CBBWV5hwi6QRdIEXXspHS0mUeyjpgjGlhmtMEGewsM9rDPYWw8MqwtnsJJlWCSZR0yqJlWv/S2VNMqaZVplYsMElhnHCwyh1vsJIMJJhbKmtLSZWn/SZXJlcsN77HsbKwV31oLQSTK5Mrkyh//+yssq0yrBGJlWCMbKsEY2VYIx4QIx6DCBGEkECMJIIEYSTKtMq1Ff+kkzumVFlOgYTKdBhYSDBYSDBaCDKdBHiEEwWCCZUQQTKdMp1pUyg//hpgkmg6QMMMMMNhsMNttaTSWyj9LS2qDGHDTTTwoTtUl/6XRHSRHSRHSBEdEfCCI8EER4IER0R8IER0R9sJEfCBEdEdJEdJEdIIjpJlB/9JJlUTKomVRMIvIKEXkFCLyCwysCwyrYIEFDKsJJlUTKomVRMrl/+kkyvTK9Mr0yrWDWDWzjrZcA9gkmV6ZXplemVf/0vZWJlYmVa22Vn9ivaSS2e0ysTKxaRHTKI+lpJMqEyoWgmVBVgsIEY2U57BYQIx4R7O5Q4eEeyoQZUWVCZTplDhf/+kwtgkmCSwkGgQQdBBwggwoYYUWg2FsEkwSWgoplEWVT6SWGmmmEGgbDYYTPAgg0000lsoj/6SRHSRHSRHQSI6QRHgkR8JEfCRHwkCO4aRHSRHSRHSRHQSZRH/0kkmVNMr1oLQUIvBAkEXwgSCL4QIKGdwQUMp3s/pn9MqaZVr/9LSSZXJlYEyuTKxYMLDCwwsMFsNIMroZWJlcmU6ZRBSPpaWkyrTKhMqFoJlQiPaCL+giP4QRfwjDnHaTPCZUJlWmER1//6STKHWkyhwmUOsIIHCCDCgwwsIIMEkECDGGCSYJJlDoEmUgpH/SSSSYTV3YbDBBtsModtNMIIL2Ugqf/9Ij6CI6QRHSCI6QRHQQRHYQRHYQIjwQIj0QaRH0iPpEdAkykFI/6SSSSQZXJlemVyZXJlcFBGMIKCMYQUIuSBGNFQQzjwyuQZXCITKP//0kkmVaZVplWFhBYS2PYrawz3DEGR0kyhwiOtlIKP9LS0kmU6ZThModMocLCCZQ57CwQIx4R7CwwSQZQ4iIhMo5R//paSSTTVsJhWGw2HDs7gmUco5R//pJJJIIjpBEdKFCQSSI+giP0R+iP0Edwv2Ucr/+kkkkyuTKwEYQQIwggRhBAi6BAgoYIKGfIZ8hnyGVYIwmUco5R/+klpJJMqEyoCZThYQWEEynBfhniGd0Gd0zwU5DLmUco5VP/+lpBJhNaCYUHDgwocOGFhozBc4mehVLKp/S0kkkkF1aSCQSCDDDYbdtnmCZRyqFUKpZVP6SWkkkgRhBBF0EEXQQIuggRdAgiOgQIuoRfhF9BF9BF9AjCQRdIIumehVCqFUKp//SSSSSZThMpwmU4TKcJlOCZTgvDPEM8QzxDPFnhM7pnoVQqhVCp//0kkkgkEmEwmFDhw/DQaDQaDQYQZVCqFT7KoVQrvpekkgkEqhJIJBBeGGGG229s8yqFTKoVP/paSSSSQSQIwggRhBAjCCBGEEeIQIutKEXkCMcIvoEY0EX0CMYZUyqFTKoVMqf/9JJJJBBJlDhMocJlDhYQWCCZU/gwsMEkGgwSQYJIMqZUzzKmVPsqf9JJLSSSQTV3d/pBsNg2HDs/nmVMqZUyplT//6SQSCQSCCLoIIuggiOgQRHQIIjr/hF+EX0EX0EX0EXQZUyplTKmVMr//6SSQSQSCCCCCZQ4WCCZQ4JlDgmV//DBJBgkgwSQZQ6Z/P5Uyplf2VMr/6Wkkgkgkgggru09lf0kg2HDtBn8rz+VMryplf2VnS0tJJJBBJBBBF0EEXQQRdBAi6ZX/+EX0EXkEX0EXwz8fyvP5XlTK8r/+lpJJBJJBBIIJhMJhMr/+kkHBoNBn8ryvP5XleV/ZX/9JJJJBBIJBBBBJIIIL9lf/DbbYZ+Px/K8ryvK8ryv//6SSSCQQQQQQQIwggRhBAjCZXleV/SSSQIxIEY0CMYZ+Px+K8ryvK8rv/pJJaSQSCSCCCCChw2V5XfS/SBw4Z+PxXlcfivK8rrK8rv/pJJJIIIIJBBBBBAjCCBF0yusrv6SSSCL6CL4Z+Ph+PxXH4rrK7sq+lpJJJBJJBBBBBBBBBQ2V1ld/9LSDQZ8Px8PxXFeVxXFeVxXf9L0kkEEgkEEEEEEEEECLplcV1lcV3SS0koRfDPh+Ph8Ph+K4riu7K7/pJJJJIJBIJBBBBBBBMriuK4rv/pJJJBnw+H4riuK4riuK4riuK7+IiIiIiIiIiIiIiIiIiIiIiIiIiIj/////GACACAplbmRzdHJlYW0KZW5kb2JqCjkgMCBvYmoKMjk4OQplbmRvYmoKMTAgMCBvYmoKL0RldmljZUdyYXkKZW5kb2JqCjExIDAgb2JqCjw8Ci9GaWx0ZXIgWyAvQ0NJVFRGYXhEZWNvZGUgXQovRGVjb2RlUGFybXMgWyA8PCAvSyAtMSAvQmxhY2tJczEgZmFsc2UgL0NvbHVtbnMgMTA2IC9Sb3dzIDcxID4+IF0KL1dpZHRoIDEwNgovSGVpZ2h0IDcxCi9Db2xvclNwYWNlIDEwIDAgUgovQml0c1BlckNvbXBvbmVudCAxCi9MZW5ndGggMTIgMCBSCj4+CnN0cmVhbQr+fDU//KQPwQPhEyA+kG+gQYfCQb6Cb6TfpvpP1b9X0n6t+v99X9ce/0n//////NoujCM0cRdGEZojowrI6M0YRdHER0eRhBAsugQUUhI+yuQkdYs7rCCFhCohBCwh0hiR0GVju7phpJIIJJJxLoUEYTkdIIjojpBGEyhyh0IhBYQKiOgQJIEU6pF1pCKQikEEO2YRogghEIJoRHoup5MIS6SSI6I6LoSOhEILcIJlDleEJdCynKgIV+ysQiIkdCR0eQ7iOEEKQQQsEKj7Z7PU07FJQkEF1EMrIiLiIiIRQ6iCBCXRHRHRhEdEhEdGEECsjojokI4gQJLlCERYIROJIRHHNoIIQQQl0IrOITaPJIujCBAki6CCzyCKHCI+kR0EEKRHQQIUiOgRQ6PLiEEwSTBJDpYkdf3socq0kkLXzaSEUhBAhxCQSdscQghZVCoRhDEWVZRwQgirKHCBFDhBFDsIIQghEUhsqysKsodL/2R8TCJ0kR0bU0RmhZUIJN7CFqU4owhN4pCM2hFghQThBBIjqgkinYkdIIugkbXMIkIwhSMLEfDCFhso6I6E2jC4mEYSSQiJdBBYQWEFkdMZ4UTaHiIpJGEfRhBBCEENpJCLKHEsIfRhCkkXQQTBMEwTKfiR0YSUqCWFHKOIpCkCCFIECEIIWCEUggsIJhYRVhEdCJhTCNEJHQuEE0R0EEytEkkkkOJ0QIEIILl0JdF0LSQiJHRdDsIcuggmVQpwQj8S6SEjoui6CCYTKcpwQiOKQpF0XQQTCZTlOU4IYpF0IsJhMJhMJhCa0kXSRdJCIsJhCIwQIRI6PoWEwvZRBTghEbFIujaLphCcUECEjpI2mVYQ4iJ9YkdG1QIFpAgQiIQQl1ERERERERERER4AIAIKZW5kc3RyZWFtCmVuZG9iagoxMiAwIG9iago2NzIKZW5kb2JqCjEzIDAgb2JqCjw8Cj4+CmVuZG9iagoxNCAwIG9iago2NzIKZW5kb2JqCjE1IDAgb2JqCjw8Cj4+CmVuZG9iagoxNiAwIG9iago2NzIKZW5kb2JqCjE3IDAgb2JqCjw8Ci9UaXRsZSA8RkVGRjAwNzMwMDc5MDA2RTAwMDA+Ci9DcmVhdGlvbkRhdGUgKEQ6MjAyNjEwMjYxNTI2NTYpCi9Nb2REYXRlIChEOjIwMjYxMDI2MTUyNjU2KQovUHJvZHVjZXIgKGh0dHBzOi8vbGVnYWN5LmltYWdlbWFnaWNrLm9yZykKPj4KZW5kb2JqCnhyZWYKMCAxOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTAgMDAwMDAgbiAKMDAwMDAwMDA1OSAwMDAwMCBuIAowMDAwMDAwMTE4IDAwMDAwIG4gCjAwMDAwMDAzMDAgMDAwMDAgbiAKMDAwMDAwMDM4NCAwMDAwMCBuIAowMDAwMDAwNDAyIDAwMDAwIG4gCjAwMDAwMDA0NDAgMDAwMDAgbiAKMDAwMDAwMDQ2MSAwMDAwMCBuIAowMDAwMDAzNzAzIDAwMDAwIG4gCjAwMDAwMDM3MjMgMDAwMDAgbiAKMDAwMDAwMzc1MSAwMDAwMCBuIAowMDAwMDA0NjM0IDAwMDAwIG4gCjAwMDAwMDQ2NTQgMDAwMDAgbiAKMDAwMDAwNDY3NiAwMDAwMCBuIAowMDAwMDA0Njk2IDAwMDAwIG4gCjAwMDAwMDQ3MTggMDAwMDAgbiAKMDAwMDAwNDczOCAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDE4Ci9JbmZvIDE3IDAgUgovUm9vdCAxIDAgUgovSUQgWzw4MzI1ZmVlMDE0ODI4ZjQzMDYyMGVmMTVkOTE5NmUxZDg5NDU0NmZjMzVjMWMxNGYzYTc4NzE3MzExOTIzNmU2PiA8ODMyNWZlZTAxNDgyOGY0MzA2MjBlZjE1ZDkxOTZlMWQ4OTQ1NDZmYzM1YzFjMTRmM2E3ODcxNzMxMTkyMzZlNj5dCj4+CnN0YXJ0eHJlZgo0ODk0CiUlRU9GCg==';
    const buf = Uint8Array.from(atob(SYN_G4), (c) => c.charCodeAt(0));
    const imgs = pdfCcitt(buf, 5);
    const g = imgs.length ? g4Gray(imgs[0].data, imgs[0].columns, imgs[0].rows, 1) : null;
    const at = (x, y) => g.gray[y * g.width + x];
    let black = 0; if (g) for (const v of g.gray) if (v < 128) black++;
    check('pdfCcitt + g4Gray: the Group 4 page decodes to the exact pixels PIL drew (13628 black; box, frame, white inside)', imgs.length === 1 && imgs[0].columns === 300 && imgs[0].rows === 200 && g.lines === 200 && black === 13628 && at(50, 50) === 0 && at(10, 10) === 255 && at(0, 0) === 0 && at(200, 100) === 255, { n: imgs.length, black });
    { const cut = g4Gray(imgs[0].data.subarray(0, 40), 300, 200, 1); let blackRest = 0; for (let i = cut.lines * cut.width; i < cut.gray.length; i++) if (cut.gray[i] !== 255) blackRest++;
      check('g4Gray: a truncated stream stops early and the unread rows are white, not black; ccittPng refuses it (27/10/2026 retro)', cut.lines < 180 && blackRest === 0 && await ccittPng({ data: imgs[0].data.subarray(0, 40), columns: 300, rows: 200 }).then(() => false, () => true), { lines: cut.lines, blackRest }); }
    const h = g4Gray(imgs[0].data, 300, 200, 2), png = await grayPng(h.width, h.height, h.gray);
    const dv = new DataView(png.buffer, png.byteOffset);
    const idat = png.subarray(41, 41 + dv.getUint32(33));
    const raw = new Uint8Array(await new Response(new Blob([idat]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    check('half size gray PNG: signature, IHDR 150x100 8-bit gray, and IDAT inflates to the rows (filter 0)', h.width === 150 && h.height === 100 && png[1] === 80 && dv.getUint32(16) === 150 && dv.getUint32(20) === 100 && png[24] === 8 && png[25] === 0 && raw.length === 151 * 100 && raw[0] === 0 && raw[151 + 1 + 25] === h.gray[150 + 25]);
    check('a PDF with no CCITT image gives no pages', pdfCcitt(Uint8Array.from([37, 80, 68, 70, 1, 2]), 3).length === 0);
  })();
  check('od_pull never into the mail-flow folders (draft, file request, inbox, calendar queue, OCR text): those take files through mail_draft / mail_request only (25/10/2026 retro)', (() => {
    const t = (d) => odPullCheck({ agent: 'dev', why: 'to a flow folder', from: 'x/a.txt', dir: d });
    return OD_TRIGGER_DIRS.length === 14 && OD_TRIGGER_DIRS.every((d) => !!t(d).error) && !!t(OD_DRAFT + '/sub').error && !t('22_x/09_y').error;
  })());
  check('od_mkdir and od_put_pdf refuse every flow-trigger folder, OCR text folder included (01/11/2026, STATUS retro 25/10)', (() => {
    const mk = (parent, name) => odMkdirCheck({ agent: 'dev', why: 'to a flow folder', parent, name });
    const put = (d) => odPutPdfCheck({ agent: 'dev', why: 'to a flow folder', dir: d, name: 'a.pdf' }).error;
    return OD_TRIGGER_DIRS.every((d) => mk(d, 'x').error === 'bad parent' && mk('22_x', d).error === 'bad name' && put(d) === 'bad dir') && !mk('22_x', 'new').error && put('22_x') !== 'bad dir';
  })());
  check('every OneDrive trigger folder in power-automate-mail.md is in OD_TRIGGER_DIRS (01/11/2026, STATUS retro 25/10)', (() => {
    const doc = readFileSync(internalPath('project-files/power-automate-mail.md'), 'utf8');
    const dirs = [...doc.matchAll(/\u05e2\u05dc `\/[^`]*\/(_[^`/]+)`/g)].map((m) => m[1]);
    return dirs.length >= 7 && dirs.every((d) => OD_TRIGGER_DIRS.indexOf(d) >= 0);
  })());
  check('od_pull: one file from the desktop INTO a folder of the safety folder; never from inside it, never into old versions, never above the desktop (24/10/2026)', (() => {
    const ok = odPullCheck({ agent: 'dev', why: 'to the binder', from: 'תקני ISO/2026/a.docx', dir: '22_x/09_y' });
    return ok.from === OD_DESKTOP + 'תקני ISO/2026/a.docx' && ok.to === OD_ROOT + '22_x/09_y' && ok.name === 'a.docx'
      && !odPullCheck({ agent: 'dev', why: 'to delete', from: 'x/a.pdf', dir: OD_TRASH_DIR }).error
      && !!odPullCheck({ agent: 'dev', why: 'inside', from: 'ניהול בטיחות/a.pdf', dir: '22_x' }).error
      && !!odPullCheck({ agent: 'dev', why: 'old versions', from: 'x/a.pdf', dir: '22_x/_גרסאות קודמות' }).error
      && !!odPullCheck({ agent: 'dev', why: 'climb up', from: '../a.pdf', dir: '22_x' }).error && !!odPullCheck({ agent: 'dev', why: 'a folder', from: 'x/folder', dir: '22_x' }).error
      && !!odPullCheck({ agent: 'dev', why: 'climb', from: 'x/a.pdf', dir: '../y' }).error && !!odPullCheck({ agent: 'dev', why: 'x', from: 'x/a.pdf', dir: '22_x' }).error;
  })());
  check('od_pull dest desktop: between folders outside the safety folder, never into it, never into old versions (24/10/2026)', (() => {
    const ok = odPullCheck({ agent: 'dev', why: 'tidy old iso', from: 'iso9001/a/x.pdf', dir: 'iso9001/b', dest: 'desktop' });
    return ok.to === OD_DESKTOP + 'iso9001/b' && ok.from === OD_DESKTOP + 'iso9001/a/x.pdf'
      && !!odPullCheck({ agent: 'dev', why: 'into safety', from: 'iso9001/x.pdf', dir: '\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/22_x', dest: 'desktop' }).error
      && !!odPullCheck({ agent: 'dev', why: 'old versions', from: 'iso9001/x.pdf', dir: 'iso9001/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea', dest: 'desktop' }).error
      && !!odPullCheck({ agent: 'dev', why: 'climb up', from: 'iso9001/x.pdf', dir: '../b', dest: 'desktop' }).error
      && !!odPullCheck({ agent: 'dev', why: 'bad dest', from: 'iso9001/x.pdf', dir: 'b', dest: 'drive' }).error;
  })());
  check('od_swap: replaces ONE old pdf / docx on the desktop OUTSIDE the safety folder with a file from INSIDE it; the old goes to a versions folder, never deleted (31/10/2026)', (() => {
    const P = { agent: 'main-chat', why: 'new emergency guideline', old: '2026/iso/ISO x/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/a.pdf', new: '17_\u05d7\u05d9\u05e8\u05d5\u05dd/\u05d0\u05de\u05d5\u05e0\u05d9\u05d4/b.pdf' };
    const ok = odSwapCheck(P);
    return ok.old === OD_DESKTOP + P.old && ok.dir === OD_DESKTOP + '2026/iso/ISO x/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea' && ok.newFull === OD_ROOT + P.new && ok.oldName === 'a.pdf' && ok.newName === 'b.pdf' && ok.type === 'pdf'
      && !!odSwapCheck({ ...P, old: '\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/x/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: '2026/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: '2026/\u05dc\u05de\u05d7\u05d9\u05e7\u05d4/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: '../a.pdf' }).error && !!odSwapCheck({ ...P, old: 'a.pdf' }).error && !!odSwapCheck({ ...P, old: '2026/a.exe' }).error
      && !!odSwapCheck({ ...P, new: OD_TRIGGER_DIRS[0] + '/b.pdf' }).error && !!odSwapCheck({ ...P, new: '17_\u05d7\u05d9\u05e8\u05d5\u05dd/b.docx' }).error
      && !!odSwapCheck({ ...P, new: '08_\u05e8\u05e4\u05d5\u05d0\u05d4/b.pdf' }).error && !!odSwapCheck({ ...P, new: '99_x/b.pdf' }).error
      && !!odSwapCheck({ ...P, new: '../b.pdf' }).error && !!odSwapCheck({ ...P, new: 'b.pdf' }).error && !!odSwapCheck({ ...P, why: 'x' }).error && !!odSwapCheck({ ...P, agent: 'Bad Agent' }).error;
  })());
  check('od_swap site iso: the old copy only under the iso site safety folder, on the iso drive; any other site value refused; desktop swaps keep the own drive (31/10/2026)', (() => {
    const N = '17_חירום/אמוניה/b.pdf';
    const P = { agent: 'main-chat', why: 'new emergency guideline', site: 'iso', old: ISO_SWAP_ROOT + 'הנחיות.pdf', new: N };
    const ok = odSwapCheck(P);
    const own = odSwapCheck({ ...P, site: undefined, old: '2026/iso/a.pdf' });
    return ok.drive === 'drives/' + ISO_DRIVE && ok.base === '' && ok.old === P.old && ok.dir + '/' === ISO_SWAP_ROOT && ok.newFull === OD_ROOT + N
      && own.drive === 'me/drive' && own.old === OD_DESKTOP + '2026/iso/a.pdf'
      && !!odSwapCheck({ ...P, old: 'iso תפוגן ושר/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: 'other/ניהול בטיחות/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: ISO_SWAP_ROOT + '_גרסאות קודמות/a.pdf' }).error
      && !!odSwapCheck({ ...P, old: ISO_SWAP_ROOT + '../a.pdf' }).error
      && !!odSwapCheck({ ...P, site: 'hr' }).error && !!odSwapCheck({ ...P, site: true }).error;
  })());
  check('od_swap site iso: also the system documents folder and pptx (07/12/2026, the old org chart); other folders of the site and other types still refused', (() => {
    const SYS = 'iso \u05ea\u05e4\u05d5\u05d2\u05df \u05d5\u05e9\u05e8/\u05de\u05e1\u05de\u05db\u05d9 \u05de\u05e2\u05e8\u05db\u05ea/';
    const N = '22_ISO \u05d5\u05de\u05d1\u05d3\u05e7\u05d9\u05dd/x/01.01_c.pptx';
    const P = { agent: 'main-chat', why: 'new org chart', site: 'iso', old: SYS + 'org.pptx', new: N };
    const ok = odSwapCheck(P);
    return ISO_SWAP_ROOTS.indexOf(SYS) >= 0 && ISO_SWAP_ROOTS[0] === ISO_SWAP_ROOT && ok.type === 'pptx' && ok.dir + '/' === SYS && ok.iso === true
      && !!odSwapCheck({ ...P, old: SYS.slice(0, -1) }).error
      && !!odSwapCheck({ ...P, old: 'iso \u05ea\u05e4\u05d5\u05d2\u05df \u05d5\u05e9\u05e8/\u05de\u05e1\u05de\u05db\u05d9 \u05de\u05e2\u05e8\u05db\u05ea x/org.pptx' }).error
      && !!odSwapCheck({ ...P, old: SYS + 'org.pdf' }).error
      && !!odSwapCheck({ ...P, old: SYS + 'org.xlsx', new: N.replace('pptx', 'xlsx') }).error
      && !!odSwapCheck({ ...P, old: SYS + OD_ARCHIVE_DIR + '/org.pptx' }).error
      && !odSwapCheck({ ...P, site: undefined, old: '2026/iso/org.pptx' }).error
      && !isoUpCheck({ agent: 'main-chat', why: 'put back by hand', file: SYS + OD_ARCHIVE_DIR + '/org.pptx' }).error;
  })());
  check('flow 10 runs both swap roots after Michael widened its two Conditions (07/12/2026 15:23): the system documents folder goes to the flow with its own add and old-versions paths, and any root not in the flow list still gets the clear error', (() => {
    const SYS = 'iso \u05ea\u05e4\u05d5\u05d2\u05df \u05d5\u05e9\u05e8/\u05de\u05e1\u05de\u05db\u05d9 \u05de\u05e2\u05e8\u05db\u05ea/';
    const N = '22_ISO \u05d5\u05de\u05d1\u05d3\u05e7\u05d9\u05dd/x/01.01_c.pptx';
    const sys = odSwapCheck({ agent: 'main-chat', why: 'new org chart', site: 'iso', old: SYS + 'org.pptx', new: N });
    const safe = odSwapCheck({ agent: 'main-chat', why: 'new org chart', site: 'iso', old: ISO_SWAP_ROOT + 'org.pptx', new: N });
    const r = isoSwapRequest(sys);
    return ISO_FLOW_ROOTS.length === 2 && ISO_FLOW_ROOTS[0] === ISO_SWAP_ROOT && ISO_FLOW_ROOTS.indexOf(SYS) >= 0
      && ISO_FLOW_ROOTS.every((x) => ISO_SWAP_ROOTS.indexOf(x) >= 0)
      && !sys.error && !r.error && r.kind === 'swap' && r.add_dir === '/sites/iso/Shared Documents/' + SYS.slice(0, -1)
      && r.move_to.endsWith('/sites/iso/Shared Documents/' + SYS + OD_ARCHIVE_DIR + '/org.pptx')
      && ISO_FLOW_MISSING.indexOf('flow 10 does not cover') === 0
      && !safe.error && !isoSwapRequest(safe).error && isoSwapRequest(safe).kind === 'swap'
      && !isoUpCheck({ agent: 'main-chat', why: 'put back by hand', file: ISO_SWAP_ROOT + OD_ARCHIVE_DIR + '/org.pptx' }).error;
  })());
  check('flow 10 (iso swaps): the request file holds an add into the iso folder and a move into its old-versions folder, with absolute and server-relative urls; a quote is doubled (31/10/2026)', (() => {
    const N = '17_\u05d7\u05d9\u05e8\u05d5\u05dd/b.pdf';
    const c = odSwapCheck({ agent: 'main-chat', why: 'new emergency guideline', site: 'iso', old: ISO_SWAP_ROOT + "a'x.pdf", new: N });
    const r = isoSwapRequest(c), o = new URL(ISO_SITE_URL).origin;
    return c.iso === true && r.kind === 'swap' && r.add_src === '/' + OD_ROOT + N && r.add_name === 'b.pdf'
      && r.add_dir === '/sites/iso/Shared Documents/' + ISO_SWAP_ROOT.slice(0, -1)
      && r.move_from === o + "/sites/iso/Shared Documents/" + ISO_SWAP_ROOT + "a'x.pdf"
      && r.move_to === o + '/sites/iso/Shared Documents/' + ISO_SWAP_ROOT + OD_ARCHIVE_DIR + "/a'x.pdf"
      && OD_ISO_SWAP.endsWith('/_\u05d4\u05d7\u05dc\u05e4\u05d5\u05ea iso') && OD_TRIGGER_DIRS.indexOf('_\u05d4\u05d7\u05dc\u05e4\u05d5\u05ea iso') >= 0
      && odSwapCheck({ agent: 'main-chat', why: 'new emergency guideline', old: '2026/a.pdf', new: N }).iso === false
      && !!isoSwapRequest(odSwapCheck({ agent: 'main-chat', why: 'new emergency guideline', site: 'iso', old: ISO_SWAP_ROOT + 'a#1.pdf', new: N })).error;
  })());
  check('od_move never into a flow folder: a mailed csv / txt there would run as a flow request (security review 31/10/2026)', (() => {
    const t = (d) => odMoveCheck({ agent: 'routine-mail-filing', why: 'filing a mail', from: 'x.csv', to_dir: d, name: 'x.csv' });
    return OD_AUTO_DIRS.every((d) => !!t(OD_AUTO + '/' + d).error) && !!t(OD_AUTO).error && !!t(OD_OCR_DIR).error && !t('22_x/09_y').error;
  })());
  check('od_move: an inbox file with hidden direction marks moves to not filed with a clean name, by its exact name, the escaped exact, or the clean name (15/12/2026, dev-20261215155638-s2ea)', (() => {
    const real = '2026-09-08 1703 - ‏‏שירות .docx', clean = '2026-09-08 1703 - שירות .docx';
    const esc = '2026-09-08 1703 - \\u200f\\u200fשירות .docx', seen = '2026-09-08 1703 -   שירות .docx';
    const named = '2026-09-08 1703 - שירות  (הצעת מחיר).docx';
    const T = (from, name) => odMoveCheck({ agent: 'routine-mail-filing', why: 'a quote, not filed', from, to_dir: OD_INBOX + '/' + OD_SKIP, name });
    const a = T(real, named), b = T(esc, named), c = T(clean, named), d = T(seen, named);
    return !a.error && a.from.endsWith('/' + real) && !b.error && b.from.endsWith('/' + real) && !c.error && c.inbox === clean && !d.error
      && !!T(real, '2026-09-08 1703 - ‏שירות  (x y).docx').error && !!T(real, 'other (הצעה).docx').error
      && !!T('a\\u005c.pdf', 'a.pdf').error && odExactUnescape('a\\u0041.pdf') === 'a\\u0041.pdf' && odExactUnescape('a\\u200fb') === 'a‏b'
      && odInboxMatch(['x.pdf', real], clean) === real && odInboxMatch(['x.pdf', real], seen) === real && odInboxMatch([real, '2026-09-08 1703 - ‎שירות .docx'], clean) === ''
      && odInboxMatch([clean], clean) === '' && odInboxMatch([real], '') === '' && skipNameOk('a\u200fb.pdf', 'a b.pdf') && skipNameOk('a\u200fb.pdf', 'ab (x y).pdf')
      && !!odMoveCheck({ agent: 'routine-mail-filing', why: 'a quote, not filed', from: OD_SKIP + '/a.pdf', to_dir: OD_INBOX + '/' + OD_SKIP, name: 'a (\u202etxt.exe).pdf' }).error;
  })());
  check('od_move: a zip that flow 2 saved goes from the inbox to a folder as .zip only; never renamed to another type, never by from_dir (03/12/2026)', (() => {
    const Z = { agent: 'routine-wa-assistant', why: 'AutoCAD package from the mail', from: '2026-12-01 0902 - 260355.zip', to_dir: '00_\u05de\u05e4\u05d5\u05ea/AutoCAD', name: '260355 - 01.12.2026.zip' };
    const ok = odMoveCheck(Z), bad = (o) => !!odMoveCheck({ ...Z, ...o }).error;
    return !ok.error && ok.from === OD_ROOT + OD_INBOX + '/' + Z.from && ok.toDir === OD_ROOT + Z.to_dir && ok.skip === false
      && bad({ name: '260355.pdf' }) && bad({ from: 'a.pdf', name: 'a.zip' }) && bad({ name: '260355.zip.exe' }) && bad({ to_dir: OD_INBOX })
      && bad({ to_dir: OD_AUTO + '/' + OD_AUTO_DIRS[0] }) && bad({ from_dir: '00_x', from: 'a.zip', name: 'a.zip' }) && bad({ from: 'x.exe', name: 'x.exe' })
      && bad({ name: 'x\u202efdp.zip' }) && bad({ name: 'a\u200b.zip' }) && bad({ name: '.zip' }) && bad({ to_dir: OD_AUTO + ' ' }) && bad({ to_dir: '\u200f' + OD_AUTO }) && bad({ to_dir: 'ARCHIVE ' });
  })());
  check('od_move: CAD drawings (.dwg, .dwfx) of the fire plans go from the inbox to a folder keeping their extension; never renamed to another type, never by from_dir (10/12/2026)', (() => {
    const D = { agent: 'routine-mail-filing', why: 'fire plan drawing from the mail', from: '2026-11-25 0944 - \u05e0\u05e9\u05dc\u05d7 - 260355s.dwg', to_dir: '01_x/00_y/DWG', name: '2026-11-25 0944 - \u05e0\u05e9\u05dc\u05d7 - 260355s.dwg' };
    const ok = odMoveCheck(D), ok2 = odMoveCheck({ ...D, from: '260355s-Model.dwfx', name: '260355s-Model.dwfx' }), bad = (o) => !!odMoveCheck({ ...D, ...o }).error;
    return !ok.error && ok.from === OD_ROOT + OD_INBOX + '/' + D.from && !ok2.error
      && bad({ name: 'a.zip' }) && bad({ name: 'a.pdf' }) && bad({ from: 'a.zip', name: 'a.dwg' }) && bad({ from: 'a.pdf', name: 'a.dwg' }) && bad({ name: '.dwg' })
      && bad({ from_dir: '00_x', from: 'a.dwg', name: 'a.dwg' }) && bad({ name: 'x\u202egwd.pdf' }) && bad({ to_dir: OD_INBOX });
  })());
  check('od_move from_dir (17/11/2026): a file misfiled inside the safety folder moves to its folder, never from or into the inbox, a flow, old versions or ARCHIVE, and keeps its type', (() => {
    const S = '07_\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4/', from_dir = S + '\u05d3\u05d9\u05d2\u05d5\u05de\u05d9\u05dd/\u05d3\u05d9\u05d2\u05d5\u05dd \u05d0\u05e8\u05d5\u05d1\u05d5\u05ea/2026', to_dir = S + '\u05e9\u05e4\u05db\u05d9\u05dd/\u05d0\u05e0\u05dc\u05d9\u05d6\u05d5\u05ea \u05e0\u05d5\u05e1\u05e4\u05d5\u05ea';
    const B = { agent: 'main-chat', why: 'wastewater certificate in the stack folder', from_dir, from: 'COASO1.pdf', to_dir, name: '2026-07 \u05e0\u05d5\u05e1\u05e4\u05ea COASO1.pdf' };
    const ok = odMoveCheck(B);
    const bad = (o) => !!odMoveCheck({ ...B, ...o }).error;
    return ok.from === OD_ROOT + from_dir + '/COASO1.pdf' && ok.toDir === OD_ROOT + to_dir && ok.skip === false && !ok.invMonth
      && bad({ from_dir: OD_INBOX }) && bad({ to_dir: OD_INBOX }) && bad({ from_dir: OD_AUTO }) && bad({ to_dir: OD_AUTO + '/' + OD_AUTO_DIRS[0] })
      && bad({ from_dir: S + '_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea' }) && bad({ to_dir: 'ARCHIVE' }) && bad({ from_dir: S + '../x' }) && bad({ from_dir: '' })
      && bad({ name: '2026-07 x.exe' }) && bad({ name: '2026-07 x.docx' }) && bad({ from: 'a/b.pdf' }) && bad({ from: 'x.exe', name: 'x.exe' })
      && bad({ to_dir: 'ARCHIVE ' }) && bad({ from_dir: OD_AUTO + ' ' }) && bad({ to_dir: S + 'x.' }) && bad({ to_dir: S + 'x\u200e' }) && bad({ name: ' 2026-07 x.pdf' })
      && !odMoveCheck({ ...B, from: 'PATS.xlsx', name: '2026-07 \u05e0\u05d5\u05e1\u05e4\u05ea PATS.xlsx' }).error;
  })());
  check('iso_up: one pdf / docx from <folder>/old-versions/ back up to <folder>, only under the iso safety folder; anything else refused (31/10/2026)', (() => {
    const P = { agent: 'main-chat', why: 'new file was put into the archive', file: ISO_SWAP_ROOT + OD_ARCHIVE_DIR + '/\u200e\u2068n\u2069.pdf' };
    const ok = isoUpCheck(P), o = new URL(ISO_SITE_URL).origin + '/sites/iso/Shared Documents/';
    return ok.kind === 'up' && ok.move_from === o + P.file && ok.move_to === o + ISO_SWAP_ROOT + '\u200e\u2068n\u2069.pdf'
      && !!isoUpCheck({ ...P, file: ISO_SWAP_ROOT + 'n.pdf' }).error
      && !!isoUpCheck({ ...P, file: ISO_SWAP_ROOT + OD_ARCHIVE_DIR + '/n.exe' }).error
      && !!isoUpCheck({ ...P, file: 'other/' + OD_ARCHIVE_DIR + '/x/n.pdf' }).error
      && !!isoUpCheck({ ...P, file: ISO_SWAP_ROOT + '../' + OD_ARCHIVE_DIR + '/n.pdf' }).error
      && !!isoUpCheck({ ...P, file: ISO_SWAP_ROOT + OD_ARCHIVE_DIR + '/' + OD_ARCHIVE_DIR + '/n.pdf' }).error
      && !!isoUpCheck({ ...P, file: ISO_SWAP_ROOT + OD_ARCHIVE_DIR + '/a%20.pdf' }).error
      && !!isoUpCheck({ ...P, why: 'x' }).error && !!isoUpCheck({ ...P, agent: 'Bad Agent' }).error;
  })());
  check('od_put_pdf: a .pptx (committee deck) by the zip signature; a PDF named .pptx is refused (28/10/2026)', (() => {
    const P = { agent: 'main-chat', why: 'committee deck', dir: '16_\u05d5\u05d5\u05e2\u05d3\u05d5\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea' };
    const zip = Buffer.from('PK\x03\x04xxxx').toString('base64'), pdf = Buffer.from('%PDF-1.4').toString('base64');
    return /presentation/.test(odPutPdfCheck({ ...P, name: 'a.pptx', b64: zip }).type || '') && !!odPutPdfCheck({ ...P, name: 'a.pptx', b64: pdf }).error;
  })());
  check('od_put_pdf: an accident photo .jpg / .jpeg / .png by its signature; a PDF or zip named .jpg, and a JPEG named .png, are refused (29/10/2026)', (() => {
    const P = { agent: 'routine-wa-assistant', why: 'accident photos', dir: '12_x/2026/y' };
    const jpg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2]).toString('base64'), png = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).toString('base64');
    const pdf = Buffer.from('%PDF-1.4').toString('base64'), zip = Buffer.from('PK\x03\x04abcd').toString('base64');
    return odPutPdfCheck({ ...P, name: 'a.jpg', b64: jpg }).type === 'image/jpeg' && odPutPdfCheck({ ...P, name: 'a.JPEG', b64: jpg }).type === 'image/jpeg' && odPutPdfCheck({ ...P, name: 'a.png', b64: png }).type === 'image/png'
      && !!odPutPdfCheck({ ...P, name: 'a.jpg', b64: pdf }).error && !!odPutPdfCheck({ ...P, name: 'a.jpg', b64: zip }).error && !!odPutPdfCheck({ ...P, name: 'a.png', b64: jpg }).error && !!odPutPdfCheck({ ...P, name: 'a.gif', b64: jpg }).error;
  })());
  check('od_put_pdf: a training video .mp4 by its ftyp signature; a PDF, zip or JPEG named .mp4 is refused (20/11/2026)', (() => {
    const P = { agent: 'claude-code', why: 'training video', dir: '11_x/04_y' };
    const mp4 = Buffer.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D]).toString('base64');
    const pdf = Buffer.from('%PDF-1.4').toString('base64'), zip = Buffer.from('PK\x03\x04abcd').toString('base64'), jpg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]).toString('base64');
    return odPutPdfCheck({ ...P, name: 'a.mp4', b64: mp4 }).type === 'video/mp4' && !!odPutPdfCheck({ ...P, name: 'a.mp4', b64: pdf }).error
      && !!odPutPdfCheck({ ...P, name: 'a.mp4', b64: zip }).error && !!odPutPdfCheck({ ...P, name: 'a.mp4', b64: jpg }).error && !!odPutPdfCheck({ ...P, name: 'a.pdf', b64: mp4 }).error;
  })());
  check('od_put_pdf: an old .doc / .xls as it is, by the OLE signature; a zip or PDF named .doc is refused (24/10/2026)', (() => {
    const ole = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 1, 2]).toString('base64'), zip = Buffer.from('PK\x03\x04abcd').toString('base64');
    const P = { agent: 'dev', why: 'file as it is', dir: '22_x' };
    return odPutPdfCheck({ ...P, name: 'a.doc', b64: ole }).type === 'application/msword' && odPutPdfCheck({ ...P, name: 'a.xls', b64: ole }).type === 'application/vnd.ms-excel'
      && !!odPutPdfCheck({ ...P, name: 'a.doc', b64: zip }).error && !!odPutPdfCheck({ ...P, name: 'a.docx', b64: ole }).error && !!odPutPdfCheck({ ...P, name: 'a.exe', b64: ole }).error;
  })());
  check('od_dedupe: two clean paths inside the safety folder, not the same file (25/10/2026)', (() => {
    const ok = odDedupeCheck({ agent: 'routine-wa-assistant', why: 'duplicate of the form', path: '02_x/a (1).pdf', keep: '02_x/a.pdf' });
    return ok.del === OD_ROOT + '02_x/a (1).pdf' && ok.keep === OD_ROOT + '02_x/a.pdf'
      && odDedupeCheck({ agent: 'a1', why: 'duplicate', path: '02_x/a.pdf', keep: '02_x/a.pdf' }).error === 'path and keep are the same file'
      && odDedupeCheck({ agent: 'a1', why: 'duplicate', path: '02_x/a.pdf', keep: '../a.pdf' }).error === 'bad keep path'
      && !!odDedupeCheck({ agent: 'a1', why: 'x', path: '02_x/a.pdf', keep: '02_x/b.pdf' }).error;
  })());
  {
    const f = (id, app, hash, size) => ({ id, size, file: { hashes: { quickXorHash: hash } }, createdBy: app ? { application: { id: app } } : { user: { displayName: 'M' } } });
    const V = odDedupeVerdict;
    check('od_dedupe: goes only when this server made it and the kept file has the same size and hash',
      V(f('1', 'APP', 'h', 10), f('2', null, 'h', 10), 'APP') === null
      && V(f('1', null, 'h', 10), f('2', 'APP', 'h', 10), 'APP') === 'not created by the server'
      && V(f('1', 'FLOW', 'h', 10), f('2', null, 'h', 10), 'APP') === 'not created by the server'
      && V(f('1', 'APP', 'h', 10), f('2', null, 'g', 10), 'APP') === 'content differs'
      && V(f('1', 'APP', 'h', 10), f('2', null, 'h', 11), 'APP') === 'content differs'
      && V(f('1', 'APP', '', 10), f('2', null, '', 10), 'APP') === 'content differs'
      && V(f('1', 'APP', 'h', 10), f('1', null, 'h', 10), 'APP') === 'same item'
      && V(f('1', 'APP', 'h', 10), f('2', null, 'h', 10), undefined) === 'not created by the server'
      && V({ id: '1' }, f('2', null, 'h', 10), 'APP') === 'not a file');
  }
  check('od_move 17/11/2026: a source folder named with right-to-left marks in front moves its files; marks elsewhere, in to_dir or alone are refused', (() => {
    const M = (fromDir, toDir) => odMoveCheck({ agent: 'folder-audit', why: 'a test move', from_dir: fromDir, from: 'a.pdf', to_dir: toDir || '12_x/2026/b', name: 'a.pdf' });
    const ok = M('12_x/2026/\u05de/\u200f\u200f\u05ea\u05d9\u05e7\u05d9\u05d4 \u05d7\u05d3\u05e9\u05d4');
    // pairs: 3 real-looking names with leading marks match, 3 do not
    const pairs = ['\u200f\u200f\u05ea\u05d9\u05e7\u05d9\u05d4 \u05d7\u05d3\u05e9\u05d4', '\u200eNew folder', '\u200f2024'].every((x) => OD_LEAD_MARKS.test(x))
      && ['\u05ea\u05d9\u05e7\u05d9\u05d4 \u05d7\u05d3\u05e9\u05d4', 'a\u200fb', '\u202eabc'].every((x) => !OD_LEAD_MARKS.test(x));
    return pairs && !ok.error && ok.from.indexOf('\u200f\u200f') > 0
      && !!M('12_x/a\u200fb').error && !!M('12_x/\u202eabc').error && !!M('12_x/\u200f\u200f').error
      && !!M('12_x/\u200f\u05dc\u05de\u05d7\u05d9\u05e7\u05d4').error && !!M('\u200f' + OD_INBOX + '/x').error && !!M('\u200f' + OD_TRIGGER_DIRS[0]).error
      && !!M('12_x/a', '12_x/\u200fb').error && !!M('12_x/\u200f\u200f\u200f\u200f\u200fz').error;
  })());
  check('od_move/od_archive 17/11/2026 (folder audit 16): a .ppt or .odp moves and archives; a source FILE with marks in front moves, marks inside it or in the new name are refused', (() => {
    const M = (from, name) => odMoveCheck({ agent: 'folder-audit', why: 'a test move', from_dir: '16_x/2026/s/\u200f\u200f\u05ea', from, to_dir: '16_x/2026/s', name });
    const ok = M('\u200f\u200f\u05e9\u05d1\u05d5\u05e2 27.pptx', '\u05e9\u05d1\u05d5\u05e2 27.pptx');
    const ar = odArchiveCheck({ agent: 'folder-audit', why: 'old org chart', path: '15_x/h/a - 2025.ppt', replaced_by: 'a - 2026.pptx' });
    const od = odArchiveCheck({ agent: 'folder-audit', why: 'old deck', path: '16_x/2023/a.odp', replaced_by: 'b.odp' });
    return !ok.error && ok.from.endsWith('/\u200f\u200f\u05e9\u05d1\u05d5\u05e2 27.pptx') && !ar.error && !od.error
      && !!M('a\u200fb.pptx', 'ab.pptx').error && !!M('\u202eab.pptx', 'ab.pptx').error && !!M('\u200f\u200f', 'a.pptx').error
      && !!M('\u200f.pdf', 'a.pdf').error && !!M('a.pptx', '\u200fa.pptx').error && !!M('a.ppt', 'a.pptx').error && !!M('a.exe', 'a.exe').error;
  })());
  check('od_trash 10/12/2026: a training video in the decks folder goes to to-delete; another folder, another name, another type or od_dedupe do not', (() => {
    const T = (path, strict) => odTrashCheck({ agent: 'deck-video-queue', why: 'a test', path }, strict);
    const D = '11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea/04_\u05de\u05e6\u05d2\u05d5\u05ea \u05d5\u05d7\u05d5\u05de\u05e8\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4/';
    return !T(D + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4').error && T(D + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4').name.endsWith('.mp4')
      && !!T('11_x/' + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4').error && !!T(D + 'a.mp4').error && !!T(D + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4'.replace('.mp4', '.mov')).error
      && !!T(D + 'x/' + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4').error && !!T(D + '2026-11-20 - \u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05d3\u05e8\u05db\u05d4 - \u05de\u05e4\u05e2\u05d9\u05dc\u05d9 \u05d3\u05d5\u05d3\u05d9 \u05e7\u05d9\u05d8\u05d5\u05e8 (HD).mp4', true).error;
  })());
  check('od_trash 17/11/2026: a slide show and an html copy go to to-delete, not for od_dedupe; an empty folder only with folder:true and never a top or flow folder', (() => {
    const T = (path, extra, strict) => odTrashCheck(Object.assign({ agent: 'folder-audit', why: 'a test', path }, extra || {}), strict);
    const pp = T('11_x/m/a.ppsx'), ht = T('11_x/k/b/\u05de\u05e7\u05d5\u05e8/a.html'), fo = T('11_x/k/b/\u05de\u05e7\u05d5\u05e8', { folder: true });
    // pairs (17/11/2026): 3 real names left in 11_הדרכות match, 3 near names do not
    const pairs = ['\u05de\u05e6\u05d2\u05ea \u05dc\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d1\u05d9\u05ea \u05e2\u05dd \u05d9\u05dc\u05d3\u05d9\u05dd.ppsx', '16-11-2026 - \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df.html', '\u05e8\u05e2\u05e0\u05d5\u05df \u05de\u05dc\u05d2\u05d6\u05d5\u05ea.ppt'].every((x) => OD_TRASH_EXTRA.test(x))
      && ['iso 45001.ppsx.lnk', 'a.html.exe', 'build_tracker.py'].every((x) => !OD_TRASH_EXTRA.test(x));
    return pairs && !pp.error && !ht.error && !pp.folder && fo.folder === true && fo.name === 'b - \u05de\u05e7\u05d5\u05e8' && OD_TRASH_EXTRA.test('a.PPT')
      && !!T('11_x/m/a.ppsx', null, true).error && !!T('11_x/a.html', null, true).error && !!T('11_x/a.exe').error && !!T('11_x/a.js').error
      && !!T('11_x', { folder: true }).error && !!T('11_x/b', { folder: true }, true).error
      && !!T('11_x/' + OD_TRASH_DIR, { folder: true }).error && !!T('11_x/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea', { folder: true }).error
      && !!T(OD_INBOX + '/x', { folder: true }).error && !!T(OD_TRIGGER_DIRS[0] + '/x', { folder: true }).error && !!T('11_x/../y', { folder: true }).error;
  })());
  check('od_trash: one file to the to-delete folder named after its folder; never from inside it or old versions, never a folder (24/10/2026)', (() => {
    const ok = odTrashCheck({ agent: 'dev', why: 'a test file', path: '18_x/2026 - a.pdf' });
    return ok.to === OD_ROOT + OD_TRASH_DIR && ok.name === '18_x - 2026 - a.pdf' && !!odTrashCheck({ agent: 'dev', why: 'x', path: '18_x/a.pdf' }).error
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_TRASH_DIR + '/a.pdf' }).error && !!odTrashCheck({ agent: 'dev', why: 'a test', path: '18_x/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea/a.pdf' }).error
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: 'a.pdf' }).error && !!odTrashCheck({ agent: 'dev', why: 'a test', path: '18_x/folder' }).error
      // 17/11/2026 folder audit: Claude's .md/.txt/.zip leftovers only inside the reports folder, and the old board backups at the top
      // pairs (17/11/2026): 3 real backup names at the top of the safety folder match, 3 real files there do not
      && ['\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 16.09.2026 \u05dc\u05e4\u05e0\u05d9 \u05d0\u05e8\u05d2\u05d5\u05df 11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea.xlsx', '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 16.09.2026 \u05dc\u05e4\u05e0\u05d9 \u05ea\u05d9\u05e7\u05d5\u05df \u05e7\u05d9\u05e9\u05d5\u05e8\u05d9 \u05db\u05d1\u05d0\u05d5\u05ea.xlsx', '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 22.09.2026.xlsx'].every((x) => OD_ROOT_BACKUP.test(x))
      && ['\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05de\u05e8\u05db\u05d6\u05d9 - \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4.xlsx', '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 16.09.2026.pdf', '\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea.xlsx'].every((x) => !OD_ROOT_BACKUP.test(x))
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_REPORTS_DIR + '/a.md' }, true).error && !!odDedupeCheck({ agent: 'dev', why: 'a test', path: OD_REPORTS_DIR + '/a.md', keep: OD_REPORTS_DIR + '/b.md' }).error
      && odTrashCheck({ agent: 'dev', why: 'a test', path: OD_REPORTS_DIR + '/_\u05d9\u05e9\u05df - a.md' }).name === OD_REPORTS_DIR + ' - _\u05d9\u05e9\u05df - a.md'
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: '07_x/a.md' }).error && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_REPORTS_DIR + '/a.exe' }).error
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_REPORTS_DIR + '/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea/a.md' }).error
      && odTrashCheck({ agent: 'dev', why: 'a test', path: '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 16.09.2026 x.xlsx' }).from === OD_ROOT + '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 - \u05d2\u05d9\u05d1\u05d5\u05d9 16.09.2026 x.xlsx'
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05de\u05e8\u05db\u05d6\u05d9 - \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4.xlsx' }).error;
  })());
  check('od_trash: a txt only directly in the OCR text folder, nowhere else (03/11/2026)', (() => {
    const ok = odTrashCheck({ agent: 'dev', why: 'a test', path: OD_OCR_DIR + '/2026-10-29 1443 - x.txt' });
    return ok.to === OD_ROOT + OD_TRASH_DIR && ok.name === OD_OCR_DIR + ' - 2026-10-29 1443 - x.txt'
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: '18_x/a.txt' }).error && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_OCR_DIR + '/sub/a.txt' }).error
      && !!odTrashCheck({ agent: 'dev', why: 'a test', path: OD_OCR_DIR + '/a.js' }).error;
  })());
  check('the write list is exactly the twelve keys (agents_registry 31/10/2026; mail_filing, validity_run 11/10/2026; iso_tasks 24/10/2026; mail_triage 25/10/2026; quality_run 27/10/2026; live_note 31/10/2026; ctr_instructions out 01/01/2027; doc_specs 14/12/2026)', STATE_WRITE.join() === 'quote_track,nevo_versions,od_raw_token,od_raw_exp,mail_filing,validity_run,iso_tasks,mail_triage,quality_run,live_note,doc_specs,agents_registry');
  check('doc_specs: readable, capped at 80000 (14/12/2026)', STATE_READ.includes('doc_specs') && DOC_SPECS_MAX === 80000);
  check('agents_registry: the server stamps its time and it is readable by state_get', STAMP_AT.includes('agents_registry') && STATE_READ.includes('agents_registry'));
  check('live_note: the server stamps its time, it is readable, and its size is capped at 4000', STAMP_AT.includes('live_note') && STATE_READ.includes('live_note') && LIVE_NOTE_MAX === 4000);
  check('the four job results are readable by state_get and not writable by agents (Michael, 21/11/2026)', ['weather_tomorrow', 'backup_od', 'fault_alert', 'xlsx_gaps'].every((k) => STATE_READ.includes(k) && !STATE_WRITE.includes(k)));
  check('inv_month and usage_month: the monthly summaries are readable by state_get (retro 15/11/2026)', STATE_READ.includes('inv_month') && STATE_READ.includes('usage_month'));
  const t0 = Date.now();
  r = await call({ op: 'state_set', key: 'mail_filing', value: [{ at: '2020-01-01T00:00:00Z', got: 1 }, { at: '2026-10-11T15:05:00Z', got: 0 }] });
  const mf = JSON.parse(state.mail_filing);
  check('state_set mail_filing: the server stamps "at" of the last entry, not a guessed one', r.json.ok && Math.abs(Date.parse(mf[1].at) - t0) < 60000 && mf[0].at === '2020-01-01T00:00:00Z', mf);
  r = await call({ op: 'state_set', key: 'validity_run', value: { at: 'x', checked: 3 } });
  check('state_set validity_run: "at" stamped by the server', r.json.ok && Math.abs(Date.parse(JSON.parse(state.validity_run).at) - t0) < 60000, state.validity_run);
  { // 19/12/2026: the validity check reports only what is new; an item that comes back is a task, not a line
    const m = await import('../../functions/api/routine-db.js');
    const a1 = m.validitySeen(null, ['docs:d1', 'equip_inspections:eq-1', 'docs:d1'], '2026-12-19');
    check('validitySeen: a first run, every key is fresh, a double key once', a1.fresh.join() === 'docs:d1,equip_inspections:eq-1' && a1.repeat.length === 0 && a1.seen['docs:d1'].first === '2026-12-19' && a1.seen['docs:d1'].n === 1, a1);
    const a2 = m.validitySeen({ seen: a1.seen }, ['docs:d1', 'gap:inc:inc-7'], '2026-12-26');
    check('validitySeen: the next week, the old key is a repeat with its first day, the new one fresh, the closed one dropped', a2.repeat.join() === 'docs:d1' && a2.fresh.join() === 'gap:inc:inc-7' && a2.seen['docs:d1'].first === '2026-12-19' && a2.seen['docs:d1'].n === 2 && !('equip_inspections:eq-1' in a2.seen), a2);
    const a3 = m.validitySeen({ seen: a1.seen }, ['docs:d1'], '2026-12-19');
    check('validitySeen: a second run the same day keeps the key fresh, n not raised (retro 20/12/2026)', a3.fresh.join() === 'docs:d1' && a3.repeat.length === 0 && a3.seen['docs:d1'].n === 1, a3);
    check('mailHtml: a balanced ] stays in the link, a trailing ] after text is outside (retro 20/12/2026)', m.mailHtml('https://a.b/[1]') === '<a href="https://a.b/[1]">https://a.b/[1]</a>' && m.mailHtml('(https://a.b/x]') === '(<a href="https://a.b/x">https://a.b/x</a>]', m.mailHtml('https://a.b/[1]'));
    const a4 = m.validitySeen({ seen: { a: { first: '2026-12-01', n: 2, last: '2026-12-13' } } }, ['a'], '2026-12-20');
    const a5 = m.validitySeen({ seen: a4.seen }, ['a'], '2026-12-20');
    check('validitySeen: an old key run twice the same day counts once and stays a repeat (retro 20/12/2026)', a4.seen.a.n === 3 && a5.seen.a.n === 3 && a5.repeat.join() === 'a' && a5.fresh.length === 0, a5);
    check('validitySeen: no keys = the previous seen carried on; a bad key, __proto__ or too many are refused', m.validitySeen({ seen: a2.seen }, undefined, 'x').seen === a2.seen && !!m.validitySeen(null, ['a b'], 'x').error && !!m.validitySeen(null, ['__proto__'], 'x').error && !!m.validitySeen(null, 'docs:d1', 'x').error && !!m.validitySeen(null, Array(m.VAL_KEYS_MAX + 1).fill('k'), 'x').error);
    r = await call({ op: 'state_set', key: 'validity_run', value: { at: 'x', checked: 3, keys: ['docs:d1', 'docs:d2'] } });
    const v1 = JSON.parse(state.validity_run);
    check('state_set validity_run with keys: first run all fresh, keys not stored, seen stored', r.json.ok && v1.fresh.join() === 'docs:d1,docs:d2' && v1.repeat.length === 0 && v1.keys === undefined && v1.seen['docs:d2'].n === 1, state.validity_run);
    r = await call({ op: 'state_set', key: 'validity_run', value: { at: 'x', procs: { 7: '2024-01-01' } } });
    check('state_set validity_run without keys (the early save): seen carried on', r.json.ok && JSON.parse(state.validity_run).seen['docs:d1'].n === 1 && JSON.parse(state.validity_run).fresh === undefined, state.validity_run);
    { const sv = JSON.parse(state.validity_run); sv.seen['docs:d1'].first = sv.seen['docs:d1'].last = '2026-01-01'; sv.seen['docs:d2'].first = sv.seen['docs:d2'].last = '2026-01-01'; state.validity_run = JSON.stringify(sv); } // a run of an earlier day (retro 20/12/2026: the same day is not a repeat)
    r = await call({ op: 'state_set', key: 'validity_run', value: { at: 'x', checked: 3, keys: ['docs:d1', 'docs:d3'] } });
    const v2 = JSON.parse(state.validity_run);
    check('state_set validity_run: the second run, d1 is a repeat, d3 fresh, d2 dropped', r.json.ok && v2.repeat.join() === 'docs:d1' && v2.fresh.join() === 'docs:d3' && v2.seen['docs:d1'].n === 2 && !('docs:d2' in v2.seen), state.validity_run);
    check('state_set validity_run: a bad key is refused with 400', (await call({ op: 'state_set', key: 'validity_run', value: { keys: ['<x>'] } })).status === 400);
    for (const good of ['docs:d1', 'ptw:7', 'ins.2026-12:a_b']) check('state_set validity_run key pair: ' + good + ' is accepted', (await call({ op: 'state_set', key: 'validity_run', value: { keys: [good] } })).json.ok);
    for (const bad of ['__proto__', 'docs d1', 'docs:\u05d0']) check('state_set validity_run key pair: ' + JSON.stringify(bad) + ' is refused', (await call({ op: 'state_set', key: 'validity_run', value: { keys: [bad] } })).status === 400);
  }
  r = await call({ op: 'state_set', key: 'quote_track', value: { at: 'keep' } });
  check('state_set of a key outside STAMP_AT: "at" kept as sent', JSON.parse(state.quote_track).at === 'keep' && STAMP_AT.join() === 'mail_filing,validity_run,live_note,agents_registry', state.quote_track);
  r = await call({ op: 'state_set', key: 'live_note', value: { at: 'x', last_user: 'שלום', last_reply: 'היי' } });
  check('state_set live_note: stamped by the server and read back', r.json.ok && Math.abs(Date.parse(JSON.parse(state.live_note).at) - t0) < 60000, state.live_note);
  r = await call({ op: 'state_set', key: 'live_note', value: { last_reply: 'x'.repeat(LIVE_NOTE_MAX + 1) } });
  check('state_set live_note: over the cap is refused with 400', r.status === 400 && /over/.test(JSON.stringify(r.json)), r);
  check('stampAt: an empty list and a string stay as they are', stampAt([], 'T').length === 0 && stampAt('s', 'T') === 's');
  calls = [];
  await call({ op: 'delete', table: 'docs' });
  check('no delete op: nothing sent', !calls.length);
  {
    // 11/10/2026: two PATCHes, one in expiry_set (docs / equip_inspections by id) and one in
    // od_move (a OneDrive item, conflictBehavior=fail). Still no DELETE.
    const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
    const patches = src.match(/method:\s*'PATCH'/g) || [];
    // each PATCH belongs to the op block it sits in (the nearest "body.op === '...'" above it)
    const ops = [...src.matchAll(/body\.op === '([a-z_]+)'/g)].map((m) => ({ op: m[1], at: m.index }));
    const owner = (p) => ops.filter((o) => o.at < p).pop();
    const own = [...src.matchAll(/method:\s*'PATCH'/g)].map((m) => (owner(m.index) || {}).op).sort().join();
    // 20/10/2026: hazard_choice, one note column on trustee_reports / near_miss (Michael: "only record").
    // 20/10/2026: od_archive, a move of an old form version into "_גרסאות קודמות" (Michael: "to the archive").
    // 25/10/2026: the one DELETE, od_dedupe (Michael in the questionnaire: "do it: to the recycle bin"); only there, and only of a Graph item
    const dels = [...src.matchAll(/method:\s*'DELETE'/g)].map((m) => (owner(m.index) || {}).op);
    check('one DELETE, in od_dedupe only, of a OneDrive item (to the recycle bin); never a table row', dels.join() === 'od_dedupe' && /graph\.microsoft\.com\/v1\.0\/me\/drive\/items\/' \+ encodeURIComponent\(item\.id\), \{ method: 'DELETE'/.test(src), dels);
    // 27/10/2026: od_archive and od_expire share one handler (the PATCH reads as od_expire, the second name on its line).
    // 20/12/2026: ctr_refile, four PATCHes: the folder's parent in OneDrive (a move, conflict fail), each item when the folder is already there (merge), and the links to its files in
    // toolbox_reads and in the ctr row (Michael: "בצע: להעביר לתיקייה החדשה"); ctr-link-test.mjs
    // 15/11/2026: ctr_revoke, link_v + 1 on one contractor talk (security review: close a leaked new-worker link); ctr-link-test.mjs
    // 13/11/2026: invoice_set, an update of the given fields of one ledger row (Michael: "do it: an invoice ledger"); invoice-ledger-test.mjs
    // 29/11/2026: talk_publish, one annual / quality draft to published with Michael's trainer signature, only on his own ask
    // 01/12/2026: inc_reported (reported false -> true on one accident)
    // 11/12/2026: task_edit, the owner, the day or the text of one task that is not closed (Michael: "בצע: הקטנים קודם")
    // 14/12/2026: incPDoneWrite (before the ops, so its owner is ''), inc.p of one accident, only the action of a closed
    // investigation hazard marked done, guarded by p as read (inc_action_done and wa-hook fastTourClose)
    check('no other DELETE; one PATCH each in expiry_set, hazard_choice, od_archive/od_expire, od_move, od_pull, od_swap (31/10/2026, the old file moves to a versions folder) and od_trash (24/10/2026, moves, not deletes) and talk_field, and gemini_ask (23/11/2026: it patches only its own log row by id, notifications_log, to fill in the result after the call), and talk_publish (29/11/2026: one draft to published, guarded by s and trainer_signed_at; talk-publish-test.mjs), and task_done (01/12/2026: one open task to done, guarded by its status), and inc_reported (01/12/2026: reported false -> true on one accident, the receipt in its own folder), and task_edit (11/12/2026: owner, day or text of one open task, guarded by its status, only after Michael\'s "בצע"), and incPDoneWrite (14/12/2026: the action of a closed investigation hazard marked done in inc.p), and tour_sev_set (15/12/2026: severity and notes of one OPEN tour finding, after Michael asked), and tour_text_set (21/12/2026: the wording of one OPEN tour finding, after his בצע), and leg_eval (25/12/2026: the compliance evaluation of one law, guarded by the four fields as read, after his בצע), and nm_sent (28/12/2026: one mark in near_miss.notes, the day the investigation was mailed)', dels.length === 1 && patches.length === 23 && own === 'ctr_refile,ctr_refile,ctr_refile,ctr_refile,ctr_revoke,expiry_set,gemini_ask,hazard_choice,inc_reported,invoice_set,leg_eval,nm_sent,od_expire,od_move,od_pull,od_swap,od_trash,talk_field,talk_publish,task_done,task_edit,,' && /body\.op === 'od_archive' \|\| body\.op === 'od_expire'/.test(src), own);
  }

  // 28/12/2026: nm_sent, the mark "the investigation was mailed on <day>" in near_miss.notes, which the weekly deck reads.
  { const keep = rows.near_miss; rows.near_miss = [{ id: 'nm-1', d: '2026-09-23', notes: 'נרשם' }];
    const nb = { op: 'nm_sent', agent: 'dev-fire', id: 'nm-1', sent: '2026-09-27', why: 'sent mail 27/09' };
    let x = await call(nb);
    check('nm_sent: the mark is appended to the notes, nothing else changes', x.json.ok && x.json.changed && rows.near_miss[0].notes === 'נרשם | התחקיר נשלח 27/09/2026' && rows.near_miss[0].d === '2026-09-23', [x.json, rows.near_miss]);
    x = await call(nb);
    check('...the same date again: nothing written', x.json.ok && x.json.changed === false, x.json);
    x = await call({ ...nb, sent: '2026-09-28' });
    check('...a corrected date replaces the mark, never two', rows.near_miss[0].notes === 'נרשם | התחקיר נשלח 28/09/2026', rows.near_miss);
    check('...refused: a date before the event, a future date, a bad date, no reason, another field', (await call({ ...nb, sent: '2026-09-01' })).status === 400 && (await call({ ...nb, sent: '2099-01-01' })).status === 400 && (await call({ ...nb, sent: '2026-02-31' })).status === 400 && (await call({ ...nb, why: '' })).status === 400 && (await call({ ...nb, s: 'x' })).status === 400 && rows.near_miss[0].notes.endsWith('28/09/2026'));
    check('...no such row', (await call({ ...nb, id: 'nm-none' })).json.ok === false);
    rows.near_miss = keep; }
  console.log('\n4b. agent_report: append-only run log');
  state = {};
  r = await call({ op: 'agent_report', agent: 'routine-quotes', ok: true, line: 'אין שינוי', learned: 'אין' });
  check('first report: written, one entry with a server time', r.json.ok && JSON.parse(state.agent_log).length === 1 && /^\d{4}-\d\d-\d\dT/.test(JSON.parse(state.agent_log)[0].at), r.json);
  // 09/12/2026: the name the server writes its silent-mail lines under is refused from a Routine (it would silence a real line)
  const before = state.agent_log;
  r = await call({ op: 'agent_report', agent: 'server-mail', ok: true, line: 'mail failed: talk-lock' });
  check('agent_report under the server-only name server-mail: refused, the log is untouched', r.json.ok === false && /reserved/.test(r.json.error || '') && state.agent_log === before, r.json);
  { // 01/01/2027: "ok" with no saved run record turns red (proofGate)
    const saved = { log: state.agent_log };
    const rep = async (agent, over) => (await call({ op: 'agent_report', agent, ok: true, line: 'done', ...over })).json.entry;
    const stamp = (k, hoursAgo) => { state[k] = '[]'; stateVer[k] = new Date(Date.now() - hoursAgo * 3600000).toISOString(); };
    for (const [agent, key] of [['routine-mail-filing', 'mail_filing'], ['routine-validity', 'validity_run'], ['mail-triage', 'mail_triage']]) {
      delete state[key];
      let en = await rep(agent);
      check(agent + ': ok with no record at all is kept red and internal', en.ok === false && en.impact === 'internal' && en.line.includes('(' + key + ')') && en.line.endsWith('done'), en);
      stamp(key, 30); en = await rep(agent);
      check(agent + ': ok with only an old record is red', en.ok === false, en);
      stamp(key, 1); en = await rep(agent);
      check(agent + ': ok with a record from this run stays ok', en.ok === true && en.line === 'done' && en.impact === undefined, en);
      delete state[key];
    }
    let en = await rep('routine-mail-filing', { todo: 0, left: 0 });
    check('mail-filing "nothing new" (todo 0, left 0): no record needed', en.ok === true, en);
    en = await rep('routine-mail-filing', { todo: 0, left: 3 });
    check('...but not with work left', en.ok === false, en);
    en = await rep('routine-validity', { todo: 0 });
    check('validity saves on every run: todo 0 does not excuse it', en.ok === false, en);
    en = await rep('mail-triage', { line: '| מושהה עד 05/01' });
    check('a paused run saves nothing and is not red', en.ok === true, en);
    en = await rep('mail-triage', { line: 'read 20 mails, הקורס מושהה עד 05/01' });
    check('"paused until" in the middle of a line does not excuse it', en.ok === false, en);
    en = await rep('routine-mail-filing', { todo: 0, left: 0, done: 12 });
    check('"nothing new" with work done is judged', en.ok === false, en);
    const long = await rep('mail-triage', { line: 'x'.repeat(240) + '. מחכה למיכאל: אישור לתיוק' });
    check('a wait at the end of a long line survives the prefix', (long.wait || []).some((w) => w.to === 'michael'), long);
    en = await rep('routine-quotes');
    check('another agent is not judged', en.ok === true && en.line === 'done', en);
    en = (await call({ op: 'agent_report', agent: 'mail-triage', ok: false, line: 'mailbox not read' })).json.entry;
    check('a failed run keeps its own line', en.ok === false && en.line === 'mailbox not read', en);
    state.agent_log = saved.log;
  }
  await call({ op: 'agent_report', agent: 'retro', ok: false, line: 'push נדחה', learned: 'x'.repeat(500) });
  let lg = JSON.parse(state.agent_log);
  check('second report: appended, not replacing; ok false kept; text cut to 300', lg.length === 2 && lg[0].agent === 'routine-quotes' && lg[1].ok === false && lg[1].learned.length === 300, lg);
  // 07/11/2026: the model of every answer (AI governance gap 4); only a claude-* id is kept
  for (const [m, want] of [['Claude-Opus-5-5', 'claude-opus-5-5'], ['claude-sonnet-5-5', 'claude-sonnet-5-5'], ['claude-opus-4-8[1m]', 'claude-opus-4-8[1m]'],
    ['gpt-4o', undefined], ['claude', undefined], ['claude-opus; drop table', undefined]]) {
    const ent = (await call({ op: 'agent_report', agent: 'routine-wa-assistant', ok: true, line: 'x', model: m })).json.entry;
    check('model "' + m + '": ' + (want ? 'kept as ' + want : 'dropped, the report still written'), ent && ent.model === want, ent);
  }
  for (const [imp, want] of [['internal', 'internal'], ['owner', 'owner'], ['high', undefined]]) {
    const ent = (await call({ op: 'agent_report', agent: 'map-lights', ok: false, line: 'x', impact: imp })).json.entry;
    check('impact "' + imp + '": ' + (want ? 'kept' : 'dropped, the report still written') + ' (12/11/2026)', ent && ent.impact === want, ent);
  }
  { // 12/11/2026: completeness counts on the report, and partial_check
    const { partialCheck } = await import('./_build/routine-db.mjs');
    const ent = (await call({ op: 'agent_report', agent: 'routine-mail-filing', ok: true, line: 'x', todo: 40, done: 12, left: 28, left_what: 'stack reports mail 11/11: 3 of 10 left' })).json.entry;
    check('counts: todo, done, left and left_what are kept', ent.todo === 40 && ent.done === 12 && ent.left === 28 && /stack reports/.test(ent.left_what), ent);
    const bad = (await call({ op: 'agent_report', agent: 'routine-mail-filing', ok: true, line: 'x', todo: -1, done: 1.5, left: '3' })).json.entry;
    check('counts: a negative, a fraction or a string is dropped, the report still written', bad && bad.todo === undefined && bad.done === undefined && bad.left === undefined, bad);
    const L = (agent, left, w, at) => ({ agent, at, ok: true, line: 'x', ...(left === null ? {} : { left }), ...(w ? { left_what: w } : {}) });
    const p = partialCheck([L('a', 3, 'mail A', '1'), L('b', 2, '', '1'), L('a', 1, 'mail A', '2'), L('b', 0, '', '2'), L('c', 5, '', '1'), L('c', null, '', '2'), L('d', 4, '', '1')]);
    check('partial_check: left twice in a row = found (a); done in between (b), a report with no counts after (c), one report only (d) = not', p.length === 1 && p[0].agent === 'a' && p[0].left_what === 'mail A' && p[0].prev_at === '1', p);
    check('partial_check: an agent named constructor does not break it (security review)', partialCheck([L('constructor', 1, 'x', '1'), L('constructor', 1, 'x', '2')]).length === 1);
    check('partial_check: a left_what with left 0 still counts as half done', partialCheck([L('e', 0, 'mail B', '1'), L('e', 0, 'mail B', '2')]).length === 1);
    const pc = await call({ op: 'partial_check', agent: 'routine-quality' });
    check('partial_check op: reads agent_log and answers; another field is refused', pc.json.ok === true && Array.isArray(pc.json.partial) && Array.isArray(pc.json.unowned) && (await call({ op: 'partial_check', agent: 'routine-quality', table: 'x' })).status === 400, pc.json);
  }
  { // 13/11/2026: the handoff's last stage, every "waiting for" gets an owner (real lines from agent-log.md)
    const { waitParse, waitSeen, waitUnowned, waitRoutable, WAIT_UNOWNED_MS } = await import('./_build/routine-db.mjs');
    const to = (s) => waitParse(s).map((w) => w.to).join(',');
    check('wait: "waiting for the developer on duty" = dev', to('22/10/2026 | dev-fire | מחכה למפתח התורן') === 'dev');
    check('wait: "waiting for the main chat" (both apostrophes) = dev', to('#2675 מוזג. מחכה לצ׳אט הראשי: להריץ את 31 הבדיקות') === 'dev' && to("ממתין לצ'אט הראשי") === 'dev');
    check('wait: "waiting for Michael" and "waiting for you" = michael', to('לא תוקן דבר. מחכה למיכאל: (1) טופס 14 הדרכת צוותי חירום') === 'michael' && to('נשלחה, מחכה לך: מסד ניסוי') === 'michael');
    check('wait: a supplier, CI or a folder = other', to('Variogard פג 25/08 וגלאי אמוניה 12/11 מחכים להצעת גזית') === 'other' && to('PR 2732 ממתין ל-CI') === 'other');
    check('wait: "0 waiting for an answer" and a quoted "waiting for Michael" are not waits', to('12 מיילים נבדקו, 0 מחכים לתשובה, אין הודעה') === '' && to('לסמן כ"לא נקראה" ולא כ"מחכה למיכאל"') === '');
    check('wait: "not fixed, waiting for ..." is a wait (the word before is not "not")', to('לא תוקן, מחכה למיכאל') === 'michael');
    const w1 = waitParse('נבדק. מחכה למיכאל: טופס 26.04 לא בתיקייה. ועוד משהו');
    check('wait: the clause ends at its sentence; a decimal point (26.04) does not end it', w1.length === 1 && w1[0].what === 'מחכה למיכאל: טופס 26.04 לא בתיקייה', w1);
    // 18/12/2026 (handoff 17/12/2026): a wait inside brackets became the empty item "waiting for a decision)" in Michael's list
    const w2 = waitParse('זהב: 17/19, עברית: 17/19, נכשלו: g13, g14 (לא תוקן, מחכה להחלטה)');
    check('wait: inside brackets it ends at ")" and takes the words before "(" as its subject', w2.length === 1 && w2[0].to === 'michael' && w2[0].what === 'זהב: 17/19, עברית: 17/19, נכשלו: g13, g14 (מחכה להחלטה)', w2);
    const w3 = waitParse('נבדק. נשארו 2 קבצים (מחכה להחלטה של מיכאל על הגרסה (ישנה או חדשה)) ועוד');
    check('wait: the subject starts at its sentence; a bracket inside the wait stays', w3.length === 1 && w3[0].what === 'נשארו 2 קבצים (מחכה להחלטה של מיכאל על הגרסה (ישנה או חדשה))', w3);
    check('wait: a wait outside brackets is as before', waitParse('מחכה למיכאל: לאשר הזמנה (26,500).')[0].what === 'מחכה למיכאל: לאשר הזמנה (26,500)');
    check('wait: the developer and the server requesters are not routed to themselves', !waitRoutable('dev-fire') && !waitRoutable('dev') && !waitRoutable('fault-alert') && waitRoutable('cowork-check') && waitRoutable('developer-x'));
    const k = waitParse('מחכה למיכאל: X')[0].key;
    check('wait: seen = the same agent\'s previous report had it; another agent\'s does not count', waitSeen([{ agent: 'a', wait: [{ key: k }] }, { agent: 'b' }], 'a', k) && !waitSeen([{ agent: 'a', wait: [{ key: k }] }, { agent: 'a' }], 'a', k) && !waitSeen([{ agent: 'b', wait: [{ key: k }] }], 'a', k));
    const o = waitParse('מחכים להצעת גזית')[0], now = '2026-11-13T12:00:00Z', ago = (ms) => new Date(Date.parse(now) - ms).toISOString();
    const W = (agent, at, w) => ({ agent, at, ok: true, line: 'x', ...(w ? { wait: [w] } : {}) });
    const u = waitUnowned([W('a', ago(WAIT_UNOWNED_MS + 3600e3), o), W('a', ago(3600e3), o), W('b', ago(WAIT_UNOWNED_MS + 3600e3), o), W('b', ago(60e3)), W('c', ago(3600e3), o)], now);
    check('wait: unowned = an "other" wait in the agent\'s reports one after another for more than a day (a); gone from the latest (b), new (c) = not', u.length === 1 && u[0].agent === 'a' && u[0].since === ago(WAIT_UNOWNED_MS + 3600e3), u);
    check('wait: a wait for Michael or the developer is never unowned', waitUnowned([W('m', ago(3 * WAIT_UNOWNED_MS), waitParse('מחכה למיכאל: X')[0]), W('m', ago(60e3), waitParse('מחכה למיכאל: X')[0])], now).length === 0);
    // 27/12/2026 (quality checker): "3 waiting for an answer and a message was sent" is Michael's answer, already asked
    const told = (line) => { const w = waitParse(line)[0]; return waitUnowned([W('t', ago(WAIT_UNOWNED_MS + 3600e3), w)], now).length; };
    check('wait: "waiting for an answer and a message was sent" is not unowned', told('3 מחכים לתשובה ונשלחה הודעה') === 0 && told('מחכה לתשובה, נשלחה הודעה למיכאל.') === 0 && told('מחכים לתשובה וכבר נשלחה הודעה') === 0, [told('3 מחכים לתשובה ונשלחה הודעה'), told('מחכה לתשובה, נשלחה הודעה למיכאל.')]);
    const still = ['מחכה לאישור CI', 'מחכה לתשובה מהספק', 'מחכה לתשובה מהספק ונשלחה הודעה', 'מחכים לתשובה ונשלחה הודעה לספק', 'מחכה לתשובה ולא נשלחה הודעה', 'מחכים לתשובה ונשלחה הודעה אל הספק', 'מחכים לתשובה ונשלחה הודעה בוואטסאפ לקבלן', 'מחכה לאישור CI ונשלחה הודעה', 'מחכים לתשובה ונשלחה הודעה (לספק)', 'מחכים לתשובה ונשלחה הודעה, לספק', 'מחכים לתשובה ונשלחה הודעה למיכאל ולספק'];
    check('wait: CI, a supplier\'s answer and a message not sent stay unowned', still.every((l) => told(l) === 1), still.map(told));
    const r1 = (await call({ op: 'agent_report', agent: 'cowork-check', ok: true, line: '2 נחסמו. מחכה למיכאל: t-2026-10-11-pump-reports-mail נחסמה' })).json;
    check('agent_report: a wait for Michael with no for_michael gets one from the line', r1.ok && /^מחכה למיכאל: t-2026-10-11/.test(r1.entry.for_michael || '') && r1.entry.wait[0].to === 'michael', r1);
    // 22/11/2026 (dev request from the quality checker): "waiting for a decision" in left_what reached nobody on 18/11 and 19/11
    const { leftWaits } = await import('./_build/routine-db.mjs');
    check('wait: "waiting for a decision" = michael (a decision is his)', to('2 קבצים ממתינים להחלטה על גרסה') === 'michael' && to('מחכה להחלטה של מיכאל') === 'michael');
    const lw = leftWaits('שני קבצי 260355arc מדידות אדריכליות ממתינים להחלטה על גרסה; רשימת SAP11 בלי תיקייה');
    check('left_what: the decision clause is taken whole, with the files it names; a clause with no wait is not', lw.length === 1 && lw[0].what === 'שני קבצי 260355arc מדידות אדריכליות ממתינים להחלטה על גרסה', lw);
    check('left_what: a wait for a supplier or for routine-coa is not a question to Michael', leftWaits('קובץ COA ל-routine-coa; ממתין לדוח ניילונים מבקשת זרימה 2').length === 0 && leftWaits('').length === 0);
    // 28/11/2026 (handoff, leftWaits): a negation in the middle of a part with no separator; invisible marks in a report line
    const { waitParse: wp } = await import('./_build/routine-db.mjs');
    check('left_what: "there are 2 files and no files wait for a decision" (no separator) is not a wait', leftWaits('יש 2 קבצים ואין קבצים ממתינים להחלטה').length === 0, leftWaits('יש 2 קבצים ואין קבצים ממתינים להחלטה'));
    check('left_what: "there are 0 files waiting for a decision" is not a wait', leftWaits('יש 0 קבצים ממתינים להחלטה').length === 0, leftWaits('יש 0 קבצים ממתינים להחלטה'));
    // 16/12/2026 (retro 29/11/2026): an idiom that opens with "no" is not a negation ("no doubt", "no problem", "no reason to worry")
    check('left_what: "no problem, files wait for Michael" and "no doubt that files wait" ARE waits', leftWaits('אין בעיה קבצים ממתינים להחלטה של מיכאל').length === 1 && leftWaits('אין ספק שקבצים ממתינים להחלטה').length === 1 && leftWaits('אין לי ספק שהקובץ ממתין להחלטה').length === 1 && leftWaits('אין סיבה לדאגה והקבצים ממתינים לאישור של מיכאל').length === 1, [leftWaits('אין בעיה קבצים ממתינים להחלטה של מיכאל').length, leftWaits('אין ספק שקבצים ממתינים להחלטה').length, leftWaits('אין לי ספק שהקובץ ממתין להחלטה').length, leftWaits('אין סיבה לדאגה והקבצים ממתינים לאישור של מיכאל').length]);
    check('left_what: a real negation still holds next to the idiom fix', leftWaits('אין קבצים ממתינים להחלטה').length === 0 && leftWaits('אין בעיה, אין קבצים ממתינים להחלטה').length === 0, [leftWaits('אין קבצים ממתינים להחלטה').length, leftWaits('אין בעיה, אין קבצים ממתינים להחלטה').length]);
    check('left_what: two real waits stay waits (a plain one, and "not clear which version, waiting")', leftWaits('שני קבצים ממתינים להחלטה על גרסה').length === 1 && leftWaits('לא ברור איזו גרסה, ממתינים להחלטה').length === 1, [leftWaits('שני קבצים ממתינים להחלטה על גרסה').length, leftWaits('לא ברור איזו גרסה, ממתינים להחלטה').length]);
    check('waitParse: a zero-width mark or niqqud inside the verb does not hide the wait (28/11/2026)',
      wp('מחכ\u200bה למיכאל לאישור').length === 1 && wp('מחכ\u200fה למיכאל').length === 1 && wp('מְחַכֶּה לְמִיכָאל').length === 1);
    // 28/11/2026, second refutation round in node (agent report): real waits must not be swallowed, marks must not glue words
    const lwn = (x) => leftWaits(x).length;
    check('left_what refutation: "no" about something else (an answer, news, a count, a version) does not hide a real wait for Michael',
      lwn('שלחתי מייל לספק ואין תשובה קובץ ממתין להחלטה של מיכאל') === 1 && lwn('נסגרו 0 משימות 2 ממתינים להחלטה') === 1 && lwn('בדקתי ואין חדש הקובץ ממתין להחלטה של מיכאל') === 1 ,
      ['שלחתי מייל לספק ואין תשובה קובץ ממתין להחלטה של מיכאל', 'נסגרו 0 משימות 2 ממתינים להחלטה', 'בדקתי ואין חדש הקובץ ממתין להחלטה של מיכאל'].map(lwn));
    check('left_what refutation: a negated wait does not swallow a second, real one in the same part; and "and waiting" with a vav is seen',
      lwn('יש 2 קבצים ואין קבצים ממתינים להחלטה והקובץ X ממתין להחלטה') === 1 && lwn('ואין תשובה וממתינים להחלטה של מיכאל') === 1 && lwn('יש 0 קבצים ממתינים להחלטה') === 0 && lwn('יש 2 קבצים ואין קבצים ממתינים להחלטה') === 0,
      [lwn('יש 2 קבצים ואין קבצים ממתינים להחלטה והקובץ X ממתין להחלטה'), lwn('ואין תשובה וממתינים להחלטה של מיכאל'), lwn('יש 0 קבצים ממתינים להחלטה'), lwn('יש 2 קבצים ואין קבצים ממתינים להחלטה')]);
    const MARKS = ['\u00ad', '\u2060', '\u061c', '\u034f', '\ufe0f', '\u2062', '\u180e', '\u3164', '\u115f', '\u05c0', '\u05c3', '\u0301'];
    check('waitParse refutation: each of 12 more invisible marks inside the verb does not hide the wait', MARKS.every((c) => wp('ממת' + c + 'ינים להחלטה').length === 1 && lwn('2 קבצים ממת' + c + 'ינים להחלטה') === 1), MARKS.filter((c) => wp('ממת' + c + 'ינים להחלטה').length !== 1));
    check('waitParse refutation: a zero-width space where a space stood does not glue the words, neither for the wait nor for the "no"',
      lwn('2 קבצים ממתינים\u200bלהחלטה') === 1 && lwn('יש 2 קבצים ו' + 'אין\u200bקבצים ממתינים להחלטה') === 0 && lwn('אין\u200bקבצים ממתינים להחלטה') === 0,
      [lwn('2 קבצים ממתינים\u200bלהחלטה'), lwn('אין\u200bקבצים ממתינים להחלטה')]);
    const rlw = (await call({ op: 'agent_report', agent: 'routine-mail-filing', ok: true, done: 4, left: 7, line: '19/11/2026: 11 קבצים בנכנס.', left_what: '2 קובצי 260355arc ממתינים להחלטה על גרסה; 2 מיילים עם mail_request לתיוק בריצה הבאה' })).json;
    check('agent_report: a decision waiting in left_what with no for_michael becomes for_michael (the 19/11 report)', rlw.ok && rlw.entry.for_michael === '2 קובצי 260355arc ממתינים להחלטה על גרסה' && rlw.entry.wait.some((w) => w.to === 'michael'), rlw);
    const r2 = (await call({ op: 'agent_report', agent: 'cowork-check', ok: true, line: '2 נחסמו. מחכה למיכאל: אחר', for_michael: 'כתבתי בעצמי' })).json;
    check('agent_report: a for_michael the agent wrote is kept as it is', r2.ok && r2.entry.for_michael === 'כתבתי בעצמי', r2);
    { // 01/01/2027: the server counts the length of an answer, so the assistant does not spend a round on it
      const { answerTooLong: tl } = await import('./_build/routine-db.mjs');
      const x = (n) => 'x'.repeat(n), list = (n) => '1. ' + x(n) + '\n2. y';
      check('answer length: 400 passes, 401 is refused', tl(x(400)) === null && /too long: 401/.test(tl(x(401))));
      check('answer length: a list of 2 lines gets 700', tl(list(600)) === null && /limit is 700/.test(tl(list(700))));
      check('answer length: the "worth checking" block is not counted, long:true passes', tl(x(390) + '\n\u05e9\u05d5\u05d5\u05d4 \u05dc\u05d1\u05d3\u05d5\u05e7:\n' + x(100)) === null && tl(x(900), true) === null);
      const two = (l) => l + '\n' + l + ' ' + x(450);
      check('answer length pairs: "1. a", "2) b", "- c" lines make a list', ['1. a', '2) b', '- c'].every((l) => tl(two(l)) === null));
      check('answer length pairs: "1.5 bar", "-5 degrees", "2026 plan" lines do not', ['1.5 bar', '-5 degrees', '2026 plan'].every((l) => /limit is 400/.test(tl(two(l)))));
      const lr = await call({ op: 'wa_me', answers: new Date().toISOString(), text: x(500) });
      check('wa_me: a long answer to his message is refused', lr.status === 400 && /too long/.test(lr.json.error), lr.json);
    }
    const { asksApiCredit: aac } = await import('./_build/routine-db.mjs');
    const cr = 'מחכה למיכאל: לטעון קרדיט API כדי לקרוא סריקות';
    const r6 = (await call({ op: 'agent_report', agent: 'routine-validity', ok: true, line: 'נבדקו 3. ' + cr })).json;
    check('agent_report: a copied wait that asks for API credit is not copied (the same gate as a written for_michael; security review 13/11/2026)', aac(cr) && r6.ok && !r6.entry.for_michael, r6);
    const r3 = (await call({ op: 'agent_report', agent: 'routine-wa-assistant', ok: true, line: 'רשימת מחר נשלחה, מחכה לך: מסד ניסוי' })).json;
    check('agent_report: the WhatsApp assistant\'s wait for Michael is not copied (it said it to him itself)', r3.ok && !r3.entry.for_michael && r3.entry.wait[0].to === 'michael', r3);
    const { waitDevText } = await import('./_build/routine-db.mjs');
    const r4 = (await call({ op: 'agent_report', agent: 'savings-assistant', ok: true, line: 'דוח נכתב. מחכה לצ׳אט הראשי: להריץ בדיקה' })).json;
    const r5 = (await call({ op: 'agent_report', agent: 'dev-fire', ok: true, line: 'מחכה למפתח התורן' })).json;
    check('agent_report: a wait for the main chat opens one dev request; the developer\'s own does not', r4.ok && r4.routed.length === 1 && /^dev-/.test(r4.routed[0]) && r5.ok && r5.routed.length === 0, { r4, r5 });
    // leave the shared inbox as the dev_request checks below expect it
    delete state.dev_inbox;
    check('wait: the dev request names the agent only, never the line (security review 02/11/2026)', /cowork-check/.test(waitDevText('cowork-check')) && waitDevText('a') === waitDevText('a') && waitDevText('cowork-check').length < 400);
  }
  state.agent_log = JSON.stringify(JSON.parse(state.agent_log).slice(0, 2));
  check('ok that is not exactly true counts as a failure', (await call({ op: 'agent_report', agent: 'retro', ok: 'yes', line: 'x' })).json.entry.ok === false);
  // 21/10/2026: {status, did} instead of {ok, line} left empty ok:false rows that read as failed runs.
  check('an empty report (no line, no for_michael): refused, log untouched', (await call({ op: 'agent_report', agent: 'routine-wa-assistant', status: 'done', did: 'x' })).status === 400 && JSON.parse(state.agent_log).length === 3);
  check('a bad agent name: refused, log untouched', (await call({ op: 'agent_report', agent: 'Bad Name; drop' })).status === 400 && JSON.parse(state.agent_log).length === 3);
  // 11/11/2026 (DECISIONS "four upgrades", the agents' log): every report is also one permanent notifications_log row
  {
    const n0 = calls.length;
    const rep = await call({ op: 'agent_report', agent: 'routine-quotes', ok: true, line: 'קבוע', learned: 'אין' });
    const arRows = calls.slice(n0).filter((c) => c.method === 'POST' && /notifications_log/.test(c.url)).map((c) => JSON.parse(c.body)[0]);
    check('agent_report: one permanent row (event_type agent_report, channel agents, the entry as payload, ts = its time), archived:true', arRows.length === 1 && arRows[0].event_type === 'agent_report' && arRows[0].channel === 'agents' && arRows[0].payload.line === 'קבוע' && arRows[0].ts === rep.json.entry.at && rep.json.archived === true, arRows);
    const n1 = calls.length;
    await call({ op: 'agent_report', agent: 'Bad Name; drop' });
    check('a refused report writes no permanent row', !calls.slice(n1).some((c) => c.method === 'POST' && /notifications_log/.test(c.url)));
    const n2 = calls.length;
    const rd = await call({ op: 'agent_log_since', since: '2026-11-10', agent: 'retro', limit: 5000 });
    const q = (calls.slice(n2).find((c) => /notifications_log\?select=ts,payload/.test(c.url)) || {}).url || '';
    check('agent_log_since: reads agent_report rows after the time, one agent, oldest first, limit capped at 1000', rd.json.ok && /event_type=eq\.agent_report/.test(q) && /ts=gt\.2026-11-10T00%3A00%3A00\.000Z/.test(q) && /payload->>agent=eq\.retro/.test(q) && /order=ts\.asc/.test(q) && /limit=1000$/.test(q), q);
    check('agent_log_since: a bad time, a bad agent or another field is refused', (await call({ op: 'agent_log_since', since: 'yesterday' })).status === 400 && (await call({ op: 'agent_log_since', since: '2026-11-10', agent: 'x;drop' })).status === 400 && (await call({ op: 'agent_log_since', since: '2026-11-10', table: 'ncr' })).status === 400);
    state.agent_log = JSON.stringify(JSON.parse(state.agent_log).slice(0, 3));
    for (const s of ['2026-11-10', '2026-11-10T07:41:00Z', '2026-11-10T07:41:00.123Z']) check('agent_log_since: "' + s + '" accepted', (await call({ op: 'agent_log_since', since: s })).json.ok === true);
    for (const s of ['10/11/2026', '2026-11-10&event_type=neq.x', '2026-13-45']) check('agent_log_since: "' + s + '" refused', (await call({ op: 'agent_log_since', since: s })).status === 400);
    // security review 11/11/2026: ~67 reports a day would push real notifications out of the screen's 500-row window
    const ix = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    check('the app leaves agent_report rows out of the notifications screen and its CSV', /var _sbWhere=\{notifications_log:'&event_type=neq\.agent_report'\}/.test(ix) && /\+\(_sbWhere\[tbl\]\|\|''\)\+'&order='/.test(ix) && /notifications_log\?select='\+encodeURIComponent\(cols\)\+_sbWhere\.notifications_log\+/.test(ix));
  }
  state.agent_log = JSON.stringify(Array.from({ length: AGENT_LOG_MAX }, (_, i) => ({ agent: 'a', at: String(i) })));
  await call({ op: 'agent_report', agent: 'retro', ok: true, line: 'x' });
  lg = JSON.parse(state.agent_log);
  check('the log keeps the last ' + AGENT_LOG_MAX, lg.length === AGENT_LOG_MAX && lg[0].at === '1' && lg[lg.length - 1].agent === 'retro');
  // 28/10/2026: a monthly agent's report survives 200 newer rows of the WhatsApp assistant.
  state.agent_log = JSON.stringify([...Array.from({ length: 7 }, (_, i) => ({ agent: 'routine-compliance', at: 'c' + i })), ...Array.from({ length: AGENT_LOG_MAX }, (_, i) => ({ agent: 'routine-wa-assistant', at: String(i) }))]);
  await call({ op: 'agent_report', agent: 'retro', ok: true, line: 'x' });
  lg = JSON.parse(state.agent_log);
  check('trim keeps the last ' + AGENT_LOG_KEEP + ' of a quiet agent, in order, plus the newest ' + AGENT_LOG_MAX, lg.length === AGENT_LOG_MAX + AGENT_LOG_KEEP && lg.filter((x) => x.agent === 'routine-compliance').map((x) => x.at).join() === 'c2,c3,c4,c5,c6' && lg[0].at === 'c2' && lg[lg.length - 1].agent === 'retro', lg.slice(0, 7));
  check('trimLog: short log untouched', trimLog([{ agent: 'a' }]).length === 1 && trimLog('x') === 'x');
  state.wa_last_out = JSON.stringify({ at: '2026-10-20T18:00:00Z', text: 'x'.repeat(3000) });
  check('agent_report for_michael: kept (cut to 300), absent when empty', (await call({ op: 'agent_report', agent: 'routine-coa', ok: true, for_michael: 'z'.repeat(400) })).json.entry.for_michael.length === 300 && !('for_michael' in (await call({ op: 'agent_report', agent: 'routine-coa', ok: true, line: 'x' })).json.entry));
  // 20/10/2026: dev_inbox, requests to development (the office board refused the assistant's write)
  {
    let r = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'צריך צעד חודשי חדש לדוח המים' });
    const inbox = JSON.parse(state.dev_inbox || '[]');
    check('dev_request: kept open with an id, the agent and the text', r.json.ok && /^dev-\d{14}-/.test(r.json.id) && inbox.length === 1 && inbox[0].status === 'open' && inbox[0].agent === 'routine-wa-assistant', { r: r.json, inbox });
    check('dev_inbox is readable through state_get, not writable through state_set', (await call({ op: 'state_get', keys: ['dev_inbox'] })).json.rows.length === 1 && (await call({ op: 'state_set', key: 'dev_inbox', value: '[]' })).status === 400);
    check('11/11/2026: a dev_request under a name the server keeps for itself (golden-auto, fault-alert) is refused', (await call({ op: 'dev_request', agent: 'golden-auto', text: 'run the golden questions now please' })).status === 400 && (await call({ op: 'dev_request', agent: 'fault-alert', text: 'run the golden questions now please' })).status === 400);
    r = await call({ op: 'dev_done', id: inbox[0].id, note: 'מוזג #1789' });
    check('dev_done with a note: a for_michael line from "dev" in agent_log', JSON.parse(state.agent_log).some((x) => x.agent === 'dev' && x.for_michael === 'מוזג #1789'), state.agent_log);
    check('dev_done: closed with the note; an unknown id refused', r.json.ok && r.json.open === 0 && JSON.parse(state.dev_inbox)[0].status === 'done' && (await call({ op: 'dev_done', id: 'dev-x' })).status === 400, r.json);
    {
      const logN = JSON.parse(state.agent_log).length, inboxBefore = state.dev_inbox;
      const again = await call({ op: 'dev_done', id: inbox[0].id, note: '\u05e0\u05e1\u05d2\u05e8 \u05e9\u05d5\u05d1' });
      check('02/11/2026: dev_done on a request already closed = ok with already, nothing rewritten, no second log line, no WhatsApp', again.json.ok && again.json.already === true && again.json.wa === null && state.dev_inbox === inboxBefore && JSON.parse(state.agent_log).length === logN, again.json);
    }
    { // 24/11/2026 (quality check internal-note, twice on 23/11/2026): a note that spoke to the assistant went to Michael
      const { devNoteForAssistant, nextFireText, nextRowOf, NEXT_ROW, DRILL_HEAD } = await import('./_build/routine-db.mjs');
      const q = await call({ op: 'dev_request', agent: 'routine-quality', text: 'next field test request' });
      const bad1 = await call({ op: 'dev_done', id: q.json.id, fixed: true, note: '\u05e2\u05d5\u05d3\u05db\u05df \u05e9\u05e7\u05e3 1. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd: \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05de\u05d9\u05db\u05d0\u05dc PDF \u05e9\u05dc \u05d4\u05de\u05e6\u05d2\u05ea.' });
      const bad2 = await call({ op: 'dev_done', id: q.json.id, fixed: true, note: '\u05e2\u05d5\u05d3\u05db\u05df. \u05e0\u05e9\u05d0\u05e8 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5' });
      const still = JSON.parse(state.dev_inbox).find((x) => x.id === q.json.id);
      check('24/11/2026: a note with "\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd" or "<\u05dc\u05e4\u05e2\u05d5\u05dc> \u05dc\u05de\u05d9\u05db\u05d0\u05dc" is refused and the request stays open', bad1.status === 400 && /next/.test(bad1.json.error) && bad2.status === 400 && still.status === 'open', { bad1: bad1.json, bad2: bad2.json });
      const bad3 = await call({ op: 'dev_done', id: q.json.id, fixed: true, note: 'promise_done \u05de\u05d7\u05d6\u05d9\u05e8 \u05e2\u05db\u05e9\u05d9\u05d5 \u05e9\u05d2\u05d9\u05d0\u05d4' });
      const still3 = JSON.parse(state.dev_inbox).find((x) => x.id === q.json.id);
      check('15/12/2026 owner gate: a fixed note with an op name is refused before the close (the request stays open), not lost after it', bad3.status === 400 && /note/.test(bad3.json.error) && still3.status === 'open', bad3.json);
      const good = '\u05e2\u05d5\u05d3\u05db\u05df \u05e9\u05e7\u05e3 1, \u05ea\u05e7\u05d1\u05dc \u05d0\u05ea \u05d4\u05de\u05e6\u05d2\u05ea \u05d4\u05de\u05e2\u05d5\u05d3\u05db\u05e0\u05ea \u05d0\u05e6\u05dc\u05da \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4.';
      check('24/11/2026: a plain note in the second person ("\u05ea\u05e7\u05d1\u05dc", "\u05d0\u05e6\u05dc\u05da") passes the gate unchanged', !devNoteForAssistant(good) && !devNoteForAssistant('') && !devNoteForAssistant('\u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc') && devNoteForAssistant('\u05dc\u05d4\u05e6\u05d9\u05d2 \u05dc\u05de\u05d9\u05db\u05d0\u05dc'));
      check('24/11/2026 retro: "\u05dc\u05d0 \u05dc\u05de\u05d9\u05db\u05d0\u05dc" (not to Michael) is a plain note, not refused', !devNoteForAssistant('\u05ea\u05d5\u05e7\u05df: \u05d4\u05e7\u05d5\u05d1\u05e5 \u05dc\u05d0 \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05d0\u05dc\u05d0 \u05dc\u05da') && devNoteForAssistant('\u05dc\u05d4\u05e6\u05d9\u05d2 \u05dc\u05de\u05d9\u05db\u05d0\u05dc'));
      check('24/11/2026 pairs: 3 real notes refused, 3 that pass', ['\u05e0\u05d1\u05d3\u05e7 \u05d1\u05e7\u05d5\u05d1\u05e5 \u05e9\u05d1-OneDrive \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e2\u05d3\u05db\u05d5\u05df. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd: \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05de\u05d9\u05db\u05d0\u05dc PDF \u05e9\u05dc \u05d4\u05de\u05e6\u05d2\u05ea.','\u05e2\u05d5\u05d3\u05db\u05df \u05e9\u05e7\u05e3 2. \u05e0\u05e9\u05d0\u05e8 \u05dc\u05d4\u05e6\u05d9\u05d2 \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05d0\u05ea \u05d4\u05de\u05e6\u05d2\u05ea.','\u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd: \u05e2\u05d3\u05db\u05d5\u05df \u05d4\u05e9\u05d5\u05e8\u05d4 \u05d1\u05d8\u05d1\u05dc\u05d4.'].every(devNoteForAssistant) && !['\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: \u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc, \u05db\u05d9 \u05d6\u05d5 \u05d4\u05d7\u05dc\u05d8\u05d4 \u05e2\u05dc \u05e1\u05e4\u05e7.','\u05ea\u05d5\u05e7\u05df: \u05de\u05e2\u05db\u05e9\u05d9\u05d5 \u05ea\u05e7\u05d1\u05dc \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d0\u05e6\u05dc\u05da \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05de\u05d9\u05d3 \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e2\u05d3\u05db\u05d5\u05df.','\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: \u05de\u05d7\u05db\u05d4 \u05dc\u05da \u05e2\u05d3 25/11/2026 \u05d1\u05db\u05e8\u05d5\u05dd.'].some(devNoteForAssistant));
      check('24/11/2026: next must be 5-400 characters', (await call({ op: 'dev_done', id: q.json.id, fixed: true, note: good, next: 'x' })).status === 400 && (await call({ op: 'dev_done', id: q.json.id, fixed: true, note: good, next: 7 })).status === 400);
      const ok = await call({ op: 'dev_done', id: q.json.id, fixed: true, note: good, next: '\u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05ea \u05d4-PDF \u05e9\u05dc \u05d4\u05de\u05e6\u05d2\u05ea \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4' });
      const done = JSON.parse(state.dev_inbox).find((x) => x.id === q.json.id);
      check('24/11/2026: dev_done with next closes, keeps next on the request apart from the note, and reports the assistant wake', ok.json.ok && done.status === 'done' && done.note === good && done.next.indexOf('PDF') >= 0 && ok.json.next && 'status' in ok.json.next, ok.json);
      const row = nextRowOf('dev-20261124044611-rnfr'), t = nextFireText(row, 'send the pdf', 'req', '2026-11-24T05:00:00.000Z');
      check('24/11/2026: next rides on the office head with a next- row, says it is not from Michael, and points at step 0\u05d03', NEXT_ROW.test(row) && t.split('\n')[0] === DRILL_HEAD + row + ']' && t.includes('text: send the pdf') && t.includes('0\u05d03') && t.includes('\u05dc\u05d0 \u05d4\u05d5\u05d3\u05e2\u05d4 \u05de\u05de\u05d9\u05db\u05d0\u05dc'), t);
      check('24/11/2026 (security review): hidden characters are cut from next, and an office line cannot use a next- or drill- row', !nextFireText(row, 'a\u202eb\u200bc', 'r', 't').includes('\u202e') && nextFireText(row, 'a\u202eb\u200bc', 'r', 't').includes('text: abc') && (await call({ op: 'office', row: 'next-abcdef', text: 'x' })).status === 400);
      for (const f of ['routine-wa-core.md', 'routine-wa-assistant.md']) {
        const md = readFileSync(internalPath('project-files/' + f), 'utf8');
        check('24/11/2026: ' + f + ' has step 0\u05d03 for a next- row', /^0\u05d03\. .*next-/m.test(md));
      }
    }
    { // 23/11/2026 (quality check, wrong-fact 22/11/2026): a dev_done with no note sent the request text as "not fixed"
      const { devDoneWaText } = await import('./_build/routine-db.mjs');
      check('devDoneWaText: fixed:true + note = "\u05ea\u05d5\u05e7\u05df: <note>", fixed:false + note = "\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: <note>", no note = nothing',
        devDoneWaText('\u05e0\u05d1\u05e0\u05d4', true) === '\u05ea\u05d5\u05e7\u05df: \u05e0\u05d1\u05e0\u05d4' && devDoneWaText('\u05de\u05d7\u05db\u05d4', false) === '\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: \u05de\u05d7\u05db\u05d4' && devDoneWaText('', false) === '' && devDoneWaText('  ', true) === '' && devDoneWaText(undefined) === ''
          && devDoneWaText('', undefined, [{ text: '\u05d1\u05e7\u05e9\u05ea \u05e4\u05d9\u05ea\u05d5\u05d7: x' }]) === '' && devDoneWaText('', false, [{ text: 'own' }]) === '' && devDoneWaText('', true, [{ text: 'own' }]) === '\u05d1\u05d5\u05e6\u05e2: own.');
      const real = globalThis.fetch, sent = [];
      globalThis.fetch = async (u, o) => {
        const url = String(u);
        if (url.includes('/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]), { status: 200 });
        if (url.startsWith('https://graph.facebook.com/') && (o || {}).method === 'POST') { sent.push(String(o.body || '')); return new Response(JSON.stringify({ messages: [{ id: 'w1' }] }), { status: 200 }); }
        return real(u, o);
      };
      const E = { ...ENV, META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
      try {
        const req = '\u05de\u05d9\u05db\u05d0\u05dc \u05e2\u05e0\u05d4 \u05e2\u05dc \u05d4\u05e9\u05d0\u05dc\u05d4: \u05e8\u05e7 \u05d0\u05d9\u05e9\u05d5\u05e8\u05d9 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd';
        const open3 = [];
        for (let i = 0; i < 3; i++) open3.push((await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: req + ' ' + i + ' xxxxxxxxxx' }, 'k-123', 'POST', E)).json.id);
        sent.length = 0;
        const a = await call({ op: 'dev_done', id: open3[0], fixed: false }, 'k-123', 'POST', E);
        check('23/11/2026: dev_done with fixed:false and no note = closed, no WhatsApp, the request text never sent', a.json.ok && a.json.wa === null && sent.length === 0, { j: a.json, sent });
        const b = await call({ op: 'dev_done', id: open3[1], fixed: true, note: '\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05d9\u05e8\u05d3\u05d5' }, 'k-123', 'POST', E);
        check('23/11/2026: dev_done fixed:true with a note sends "\u05ea\u05d5\u05e7\u05df: <note>"', b.json.ok && b.json.wa && sent.some((x) => x.includes('\u05ea\u05d5\u05e7\u05df: \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9\u05dd \u05d9\u05e8\u05d3\u05d5')) && !sent.some((x) => x.includes(req)), { j: b.json, sent });
        sent.length = 0;
        const c = await call({ op: 'dev_done', id: open3[2], fixed: false, note: '\u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc' }, 'k-123', 'POST', E);
        check('23/11/2026: dev_done fixed:false with a note sends "\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: <note>"', c.json.ok && c.json.wa && sent.some((x) => x.includes('\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: \u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc')), { j: c.json, sent });
      } finally { globalThis.fetch = real; }
    }
    {
      const t = { agent: 'routine-wa-assistant', text: 'x'.repeat(30), to: 'project' };
      const p1 = devInboxAdd('[]', t, '2026-12-29T10:00:00Z');
      check('29/12/2026: to project is kept on the request, and is not the same as a developer request with the same text', p1.created && p1.list[0].to === 'project' && devInboxAdd(JSON.stringify(p1.list), { agent: t.agent, text: t.text }, '2026-12-29T10:01:00Z').created === true, p1);
      check('29/12/2026: any other "to" is refused', /to: only/.test(devInboxAdd('[]', { agent: t.agent, text: t.text, to: 'office' }, '2026-12-29T10:00:00Z').error || ''));
      check('29/12/2026: eta of a project task is the next check, Sunday after Thursday evening', projectEta(Date.parse('2026-12-29T08:00:00Z')) === '29/12 13:07' && projectEta(Date.parse('2026-12-31T16:00:00Z')) === '03/01 09:07', [projectEta(Date.parse('2026-12-29T08:00:00Z')), projectEta(Date.parse('2026-12-31T16:00:00Z'))]);
      let fires = 0; const real = globalThis.fetch;
      globalThis.fetch = async (u, o) => { if (String(u).includes('/fire')) { fires++; return new Response('{}', { status: 200 }); } return real(u, o); };
      const q = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'a task for the project, please check it', to: 'project' }, 'k-123', 'POST', Object.assign({}, ENV, { DEV_FIRE_TOKEN: 't' }));
      globalThis.fetch = real;
      check('29/12/2026: a project task fires no developer outside the project', q.json.ok && !q.json.fired && fires === 0 && /\d\d\/\d\d \d\d:\d\d/.test(q.json.eta || ''), { r: q.json, fires });
      await call({ op: 'dev_done', id: q.json.id });
      check('29/12/2026: only the assistant sends to the project', (await call({ op: 'dev_request', agent: 'routine-quality', text: 'x'.repeat(30), to: 'project' })).status === 400);
      let f2 = 0; globalThis.fetch = async (u, o) => { if (String(u).includes('/fire')) { f2++; return new Response('{}', { status: 200 }); } return real(u, o); };
      const o = await devRequestOpen(Object.assign({}, ENV, { DEV_FIRE_TOKEN: 't' }), 'https://sb.test', {}, 'dev-answer', 'his answer on a project request ' + 'y'.repeat(20), '2026-12-29T12:00:00Z', 'project');
      globalThis.fetch = real;
      check('29/12/2026: his answer on a project request fires no developer outside the project', f2 === 0 && !(o && o.fired), { o, f2 });
      // with the token the project's own check is woken at once, with no text in the fire
      const PE = Object.assign({}, ENV, { DEV_FIRE_TOKEN: 't', PROJECT_FIRE_TOKEN: 'pt' }), seen = [];
      globalThis.fetch = async (u, o2) => { if (String(u).includes('/fire')) { seen.push({ u: String(u), auth: o2.headers.Authorization, body: o2.body }); return new Response('{"claude_code_session_id":"session_p"}', { status: 200 }); } return real(u, o2); };
      const w = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'another task for the project, please', to: 'project' }, 'k-123', 'POST', PE);
      globalThis.fetch = real;
      check('29/12/2026: with PROJECT_FIRE_TOKEN a project task wakes only the project check, with an empty body', seen.length === 1 && seen[0].u.includes('trig_01U1D97Q4AveiR2t4LVXHKiA') && seen[0].auth === 'Bearer pt' && seen[0].body === '{}' && w.json.fired && w.json.fired.to === 'project' && w.json.eta !== projectEta(Date.now()), { r: w.json, seen });
      const w2 = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'another task for the project, please', to: 'project' }, 'k-123', 'POST', PE);
      check('29/12/2026: the same request again fires nothing and keeps the eta of the fire it had', seen.length === 1 && w2.json.eta !== projectEta(Date.now()), { w2: w2.json });
      check('29/12/2026: only a real session id is taken from a fire answer', ['cse_1a', 'session_01Abc', 'session_x_9'].every((x) => firedSessionId({ claude_code_session_id: x }) === x) && ['Bearer x', 'trig_01abc', 'session_a b', { a: 1 }].every((x) => firedSessionId({ claude_code_session_id: x }) === null) && firedSessionId(null) === null);
      await call({ op: 'dev_done', id: w.json.id });
    }
    check('a short text, a bad agent: refused', (await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'קצר' })).status === 400 && (await call({ op: 'dev_request', agent: 'Bad Name', text: 'x'.repeat(20) })).status === 400);
    let raw = JSON.stringify([{ id: 'o', status: 'open' }].concat(Array.from({ length: DEV_INBOX_MAX }, (_, i) => ({ id: 'd' + i, status: 'done' }))));
    const full = devInboxAdd(raw, { agent: 'dev', text: 'x'.repeat(20) }, '2026-10-20T20:00:00Z');
    check('at most ' + DEV_INBOX_MAX + ': the oldest done one goes, an open one stays', full.list.length === DEV_INBOX_MAX && full.list[0].id === 'o' && !full.list.some((x) => x.id === 'd0'), full.list.length);
    const dup = devInboxAdd(JSON.stringify([{ id: 'o1', agent: 'dev', text: 'x'.repeat(20), status: 'open' }]), { agent: 'dev', text: 'x'.repeat(20) }, '2026-10-21T05:00:00Z');
    check('the same open request again: the same id, not a second row (21/10/2026 retro)', dup.id === 'o1' && dup.list.length === 1, dup);
    const allOpen = devInboxAdd(JSON.stringify(Array.from({ length: DEV_INBOX_MAX }, (_, i) => ({ id: 'p' + i, agent: 'dev', text: 'q' + i + 'x'.repeat(20), status: 'open' }))), { agent: 'dev', text: 'new ' + 'y'.repeat(20) }, '2026-10-21T05:00:00Z');
    check('all open and full: refused, the oldest open one is not dropped', allOpen.error === 'inbox full' && !allOpen.list, allOpen);
  }
  // 21/10/2026: a new request fires the immediate-development Routine, once, only with the token
  {
    { const { officeFireText, OFFICE_ROW } = await import('./_build/routine-db.mjs');
      const t = officeFireText('abc123XYZ', 'תבדוק\nמה עם טופס 16', '2026-10-22T05:00:00.000Z');
      check('office_ask: the head names the office and the row, the text is one line, the answer goes to WhatsApp', t.split('\n')[0].indexOf('מהמשרד של מיכאל') >= 0 && t.includes('abc123XYZ') && t.includes('text: תבדוק / מה') && t.includes('wa_me') && t.includes('doc_id ans-abc123XYZ') && t.includes('reply_to: "abc123XYZ"'), t);
      const tr = officeFireText('abc123XYZ', 'וגם את הגז', '2026-10-23T15:00:00.000Z', '18:36 מיכאל: מתי פג אישור הכבאות');
      check('office_ask: the conversation so far rides along as recent, and only when there is one (23/10/2026)', tr.split('\n').pop().startsWith('recent (') && tr.includes('אישור הכבאות') && !t.includes('recent ('), tr);
      const tl = officeFireText('abc123XYZ', 'טופס אדם כשיר', '2026-11-01T17:47:00.000Z', '', '2026-11-01 correction: אדם כשיר = סעיף 38');
      check('office_ask: the notebook rides along like from WhatsApp, and only when there is one (01/11/2026, the coach drill)', tl.split('\n').pop().startsWith('learned (') && tl.includes('סעיף 38') && !t.includes('learned ('), tl);
      { const { drillFireText, DRILL_ROW, DRILL_HEAD } = await import('./_build/routine-db.mjs');
        const dr = drillFireText('drill-0111-1', 'טופס אדם כשיר', '2026-11-01T18:00:00.000Z', 'correction: סעיף 38');
        check('drill text (21/11/2026): the office answer and the closing agent_report are named as allowed, and no bare "no writing to the database"', /agent_report/.test(dr) && /\u05de\u05d5\u05ea\u05e8\u05d5\u05ea \u05d5\u05e0\u05d3\u05e8\u05e9\u05d5\u05ea/.test(dr) && !/\u05d1-365 \u05d0\u05d5 \u05d1\u05de\u05e1\u05d3/.test(dr), dr);
        check('drill_ask: the office head with a drill- row (accepted by the routine prompt), office answer only, no wa_me, the notebook rides along, no conversation (01/11/2026)', dr.startsWith(DRILL_HEAD + 'drill-0111-1]') && dr.split('\n')[0] === officeFireText('drill-0111-1', 'x', 't').split('\n')[0] && dr.indexOf('לענות לו בוואטסאפ') < 0 && dr.includes('ans-drill-0111-1') && dr.includes('בלי wa_me') && dr.split('\n').pop().startsWith('learned (') && dr.indexOf('recent (') < 0, dr);
        for (const f of ['routine-wa-core.md', 'routine-wa-assistant.md']) {
          const md = readFileSync(internalPath('project-files/' + f), 'utf8');
          const step1 = (md.split('\n').find((l) => l.startsWith('1. **')) || '');
          check('drill_ask: the drill rides on the office head that ' + f + ' step 1 already accepts, and step 0\u05d02 reads a drill- row as a drill (01/11/2026: the routine prompt lists its first lines and cannot be changed from here)', step1.includes('`' + DRILL_HEAD + '`') && /0\u05d02\. \*\*[^\n]*`drill-`/.test(md), step1.slice(0, 200));
        }
        check('drill_ask: only a drill- row, so a real office line can never go out as a drill', DRILL_ROW.test('drill-0111-2b') && !DRILL_ROW.test('t3010-27') && !DRILL_ROW.test('drill-') && !DRILL_ROW.test('drill-a b')); }
      check('office_ask: a row id is a db id, not free text', OFFICE_ROW.test('k9Xz_12-ab') && !OFFICE_ROW.test('a b') && !OFFICE_ROW.test('x')); }
    { const { devFireTarget, DEV_TRIGGER } = await import('./_build/routine-db.mjs');
      const a = devFireTarget({ RUNNER_FIRE_TOKEN: 'r', DEV_FIRE_TOKEN: 'd' }), b = devFireTarget({ DEV_FIRE_TOKEN: 'd' });
      check('dev_request: a leftover runner token does not change the target (an API fire opens a new session, 22/10/2026)', a.which === 'dev' && a.url.includes(DEV_TRIGGER), a);
      check('dev_request: without it, the immediate-development Routine as before; no token at all = no fire', b.which === 'dev' && b.url.includes(DEV_TRIGGER) && b.body === null && devFireTarget({}) === null, b); }
    check('wa_me: a sign* ref is the server\'s own (22/10/2026), refused before anything is sent', (await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'x', ref: 'signmail' })).status === 400);
    { const { signRequestCheck } = await import('./_build/routine-db.mjs');
      const c = signRequestCheck({ agent: 'routine-wa-assistant', why: 'test test', path: '99_x/a.pdf', page: 2, x: 225, y: 342, w: 90 });
      check('sign_request / sign_offer: a set spot with its width passes, a width out of range does not', c.page === 2 && c.w === 90 && !!signRequestCheck({ agent: 'routine-wa-assistant', why: 'test test', path: '99_x/a.pdf', page: 2, x: 1, y: 1, w: 500 }).error, c);
      check('a second signed copy "(2)" is never offered for signing', !!signRequestCheck({ agent: 'routine-wa-assistant', why: 'test test', path: '99_x/a - \u05d7\u05ea\u05d5\u05dd (2).pdf' }).error); }
    { const { permitSpot } = await import('./_build/routine-db.mjs');
      check('a scanned 2-page safety permit gets the safety officer row, anything else nothing (23/10/2026)', permitSpot('2026-10-22 0943 - \u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e0\u05d2\u05d1.pdf', 2).page === 2 && permitSpot('\u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 x.pdf', 2).x === 225 && permitSpot('\u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.pdf', 3) === null && permitSpot('\u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8.pdf', 2) === null); }
    { const { pastDateGate } = await import('./_build/routine-db.mjs'); const T = '2026-11-18';
      check('past date gate: the two real lines of 18/11/2026 stop ("a letter from 30/04/2027", "asked on 03/05/2027"), and a mail "received on" next month',
        /30\/04\/2027/.test(pastDateGate('2. 05/01/2027: מכתב סימקין מ-30/04/2027 (נשלח לאריה): הפסולת נדחתה', T) || '') && /03\/05\/2027/.test(pastDateGate('אישור קליטה חסר (אריה ביקש ב-03/05/2027, לא הגיע).', T) || '') && !!pastDateGate('המייל התקבל ב-2/12/2026', T));
      check('past date gate: a past date, today, a future validity, a due date and a planned check all pass',
        pastDateGate('מכתב סימקין מ-30/04/2026 תויק. נבדק ב-18/11/2026.', T) === null && pastDateGate('כויל 12/11/2026, כיול הבא 14/05/2027. התוקף עודכן ל-10/11/2027', T) === null
        && pastDateGate('ההיתר הוארך עד 20/11/2026 בשעה 16:00', T) === null && pastDateGate('הבדיקה תתבצע ב-03/05/2027', T) === null && pastDateGate('נבדק. הבא ב-01/02/2027', T) === null && pastDateGate('נבדק 12/11/2026, כיול הבא ב-14/05/2027', T) === null && pastDateGate('נבדק והכיול הבא ב-14/05/2027', T) === null && pastDateGate('תויק, בתוקף מ-01/01/2027', T) === null && pastDateGate('נשלח ב-45/13/2027', T) === null && pastDateGate('', T) === null);
      check('past date gate (deep review 25/11/2026): a future verb that holds a past word passes (יבוצע, להגיע, אשלח, יישלח, תפונה, להתקבל, יכויל)',
        ['הכיול יבוצע ב-03/12/2026', 'הטכנאי אמור להגיע ב-02/12/2026', 'אשלח לך תזכורת ב-01/12/2026', 'המייל יישלח ב-30/11/2026', 'הפסולת תפונה ב-10/12/2026', 'האישור צפוי להתקבל ב-05/12/2026', 'הגלאי יכויל ב-14/12/2026'].every((l) => pastDateGate(l, T) === null));
      check('past date gate: a prefix that keeps the past (שהגיע, וכשבוצע, ששלחתי, במכתב, המייל) still stops',
        ['האישור שהגיע ב-02/12/2026', 'וכשבוצע ב-03/12/2026', 'הקובץ ששלחתי ב-01/12/2026', 'כתוב במכתב מ-30/12/2026', 'המייל מ-30/12/2026', 'המייל נשלח ב-03/12/2026'].every((l) => !!pastDateGate(l, T)));
      const rq = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'מכתב הספק מ-30/04/2099 כבר בתיק.' });
      check('wa_me: a past event dated in the future is refused before anything is sent', rq.status === 400 && /date in the future/.test(rq.json.error), rq.json); }
    { // 15/12/2026 (quality check internal-note, 14/12 13:56): a done message that is a task title is refused; a plain one is not
      const bad = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'בוצע: אחרי שמיכאל סוגר את ליקוי המגן (מפגע 75): לעדכן את המצגת השבועית (deck_run)' });
      const op = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'בוצע: המצגת עודכנה ב-deck_run' });
      const good = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'בוצע: ליקוי 75 נסגר' });
      check('wa_me: "בוצע:" + an infinitive task or an op name is refused (internal-note), "בוצע: ליקוי 75 נסגר" is not',
        bad.status === 400 && /internal-note/.test(bad.json.error) && op.status === 400 && /internal-note/.test(op.json.error) && !/internal-note/.test(String(good.json && good.json.error || '')), [bad.json, op.json, good.json]);
      const { devDoneWaText } = await import('./_build/routine-db.mjs');
      check('dev_done with no note does not quote an internal promise as done (15/12/2026)', devDoneWaText('', true, [{ text: 'לוודא שהטיוטה הופיעה' }]) === '' && devDoneWaText('', true, [{ text: 'ליקוי 75 נסגר' }]) === 'בוצע: ליקוי 75 נסגר.'); }
    { const { claimGate } = await import('./_build/routine-db.mjs');
      { const { draftThreadGate } = await import('./_build/routine-db.mjs');
        const base = { agent: 'routine-wa-assistant', to: 'worker1@tapugan.co.il' };
        check('thread gate (01/11/2026): a new mail Michael chose, with his בצע, passes; without בצע, or a bare reason, it is still refused',
          draftThreadGate({ ...base, thread_checked: 'michael chose a new mail: questionnaire 11:33 UTC, בצע: מייל חדש עם הקובץ' }) === null
          && !!draftThreadGate({ ...base, thread_checked: 'michael chose a new mail: because' }) && !!draftThreadGate({ ...base, thread_checked: 'flow is broken' }));
      }
      { const { linkPathBad } = await import('./_build/routine-db.mjs');
        check('linkPathBad directly (retro 02/11/2026 (b)): encoded .., a broken %, a segment ending in a space or dot, hidden or direction characters are bad; a normal Hebrew path is not',
          linkPathBad('a/%2e%2e/b') && linkPathBad('a/%2E%2E/b') && linkPathBad('a/%E0%A4%A') && linkPathBad('a/..%20/b') && linkPathBad('a/x./b') && linkPathBad('a/x%20/b')
          && linkPathBad('a/b%E2%80%AEfdp.exe') && linkPathBad('a/b%E2%80%8B.pdf') && linkPathBad('a\\b.pdf') && linkPathBad('a/b%0a.pdf') && linkPathBad('../a.pdf')
          && !linkPathBad('Documents/02_%D7%AA%D7%A1%D7%A7%D7%99%D7%A8%D7%99/2026-11-01 report.pdf') && !linkPathBad('a/b c/d.pdf') && !linkPathBad('a/.hidden-not-dotdot/x.pdf'));
      }
      { const { ownerChoseNewMail, chosenNewMail } = await import('./_build/routine-db.mjs');
        check('retro 02/11/2026 (a): "michael chose a new mail" needs a real בצע of Michael in owner_in, not only the words',
          chosenNewMail({ thread_checked: 'michael chose a new mail: 11:33 UTC, בצע' }) && !chosenNewMail({ thread_checked: 'no thread: x' })
          && ownerChoseNewMail([{ text: 'בצע' }]) && ownerChoseNewMail([{ text: 'מה עם זה?' }, { text: 'כן, בצע: מייל חדש' }]) && ownerChoseNewMail([{ title: 'בצע.' }])
          && !ownerChoseNewMail([{ text: '\ud83c\udfa4 \u05d1\u05e6\u05e2', voice: 'true' }]) && !ownerChoseNewMail([]) && !ownerChoseNewMail(null) && !ownerChoseNewMail([{ text: 'לבצע את זה מחר?' }]) && !ownerChoseNewMail([{ text: 'מה המצב' }]));
        const src = (await import('fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const md = src.slice(src.indexOf("body.op === 'mail_draft'"), src.indexOf("body.op === 'mail_draft'") + 2500);
        check('retro 02/11/2026 (a): mail_draft reads owner_in and refuses without his בצע', /chosenNewMail\(body\)/.test(md) && /event_type=eq\.owner_in&channel=in\.\(whatsapp,chat\)/.test(md) && /ownerChoseNewMail\(/.test(md));
      }
      { // 01/11/2026: the weekly check that the branches' controlled forms still exist
        const { formsVerdict } = await import('./_build/routine-db.mjs');
        const { DOMAIN_FORMS } = await import('./_build/_domains.mjs');
        const v = formsVerdict([{ domain: 'a', path: 'x', status: 200 }, { domain: 'b', path: 'y', status: 404 }]);
        check('formsVerdict: a 404 is a missing form, a 200 is found', v.ok && v.found === 1 && v.missing.length === 1 && v.missing[0].path === 'y');
        check('formsVerdict: a Graph failure is "not checked" (ok false), never "all there"', formsVerdict([{ domain: 'a', path: 'x', status: 503 }]).ok === false && formsVerdict([{ domain: 'a', path: 'x', status: 0 }]).unchecked.length === 1);
        check('DOMAIN_FORMS: every branch that has controlled forms lists them (training, iso, height, risk), with no ".." in a path',
          ['training', 'iso', 'height', 'risk'].every((k) => DOMAIN_FORMS.some((f) => f.domain === k)) && DOMAIN_FORMS.every((f) => !f.path.split('/').includes('..')));
        const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const fc = src.slice(src.indexOf("body.op === 'forms_check'"), src.indexOf("body.op === 'resp_check'"));
        check('forms_check takes only op and agent, reads metadata of DOMAIN_FORMS, and answers with formsVerdict', /\['op', 'agent'\]/.test(fc) && /DOMAIN_FORMS\.map/.test(fc) && /formsVerdict\(/.test(fc) && !/:\/content/.test(fc));
        const q = readFileSync(internalPath('project-files/routine-quality.md'), 'utf8');
        check('the quality checker runs forms_check on Sundays', /forms_check/.test(q));
      }
      { // 01/11/2026 (mechanism 2): a Word file the assistant saved keeps the controlled form's marks
        const { docMarks, docMarksError } = await import('./_build/routine-db.mjs');
        const { readZip, entryText } = await import('./_build/_xlsxpatch.mjs');
        { // 02/11/2026 (retro): a zip entry that claims little and inflates to a lot is stopped at the cap
          const zeros = new Uint8Array(6 * 1048576);
          const raw = new Uint8Array(await new Response(new Blob([zeros]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
          let capped = false; try { await entryText({ method: 8, raw, usize: 100 }, 1048576); } catch (x) { capped = /larger than/.test(String(x && x.message)); }
          const small = await entryText({ method: 8, raw: new Uint8Array(await new Response(new Blob([new TextEncoder().encode('abc')]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()), usize: 3 }, 1048576);
          check('the parts of one document share one budget (DOC_TOTAL_MAX), not 20MB each', /let budget = DOC_TOTAL_MAX/.test(readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')));
          check('entryText with a cap stops a bomb that claims a small size, and still reads a small entry', capped && small === 'abc');
        }
        const partsOf = async (f) => { const o = {}; for (const e of readZip(new Uint8Array(readFileSync(new URL('../fixtures/procedures/' + f, import.meta.url))))) if (/^word\/(document|header\d*|footer\d*)\.xml$/.test(e.name)) o[e.name] = await entryText(e); return o; };
        // 25/12/2026: the two files are dummies built in the factory procedures' shape (logo in the header, "\u05e0\u05d5\u05d4\u05dc \u05de\u05e1'" and no NN.NN); the public repo holds no real procedure
        const real = ['\u05e0\u05d5\u05d4\u05dc 08 - \u05d3\u05de\u05d4 \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4 - 01.01.2026.docx', '\u05e0\u05d5\u05d4\u05dc 35 - \u05d3\u05de\u05d4 \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4 - 01.01.2025.docx'];
        let realOk = true;
        for (const f of real) if (docMarksError(docMarks(await partsOf(f), f))) realOk = false;
        check('docMarks: files in the shape of the factory\'s procedures (tests/fixtures/procedures, dummies) pass: logo, and no form number asked of a procedure', realOk);
        const p8 = await partsOf(real[0]);
        const noLogo = Object.fromEntries(Object.entries(p8).map(([k, v]) => [k, v.replace(/<a:blip\b/g, '<a:x').replace(/<v:imagedata\b/g, '<v:x')]));
        check('docMarks: the same file with the logo removed is refused, and the message names the logo', /logo/.test(docMarksError(docMarks(noLogo, real[0])) || ''));
        const hdr = (t) => ({ 'word/header1.xml': '<w:hdr><w:p><a:blip r:embed="x"/></w:p><w:p><w:r><w:t>' + t + '</w:t></w:r></w:p></w:hdr>', 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>x</w:t></w:r></w:p></w:body></w:document>' });
        const form = '\u05d8\u05d5\u05e4\u05e1 08.01 - \u05d4\u05d3\u05e8\u05db\u05d4.docx';
        check('docMarks: a form (name says \u05d8\u05d5\u05e4\u05e1) needs NN.NN and \u05e2\u05de\u05d5\u05d3 in the header; with both it passes',
          /form number/.test(docMarksError(docMarks(hdr('\u05e2\u05de\u05d5\u05d3 1 \u05de\u05ea\u05d5\u05da 1'), form)) || '')
          && /\u05e2\u05de\u05d5\u05d3/.test(docMarksError(docMarks(hdr('\u05d8\u05d5\u05e4\u05e1 08.01'), form)) || '')
          && docMarksError(docMarks(hdr('\u05d8\u05d5\u05e4\u05e1 08.01 \u05e2\u05de\u05d5\u05d3 1 \u05de\u05ea\u05d5\u05da 1'), form)) === null);
        const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const wm = src.slice(src.indexOf("if (body.op === 'wa_me') {"));
        check('wa_me reads a saved .docx and refuses it without the marks (docMarksError after savedFresh)', wm.indexOf('docMarksError(') > wm.indexOf('savedFresh(') && wm.indexOf('docMarksError(') < 25000);
      }
      { // 01/11/2026 (mechanism 1): "saved" is checked in OneDrive, not only in the text
        const { savedNeeded, savedPath, savedFresh, SAVED_FRESH_MS } = await import('./_build/routine-db.mjs');
        const now = Date.parse('2026-11-01T12:00:00Z');
        check('savedNeeded: "\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e0\u05e9\u05de\u05e8" yes; a plain answer no',
          savedNeeded('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e0\u05e9\u05de\u05e8 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4') && !savedNeeded('\u05de\u05d4 \u05e9\u05dc\u05d5\u05de\u05da'));
        check('savedPath: missing or with .. is refused; a pdf under the safety folder passes',
          !!savedPath(undefined).error && !!savedPath('../x.pdf').error && savedPath('11_x/2026/a.pdf').rel === '11_x/2026/a.pdf');
        check('savedFresh: missing, empty or older than an hour is refused; changed now, or a Graph error, passes',
          /no such file/.test(savedFresh(404, null, now) || '') && /empty/.test(savedFresh(200, { size: 0, lastModifiedDateTime: '2026-11-01T11:59:00Z' }, now) || '')
          && /did not change/.test(savedFresh(200, { size: 10, lastModifiedDateTime: new Date(now - SAVED_FRESH_MS - 60000).toISOString() }, now) || '')
          && savedFresh(200, { size: 10, lastModifiedDateTime: '2026-11-01T11:50:00Z' }, now) === null && savedFresh(500, null, now) === null);
        const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const wm = src.slice(src.indexOf("if (body.op === 'wa_me') {"));
        check('wa_me checks savedFresh for the assistant before sending', /routine-wa-assistant[^\n]*savedNeeded/.test(wm.slice(0, 20000)) && wm.indexOf('savedFresh(') > 0 && wm.indexOf('savedFresh(') < 20000);
      }
      { // 01/11/2026 (C70): reply_to that is a draft is refused, a real mail passes, other Graph failures do not block
        const { replyToCheck } = await import('./_build/routine-db.mjs');
        check('replyToCheck: a draft or a missing message is refused; a real mail or a Graph error passes',
          /draft/.test(replyToCheck(200, { isDraft: true }) || '') && /not found/.test(replyToCheck(404, {}) || '')
          && replyToCheck(200, { isDraft: false }) === null && replyToCheck(500, {}) === null && replyToCheck(0, {}) === null);
        const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const md = src.slice(src.indexOf("body.op === 'mail_draft'"));
        check('mail_draft reads reply_to in Graph (isDraft) before writing the draft request',
          md.indexOf('replyToCheck(') > 0 && md.indexOf('replyToCheck(') < md.indexOf('putFile(at.token, OD_ROOT + OD_DRAFT,'));
      }
      { // 13/12/2026 (dev-20261213094621-w1qe): an id retyped with one extra "A" passed (Graph 403, no Mail.Read) and flow 3 failed three times
        const { replyToCheck, forwardRequest, bundleRequest } = await import('./_build/routine-db.mjs');
        const { mailIdShape } = await import('./_build/_mailid.mjs');
        const good = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwDNY6eUSe9PQJ-U8t9dbCM3AAAAAAEMAAA=';
        const extra = good.replace('AAAAAAEMAAA=', 'AAAAAAAEMAAA=');
        check('mailIdShape: a real id and one without its "=" pass; one extra character, or "=" inside, is refused (same rule as reply_to, #3499)',
          mailIdShape(good) === null && mailIdShape(good.slice(0, -1)) === null && /impossible/.test(mailIdShape(extra) || '')
          && !!mailIdShape(good.slice(0, 40) + '=' + good.slice(41)));
        const long = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwDNY6eUSe9PQJ-U8t9dbCM3AAAAAAEPAADNY6eUSe9PQJ-U8t9dbCM3AAivWWvNAAA=';
        const pass3 = [good, good.slice(0, -1), long], fail3 = [extra, long.replace('AAivWWvN', 'AAAivWWvN'), good.slice(0, 40) + '=' + good.slice(41)];
        check('mailIdShape pairs: 3 real ids pass (padded, without "=", 152 chars) and 3 broken fail (one extra A twice, "=" inside)',
          pass3.every((x) => mailIdShape(x) === null) && fail3.every((x) => !!mailIdShape(x)), { pass: pass3.map(mailIdShape), fail: fail3.map(mailIdShape) });
        check('replyToCheck: Graph 400 (malformed id) is refused; 403 (no Mail.Read) still passes', /not a valid/.test(replyToCheck(400, {}) || '') && replyToCheck(403, {}) === null);
        check('forwardRequest and bundleRequest refuse a retyped id', /message_id: /.test(forwardRequest({ message_id: extra, subject: 'xx', to: 'a@b.co.il' }).error || '')
          && /ids: mail 2/.test(bundleRequest({ ids: [good, extra], subjects: ['aa', 'bb'], to: 'a@b.co.il', subject: 'xx' }).error || ''));
        const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        const mr = src.slice(src.indexOf("body.op === 'mail_request'"));
        check('mail_request checks the id shape before writing its file', mr.indexOf('mailIdShape(') > 0 && mr.indexOf('mailIdShape(') < mr.indexOf('putFile('));
      }
      { // 01/11/2026 (Michael: "but you did not attach the quote"): a draft that points to the quote in another mail, with no attach
        const { draftAttachGate } = await import('./_build/routine-db.mjs');
        const said = 'ההצעה המעודכנת נמצאת במייל "אישור הזמנה - SO26Z001584" מ-01/11/2026.';
        check('attach gate: "the quote is in the mail" or "מצורפת" with no attach is refused; with attach it passes; a plain draft passes',
          !!draftAttachGate({ body: said }) && !!draftAttachGate({ body: 'מצורפת הצעת המחיר.' }) && !draftAttachGate({ body: 'מצורפת הצעת המחיר.', attach: ['x/a.pdf'] }) && !draftAttachGate({ body: 'הזמנת הרכש אושרה ונשלחה ב-28/10.' }));
        const w = await call({ op: 'mail_draft', agent: 'routine-wa-assistant', why: 'test only', to: 'a@tapugan.co.il', subject: 's', body: said });
        check('...and mail_draft refuses it (400)', w.status === 400 && /attach/.test(w.json.error), w.json);
      }
      { // 01/11/2026 (Michael: "find a way not to make mistakes"): "the new version is saved" about a file needs checked naming it
        const said = 'הגרסה החדשה של 08.01 כבר נשמרה בתיקייה 11_הדרכות.';
        check('claim gate: a file "saved / new version" with no checked is refused; with the file read it passes; a database row is not touched',
          /read_resource/.test(claimGate(said) || '') && !/read_resource/.test(claimGate(said, 'read_resource: 08.01 אחזקה 02-11-2026.pdf, נוספה עמודת מס זהות') || '')
          && !/read_resource/.test(claimGate('התוקף נשמר במסד: 12/2027.', 'docs row') || ''), claimGate(said));
        const w = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: said });
        check('...and wa_me refuses it (400)', w.status === 400 && /read_resource/.test(w.json.error), w.json);
      }
      check('claim gate: "missing" / "expired" / "waits for you" needs where it was checked (23/10/2026)', !!claimGate('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d2\u05d6 \u05e4\u05d2.') && !!claimGate('\u05de\u05d7\u05db\u05d4 \u05dc\u05da: \u05d4\u05d8\u05d9\u05d5\u05d8\u05d4') && claimGate('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d2\u05d6 \u05e4\u05d2.', 'outlook Sent Items + docs row 12') === null);
      check('claim gate: "I prepared 2 drafts" / "the draft is ready" needs checked naming Drafts; "will appear in Drafts" passes (26/10/2026)',
        !!claimGate('\u05d4\u05db\u05e0\u05ea\u05d9 2 \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea, \u05db\u05dc \u05d0\u05d7\u05ea \u05d1\u05e9\u05e8\u05e9\u05d5\u05e8') && !!claimGate('\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d5\u05db\u05e0\u05d4 \u05dc\u05e9\u05dc\u05d9\u05d7\u05d4') && !!claimGate('\u05d4\u05db\u05e0\u05ea\u05d9 \u05d8\u05d9\u05d5\u05d8\u05d4', 'Sent Items x')
        && claimGate('\u05d4\u05db\u05e0\u05ea\u05d9 2 \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea', 'Drafts \u05d4\u05e0\u05d7\u05d4 13:02') === null && claimGate('\u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05d8\u05d9\u05d5\u05d8\u05d4, \u05ea\u05d5\u05e4\u05d9\u05e2 \u05d1-Drafts \u05ea\u05d5\u05da \u05d3\u05e7\u05d4') === null);
      check('claim gate: words that only contain the letters pass (a meeting, a lack in a sentence about something else)', claimGate('\u05e4\u05d2\u05d9\u05e9\u05d4 \u05de\u05d7\u05e8 \u05d1-10') === null && claimGate('\u05d1\u05d3\u05e7\u05ea\u05d9, \u05d4\u05db\u05dc \u05ea\u05e7\u05d9\u05df') === null);
      check('fact gate (28/10/2026): a price compared with a quote, or "arrived today", needs checked; a message without them passes',
        !!claimGate('\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea 47000: 5,200, \u05d1\u05d4\u05e6\u05e2\u05d4 4,788') && !!claimGate('\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05d1\u05d9\u05d2-\u05d1\u05d2 \u05d5\u05e1\u05dc 1.3 \u05d4\u05d2\u05d9\u05e2\u05d5 \u05d4\u05d9\u05d5\u05dd') && !!claimGate('\u05d4\u05ea\u05e7\u05d1\u05dc\u05d5 \u05d4\u05d9\u05d5\u05dd 5 \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd')
        && claimGate('\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea 47000: 5,200, \u05d1\u05d4\u05e6\u05e2\u05d4 4,788', '\u05d4\u05e6\u05e2\u05ea \u05d2\u05f3\u05d5\u05e8\u05d2\u05f3 \u05e4\u05e8\u05d9\u05d3 2026-09.pdf') === null && claimGate('\u05d4\u05ea\u05e7\u05d1\u05dc\u05d5 \u05d4\u05d9\u05d5\u05dd 5 \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd', 'Mail_20261027144831.pdf p1-5') === null
        && claimGate('\u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea \u05e9\u05dc \u05d2\u05f3\u05d5\u05e8\u05d2\u05f3 \u05e4\u05e8\u05d9\u05d3 \u05ea\u05d5\u05d9\u05e7\u05d4, 5 \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd \u05d1\u05ea\u05d9\u05e7\u05d9\u05d5\u05ea') === null && claimGate('\u05d4\u05d4\u05e6\u05e2\u05d4 \u05de\u05e6\u05d5\u05e8\u05e4\u05ea, \u05d0\u05d9\u05df \u05e9\u05d9\u05e0\u05d5\u05d9 \u05d1\u05de\u05d7\u05d9\u05e8') === null && claimGate('\u05e0\u05d1\u05d3\u05e7 \u05d4\u05d9\u05d5\u05dd \u05d1\u05d1\u05d5\u05e7\u05e8') === null);
      check('claim gate: "I sent the mail" is refused even with checked; a draft found in Drafts is fine', !!claimGate('\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0\u05d9\u05dc', 'Sent Items') && claimGate('\u05d4\u05db\u05e0\u05ea\u05d9 \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05d0\u05d9\u05dc', 'Drafts \u05d2\u05d6 10:02') === null); }
    { // 19/12/2026 (DECISIONS 18/12/2026 "עוזר שמקדם", review gaps 3, 4, 5, 7): "not found" needs a structured checked
      const { claimGate, searchGate, checkedParse, CHECK_SOURCES, NOTFOUND_MIN_SOURCES } = await import('./_build/routine-db.mjs');
      const S3 = { sources: ['od_safety', 'od_archive', 'od_scans'] };
      const said = ['לא מצאתי את התסקיר של המלגזה.', 'התסקיר לא נמצא בתיקייה', 'לא איתרתי אישור כזה', 'הקובץ לא קיים', 'התעודה לא עלתה? לא עלה בחיפוש דבר', 'אין תסקיר למלגזה 4', 'אין במייל שום דבר מיורי', 'בדקתי ולא נמצאו קבצים', 'אין כזה'];
      check('search gate: every "not found" wording is stopped with no checked, and with a free text checked (the old 8 characters)',
        said.every((x) => /not found/.test(claimGate(x) || '')) && said.every((x) => /not found/.test(claimGate(x, 'חיפשתי בכל מקום אפשרי במייל') || '')), said.map((x) => claimGate(x)));
      check('search gate: fewer than ' + NOTFOUND_MIN_SOURCES + ' sources, or a source that is not in the closed list, is refused',
        /at least 3/.test(searchGate(said[0], { sources: ['od_safety', 'db'] }) || '') && /not in the list: google_drive/.test(searchGate(said[0], { sources: ['od_safety', 'db', 'od_archive', 'google_drive'] }) || '')
        && /not in the list/.test(searchGate(said[0], ['od_safety', 'db', 'everywhere']) || '') && CHECK_SOURCES.indexOf('mail_deleted') >= 0 && CHECK_SOURCES.indexOf('od_archive') >= 0);
      check('search gate: three sources from the list pass, as an object, an array, or a string naming the keys',
        searchGate(said[0], S3) === null && claimGate(said[1], ['od_safety', 'od_archive', 'db']) === null && claimGate(said[2], 'od_safety, od_archive, od_scans: קראתי בעין 4 סריקות') === null);
      check('search gate: a mail source needs "since", and "since" after the date of the row (row_d) is refused: the window is by the row, not 14 days',
        /since/.test(searchGate(said[0], { sources: ['mail_inbox', 'mail_sent', 'od_safety'] }) || '')
        && /row is from 2026-07-26/.test(searchGate(said[0], { sources: ['mail_inbox', 'mail_sent', 'od_safety'], since: '2026-12-05', row_d: '2026-07-26' }) || '')
        && searchGate(said[0], { sources: ['mail_inbox', 'mail_sent', 'od_safety'], since: '2026-07-26', row_d: '2026-07-26' }) === null
        && searchGate(said[0], { sources: ['mail_inbox', 'mail_staff', 'od_scans'], since: '2026-07-01' }) === null
        && /row is from/.test(searchGate(said[0], 'mail_inbox mail_deleted od_archive since 2026-12-05 row_d 2026-07-26') || '')
        && searchGate(said[0], 'mail_inbox mail_deleted od_archive since: 2026-07-20, row_d: 2026-07-26') === null);
      check('search gate: words that only look alike pass (no change in price, found, the money wording in brackets, a plan)',
        ['ההצעה מצורפת, אין שינוי במחיר', 'התסקיר נמצא בתיקייה', 'חשבונית 5,200 (לא מצאתי במייל)', 'אין לי שאלות נוספות', 'מצאתי 3 קבצים', 'המסמך קיים בתיק'].every((x) => searchGate(x) === null));
      check('search gate: "moved to the bin / deleted" about a draft needs mail_drafts (or Drafts) in checked; "I asked to move" passes',
        /bin or deleted/.test(claimGate('הטיוטה הועברה לסל') || '') && /bin or deleted/.test(claimGate('5 הטיוטות לשלומי נמחקו', 'draft_trash ok:true x5') || '') && /bin or deleted/.test(searchGate('מחקתי את הטיוטה הישנה') || '')
        && claimGate('הטיוטה הועברה לסל', { sources: ['mail_drafts'], note: 'לא מופיעה 14:10' }) === null && claimGate('5 הטיוטות נמחקו', 'Drafts: אין שם אף אחת 14:10') === null
        && claimGate('ביקשתי להעביר לסל את הטיוטה הישנה') === null && searchGate('חיפשתי גם בפריטים שנמחקו, המייל שם') === null && searchGate('הקובץ הועבר לסל') === null);
      check('checkedParse: a structured checked still feeds the older gates as text (Drafts, 8 characters)',
        checkedParse({ sources: ['mail_drafts', 'db'], since: '2026-07-26' }).text === 'sources: mail_drafts, db; since 2026-07-26' && claimGate('אישור הגז פג.', ['db', 'mail_sent', 'od_safety']) === null && !!claimGate('אישור הגז פג.', []));
      { const { factGate } = await import('./_build/routine-db.mjs');
        const empty = [{}, { sources: [] }, { sources: ['nonsense'] }, { since: '2026-07-01' }, { note: {} }, [], ['nonsense'], '', 'abc', '--------', '\u200b'.repeat(8)];
        const named = [['db'], { sources: ['db'] }, { note: 'docs row 12' }, 'docs row 12'];
        check('claim gate: an empty / unknown "checked" object does not pass missing / arrived today; one known source does (23/12/2026)',
          empty.every((c) => !!claimGate('אישור הגז פג.', c) && !!factGate('הגיעו היום 3 תסקירים', c) && !!claimGate('הגיעו היום 3 תסקירים', c))
          && named.every((c) => claimGate('אישור הגז פג.', c) === null && factGate('הגיעו היום 3 תסקירים', c) === null)); }
      const w1 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'לא מצאתי את התסקיר של המלגזה.', checked: 'בדקתי במייל ובתיקייה' });
      check('wa_me: "לא מצאתי" with a free text checked is refused (400) before anything is sent', w1.status === 400 && /not found/.test(w1.json.error), w1.json);
      const a1 = await call({ op: 'agent_report', agent: 'routine-validity', ok: true, line: 'x', for_michael: 'לא נמצא תסקיר למלגזה 4' });
      const a2 = await call({ op: 'agent_report', agent: 'routine-validity', ok: true, line: 'x', for_michael: 'הטיוטה לספק הועברה לסל' });
      const a3 = await call({ op: 'agent_report', agent: 'routine-validity', ok: true, line: 'x', for_michael: 'לא נמצא תסקיר למלגזה 4', checked: { sources: ['od_safety', 'od_archive', 'od_scans', 'mail_inbox'], since: '2026-07-26', row_d: '2026-07-26' } });
      check('agent_report: for_michael with "not found" or "moved to the bin" passes the same gate (400), and passes with the sources',
        a1.status === 400 && /for_michael: .*not found/.test(a1.json.error) && a2.status === 400 && /bin or deleted/.test(a2.json.error) && a3.status === 200 && a3.json.ok === true, [a1.json, a2.json, a3.json]);
      // 19/12/2026 (persist-agent review gap 18): promise_done reaches Michael like a wa_me, so it takes the same gate
      delete state.promises; delete stateVer.promises;
      const ta = await call({ op: 'promise', agent: 'wa-test', text: 'one file of the four visas', ref: 'task-v', steps: ['collect', 'check pages'] });
      const te = await call({ op: 'promise_done', id: ta.json.id, quiet: true });
      const tm1 = await call({ op: 'promise', agent: 'wa-test', id: ta.json.id, mark: [{ n: 1, seen: '4 folders opened' }, { n: 2, seen: '12 pages' }] });
      const tq = await call({ op: 'promise_done', id: ta.json.id });
      const tc = await call({ op: 'promise_done', id: ta.json.id, quiet: true });
      check('task (01/01/2027): open steps block the close; a finished task closes only quiet (the reply is the assistant\'s own)', ta.json.steps.length === 2 && te.status === 400 && /still open: 1, 2/.test(te.json.error) && tm1.json.ok && tq.status === 400 && /wa_me/.test(tq.json.error) && tc.json.ok, { te: te.json, tq: tq.json, tc: tc.json });
      delete state.promises; delete stateVer.promises;
      const pa = await call({ op: 'promise', agent: 'wa-test', text: 'to look for the inspection report of forklift 4' });
      const pb = await call({ op: 'promise', agent: 'wa-test', text: 'to look for the inspection report of crane 7' });
      const pc = await call({ op: 'promise', agent: 'wa-test', text: 'to look for the inspection report of lift 9' });
      const NF = '\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05ea\u05e1\u05e7\u05d9\u05e8 \u05dc\u05de\u05dc\u05d2\u05d6\u05d4 4';
      const d1 = await call({ op: 'promise_done', id: pa.json.id, note: NF });
      const open1 = JSON.parse(state.promises).find((x) => x.id === pa.json.id).status;
      const d2 = await call({ op: 'promise_done', id: pa.json.id, note: NF, checked: { sources: ['od_safety', 'od_archive', 'od_scans'] } });
      const d3 = await call({ op: 'promise_done', id: pb.json.id, note: NF, quiet: true });
      const d4 = await call({ op: 'promise_done', id: pc.json.id, note: '\u05d4\u05d3\u05d5\u05d7 \u05de\u05d5\u05db\u05df \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4' });
      // the reviewer's proven bypass: a hyphen, a maqaf turned into "-", or niqqud between the words passed the gate
      const hy = ['\u05dc\u05d0-\u05e0\u05de\u05e6\u05d0', '\u05dc\u05d0\u05be\u05e0\u05de\u05e6\u05d0', '\u05dc\u05b9\u05d0 \u05e0\u05b4\u05de\u05b0\u05e6\u05b8\u05d0'];
      check('search gate: a hyphen, a maqaf or niqqud inside "not found" does not pass it', hy.every((x) => !!searchGate(x)) && searchGate('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', ['od_safety', 'od_archive', 'db']) === null
        && ['\u05d4\u05d3\u05d5\u05d7 \u05de\u05d5\u05db\u05df \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4', '\u05d4\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d4\u05d5\u05d0 \u05e9\u05dc \u05d9\u05d5\u05e0\u05d9-\u05d9\u05d5\u05dc\u05d9', '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05e0\u05e9\u05de\u05e8\u05d4 \u05d1\u05d9\u05d5\u05de\u05df'].every((x) => searchGate(x) === null), hy.map((x) => searchGate(x)));
      check('promise_done: "not found" in the closing note without checked = 400 and the promise stays open; with the sources, a quiet close and a plain note pass',
        d1.status === 400 && /at least 3/.test(d1.json.error) && open1 === 'open' && d2.status === 200 && d2.json.ok === true && d3.json.ok === true && d4.json.ok === true, [d1.json, open1, d2.json, d3.json, d4.json]); }
    { // 19/12/2026 security review of #3649: hidden characters, a future "since", the *_ask questions, a wait never dropped, linear patterns
      const { claimGate, searchGate, TRASHED_RE, WAIT_UNSEARCHED } = await import('./_build/routine-db.mjs');
      const hid = ['\u05dc\u05d0  \u05de\u05e6\u05d0\u05ea\u05d9 \u05d0\u05ea \u05d4\u05ea\u05e1\u05e7\u05d9\u05e8', '\u05dc\u05d0\u00a0\u05e0\u05de\u05e6\u05d0', '\u05dc\u05d0\u200d \u05e0\u05de\u05e6\u05d0', '\u05dc\u05d0\u200f \u05e0\u05de\u05e6\u05d0', '\u05dc\u05d0\u05be\u05e0\u05de\u05e6\u05d0', '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05d4\u05d5\u05e2\u05d1\u05e8\u05d4\u200d \u05dc\u05e1\u05dc'];
      check('search gate: a double space, NBSP, ZWJ, RLM or a maqaf between the words does not pass it', hid.every((x) => !!searchGate(x)), hid.map((x) => searchGate(x)));
      check('search gate: "since" after today or before 2015 is not a search date', /not a real search date/.test(searchGate('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', { sources: ['mail_inbox', 'od_safety', 'db'], since: '9999-12-31' }, '2026-12-19T08:00:00Z') || '')
        && /not a real search date/.test(searchGate('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', { sources: ['mail_inbox', 'od_safety', 'db'], since: '2001-01-01' }, '2026-12-19T08:00:00Z') || '')
        && searchGate('\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0', { sources: ['mail_inbox', 'od_safety', 'db'], since: '2026-12-01' }, '2026-12-19T08:00:00Z') === null);
      check('claim gate: a *_ask question (server-set askInternal) about a row that says "\u05dc\u05d0 \u05e7\u05d9\u05d9\u05dd" is not a search claim; a plain wa_me still is',
        claimGate('\u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05ea \u05d4\u05de\u05e4\u05d2\u05e2 "\u05de\u05d8\u05e3 \u05dc\u05d0 \u05e7\u05d9\u05d9\u05dd \u05d1\u05e2\u05de\u05d3\u05d4"?', undefined, { ask: true }) === null && !!claimGate('\u05de\u05d8\u05e3 \u05dc\u05d0 \u05e7\u05d9\u05d9\u05dd \u05d1\u05e2\u05de\u05d3\u05d4'));
      const t0 = Date.now(); const big = '\u05d4\u05d5\u05e2\u05d1\u05e8'.repeat(6000); TRASHED_RE.test(big); searchGate(big + ' \u05d8\u05d9\u05d5\u05d8\u05d4'); const dt = Date.now() - t0;
      check('search gate: 36K characters of repeated words take well under a second (was 13.7 s)', dt < 1000, dt);
      const wr = await call({ op: 'agent_report', agent: 'routine-validity', ok: true, line: '\u05e0\u05d1\u05d3\u05e7. \u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc: \u05ea\u05e1\u05e7\u05d9\u05e8 \u05de\u05dc\u05d2\u05d6\u05d4 4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4' });
      check('agent_report: a wait for Michael that says "not found" without checked still reaches him, marked as not searched everywhere, and the agent gets a warn',
        wr.status === 200 && wr.json.ok === true && String(wr.json.entry.for_michael || '').indexOf(WAIT_UNSEARCHED) === 0 && /\u05ea\u05e1\u05e7\u05d9\u05e8 \u05de\u05dc\u05d2\u05d6\u05d4 4/.test(wr.json.entry.for_michael) && /not searched in every source/.test(wr.json.warn || ''), wr.json); }
    // wa_file (22/10/2026): the paths follow draftAttach; nothing is read or sent before they pass
    { const before = calls.length;
      check('wa_file: a path out of the safety folder, a .exe, or too many: 400', (await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['../x.pdf'] })).status === 400
        && (await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/b.exe'] })).status === 400
        && (await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/1.pdf', 'a/2.pdf', 'a/3.pdf', 'a/4.pdf', 'a/5.pdf', 'a/6.pdf'] })).status === 400);
      const { draftRequest } = await import('./_build/routine-db.mjs');
      check('draftAttach img: mail_draft takes .jpg/.jpeg/.png as they are, the other ops do not (08/12/2026, dev-20261208133621-p63v)',
        !draftAttach(['a/logo.png'], false, true).error && !draftAttach(['a/b.JPG', 'a/c.jpeg', 'a/d.pdf'], false, true).error
        && !!draftAttach(['a/logo.png']).error && !!draftAttach(['a/logo.png'], true).error && !!draftAttach(['a/x.gif'], false, true).error
        && !!draftAttach(['../logo.png'], false, true).error && !!draftAttach(['10_x/a (\u05de\u05e4\u05ea\u05d7).png'], false, true).error
        && !draftRequest({ to: 'a@tapugan.co.il', subject: 's', body: 'b', attach: ['a/logo.png'] }).error
        && JSON.parse(draftRequest({ to: 'a@tapugan.co.il', subject: 's', body: 'b', attach: ['a/logo.png'] }).file).attachments[0].name === 'logo.png');
      const { mailHtml, commentHtml } = await import('./_build/routine-db.mjs');
      {
        // 20/12/2026 (dev-20261220044550-vcgv): addresses in a draft as clickable links.
        const a = mailHtml('\u05e7\u05d5\u05e8\u05e1: https://campus.gov.il/course/excel-101.\n\u05e2\u05d5\u05d3 www.campus.gov.il, (https://a.b/c?x=1&y=2)');
        const b = mailHtml('<b>x</b> https://a.b/x\u05e9\u05dc\u05d5\u05dd https://e.f/<script> javascript:alert(1) ftp://x.y http:// https://g.h/p(1)');
        check('mailHtml: http(s) and www. become <a href>, the trailing dot, comma and bracket stay out, & as &amp; in the href, lines as <br> (20/12/2026, dev-20261220044550-vcgv)',
          a.indexOf('<a href="https://campus.gov.il/course/excel-101">https://campus.gov.il/course/excel-101</a>.<br>') > 0
          && a.indexOf('<a href="https://www.campus.gov.il">www.campus.gov.il</a>,') > 0
          && a.indexOf('(<a href="https://a.b/c?x=1&amp;y=2">https://a.b/c?x=1&amp;y=2</a>)') > 0, a);
        check('mailHtml: tags stay escaped, a Hebrew word glued to an address stays out, an address stops before an escaped <, only http(s) links, a bare scheme is no link, balanced () kept',
          b.indexOf('&lt;b&gt;x&lt;/b&gt;') === 0 && b.indexOf('<a href="https://a.b/x">https://a.b/x</a>\u05e9') > 0
          && b.indexOf('<a href="https://e.f/">https://e.f/</a>&lt;script&gt;') > 0 && (b.match(/<a /g) || []).length === 3
          && b.indexOf('href="javascript') < 0 && b.indexOf('href="ftp') < 0 && b.indexOf('<a href="https://g.h/p(1)">') > 0 && !/<script/.test(b), b);
        const d = draftRequest({ to: 'a@tapugan.co.il', subject: 's', body: 'https://campus.gov.il/x' });
        check('draftRequest and commentHtml: the html of a draft and of a forward comment has the link, the plain body stays plain',
          !d.error && /<a href="https:\/\/campus\.gov\.il\/x">/.test(JSON.parse(d.file).html) && JSON.parse(d.file).body === 'https://campus.gov.il/x'
          && /<a href="https:\/\/a\.b">/.test(commentHtml('see https://a.b')), d);
      }
      check('draftAttach: a mail draft refuses .doc/.xls, wa_file (old) takes them (01/11/2026)', !!draftAttach(['a/b.doc']).error && !!draftAttach(['a/b.xls']).error
        && !draftAttach(['a/b.doc'], true).error && !draftAttach(['a/b.xls'], true).error && !!draftAttach(['a/b.exe'], true).error && !!draftAttach(['../b.doc'], true).error);
      check('wa_file: an unknown field (a recipient) is refused', (await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/b.pdf'], to: '972500000000' })).status === 400);
      check('wa_file: nothing fetched for a refused call', calls.length === before, calls.slice(before)); }
    { // 02/11/2026 (retro 22/10/2026 (b)): the size is read from the item before the content, and over DOC_MAX nothing is read
      const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const i = src.indexOf("if (body.op === 'wa_file')"), seg = src.slice(i, i + 4000);
      const meta = seg.indexOf("?select=size,file'"), content = seg.indexOf(":/content'");
      check('wa_file: the size comes from the item before the content is read, and big = no read', i > 0 && meta > 0 && content > meta && /Number\(mj\.size\) <= DOC_MAX/.test(seg) && /m\.ok && !big \? await fetch/.test(seg)); }
    { // retro 02/11/2026 (b): the same order run through the handler, not only read in its source
      const real = globalThis.fetch, seen = [], links = [];
      let size = 20 * 1024 * 1024;
      globalThis.fetch = async (u, o) => {
        const url = String(u);
        if (url.includes('/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]), { status: 200 });
        if (url.startsWith('https://graph.microsoft.com/') && url.includes('/drive/root:/')) {
          seen.push(url.includes(':/content') ? 'content' : 'meta');
          if (url.includes(':/content')) return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
          return new Response(JSON.stringify({ size, file: {} }), { status: 200 });
        }
        if (url.startsWith('https://graph.facebook.com/')) { seen.push('send'); return new Response(JSON.stringify({ id: 'm1', messages: [{ id: 'w1' }] }), { status: 200 }); }
        if (url.includes('/rest/v1/item_links')) { links.push(JSON.parse(o.body)); return new Response('[]', { status: 201 }); }
        return real(u, o);
      };
      try {
        const E = { ...ENV, META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
        const r1 = await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/big.pdf'] }, 'k-123', 'POST', E);
        const bigSeen = seen.splice(0);
        check('wa_file (run): a file over DOC_MAX is refused after the size read, its content never read and nothing sent',
          r1.json.sent && r1.json.sent[0].error === 'size' && bigSeen.join() === 'meta', { j: r1.json, bigSeen });
        size = 1000;
        await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/small.pdf'] }, 'k-123', 'POST', E);
        check('wa_file (run): a small file: the size first, then the content', seen[0] === 'meta' && seen[1] === 'content', seen);
        // 11/11/2026 retro: the link went to paths[0] as written, also when only another file went out
        size = 20 * 1024 * 1024; links.length = 0;
        const fe = globalThis.fetch;
        globalThis.fetch = async (u, o) => { if (String(u).includes('server_state?key=eq.wa_owner_in_at')) return new Response(JSON.stringify([{ value: new Date().toISOString() }]), { status: 200 }); if (String(u).includes('/drive/root:/') && String(u).includes('small') && !String(u).includes(':/content')) return new Response(JSON.stringify({ size: 1000, file: {} }), { status: 200 }); return fe(u, o); };
        const r3 = await call({ op: 'wa_file', agent: 'routine-wa-assistant', paths: ['a/big.pdf', '/a//small.pdf'], item: { table: 'docs', id: 'd1' } }, 'k-123', 'POST', E);
        globalThis.fetch = fe;
        const lr = links.flat();
        check('wa_file (run): the item link is to the file that went out, its path cleaned, not to paths[0] that was refused',
          r3.json.sent && r3.json.sent[0].ok === false && r3.json.sent[1].ok === true && lr.length === 1 && lr[0].ref === 'a/small.pdf', { j: r3.json, lr });
      } finally { globalThis.fetch = real; }
    }
    { const { workerJobAdd, workerJobDone, workerFireText, WORKERS, WORKER_FIRE_HEAD } = await import('./_build/routine-db.mjs');
      const now = '2026-10-21T16:00:00.000Z', task = '\u05dc\u05d1\u05d3\u05d5\u05e7 \u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8 \u05de\u05d0\u05dc\u05e2\u05d3';
      const a = workerJobAdd('[]', { agent: 'routine-wa-assistant', worker: WORKERS[2], task }, now);
      check('worker_now: a job for a known worker is created', a.created && a.list.length === 1 && a.list[0].status === 'open' && /^job-\d{14}-/.test(a.id), a);
      check('worker_now: the same open task again is the same job', workerJobAdd(JSON.stringify(a.list), { agent: 'routine-wa-assistant', worker: WORKERS[2], task }, now).created !== true);
      // 12/11/2026: a job saved but never fired (the request broke after the write) is fired again by a retry, not by a
      // retry within a minute (a fire still in flight), and never once it has a fired_session
      const later = '2026-10-21T16:02:00.000Z', soon = '2026-10-21T16:00:30.000Z';
      const again = (list, at) => workerJobAdd(JSON.stringify(list), { agent: 'routine-wa-assistant', worker: WORKERS[2], task }, at);
      check('worker_now: same job, no fired_session, 2 minutes later = refire; 30 seconds later = no refire', again(a.list, later).refire === true && !again(a.list, soon).refire && again(a.list, later).created !== true);
      const r1 = again(a.list, later), r1b = again(r1.list, '2026-10-21T16:02:20.000Z');
      check('worker_now: a refire is written (refire_at, refires), so a second retry right after (or at once, on the newer list) does not fire again', r1.refire === true && r1.list[0].refires === 1 && r1.list[0].refire_at === later && r1b.refire !== true);
      let lst = a.list, n = 0; for (let m = 2; m < 12; m += 2) { const x = again(lst, '2026-10-21T16:' + String(m).padStart(2, '0') + ':00.000Z'); if (x.refire) n++; lst = x.list; }
      check('worker_now: at most WORKER_REFIRE_MAX refires when no session ever comes back', n === 3, n);
      check('worker_now: same job that has a fired_session = no refire', !again(a.list.map((x) => Object.assign({}, x, { fired_session: 'session_x' })), later).refire);
      check('worker_now: an unknown worker is refused', !!workerJobAdd('[]', { agent: 'routine-wa-assistant', worker: 'x', task }, now).error);
      const d = workerJobDone(JSON.stringify(a.list), a.id, '\u05e0\u05d1\u05d3\u05e7, \u05d4\u05d4\u05e6\u05e2\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3', now);
      check('worker_done: closes once, with the note; a second close is refused', d.job && d.job.status === 'done' && !!workerJobDone(JSON.stringify(d.list), a.id, '\u05e9\u05d5\u05d1 \u05e9\u05d5\u05d1', now).error, d);
      check('worker fire text: the exact head line, then id and worker', workerFireText(a.list[0]).split('\n')[0] === WORKER_FIRE_HEAD && workerFireText(a.list[0]).indexOf('worker: ' + WORKERS[2]) > 0); }
    { const { greetByHour } = await import('./_build/routine-db.mjs');
      const gm = '\u05d1\u05d5\u05e7\u05e8 \u05d8\u05d5\u05d1 \u05d0\u05dc\u05d9\u05e0\u05d4,\n\u05e9\u05dc\u05d5\u05dd';
      check('greeting: good morning kept at 10:30 Israel', greetByHour(gm, Date.parse('2026-10-21T07:30:00Z')) === gm);
      check('greeting: good morning becomes hi at 11:57 Israel', greetByHour(gm, Date.parse('2026-10-21T08:57:00Z')) === '\u05d4\u05d9\u05d9 \u05d0\u05dc\u05d9\u05e0\u05d4,\n\u05e9\u05dc\u05d5\u05dd', greetByHour(gm, Date.parse('2026-10-21T08:57:00Z')));
      // 25/10/2026: the draft to the supply chain manager was made at 10:26 Israel (winter time, UTC+2) and opened with "hi"
      const hi = '\u05d4\u05d9\u05d9 \u05d0\u05dc\u05d9\u05e0\u05d4,\n\u05e9\u05dc\u05d5\u05dd';
      check('greeting: hi becomes good morning at 10:26 Israel, winter time', greetByHour(hi, Date.parse('2026-10-25T08:26:00Z')) === gm, greetByHour(hi, Date.parse('2026-10-25T08:26:00Z')));
      check('greeting: hi kept at 11:05 Israel and at 03:00 Israel', greetByHour(hi, Date.parse('2026-10-25T09:05:00Z')) === hi && greetByHour(hi, Date.parse('2026-10-25T01:00:00Z')) === hi);
      const was = '\u05d4\u05d9\u05d9\u05ea\u05d9 \u05d1\u05de\u05e4\u05e2\u05dc';
      check('greeting: a word that starts like hi is not touched', greetByHour(was, Date.parse('2026-10-25T07:00:00Z')) === was); }
    const { DEV_TRIGGER, DEV_FIRE_HEAD } = await import('./_build/routine-db.mjs');
    state.dev_inbox = '[]'; const f0 = fires.length;
    let r = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'בלי טוקן לא מפעילים כלום' });
    check('dev fire: no DEV_FIRE_TOKEN, no fire', r.json.ok && fires.length === f0 && r.json.fired === null, r.json);
    const E = Object.assign({}, ENV, { DEV_FIRE_TOKEN: 'dt' });
    r = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'בקשה חדשה עם טוקן: לבנות משהו' }, 'k-123', 'POST', E);
    const last = fires[fires.length - 1];
    check('dev fire: a new request fires the dev Routine with its id and text, the server line first', fires.length === f0 + 1 && last.url.indexOf(DEV_TRIGGER) > 0 && last.auth === 'Bearer dt' && last.body.text.split('\n')[0] === DEV_FIRE_HEAD && last.body.text.indexOf('id: ' + r.json.id) >= 0 && last.body.text.indexOf('לבנות משהו') > 0, last);
    check('dev fire: the session is kept on the request (the postman skips it)', JSON.parse(state.dev_inbox).find((x) => x.id === r.json.id).fired_session === r.json.fired.session && !!r.json.fired.session, state.dev_inbox);
    await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'בקשה חדשה עם טוקן: לבנות משהו' }, 'k-123', 'POST', E);
    check('dev fire: the same open request again does not fire twice', fires.length === f0 + 1);
    state.dev_inbox = '[]'; fires.length = f0;
  }
  check('wa_last_out (the assistant\'s last answer, 20/10/2026) is readable, not writable', (await call({ op: 'state_get', keys: ['wa_last_out'] })).json.rows.length === 1 && (await call({ op: 'state_set', key: 'wa_last_out', value: '{}' })).status === 400);
  check('agent_log is readable through state_get, not writable through state_set', (await call({ op: 'state_get', keys: ['agent_log'] })).json.rows.length === 1 && (await call({ op: 'state_set', key: 'agent_log', value: '[]' })).status === 400);

  console.log('\n4g. claim: one session takes an open item (12/10/2026, lesson 10)');
  {
    const A = 'cse_012U83ozxzQjH8BcQ2AvykSf', B = 'session_01OtherSessionAbcdef';
    let c = await call({ op: 'claim', item: 'Status-Lo-Letiyuk', session: A, note: 'skip_seen' });
    check('first claim: mine, stored under session_ (cse_ is the same session), item lower-cased', c.json.ok && c.json.mine && JSON.parse(state[CLAIM_KEY])['status-lo-letiyuk'].session === 'session_012U83ozxzQjH8BcQ2AvykSf', c.json);
    c = await call({ op: 'claim', item: 'status-lo-letiyuk', session: B });
    check('another session: not mine, told who holds it, nothing written', c.json.ok && c.json.mine === false && c.json.holder.session === 'session_012U83ozxzQjH8BcQ2AvykSf' && JSON.parse(state[CLAIM_KEY])['status-lo-letiyuk'].session.startsWith('session_012U'), c.json);
    check('the same session again: still mine', (await call({ op: 'claim', item: 'status-lo-letiyuk', session: 'session_012U83ozxzQjH8BcQ2AvykSf' })).json.mine === true);
    const cl = await call({ op: 'claims' });
    check('claims: the fresh list', cl.json.ok && Object.keys(cl.json.claims).join() === 'status-lo-letiyuk', cl.json);
    check('release by another session: refused (not mine)', (await call({ op: 'claim', item: 'status-lo-letiyuk', session: B, release: true })).json.mine === false && !!JSON.parse(state[CLAIM_KEY])['status-lo-letiyuk']);
    c = await call({ op: 'claim', item: 'status-lo-letiyuk', session: A, release: true });
    check('release by the holder: gone, then the other one can take it', c.json.released && !JSON.parse(state[CLAIM_KEY])['status-lo-letiyuk'] && (await call({ op: 'claim', item: 'status-lo-letiyuk', session: B })).json.mine === true);
    const old = new Date(Date.now() - (CLAIM_HOURS + 1) * 3600e3).toISOString();
    const r = claimApply({ x1: { session: 'session_zzzzzzzzzz', at: old } }, { item: 'x1', session: A }, new Date().toISOString());
    check('a claim older than ' + CLAIM_HOURS + ' hours: expired, taken over', r.ans.mine === true && !!r.map.x1 && r.map.x1.session.startsWith('session_012U'), r);
    check('one key per BACKLOG number: prefix and part suffix dropped', ['backlog-13.21b', 'BACKLOG-13.21', '13.21b', '13.21-modals', '13.21'].every((x) => claimItem(x) === '13.21') && claimItem('c10') === 'c10' && claimItem('status-lo-letiyuk') === 'status-lo-letiyuk' && claimItem('9.31') === '9.31');
    { // 11/11/2026: files on a claim, and the overlap warning (two agents fixed one bug under two names)
      const { claimFiles } = await import('./_build/routine-db.mjs');
      const t = new Date().toISOString();
    { // 12/11/2026 (Michael: "do it: a queue for the tracking file"): status-md, one branch at a time, 20 minutes
      const t0 = '2026-11-12T10:00:00.000Z', S1 = 'session_aaaaaaaaaaaa', S2 = 'session_bbbbbbbbbbbb';
      const q1 = claimApply({}, { item: 'status-md', session: S1, note: 'routine/a' }, t0);
      const same = claimApply(q1.map, { item: 'status-md', session: S1, note: 'routine/a' }, '2026-11-12T10:05:00.000Z');
      const other = claimApply(q1.map, { item: 'status-md', session: S1, note: 'routine/b' }, '2026-11-12T10:05:00.000Z');
      const sess2 = claimApply(q1.map, { item: 'status-md', session: S2, note: 'routine/c' }, '2026-11-12T10:05:00.000Z');
      const late = claimApply(q1.map, { item: 'status-md', session: S2, note: 'routine/c' }, '2026-11-12T10:21:00.000Z');
      const rel = claimApply(q1.map, { item: 'status-md', session: S1, release: true }, '2026-11-12T10:05:00.000Z');
      check('status-md: the same branch renews; another branch of the same session and another session wait', q1.ans.mine && same.ans.mine && other.ans.mine === false && other.ans.holder.note === 'routine/a' && sess2.ans.mine === false);
      check('status-md: free after 20 minutes, and after a release by its holder', late.ans.mine === true && rel.ans.released === true && !rel.map['status-md']); }
      const r1 = claimApply({}, { item: 'retro-valve', session: A, note: 'second valve resets', files: ['functions/api/routine-db.js', 'tests/harness/routine-db-test.mjs'] }, t);
      const r2 = claimApply(r1.map, { item: 'second-gate-fix', session: B, note: 'valve race', files: 'functions/api/routine-db.js,functions/_wa.js' }, t);
      check('claim files: another session on the same file is named in overlap, with its note and only the shared file', r1.ans.mine && !r1.ans.overlap && r2.ans.mine === true && r2.ans.overlap.length === 1 && r2.ans.overlap[0].item === 'retro-valve' && r2.ans.overlap[0].note === 'second valve resets' && r2.ans.overlap[0].files.join() === 'functions/api/routine-db.js', r2.ans);
      const r3 = claimApply(r2.map, { item: 'other-thing', session: A, files: ['functions/api/routine-db.js'] }, t);
      check('claim files: my own other claim on the file is not an overlap, the other session one is', r3.ans.overlap.length === 1 && r3.ans.overlap[0].item === 'second-gate-fix', r3.ans);
      { // 22/11/2026: renewing my own claim must not count the same overlap again (24 rows in 4 hours)
        const r4 = claimApply(r2.map, { item: r2.ans.item, session: B, files: r2.ans.claim.files, note: r2.ans.claim.note }, t);
        check('claim renewal: the same session renewing its claim still sees the overlap but is marked renewed (no new log row)', r4.ans.overlap && r4.ans.renewed === true && !r2.ans.renewed, r4.ans);
      }
      check('claim files: no files = no overlap field, and a claim with no files is never named', !claimApply(r2.map, { item: 'plain', session: A }, t).ans.overlap && !claimApply({ p: { session: B, at: t, note: 'n' } }, { item: 'qq-item', session: A, files: ['a.js'] }, t).ans.overlap);
      check('claim files: an expired claim on the file does not warn', !claimApply({ old1: { session: B, at: new Date(Date.now() - (CLAIM_HOURS + 1) * 3600e3).toISOString(), files: ['a.js'] } }, { item: 'qq-item', session: A, files: ['a.js'] }, t).ans.overlap);
      check('claimFiles: a list or a comma string, ./ dropped, 8 at most; a path with .., a space or a quote is dropped', claimFiles('./a.js, b/c.md').join() === 'a.js,b/c.md' && claimFiles(['../x', 'a b', 'q"r', 'ok.js', 'ok.js']).join() === 'ok.js' && claimFiles(Array.from({ length: 12 }, (_, i) => 'f' + i + '.js')).length === 8 && claimFiles(null).length === 0);
      const live = await call({ op: 'claim', item: 'overlap-live-a', session: A, files: ['x/y.js'] });
      const live2 = await call({ op: 'claim', item: 'overlap-live-b', session: B, files: ['x/y.js'] });
      check('claim files through the op: stored, and the second session is warned', live.json.mine && JSON.parse(state[CLAIM_KEY])['overlap-live-a'].files.join() === 'x/y.js' && live2.json.mine === true && live2.json.overlap[0].item === 'overlap-live-a', live2.json);
      const ovRow = calls.filter((c) => c.method === 'POST' && /notifications_log/.test(c.url)).map((c) => JSON.parse(c.body)[0]).filter((r) => r.event_type === 'claim_overlap').pop();
      check('claim overlap is logged once (claim_overlap, channel claims, the two items and the shared file), and a plain claim logs nothing', ovRow && ovRow.channel === 'claims' && ovRow.payload.item === 'overlap-live-b' && ovRow.payload.with.join() === 'overlap-live-a' && ovRow.payload.files.join() === 'x/y.js' && calls.filter((c) => c.method === 'POST' && /notifications_log/.test(c.url) && /claim_/.test(c.body)).length === 1, ovRow);
      await call({ op: 'claim', item: 'overlap-live-a', session: A, release: true });
      const n0 = calls.filter((c) => /claim_dup/.test(c.body || '')).length;
      await call({ op: 'claim', item: 'overlap-live-b', session: B, release: true, dup: true });
      check('a release as a duplicate is logged (claim_dup); a plain release is not', n0 === 0 && calls.filter((c) => /claim_dup/.test(c.body || '')).length === 1);
    }
    check('bad item or session: 400, nothing written', (await call({ op: 'claim', item: 'a b; drop', session: A })).status === 400 && (await call({ op: 'claim', item: 'ok-item', session: 'x' })).status === 400 && claimSession('cse_abcdefgh') === 'session_abcdefgh');
  }

  console.log('\n4c9b. resp_check (01/11/2026, lesson 189): responsible-party wordings the hazard report would not recognise');
  {
    rows = { tour_hazards: [{ id: 'th-1', resp: 'מנהל אחזקה', s: 'פתוח' }, { id: 'th-2', resp: 'צוות מכונאות', s: 'פתוח' }], trustee_reports: [{ id: 'tr-1', resp: 'בטיחות', s: 'פתוח' }, { id: 'tr-2', resp: 'קבלן חוץ', s: 'נסגר' }] };
    const x = await call({ op: 'resp_check', agent: 'routine-quality' });
    check('resp_check: both tables read, only the unknown wordings back, with table and open count', x.json.ok && x.json.checked === 4 && x.json.unknown.map((u) => u.table + ':' + u.value + ':' + u.open).join() === 'tour_hazards:צוות מכונאות:1,trustee_reports:קבלן חוץ:0', x.json);
    const f0 = globalThis.fetch;
    globalThis.fetch = async (u, o) => (/\/rest\/v1\/trustee_reports/.test(String(u)) ? new Response('err', { status: 500 }) : f0(u, o));
    const y = await call({ op: 'resp_check', agent: 'routine-quality' });
    globalThis.fetch = f0;
    check('resp_check: a failed read is an error, never "all recognised"', y.json.ok === false && /trustee_reports/.test(y.json.error), y.json);
    check('resp_check: a field outside the list is refused', (await call({ op: 'resp_check', agent: 'routine-quality', table: 'med' })).status === 400);
    rows = {};
  }
  console.log('\n4c9c. data_gaps (15/11/2026, the weekly data-quality check): rows that are there but incomplete');
  {
    const g = dataGaps([
      { id: 'q1', code: 'FL-1', n: 'מלגזה', d: '2026-08-03', e: '2027-02-03', s: 'כשיר לעבודה', file_url: null },
      { id: 'q2', n: 'עגורן', d: '2026-08-03', e: '2027-02-03', s: 'כשיר לעבודה', file_url: 'https://x/a.pdf' },
      { id: 'q3', n: 'דרגר', d: null, e: '2026-01-01', s: 'לא רלוונטי', file_url: '' },
      { id: 'q4', n: 'מדחס', d: null, e: null, s: 'טעון אימות', file_url: null },
      { id: 'q5', n: 'מיכל', d: null, e: '2026-12-01', s: 'פג תוקף', file_url: '  ' },
    ], [
      { id: 'i1', dt: '2026-11-10T08:00:00+00:00', s: 'פתוח', dy: null },
      { id: 'i2', dt: '2026-11-10T08:00:00+00:00', s: 'פתוח', dy: 0 },
      { id: 'i3', dt: '2026-11-14T08:00:00+00:00', s: 'פתוח', dy: null },
      { id: 'i6', dt: '2026-11-10T08:00:00+00:00', s: 'פתוח', dy: 4 },
      { id: 'i4', dt: '2026-01-10T08:00:00+00:00', s: 'סגור', dy: null },
      { id: 'i5', dt: null, created_at: '2026-11-01T08:00:00Z', s: 'פתוח', dy: null },
    ], '2026-11-15');
    check('data_gaps: equipment with a date and no file, out-of-tracking and dateless rows skipped, nearest expiry first', g.equip.map((x) => x.id).join() === 'q5,q1' && g.equip_n === 2 && g.equip[1].code === 'FL-1', g);
    check('data_gaps: an open accident ' + GAP_INC_DAYS + ' days on with dy null; dy 0 is a gap too (the insert default, 16/11/2026), closed and recent are not, no dt falls back to created_at', g.inc.map((x) => x.id).join() === 'i1,i2,i5' && g.inc[2].dt === '2026-11-01', g.inc);
    { // equipDups (27/11/2026): three groups that must be found, three that must not
      const d = equipDups([
        { id: 'a1', code: 'FL-1', n: 'forklift', e: '2027-01-01' }, { id: 'a2', code: 'fl-1 ', n: 'forklift b', e: '2027-01-01' },
        { id: 'b1', code: 'xl1008-e95', n: 'מז"ח 106520', e: '2026-11-26' }, { id: 'b2', code: 'fa-mazah-106520', n: 'מז"ח מספר 106520', e: '2026-11-26' },
        { id: 'c1', n: 'hoist A', report_number: '184595/226', e: '2027-05-01' }, { id: 'c2', n: 'hoist B', report_number: '184595/226', e: '2026-05-01' },
        { id: 'd1', n: 'hoist C', report_number: 'R-9', e: '2027-05-01' }, { id: 'd2', n: 'hoist D', report_number: 'R-9', e: '2027-05-01' },
        { id: 'e1', n: 'boiler', file_url: 'https://x/folder', e: '2027-01-01' }, { id: 'e2', n: 'boiler 2', file_url: 'https://x/folder', e: '2026-01-01' },
        { id: 's1', n: 'compressor', serial_number: 'AB-77', e: '2027-01-01' }, { id: 's2', n: 'air unit', serial_number: 'ab-77 ', e: '2027-01-01' },
        { id: 't1', n: 'boiler SB-3 pressure test', serial_number: 'AB50741', e: '2027-08-30' }, { id: 't2', n: 'boiler efficiency report', serial_number: 'AB50741', e: '2027-06-30' },
        { id: 'f1', code: 'OLD-7', n: 'drager 123456', e: null, s: 'לא רלוונטי' }, { id: 'f2', code: 'OLD-7', n: 'drager 123456 new', e: '2027-01-01' },
      ]);
      const sig = d.map((g) => g.why + ':' + g.rows.map((r) => r.id).join('+')).sort().join(' ');
      check('equipDups: the same code (any case), the same serial in the names or in serial_number, one report with two dates are found; one report with one date, one serial on two inspection kinds with their own dates (SB-3), a folder link and an out-of-tracking twin are not', sig === 'code:a1+a2 report:c1+c2 serial:b1+b2 serial:s1+s2', d);
      const g2 = dataGaps([{ id: 'a1', code: 'X', n: 'a' }, { id: 'a2', code: 'x', n: 'b' }], [], '2026-11-15');
      check('data_gaps carries the duplicate groups (dup, dup_n)', g2.dup_n === 1 && g2.dup[0].why === 'code', g2);
    }
    rows = { equip_inspections: [{ id: 'q1', n: 'מלגזה', d: '2026-08-03', e: '2027-02-03', s: 'כשיר לעבודה', file_url: null }], inc: [] };
    const x = await call({ op: 'data_gaps', agent: 'routine-validity' });
    check('data_gaps op: both tables read, counts and the gap back', x.json.ok && x.json.checked.equip_inspections === 1 && x.json.equip_n === 1 && x.json.inc_n === 0, x.json);
    const f0 = globalThis.fetch;
    globalThis.fetch = async (u, o) => (/\/rest\/v1\/inc\?/.test(String(u)) ? new Response('err', { status: 500 }) : f0(u, o));
    const y = await call({ op: 'data_gaps', agent: 'routine-validity' });
    globalThis.fetch = f0;
    check('data_gaps op: a failed read is an error, never "no gaps"', y.json.ok === false && /inc/.test(y.json.error), y.json);
    check('data_gaps op: a field outside the list is refused', (await call({ op: 'data_gaps', agent: 'routine-validity', table: 'med' })).status === 400);
    { // 25/12/2026 (integration matrix, gap 8; Michael in the questionnaire: "בצע: סגירת 15 הפערים בין המודולים"): a hazardous material with no safety data sheet
      const HZ = [{ id: 'h1', n: 'Nalco 73540', file_url: null }, { id: 'h2', n: 'אמוניה', file_url: 'https://x/sds.pdf' }, { id: 'h3', n: 'חומצה גופרתית', file_url: '  ' }, { id: 'h4', n: 'b'.repeat(200), file_url: '' }, null, { n: 'no id', file_url: null }];
      const g8 = dataGaps([], [], '2026-12-25', HZ);
      check('data_gaps: a material with an empty file_url (null, blank, spaces) is a gap; one with a sheet, a row with no id and a null row are not', g8.hzm_n === 3 && g8.hzm.map((r) => r.id).sort().join() === 'h1,h3,h4' && Object.keys(g8.hzm[0]).join() === 'id,n' && g8.hzm.every((r) => r.n.length <= 80), g8.hzm);
      { const C = (...n) => String.fromCharCode(...n), bad = [0x202e, 0x200f, 0x2066, 0x7, 0x7f, 0x200b].map((n) => C(n));
        const gx = dataGaps([], [], '2026-12-25', [{ id: 'x1', n: 'a' + bad.join('gnp') + 'b', file_url: null }, { id: 'x2', n: 'y'.repeat(79) + C(0xd83d, 0xde00), file_url: null }]).hzm;
        const n1 = gx.find((r) => r.id === 'x1').n, n2 = gx.find((r) => r.id === 'x2').n, last = n2.charCodeAt(n2.length - 1);
        check('data_gaps (security review 25/12/2026): direction and control characters in a material name are left out, and a cut does not split a character', bad.every((c) => n1.indexOf(c) < 0) && /^a gnp.*b$/.test(n1) && !(last >= 0xd800 && last <= 0xdbff) && /^y{79}$/.test(n2), [JSON.stringify(n1), JSON.stringify(n2)]); }
      const g9 = dataGaps([], [], '2026-12-25');
      check('data_gaps: no materials given (equip_folders calls it so): an empty list, not an error', Array.isArray(g9.hzm) && g9.hzm_n === 0 && dataGaps([], [], '2026-12-25', 'x').hzm_n === 0);
      rows = { equip_inspections: [], inc: [], hzm: HZ.slice(0, 2) };
      calls = [];
      const x8 = await call({ op: 'data_gaps', agent: 'routine-wa-assistant' });
      check('data_gaps op: the materials are read (id, name and file only), counted in checked, and the one with no sheet comes back', x8.json.ok && x8.json.checked.hzm === 2 && x8.json.hzm_n === 1 && x8.json.hzm[0].id === 'h1' && x8.json.hzm[0].n === 'Nalco 73540'
        && calls.some((c) => /\/rest\/v1\/hzm\?select=id,n,file_url&limit=5000$/.test(c.url)) && calls.every((c) => c.method === 'GET'), x8.json);
      const f8 = globalThis.fetch;
      globalThis.fetch = async (u, o) => (/\/rest\/v1\/hzm\?/.test(String(u)) ? new Response('err', { status: 500 }) : f8(u, o));
      const y8 = await call({ op: 'data_gaps', agent: 'routine-wa-assistant' });
      globalThis.fetch = f8;
      check('data_gaps op: the materials not read = an error that names hzm, never "all have a sheet"', y8.json.ok === false && /hzm/.test(y8.json.error), y8.json);
    }
    rows = {};
  }
  console.log('\n4c9d. equip_folders (06/12/2026, dev-20261206044516-s3n7): the equipment folder scan in one call');
  {
    const eq = [{ id: 'r1', code: 'TO-23919', n: 'x' }, { id: 'r2', code: null, n: '\u05de\u05dc\u05d2\u05d6\u05d4 FN637226', d: '2026-01-01', file_url: null },
      { id: 'r3', code: 'xl1008-e95', serial_number: '106520', n: 'y', d: '2026-02-01', file_url: null }, { id: 'r4', code: 'AB', n: 'z', s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9' }];
    const m = equipFolderMatch(eq, [{ cat: 'A', name: 'TO-23919 \u05e2\u05d2\u05d5\u05e8\u05df' }, { cat: 'A', name: 'FN637226' }, { cat: 'B', name: '\u05de\u05d6\u05d7 106520' }, { cat: 'B', name: '172-571 \u05de\u05dc\u05d2\u05d6\u05d4' }, { cat: 'B', name: '\u05db\u05dc\u05dc\u05d9' }]);
    check('equip_folders: a folder matches by code, by a number in the name or by serial_number; a folder with no row is listed with its path', m.no_row_n === 2 && m.no_row[0].path === 'B/172-571 \u05de\u05dc\u05d2\u05d6\u05d4' && m.hint.get('r2')[0] === 'A/FN637226' && m.hint.get('r3')[0] === 'B/\u05de\u05d6\u05d7 106520' && m.hint.get('r1').length === 1, m);
    { const m2 = equipFolderMatch([{ id: 'q1', serial_number: '123456', n: 'x' }, { id: 'q2', n: 'x 20262' }], [{ cat: 'A', name: 'sikra 1234' }, { cat: 'A', name: 'doch 2026' }]);
      check('equip_folders: a short number in a folder name (1234, year 2026) is no substring match inside a longer key (retro 06/12/2026)', m2.no_row_n === 2 && m2.hint.size === 0, m2);
      const m3 = equipFolderMatch([{ id: 'q3', code: 'TO-23919', n: 'x' }, { id: 'q4', serial_number: 'SN-0012345', n: 'x' }], [{ cat: 'A', name: '23919 crane' }, { cat: 'A', name: '12345 x' }]);
      const m4 = equipFolderMatch([{ id: 'q5', serial_number: '123456', n: 'x' }, { id: 'q6', serial_number: '9912345', n: 'x' }], [{ cat: 'A', name: '12345 x' }]);
      const m5 = equipFolderMatch([{ id: 'q7', report_number: 'AB12345', n: 'x' }], [{ cat: 'A', name: 'PR12345 doc' }]);
      check('equip_folders: a folder token with its own letter prefix does not match another prefix (security review 07/12/2026)', m5.no_row_n === 1 && m5.hint.size === 0, m5);
      check('equip_folders: a 5-digit folder number is no prefix or suffix of a longer serial (retro 07/12/2026)', m4.no_row_n === 1 && m4.hint.size === 0, m4);
      const m6 = equipFolderMatch([{ id: 'q8', serial_number: '1234', n: 'x' }, { id: 'q9', code: 'AB-5678', n: 'x' }], [{ cat: 'A', name: '12345 crane' }, { cat: 'A', name: 'AB-56789' }]);
      const m7 = equipFolderMatch([{ id: 'q8', serial_number: '1234', n: 'x' }], [{ cat: 'A', name: 'crane 1234 report' }]);
      const m8 = equipFolderMatch([{ id: 'q8', serial_number: '1234', n: 'x' }, { id: 'q9', code: 'AB-1234', n: 'x' }], [{ cat: 'A', name: '2026-1234 crane' }, { cat: 'A', name: 'crane 1234-5' }, { cat: 'A', name: 'AB 1234 77' }, { cat: 'A', name: '1234 25.11.2026' }]);
      check('equip_folders: a key beside a dash or dot is still found (retro 08/12/2026, challenger)', m8.no_row_n === 0 && m8.hint.size === 2, m8);
      check('equip_folders: a 4-digit key is not inside a longer number, and still matches when alone (retro 08/12/2026)', m6.no_row_n === 2 && m6.hint.size === 0 && m7.no_row_n === 0 && m7.hint.size === 1, { m6, m7 });
      check('equip_folders: a real number inside a code or serial still matches its folder (challenger 06/12/2026)', m3.no_row_n === 0 && m3.hint.size === 2, m3); }
    check('equip_folders: a key shorter than 4 characters never matches (code AB inside any name)', !m.hint.has('r4'));
    rows = { equip_inspections: eq };
    let gets = [];
    graph = async (u) => {
      const d = decodeURIComponent(u); gets.push(d);
      const v = /\u05e6\u05d9\u05d5\u05d3:\/children/.test(d) ? [{ name: 'A', folder: {} }, { name: 'B', folder: {} }, { name: 'f.pdf', file: {} }]
        : /\/A:\/children/.test(d) ? [{ name: 'FN637226', folder: {} }] : [{ name: '172-571', folder: {} }, { name: 'x.pdf', file: {} }];
      return new Response(JSON.stringify({ value: v }), { status: 200 });
    };
    const x = await call({ op: 'equip_folders', agent: 'routine-validity' });
    check('equip_folders op: categories then item folders (files left out), GET only, the row without a file gets its folder', x.json.ok && x.json.categories === 2 && x.json.folders_n === 2 && x.json.no_row_n === 1 && gets.length === 3
      && x.json.no_file.find((r) => r.id === 'r2').folders[0] === 'A/FN637226' && x.json.no_file.find((r) => r.id === 'r3').folders.length === 0, { j: x.json, gets });
    graph = async (u) => (/\/B:\/children/.test(decodeURIComponent(u)) ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ value: [{ name: 'A', folder: {} }, { name: 'B', folder: {} }] }), { status: 200 }));
    const y = await call({ op: 'equip_folders', agent: 'routine-validity' });
    graph = async (u) => new Response(JSON.stringify({ value: [{ name: 'A', folder: {} }], '@odata.nextLink': 'https://graph.microsoft.com/next' }), { status: 200 });
    const pp = await call({ op: 'equip_folders', agent: 'routine-validity' });
    check('equip_folders op: a folder list with a next page is named in partial (security review 06/12/2026)', pp.json.ok && pp.json.partial.indexOf('A') >= 0 && pp.json.partial.indexOf('/') >= 0, pp.json);
    check('equip_folders op: a category that failed to read is named in failed, not counted as "no folder without a row"', y.json.ok && y.json.failed.join() === 'B', y.json);
    graph = async () => new Response('{}', { status: 500 });
    const z = await call({ op: 'equip_folders', agent: 'routine-validity' });
    check('equip_folders op: the top folder not read = ok false', z.json.ok === false && /onedrive 500/.test(z.json.error), z.json);
    check('equip_folders op: a field outside the list is refused', (await call({ op: 'equip_folders', agent: 'routine-validity', path: '../' })).status === 400);
    check('equip_folders op: without the key 403', (await call({ op: 'equip_folders', agent: 'routine-validity' }, 'nope')).status === 403);
    check('equip_folders: at most EQUIP_FOLDERS_CATS categories are read (the Worker subrequest limit)', EQUIP_FOLDERS_CATS <= 40);
    rows = {};
  }
  console.log('\n4c9. client_errors (27/10/2026): errors from users\' browsers, grouped, no user name');
  {
    const T = (o) => JSON.stringify(o);
    const g = clientErrors([
      { ts: '2026-10-27T10:00:00Z', title: T({ m: 'x is undefined', f: 'index.html', l: 100, p: 'dash' }) },
      { ts: '2026-10-27T11:00:00Z', title: T({ m: 'x is undefined', f: 'index.html', l: 100, p: 'ncr' }) },
      { ts: '2026-10-27T09:00:00Z', title: T({ m: 'y failed', f: 'index.html', l: 7, p: 'dash' }) },
      { ts: '2026-10-27T09:00:00Z', title: 'not json' },
      { ts: '2026-10-27T09:00:00Z', title: T({ m: '', f: 'a' }) },
    ]);
    check('the same message, file and line once, most frequent first, with its pages and last time', g.length === 2 && g[0].msg === 'x is undefined' && g[0].count === 2 && g[0].pages.join() === 'dash,ncr' && g[0].last === '2026-10-27T11:00:00Z', g);
    check('a row that is not JSON, or has no message, is skipped', g.every((e) => e.msg));
    check('a long message is cut, and nothing but the known fields comes back', clientErrors([{ ts: 't', title: T({ m: 'a'.repeat(900), user: 'someone', l: 1 }) }])[0].msg.length === 200 && !('user' in clientErrors([{ ts: 't', title: T({ m: 'a', user: 'someone' }) }])[0]));
    calls = [];
    const x = await call({ op: 'client_errors', agent: 'routine-quality', since: new Date(Date.now() - 864e5).toISOString() });
    const u = (calls.find((c) => /audit_log/.test(c.url)) || {}).url || '';
    check('the read: audit_log, only client_error rows, only ts and title (no user name)', x.json.ok && /table_name=eq\.client_error/.test(u) && /select=ts,title&/.test(u) && !/user_email/.test(u), u);
    check('since older than 8 days, or a field outside the list: refused', (await call({ op: 'client_errors', agent: 'a-b', since: '2026-01-01T00:00:00Z' })).status === 400 && (await call({ op: 'client_errors', agent: 'a-b', since: new Date().toISOString(), table: 'med' })).status === 400);
  }

  console.log('\n4c2. task_add: one open task per expiry row (01/11/2026)');
  {
    rows = { equip_inspections: [{ id: 'q9', e: '2025-06-26' }], tasks: [] };
    delete state.task_add_day;
    const tb = { op: 'task_add', agent: 'routine-validity', why: 'בדיקה מתוכננת בינואר', source_table: 'equip_inspections', source_id: 'q9', title: 'נצילות TO-23919: לתאם בדיקה', due: '2027-01-15' };
    let x = await call({ ...tb, source_id: 'nope' });
    check('task_add: a row that does not exist: refused, nothing written', !x.json.ok && /not found/.test(x.json.error) && !rows.tasks.length, x.json);
    x = await call(tb);
    check('task_add: written, open, linked to the row, the day counter at 1', x.json.ok && x.json.added && rows.tasks.length === 1 && rows.tasks[0].source_id === 'q9' && rows.tasks[0].status === 'פתוח' && /:1$/.test(state.task_add_day), { j: x.json, t: rows.tasks, st: state.task_add_day });
    x = await call(tb);
    check('task_add: the same row again: not a second task, names the open one', x.json.ok && !x.json.added && x.json.exists === rows.tasks[0].id && rows.tasks.length === 1, x.json);
    rows.equip_inspections.push({ id: 'q10', e: '2026-08-25' });
    state.task_add_day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) + ':10';
    x = await call({ ...tb, source_id: 'q10' });
    check('task_add: the eleventh of the day: refused', !x.json.ok && /max 10/.test(x.json.error) && rows.tasks.length === 1, x.json);
    // 15/11/2026 (ideas-lab 12): a task counted by another run between our read and our write is kept in the count
    { const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
      state.task_add_day = today + ':3'; stateVer.task_add_day = 'v-ta0';
      let hit = 0; const racer = (k) => { if (k !== 'task_add_day') { raceOnce = racer; return; } hit++; state[k] = today + ':4'; stateVer[k] = 'v-ta-other'; };
      raceOnce = racer;
      x = await call({ ...tb, source_id: 'q10' });
      raceOnce = null;
      check('cas: task_add counts on top of a task counted in between (5, not 4)', x.json.ok && x.json.added && hit === 1 && state.task_add_day === today + ':5', { j: x.json, st: state.task_add_day, hit });
      delete stateVer.task_add_day; }
    delete state.task_add_day;
    { // 25/12/2026 (integration matrix, gap 6; Michael in the questionnaire: "בצע: סגירת 15 הפערים בין המודולים"): a task on a training,
      // a contractor, a near miss, an audit, a law or a hazardous material. The row must exist; several tasks on one row, the same title is the duplicate.
      const { TASK_BY_TITLE } = await import('./_build/routine-db.mjs');
      const NEW6 = ['tr', 'ctr', 'near_miss', 'auds', 'leg', 'hzm'];
      const nb = { op: 'task_add', agent: 'routine-wa-assistant', why: 'ממצא מהמבדק הפנימי', title: 'לעדכן את נוהל הנעילה והתיוג', due: '2027-01-15' };
      check('task_add: the six new sources pass the check, open and with no assignee', NEW6.every((t) => { const r = taskAddCheck({ ...nb, source_table: t, source_id: 'x-1' }, '2026-12-25'); return r.row && r.row.source_table === t && r.row.source_id === 'x-1' && r.row.assignee === null && r.row.status === 'פתוח'; }));
      check('task_add: the list is these ten and no other', Object.keys(TASK_SOURCES).sort().join() === 'auds,committee,ctr,docs,equip_inspections,hzm,inc,leg,near_miss,tr' && NEW6.every((t) => TASK_BY_TITLE[t] === 1));
      check('task_add: a table not in the list stays refused (private, empty on purpose, or not a table)', ['trustee_reports', 'ncr', 'ncr_ai', 'emp', 'med', 'hearing_tests', 'tour_hazards', 'tasks', 'ppe', 'server_state', 'audit_log', 'constructor', '__proto__', 'toString', '', 'TR', 'tr ', 'tr,ctr'].every((t) => /source_table/.test(taskAddCheck({ ...nb, source_table: t, source_id: 'x-1' }, '2026-12-25').error || '')));
      check('task_add on a new source: a source_id with a filter in it, an empty one, null: refused', ['x-1&select=*', 'a,b', '', null, 'x 1', 'a(b)'].every((id) => /bad source_id/.test(taskAddCheck({ ...nb, source_table: 'tr', source_id: id }, '2026-12-25').error || '')));
      check('task_add on a new source: a due that is not a day refused, a missing or null one is no due', !!taskAddCheck({ ...nb, source_table: 'leg', source_id: 'leg-1', due: '15/01/2027' }, '2026-12-25').error && !!taskAddCheck({ ...nb, source_table: 'leg', source_id: 'leg-1', due: '' }, '2026-12-25').error
        && taskAddCheck({ ...nb, source_table: 'leg', source_id: 'leg-1', due: null }, '2026-12-25').row.due === null && taskAddCheck({ ...nb, source_table: 'leg', source_id: 'leg-1', due: undefined }, '2026-12-25').row.due === null);
      rows = { near_miss: [{ id: 'nm-1' }], leg: [{ id: 'leg-1' }], auds: [{ id: 'au-1' }], hzm: [{ id: 'hz-1' }], tr: [{ id: 'tr-1', w: 'דוד כהן' }], ctr: [{ id: 'ctr-1' }], tasks: [] };
      const due = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
      const hb = { ...nb, due };
      for (const t of NEW6) {
        const before = rows.tasks.length;
        const z = await call({ ...hb, source_table: t, source_id: 'nope' });
        if (!(!z.json.ok && /source row not found/.test(z.json.error) && rows.tasks.length === before)) check('task_add on ' + t + ': a row that is not there: refused, nothing written', false, z.json);
      }
      check('task_add on each new source: a row that is not there writes nothing', rows.tasks.length === 0);
      calls = [];
      let z = await call({ ...hb, source_table: 'near_miss', source_id: 'nm-1' });
      check('task_add on a near miss: written and linked to the row; the source is read by id only', z.json.ok && z.json.added && rows.tasks.length === 1 && rows.tasks[0].source_table === 'near_miss' && rows.tasks[0].source_id === 'nm-1' && rows.tasks[0].assignee === null && calls.some((c) => /\/rest\/v1\/near_miss\?select=id&id=eq\.nm-1$/.test(c.url)), z.json);
      z = await call({ ...hb, source_table: 'near_miss', source_id: 'nm-1', title: 'להתקין מגן על הכבל החשוף' });
      check('task_add on a near miss: a second action on the same row is a second task', z.json.ok && z.json.added && rows.tasks.length === 2, z.json);
      z = await call({ ...hb, source_table: 'near_miss', source_id: 'nm-1' });
      check('task_add on a near miss: the same title again is the duplicate, names the open one', z.json.ok && z.json.added === false && z.json.exists === rows.tasks[0].id && rows.tasks.length === 2, z.json);
      let n = 2;
      for (const t of ['leg', 'auds', 'hzm', 'tr', 'ctr']) { z = await call({ ...hb, source_table: t, source_id: rows[t][0].id }); n += z.json.ok && z.json.added ? 1 : 0; }
      check('task_add on a law, an audit, a material, a training and a contractor: one task each', n === 7 && rows.tasks.length === 7 && rows.tasks.slice(2).map((r) => r.source_table).join() === 'leg,auds,hzm,tr,ctr', rows.tasks.map((r) => r.source_table));
      check('task_add on a training: the task row carries no worker name of its own', JSON.stringify(rows.tasks).indexOf('דוד') < 0);
      delete state.task_add_day;
    }
  }

  console.log('\n4d. expiry_set: one row, after a document was read, with the reason in the note');
  {
    const U = FILE_URL_PREFIX + 'Documents/x.pdf';
    rows = { docs: [{ id: 'd1', e: '2026-05-01', nt: 'old note', file_url: null, s: '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3' }, { id: 'd2', e: null, nt: null, file_url: null, s: null }],
      equip_inspections: [{ id: 'q1', e: '2026-12-01', notes: null, file_url: null, d: '2025-12-01' }] };
    const base = { op: 'expiry_set', table: 'docs', id: 'd1', agent: 'routine-mail-filing', why: '\u05d3\u05d5\u05d7 \u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05e0\u05ea\u05d9' };
    let x = await call({ ...base, e: '2027-05-01' });
    check('later e without doc: refused, row untouched', x.status === 400 && /doc required/.test(x.json.error) && rows.docs[0].e === '2026-05-01', x.json);
    calls = [];
    x = await call({ ...base, e: '2027-05-01', doc: 'report.pdf', file_url: U, s: '\u05d1\u05ea\u05d5\u05e7\u05e3' });
    check('later e with doc: written, one PATCH by id', x.json.ok && x.json.changed && rows.docs[0].e === '2027-05-01' && rows.docs[0].file_url === U && calls.filter((c) => c.method === 'PATCH').length === 1 && calls.some((c) => c.method === 'PATCH' && /docs\?id=eq\.d1&e=eq\.2026-05-01&/.test(c.url)), x.json);
    check('the note keeps the old one and adds old -> new, why and the document', /^old note \| \d\d\/\d\d\/\d{4} Claude \(routine-mail-filing\): /.test(rows.docs[0].nt) && rows.docs[0].nt.indexOf('01/05/2026 -> 01/05/2027') > 0 && rows.docs[0].nt.indexOf('report.pdf') > 0, rows.docs[0].nt);
    { // 24/12/2026: a newer date saved between the read and the write is not overwritten
      const keep = { ...rows.docs[0] };
      raceRow = (row) => { row.e = '2028-05-01'; };
      const z = await call({ ...base, e: '2027-08-01', doc: 'old.pdf' });
      check('expiry_set: a newer e saved in between stays: nothing written, read again', !z.json.ok && /changed meanwhile, read again/.test(z.json.error) && rows.docs[0].e === '2028-05-01' && rows.docs[0].nt === keep.nt, z.json);
      rows.docs[0] = { ...keep };
      raceRow = (row) => { row.nt += ' | from the app'; };
      const z2 = await call({ ...base, e: '2027-08-01', doc: 'old.pdf' });
      check('expiry_set: a note line saved in between stays', !z2.json.ok && rows.docs[0].nt === keep.nt + ' | from the app' && rows.docs[0].e === keep.e, z2.json);
      const long = '\u05d0'.repeat(900) + ' 100%_a\\b';
      rows.docs[0] = { ...keep, nt: long };
      calls = [];
      const z3 = await call({ ...base, e: '2027-08-01', doc: 'old.pdf' });
      const pu = (calls.find((c) => c.method === 'PATCH') || {}).url || '';
      check('expiry_set: a long note still writes, with a short address', z3.json.ok && rows.docs[0].nt.startsWith(long + ' | ') && /&nt=like\./.test(pu) && pu.length < 4000, { j: z3.json, n: pu.length });
      rows.docs[0] = { ...keep, nt: long };
      raceRow = (row) => { row.nt += ' | from the app'; };
      const z4 = await call({ ...base, e: '2027-08-01', doc: 'old.pdf' });
      check('expiry_set: a line added to a long note in between stays', !z4.json.ok && rows.docs[0].nt === long + ' | from the app', z4.json);
      rows.docs[0] = keep; }
    x = await call({ ...base, e: '2027-01-01' });
    check('earlier e: allowed without doc (careful)', x.json.ok && rows.docs[0].e === '2027-01-01', x.json);
    calls = [];
    x = await call({ ...base, e: '2027-01-01' });
    check('same value: ok, nothing written', x.json.ok && x.json.changed === false && !calls.some((c) => c.method === 'PATCH'), x.json);
    check('no e yet: a first e needs doc', (await call({ ...base, id: 'd2', e: '2027-01-01' })).status === 400);
    check('why missing: refused', (await call({ ...base, why: '', e: '2026-01-01' })).status === 400);
    check('file_url with spaces (plain OneDrive path): written', (await call({ ...base, file_url: 'https://tapugancoil-my.sharepoint.com/personal/sviva_tapugan_co_il/Documents/a b/c d.pdf' })).json.ok === true);
    check('file_url with a newline: refused', (await call({ ...base, file_url: 'https://tapugancoil-my.sharepoint.com/personal/sviva_tapugan_co_il/a\nb.pdf' })).status === 400);
    check('file_url outside the OneDrive: refused', (await call({ ...base, file_url: 'https://evil.example/x.pdf' })).status === 400);
    check('s not in the list: refused', (await call({ ...base, s: 'x' })).status === 400);
    check('a field outside the list (n): refused', (await call({ ...base, n: 'renamed', e: '2026-01-01' })).status === 400 && rows.docs[0].e === '2027-01-01');
    check('bad date / 30 years ahead: refused', (await call({ ...base, e: '2027-02-30', doc: 'r' })).status === 400 && (await call({ ...base, e: '2056-01-01', doc: 'r' })).status === 400);
    check('another table (tasks): refused', (await call({ ...base, table: 'tasks', e: '2026-01-01' })).status === 400);
    check('id with a filter in it: refused', (await call({ ...base, id: 'd1&e=gte.2000-01-01', e: '2026-01-01' })).status === 400);
    x = await call({ ...base, id: 'nope', e: '2026-01-01' });
    check('unknown id: ok false, row not found', !x.json.ok && /not found/.test(x.json.error), x.json);
    const linkFrom = calls.length;
    x = await call({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'routine-validity', why: 'tasqir 2026', doc: 't.pdf', e: '2027-06-01', d: '2026-06-01' });
    { // 11/11/2026: the server writes the item link itself (autoLinkRow)
      const lw = calls.slice(linkFrom).find((c) => /item_links\?on_conflict=/.test(c.url));
      check('expiry_set: a changed row writes its report link (ignore-duplicates), and the answer says linked', x.json.changed === true && x.json.linked === true && lw && lw.method === 'POST'
        && JSON.parse(lw.body)[0].rel === 'report' && JSON.parse(lw.body)[0].ref === 't.pdf' && JSON.parse(lw.body)[0].item_id === 'q1', { j: x.json, lw });
    }
    check('equip_inspections: e and d, note in notes', x.json.ok && rows.equip_inspections[0].e === '2027-06-01' && rows.equip_inspections[0].d === '2026-06-01' && /routine-validity/.test(rows.equip_inspections[0].notes), x.json);
    { // 27/10/2026 (dev request): the new report's number goes with the new e
      rows.equip_inspections[0].report_number = '182666/226';
      const rq = { op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'routine-wa-assistant', why: 'new report filed' };
      check('report_number without a document: refused', (await call({ ...rq, report_number: '185998/226' })).status === 400 && rows.equip_inspections[0].report_number === '182666/226');
      check('report_number in another format, or on docs: refused', (await call({ ...rq, doc: 'r.pdf', report_number: '185998' })).status === 400 && (await call({ ...rq, doc: 'r.pdf', report_number: ['185998/226'] })).status === 400 && (await call({ ...base, doc: 'r.pdf', report_number: '185998/226' })).status === 400);
      const z = await call({ ...rq, doc: 'r.pdf', report_number: '185998/226' });
      check('report_number with a document: written, the note has old -> new', z.json.ok && z.json.changed && rows.equip_inspections[0].report_number === '185998/226' && rows.equip_inspections[0].notes.indexOf('182666/226 -> 185998/226') > 0, z.json);
      check('report_number: the old number becomes previous_report_number (28/10/2026)', rows.equip_inspections[0].previous_report_number === '182666/226', rows.equip_inspections[0]);
      rows.equip_inspections.push({ id: 'q2', e: null, notes: null, file_url: null, d: null, report_number: '185999/226' });
      const dup = await call({ ...rq, doc: 'r.pdf', report_number: '185999/226' });
      check('report_number already on another row: refused, nothing written', !dup.json.ok && /already on q2/.test(dup.json.error) && rows.equip_inspections[0].report_number === '185998/226', dup.json);
      const m6 = await call({ ...rq, doc: 'r.pdf', report_number: '11305/254965' });
      check('report_number with 6 digits after the slash (Magen Engineering, 17/12/2026): written', m6.json.ok && rows.equip_inspections[0].report_number === '11305/254965' && rows.equip_inspections[0].previous_report_number === '185998/226', m6.json);
      const m7 = await call({ ...rq, doc: 'r.pdf', report_number: '20848-26-2398' });
      check('report_number with dashes (Moallem Engineers, 21/12/2026): written in expiry_set too', m7.json.ok && rows.equip_inspections[0].report_number === '20848-26-2398' && rows.equip_inspections[0].previous_report_number === '11305/254965', m7.json);
      rows.equip_inspections.pop();
    }
    { // 27/10/2026 (Michael: "do 1 and 2"): every report field equip_add writes, expiry_set can update on an existing row.
      // The sibling gap twice: report_number (dev request 27/10/2026), then inspector. Identity fields stay out by design.
      const src = readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const m = /export function equipAddRow[\s\S]*?\[((?:'[a-z_]+',?\s*)+)\]\.some\(\(k\) => b\[k\] !== undefined && typeof b\[k\] !== 'string'\)/.exec(src);
      const addFields = m ? m[1].match(/[a-z_]+/g) : [];
      const IDENTITY = { why: 'reason', doc: 'source', code: 'which row', n: 'which row', loc: 'where it stands, not the report', vendor: 'who sold it, not the report' };
      const SAMPLE = { d: '2026-06-01', e: '2027-06-01', report_number: '123456/226', file_url: FILE_URL_PREFIX + 'Documents/r.pdf', inspector: '\u05d1\u05d5\u05d3\u05e7' };
      const gaps = addFields.filter((f) => !IDENTITY[f]).filter((f) => {
        const r = expiryPatch({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'sibling check', doc: 'r.pdf', [f]: SAMPLE[f] || 'x' }, { e: '2026-01-01' }, '2026-10-27');
        return r.error || !r.patch || !(f in r.patch);
      });
      check('equip_add fields were found in the source (' + addFields.length + ')', addFields.length >= 10, addFields);
      check('every report field equip_add writes, expiry_set updates (or IDENTITY says why not)', !gaps.length, gaps);
      // 18/11/2026 (dev request 35pc: relief valves stayed "needs checking" after 26 certificates and Michael's "yes, all new")
      { const OK = '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9', NEED = '\u05d8\u05e2\u05d5\u05df \u05d0\u05d9\u05de\u05d5\u05ea';
        const eb = { op: 'expiry_set', table: 'equip_inspections', id: 'xl1008-e91', agent: 'routine-wa-assistant', why: '26 certificates, Michael: all new', doc: 'valves 2026' };
        const p1 = expiryPatch({ ...eb, s: OK }, { e: '2031-01-12', s: NEED, notes: '' }, '2026-11-18');
        check('equip: s "allowed for use" with a document and a future e: set, and the note says from what', p1.patch && p1.patch.s === OK && p1.patch.e === undefined && p1.patch.notes.indexOf(NEED + ' -> ' + OK) >= 0, p1);
        const p2 = expiryPatch({ ...eb, s: OK, e: '2031-01-12' }, { e: '2027-07-22', s: NEED }, '2026-11-18');
        check('equip: s "allowed for use" with a new e in the same call: both set', p2.patch && p2.patch.s === OK && p2.patch.e === '2031-01-12', p2);
        check('equip: s "allowed for use" without a document, with a past e, or with e null: refused',
          !!expiryPatch({ ...eb, doc: undefined, s: OK }, { e: '2031-01-12' }, '2026-11-18').error
          && !!expiryPatch({ ...eb, s: OK }, { e: '2026-01-01' }, '2026-11-18').error
          && !!expiryPatch({ ...eb, s: OK, e: null }, { e: '2031-01-12' }, '2026-11-18').error);
        check('equip: a disqualified or out-of-tracking row never moves to "allowed for use" (security review)',
          !!expiryPatch({ ...eb, s: OK, e: '2031-01-12' }, { e: '2027-01-01', s: '\u05e4\u05e1\u05d5\u05dc' }, '2026-11-18').error
          && !!expiryPatch({ ...eb, s: OK, e: '2031-01-12' }, { e: null, s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9' }, '2026-11-18').error);
        const p4 = expiryPatch({ ...eb, e: '2027-11-10' }, { e: '2026-11-10', s: NEED }, '2026-11-18');
        check('equip: a new e alone leaves "needs checking" as it is (only s moves it)', p4.patch && p4.patch.s === undefined, p4);
        check('equip: any other s stays refused', !!expiryPatch({ ...eb, s: '\u05ea\u05e7\u05d9\u05df' }, { e: '2031-01-12' }, '2026-11-18').error);
      }
      // 18/11/2026 (dev-20261118142240-t2n8: the ammonia detector calibration got its new e and stayed "expired")
      { const EXP = '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', CHK = '\u05d8\u05e2\u05d5\u05df \u05d0\u05d9\u05de\u05d5\u05ea', T = '2026-11-18';
        const eb = { op: 'expiry_set', table: 'equip_inspections', id: 'q2', agent: 'wa-assistant', why: 'calibration certificate', doc: '09_x/cert.pdf' };
        const a = expiryPatch({ ...eb, e: '2027-11-10' }, { e: '2026-11-01', s: EXP }, T);
        check('equipment: a later e on an expired row moves s to fit for work', a.patch && a.patch.e === '2027-11-10' && a.patch.s === EQUIP_FIT, a);
        const b2 = expiryPatch({ ...eb, e: '2027-11-10' }, { e: '2027-11-10', s: EXP }, T);
        check('equipment: the same e again with no note line from a document: refused (security review)', !!b2.error, b2);
        const b3 = expiryPatch({ ...eb, e: '2027-11-10' }, { e: '2027-11-10', s: EXP, notes: '18/11/2026 Claude (wa-assistant): \u05ea\u05d5\u05e7\u05e3 10/11/2025 -> 10/11/2027. cert. \u05de\u05e1\u05de\u05da: 09_x/cert.pdf' }, T);
        check('equipment: the same e again, the note shows it came from a document: s fixed (the row from before the rule)', b3.patch && b3.patch.s === EQUIP_FIT && !('e' in b3.patch), b3);
        check('equipment: moving to fit for work without a document refused', !!expiryPatch({ ...eb, doc: undefined, e: '2027-11-10' }, { e: '2027-11-10', s: EXP }, T).error && !!expiryPatch({ ...eb, doc: undefined, e: '2027-12-10' }, { e: '2027-11-10', s: EXP }, T).error);
        const c = expiryPatch({ ...eb, e: '2026-10-01' }, { e: '2026-12-01', s: EQUIP_FIT }, T);
        check('equipment: an earlier e that already passed moves fit for work to expired', c.patch && c.patch.s === EXP, c);
        const d = expiryPatch({ ...eb, e: '2027-11-10' }, { e: '2027-07-22', s: CHK }, T);
        check('equipment: "needs checking" stays when e moves', d.patch && !('s' in d.patch) && d.patch.e === '2027-11-10', d);
        const f = expiryPatch({ ...eb, file_url: FILE_URL_PREFIX + 'Documents/r.pdf' }, { e: '2027-11-10', s: EXP }, T);
        check('equipment: a call without e does not touch s', f.patch && !('s' in f.patch), f);
        const g = expiryPatch({ ...eb, e: '2026-10-01' }, { e: '2026-12-01', s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9' }, T);
        check('equipment: "allowed for use" with a passed e goes to expired; a future e keeps it', g.patch && g.patch.s === EXP && !('s' in (expiryPatch({ ...eb, e: '2028-01-01' }, { e: '2027-11-10', s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9' }, T).patch || {})), g); }
      // 15/11/2026 (Michael in the interview: the filing agent fills the contractor insurance date, always with its file)
      { const cb = { op: 'expiry_set', table: 'ctr', id: 'ctr26-1', agent: 'mail-filing', why: 'insurance certificate', doc: '03_x/ins.pdf' };
        const p1 = expiryPatch({ ...cb, ins: '2027-03-31' }, { id: 'ctr26-1', ins: null, ins_src: null }, '2026-11-15');
        check('ctr: ins with a document: set, and the line with the file goes to ins_src', p1.patch && p1.patch.ins === '2027-03-31' && /31\/03\/2027/.test(p1.patch.ins_src) && /03_x\/ins\.pdf/.test(p1.patch.ins_src), p1);
        check('ctr: ins without a document, or not a date, or 7 years ahead: refused', !!expiryPatch({ ...cb, doc: undefined, ins: '2027-03-31' }, {}, '2026-11-15').error && !!expiryPatch({ ...cb, ins: '31/03/2027' }, {}, '2026-11-15').error && !!expiryPatch({ ...cb, ins: '2033-01-01' }, {}, '2026-11-15').error);
        check('ctr: the same date again: no change; an old line in ins_src is kept', expiryPatch({ ...cb, ins: '2027-03-31' }, { ins: '2027-03-31' }, '2026-11-15').patch === null && /^old \| /.test(expiryPatch({ ...cb, ins: '2027-04-30' }, { ins: '2027-03-31', ins_src: 'old' }, '2026-11-15').patch.ins_src));
        check('ctr: the agreement date (e) and the link (file_url) refused (security review 15/11/2026)', /field not allowed: e/.test(expiryPatch({ ...cb, e: '2027-01-01' }, {}, '2026-11-15').error || '') && /field not allowed: file_url/.test(expiryPatch({ ...cb, ins: '2027-01-01', file_url: 'x' }, {}, '2026-11-15').error || ''));
        check('ctr: another field (s, report_number) refused', !!expiryPatch({ ...cb, s: 'x' }, {}, '2026-11-15').error && !!expiryPatch({ ...cb, report_number: '1/2' }, {}, '2026-11-15').error); }
      { // 25/12/2026 (integration matrix, gap 2; Michael in the questionnaire: "בצע: סגירת 15 הפערים בין המודולים"): the validity day of an
        // existing training (tr). Only e, only with his own "בצע" (as tr_add), and the old and new day go to audit_log (tr has no note column).
        const tb = { op: 'expiry_set', table: 'tr', id: 'tr1', agent: 'routine-wa-assistant', why: 'refresher done, certificate filed', doc: '23_x/cert.pdf', approved: 'בצע' };
        const trow = { id: 'tr1', d: '2024-09-08', e: '2026-09-07' };
        const T = '2026-12-25';
        const p1 = expiryPatch({ ...tb, e: '2028-09-07' }, trow, T);
        check('tr: the patch holds e alone, and the line for the audit says old -> new, why and the document', p1.patch && Object.keys(p1.patch).join() === 'e' && p1.patch.e === '2028-09-07' && /07\/09\/2026 -> 07\/09\/2028/.test(p1.line || '') && /cert\.pdf/.test(p1.line || '') && /routine-wa-assistant/.test(p1.line || ''), p1);
        check('tr: without approved, or approved without his word, refused', /approved/.test(expiryPatch({ ...tb, approved: undefined, e: '2028-09-07' }, trow, T).error || '') && /approved/.test(expiryPatch({ ...tb, approved: 'אולי', e: '2028-09-07' }, trow, T).error || '') && /approved/.test(expiryPatch({ ...tb, approved: ['בצע'], e: '2028-09-07' }, trow, T).error || ''));
        check('tr: a later e without a document refused', /doc required/.test(expiryPatch({ ...tb, doc: undefined, e: '2028-09-07' }, trow, T).error || ''));
        check('tr: e null, empty, not a day, DD/MM/YYYY, 7 years ahead: refused', ['bad e', 'bad e', 'bad e', 'bad e', 'bad e'].join() === [null, '', '2028-02-30', '07/09/2028', '2033-01-01'].map((e) => expiryPatch({ ...tb, e }, trow, T).error).join());
        check('tr: e not after the training day (d) refused', /after d/.test(expiryPatch({ ...tb, e: '2024-09-08' }, trow, T).error || '') && /after d/.test(expiryPatch({ ...tb, e: '2023-01-01' }, trow, T).error || ''));
        check('tr: any other field refused (file_url, s, w, n, c, sc, sig, tr_name, report_number, inspector)', ['file_url', 's', 'c', 'w', 'n', 'sc', 'sig', 'tr_name', 'report_number', 'inspector'].every((k) => !!expiryPatch({ ...tb, e: '2028-09-07', [k]: k === 'file_url' ? FILE_URL_PREFIX + 'Documents/x.pdf' : '2026-01-01' }, trow, T).error));
        check('tr: hidden direction marks in why or doc refused', !!expiryPatch({ ...tb, e: '2028-09-07', why: 'refresher\u202e done' }, trow, T).error && !!expiryPatch({ ...tb, e: '2028-09-07', doc: 'a\u200fb.pdf' }, trow, T).error);
        check('tr: the same e again = no change', expiryPatch({ ...tb, e: '2026-09-07' }, trow, T).patch === null);
        check('approved stays refused on the other tables', /field not allowed: approved/.test(expiryPatch({ ...base, e: '2026-04-01', approved: 'בצע' }, rows.docs[0], '2026-10-11').error || ''));
        // the handler
        const keepRows = rows, keepOwner = ownerIn;
        const far = (y) => String(new Date().getFullYear() + y) + '-06-30';
        rows = { tr: [{ id: 'tr1', w: 'דוד כהן', n: 'עבודה בגובה', c: 'בטיחות', d: '2024-09-08', e: '2026-09-07', s: 'הושלם', sig: false, file_url: null }] };
        const snap = () => JSON.stringify(rows.tr[0]);
        const s0 = snap();
        ownerIn = []; calls = [];
        let y = await call({ ...tb, e: far(1) });
        check('tr handler: the read asks for id, e and d only (no worker name)', calls.some((c) => /\/rest\/v1\/tr\?select=id,e,d&id=eq\.tr1$/.test(c.url)), calls.map((c) => c.url));
        check('tr handler: no "בצע" of Michael in owner_in: 400, nothing written', y.status === 400 && !y.json.ok && snap() === s0 && !calls.some((c) => c.method === 'PATCH' || /audit_log/.test(c.url)), y.json);
        ownerIn = [{ ts: new Date(Date.now() + 5e6).toISOString(), text: 'בצע', title: null, voice: 'true', forwarded: null, media_id: null }];
        y = await call({ ...tb, e: far(1) });
        check('tr handler: a voice "בצע" does not count', y.status === 400 && snap() === s0, y.json);
        calls = [];
        y = await goG({ ...tb, id: 'nope', e: far(1) });
        check('tr handler: a row id that is not there: row not found, nothing written', !y.json.ok && /row not found/.test(y.json.error) && snap() === s0 && !calls.some((c) => c.method === 'PATCH'), y.json);
        calls = [];
        y = await goG({ ...tb, e: far(1) });
        const au = calls.filter((c) => c.method === 'POST' && /\/rest\/v1\/audit_log/.test(c.url)).map((c) => JSON.parse(c.body));
        check('tr handler: his "בצע": e written, one PATCH by id that holds only while e is as read, nothing else on the row changes', y.json.ok && y.json.changed && rows.tr[0].e === far(1) && JSON.stringify({ ...rows.tr[0], e: '2026-09-07' }) === s0
          && calls.filter((c) => c.method === 'PATCH' && !/server_state/.test(c.url)).length === 1 && calls.some((c) => c.method === 'PATCH' && /\/tr\?id=eq\.tr1&e=eq\.2026-09-07(&s=eq\.[^&]*)?$/.test(c.url) && c.body === JSON.stringify({ e: far(1) })), [y.json, calls.filter((c) => c.method === 'PATCH').map((c) => c.url)]);
        check('tr handler: one audit_log line: the table, the row, old -> new, the agent, and the answer says logged', au.length === 1 && au[0].table_name === 'tr' && au[0].record_id === 'tr1' && au[0].op === 'upd' && au[0].source === 'expiry_set' && au[0].title.indexOf('07/09/2026 -> ' + far(1).slice(8) + '/' + far(1).slice(5, 7) + '/' + far(1).slice(0, 4)) >= 0 && /routine-wa-assistant/.test(au[0].title) && au[0].title.length <= 200 && y.json.logged === true, [au, y.json]);
        check('tr handler: the answer carries no worker name', JSON.stringify(y.json).indexOf('דוד') < 0, y.json);
        const s1 = snap();
        y = await call({ ...tb, e: far(2) }); // the same message of his again
        check('tr handler: one "בצע" = one write: the same message does not open a second change', y.status === 400 && snap() === s1, y.json);
        raceRow = (row) => { row.e = far(3); };
        y = await goG({ ...tb, e: far(2) });
        check('tr handler: a day saved in between stays: changed meanwhile', !y.json.ok && /changed meanwhile/.test(y.json.error) && rows.tr[0].e === far(3), y.json);
        y = await goG({ ...tb, e: far(3) });
        check('tr handler: the same day: no change and no approval used', y.json.ok && y.json.changed === false, y.json);
        { // security review 25/12/2026 of gap 2
          const fresh = (extra, ago) => [{ ts: new Date(Date.now() + (ago === undefined ? (1000 + (++goSeq)) * 1000 : -ago)).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }];
          const trW = () => calls.filter((c) => c.method === 'PATCH' && /\/rest\/v1\/tr\?/.test(c.url)).length;
          const reset = () => { rows.tr[0].e = '2026-09-07'; delete state.small_ok_used; delete stateVer.small_ok_used; calls = []; };
          // (2) the table name is a string of the list itself
          reset();
          const odd = [];
          for (const tname of [['tr'], ['docs'], 'constructor', '__proto__', 'toString', 'hasOwnProperty', { toString: 'tr' }, 5, null, 'TR', 'tr ']) {
            ownerIn = fresh();
            const z = await call({ ...tb, table: tname, e: '2020-01-01' });
            odd.push(z.status === 400 && /table not allowed/.test(z.json.error || '') && expiryPatch({ ...tb, table: tname, e: '2028-09-07' }, trow, T).error === 'table not allowed');
          }
          check('table that is a list, a number, or a name every object has (constructor, __proto__): 400 before any read, nothing written, no line', odd.every(Boolean) && rows.tr[0].e === '2026-09-07' && trW() === 0 && !calls.some((c) => /\/rest\/v1\/(tr|audit_log|constructor|docs)/.test(c.url)), [odd, calls.map((c) => c.url)]);
          check('pairs: the four tables of the list pass the name check', ['docs', 'equip_inspections', 'ctr'].every((n) => expiryPatch({ op: 'expiry_set', table: n, id: 'x', agent: 'a-b', why: '' }, {}, T).error === 'why required') && expiryPatch({ ...tb, e: '2028-09-07' }, trow, T).patch.e === '2028-09-07');
          // (3) the whole line fits the audit trail: the document is never cut off by a long reason
          const longDoc = '23_x/' + 'd'.repeat(180) + '/cert-END.pdf';
          const pl = expiryPatch({ ...tb, e: '2028-09-07', why: 'w'.repeat(119) + 'Z', doc: longDoc, agent: 'a'.repeat(40) }, trow, T);
          check('tr: the line holds the whole document and the whole reason, the document first, within 500', !!pl.line && pl.line.indexOf(longDoc) > 0 && pl.line.indexOf(longDoc) < pl.line.indexOf('w'.repeat(119) + 'Z') && pl.line.length <= 500, pl);
          check('tr: a reason over 120 or a document over 200 is refused, not cut', /why/.test(expiryPatch({ ...tb, e: '2028-09-07', why: 'w'.repeat(121) }, trow, T).error || '') && /doc/.test(expiryPatch({ ...tb, e: '2028-09-07', doc: 'd'.repeat(201) }, trow, T).error || ''));
          check('the other tables keep their line as it was (reason, then document)', /\. tasqir 2026\. מסמך: t\.pdf$/.test(expiryPatch({ op: 'expiry_set', table: 'docs', id: 'd1', agent: 'a-b', why: 'tasqir 2026', doc: 't.pdf', e: '2031-01-01' }, { e: '2026-01-01' }, T).patch.nt));
          reset();
          y = await goG({ ...tb, e: far(1), why: 'w'.repeat(300) });
          check('tr handler: a long reason: 400, nothing written, no approval used', y.status === 400 && trW() === 0 && !('small_ok_used' in state), y.json);
          y = await goG({ ...tb, e: far(1), why: 'w'.repeat(120), doc: longDoc });
          const au2 = calls.filter((c) => c.method === 'POST' && /\/rest\/v1\/audit_log/.test(c.url)).map((c) => JSON.parse(c.body));
          check('tr handler: the audit line carries the whole document name, and logged is true', y.json.ok && y.json.logged === true && au2.length === 1 && au2[0].title.indexOf(longDoc) > 0 && au2[0].title.indexOf('w'.repeat(120)) > 0, [y.json, au2]);
          // (6) the approval message itself
          const refused = async (name, own, body) => { reset(); ownerIn = own; const z = await call({ ...tb, e: far(1), ...(body || {}) }); check('tr handler: ' + name + ': 400, nothing written, no line', z.status === 400 && !z.json.ok && rows.tr[0].e === '2026-09-07' && trW() === 0 && !calls.some((c) => /audit_log/.test(c.url)), z.json); };
          await refused('a forwarded "בצע"', fresh({ forwarded: 'true' }));
          await refused('a forwarded "בצע" (boolean)', fresh({ forwarded: true }));
          await refused('a "בצע" that came with a file', fresh({ media_id: '9001' }));
          await refused('a negated one ("לא, בצע")', fresh({ text: 'לא, בצע' }), { approved: 'לא, בצע' });
          await refused('his words are other than the quoted ones', fresh({ text: 'בצע את השני' }));
          await refused('a "בצע" of three hours ago (the read asks for the last two hours)', fresh(null, 3 * 3600 * 1000));
          await refused('a "בצע" that came on another channel (mail)', fresh({ channel: 'mail' }));
          reset(); ownerIn = fresh({ channel: 'chat' }, 60 * 1000);
          y = await call({ ...tb, e: far(1) });
          check('tr handler: a "בצע" of a minute ago in /chat counts (the mock filters, it does not refuse all)', y.json.ok && y.json.changed && rows.tr[0].e === far(1), y.json);
          // two calls at once on one "בצע": one write
          reset(); ownerIn = fresh();
          const two = await Promise.all([call({ ...tb, e: far(1) }), call({ ...tb, e: far(2) })]);
          const won = two.filter((z) => z.json.ok && z.json.changed), lost = two.filter((z) => !z.json.ok);
          check('tr handler: two calls at once on one "בצע": one write, one line, the other refused', won.length === 1 && lost.length === 1 && trW() === 1 && rows.tr[0].e === won[0].json.after.e && calls.filter((c) => c.method === 'POST' && /audit_log/.test(c.url)).length === 1, two.map((z) => z.json));
          // a read or a write of the gate that fails: closed
          const realF = globalThis.fetch; let failOn = null, thrown = false;
          globalThis.fetch = async (u, o) => { if (failOn && failOn(String(u), (o && o.method) || 'GET')) { if (thrown) throw new Error('network'); return new Response('{}', { status: 500 }); } return realF(u, o); };
          try {
            const closed = async (name, f, th) => { reset(); failOn = f; thrown = !!th; const z = await goG({ ...tb, e: far(1) }); failOn = null;
              check('tr handler: ' + name + ': refused, nothing written', !z.json.ok && rows.tr[0].e === '2026-09-07' && trW() === 0 && !calls.some((c) => /audit_log/.test(c.url)), z.json); };
            const isOwner = (u) => /notifications_log/.test(u) && /owner_in/.test(u), isState = (u) => /\/rest\/v1\/server_state/.test(u);
            await closed('the owner_in read answers 500', isOwner);
            await closed('the owner_in read throws', isOwner, true);
            await closed('every server_state call answers 500', isState);
            await closed('every server_state call throws', isState, true);
            await closed('the server_state write answers 500', (u, m) => isState(u) && m !== 'GET');
            await closed('the server_state write throws', (u, m) => isState(u) && m !== 'GET', true);
            // the line that fails after the change is in: said, never hidden
            for (const th of [false, true]) {
              reset(); failOn = (u) => /\/rest\/v1\/audit_log/.test(u); thrown = th;
              const z = await goG({ ...tb, e: far(1) }); failOn = null;
              check('tr handler: the audit line ' + (th ? 'throws' : 'answers 500') + ': the change is in and the answer says logged false', z.json.ok && z.json.changed && z.json.logged === false && rows.tr[0].e === far(1), z.json);
            }
          } finally { globalThis.fetch = realF; }
        }
        { // 25/12/2026 (Michael in the questionnaire: "בצע: לעדכן גם את תאריך ההדרכה (מומלץ)"): the day of the refresher (d) goes in with e,
          // in the same PATCH and on the same "בצע". Without d nothing changes from before.
          const E = '2028-12-01', pd = (x, row) => expiryPatch({ ...tb, e: E, ...x }, row || trow, T);
          const ok = pd({ d: '2026-12-01' });
          check('tr d: the patch holds e and d alone, and the line says both old -> new', ok.patch && Object.keys(ok.patch).sort().join() === 'd,e' && ok.patch.d === '2026-12-01' && ok.patch.e === E && /07\/09\/2026 -> 01\/12\/2028/.test(ok.line) && /08\/09\/2024 -> 01\/12\/2026/.test(ok.line) && ok.line.length <= 500, ok);
          check('tr d: today is allowed, tomorrow and any future day are not', !!pd({ d: T }).patch && pd({ d: '2026-12-26' }).error === 'bad d' && pd({ d: '2027-06-01' }).error === 'bad d');
          check('tr d: not a day, DD/MM/YYYY, a number, a list, null, empty: refused', ['2026-02-30', '01/12/2026', 20261201, ['2026-12-01'], null, ''].every((d) => pd({ d }).error === 'bad d'));
          check('tr d: before the day on the row refused; the same day is no change of d', /not before/.test(pd({ d: '2024-09-07' }).error || '') && /not before/.test(pd({ d: '2020-01-01' }).error || '') && Object.keys(pd({ d: '2024-09-08' }).patch).join() === 'e');
          check('tr d: e must be after the new d (equal or earlier refused), also when e is after the old d', /after d/.test(expiryPatch({ ...tb, e: '2026-12-01', d: '2026-12-01' }, trow, T).error || '') && /after d/.test(expiryPatch({ ...tb, e: '2026-11-30', d: '2026-12-01' }, trow, T).error || '') && !!expiryPatch({ ...tb, e: '2026-11-30' }, trow, T).patch);
          check('tr d: only together with e', /together with e/.test(expiryPatch({ ...tb, d: '2026-12-01' }, trow, T).error || ''));
          check('tr d: a row with no training day takes one', pd({ d: '2026-12-01' }, { id: 'tr1', d: null, e: '2026-09-07' }).patch.d === '2026-12-01');
          check('tr d: a long reason and document with d still fit the line whole', (() => { const l = expiryPatch({ ...tb, e: E, d: '2026-12-01', why: 'w'.repeat(120), doc: 'd'.repeat(199) + 'Z', agent: 'a'.repeat(40) }, trow, T).line; return l.length <= 500 && /w{120}$/.test(l) && l.indexOf('d'.repeat(199) + 'Z') > 0; })());
          check('d on another table: docs and ctr refuse it, equipment keeps its own d as before (no "not before" rule there)', /field not allowed: d/.test(expiryPatch({ op: 'expiry_set', table: 'docs', id: 'd1', agent: 'a-b', why: 'xxxxx', doc: 't.pdf', e: '2031-01-01', d: '2026-12-01' }, { e: '2026-01-01' }, T).error || '')
            && /field not allowed: d/.test(expiryPatch({ op: 'expiry_set', table: 'ctr', id: 'c1', agent: 'a-b', why: 'xxxxx', doc: 't.pdf', ins: '2027-01-01', d: '2026-12-01' }, {}, T).error || '')
            && expiryPatch({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'xxxxx', d: '2020-01-01' }, { d: '2025-01-01' }, T).patch.d === '2020-01-01');
          // the handler
          const day = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
          const reset = () => { rows.tr[0].e = '2026-09-07'; rows.tr[0].d = '2024-09-08'; delete state.small_ok_used; delete stateVer.small_ok_used; calls = []; };
          const trP = () => calls.filter((c) => c.method === 'PATCH' && /\/rest\/v1\/tr\?/.test(c.url));
          reset();
          const before = JSON.stringify({ ...rows.tr[0], e: 0, d: 0 });
          y = await goG({ ...tb, e: far(1), d: day(3) });
          const au3 = calls.filter((c) => c.method === 'POST' && /\/rest\/v1\/audit_log/.test(c.url)).map((c) => JSON.parse(c.body));
          check('tr handler d: e and d written in ONE PATCH that holds only while both are as read, nothing else on the row changes', y.json.ok && y.json.changed && rows.tr[0].e === far(1) && rows.tr[0].d === day(3) && JSON.stringify({ ...rows.tr[0], e: 0, d: 0 }) === before
            && trP().length === 1 && JSON.stringify(Object.keys(JSON.parse(trP()[0].body)).sort()) === '["d","e"]' && /&e=eq\.2026-09-07/.test(trP()[0].url) && /&d=eq\.2024-09-08/.test(trP()[0].url), [y.json, trP()]);
          check('tr handler d: one "בצע" used, one audit line with both days old -> new, the answer shows d before and after and no name', au3.length === 1 && /08\/09\/2024 -> /.test(au3[0].title) && /07\/09\/2026 -> /.test(au3[0].title) && y.json.before.d === '2024-09-08' && y.json.after.d === day(3) && y.json.logged === true && JSON.stringify(y.json).indexOf('דוד') < 0 && Object.keys(y.json.after).sort().join() === 'd,e,id', [au3, y.json]);
          for (const [name, x, re] of [['d in the future', { d: far(0) > day(0) ? far(0) : far(1) }, /bad d/], ['d before the one on the row', { d: '2024-01-01' }, /not before/], ['e before the new d', { e: day(10), d: day(3) }, /after d/], ['d without e', { e: undefined, d: day(3) }, /together with e/]]) {
            reset();
            const z = await goG({ ...tb, e: far(1), ...x });
            check('tr handler d: ' + name + ': 400, nothing written, no approval used', z.status === 400 && re.test(z.json.error || '') && trP().length === 0 && rows.tr[0].d === '2024-09-08' && rows.tr[0].e === '2026-09-07' && !('small_ok_used' in state), z.json);
          }
          reset(); raceRow = (row) => { row.d = day(1); };
          y = await goG({ ...tb, e: far(1), d: day(3) });
          check('tr handler d: a training day saved in between stays: changed meanwhile', !y.json.ok && /changed meanwhile/.test(y.json.error) && rows.tr[0].d === day(1) && rows.tr[0].e === '2026-09-07', y.json);
          reset();
          y = await goG({ ...tb, e: far(1) });
          check('tr handler: without d the PATCH holds e alone and d stays (as before)', y.json.ok && rows.tr[0].d === '2024-09-08' && trP().length === 1 && trP()[0].body === JSON.stringify({ e: far(1) }), [y.json, trP()]);
          rows.docs = [{ id: 'd1', e: '2026-01-01', nt: null, s: null, file_url: null }]; calls = [];
          y = await call({ op: 'expiry_set', table: 'docs', id: 'd1', agent: 'a-b', why: 'xxxxx', doc: 't.pdf', e: far(1), d: day(3) });
          check('handler: d on docs: 400, nothing written', y.status === 400 && /field not allowed: d/.test(y.json.error) && rows.docs[0].e === '2026-01-01', y.json);
        }
        rows = keepRows; ownerIn = keepOwner;
      }
      check('inspector with a hidden direction mark: refused', !!expiryPatch({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'xxxxx', doc: 'r', inspector: 'a\u202eb' }, {}, '2026-10-27').error);
      check('inspector: without a document, or on docs, refused', !!expiryPatch({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'xxxxx', inspector: 'x' }, {}, '2026-10-27').error && !!expiryPatch({ ...base, doc: 'r', inspector: 'x' }, {}, '2026-10-27').error && !!expiryPatch({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'xxxxx', doc: 'r', inspector: ['x'] }, {}, '2026-10-27').error);
    }
    check('equipment d in the future: refused', (await call({ op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'a-b', why: 'xxxxx', d: '2099-01-01' })).status === 400);
    check('expiryPatch: docs cannot set d, equipment cannot set s', !!expiryPatch({ ...base, d: '2026-01-01' }, rows.docs[0], '2026-10-11').error && !!expiryPatch({ ...base, table: 'equip_inspections', s: 'x' }, rows.equip_inspections[0], '2026-10-11').error);
    // 18/10/2026 (Michael: "בצע: לעשות את הצעות 1 עד 5"): equipment may go out of tracking, nothing else about s
    const OUT = '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9';
    const eq = { op: 'expiry_set', table: 'equip_inspections', id: 'q1', agent: 'routine-validity', why: 'out of tracking by decision' };
    check('equipment s: another value refused', (await call({ ...eq, doc: 'q.txt', e: null, s: '\u05ea\u05e7\u05d9\u05df' })).status === 400);
    check('equipment s without e null: refused', (await call({ ...eq, doc: 'q.txt', s: OUT })).status === 400);
    check('equipment s without a document: refused', (await call({ ...eq, e: null, s: OUT })).status === 400);
    check('equipment e null without s: refused', (await call({ ...eq, doc: 'q.txt', e: null })).status === 400);
    check('docs: e null with s refused', (await call({ ...base, e: null, s: OUT, doc: 'q.txt' })).status === 400);
    x = await call({ ...eq, doc: 'questionnaire 18/10/2026', e: null, s: OUT });
    check('equipment out of tracking: e null, s set, note says so, one row', x.json.ok && x.json.changed && rows.equip_inspections[0].e === null && rows.equip_inspections[0].s === OUT && /Claude \(routine-validity\)/.test(rows.equip_inspections[0].notes) && rows.equip_inspections[0].notes.indexOf('questionnaire 18/10/2026') > 0, x.json);
    { // 27/10/2026 (Michael: "extenders: disqualified"): equipment may be marked disqualified with a document; e stays
      const DQ = '\u05e4\u05e1\u05d5\u05dc', e0 = rows.equip_inspections[0].e;
      rows.equip_inspections[0].s = '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4';
      check('equipment disqualified without a document, or with e null: refused', (await call({ ...eq, s: DQ })).status === 400 && (await call({ ...eq, doc: 'x', e: null, s: DQ })).status === 400);
      const y = await call({ ...eq, doc: 'Michael on WhatsApp 27/10/2026, inspection 25/10', s: DQ });
      check('equipment disqualified: s set, e unchanged, the note says so', y.json.ok && y.json.changed && rows.equip_inspections[0].s === DQ && rows.equip_inspections[0].e === e0 && rows.equip_inspections[0].notes.indexOf('s ' + DQ) > 0, { j: y.json, row: rows.equip_inspections[0] });
    }
    // 21/10/2026 (dev request from the assistant): a new e moves s between valid and expired; s given or "needs checking" wins
    const VAL = '\u05d1\u05ea\u05d5\u05e7\u05e3', EXP = '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', CHK = '\u05d8\u05e2\u05d5\u05df \u05d0\u05d9\u05de\u05d5\u05ea';
    const sp = (row, extra) => expiryPatch({ ...base, doc: 'form 16.pdf', ...extra }, row, '2026-10-21').patch || {};
    check('docs: a later e on an expired row makes it valid', sp({ e: '2026-09-01', s: EXP, nt: '' }, { e: '2026-11-01' }).s === VAL);
    check('docs: an earlier e on a valid row makes it expired', sp({ e: '2026-12-01', s: VAL, nt: '' }, { e: '2026-10-01' }).s === EXP);
    check('docs: s given in the call wins', sp({ e: '2026-09-01', s: EXP, nt: '' }, { e: '2026-11-01', s: CHK }).s === CHK);
    check('docs: "needs checking" is not overwritten', sp({ e: '2026-09-01', s: CHK, nt: '' }, { e: '2026-11-01' }).s === undefined);
    check('docs: the note says the state moved', /\u05d1\u05ea\u05d5\u05e7\u05e3/.test(sp({ e: '2026-09-01', s: EXP, nt: '' }, { e: '2026-11-01' }).nt));
    check('only docs, equip_inspections, ctr (the insurance date, 15/11/2026) and tr (the validity day, with his approval, 25/12/2026)', Object.keys(EXPIRY_TABLES).join() === 'docs,equip_inspections,ctr,tr' && Object.keys(EXPIRY_TABLES).filter((k) => EXPIRY_TABLES[k].approved).join() === 'tr');
    check('without the key: 403, nothing written', (await call({ ...base, e: '2026-01-01' }, 'nope')).status === 403 && rows.docs[0].e === '2027-01-01');
    rows = {};
  }

  console.log('\n4y0. plainMarks: Markdown marks leave a WhatsApp text, the words stay (22/12/2026, the 5.6 trial)');
  check('** goes, also twice in a line and in a list', plainMarks('**\u05e6\u05d9\u05d5\u05d3:** \u05ea\u05e7\u05d9\u05df, **2** \u05d9\u05d7\u05d9\u05d3\u05d5\u05ea\n- **\u05d0**: 1') === '\u05e6\u05d9\u05d5\u05d3: \u05ea\u05e7\u05d9\u05df, 2 \u05d9\u05d7\u05d9\u05d3\u05d5\u05ea\n- \u05d0: 1', plainMarks('**\u05e6\u05d9\u05d5\u05d3:** x'));
  check('a heading mark goes', plainMarks('## \u05de\u05e6\u05d1\nx') === '\u05de\u05e6\u05d1\nx', plainMarks('## \u05de\u05e6\u05d1\nx'));
  check('pairs: single *, 2*3*4, "#3", "** x", an unclosed ** stay', ['*\u05d0*', '2*3*4', '\u05e2\u05de\u05d3\u05d4 #3', '#3 \u05d1\u05d3\u05d9\u05e7\u05d4', '** x', '**\u05d0\n\u05d1**'].every((x) => plainMarks(x) === x), 1);
  check('real lines of the trial: 3 that must change', [['**\u05d4\u05d7\u05d5\u05d3\u05e9:** 1.7 \u00b7 3.7 \u00b7 6.11', '\u05d4\u05d7\u05d5\u05d3\u05e9: 1.7 \u00b7 3.7 \u00b7 6.11'], ['- **\u05d7\u05d5\u05e7 \u05d2:** 20/08/2026.', '- \u05d7\u05d5\u05e7 \u05d2: 20/08/2026.'], ['**\u05de\u05d4 \u05e2\u05d5\u05d3 \u05e2\u05d3\u05db\u05e0\u05ea\u05d9:**', '\u05de\u05d4 \u05e2\u05d5\u05d3 \u05e2\u05d3\u05db\u05e0\u05ea\u05d9:']].every(([a, b]) => plainMarks(a) === b), 1);
  check('real lines of the trial: 3 that must not', ['#1567: \u05ea\u05de\u05d5\u05e0\u05ea \u05e0\u05d0\u05de\u05df \u05e0\u05e9\u05de\u05e8\u05ea \u05d1\u05ea\u05d5\u05e8 \u05dc\u05e4\u05e0\u05d9 \u05d4\u05d4\u05e2\u05dc\u05d0\u05d4.', '- "\u05de\u05d9 \u05dc\u05d0 \u05d7\u05ea\u05dd, \u05dc\u05de\u05e0\u05d4\u05dc\u05d9\u05dd" (#1523).', '** \u05d1\u05dc\u05d9 \u05d0\u05d9\u05e9\u05d5\u05e8'].every((x) => plainMarks(x) === x), 1);
  console.log('\n4y. addYear: a date with no year in a message to Michael gets one (15/11/2026, CLAUDE.md rule 7)');
  { const N = Date.parse('2026-11-15T13:00:00Z');
    check('pairs: "25/08", "13/11", "02/01" get 2026, 2026 and 2027 (nearest)', addYear('\u05de-25/08 \u05e2\u05d3 13/11, \u05d5\u05d1-02/01.', N) === '\u05de-25/08/2026 \u05e2\u05d3 13/11/2026, \u05d5\u05d1-02/01/2027.', addYear('\u05de-25/08 \u05e2\u05d3 13/11, \u05d5\u05d1-02/01.', N));
    check('pairs: left as written: "09:00", "146.03", "1-2", "25/08/2026", "10/10", "\u05d6\u05d4\u05d1: 09/10", "08/10 \u05e0\u05db\u05d5\u05e0\u05d5\u05ea", "1/2", "31/02"',
      ['09:00', '146.03', '1-2', '25/08/2026', '10/10', '\u05d6\u05d4\u05d1: 09/10', '08/10 \u05e0\u05db\u05d5\u05e0\u05d5\u05ea', '1/2', '31/02', '2026/08/25', '13/25'].every((x) => addYear(x, N) === x), ['09:00', '146.03', '25/08/2026', '\u05d6\u05d4\u05d1: 09/10'].map((x) => addYear(x, N)));
    check('a range 20/12-25/12 gets the year on both dates (retro 16/11/2026)', addYear('20/12-25/12', N) === '20/12/2026-25/12/2026', addYear('20/12-25/12', N));
    check('the date in parentheses and at the end of a line too; empty text stays empty', addYear('\u05d4\u05e1\u05e7\u05d9\u05e8\u05d4 (13/10)\n\u05e2\u05d3 01/11', N) === '\u05d4\u05e1\u05e7\u05d9\u05e8\u05d4 (13/10/2026)\n\u05e2\u05d3 01/11/2026' && addYear(undefined, N) === '' && addYear('', N) === '');
    check('wa_me runs it before the gates', /if \(body\.op === 'wa_me'\) \{\n\s*body\.text = addYear\(plainMarks\(body\.text\), Date\.now\(\)\);/.test(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8'))); }

  console.log('\n4e. od_move: from the mail inbox folder to an existing folder, never replacing');
  {
    const IN = OD_ROOT + OD_INBOX + '/';
    const DIR = '01_fire/2026/pumps';
    // a tiny drive: paths -> items
    let drive = {};
    const reset = () => { drive = { [IN + 'a.pdf']: { id: 'f1', size: 10, file: {} }, [OD_ROOT + DIR]: { id: 'd1', folder: {} }, [OD_ROOT + DIR + '/old.pdf']: { id: 'f0', size: 9, file: {} } }; };
    graph = async (url, opt = {}) => {
      const m = /\/root:\/([^?]*)/.exec(url);
      if (m) { const path = m[1].split('/').map(decodeURIComponent).join('/'); const it = drive[path]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      const i = /\/items\/([^?]+)\?@microsoft\.graph\.conflictBehavior=fail$/.exec(url);
      if (i && opt.method === 'PATCH') {
        const b = JSON.parse(opt.body), key = Object.keys(drive).find((k) => drive[k].id === decodeURIComponent(i[1]));
        const dir = Object.keys(drive).find((k) => drive[k].id === b.parentReference.id);
        const it = drive[key]; delete drive[key]; drive[dir + '/' + b.name] = it;
        return new Response(JSON.stringify({ ...it, webUrl: 'https://x/' + b.name }), { status: 200 });
      }
      const ch = /\/items\/([^/?]+)\/children$/.exec(url);
      if (ch && opt.method === 'POST') {
        const b = JSON.parse(opt.body), par = Object.keys(drive).find((k) => drive[k].id === decodeURIComponent(ch[1]));
        if (!par || !b.folder || b['@microsoft.graph.conflictBehavior'] !== 'fail') return new Response('{}', { status: 400 });
        if (drive[par + '/' + b.name]) return new Response('{}', { status: 409 });
        const it = { id: 'n' + Object.keys(drive).length, folder: {} }; drive[par + '/' + b.name] = it;
        return new Response(JSON.stringify(it), { status: 201 });
      }
      return new Response('{}', { status: 400 });
    };
    const base = { op: 'od_move', agent: 'routine-mail-filing', from: 'a.pdf', to_dir: DIR, name: 'report 09.02.2026.pdf', why: 'monthly pump report' };
    reset(); calls = [];
    let x = await call(base);
    check('moved: the file is in the folder under the new name, gone from the inbox', x.json.ok && drive[OD_ROOT + DIR + '/report 09.02.2026.pdf'] && !drive[IN + 'a.pdf'], x.json);
    check('one PATCH with conflictBehavior=fail, no PUT, no DELETE', calls.filter((c) => c.method === 'PATCH').length === 1 && calls.some((c) => /conflictBehavior=fail$/.test(c.url)) && !calls.some((c) => c.method === 'PUT' || c.method === 'DELETE'));
    reset(); calls = [];
    x = await call({ ...base, name: 'old.pdf' });
    check('name taken: refused before any move', !x.json.ok && x.json.error === 'name taken' && !calls.some((c) => c.method === 'PATCH') && drive[IN + 'a.pdf'], x.json);
    reset();
    x = await call({ ...base, to_dir: '01_fire/2027/pumps' });
    check('folder that does not exist: refused, nothing created', !x.json.ok && /folder 404/.test(x.json.error) && Object.keys(drive).length === 3, x.json);
    // 15/11/2026 (DECISIONS): an invoice goes to 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea/YYYY-MM, the month folder (and the top one) made when missing
    { const SAFE = OD_ROOT.replace(/\/$/, ''), INV = OD_INV_TOP + '/' + new Date().getUTCFullYear() + '-11';
      reset(); drive[SAFE] = { id: 'r0', folder: {} }; calls = [];
      x = await call({ ...base, to_dir: INV, name: 'inv 1001.pdf' });
      check('invoice: 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea and 2026-11 made (conflict fail), the file moved in, no PUT or DELETE', x.json.ok && drive[SAFE + '/' + OD_INV_TOP] && drive[SAFE + '/' + INV + '/inv 1001.pdf'] && !drive[IN + 'a.pdf']
        && calls.filter((c) => c.method === 'POST').length === 2 && !calls.some((c) => c.method === 'PUT' || c.method === 'DELETE'), x.json);
      drive[IN + 'b.pdf'] = { id: 'f7', size: 3, file: {} }; calls = [];
      x = await call({ ...base, from: 'b.pdf', to_dir: INV, name: 'inv 1002.pdf' });
      check('invoice: the month folder already there, nothing made', x.json.ok && drive[SAFE + '/' + INV + '/inv 1002.pdf'] && !calls.some((c) => c.method === 'POST'), x.json);
      drive[IN + 'c.pdf'] = { id: 'f8', size: 3, file: {} };
      x = await call({ ...base, from: 'c.pdf', to_dir: INV, name: 'inv 1001.pdf' });
      check('invoice: name taken in the month, refused', !x.json.ok && x.json.error === 'name taken' && drive[IN + 'c.pdf'], x.json);
      check('only YYYY-MM directly under 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea makes a folder; a deeper path, a bad month or another folder does not',
        (() => { const y = new Date().getUTCFullYear(); return [(y - 1) + '-01', y + '-11', (y + 1) + '-12'].every((m) => odMoveCheck({ ...base, to_dir: OD_INV_TOP + '/' + m }).invMonth === m) && ['2000-01', (y - 2) + '-05', (y + 2) + '-05'].every((m) => !odMoveCheck({ ...base, to_dir: OD_INV_TOP + '/' + m }).invMonth); })() && ['00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea/2026-13', '00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea/2026-11/x', '01_fire/2026-11', '00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea'].every((d) => !odMoveCheck({ ...base, to_dir: d }).invMonth));
      drive[IN + 'd.pdf'] = { id: 'f6', size: 3, file: {} };
      x = await call({ ...base, from: 'd.pdf', to_dir: OD_INV_TOP + '/2026-13', name: 'd.pdf' });
      check('invoice: a bad month folder is not made', !x.json.ok && /folder 404/.test(x.json.error) && !drive[SAFE + '/' + OD_INV_TOP + '/2026-13'], x.json); }
    x = await call({ ...base, from: 'nope.pdf' });
    check('source missing: refused', !x.json.ok && /source 404/.test(x.json.error), x.json);
    check('from outside the inbox (a path): refused', (await call({ ...base, from: '../x.pdf' })).status === 400 && (await call({ ...base, from: 'sub/a.pdf' })).status === 400);
    check('to_dir with .. or into the inbox: refused', (await call({ ...base, to_dir: '../../x' })).status === 400 && (await call({ ...base, to_dir: OD_INBOX })).status === 400);
    check('a csv (the data file of a lab certificate, 18/10/2026) goes to a document folder; an exe still does not', !odMoveCheck({ ...base, from: '2026-09-06 0918 - CSVSO1_1.csv', to_dir: 'a/b', name: '2026-08 CSVSO1_1.csv' }).error && !!odMoveCheck({ ...base, from: 'x.exe', to_dir: 'a/b', name: 'x.exe' }).error);
    check('an old Excel .xls (04/11/2026, the electricity analysis) goes to a document folder: 3 that pass (.xls, .XLS, .xlsx), 3 that do not (.xlsm, .xlsb, .exe)', ['a.xls', 'b.XLS', 'c.xlsx'].every((n) => !odMoveCheck({ ...base, from: '2026-11-01 1759 - ' + n, to_dir: 'a/b', name: n }).error) && ['a.xlsm', 'b.xlsb', 'c.exe'].every((n) => !!odMoveCheck({ ...base, from: '2026-11-01 1759 - ' + n, to_dir: 'a/b', name: n }).error));
    check('the not-filed folder inside the inbox: allowed; any other folder inside it, or deeper: refused', !odMoveCheck({ ...base, to_dir: OD_INBOX + '/' + OD_SKIP, name: 'a.pdf' }).error && !!odMoveCheck({ ...base, to_dir: OD_INBOX + '/x' }).error && !!odMoveCheck({ ...base, to_dir: OD_INBOX + '/' + OD_SKIP + '/x' }).error);
    check('to the old-versions or to-delete folders, or ARCHIVE: refused', ['a/_גרסאות קודמות', 'a/למחיקה/b', 'ARCHIVE/2020'].every((d) => !!odMoveCheck({ ...base, to_dir: d }).error));
    check('into not filed: any file type, same name only', !odMoveCheck({ ...base, from: 'ad.mp4', to_dir: OD_INBOX + '/' + OD_SKIP, name: 'ad.mp4' }).error && !!odMoveCheck({ ...base, from: 'ad.mp4', to_dir: OD_INBOX + '/' + OD_SKIP, name: 'other.mp4' }).error && !!odMoveCheck({ ...base, from: 'ad.mp4', name: 'ad.mp4' }).error);
    check('into not filed: a file with no extension too (RAW, 12/10/2026); into a document folder: refused', !odMoveCheck({ ...base, from: '2026-10-12 1046 - RAW', to_dir: OD_INBOX + '/' + OD_SKIP, name: '2026-10-12 1046 - RAW' }).error && !!odMoveCheck({ ...base, from: '2026-10-12 1046 - RAW' }).error && !!odMoveCheck({ ...base, from: '../x', to_dir: OD_INBOX + '/' + OD_SKIP, name: '../x' }).error);
    check('into not filed: the reason in parentheses before the extension (13/10/2026)', !odMoveCheck({ ...base, from: '2026-10-13 0751 - Doc.pdf', to_dir: OD_INBOX + '/' + OD_SKIP, name: '2026-10-13 0751 - Doc (\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea).pdf' }).error && skipNameOk('RAW', 'RAW (\u05e7\u05d5\u05d1\u05e5 \u05e8\u05d9\u05e7)') && skipNameOk('a.b.pdf', 'a.b (x y).pdf'));
    check('into not filed: another name, a changed extension, an empty, nested or too long reason: refused', [['a.pdf', 'b (x y).pdf'], ['a.pdf', 'a (x y).exe'], ['a.pdf', 'a ().pdf'], ['a.pdf', 'a (x (y)).pdf'], ['a.pdf', 'a (' + 'x'.repeat(61) + ').pdf'], ['a.pdf', 'a (x y)/.pdf']].every(([f, n]) => !skipNameOk(f, n) || !!odMoveCheck({ ...base, from: f, to_dir: OD_INBOX + '/' + OD_SKIP, name: n }).error));
    const RN = { ...base, from: OD_SKIP + '/RAW', to_dir: OD_INBOX + '/' + OD_SKIP };
    check('a file already in not filed: only the reason added, in place, not recorded (13/10/2026)', !odMoveCheck({ ...RN, name: 'RAW (x y)' }).error && odMoveCheck({ ...RN, name: 'RAW (x y)' }).skip === false && odMoveCheck({ ...RN, name: 'RAW (x y)' }).from === OD_ROOT + OD_INBOX + '/' + OD_SKIP + '/RAW');
    check('a reason already in the name: replaced, not stacked, base kept', !odMoveCheck({ ...RN, from: OD_SKIP + '/S (a b).pdf', name: 'S (c d).pdf' }).error && !!odMoveCheck({ ...RN, from: OD_SKIP + '/S (a b).pdf', name: 'S (a b) (c d).pdf' }).error && !!odMoveCheck({ ...RN, from: OD_SKIP + '/S (a b).pdf', name: 'T (c d).pdf' }).error);
    check('a file already in not filed: the same name, another name, another folder or a deeper path: refused', !!odMoveCheck({ ...RN, name: 'RAW' }).error && !!odMoveCheck({ ...RN, name: 'other (x y)' }).error && !!odMoveCheck({ ...RN, to_dir: DIR, name: 'RAW (x y)' }).error && !!odMoveCheck({ ...RN, from: OD_SKIP + '/a/RAW', name: 'RAW (x y)' }).error && !!odMoveCheck({ ...RN, from: 'x/RAW', name: 'RAW (x y)' }).error);
    check('a name with a slash or a script type: refused', !!odMoveCheck({ ...base, name: 'a/b.pdf' }).error && !!odMoveCheck({ ...base, name: 'x.exe' }).error && !!odMoveCheck({ ...base, from: 'x.js' }).error);
    check('why missing: refused', !!odMoveCheck({ ...base, why: '' }).error);
    check('the paths stay inside the safety folder', odMoveCheck(base).toDir === OD_ROOT + DIR && odMoveCheck(base).from === OD_ROOT + OD_INBOX + '/a.pdf');
    // 12/10/2026: a move into "not filed" is recorded with its time; backup-od counts 30 days from it
    drive[IN + 'v.mp4'] = { id: 'f9', size: 5, file: {} }; drive[OD_ROOT + OD_INBOX + '/' + OD_SKIP] = { id: 'dskip', folder: {} };
    delete state.skip_moved;
    x = await call({ ...base, from: 'v.mp4', to_dir: OD_INBOX + '/' + OD_SKIP, name: 'v.mp4' });
    let sm = {}; try { sm = JSON.parse(state.skip_moved || '{}'); } catch (e) {}
    check('into not filed: the move is recorded in server_state.skip_moved by item id', x.json.ok && x.json.recorded === true && !isNaN(Date.parse(sm.f9)) && Date.now() - Date.parse(sm.f9) < 60e3, [x.json, state.skip_moved]);
    const before = state.skip_moved; reset(); x = await call(base);
    check('to any other folder: nothing recorded', x.json.ok && x.json.recorded === null && state.skip_moved === before, x.json);
    // 15/11/2026 (ideas-lab 12): a move recorded by another run between our read and our write is kept
    { const keep = state.skip_moved; reset(); drive[IN + 'w.mp4'] = { id: 'f10', size: 5, file: {} }; drive[OD_ROOT + OD_INBOX + '/' + OD_SKIP] = { id: 'dskip', folder: {} };
      state.skip_moved = '{}'; stateVer.skip_moved = 'v-sm0';
      let hit = 0; const racer = (k) => { if (k !== 'skip_moved') { raceOnce = racer; return; } hit++; state[k] = JSON.stringify({ other: new Date().toISOString() }); stateVer[k] = 'v-sm-other'; };
      raceOnce = racer;
      x = await call({ ...base, from: 'w.mp4', to_dir: OD_INBOX + '/' + OD_SKIP, name: 'w.mp4' });
      raceOnce = null;
      let s2 = {}; try { s2 = JSON.parse(state.skip_moved || '{}'); } catch (e) {}
      check('cas: skip_moved keeps a move recorded in between (both ids)', x.json.ok && x.json.recorded === true && hit === 1 && !!s2.other && !!s2.f10, { j: x.json, st: state.skip_moved, hit });
      state.skip_moved = keep; delete stateVer.skip_moved; }
    const now = Date.parse('2026-10-12T10:00:00Z'), D = 864e5;
    const old = JSON.stringify({ a: new Date(now - (SKIP_MOVED_DAYS + 1) * D).toISOString(), b: new Date(now - D).toISOString() });
    const kept = JSON.parse(skipMovedAdd(old, 'c', new Date(now).toISOString(), now));
    check('the record drops entries older than ' + SKIP_MOVED_DAYS + ' days, keeps the rest', !kept.a && kept.b && kept.c, kept);
    const big = {}; for (let i = 0; i < SKIP_MOVED_MAX + 10; i++) big['i' + i] = new Date(now - (i % 50) * D).toISOString();
    check('at most ' + SKIP_MOVED_MAX + ' entries, broken JSON starts over', Object.keys(JSON.parse(skipMovedAdd(JSON.stringify(big), 'n', new Date(now).toISOString(), now))).length === SKIP_MOVED_MAX && Object.keys(JSON.parse(skipMovedAdd('{x', 'n', new Date(now).toISOString(), now))).length === 1);
    check('without the key: 403, nothing moved', (await call(base, 'nope')).status === 403);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4e1. mail_probe: one diagnostic mail to the connected account only (08/12/2026)');
  {
    let sent = [];
    graph = async (url, opt = {}) => {
      if (/\/me\/sendMail$/.test(url) && opt.method === 'POST') { sent.push(JSON.parse(opt.body)); return new Response(null, { status: 202, headers: { 'request-id': 'rq-1', 'client-request-id': 'cr-1' } }); }
      return new Response('{}', { status: 400 });
    };
    for (const kind of ['plain', 'link', 'closelink', 'image']) {
      sent = []; calls = [];
      const x = await call({ op: 'mail_probe', agent: 'main-chat', why: 'hazard mails do not arrive', kind });
      const m = sent[0] && sent[0].message, to = m ? m.toRecipients.map((r) => r.emailAddress.address) : [];
      check('mail_probe ' + kind + ': one mail, only to the connected account, no copies, kept in Sent Items, ids answered',
        x.json.ok === true && x.json.status === 202 && x.json.request_id === 'rq-1' && sent.length === 1 && to.length === 1 && to[0] === x.json.to && !(m.ccRecipients && m.ccRecipients.length) && !(m.bccRecipients && m.bccRecipients.length) && sent[0].saveToSentItems === true && m.subject.indexOf('probe ' + kind) > 0, x.json);
      if (kind === 'image') check('mail_probe image: one inline JPEG with the cid the html shows', m && m.attachments && m.attachments.length === 1 && m.attachments[0].isInline === true && m.body.content.indexOf('cid:' + m.attachments[0].contentId) >= 0);
      else check('mail_probe ' + kind + ': no attachment', m && !m.attachments);
    }
    sent = [];
    let x = await call({ op: 'mail_probe', agent: 'main-chat', why: 'x', kind: 'plain', to: 'someone@else.com' });
    check('mail_probe: a recipient field is refused, nothing sent', x.json.ok === false && /field not allowed: to/.test(x.json.error) && sent.length === 0, x.json);
    x = await call({ op: 'mail_probe', agent: 'main-chat', why: 'x', kind: 'bulk' });
    check('mail_probe: an unknown kind is refused, nothing sent', x.json.ok === false && /kind/.test(x.json.error) && sent.length === 0, x.json);
  }

  console.log('\n4e2. od_mkdir: one new empty folder inside an existing one, never replacing (18/10/2026)');
  {
    const PAR = '07_env/water';
    let drive = {};
    const reset = () => { drive = { [OD_ROOT + PAR]: { id: 'p1', folder: {} }, [OD_ROOT + PAR + '/old']: { id: 'o1', folder: {} }, [OD_ROOT + PAR + '/a.pdf']: { id: 'f1', file: {} } }; };
    graph = async (url, opt = {}) => {
      const m = /\/root:\/([^?]*)/.exec(url);
      if (m) { const path = m[1].split('/').map(decodeURIComponent).join('/'); const it = drive[path]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      const c = /\/items\/([^/]+)\/children$/.exec(url);
      if (c && opt.method === 'POST') {
        const b = JSON.parse(opt.body), dir = Object.keys(drive).find((k) => drive[k].id === decodeURIComponent(c[1]));
        if (!dir || drive[dir + '/' + b.name]) return new Response('{}', { status: 409 });
        drive[dir + '/' + b.name] = { id: 'n' + Object.keys(drive).length, folder: {} };
        return new Response(JSON.stringify({ webUrl: 'https://x/' + b.name }), { status: 201 });
      }
      return new Response('{}', { status: 400 });
    };
    const base = { op: 'od_mkdir', agent: 'ops-manager', parent: PAR, name: 'analyses', why: 'COA folders for the monthly report' };
    reset(); calls = [];
    let x = await call(base);
    check('created: an empty folder under the parent, one POST with conflictBehavior=fail, nothing else written', x.json.ok && x.json.created === true && !!drive[OD_ROOT + PAR + '/analyses'] && calls.filter((c) => c.method === 'POST' && /\/children$/.test(c.url)).length === 1 && /conflictBehavior/.test(calls.find((c) => /\/children$/.test(c.url)).body) && !calls.some((c) => ['PUT', 'PATCH', 'DELETE'].includes(c.method) && c.url.startsWith('https://graph')), x.json);
    reset(); calls = [];
    x = await call({ ...base, name: 'old' });
    check('a folder with that name already there: nothing created, nothing changed, ok with created=false', x.json.ok && x.json.created === false && x.json.exists === true && !calls.some((c) => c.method === 'POST' && /\/children$/.test(c.url)), x.json);
    x = await call({ ...base, name: 'a.pdf' });
    check('a FILE with that name: nothing created, ok:false so the caller does not go on as if the folder is there (24/12/2026)', x.json.ok === false && x.json.created === false && x.json.exists === false && /not a folder/.test(x.json.error), x.json);
    reset();
    x = await call({ ...base, parent: '07_env/missing' });
    check('parent that does not exist: refused, nothing created', !x.json.ok && /parent 404/.test(x.json.error) && Object.keys(drive).length === 3, x.json);
    { // retro 02/11/2026 (b): the Claude Log wrapper run through onRequest, not a regex on its source
      const { CLAUDE_LOG_Q } = await import('./_build/_claudelog.mjs');
      const qn = () => { try { return JSON.parse(state[CLAUDE_LOG_Q] || '[]').length; } catch (e) { return -1; } };
      reset(); const n0 = qn(); const ok1 = await call({ ...base, name: 'logq1' }); const n1 = qn();
      const bad = await call({ ...base, parent: '07_env/missing' }); const n2 = qn();
      check('Claude Log (run, retro 02/11/2026 (b)): a write that answers ok:true queues one line, an ok:false answer with status 200 queues none',
        ok1.json.ok && n1 === n0 + 1 && bad.status === 200 && !bad.json.ok && n2 === n1, { n0, n1, n2, bad: bad.status });
      reset();
    }
    x = await call({ ...base, parent: PAR + '/a.pdf' });
    check('parent that is a file: refused', !x.json.ok && x.json.error === 'parent is not a folder', x.json);
    check('parent with .., empty, too deep, in the old-versions / to-delete / ARCHIVE folders, the mail inbox or the request folder: refused',
      ['../x', '', 'a/b/c/d/e/f', '_גרסאות קודמות', 'x/למחיקה/y', 'ARCHIVE/z', OD_INBOX, OD_INBOX + '/' + OD_SKIP, OD_REQ].every((pp) => !!odMkdirCheck({ ...base, parent: pp }).error) && OD_MKDIR_DEPTH === 5);
    check('name with a slash, .., a dot start, a forbidden character, a protected folder name, spaces at the edge or too long: refused',
      ['a/b', '..', '.hidden', 'a:b', 'a*', 'למחיקה', 'ARCHIVE', '_גרסאות קודמות', OD_INBOX, OD_REQ, ' x', 'x ', 'x'.repeat(121), ''].every((n) => !!odMkdirCheck({ ...base, name: n }).error));
    check('a normal Hebrew name with spaces: allowed, the paths stay inside the safety folder', odMkdirCheck({ ...base, name: '\u05d0\u05e0\u05dc\u05d9\u05d6\u05d5\u05ea \u05dc\u05d3\u05d9\u05d5\u05d5\u05d7' }).parent === OD_ROOT + PAR && !odMkdirCheck({ ...base, name: '\u05d0\u05e0\u05dc\u05d9\u05d6\u05d5\u05ea \u05dc\u05d3\u05d9\u05d5\u05d5\u05d7' }).error);
    check('why missing, a bad agent name, or an extra field: refused, nothing created', (await call({ ...base, why: '' })).status === 400 && (await call({ ...base, agent: 'Bad' })).status === 400 && (await call({ ...base, extra: 1 })).status === 400 && !Object.keys(drive).some((k) => k.endsWith('/analyses')));
    check('without the key: 403, nothing created', (await call(base, 'nope')).status === 403 && !Object.keys(drive).some((k) => k.endsWith('/analyses')));
    graph = async () => new Response('{}', { status: 500 });
    // od_dedupe through the handler (25/10/2026): Graph answers for two files, one made by this server's app
    {
      const E = { ...ENV, ONEDRIVE_CLIENT_ID: 'APP' };
      let items, deleted;
      const mk = () => { deleted = []; items = { 'a (1).pdf': { id: 'i1', size: 10, file: { hashes: { quickXorHash: 'h' } }, createdBy: { application: { id: 'APP' } } },
        'a.pdf': { id: 'i2', size: 10, file: { hashes: { quickXorHash: 'h' } }, createdBy: { user: { displayName: 'M' } } } }; };
      graph = async (url, opt) => {
        if ((opt.method || 'GET') === 'DELETE') { deleted.push(decodeURIComponent(url.split('/items/')[1])); return new Response(null, { status: 204 }); }
        const name = decodeURIComponent(url.split('?')[0].split('/').pop());
        return items[name] ? new Response(JSON.stringify(items[name]), { status: 200 }) : new Response('{}', { status: 404 });
      };
      const D = { op: 'od_dedupe', agent: 'routine-wa-assistant', why: 'the same form saved twice', path: '02_x/a (1).pdf', keep: '02_x/a.pdf' };
      mk(); delete state.od_deleted;
      let x = await call(D, 'k-123', 'POST', E);
      const log = JSON.parse(state.od_deleted || '[]');
      check('od_dedupe: the copy this server made, same hash and size: one DELETE of that item (recycle bin), and a line in od_deleted', x.json.ok && x.json.bin && deleted.join() === 'i1'
        && log.length === 1 && log[0].path === '02_x/a (1).pdf' && log[0].kept === '02_x/a.pdf' && log[0].agent === 'routine-wa-assistant', { j: x.json, deleted, log });
      // 15/11/2026 (ideas-lab 12): od_deleted through stateCas. A deletion logged between our read and our write is kept.
      { mk(); state.od_deleted = '[]'; stateVer.od_deleted = 'v-od0';
        let hit = 0; const racer = (k) => { if (k !== 'od_deleted') { raceOnce = racer; return; } hit++; state[k] = JSON.stringify([{ at: new Date().toISOString(), path: '02_y/meanwhile.pdf' }]); stateVer[k] = 'v-od-other'; };
        raceOnce = racer;
        const rx = await call(D, 'k-123', 'POST', E);
        raceOnce = null;
        const dl = JSON.parse(state.od_deleted || '[]').map((y) => y.path);
        check('cas: od_dedupe keeps a deletion logged in between (before: the old list was written over it)', rx.json.ok && hit === 1 && dl.includes('02_y/meanwhile.pdf') && dl.includes('02_x/a (1).pdf') && dl.length === 2, { j: rx.json, dl, hit });
        check('pure: calLogAdd with a max keeps that many', JSON.parse(calLogAdd(JSON.stringify(Array.from({ length: 250 }, (_, i) => ({ i }))), { a: 0 }, 200)).length === 200);
        delete stateVer.od_deleted; }
      mk(); items['a (1).pdf'].createdBy = { user: { displayName: 'M' } };
      x = await call(D, 'k-123', 'POST', E);
      check('od_dedupe: a file Michael made: refused, nothing deleted', !x.json.ok && x.json.error === 'not created by the server' && deleted.length === 0, x.json);
      mk(); items['a.pdf'].file.hashes.quickXorHash = 'g';
      x = await call(D, 'k-123', 'POST', E);
      check('od_dedupe: different content: refused, nothing deleted', !x.json.ok && x.json.error === 'content differs' && deleted.length === 0, x.json);
      mk(); delete items['a.pdf'];
      x = await call(D, 'k-123', 'POST', E);
      check('od_dedupe: the kept file is not there: refused, nothing deleted', !x.json.ok && /^keep 404/.test(x.json.error) && deleted.length === 0, x.json);
      mk();
      x = await call(D, 'k-123', 'POST', ENV);
      check('od_dedupe: no app id in the environment: refused, nothing deleted', !x.json.ok && x.json.error === 'not created by the server' && deleted.length === 0, x.json);
      { mk(); let keepReads = 0; const g0 = graph;
        graph = async (url, opt) => { if ((opt.method || 'GET') === 'GET' && /a\.pdf/.test(decodeURIComponent(url)) && ++keepReads > 1) items['a.pdf'] = { ...items['a.pdf'], id: 'i9' }; return g0(url, opt); };
        x = await call(D, 'k-123', 'POST', E);
        check('od_dedupe run: the kept copy is replaced between the first read and the delete = refused, nothing deleted (was a source check; 26/10/2026 retro)', !x.json.ok && /keep changed/.test(x.json.error) && deleted.length === 0 && keepReads >= 2, { j: x.json, keepReads });
        graph = g0; }
      check('od_dedupe: an extra field or no key: refused', (await call({ ...D, force: true }, 'k-123', 'POST', E)).status === 400 && (await call(D, 'nope', 'POST', E)).status === 403 && deleted.length === 0);
      graph = async () => new Response('{}', { status: 500 });
    }
  }

  console.log('\n4f2. mail_draft: one request file for the draft flow (20/10/2026: the 365 connector is read only)');
  {
    let puts = [];
    graph = async (url, opt = {}) => {
      if (opt.method === 'PUT') { puts.push({ url: decodeURIComponent(url), body: opt.body }); return new Response(JSON.stringify({ size: String(opt.body).length }), { status: 201 }); }
      return new Response('{}', { status: 400 });
    };
    const D = { op: 'mail_draft', agent: 'dev', why: 'gas controller cert', to: 'vendor@example.co.il', subject: 'תעודת כיול', body: 'שלום,\nשורה <b>2</b>' };
    let x = await call(D);
    const fj = puts[0] ? JSON.parse(puts[0].body) : {};
    check('one PUT into the draft folder, JSON with to, subject, body and an RTL html (dir and style, 20/10/2026: a thread reply keeps only the style; Arial, 26/10/2026) with <br> and escaped tags', x.json.ok && puts.length === 1 && puts[0].url.indexOf('/root:/' + OD_ROOT + OD_DRAFT + '/') > 0 && fj.to === D.to && fj.subject === D.subject && fj.body === D.body && /^<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px">.*<br>.*&lt;b&gt;2&lt;\/b&gt;<div style=/.test(fj.html), { x: x.json, puts });
    { const made = JSON.parse(state.drafts_made || '[]'); check('the draft is recorded in drafts_made (recipients, subject), so draft_trash can later replace it (26/10/2026)', made[0] && made[0].to === 'vendor@example.co.il' && made[0].subject === 'תעודת כיול' && made[0].reply === false, made[0]); }
    puts = []; await call(D); await call(D); await call({ ...D, subject: 'אחר' });
    check('the same draft twice (a retry after a timeout) goes to the same file name; another draft to another', puts.length === 3 && puts[0].url === puts[1].url && puts[0].url !== puts[2].url && /\/\d{8}-[0-9a-f]{16}\.txt:\/content$/.test(puts[0].url), puts.map((x) => x.url.slice(-40)));
    puts = [];
    puts = []; await call({ ...D, to: 'a@tapugan.co.il, b@tapugan.co.il' });
    const g5 = puts[0] ? JSON.parse(puts[0].body) : {};
    check('two recipients: joined with ";" for the flow', g5.to === 'a@tapugan.co.il;b@tapugan.co.il', g5.to);
    puts = [];
    check('six recipients or one bad address among two: refused', (await call({ ...D, to: 'a@x.co;b@x.co;c@x.co;d@x.co;e@x.co;f@x.co' })).status === 400 && (await call({ ...D, to: 'a@x.co;nope' })).status === 400 && !puts.length);
    check('devEta: fired = built now, within the hour, Israel time (19/11/2026: the runner is off since 01/11/2026)', devEta(Date.parse('2026-11-19T14:59:00Z'), true) === '19/11 17:59' && devEta(Date.parse('2026-11-20T09:00:00Z'), true) === '20/11 12:00');
    check('devEta: not fired = the daily safety net 19:23 Sun-Thu, 3 hours or more ahead', devEta(Date.parse('2026-11-19T10:00:00Z'), false) === '19/11 19:23' && devEta(Date.parse('2026-11-19T15:00:00Z'), false) === '22/11 19:23' && devEta(Date.parse('2026-11-22T06:00:00Z')) === '22/11 19:23');
    { const ours = (n) => Array.from({ length: n }, (_, i) => 'm' + i + '@tapugan.co.il').join(';');
      puts = []; await call({ ...D, to: ours(24), cc: 'worker3@tapugan.co.il' });
      const g24 = puts[0] ? JSON.parse(puts[0].body) : {};
      check('24 managers, all @tapugan.co.il: one draft with all of them (26/10/2026, hearing tests notice)', puts.length === 1 && g24.to.split(';').length === 24 && g24.cc === 'worker3@tapugan.co.il', g24.to);
      puts = [];
      check('31 of ours, or six with one outside address: refused, nothing written', (await call({ ...D, to: ours(31) })).status === 400 && (await call({ ...D, to: ours(5) + ';out@gmail.com' })).status === 400 && (await call({ ...D, cc: ours(5) + ';out@gmail.com' })).status === 400 && !puts.length); }
    check('the logo under the signature, from the site', /<img src="https:\/\/tapugan-safety\.pages\.dev\/logo\.jpg" width="120" height="80"/.test(fj.html), fj.html.slice(-300));
    check('his Outlook signature (SITE.signature) is added once at the end', fj.html.endsWith(SITE.signature + '</div>') && fj.html.split('0547940073').length === 2, fj.html.slice(-200));
    puts = [];
    await call({ ...D, body: 'שלום,\nאבקש תעודה.\n\nתודה,\n' + SITE.owner + '\nממונה בטיחות, תעשיות תפוגן' });
    const g = puts[0] ? JSON.parse(puts[0].body) : {};
    check('a typed sign-off (his name, the role line and the closing "thanks") is dropped, the signature replaces it', g.body === 'שלום,\nאבקש תעודה.' && g.html.split(SITE.owner).length === 2, g);
    puts = [];
    await call({ ...D, body: 'שלום,\nנא לתאם.\nבברכה,\n' + SITE.owner });
    const g2 = puts[0] ? JSON.parse(puts[0].body) : {};
    check('a "regards" line before his name goes too (the signature opens with it)', g2.body === 'שלום,\nנא לתאם.', g2.body);
    // 21/10/2026, the form 16 draft to the maintenance coordinator: "...? תודה, מיכאל." on the last line, then the signature.
    puts = [];
    await call({ ...D, body: 'היי,\nאפשר לתאם איתם מועד? תודה, מיכאל.' });
    const sg1 = puts[0] ? JSON.parse(puts[0].body) : {};
    // the opening line follows the clock (greetByHour, "hi" or "good morning"); only the end is checked here
    check('an inline "thanks, <first name>." at the end of the last line is cut', typeof sg1.body === 'string' && sg1.body.split('\n').length === 2 && sg1.body.split('\n')[1] === 'אפשר לתאם איתם מועד?', sg1.body);
    puts = [];
    await call({ ...D, body: 'שלום,\nנא לתאם.\nתודה,\nמיכאל' });
    const sg2 = puts[0] ? JSON.parse(puts[0].body) : {};
    check('the first name alone on its own line goes too', sg2.body === 'שלום,\nנא לתאם.', sg2.body);
    puts = [];
    await call({ ...D, body: 'שלום,\nמיכאל מהבטיחות ביקש תעודה.' });
    const sg3 = puts[0] ? JSON.parse(puts[0].body) : {};
    check('his name inside a sentence stays', sg3.body === 'שלום,\nמיכאל מהבטיחות ביקש תעודה.', sg3.body);
    puts = [];
    await call({ ...D, body: SITE.owner + ' ביקש לבדוק את הבקר.\nשורה 2\nשורה 3\nשורה 4\nשורה 5' });
    const g3 = puts[0] ? JSON.parse(puts[0].body) : {};
    puts = []; await call({ ...D, body: 'שלום,\nתודה על המענה המהיר.\nתודה,\n' });
    const g4 = puts[0] ? JSON.parse(puts[0].body) : {};
    check('a closing "thanks," without his name goes too; "thanks" inside a sentence stays', g4.body === 'שלום,\nתודה על המענה המהיר.', g4.body);
    check('his name early in the text (not in the last 4 lines) stays', g3.body.indexOf(SITE.owner) === 0, g3.body);
    puts = [];
    check('a bad address, an empty subject or body, a bad cc (cc allowed since 20/10/2026), or an extra field (send): refused, nothing written',
      (await call({ ...D, to: 'x@y' })).status === 400 && (await call({ ...D, subject: '' })).status === 400 && (await call({ ...D, body: '' })).status === 400
      && (await call({ ...D, cc: 'not-an-address' })).status === 400 && (await call({ ...D, send: true })).status === 400 && !puts.length);
    check('without the key: 403', (await call(D, 'nope')).status === 403 && !puts.length);
  }

  console.log('\n4e1. devInboxTold (25/10/2026): a wa_me with ref "dev <id>" marks the request told');
  {
    const L = JSON.stringify([{ id: 'dev-20261025104303-0jox', status: 'open' }, { id: 'dev-20261025090000-aaaa', status: 'done' }]);
    const t = devInboxTold(L, 'dev dev-20261025104303-0jox', '2026-10-25T12:00:00Z');
    check('told: the open one gets told_at', t && t[0].told_at === '2026-10-25T12:00:00Z' && !t[1].told_at, t);
    check('told: a done one, an unknown id, another ref or bad state = null', devInboxTold(L, 'dev dev-20261025090000-aaaa', 'x') === null && devInboxTold(L, 'dev dev-20261025000000-zzzz', 'x') === null && devInboxTold(L, 'mail-triage', 'x') === null && devInboxTold('x', 'dev dev-20261025104303-0jox', 'x') === null && !DEV_REF.test('dev x'));
  }

  console.log('\n4e0. approval needs buttons; dev_request times in Israel (25/10/2026)');
  {
    const B = '\u05d1\u05e6\u05e2';
    check('a question offering ' + B + ' with no choices = blocked; with choices, or no question, or another word = passes',
      asksApprovalNoButtons('\u05dc\u05d4\u05d6\u05d9\u05d6?\n1. ' + B + '\n2. \u05dc\u05d0', null) && !asksApprovalNoButtons('\u05dc\u05d4\u05d6\u05d9\u05d6?\n1. ' + B, [B, '\u05dc\u05d0'])
      && !asksApprovalNoButtons('\u05d0\u05d7\u05e8\u05d9 ' + B + ' \u05e9\u05dc\u05da \u05d4\u05d6\u05d6\u05ea\u05d9.', null) && !asksApprovalNoButtons('\u05de\u05d1\u05e6\u05e2\u05d9\u05dd \u05d4\u05e9\u05d1\u05d5\u05e2?', null));
    check('"\u05dc\u05d1\u05e6\u05e2?" with no buttons is blocked too (26/10/2026: a calendar move hung on it)', asksApprovalNoButtons('\u05dc\u05d4\u05d6\u05d9\u05d6 \u05dc\u05e8\u05d1\u05d9\u05e2\u05d9. \u05dc\u05d1\u05e6\u05e2?', null) && asksApprovalNoButtons('\u05e9\u05d0\u05d1\u05e6\u05e2?', undefined) && !asksApprovalNoButtons('\u05de\u05d1\u05e6\u05e2\u05d9\u05dd?', null));
    check('mail_draft of the assistant to someone else needs "checked" with Sent Items; to Michael himself or another agent: no', !!draftSentGate({ agent: 'routine-wa-assistant', to: 'igal@x.co.il' }) && draftSentGate({ agent: 'routine-wa-assistant', to: 'igal@x.co.il', thread_checked: 'no thread: subject words and recipient searched, 12:00 UTC', checked: 'Sent Items RE: x, 06:01 UTC' }) === null && draftSentGate({ agent: 'routine-mail-filing', to: 'igal@x.co.il' }) === null);
    // 29/10/2026: the assistant's draft to someone else is a reply in the thread, or names the search that found none
    {
      const g = (o) => draftThreadGate(Object.assign({ agent: 'routine-wa-assistant', to: 'tzachi@x.co.il' }, o));
      check('draftThreadGate: no reply_to and no thread_checked = refused, and the message says what to do', /thread_checked required/.test(g({}) || '') && /reply_to/.test(g({}) || ''));
      check('draftThreadGate: reply_to (the draft stays in the thread) or "no thread: <what was searched>" passes', g({ reply_to: 'AAMkAD' + 'x'.repeat(40) }) === null && g({ thread_checked: 'no thread: subject Hearing tests and tzachi, 12:00 UTC' }) === null);
      check('draftThreadGate: a bare "no thread" with nothing searched, or "found" without reply_to, is refused', !!g({ thread_checked: 'no thread' }) && !!g({ thread_checked: 'found the thread' }) && !!g({ thread_checked: 'no thread: ' }));
      check('draftThreadGate: a draft to Michael himself and another agent are not gated', draftThreadGate({ agent: 'routine-wa-assistant', to: SITE.adminEmail }) === null && draftThreadGate({ agent: 'dev', to: 'tzachi@x.co.il' }) === null);
    }
    // 29/10/2026: the draft that was made is compared with the assistant's last WhatsApp message
    {
      const T0 = Date.parse('2026-10-29T12:00:00Z'), AT = '2026-10-29T11:30:00Z';
      const offered = 'להלן הטיוטה:\nשלום צחי, מצורפת הצעת המחיר לבדיקות שמיעה.\nאבקש לאשר עד יום חמישי הקרוב.\nתודה, מיכאל פריילה.';
      const same = 'שלום צחי, מצורפת הצעת המחיר לבדיקות שמיעה.\nאבקש לאשר עד יום חמישי הקרוב.\nתודה, מיכאל פריילה.';
      const edited = 'שלום צחי, מצורפת הצעת המחיר לבדיקות שמיעה.\nאבקש לאשר עד סוף החודש בבקשה.\nתודה, מיכאל פריילה.';
      const r1 = draftVsLastOut(same, offered, AT, T0), r2 = draftVsLastOut(edited, offered, AT, T0);
      check('draftVsLastOut: the same text as the last WhatsApp message = same:true', r1 && r1.same === true && r1.pct === 100, r1);
      check('draftVsLastOut: an edited line is named (pct 67, one line changed)', r2 && r2.same === false && r2.pct === 67 && r2.changed.length === 1 && /סוף החודש/.test(r2.changed[0]), r2);
      check('draftVsLastOut: a message about something else (under 30%), an old one (over 3 hours), a short draft, or no message = null', draftVsLastOut(same, 'בוקר טוב, מזג האוויר היום נעים ואין תפוגות דחופות', AT, T0) === null && draftVsLastOut(same, offered, '2026-10-29T08:00:00Z', T0) === null && draftVsLastOut('שלום\nתודה', offered, AT, T0) === null && draftVsLastOut(same, '', AT, T0) === null && draftVsLastOut(same, offered, '', T0) === null);
      // the real draft of 29/10/2026 (hearing tests): a greeting and ONE long line, which the first version (3 lines of 15) did not compare at all
      const realOffer = 'הצעה לטיוטה לצחי:\n\nהיי צחי,\nמצורפת הצעת המחיר של אורתופון לבדיקות השמיעה בניידת, 03-04/01/2027: 130 עובדים, 45 ש"ח בדיקה ו-20 ש"ח החתמת פנקס, סה"כ 8,450 ש"ח לפני מע"מ (9,971 כולל). מדיטון יקרה ב-15,250 ש"ח. הזמנת הרכש הונפקה ב-28/10.\n\nשים לב: ההצעה כבר נשלחה לצחי ב-25/10.';
      const realBody = 'היי צחי,\nמצורפת הצעת המחיר של אורתופון לבדיקות השמיעה בניידת, 03-04/01/2027: 130 עובדים, 45 ש"ח בדיקה ו-20 ש"ח החתמת פנקס, סה"כ 8,450 ש"ח לפני מע"מ (9,971 כולל). מדיטון יקרה ב-15,250 ש"ח. הזמנת הרכש הונפקה ב-28/10.';
      const rr = draftVsLastOut(realBody, realOffer, AT, T0), rr2 = draftVsLastOut(realBody.replace('15,250', '16,000'), realOffer, AT, T0);
      check('draftVsLastOut: the real draft (a greeting and one long line) is compared sentence by sentence: same, and a changed price is named', rr && rr.same === true && rr2 && rr2.same === false && /16,000/.test(rr2.changed.join(' ')), { rr, rr2 });
      check('draftVsLastOut: quotes, bold marks and line breaks do not count as a difference', (draftVsLastOut('**שלום צחי, מצורפת** הצעת המחיר לבדיקות שמיעה.\n"אבקש לאשר עד יום חמישי הקרוב."\nתודה, מיכאל פריילה.', offered, AT, T0) || {}).same === true);
      check('mail_draft returns vs_last_out from wa_last_out and never blocks on it', /draftVsLastOut\(body\.body, lv\.text, lv\.at, Date\.now\(\)\)/.test(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')) && /vs \? \{ vs_last_out: vs/.test(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')));
    }
    check('"cannot" / "no permission" / "system admin" with no automation is refused; with a flow or a reason it passes (31/10/2026)', refusesWithoutFlow('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d1\u05d0\u05ea\u05e8 iso') && refusesWithoutFlow('\u05d0\u05d9\u05df \u05dc\u05d9 \u05d4\u05e8\u05e9\u05d0\u05d4, \u05e6\u05e8\u05d9\u05da \u05de\u05e0\u05d4\u05dc \u05de\u05e2\u05e8\u05db\u05ea') && !refusesWithoutFlow('\u05d0\u05d9\u05df \u05dc\u05d9 \u05d4\u05e8\u05e9\u05d0\u05d4, \u05d0\u05d1\u05dc \u05d6\u05e8\u05d9\u05de\u05d4 10 \u05e2\u05d5\u05e9\u05d4 \u05d0\u05ea \u05d6\u05d4') && !refusesWithoutFlow('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05d3\u05e8\u05da \u05d4\u05e9\u05e8\u05ea; \u05d4\u05e2\u05d1\u05e8\u05ea\u05d9 \u05d1\u05e7\u05e9\u05d4 \u05dc\u05d1\u05e0\u05d5\u05ea \u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4') && !refusesWithoutFlow('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d3\u05e2\u05ea. \u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4 \u05dc\u05d0 \u05ea\u05e2\u05d6\u05d5\u05e8 \u05db\u05d0\u05df: \u05d4\u05de\u05d9\u05d3\u05e2 \u05dc\u05d0 \u05db\u05ea\u05d5\u05d1 \u05d1\u05e9\u05d5\u05dd \u05de\u05e7\u05d5\u05dd') && !refusesWithoutFlow('\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d5\u05db\u05e0\u05d4'));
    check('"\u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05d5\u05ea\u05d4" to Michael is refused; "\u05d0\u05e1\u05d5\u05e8 \u05dc\u05de\u05d7\u05d5\u05e7." and "\u05e0\u05de\u05d7\u05e7" are not', asksOwnerToDelete('\u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05d5\u05ea\u05d4 \u05d5\u05dc\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7') && asksOwnerToDelete('\u05ea\u05de\u05d7\u05e7 \u05d0\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d4') && !asksOwnerToDelete('\u05d0\u05e1\u05d5\u05e8 \u05dc\u05de\u05d7\u05d5\u05e7.') && !asksOwnerToDelete('\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e0\u05de\u05d7\u05e7'));
    check('asks Michael to attach by hand is refused (29/10/2026, Infrared draft); a draft line "\u05de\u05e6\u05d5\u05e8\u05e3" and "\u05d0\u05d1\u05e7\u05e9 \u05dc\u05e6\u05e8\u05e3 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1" are not', asksOwnerToAttach('\u05d4\u05d4\u05e6\u05e2\u05d5\u05ea \u05dc\u05d0 \u05de\u05e6\u05d5\u05e8\u05e4\u05d5\u05ea, \u05db\u05d3\u05d0\u05d9 \u05dc\u05e6\u05e8\u05e3 \u05d9\u05d3\u05e0\u05d9\u05ea \u05dc\u05e4\u05e0\u05d9 \u05e9\u05dc\u05d9\u05d7\u05d4.') && asksOwnerToAttach('\u05ea\u05e6\u05e8\u05e3 \u05d1\u05e2\u05e6\u05de\u05da \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5') && !asksOwnerToAttach('\u05e9\u05ea\u05d9 \u05d4\u05d4\u05e6\u05e2\u05d5\u05ea \u05de\u05e6\u05d5\u05e8\u05e4\u05d5\u05ea.') && !asksOwnerToAttach('\u05d0\u05d1\u05e7\u05e9 \u05dc\u05e6\u05e8\u05e3 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d7\u05ea\u05d5\u05dd'));
    const st0 = staleReply('2026-10-25T15:28:05Z', [{ ts: '2026-10-25T15:28:35Z', payload: { text: '1. \u05e8\u05d1\u05d9\u05e2\u05d9 28/10 08:00' } }]);
    check('stale: a newer tap of his = the reply says which message (Israel time) and loses its buttons', st0 && /^\u05dc\u05d2\u05d1\u05d9 \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e9\u05dc\u05da \u05de-17:28:\n$/.test(st0.prefix) && st0.dropChoices === true, st0);
    const st1 = staleReply('2026-10-25T15:27:18Z', [{ ts: '2026-10-25T15:28:05Z', payload: { text: '\u05dc\u05d0 \u05d4\u05d1\u05e0\u05ea \u05d0\u05d5\u05ea\u05d9' } }]);
    check('stale: a newer typed line = labelled, buttons kept; nothing newer or no answers = untouched', st1 && st1.dropChoices === false && staleReply('2026-10-25T15:27:18Z', []) === null && staleReply('', [{ ts: 'x', payload: {} }]) === null && STALE_GAP_MS === 5000);
    // 26/10/2026: two runs answered the same thing (a photo, then "check the picture" 17 s later; the assistant and the dev session)
    const ovRows = [{ ts: '2026-10-24T21:44:56Z', text: 'photo answer from the first run', answers: '2026-10-24T21:43:51Z' }];
    const ov = overlapReply('2026-10-24T21:44:08Z', null, ovRows);
    check('overlap: another run replied after the message this run answers = stopped once, with its time (Israel) and text', ov && ov.hm === '00:44' && /photo answer/.test(ov.text), ov);
    check('overlap: the same run (same answers) is not stopped; a reply before the message is not; no answers and no dev ref = not checked',
      overlapReply('2026-10-24T21:43:51Z', null, ovRows) === null && overlapReply('2026-10-24T21:45:00Z', null, ovRows) === null && overlapReply(null, 'hazard', ovRows) === null);
    check('overlap: a dev session message (ref "dev ...", no answers) is stopped by any assistant reply in the window', !!overlapReply(null, 'dev dev-123', ovRows) && OVERLAP_MS === 180000);
    // 27/12/2026: the run's own wa_file row carries answers, so the wa_me after it is the same run
    const fileRow = [{ ts: '2026-10-24T21:44:56Z', text: 'form.pdf', answers: '2026-10-24T21:43:51Z' }];
    check('overlap: a file of the same run (same answers) does not stop its next wa_me; another run\'s file still does',
      overlapReply('2026-10-24T21:43:51Z', null, fileRow) === null && !!overlapReply('2026-10-24T21:44:08Z', null, fileRow));
    // 28/12/2026: two runs added the same crane note 2 s apart, both with overlap_ok
    const twA = '\u05ea\u05d5\u05e1\u05e4\u05ea \u05e2\u05dc \u05d4\u05de\u05e0\u05d5\u05e3: \u05e9\u05dc\u05d5\u05de\u05d9 \u05d1\u05d9\u05e7\u05e9 \u05de\u05e0\u05d5\u05e3 \u05e7\u05d8\u05df, \u05e2\u05d3 5 \u05d8\u05d5\u05df, \u05dc\u05d0\u05d5\u05dc\u05dd \u05d4\u05e7\u05d9\u05dc\u05d5\u05e4\u05d9\u05dd. \u05d6\u05d5 \u05de\u05e9\u05d0\u05d9\u05ea \u05e9\u05dc 47 \u05d8\u05d5\u05df, \u05db\u05d3\u05d0\u05d9 \u05dc\u05d5\u05d5\u05d3\u05d0 \u05e8\u05e6\u05e4\u05d4.';
    const twB = '\u05d1\u05e0\u05d5\u05e1\u05e3 \u05e2\u05dc \u05d4\u05de\u05e0\u05d5\u05e3: \u05d4\u05e8\u05de\u05d4 5 \u05d8\u05d5\u05df \u05e2\u05d3 13.55 \u05de\u05d8\u05e8. \u05e9\u05dc\u05d5\u05de\u05d9 \u05d1\u05d9\u05e7\u05e9 \u05de\u05e0\u05d5\u05e3 \u05e7\u05d8\u05df \u05d5\u05d6\u05d5 \u05de\u05e9\u05d0\u05d9\u05ea \u05e9\u05dc 47.3 \u05d8\u05d5\u05df, \u05dc\u05d5\u05d5\u05d3\u05d0 \u05e8\u05e6\u05e4\u05d4 \u05d5\u05e4\u05ea\u05d7.';
    const twL = [{ t: 100000, a: 'A', x: twA }];
    check('twin: a second note on the same subject 2 s later from another run is held, even with new numbers', (waTwin(twL, 'B', twB, 102000) || {}).kind === 'flight');
    check('twin: the same words again within a minute are held as said', (waTwin(twL, 'B', twA, 150000) || {}).kind === 'same');
    check('twin: an addition with new information after the 20 s passes; the same run, a minute later and a short line pass',
      waTwin(twL, 'B', twB, 125000) === null && waTwin(twL, 'A', twA, 102000) === null && waTwin(twL, 'B', twA, 161000) === null && waTwin(twL, 'B', '\u05d0\u05d5\u05e9\u05e8, \u05e8\u05e9\u05de\u05ea\u05d9', 102000) === null);
    const twOk = '\u05e9\u05dc\u05d5\u05dd \u05e6\u05d7\u05d9 \u05d2\u05d3\u05d9 \u05e8\u05e0\u05d4 \u05d4\u05ea\u05e1\u05e7\u05d9\u05e8 \u05e9\u05dc \u05d4\u05de\u05dc\u05d2\u05d6\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05d5\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 \u05de\u05d5\u05ea\u05e8\u05ea \u05dc\u05e9\u05d9\u05de\u05d5\u05e9 \u05d4\u05d9\u05d5\u05dd';
    check('twin: the same words with "forbidden" for "allowed", or with "not" added or dropped, are not taken for a repeat',
      waTwin([{ t: 100000, a: 'A', x: twOk }], 'B', twOk.replace('\u05de\u05d5\u05ea\u05e8\u05ea', '\u05d0\u05e1\u05d5\u05e8\u05d4'), 130000) === null
      && waTwin([{ t: 100000, a: 'A', x: '\u05dc\u05d0 ' + twOk }], 'B', twOk, 130000) === null
      && (waTwin([{ t: 100000, a: 'A', x: twOk }], 'B', twOk, 130000) || {}).kind === 'same');
    const twB3 = '\u05e9\u05dc\u05d5\u05dd \u05e6\u05d7\u05d9 \u05d2\u05d3\u05d9 \u05e8\u05e0\u05d4 \u05d4\u05de\u05dc\u05d2\u05d6\u05d4 \u05de\u05d5\u05ea\u05e8\u05ea \u05dc\u05e9\u05d9\u05de\u05d5\u05e9 \u05d1\u05de\u05d7\u05e1\u05df \u05d4\u05d7\u05d5\u05de\u05e8\u05d9\u05dd \u05d4\u05d9\u05d5\u05dd \u05d1\u05d1\u05d5\u05e7\u05e8', tw3 = (old, neu) => (waTwin([{ t: 100000, a: 'A', x: old }], 'B', neu, 130000) || {}).kind || null;
    check('twin regex: 3 real repeats are held (as is, with the "about your message" head, a part after a lead-in)',
      tw3(twB3, twB3) === 'same' && tw3(twB3, '\u05dc\u05d2\u05d1\u05d9 \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e9\u05dc\u05da \u05de-11:52: ' + twB3) === 'same' && tw3('\u05d1\u05d3\u05e7\u05ea\u05d9: ' + twB3, twB3) === 'same');
    check('twin regex: 3 real lines that say the opposite pass (after "lo", "ein", "veeino")',
      tw3('\u05dc\u05d0 ' + twB3, twB3) === null && tw3('\u05d0\u05d9\u05df ' + twB3, twB3) === null && tw3('\u05d5\u05d0\u05d9\u05e0\u05d5 ' + twB3, twB3) === null);
    check('twin: a "not" or "forbidden" earlier in the same sentence says the opposite and passes',
      ['\u05d0\u05dc ', '\u05d0\u05dc: ', '\u05d0\u05e1\u05d5\u05e8 ', '\u05d0\u05e1\u05d5\u05e8 \u05d1\u05e9\u05d5\u05dd \u05d0\u05d5\u05e4\u05df: ', '\u05dc\u05d0 \u05db\u05d3\u05d0\u05d9 ', '\u05d0\u05d9\u05df \u05e6\u05d5\u05e8\u05da ', '\u05d1\u05dc\u05d9 ', '\u05d1\u05dc\u05d9: '].every((p) => tw3(p + twB3, twB3) === null));
    check('twin: a real repeat with a tail, after a question, after a lead-in or after an earlier sentence with "not" is still held',
      [twB3 + ', \u05d5\u05d0\u05e2\u05d3\u05db\u05df \u05de\u05d7\u05e8', '\u05e8\u05d0\u05d9\u05ea? ' + twB3, '\u05db\u05de\u05d5 \u05e9\u05d0\u05de\u05e8\u05ea\u05d9 ' + twB3, '\u05db\u05d3\u05d0\u05d9: ' + twB3, '\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05e8\u05d9\u05e9\u05d5\u05dd. ' + twB3].every((old) => tw3(old, twB3) === 'same'));
    check('twin: a "forbidden:" heading on its own line, and a "not" written with niqqud, still say the opposite',
      ['\u05d0\u05e1\u05d5\u05e8:\n', '\u05d0\u05e1\u05d5\u05e8:\n- ', '\u05dc\u05d0:\n', '\u05dc\u05b9\u05d0 ', '\u05d0\u05b8\u05e1\u05d5\u05bc\u05e8 '].every((p) => tw3(p + twB3, twB3) === null));
    check('twin: a time far in the future holds nothing; a throwing send gives the place back',
      waTwin([{ t: 9e15, a: 'A', x: twOk }], 'B', twOk, 130000) === null && /catch \(x\) \{ if \(place\) await freePlace\(\); throw x; \}/.test(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')));
    check('twin: another subject right after is not held', waTwin(twL, 'B', '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05de\u05d9\u05e8\u05d1 \u05e2\u05dc \u05d7\u05d9\u05d5\u05d1 \u05d4\u05e9\u05e4\u05db\u05d9\u05dd \u05de\u05d5\u05db\u05e0\u05d4 \u05d5\u05de\u05d7\u05db\u05d4 \u05dc\u05da \u05d1\u05ea\u05d9\u05d1\u05d4', 102000) === null);
    check('wa_me takes its place before the send and overlap_ok does not skip it', fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8').indexOf('twin = waTwin(') > 0 && fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8').indexOf('twin = waTwin(') < fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8').indexOf('r = await sendToOwner(env, to, body.text'));
    const before = state.dev_inbox;
    const d = new Date(); d.setUTCHours(10, 43, 0, 0);
    const IL1043 = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const r = await call({ op: 'dev_request', agent: 'routine-wa-assistant', text: 'Michael at 10:43 UTC asked to move an event, test only' });
    const got = JSON.parse(state.dev_inbox || '[]').find((x) => x && x.id === (r.json && r.json.id));
    check('dev_request: "10:43 UTC" is written as Israel time (12:43 in winter, 13:43 in summer)', got && got.text.indexOf(IL1043) >= 0 && !/UTC/.test(got.text), { r: r.json, got });
    state.dev_inbox = before;
  }

  console.log('\n4e2. cal_move (25/10/2026): one JSON file for the flow that moves an event');
  {
    let puts = [];
    graph = async (url, opt = {}) => {
      if (opt.method === 'PUT') { puts.push({ url: decodeURIComponent(url), body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
      return new Response('{}', { status: 400 });
    };
    const ID = 'AAkALgAAAAAAHYQDEapmEc2byACqAC-EWg0AzWOnlEnvT0Cf1PLfXWwjNwAH4Yc40gAA';
    const D = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const ok = { op: 'cal_move', agent: 'routine-wa-assistant', why: 'course day moved', id: ID, subject: 'x course', start: D + 'T08:00', end: D + 'T15:00', approved: '\u05d1\u05e6\u05e2' };
    delete state[CAL_MOVED_KEY];
    const direct = await call(ok);
    check('an HTTP call to cal_move or cal_invite = 403, nothing written: only his tap runs them (26/10/2026 retro: "\u05d1\u05e6\u05e2" was text the assistant writes)', direct.status === 403 && /cal_move_ask/.test(direct.json.error) && (await call(Object.assign({}, ok, { op: 'cal_invite' }))).status === 403 && !puts.length && !state[CAL_MOVED_KEY] && CAL_SERVER_ONLY.join() === 'cal_move,cal_invite', direct.json);
    const x = await callIn(ok);
    const f = puts[0] && JSON.parse(puts[0].body);
    check('written: one PUT into the move folder, id and Israel wall clock with seconds', x.json.ok && puts.length === 1 && puts[0].url.indexOf('/root:/' + OD_ROOT + OD_CAL_MOVE + '/') > 0 && f.id === ID && f.start === D + 'T08:00:00' && f.end === D + 'T15:00:00' && f.tz === 'Israel Standard Time', { x: x.json, puts });
    check('the file is plain JSON text, no BOM (the flow parses it with json(trim(string(...))), which keeps a BOM)', typeof puts[0].body === 'string' && puts[0].body.charCodeAt(0) === 123, puts[0] && puts[0].body);
    check('logged in cal_moved, readable by state_get', String(state[CAL_MOVED_KEY] || '').indexOf(D + 'T08:00') >= 0 && STATE_READ.indexOf(CAL_MOVED_KEY) >= 0, state[CAL_MOVED_KEY]);
    // 13/11/2026 (ideas-lab 12, one key per PR): cal_moved through stateCas. A move logged between our read and our write is kept.
    { const cmBefore = state[CAL_MOVED_KEY], cmVer = stateVer[CAL_MOVED_KEY];
      state[CAL_MOVED_KEY] = '[]'; stateVer[CAL_MOVED_KEY] = 'v-cm0';
      let hit = 0; const racer = (k) => { if (k !== CAL_MOVED_KEY) { raceOnce = racer; return; } hit++; state[k] = JSON.stringify([{ at: new Date().toISOString(), subject: 'a move logged meanwhile', file: 'other.txt' }]); stateVer[k] = 'v-cm-other'; };
      raceOnce = racer;
      const cm = await callIn(Object.assign({}, ok, { subject: 'race course' }));
      raceOnce = null;
      const cl = JSON.parse(state[CAL_MOVED_KEY]).map((x) => x.subject);
      check('cas: cal_move keeps a move logged in between (before: the old list was written over it)', cm.json.ok === true && hit === 1 && cl.includes('a move logged meanwhile') && cl.includes('race course') && cl.length === 2, { j: cm.json, cl, hit });
      check('pure: calLogAdd puts the new line on top, keeps CAL_MOVED_MAX, and a broken row starts a new list', JSON.parse(calLogAdd('[{"a":1}]', { a: 2 }))[0].a === 2 && JSON.parse(calLogAdd(JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ i }))), { a: 0 })).length === 30 && calLogAdd('{bad', { a: 1 }) === '[{"a":1}]' && calLogAdd('{"x":1}', { a: 1 }) === '[{"a":1}]');
      state[CAL_MOVED_KEY] = cmBefore; stateVer[CAL_MOVED_KEY] = cmVer; if (cmBefore === undefined) { delete state[CAL_MOVED_KEY]; delete stateVer[CAL_MOVED_KEY]; }
    }
    // 24/12/2026 (refutation of #3780): the same move of the same question is one file, never written over
    { const g0 = graph, files = {}, cm0 = state[CAL_MOVED_KEY];
      graph = async (url, opt = {}) => {
        if (opt.method !== 'PUT') return new Response('{}', { status: 400 });
        const nm = decodeURIComponent(url).split('/').slice(-2).join('/');
        if (files[nm]) return new Response(JSON.stringify({ error: { code: 'nameAlreadyExists', message: 'An item with the same name already exists under the parent' } }), { status: 409 });
        files[nm] = opt.body; return new Response(JSON.stringify({ size: 10 }), { status: 201 });
      };
      const R = Object.assign({}, ok, { req: 'ab12cd34' }), a = await callIn(R), b = await callIn(R), c = await callIn(Object.assign({}, R, { req: 'zz99zz99' })), d2 = await callIn(Object.assign({}, R, { end: D + 'T16:00' }));
      const n = Object.keys(files);
      check('cal_move with req: a second write of the same move is the same file (ok, already), logged once; another question or another hour is another file', a.json.ok && !a.json.already && b.json.ok && b.json.already === true && b.json.file === a.json.file && c.json.ok && d2.json.ok && n.length === 3 && n.every((x) => /^mv-[a-z0-9]{8}-[0-9a-f]{16}\.txt:?/.test(x) && x.indexOf('conflictBehavior=fail') > 0) && String(state[CAL_MOVED_KEY]).split(a.json.file.split('/').pop()).length === 2, { a: a.json, b: b.json, n });
      graph = async () => new Response(JSON.stringify({ error: { message: 'The resource is locked' } }), { status: 409 });
      check('cal_move: a 409 that is not "exists" is a failure, and a bad req is refused', !(await callIn(R)).json.ok && (await callIn(Object.assign({}, ok, { req: '../x' }))).status === 400);
      graph = g0; state[CAL_MOVED_KEY] = cm0; }
    puts = [];
    const bad = async (o) => (await callIn(Object.assign({}, ok, o))).status === 400;
    check('refused, nothing written: no "\u05d1\u05e6\u05e2", end before start, a past day, a bad time, a bad id, an extra field', await bad({ approved: 'ok' }) && await bad({ end: D + 'T07:00' }) && await bad({ start: '2020-01-01T08:00', end: '2020-01-01T09:00' }) && await bad({ start: D + ' 08:00' }) && await bad({ id: ID + '?x' }) && await bad({ attendees: 'a@b' }) && !puts.length);
    check('pure: "today" is the Israel date: 00:30 Israel on 02/11 refuses 01/11 (a UTC date let it through; 26/10/2026 retro)', calMoveCheck(Object.assign({}, ok, { start: '2099-11-01T08:00', end: '2099-11-01T09:00' }), Date.parse('2099-11-01T22:30:00Z')).error === 'start in the past' && !calMoveCheck(Object.assign({}, ok, { start: '2099-11-02T08:00', end: '2099-11-02T09:00' }), Date.parse('2099-11-01T22:30:00Z')).error);
    { // cal_invite (26/10/2026, Michael: "a real invite after do it")
      const inv = { op: 'cal_invite', agent: 'routine-wa-assistant', why: 'annual training', subject: 'Annual training', start: D + 'T11:00', end: D + 'T12:00', to: 'a@tapugan.co.il;b@tapugan.co.il', cc: 'c@tapugan.co.il', location: 'Tapugan', body: 'line 1\n<b>x</b>', approved: '1. \u05d1\u05e6\u05e2' };
      puts = []; delete state[CAL_INVITED_KEY];
      const y = await callIn(inv);
      const ev = puts[0] && JSON.parse(puts[0].body).event;
      check('cal_invite: one PUT into the invite folder with a Graph event (Israel time, required and optional attendees, location, escaped RTL body)', y.json.ok && puts.length === 1 && puts[0].url.indexOf('/root:/' + OD_ROOT + OD_CAL_INVITE + '/') > 0 && ev.start.dateTime === D + 'T11:00:00' && ev.start.timeZone === 'Israel Standard Time' && ev.attendees.length === 3 && ev.attendees[0].type === 'required' && ev.attendees[2].type === 'optional' && ev.location.displayName === 'Tapugan' && /dir="rtl"/.test(ev.body.content) && /line 1<br>&lt;b&gt;/.test(ev.body.content), { y: y.json, ev });
      check('cal_invite logged in cal_invited, readable by state_get', String(state[CAL_INVITED_KEY] || '').indexOf(D + 'T11:00') >= 0 && STATE_READ.indexOf(CAL_INVITED_KEY) >= 0);
      // 15/11/2026 (ideas-lab 12): cal_invited through stateCas. An invite logged between our read and our write is kept.
      { state[CAL_INVITED_KEY] = '[]'; stateVer[CAL_INVITED_KEY] = 'v-ci0';
        let hit = 0; const racer = (k) => { if (k !== CAL_INVITED_KEY) { raceOnce = racer; return; } hit++; state[k] = JSON.stringify([{ at: new Date().toISOString(), subject: 'an invite logged meanwhile', file: 'other.txt' }]); stateVer[k] = 'v-ci-other'; };
        raceOnce = racer;
        const ci = await callIn(Object.assign({}, inv, { subject: 'race invite' }));
        raceOnce = null;
        const il = JSON.parse(state[CAL_INVITED_KEY]).map((x) => x.subject);
        check('cas: cal_invite keeps an invite logged in between (before: the old list was written over it)', ci.json.ok === true && hit === 1 && il.includes('an invite logged meanwhile') && il.includes('race invite') && il.length === 2, { j: ci.json, il, hit });
        delete state[CAL_INVITED_KEY]; delete stateVer[CAL_INVITED_KEY]; }
      puts = [];
      const badI = async (o) => (await callIn(Object.assign({}, inv, o))).status === 400;
      check('cal_invite refused, nothing written: no "\u05d1\u05e6\u05e2", no attendees, six with one outside, 31 of ours, no body, a past day, an extra field (id)', await badI({ approved: 'ok' }) && await badI({ to: '' }) && await badI({ to: 'a@tapugan.co.il;b@tapugan.co.il;c@tapugan.co.il;d@tapugan.co.il;e@tapugan.co.il;x@gmail.com' }) && await badI({ to: Array.from({ length: 31 }, (_, i) => 'm' + i + '@tapugan.co.il').join(';') }) && await badI({ body: '' }) && await badI({ start: '2020-01-01T08:00', end: '2020-01-01T09:00' }) && await badI({ id: 'x' }) && !puts.length);
      { const dv = JSON.parse(calInviteCheck(Object.assign({}, inv, { draft: true }), Date.now()).file).event, nd = JSON.parse(calInviteCheck(Object.assign({}, inv, { draft: 'yes' }), Date.now()).file).event;
        check('cal_invite draft: no attendees (nothing is sent), the addresses open the body, no isDraft (Graph ignored it, 26/10/2026); draft must be true', dv.attendees.length === 0 && dv.body.content.indexOf('a@tapugan.co.il; b@tapugan.co.il') > 0 && dv.body.content.indexOf('c@tapugan.co.il') > 0 && dv.body.content.indexOf('line 1') > dv.body.content.indexOf('______') && !('isDraft' in dv) && nd.attendees.length === 3, dv.body.content.slice(0, 300));
        check('the draft question says nothing is sent until he sends', calInviteAskText({ subject: 'S', start: '2026-11-02T11:00', end: '2026-11-02T12:00', count: 2 }, { draft: true }).indexOf('Outlook') > 0); }
      { // cal_invite_ask: the server asks, only his tap sends (26/10/2026, 15:54: the assistant's own cal_invite was blocked)
        const ask = Object.assign({}, inv, { op: 'cal_invite_ask', who: 'Shlomi, Slava' }); delete ask.approved;
        puts = []; state[CAL_INVITE_ASK_KEY] = undefined;
        const z0 = await call(ask);
        check('cal_invite_ask: a question that did not go out (WhatsApp not configured) keeps nothing (retro 27/10/2026 (c))', z0.json.error === 'whatsapp not configured' && state[CAL_INVITE_ASK_KEY] === undefined, z0.json);
        const z = await callSent(ask);
        const st = JSON.parse(state[CAL_INVITE_ASK_KEY] || 'null');
        check('cal_invite_ask: no file written, the invite kept with an 8-char key, nothing approved', z.json && puts.length === 0 && st && /^[a-z0-9]{8}$/.test(st.k) && st.inv.subject === 'Annual training' && !('approved' in st.inv), { z: z.json, st });
        check('cal_invite_ask refuses approved (only his tap approves) and a bad invite', (await call(Object.assign({}, ask, { approved: '\u05d1\u05e6\u05e2' }))).status === 400 && (await call(Object.assign({}, ask, { to: '' }))).status === 400);
        const tx = calInviteAskText({ subject: 'S', start: '2026-11-02T11:00', end: '2026-11-02T12:00', count: 6 }, { location: 'Tapugan', who: 'Shlomi, Slava', to: 'worker1@tapugan.co.il;ext@evil.com', cc: 'worker4@tapugan.co.il' });
        check('the question: DD/MM/YYYY, hours, location, names, and that do-it sends', tx.indexOf('02/11/2026 11:00-12:00') > 0 && tx.indexOf('Tapugan') > 0 && tx.indexOf('worker1@tapugan.co.il, ext@evil.com, worker4@tapugan.co.il') > 0 && tx.indexOf('(6)') > 0, tx);
        check('the question shows the real to/cc addresses, never the free text who (27/10/2026 retro)', tx.indexOf('Shlomi, Slava') < 0 && tx.indexOf('ext@evil.com') > 0, tx);
        { const rr = async (o) => (await call(Object.assign({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'x' }, o))).status;
          check('wa_me from a caller cannot carry the refs that run a pending action on his tap (calmove:, calinvite:, tourclose:), nor askInternal', await rr({ ref: 'calinvite:ab12cd34' }) === 400 && await rr({ ref: 'calmove:ab12cd34' }) === 400 && await rr({ ref: 'tourclose:th-1' }) === 400 && await rr({ ref: 'calinvite:ab12cd34', askInternal: true }) === 400); }
        check('calInviteRefOf: the reply line or the last message, only calinvite:<8>', calInviteRefOf('x | ref calinvite:ab12cd34 | y', null) === 'ab12cd34' && calInviteRefOf('', { ref: 'calinvite:ab12cd34' }) === 'ab12cd34' && calInviteRefOf('', { ref: 'tourclose:th-1' }) === null && calInviteRefOf('x | ref dev 1 |', { ref: 'calinvite:ab12cd34' }) === null);
      }
      { // 24/11/2026 (dev-20261124132506-p71z): 8 course days in one question, one tap creates all of them
        const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
        const ds = [day(30), day(10), day(20)];
        const r = calInviteRuns(Object.assign({}, inv, { dates: ds }), Date.now());
        check('calInviteRuns: one run per day, sorted, the same hours, no dates field left', !r.error && r.runs.length === 3 && r.runs[0].start === day(10) + 'T11:00' && r.runs[2].end === day(30) + 'T12:00' && r.runs.every((x) => !('dates' in x)), r);
        { const stored = {}; for (const k of CAL_INVITE_FIELDS) if (inv[k] !== undefined) stored[k] = inv[k];
          const rs = calInviteRuns(Object.assign(stored, { dates: ds }), Date.now());
          check('calInviteRuns: the invite as stored for the tap (no agent, no why) passes (24/11/2026 15:41: every day failed "bad agent name")', !rs.error && rs.runs.length === 3 && !('agent' in rs.runs[0]), rs); }
        check('calInviteRuns: no dates = the one invite as it is', calInviteRuns(inv, Date.now()).runs.length === 1 && calInviteRuns(inv, Date.now()).runs[0].start === inv.start);
        const er = (d) => !!calInviteRuns(Object.assign({}, inv, { dates: d }), Date.now()).error;
        check('calInviteRuns refuses: one day, more than the max, a bad day, a day twice, a past day, not a list', er([day(5)]) && er(Array.from({ length: CAL_INVITE_DATES_MAX + 1 }, (_, i) => day(i + 2))) && er([day(5), '2026-13-40']) && er([day(5), day(5)]) && er([day(5), '2020-01-01']) && er(day(5)));
        const ask = Object.assign({}, inv, { op: 'cal_invite_ask', who: 'managers', dates: ds }); delete ask.approved;
        state[CAL_INVITE_ASK_KEY] = undefined;
        const z = await callSent(ask); const st = JSON.parse(state[CAL_INVITE_ASK_KEY] || 'null');
        check('cal_invite_ask with dates: one pending question that keeps all the days', z.json && st && Array.isArray(st.inv.dates) && st.inv.dates.length === 3, { z: z.json, st });
        check('cal_invite_ask with a bad day: refused, nothing kept', (await call(Object.assign({}, ask, { dates: [day(5), '2020-01-01'] }))).status === 400);
        const tx = calInviteAskText({ subject: 'S', start: '2026-12-30T08:00', end: '2026-12-30T16:00', count: 7 }, { to: 'a@tapugan.co.il', dates: ['2027-01-03', '2026-12-30'] });
        check('the question lists every day DD/MM/YYYY, sorted, and says one meeting per day', tx.indexOf('2 \u05de\u05d5\u05e2\u05d3\u05d9\u05dd') > 0 && tx.indexOf('30/12/2026, 03/01/2027') > 0, tx);
      }
      check('cal_invite pure: no location = no location field', !JSON.parse(calInviteCheck(Object.assign({}, inv, { location: '' }), Date.now()).file).event.location);
    }
    { // 27/10/2026: the mail triage needs the whole thread checked, and "what changed" for an updated quote
      const S = '\u05de\u05d9\u05d9\u05dc\u05d9\u05dd \u05e9\u05de\u05d7\u05db\u05d9\u05dd \u05dc\u05da:\n1. \u05de\u05e0\u05d3\u05d9 (\u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8, 26/10): \u05e2\u05e0\u05d4 \u05e2\u05dc \u05d4\u05d4\u05e0\u05d7\u05d4. \u05d4\u05e6\u05e2\u05d4: \"\u05d0\u05d1\u05d3\u05d5\u05e7 \u05d5\u05d0\u05d7\u05d6\u05d5\u05e8\"', U = '1. \u05e1\u05de\u05d3\u05e8 (\u05d4\u05e6\u05e2\u05d4 \u05e2\u05d3\u05db\u05e0\u05d9\u05ea \u05dc\u05d7\u05ea\u05d9\u05de\u05d4, 26/10): \u05e9\u05dc\u05d7\u05d4 \u05d4\u05e6\u05e2\u05d4 \u05e2\u05d3\u05db\u05e0\u05d9\u05ea.';
      const base = { ref: 'mail-triage', text: S, thread_checked: 'no thread: subject words and recipient searched, 12:00 UTC', checked: 'Sent Items \u05db\u05dc \u05d4\u05e9\u05e8\u05e9\u05d5\u05e8 06:10 UTC' };
      check('triage: a suggested reply with checked naming the thread passes; checked without the thread is refused; another ref is not checked', triageGate(base) === null && !!triageGate({ ...base, thread_checked: 'no thread: subject words and recipient searched, 12:00 UTC', checked: 'Sent Items after 13:03' }) && triageGate({ ...base, ref: 'brief', checked: '' }) === null);
      check('triage: "updated quote" without "what changed" is refused, with it passes', !!triageGate({ ...base, text: U }) && triageGate({ ...base, text: U + ' \u05de\u05d4 \u05d4\u05e9\u05ea\u05e0\u05d4: \u05d8\u05d5\u05df \u05d1\u05d5\u05e6\u05d4 200 \u05dc-190.' }) === null);
      const r = await call({ op: 'wa_me', agent: 'routine-mail-triage', ref: 'mail-triage', text: S, thread_checked: 'no thread: subject words and recipient searched, 12:00 UTC', checked: 'Sent Items after receipt' });
      check('wa_me runs the triage gate (400, nothing sent)', r.status === 400 && /thread/.test(r.json.error), r.json);
    }
    { // 27/10/2026: link_add, the light knowledge graph
      const L = { agent: 'routine-wa-assistant', table: 'equip_inspections', id: '91820f7d61f7', rel: 'quote', ref: 'Trabelsi 3594, 26/10/2026', title: 'new extenders quote' };
      check('linkRow: a good link; a bad table, rel, id, short ref, a line break or no title is refused', !!linkRow(L).row && linkRow(L).row.item_table === 'equip_inspections'
        && !!linkRow({ ...L, table: 'emp' }).error && !!linkRow({ ...L, rel: 'x' }).error && !!linkRow({ ...L, id: 'a b' }).error && !!linkRow({ ...L, ref: 'ab' }).error && !!linkRow({ ...L, ref: 'a\nb c' }).error && !!linkRow({ ...L, title: '' }).error && LINK_RELS.length === 6);
      { // 01/12/2026 (dev-20261201091758-i1qt): PR 3264 let linkRow take 'inc' but the item_links check in the database did not,
        // so the receipt link failed with 23514. Every table linkRow accepts must be in the latest migration that sets the check.
        const fs = await import('node:fs');
        const dir = new URL('../../migrations/', import.meta.url);
        const last = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).filter((t) => /item_links|item_table\s+in/.test(t) && /item_table\s+in\s*\(/.test(t)).pop() || '';
        const allowed = ((last.match(/item_table\s+in\s*\(([^)]*)\)/) || [])[1] || '').match(/'[^']+'/g) || [];
        const tables = ['equip_inspections', 'docs', 'inc'].filter((t) => !!linkRow({ ...L, table: t }).row);
        check('linkRow tables are all allowed by the item_links check in the latest migration', tables.length === 3 && tables.every((t) => allowed.indexOf("'" + t + "'") >= 0), { tables, allowed });
      }
      const before = calls.length;
      const r = await call({ op: 'link_add', ...L });
      const w = calls.slice(before).find((c) => /item_links\?on_conflict=/.test(c.url));
      check('link_add: checks the item exists, then one insert that ignores a duplicate', r.json.ok && w && w.method === 'POST' && JSON.parse(w.body)[0].rel === 'quote', { j: r.json, w });
      check('link_add: an extra field is refused', (await call({ op: 'link_add', ...L, s: 'x' })).status === 400);
      check('linkRow: direction marks and zero-width characters are dropped from ref and title', linkRow({ ...L, ref: 'Tra\u202ebelsi 3594', title: 'new\u200b quote' }).row.ref === 'Trabelsi 3594' && linkRow({ ...L, ref: 'Trabelsi 3594', title: 'new\u200b quote' }).row.title === 'new quote');
      { // pairs (11/11/2026): three refs with a hidden character that must be cleaned, three real refs that must stay as they are
        const dirty = ['02_reports/2026/t\u202e.pdf', '\u200fTrabelsi 3594, 26/10/2026', 'RE: calibration\ufeff quote'];
        const clean = ['02_\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05e6\u05d9\u05d5\u05d3/2026/\u05e1\u05dc \u05d4\u05e8\u05de\u05d4 1.3.pdf', 'Trabelsi 3594, 26/10/2026', 'RE: \u05db\u05d9\u05d5\u05dc \u05d1\u05e7\u05e8 \u05d4\u05d2\u05d6, 29/10/2026'];
        check('linkRow pairs: 3 refs with a hidden character are cleaned, 3 real refs (Hebrew path, quote number, mail subject) are kept as they are',
          dirty.every((r) => { const o = linkRow({ ...L, ref: r }).row.ref; return o !== r && !/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(o); }) && clean.every((r) => linkRow({ ...L, ref: r }).row.ref === r));
      }
      // 11/11/2026: the server writes the link itself when the op already names the item
      const E = { op: 'expiry_set', agent: 'routine-mail-filing', table: 'equip_inspections', id: 'q1', why: 'tasqir 2026', doc: '02_reports/2026/t.pdf', e: '2027-06-01' };
      const a1 = autoLinkRow('expiry_set', E);
      check('autoLinkRow: expiry_set with a document gives a report link on that row; no document, or a table outside the graph, gives none',
        a1 && a1.item_id === 'q1' && a1.rel === 'report' && a1.ref === '02_reports/2026/t.pdf' && a1.title === 'tasqir 2026'
        && autoLinkRow('expiry_set', { ...E, doc: '' }) === null && autoLinkRow('expiry_set', { ...E, table: 'med' }) === null, a1);
      const M = { agent: 'routine-wa-assistant', why: 'ask for a quote', subject: 'Calibration quote', item: { table: 'equip_inspections', id: 'q1' } };
      const a2 = autoLinkRow('mail_draft', M, '11/11/2026'), a3 = autoLinkRow('wa_file', { agent: 'routine-wa-assistant', paths: ['02_reports/2026/t.pdf'], item: { table: 'docs', id: 'd1' } });
      check('autoLinkRow: mail_draft and wa_file link only with "item"; a bad item or an internal id in the title gives none',
        a2 && a2.rel === 'mail' && a2.ref === 'Calibration quote, 11/11/2026' && a3 && a3.rel === 'file' && a3.title === 't.pdf' && a3.item_table === 'docs'
        && autoLinkRow('mail_draft', { ...M, item: undefined }) === null && autoLinkRow('mail_draft', { ...M, item: { table: 'emp', id: 'x' } }) === null
        && autoLinkRow('mail_draft', { ...M, why: 'see trig_01ABCDEFGHJKMNPQRSTVWXYZ' }) === null && autoLinkRow('task_add', M) === null && autoLinkRow('expiry_set', null) === null, { a2, a3 });
      const a4 = autoLinkRow('wa_file', { agent: 'routine-wa-assistant', paths: ['/02_reports//2026/t.pdf '], item: { table: 'docs', id: 'd1' } });
      check('autoLinkRow wa_file: the path is cleaned like draftAttach (same file, same ref), and no file sent = no link (11/11/2026 retro)',
        a4 && a4.ref === '02_reports/2026/t.pdf' && autoLinkRow('wa_file', { agent: 'routine-wa-assistant', paths: [], item: { table: 'docs', id: 'd1' } }) === null, a4);
    }
    { // 27/10/2026: item_card, everything the database knows about one item
      check('cardQuery: trimmed, filter characters dropped, 2-60 characters', cardQuery('  \u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd  ') === '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd' && cardQuery('a,b(c)*') === 'a b c' && cardQuery('x') === null && cardQuery('y'.repeat(61)) === null);
      const L = [{ at: '2026-10-25T00:00:00Z', text: '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd 1650' }, { at: '2026-10-27T00:00:00Z', text: '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd 220' }, { at: '2026-10-26T00:00:00Z', text: 'other' }];
      const got = cardLines(L, '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd', 5, (x) => x.text);
      check('cardLines: only lines that mention it, newest first', got.length === 2 && got[0].text.indexOf('220') > 0, got);
      const r = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd' });
      check('item_card carries facts (the open topics that name q; 15/11/2026)', Array.isArray(r.json.facts), r.json.facts);
      check('item_card answers with the parts and the next step (mail, cross-check, no quote validity); a bad field or a short q is refused', r.json.ok && Array.isArray(r.json.equip) && Array.isArray(r.json.learned) && Array.isArray(r.json.contradictions) && /cross-check/.test(r.json.next)
        && (await call({ op: 'item_card', q: 'x' })).status === 400 && (await call({ op: 'item_card', q: 'abc', table: 'emp' })).status === 400, r.json);
      check('undo_log (whole deleted rows, with free text) is not readable by agents through state_get (29/10/2026 retro)', STATE_READ.indexOf('undo_log') < 0 && STATE_READ.indexOf(DEL_ASK_KEY) < 0);
      { // 29/10/2026 retro: wa_review must keep the NEWEST 300 rows of the week (ascending gave the oldest 300: the last 3 days were never reviewed), oldest first in the answer
        const prev = globalThis.fetch, all = Array.from({ length: 400 }, (_, i) => ({ ts: new Date(Date.UTC(2026, 9, 22) + i * 60000).toISOString(), event_type: i % 2 ? 'assistant' : 'owner_in', text: 'm' + i, title: null, fast: 'false', via: null }));
        globalThis.fetch = async (u, o) => { const su = String(u); if (!/event_type=in\.\(owner_in,assistant,watch\)/.test(su)) return prev(u, o); const desc = /order=ts\.desc/.test(su), lim = Number((/limit=(\d+)/.exec(su) || [])[1] || 1000); const rs = all.slice().sort((a, b) => (desc ? -1 : 1) * a.ts.localeCompare(b.ts)).slice(0, lim); return new Response(JSON.stringify(rs), { status: 200 }); };
        let rv; try { rv = await call({ op: 'wa_review', agent: 'retro' }); } finally { globalThis.fetch = prev; }
        const rr = (rv.json && rv.json.rows) || [];
        check('wa_review: the newest 300 rows, oldest first (the weekly review sees the last days too)', rv.json.ok && rr.length === 300 && rr[299].text === 'm399' && rr[0].text === 'm100' && rr[0].ts < rr[299].ts, { n: rr.length, first: rr[0] && rr[0].text, last: rr[299] && rr[299].text }); }
      { const prev = globalThis.fetch; globalThis.fetch = async (u, o) => (/equip_inspections\?select=id,code/.test(String(u)) ? new Response('boom', { status: 500 }) : prev(u, o));
        let rp; try { rp = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: '\u05de\u05d0\u05e8\u05d9\u05db\u05d9\u05dd' }); } finally { globalThis.fetch = prev; }
        check('item_card: a database read that fails is reported as partial and the next step says not to claim "none found" (28/10/2026 retro)', rp.json.ok && Array.isArray(rp.json.partial) && rp.json.partial.indexOf('equip_inspections') >= 0 && /read failed/.test(rp.json.next) && r.json.partial === undefined, rp.json); }
    }
    { // 15/11/2026 (from anthropics/knowledge-work-plugins legal/vendor-check): the supplier's last invoices on its card
      const prev = globalThis.fetch, seen = [];
      const INV = [{ supplier: 'נגב אקולוגיה בע"מ', num: '501', amount: 1200, currency: 'ILS', received_at: '2026-11-02T08:00:00Z', forwarded_at: null, approved_at: null, has_report: false, chk: true }];
      globalThis.fetch = async (u, o) => { const su = String(u); if (/\/rest\/v1\/invoices\?/.test(su)) { seen.push(su); return new Response(JSON.stringify(INV), { status: 200 }); } return prev(u, o); };
      let rc; try { rc = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: 'נגב אקולוגיה' }); } finally { globalThis.fetch = prev; }
      const iu = decodeURIComponent(seen[0] || '');
      check('item_card: reads the supplier\'s last CARD_INV_N invoices (by supplier name, newest first) and returns them; a known invoice supplier makes it a supplier card',
        rc.json.ok && Array.isArray(rc.json.invoices) && rc.json.invoices.length === 1 && rc.json.invoices[0].num === '501' && /supplier=ilike\.\*נגב אקולוגיה\*/.test(iu) && /order=received_at\.desc/.test(iu) && new RegExp('limit=' + CARD_INV_N + '$').test(iu) && Array.isArray(rc.json.before), [iu, rc.json.invoices]);
      globalThis.fetch = async (u, o) => (/\/rest\/v1\/invoices\?/.test(String(u)) ? new Response('boom', { status: 500 }) : prev(u, o));
      let rf; try { rf = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: 'נגב אקולוגיה' }); } finally { globalThis.fetch = prev; }
      check('item_card: a failed invoices read is partial, not "no invoices"', rf.json.ok && Array.isArray(rf.json.partial) && rf.json.partial.indexOf('invoices') >= 0, rf.json.partial);
    }
    { // 06/11/2026 (ideas-lab 21, the first trial: suppliers only): "last time" on a supplier card, by words only
      const V = 'נגב אקולוגיה', E = 'sales@negev.example';
      const S = { draftsText: [{ at: '2026-11-01T08:00:00Z', to: E, subject: 'RE: פינוי', body: 'שלום' }, { at: '2026-11-03T08:00:00Z', to: 'x@y.example', subject: 'other', body: 'other' }],
        draftsMade: [{ at: '2026-11-01T08:00:30Z', to: E, subject: 'פינוי' }, { at: '2026-10-20T08:00:00Z', to: E, subject: 'הצעה' }],
        quotes: { 'Q-eq-e7-261201': { stage: 'quote', sent: '2026-10-28', quote: '2026-11-02' }, 'Q-eq-e9-261201': { stage: 'sent', sent: '2026-11-05' } },
        promises: [{ at: '2026-11-04T10:00:00Z', status: 'open', text: 'מעקב: טיוטה ל' + V }, { at: '2026-11-05T10:00:00Z', status: 'open', text: 'other' }] };
      const b = cardBefore(S, V, [E], { e7: 'מיכל' }, CARD_BEFORE_N);
      check('cardBefore: the newest 3 of drafts, quotes and promises about the supplier, by name or address; a quote only of the card\'s items; drafts_made of the same draft once', b.length === 3 && b[0].kind === 'promise' && b[1].kind === 'quote' && b[1].at === '2026-11-02' && b[1].item === 'מיכל' && b[2].kind === 'draft' && b[2].body === 'שלום'
        && cardBefore(S, V, [E], {}, 10).filter((x) => x.kind === 'draft').length === 2 && cardBefore({}, V, [], {}, 3).length === 0 && cardBefore({ quotes: [] }, 'zz', [], null, 3).length === 0, b);
      { const Q = { stage: 'sent', sent: '2026-11-01' }, ok = ['Q-eq-e7-261201', 'Q-dc-12-270115', 'Q-eq-a_b-261231'], no = ['Q-xx-e7-261201', 'Q-eq-e7-2612', 'eq-e7-261201'];
        const n1 = (k) => cardBefore({ quotes: { [k]: Q } }, 'zz', [], { e7: 'a', 12: 'b', a_b: 'c' }, 3).length;
        check('cardBefore pairs: a quote_track key Q-eq|dc-<id>-<YYMMDD> of a card item is read (3), anything else is not (3)', ok.every((k) => n1(k) === 1) && no.every((k) => n1(k) === 0), ok.concat(no).map(n1)); }
      const keep = { ...state };
      state.vendor_contacts = JSON.stringify([[V, E]]); state.drafts_text = JSON.stringify(S.draftsText); state.drafts_made = JSON.stringify(S.draftsMade); state.promises = JSON.stringify(S.promises);
      let rv, rn; try { rv = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: V }); rn = await call({ op: 'item_card', agent: 'routine-wa-assistant', q: 'שלום' }); } finally { state = keep; }
      check('item_card on a supplier: "before" with the last events and the next step says to open with "בפעם הקודמת:"; not a supplier = no "before" (the trial is suppliers only)', rv.json.ok && Array.isArray(rv.json.before) && rv.json.before.length === 3 && rv.json.before[0].kind === 'promise' && /בפעם הקודמת/.test(rv.json.next)
        && rn.json.ok && rn.json.before === undefined && !/בפעם/.test(rn.json.next), { v: rv.json.before, n: rn.json.before });
    }
    { // 06/12/2026 (the today tab of /chat): waiting_add / waiting_done, one shared row server_state.waiting; only the record changes
      const keepW = { ...state }; state.waiting = '[]';
      const ttl = '\u05d4\u05d0\u05dd \u05dc\u05ea\u05d9\u05d9\u05e7 \u05d0\u05ea \u05d8\u05e4\u05e1\u05d9 \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4';
      let w1, w2, wd, wb, wk, wr; try {
        w1 = await call({ op: 'waiting_add', agent: 'mail-filing', kind: 'decision', title: ttl, ref: 'hr-1' });
        w2 = await call({ op: 'waiting_add', agent: 'mail-filing', kind: 'decision', title: ttl, ref: 'hr-1' });
        wb = await call({ op: 'waiting_add', agent: 'mail-filing', kind: 'delete-all', title: ttl });
        wk = await call({ op: 'waiting_add', agent: 'mail-filing', kind: 'approval', title: ttl + ' 2' });
        wd = await call({ op: 'waiting_done', id: w1.json.id, agent: 'mail-filing', note: 'ok' });
        wr = JSON.parse(state.waiting);
      } finally { state = keepW; }
      check('waiting_add: a line with an id; the same ref again = the same line (dup), nothing doubled', w1.json.ok && /^w-/.test(w1.json.id) && w2.json.ok && w2.json.dup === true && w2.json.id === w1.json.id && wr.length === 2, { w1: w1.json, w2: w2.json, n: wr.length });
      check('waiting_add: a bad kind is refused with 400', wb.status === 400 && wb.json.ok === false, wb.json);
      check('waiting_done: the agent closes its line (an approval line too), the record keeps who and when', wd.json.ok && wr[0].state === 'done' && wr[0].by === 'mail-filing' && !!wr[0].done_at && wk.json.ok, { wd: wd.json, wr });
    }
    { // 27/10/2026 (Michael: "I asked not to write the quote validity"): refused in wa_me and in a draft
      const V1 = '\u05e0\u05d2\u05d1 \u05d0\u05e7\u05d5\u05dc\u05d5\u05d2\u05d9\u05d4 (\u05d4\u05e6\u05e2\u05d4 \u05de\u05e2\u05d5\u05d3\u05db\u05e0\u05ea, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 29/10/2026): 23,500 \u05e9"\u05d7', V2 = '\u05d0\u05d1\u05e7\u05e9 \u05d4\u05d7\u05dc\u05d8\u05d4 \u05e2\u05d3 \u05d7\u05de\u05d9\u05e9\u05d9, \u05db\u05d9 \u05d6\u05d4 \u05de\u05d5\u05e2\u05d3 \u05d4\u05ea\u05d5\u05e7\u05e3 \u05e9\u05dc \u05d4\u05d4\u05e6\u05e2\u05d4.', OK = '\u05e0\u05d2\u05d1 \u05d0\u05e7\u05d5\u05dc\u05d5\u05d2\u05d9\u05d4: 23,500 \u05e9"\u05d7, \u05d5\u05e2\u05d5\u05d3 190 \u05e9"\u05d7 \u05dc\u05d8\u05d5\u05df \u05d1\u05d5\u05e6\u05d4.';
      check('quote validity: "the quote is valid until", "by Thursday, the validity date" are caught; a certificate valid until and a plain quote line are not', mentionsQuoteValidity(V1) && mentionsQuoteValidity(V2) && !mentionsQuoteValidity(OK) && !mentionsQuoteValidity('\u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05db\u05d9\u05d5\u05dc \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 04/2027.'));
      check('quote validity: a quote line with a colon ("\u05d4\u05e6\u05e2\u05d4: 23,500, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 29/10") is still caught (28/10/2026 retro: an exemption for "\u05d4\u05e6\u05e2\u05d4:" reopened Michael\'s rule)', mentionsQuoteValidity('\u05d4\u05e6\u05e2\u05d4: 23,500 \u05e9"\u05d7, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 29/10') && mentionsQuoteValidity('\u05d4\u05d4\u05e6\u05e2\u05d4: 23,500, \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 29/10'));
      const r1 = await call({ op: 'wa_me', agent: 'routine-mail-triage', text: V1 }), r2 = await call({ op: 'mail_draft', agent: 'dev', why: 'test only', to: 'a@tapugan.co.il', subject: 's', body: V2 });
      check('wa_me and mail_draft refuse a quote validity date (400)', r1.status === 400 && /validity/.test(r1.json.error) && r2.status === 400 && /validity/.test(r2.json.error), { a: r1.json, b: r2.json });
    }
    { // 01/11/2026 (Michael: "teach the assistant so it does not happen again"): "no API credit balance" reached him on WhatsApp
      const said = '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0: \u05d4\u05e9\u05d9\u05e8\u05d5\u05ea \u05d4\u05d7\u05d6\u05d9\u05e8 \u05e9\u05d0\u05d9\u05df \u05d9\u05ea\u05e8\u05ea \u05e7\u05e8\u05d3\u05d9\u05d8 \u05dc-API.';
      const w = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: said });
      check('wa_me: the 01/11 line about API credit is refused, and the error points to ocr_txt', asksApiCredit(said) && w.status === 400 && /ocr_txt/.test(w.json.error), w.json);
      check('..."Rapid" and "capital" are not API (retro 02/11/2026)', !asksApiCredit('\u05d6\u05d9\u05d5\u05d9 \u05e7\u05e8\u05d3\u05d9\u05d8 \u05de\u05e1\u05e4\u05e7 Rapid \u05e6\u05d9\u05d5\u05d3') && !asksApiCredit('\u05e7\u05e8\u05d3\u05d9\u05d8 \u05e1\u05e4\u05e7 capital') && asksApiCredit('\u05d0\u05d9\u05df \u05e7\u05e8\u05d3\u05d9\u05d8 \u05dc-API'));
      check('...a supplier\'s credit on an invoice is not touched', !asksApiCredit('\u05d9\u05ea\u05e8\u05ea \u05e7\u05e8\u05d3\u05d9\u05d8 \u05d0\u05e6\u05dc \u05d4\u05e1\u05e4\u05e7: 1,200 \u05e9\u05d7.'));
    }
    { // 27/10/2026: a line for Michael that asks to load API credit is refused (he decided no on 22/10 and 26/10)
      const ask = '\u05e7\u05e8\u05d3\u05d9\u05d8 \u05d4-API \u05e0\u05de\u05d5\u05da. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d8\u05e2\u05d5\u05df \u05e7\u05e8\u05d3\u05d9\u05d8 \u05d1-console.anthropic.com.', fine = '\u05d4\u05e1\u05e4\u05e7 \u05e0\u05ea\u05df \u05e7\u05e8\u05d3\u05d9\u05d8 \u05e9\u05dc 30 \u05d9\u05d5\u05dd \u05e2\u05dc \u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea.';
      const r = await call({ op: 'agent_report', agent: 'routine-mail-filing', ok: true, line: 'x', for_michael: ask });
      check('agent_report: for_michael asking to load API credit = 400; a line that only mentions credit passes the pure check', r.status === 400 && /ocr_txt/.test(r.json.error) && asksApiCredit(ask) && asksApiCredit('top up at console.anthropic.com \u05e7\u05e8\u05d3\u05d9\u05d8') && !asksApiCredit(fine) && !asksApiCredit(''), r.json);
      const r2 = await call({ op: 'agent_report', agent: 'routine-quality', ok: true, line: 'x', for_michael: '2 \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd \u05d4\u05d2\u05d9\u05e2\u05d5 \u05d4\u05d9\u05d5\u05dd' });
      const r3 = await call({ op: 'agent_report', agent: 'routine-quality', ok: true, line: 'x', for_michael: '2 \u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd \u05d4\u05d2\u05d9\u05e2\u05d5 \u05d4\u05d9\u05d5\u05dd', checked: 'scan p3-4' });
      const r4 = await call({ op: 'dev_done', id: 'dev-x', note: '\u05e0\u05d2\u05de\u05e8 \u05d4\u05e7\u05e8\u05d3\u05d9\u05d8 \u05d1-API, \u05e7\u05e8\u05d9\u05d0\u05ea \u05e1\u05e8\u05d9\u05e7\u05d5\u05ea \u05dc\u05d0 \u05e2\u05d5\u05d1\u05d3\u05ea \u05e2\u05d3 \u05d8\u05e2\u05d9\u05e0\u05d4' });
      check('28/10/2026: for_michael "arrived today" without checked = 400, with checked passes the gate; a dev_done note blaming API credit = 400', r2.status === 400 && /checked/.test(r2.json.error) && r3.status !== 400 && r4.status === 400 && /ocr_txt/.test(r4.json.error), { a: r2.json, b: r3.json, c: r4.json });
    }
    { // lesson 169: an op that takes "approved" from the caller (his words as text the agent writes) runs only from wa-hook
      const src = (await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const takes = [...src.matchAll(/if \(body\.op === '([a-z_]+)'\) \{\s*for \(const k of Object\.keys\(body\)\) if \(\[([^\]]*)\]/g)].filter((m) => /'approved'/.test(m[2])).map((m) => m[1]);
      // 11/12/2026 (Michael: "בצע: אותו שער ורישום"): equip_add and docs_add write database rows only (no message to a person), so they may take
      // `approved` from the caller IF the server also finds that exact message of Michael in owner_in and uses it once (smallOwnerOk + smallOwnerUse).
      // An op that writes to people (a calendar invite, a message) stays server-only.
      const blockOf = (op) => { const i = src.indexOf("if (body.op === '" + op + "') {"); const j = src.indexOf("\n    if (body.op === '", i + 10); return src.slice(i, j > 0 ? j : i + 6000); };
      // the order too (security review 11/12/2026): the message is looked up before any other call, used right before the first write, and the block
      // sends nothing to a person and files nothing in OneDrive
      // 25/12/2026: standing_add (functions/_standing.js) writes one server_state key with compare and set (stateCas), so that write counts as the write too
      const gated = (op) => {
        const b = blockOf(op), ok = b.search(/smallOwnerOk\(url, h, body\.approved(, 'standing:')?\)/), use = b.search(/smallOwnerUse\(url, h, okTs\)/), write = b.search(/method: '(POST|PATCH|PUT|DELETE)'|tourPatch\(|stateCas\(url, h, STANDING_KEY, /), firstCall = b.search(/\bfetch\(|accessToken\(/);
        return ok >= 0 && use > ok && write > use && ok <= firstCall && !/sendMail|sendToOwner|sendDocToOwner|metaPost|putFile|\/me\/events|\/messages\/|method: 'DELETE'/.test(b);
      };
      // 25/12/2026 (owner gate; Michael: "בצע: להוסיף לשתיהן (מומלץ)"): works_mail_now is the one op here that sends to people. It may take
      // `approved` because the caller gives nothing else: no text, no recipients (the mail and its list are built by works.js from the
      // database, once per Friday, only while works_mail_on). The lookup is the first call, and the use is handed to worksMailNow.
      const FIXED_MAIL = ['works_mail_now'];
      const fixedMail = (op) => {
        const b = blockOf(op), ok = b.search(/smallOwnerOk\(url, h, body\.approved, '', worksMailRef\(body\.again === true, worksFridayOf\(new Date\(\)\)\), after\)/), use = b.search(/smallOwnerUse\(url, h, okTs\)/), send = b.search(/worksMailNow\(env, new Date\(\), \{ accessToken, sendMailTo, gate, again: body\.again === true \}\)/), firstCall = b.search(/\bfetch\(|accessToken\b/);
        return /^if \(body\.op === 'works_mail_now'\) \{\s*for \(const k of Object\.keys\(body\)\) if \(\['op', 'agent', 'approved', 'again'\]\.indexOf\(k\) < 0\)/.test(b) && ok >= 0 && use > ok && send > use && ok < firstCall
          && b.split('sendMailTo').length === 2 && !/sendToOwner|sendDocToOwner|metaPost|putFile|\/me\/events|\/messages\/|method: '(POST|PATCH|PUT|DELETE)'|body\.(text|to|cc|subject|html)/.test(b);
      };
      check('every op whose allowed fields include "approved" is server-only (CAL_SERVER_ONLY), or a database-only write whose approval the server finds in owner_in and uses once, or the one fixed mail (works_mail_now: nothing of the mail comes from the caller); a new one needs an _ask op and wa-hook (lesson 169)', takes.length >= 2 && takes.every((op) => CAL_SERVER_ONLY.indexOf(op) >= 0 || gated(op) || (FIXED_MAIL.indexOf(op) >= 0 && fixedMail(op))), { takes, CAL_SERVER_ONLY, ungated: takes.filter((op) => CAL_SERVER_ONLY.indexOf(op) < 0 && !gated(op) && !(FIXED_MAIL.indexOf(op) >= 0 && fixedMail(op))) });
      check('the fixed-mail exception is that one op, and it is really checked (a text field or a second send would fail it)', FIXED_MAIL.join() === 'works_mail_now' && takes.indexOf('works_mail_now') >= 0 && fixedMail('works_mail_now') && !gated('works_mail_now'));
      // docs_add keeps its field list in a constant, so the regex above does not see it: checked by name
      check('docs_add and equip_add: the owner lookup comes first, the use comes before the single write, and the block sends and files nothing', gated('docs_add') && gated('equip_add'), { docs: gated('docs_add'), equip: gated('equip_add') });
    }
    { // cal_move_ask: the server asks, only his tap moves (26/10/2026 retro)
      const ask = { op: 'cal_move_ask', agent: 'routine-wa-assistant', why: 'course day moved', id: ID, subject: 'x course', start: D + 'T08:00', end: D + 'T15:00', was: D + 'T09:00', who: 'Shlomi, Slava' };
      puts = []; state[CAL_MOVE_ASK_KEY] = undefined;
      const z0 = await call(ask);
      check('cal_move_ask: a question that did not go out keeps nothing (retro 27/10/2026 (c))', z0.json.error === 'whatsapp not configured' && state[CAL_MOVE_ASK_KEY] === undefined, z0.json);
      const z = await callSent(ask);
      const st = JSON.parse(state[CAL_MOVE_ASK_KEY] || 'null');
      check('cal_move_ask: no file written, the move kept with an 8-char key, nothing approved', z.json && puts.length === 0 && st && /^[a-z0-9]{8}$/.test(st.k) && st.mv.id === ID && st.mv.start === D + 'T08:00' && !('approved' in st.mv) && STATE_READ.indexOf(CAL_MOVE_ASK_KEY) >= 0, { z: z.json, st });
      check('cal_move_ask refuses approved, a bad was, a past day and an id in who', (await call(Object.assign({}, ask, { approved: '\u05d1\u05e6\u05e2' }))).status === 400 && (await call(Object.assign({}, ask, { was: D + ' 09:00' }))).status === 400 && (await call(Object.assign({}, ask, { start: '2020-01-01T08:00', end: '2020-01-01T09:00' }))).status === 400 && (await call(Object.assign({}, ask, { who: 'AB1234567' }))).status === 400 && !puts.length);
      const tx = calMoveAskText({ subject: 'S', start: '2026-11-23T08:00', end: '2026-11-23T15:00' }, { was: '2026-10-26T09:00', who: 'Shlomi, Slava' });
      check('the question: subject, the old and the new time in DD/MM/YYYY, the names, and that attendees get an update', tx.indexOf('S') > 0 && tx.indexOf('26/10/2026 09:00') > 0 && tx.indexOf('23/11/2026 08:00-15:00') > 0 && tx.indexOf('Shlomi, Slava') > 0 && calMoveAskText({ subject: 'S', start: '2026-11-23T08:00', end: '2026-11-23T15:00' }, {}).indexOf('\u05d9\u05e7\u05d1\u05dc\u05d5') < 0, tx);
      check('calMoveRefOf: the reply line or the last message, only calmove:<8>', calMoveRefOf('x | ref calmove:ab12cd34 | y', null) === 'ab12cd34' && calMoveRefOf('', { ref: 'calmove:ab12cd34' }) === 'ab12cd34' && calMoveRefOf('', { ref: 'calinvite:ab12cd34' }) === null && calMoveRefOf('x | ref dev 1 |', { ref: 'calmove:ab12cd34' }) === null);
      // moves (03/12/2026, dev-20261203135118-8x3v): several moves in one question, his one tap moves them all
      const D2 = new Date(Date.parse(D) + 86400000).toISOString().slice(0, 10), ID2 = ID.slice(0, -6) + 'BBBBAA';
      const mvA = { id: ID, subject: 'x course', start: D + 'T08:00', end: D + 'T15:00', was: D + 'T09:00' }, mvB = { id: ID2, subject: 'x course 2', start: D2 + 'T08:00', end: D2 + 'T15:00', was: D2 + 'T09:00' };
      const many = { op: 'cal_move_ask', agent: 'routine-wa-assistant', why: 'course days moved', moves: [mvA, mvB], who: 'Shlomi' };
      puts = []; state[CAL_MOVE_ASK_KEY] = undefined;
      const zm = await callSent(many), stm = JSON.parse(state[CAL_MOVE_ASK_KEY] || 'null');
      check('cal_move_ask moves: one question keeps all the moves (mvs, each with why, no was or approved), no file written', zm.json && puts.length === 0 && stm && /^[a-z0-9]{8}$/.test(stm.k) && Array.isArray(stm.mvs) && stm.mvs.length === 2 && stm.mvs[1].id === ID2 && stm.mvs[1].start === D2 + 'T08:00' && stm.mvs.every((m) => m.why === 'course days moved' && !('approved' in m) && !('was' in m)) && !stm.mv, { z: zm.json, stm });
      const bad = async (o) => (await call(Object.assign({}, many, o))).status === 400;
      check('cal_move_ask moves refuses: one move, more than ' + CAL_MOVE_MAX + ', the same event twice, a field next to moves, an unknown field inside, a past day inside, approved inside',
        await bad({ moves: [mvA] }) && await bad({ moves: Array.from({ length: CAL_MOVE_MAX + 1 }, (_, n) => Object.assign({}, mvA, { id: ID.slice(0, -2) + String(n).padStart(2, '0') })) }) && await bad({ moves: [mvA, Object.assign({}, mvB, { id: ID })] })
        && await bad({ id: ID }) && await bad({ moves: [mvA, Object.assign({}, mvB, { to: 'a@b.c' })] }) && await bad({ moves: [mvA, Object.assign({}, mvB, { start: '2020-01-01T08:00', end: '2020-01-01T15:00' })] }) && await bad({ moves: [mvA, Object.assign({}, mvB, { approved: 'בצע' })] }));
      const rr = calMoveRuns({ agent: 'a-b', why: 'moved days', moves: [mvA, mvB] }, Date.now());
      check('a move question opens with its code, so two questions differ in their first 150 characters (24/12/2026)', calMoveAskText(rr.checks[0], {}, 'ab12cd34').indexOf('[ab12cd34] ') === 0 && calMoveManyAskText(rr.checks, rr.runs, {}, 'ab12cd34').indexOf('[ab12cd34] ') === 0
        && /calMoveAskText\(rs\.checks\[0\], body, k\) : calMoveManyAskText\(rs\.checks, rs\.runs, body, k\)/.test((await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8')));
      const mt = calMoveManyAskText(rr.checks, rr.runs, { who: 'Shlomi' }), dmy = (x) => x.slice(8, 10) + '/' + x.slice(5, 7) + '/' + x.slice(0, 4);
      check('the many question: the count, a numbered line per move with the old and the new time in DD/MM/YYYY, and who gets an update', mt.indexOf(' 2 ') > 0 && mt.indexOf('\n1. x course: ') > 0 && mt.indexOf('\n2. x course 2: ') > 0 && mt.indexOf(dmy(D2) + ' 09:00') > 0 && mt.indexOf(dmy(D2) + ' 08:00-15:00') > 0 && mt.indexOf('Shlomi') > 0, mt);
      { const big = Array.from({ length: CAL_MOVE_MAX }, (_, n) => Object.assign({}, mvA, { id: ID.slice(0, -2) + String(n).padStart(2, '0'), subject: 'y'.repeat(80) }));
        puts = []; state[CAL_MOVE_ASK_KEY] = undefined;
        const zb = await call(Object.assign({}, many, { moves: big, who: 'z'.repeat(300) }));
        check('security review 03/12/2026: a question over ' + CAL_MOVE_ASK_TEXT_MAX + ' characters (would be cut or lose its buttons) = 400, nothing kept', zb.status === 400 && /characters/.test(zb.json.error) && state[CAL_MOVE_ASK_KEY] === undefined, zb.json); }
      check('calMoveRuns without moves = the one move as before', !calMoveRuns(Object.assign({ agent: 'a-b', why: 'moved day' }, mvA), Date.now()).error && calMoveRuns(Object.assign({ agent: 'a-b', why: 'moved day' }, mvA), Date.now()).runs.length === 1);
    }
    const rsrc = (await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
    check('wa_me refuses a stale approval question before it changes the text, and od_dedupe reads the copy to keep again right before the delete (source checks: the handlers are not run here; 26/10/2026 retro)', /if \(stale && staleRefuses\(stale, body\.text\)\) return jsonResp\([\s\S]{0,400}if \(stale\) \{ body\.text = stale\.prefix/.test(rsrc) && /const keptNow = await meta\(c\.keep\);[\s\S]{0,200}keptNow\.id !== kept\.id[\s\S]{0,400}method: 'DELETE'/.test(rsrc));
    check('a stale approval question is refused (not sent, buttons would go or an old button would approve); another stale reply just loses its buttons (26/10/2026 retro)', staleRefuses({ dropChoices: true }, '\u05dc\u05d4\u05d6\u05d9\u05d6?\n1. ' + '\u05d1\u05e6\u05e2') === true && staleRefuses({ dropChoices: true }, '\u05e8\u05d1\u05d9\u05e2\u05d9 08:00') === false && staleRefuses(null, '\u05dc\u05d4\u05d6\u05d9\u05d6? \u05d1\u05e6\u05e2') === false);
    check('pure: over 14 days or over a year ahead = refused', !!calMoveCheck(Object.assign({}, ok, { start: '2099-11-23T08:00', end: '2099-12-23T08:00' }), Date.parse('2099-11-01T00:00:00Z')).error && !!calMoveCheck(Object.assign({}, ok, { start: '2099-11-23T08:00', end: '2099-11-23T09:00' }), Date.now()).error && !calMoveCheck(Object.assign({}, ok, { start: '2026-11-23T08:00', end: '2026-11-23T15:00' }), Date.parse('2026-10-25T10:00:00Z')).error);
  }

  console.log('\n4e3. draft_trash (26/10/2026, Michael: "a draft replaced by a new one is deleted from the drafts")');
  {
    let puts = [];
    graph = async (url, opt = {}) => {
      if (opt.method === 'PUT') { puts.push({ url: decodeURIComponent(url), body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
      return new Response('{}', { status: 400 });
    };
    const ID = 'AAMkAGI2TG93AAA-draft-id-AAAAAAEPAAAiIsqMbYjsT5e-T7KzowPTAAAQoAAA';
    const now = new Date().toISOString();
    state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine({ to: 'Tzahi@x.co.il;yana@x.co.il', subject: 'hearing tests quote' }, now), draftMadeLine({ to: 'shlomi@x.co.il', subject: 'lift', reply_to: 'r' }, now)]);
    delete state[DRAFTS_TRASHED_KEY];
    const ok = { op: 'draft_trash', agent: 'routine-wa-assistant', why: 'replaced by the 10:15 draft', id: ID, subject: 'RE: Hearing  tests quote', to: 'yana@x.co.il; tzahi@x.co.il' };
    const x = await call(ok);
    const f = puts[0] && JSON.parse(puts[0].body);
    check('a draft the server made (same recipients in any order and case, RE: and spaces ignored): one PUT into the trash folder with id and subject', x.json.ok && puts.length === 1 && puts[0].url.indexOf('/root:/' + OD_ROOT + OD_DRAFT_TRASH + '/') > 0 && f.id === ID && f.subject === 'RE: Hearing tests quote', { x: x.json, puts });
    check('logged in drafts_trashed, both keys readable by state_get', String(state[DRAFTS_TRASHED_KEY] || '').indexOf('Hearing tests quote') >= 0 && STATE_READ.indexOf(DRAFTS_MADE_KEY) >= 0 && STATE_READ.indexOf(DRAFTS_TRASHED_KEY) >= 0, state[DRAFTS_TRASHED_KEY]);
    puts = [];
    const bad = async (o) => (await call(Object.assign({}, ok, o))).status === 400;
    check('refused, nothing written: other recipients, another subject, no why, a bad id, an extra field (Michael\'s own drafts are never touched)',
      await bad({ to: 'tzahi@x.co.il' }) && await bad({ subject: 'another thing' }) && await bad({ why: '' }) && await bad({ id: 'x' }) && await bad({ body: 'x' }) && puts.length === 0);
    check('a reply draft the server made: matched by its recipients whatever the subject', !draftTrashCheck(Object.assign({}, ok, { to: 'shlomi@x.co.il', subject: 'RE: anything' }), JSON.parse(state[DRAFTS_MADE_KEY]), Date.now()).error);
    check('older than 30 days = refused; draftSubj strips RE:, FW: and the Hebrew prefixes', !!draftTrashCheck(ok, JSON.parse(state[DRAFTS_MADE_KEY]), Date.now() + 31 * 864e5).error
      && draftSubj('\u05d4\u05e9\u05d1: FW: A  b') === 'a b');
    // 26/10/2026: mail_draft with replaces = the server moves the replaced drafts (the assistant's own draft_trash is
    // stopped by its session's permission classifier)
    puts = [];
    const md = { op: 'mail_draft', agent: 'routine-wa-assistant', why: 'with the quote attached', to: 'tzahi@x.co.il;yana@x.co.il', subject: 'hearing tests quote', body: 'x', thread_checked: 'no thread: subject words and recipient searched, 12:00 UTC', checked: 'Sent Items hearing 13:00' };
    { // 23/12/2026: two answers seconds apart replaced the same draft, and flow 8 failed on the second request
      const w = await call(Object.assign({}, md, { replaces: [{ id: ID, subject: 'RE: hearing tests quote', to: 'yana@x.co.il;tzahi@x.co.il' }] }));
      const n = JSON.parse(state[DRAFTS_TRASHED_KEY]).length;
      check('mail_draft replaces a draft already asked to the bin a moment ago: the new draft is made, no second trash request, no second line',
        w.json.ok && w.json.replaced.length === 1 && w.json.replaced[0].already === true && puts.length >= 1 && !puts.some((q) => q.url.indexOf(OD_DRAFT_TRASH + '/') > 0) && n === 1, { w: w.json, n });
      const tN = Date.now(), L = (o) => [Object.assign({ at: new Date(tN - 60000).toISOString(), file: 'r.txt', id: ID }, o)];
      check('trashPending: the same id in either spelling and under 15 minutes is pending', trashPending(L(), ID, tN) && trashPending(L({ id: 'AAMk+a/bcdEFGH==' }), 'AAMk-a_bcdEFGH==', tN) && trashPending(L({ at: new Date(tN - 14 * 60000).toISOString() }), ID, tN));
      check('...another id, an older request, a line with no request file, a bad date or a broken list is not', ![[L({ id: ID + 'B' }), ID], [L({ at: new Date(tN - 16 * 60000).toISOString() }), ID], [L({ file: '' }), ID], [L({ at: 'x' }), ID], [null, ID], [[null, 5], ID], [L(), '']].some((v) => trashPending(v[0], v[1], tN)));
      delete state[DRAFTS_TRASHED_KEY]; puts = [];
    }
    const y = await call(Object.assign({}, md, { replaces: [{ id: ID, subject: 'RE: hearing tests quote', to: 'yana@x.co.il;tzahi@x.co.il' }] }));
    const tp = puts.filter((x) => x.url.indexOf(OD_DRAFT_TRASH + '/') > 0);
    check('mail_draft replaces: the draft request, then one trash request for the replaced draft, logged', y.json.ok && y.json.replaced && y.json.replaced.length === 1 && tp.length === 1 && JSON.parse(tp[0].body).id === ID && String(state[DRAFTS_TRASHED_KEY] || '').indexOf('replaced by') >= 0, { y: y.json, n: puts.length });
    puts = [];
    const z = await call(Object.assign({}, md, { replaces: [{ id: ID, subject: 'another thing', to: 'tzahi@x.co.il' }] }));
    check('mail_draft replaces a draft the server did not make: refused, nothing written at all', z.status === 400 && /replaces/.test(z.json.error) && puts.length === 0, z.json);
    { // 24/12/2026 (parallel-answers): a second draft of the assistant, same recipients and topic, 124 seconds later
      const keep = [state[DRAFTS_MADE_KEY], state[DRAFTS_TEXT_KEY], state[DRAFTS_TRASHED_KEY]];
      const T = { op: 'mail_draft', agent: 'routine-wa-assistant', why: 'forklift course', to: 'igal@x.co.il', subject: 'forklift course price', body: '2 workers 3200', thread_checked: 'no thread: subject words and recipient searched, 09:00 UTC', checked: 'Sent Items forklift 09:00' };
      const first = await call(T);
      puts = [];
      const two = await call(Object.assign({}, T, { body: '3 workers 4800', reply_to: undefined }));
      check('mail_draft: a second draft to the same recipients on the same topic = overlap with the earlier text, nothing written', first.json.ok && two.status === 400 && /^overlap/.test(two.json.error) && two.json.error.indexOf('2 workers 3200') >= 0 && puts.length === 0, { first: first.json, two: two.json });
      const ok = await call(Object.assign({}, T, { body: '3 workers 4800', overlap_ok: true }));
      const other = await call(Object.assign({}, T, { to: 'dana@x.co.il' }));
      const again = await call(Object.assign({}, T, { to: 'dana@x.co.il' }));
      check('...overlap_ok passes, another recipient passes, and a retry of the very same draft passes', ok.json.ok && other.json.ok && again.json.ok, { ok: ok.json, other: other.json, again: again.json });
      const now = Date.now(), made = (ms) => [draftMadeLine(T, new Date(now - ms).toISOString(), 'a.txt')];
      const tw = (ms, o, gone) => draftTwin(Object.assign({}, T, o), made(ms), [], now, gone, 'b.txt');
      check('draftTwin: 124 s and a reply in the thread are caught; 10 minutes, another topic or a trashed draft are not', !!tw(124000) && !!tw(124000, { reply_to: 'X', subject: 'RE: forklift course price' }) && !tw(600000) && !tw(DRAFT_TWIN_MS) && !tw(60000, { subject: 'gas certificate' }) && !tw(60000, {}, new Set(['a.txt'])));
      const tf = draftTwin(T, made(60000), [{ to: T.to, subject: T.subject, body: 'newer, removed', file: 'c.txt' }, { to: T.to, subject: T.subject, body: 'the one', file: 'a.txt' }], now, null, 'b.txt');
      check('draftTwin shows the text of the draft it found, by its request file', tf && tf.text === 'the one', tf);
      { // 29/12/2026: a thread drafting again what a chat drafted three hours ago
        const P = Object.assign({}, T, { agent: 'project-iso', to: 'sam@x.co.il', subject: 'waste forms 2026', body: 'please send the forms' });
        const ago = (h) => new Date(now - h * 3600e3).toISOString();
        const seed = (h, trashed, by = 'main-chat') => { state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine(P, ago(h), 'z.txt')]); state[DRAFTS_TEXT_KEY] = JSON.stringify([{ to: P.to, subject: P.subject, body: 'v1', file: 'z.txt', agent: by }]); state[DRAFTS_TRASHED_KEY] = JSON.stringify(trashed || []); puts = []; };
        seed(3); const r1 = await call(Object.assign({}, P, { body: 'still waiting', subject: 'RE: waste forms 2026' }));
        check('mail_draft of a thread: a chat drafted the topic 3 hours ago = overlap that sends to Sent Items, nothing written', r1.status === 400 && /^overlap/.test(r1.json.error) && /Sent Items/.test(r1.json.error) && puts.length === 0, r1.json);
        seed(3, [{ made: 'z.txt' }]); const r2 = await call(Object.assign({}, P, { body: 'still waiting 2' }));
        check('...a line marked only "no longer a draft" (it may be sent) still stops', r2.status === 400 && /^overlap/.test(r2.json.error), r2.json);
        seed(3, [{ made: 'z.txt', file: 't.txt' }]); const r3 = await call(Object.assign({}, P, { body: 'still waiting 3' }));
        seed(3); const r4 = await call(Object.assign({}, P, { body: 'a new date came up', overlap_ok: true }));
        seed(80); const r5 = await call(Object.assign({}, P, { body: 'still waiting 5' }));
        seed(0.1, [], 'project-iso'); const r6 = await call(Object.assign({}, P, { body: 'v2 fixed' }));
        check('...binned, overlap_ok, 80 hours old, or the same agent fixing its own passes', r3.json.ok && r4.json.ok && r5.json.ok && r6.json.ok, { r3: r3.json, r4: r4.json, r5: r5.json, r6: r6.json });
        check('draftTwinMs pairs: three routine names are routines, three names that only look like one are not', ['routine-coa', 'routine-quality', 'routine-mail-filing'].every((n) => draftTwinMs(n, 'a@x.co.il') === 0) && ['main-chat', 'project-routine-x', 'routineless'].every((n) => draftTwinMs(n, 'a@x.co.il') === DRAFT_AGAIN_MS));
        check('draftTwinMs: chats and threads 3 days, the assistant 5 minutes, other routines and a mail to Michael none', draftTwinMs('main-chat', 'a@x.co.il') === DRAFT_AGAIN_MS && draftTwinMs('routine-wa-assistant', 'a@x.co.il') === DRAFT_TWIN_MS && draftTwinMs('routine-coa', 'a@x.co.il') === 0 && draftTwinMs('main-chat', SITE.managerEmail) === 0);
      }
      [DRAFTS_MADE_KEY, DRAFTS_TEXT_KEY, DRAFTS_TRASHED_KEY].forEach((k, i) => { if (keep[i] === undefined) delete state[k]; else state[k] = keep[i]; });
      puts = [];
    }
    // 27/10/2026 (C52): the quality checker reads the drafts' text from drafts_text, newest first, capped
    let xt = []; try { xt = JSON.parse(state[DRAFTS_TEXT_KEY] || '[]'); } catch (e) { xt = []; }
    check('drafts_text: the newest line is the made draft with its text and replaces count, readable by state_get', xt.length >= 1 && xt.length <= DRAFTS_TEXT_MAX && xt[0].body === 'x' && xt[0].agent === 'routine-wa-assistant' && xt[0].replaces === 1 && /tzahi/.test(xt[0].to) && STATE_READ.indexOf(DRAFTS_TEXT_KEY) >= 0 && DRAFTS_TEXT_MAX === 30, xt);
    // 12/11/2026 (Michael: "do it: filter personal details on the server"): the same samples as tools/agent-log-sync.py
    { const S = JSON.parse(readFileSync(new URL('./pii-samples.json', import.meta.url), 'utf8'));
      check('scrubPii: pii-samples.json, the same result as the tool (mail, mobile, landline, nine digits; a PR number, a date and a code stay)', S.every((x) => scrubPii(x.in) === x.out), S.filter((x) => scrubPii(x.in) !== x.out).map((x) => scrubPii(x.in)));
      const e = agentEntry({ agent: 'x-agent', ok: true, line: S[0].in, learned: S[1].in, for_michael: S[0].in, left_what: 'file 123456782.pdf' }, '2026-11-12T10:00:00Z');
      const br = agentEntry({ agent: 'x-agent', ok: true, line: 'call 050\n1234567 or 050  123\t4567', learned: 'id 123\n456789' + 'a'.repeat(200000) }, '2026-11-12T10:00:00Z');
      check('agentEntry: a number broken over lines or tabs is joined and scrubbed; a huge input is cut before the scrub', !/\d{7}/.test(br.line) && br.line.indexOf('<') >= 0 && br.learned.length <= 300, br.line);
      const ar = agentArchive(e);
      check('agentArchive: the permanent row has for_michael and left_what scrubbed; the entry itself is not changed', ar.for_michael === S[0].out && ar.left_what.indexOf('123456782') < 0 && e.for_michael === S[0].in);
      const lw1 = leftWaits('x'.repeat(52) + ' 0501234567 ממתין להחלטה');
      check('leftWaits: a number cut in the middle by the 60-char key is scrubbed before the cut (retro 22/11/2026)', lw1.length === 1 && !/\d{5}/.test(lw1[0].key + lw1[0].what), lw1);
      check('leftWaits: a clause that opens with no/0/not is not a wait', leftWaits('אין קבצים ממתינים להחלטה').length === 0 && leftWaits('0 קבצים ממתינים להחלטה').length === 0 && leftWaits('2 קבצים ממתינים להחלטה').length === 1);
      check('leftWaits: 3 real lines that must be a wait and 3 that must not (retro 22/11/2026)', ['2 קובצי 260355arc ממתינים להחלטה על גרסה', 'הצעה אחת ממתינה להחלטה', 'שני מיילים ממתינים להחלטה'].every((x) => leftWaits(x).length === 1) && ['אין קבצים ממתינים להחלטה', '0 מיילים ממתינים להחלטה', 'לא נשאר דבר שממתין להחלטה'].every((x) => leftWaits(x).length === 0));
      check('leftWaits: a negation opener with a separator before the verb is still a wait; without one it is not (28/11/2026)', ['\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e8 \u05d0\u05d9\u05d6\u05d5 \u05d2\u05e8\u05e1\u05d4, \u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4', '\u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7\u05d5 2 \u05e7\u05d1\u05e6\u05d9\u05dd: \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4', '\u05d0\u05d9\u05df \u05ea\u05d9\u05e7\u05d9\u05d9\u05d4 \u05dc-SAP11, \u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4 \u05e9\u05dc \u05de\u05d9\u05db\u05d0\u05dc'].every((x) => leftWaits(x).length === 1 && leftWaits(x)[0].what === x) && ['\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4', '0 \u05de\u05d9\u05d9\u05dc\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4', '\u05dc\u05d0 \u05e0\u05e9\u05d0\u05e8 \u05d3\u05d1\u05e8 \u05e9\u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4'].every((x) => leftWaits(x).length === 0));
      // 28/11/2026 (refutation in node): (a) a negation after a separator, a comma or colon inside a number, a maqaf; (b) and/also/summary
      // before the negation, a hidden mark or niqqud at the start; (c) a wait in brackets or on a new line, approval / answer /
      // ruling, NBSP or a double space, "the ones waiting"
      const LW_A = [
        '\u05dc\u05d0, \u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e8, \u05d0\u05d1\u05dc \u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d0\u05d9\u05df \u05d7\u05d3\u05e9, 0 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d0\u05d9\u05df 1,000 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de-10:00 \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9 \u05e7\u05be12 \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
      ];
      const LW_B = [
        '\u05d5\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d5\u05d2\u05dd \u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05e1\u05d9\u05db\u05d5\u05dd: \u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u200f\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u200b\u05d0\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '\u05d0\u05b5\u05d9\u05df \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
      ];
      const LW_C = [
        '\u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7\u05d5 3 \u05e7\u05d1\u05e6\u05d9\u05dd (\u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4)',
        '\u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7\u05d5 3 \u05e7\u05d1\u05e6\u05d9\u05dd\u000a\u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05de\u05d9\u05db\u05d0\u05dc',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e9\u05dc \u05de\u05d9\u05db\u05d0\u05dc',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05db\u05e8\u05e2\u05d4',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd\u00a0\u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd  \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4',
        '2 \u05e7\u05d1\u05e6\u05d9\u05dd, \u05d4\u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d4\u05d7\u05dc\u05d8\u05d4, \u05dc\u05d0 \u05ea\u05d5\u05d9\u05e7\u05d5',
      ];
      check('leftWaits: refutation 28/11/2026 (a)+(b) are not waits, (c) are waits for Michael', LW_A.concat(LW_B).every((x) => leftWaits(x).length === 0) && LW_C.every((x) => leftWaits(x).length === 1 && leftWaits(x)[0].to === 'michael'), LW_A.concat(LW_B).filter((x) => leftWaits(x).length).concat(LW_C.filter((x) => leftWaits(x).length !== 1)));
      check('leftWaits: an answer from a supplier is still not a wait for Michael (28/11/2026)', leftWaits('\u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05ea\u05e9\u05d5\u05d1\u05d4 \u05de\u05d2\u05d6\u05d9\u05ea').length === 0);
      const arw = agentArchive({ agent: 'x', wait: [{ to: 'michael', what: 'ספק 0501234567 מחכה', key: 'michael:ספק 0501234567' }] });
      check('agentArchive: wait[].what and key from left_what are scrubbed too (retro 22/11/2026)', arw.wait[0].what.indexOf('0501234567') < 0 && arw.wait[0].key.indexOf('0501234567') < 0, arw);
      check('agentEntry: line and learned are scrubbed before they are stored; for_michael and left_what stay as written', e.line === S[0].out && e.learned === S[1].out && e.for_michael === S[0].in && e.left_what === 'file 123456782.pdf', e); }
    // 12/11/2026: the drafts_* lists go through stateCas; draftsArr reads what the row holds (a string or an array)
    check('draftsArr: a JSON string, an array, empty or broken -> an array', draftsArr('[1,2]').length === 2 && draftsArr([3]).length === 1 && draftsArr(undefined).length === 0 && draftsArr('{x').length === 0 && draftsArr('{"a":1}').length === 0);
    // 06/11/2026 (retro 27/10 (a)): the exact Graph id. Flow 3 reports each draft's id in OD_DRAFT_DONE under the request's file name.
    const ID2 = 'AAMkAGI2TG93AAA-other-mail-AAAAAAEPAAAiIsqMbYjsT5e-T7KzowPTAAAQoAAA';
    const nowT = Date.now(), iso = new Date(nowT).toISOString(), earlier = new Date(nowT - 3600000).toISOString();
    const madeId = [draftMadeLine({ to: 'tzahi@x.co.il', subject: 'offer' }, iso, '20261106-aaaa.txt')];
    const info = (ids, live) => ({ ids, live });
    { const RID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwDNY6eUSe9PQJ-U8t9dbCM3AAAAAAEPAADNY6eUSe9PQJ-U8t9dbCM3AAivWWvNAAA=';
      // 09/12/2026 (C93): the flow writes the file by text; a subject with a quote is not JSON
      check('draftDoneId: the real file of 09/12/2026 with a quote in the subject (\u05d4\u05de\u05d8"\u05e9) still gives the id', draftDoneId('{"id":"' + RID + '","subject":"\u05e2\u05dc\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05de\u05d8"\u05e9 \u05d1\u05d4\u05d3\u05de\u05de\u05d4"}') === RID);
      check('draftDoneId: broken JSON gives an id only from the head of the file: an "id" inside the subject, or no id first, gives nothing', draftDoneId('{"subject":"a"b","id":"' + RID + '"}') === '' && draftDoneId('{"id":"x","subject":"a"b"}') === '' && draftDoneId('xx{"id":"' + RID + '","s":"a"b"}') === '' && draftDoneId('{"id":"' + RID + '"x,"s":"a"b"}') === '')
      check('draftDoneId: a subject that adds a second "id" (valid JSON, JSON.parse keeps the last) still gives the flow\'s own id (security review)', draftDoneId('{"id":"' + RID + '","subject":"x","id":"' + RID.replace('vNAAA', 'vXAAA') + '"}') === RID); }
    check('draftDoneId: only a JSON with a real-looking id; a BOM and spaces pass, junk gives an empty string', draftDoneId('\uFEFF {"id":"' + ID + '"}') === ID && draftDoneId('{"id":"x"}') === '' && draftDoneId('nope') === '' && draftDoneId('{"id":5}') === '');
    const t1 = { agent: 'routine-wa-assistant', why: 'replaced by the new one', id: ID, subject: 'offer', to: 'tzahi@x.co.il' };
    check('exact id from the flow: allowed and marked exact', draftTrashCheck(t1, madeId, nowT, info({ '20261106-aaaa.txt': ID }, nowT - 1000)).exact === true);
    check('the same recipients and subject but another message id (the old gap): refused', /does not match/.test(draftTrashCheck(Object.assign({}, t1, { id: ID2 }), madeId, nowT, info({ '20261106-aaaa.txt': ID }, nowT - 1000)).error || ''));
    // 09/12/2026 (dev-20261209103657-k13t): the search gives - and _, the flow may report + and /: the same message
    const PLAIN = 'AAMkAGI2TG93AAA+abc/def+ghi/AAAAAAEPAAAiIsqMbYjsT5e+T7KzowPTAAAQoAAA=', GRAPH = PLAIN.replace(/\//g, '-').replace(/\+/g, '_'), URL64 = PLAIN.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    check('mailIdSame: plain base64, the Graph form and base64url name one message; another message does not match', mailIdSame(PLAIN, GRAPH) && mailIdSame(GRAPH, PLAIN) && mailIdSame(PLAIN, URL64) && !mailIdSame(PLAIN, ID2) && !mailIdSame(GRAPH, URL64.replace('ghi', 'ghj')) && !mailIdSame('', ''));
    { const tp = Object.assign({}, t1, { id: GRAPH }), cp = draftTrashCheck(tp, madeId, nowT, info({ '20261106-aaaa.txt': PLAIN }, nowT - 1000));
      const Q1 = 'AAMkAGI2TG93AAAabc/defAAAAAAEPAAAiIsqMbYjsT5eT7KzowPTAAAQoAAA=', P2 = Q1.replace('/', '+'), two = [draftMadeLine({ to: 'tzahi@x.co.il', subject: 'offer' }, iso, 'f1.txt'), draftMadeLine({ to: 'tzahi@x.co.il', subject: 'offer' }, iso, 'f2.txt')];
      check('one id that fits two reported drafts (base64url against Graph form): refused', /two drafts/.test(draftTrashCheck(Object.assign({}, t1, { id: P2.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }), two, nowT, info({ 'f1.txt': Q1, 'f2.txt': P2 }, nowT - 1000)).error || ''));
      check('the id from the search (Graph form) against the id the flow reported (+ and /): allowed, exact, and the flow gets its own spelling', cp.exact === true && cp.id === PLAIN && JSON.parse(cp.file).id === PLAIN, cp); }
    check('the live mark could not be read and the draft has no reported id: refused, not the old match (security review 09/12/2026)', /could not read/.test(draftTrashCheck(t1, madeId, nowT, { ids: {}, live: null, failed: true }).error || '') && !draftTrashCheck(t1, madeId, nowT, { ids: {}, live: null }).error);
    check('made after the flow started reporting but no id reported: refused with "not reported yet"', /not reported the id/.test(draftTrashCheck(t1, madeId, nowT, info({}, nowT - 1000)).error || ''));
    check('backward compatible: flow not changed yet (no live mark), or a draft made before it: matched by recipients and subject, exact false',
      draftTrashCheck(t1, madeId, nowT, info({}, null)).exact === false && draftTrashCheck(t1, [draftMadeLine({ to: 'tzahi@x.co.il', subject: 'offer' }, earlier, 'old.txt')], nowT, info({}, nowT - 1000)).exact === false
      && !draftTrashCheck(t1, [draftMadeLine({ to: 'tzahi@x.co.il', subject: 'offer' }, earlier)], nowT).error);
    check('draftMadeLine keeps the request file name; draftTrashHits finds the lines by recipients and subject', madeId[0].file === '20261106-aaaa.txt' && draftTrashHits(t1, madeId, nowT).length === 1 && draftTrashHits(Object.assign({}, t1, { to: 'x@x.co.il' }), madeId, nowT).length === 0);
    // the server reads the reports from OneDrive: draft_trash end to end, then the live mark is written once
    puts = [];
    const reported = {}; reported[OD_ROOT + OD_DRAFT_DONE + '/20261106-aaaa.txt'] = JSON.stringify({ id: ID, subject: 'offer' });
    graph = async (u, opt = {}) => {
      const d = decodeURIComponent(u);
      if (opt.method === 'PUT') { puts.push({ url: d, body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
      if (/:\/children/.test(d)) return new Response(JSON.stringify({ value: [{ name: '20261106-aaaa.txt', createdDateTime: iso }] }), { status: 200 });
      const k = Object.keys(reported).find((x) => d.indexOf('/root:/' + x + ':/content') > 0);
      return k ? new Response(reported[k], { status: 200 }) : new Response('{}', { status: 404 });
    };
    state[DRAFTS_MADE_KEY] = JSON.stringify(madeId); delete state[DRAFTS_TRASHED_KEY]; delete state['drafts_id_live'];
    const okx = await call(Object.assign({ op: 'draft_trash' }, t1));
    check('draft_trash with the exact id: one PUT to the trash folder, exact true, live mark written once with first_at', okx.json.ok && okx.json.exact === true && puts.length === 1 && /"first_at"/.test(String(state['drafts_id_live'] || '')) && STATE_READ.indexOf('drafts_id_live') >= 0, { x: okx.json, st: state['drafts_id_live'] });
    puts = [];
    const bx = await call(Object.assign({ op: 'draft_trash' }, t1, { id: ID2 }));
    check('draft_trash with another message id under the same subject: 400, nothing written', bx.status === 400 && /does not match/.test(bx.json.error) && puts.length === 0, bx.json);
    // 09/12/2026 (Michael: "why was it not deleted by itself each time a new one was made?"): six drafts to Shlomi piled up.
    // mail_draft now moves the earlier server drafts to the same recipients on the same topic by the id flow 3 reported.
    {
      const S1 = 'מחירי עבודות המט"ש בהדממה - השנה מול שנה שעברה', S2 = 'עלות עבודות המט"ש בהדממה - סך הכל', S3 = 'עלות עבודות המט"ש בהדממה';
      check('sameTopic: the real subjects of 09/12/2026 (S3 after S1, S3 after S2) are one topic; S1 and S2 share 3 of 5 words, under 75%, so that pair is left to the alert', sameTopic(S2, S3) && sameTopic(S1, S3) && !sameTopic(S1, S2));
      check('sameTopic: another topic to the same person is not (one shared word, or none)', !sameTopic(S3, 'חשבונית ספק לעבודות חשמל') && !sameTopic(S3, 'תעודת כיול') && !sameTopic('', '') && sameTopic('RE: offer', 'offer'));
      check('sameTopic: two shared words are not one topic (security review: "quote for gloves" and "quote for glasses")', !sameTopic('הצעת מחיר לכפפות', 'הצעת מחיר למשקפיים'));
      const nowA = Date.now(), ago = (h) => new Date(nowA - h * 3600e3).toISOString();
      const madeA = [
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S3 }, ago(0), 'self.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S2 }, ago(1), 'a.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S1, reply_to: 'X' }, ago(1), 'reply.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: 'תעודת כיול' }, ago(1), 'other.txt'),
        draftMadeLine({ to: 'tzahi@x.co.il', subject: S2 }, ago(1), 'tzahi.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S1 }, ago(7), 'old.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S1 }, ago(2), 'gone.txt'),
        draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S1 }, ago(2)),
      ];
      const hA = autoSupersedeHits({ to: 'worker1@tapugan.co.il', subject: S3 }, madeA, nowA, new Set(['gone.txt']), 'self.txt').map((m) => m.file);
      check('autoSupersedeHits: same recipients, same topic, within ' + (AUTO_SUP_MS / 3600e3) + ' hours, a new mail with a request file; not itself, not a reply, not another topic or person, not older, not already moved', hA.length === 1 && hA[0] === 'a.txt', hA);
      check('autoSupersedeHits: a reply request supersedes nothing (flow 8 matches the subject as Outlook shows it)', autoSupersedeHits({ to: 'worker1@tapugan.co.il', subject: S3, reply_to: 'Y' }, madeA, nowA, null, 'self.txt').length === 0);
      const mA = madeA[1], idsA = { 'a.txt': ID };
      const cr = '2026-12-09T10:00:00Z';
      check('autoSupersedeStep: still a draft = move by the reported id, with the subject the server stored (flow 8 compares it, security review)', JSON.stringify(autoSupersedeStep(mA, idsA, 200, { isDraft: true, subject: 'X', createdDateTime: cr, lastModifiedDateTime: '2026-12-09T10:00:20Z' })) === JSON.stringify({ act: 'move', id: ID, subject: S2 }));
      check('autoSupersedeStep: a draft Michael edited after it was made = kept, not moved and no alert (security review)', autoSupersedeStep(mA, idsA, 200, { isDraft: true, createdDateTime: cr, lastModifiedDateTime: '2026-12-09T10:05:00Z' }).act === 'kept');
      check('autoSupersedeStep: a 200 without the dates cannot show an edit = left, not moved (retro 10/12/2026)', autoSupersedeStep(mA, idsA, 200, { isDraft: true }).act === 'left' && autoSupersedeStep(mA, idsA, 200, { isDraft: true, createdDateTime: cr }).act === 'left');
      check('autoSupersedeStep: sent or deleted (404, or no longer a draft) = gone, nothing moved', autoSupersedeStep(mA, idsA, 404, null).act === 'gone' && autoSupersedeStep(mA, idsA, 200, { isDraft: false }).act === 'gone');
      check('autoSupersedeStep: the server may not read mail (403) = move with the stored subject (flow 8 checks isDraft and subject)', autoSupersedeStep(mA, idsA, 403, null).act === 'move' && autoSupersedeStep(mA, idsA, 403, null).subject === S2);
      check('autoSupersedeStep: no reported id, or another answer = left (an alert, never a guess)', autoSupersedeStep(mA, {}, 200, { isDraft: true }).act === 'left' && autoSupersedeStep(mA, idsA, 500, null).act === 'left' && autoSupersedeStep(mA, idsA, 0, null).act === 'left');
      // end to end in mail_draft
      const run = async (msgStatus) => {
        puts = [];
        const rep = {}; rep[OD_ROOT + OD_DRAFT_DONE + '/a.txt'] = JSON.stringify({ id: ID, subject: S2 });
        graph = async (u, opt = {}) => {
          const d = decodeURIComponent(u);
          if (opt.method === 'PUT') { puts.push({ url: d, body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
          if (/\/me\/messages\//.test(d)) return msgStatus === 200 ? new Response(JSON.stringify({ isDraft: true, subject: S2, createdDateTime: ago(3), lastModifiedDateTime: ago(3) }), { status: 200 }) : new Response('{}', { status: msgStatus });
          if (/:\/children/.test(d)) return new Response(JSON.stringify({ value: [{ name: 'a.txt', createdDateTime: ago(3) }] }), { status: 200 });
          const k = Object.keys(rep).find((x) => d.indexOf('/root:/' + x + ':/content') > 0);
          return k ? new Response(rep[k], { status: 200 }) : new Response('{}', { status: 404 });
        };
        state[DRAFTS_MADE_KEY] = JSON.stringify([madeA[1]]); delete state[DRAFTS_TRASHED_KEY];
        return call({ op: 'mail_draft', agent: 'dev', why: 'the total cost Michael asked for', to: 'worker1@tapugan.co.il', subject: S3, body: 'היי שלומי,\nסך הכל' });
      };
      let xa = await run(200);
      const tp = puts.filter((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0);
      check('mail_draft with no replaces: the earlier draft on the topic goes to the trash folder by the id flow 3 reported, and is marked moved', xa.json.ok && tp.length === 1 && JSON.parse(tp[0].body).id === ID && JSON.parse(tp[0].body).subject === S2 && draftsArr(state[DRAFTS_TRASHED_KEY]).some((t) => t.made === 'a.txt') && !xa.json.auto_left, { j: xa.json, puts: puts.map((p) => p.url) });
      xa = await run(404);
      check('...the earlier draft was already sent (404): nothing written to the trash folder, marked so it is not tried again', xa.json.ok && !puts.some((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0) && draftsArr(state[DRAFTS_TRASHED_KEY]).some((t) => t.made === 'a.txt' && !t.file), xa.json);
      xa = await run(500);
      check('...the mailbox answered something else: nothing moved, auto_left 1 (a line in the morning update)', xa.json.ok && xa.json.auto_left === 1 && !puts.some((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0), xa.json);
      state[DRAFTS_MADE_KEY] = JSON.stringify([madeA[1]]); delete state[DRAFTS_TRASHED_KEY]; puts = [];
      xa = await call({ op: 'mail_draft', agent: 'dev', why: 'the total cost Michael asked for', to: 'worker1@tapugan.co.il', subject: S3, body: 'x y', replaces: [] });
      check('...replaces: [] is the same as none (the automatic replace still runs)', xa.json.ok, xa.json);
      // draft_trash by the request file (09/12/2026: five drafts refused as "id does not match" even after mailIdSame)
      const FA = '20261209-0123456789abcdef.txt', why = 'Michael sent the final mail';
      check('draftFileCheck: a request file name, an agent and a why; anything else refused', draftFileCheck({ agent: 'dev', why, file: FA }).file === FA && !!draftFileCheck({ agent: 'dev', why, file: '../x.txt' }).error && !!draftFileCheck({ agent: 'dev', why: 'x', file: FA }).error && !!draftFileCheck({ agent: 'BAD', why, file: FA }).error);
      const runF = async (body, msgStatus, lastMod, pre) => {
        puts = [];
        const rep = {}; rep[OD_ROOT + OD_DRAFT_DONE + '/' + FA] = JSON.stringify({ id: ID, subject: S2 });
        graph = async (u, opt = {}) => {
          const d = decodeURIComponent(u);
          if (opt.method === 'PUT') { puts.push({ url: d, body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
          if (/\/me\/messages\//.test(d)) return msgStatus === 200 ? new Response(JSON.stringify({ isDraft: true, subject: 'other', createdDateTime: '2026-12-09T10:00:00Z', lastModifiedDateTime: lastMod || '2026-12-09T10:00:10Z' }), { status: 200 }) : new Response('{}', { status: msgStatus });
          if (/:\/children/.test(d)) return new Response(JSON.stringify({ value: [{ name: FA, createdDateTime: ago(3) }] }), { status: 200 });
          const k = Object.keys(rep).find((x) => d.indexOf('/root:/' + x + ':/content') > 0);
          return k ? new Response(rep[k], { status: 200 }) : new Response('{}', { status: 404 });
        };
        state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S2 }, ago(1), FA)]); delete state[DRAFTS_TRASHED_KEY];
        if (pre) pre();
        return call(Object.assign({ op: 'draft_trash', agent: 'dev', why, file: FA }, body));
      };
      let xf = await runF({}, 200);
      const tf = puts.filter((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0);
      check('draft_trash {file}: the id flow 3 reported and the stored subject go to the trash folder; no id from the caller', xf.json.ok && tf.length === 1 && JSON.parse(tf[0].body).id === ID && JSON.parse(tf[0].body).subject === S2 && draftsArr(state[DRAFTS_TRASHED_KEY]).some((t) => t.made === FA), { j: xf.json, puts: puts.map((p) => p.url) });
      xf = await runF({ file: '20261209-ffffffffffffffff.txt' }, 200);
      check('...a file the server did not make: 400, nothing written', xf.status === 400 && /not a draft the server made/.test(xf.json.error) && !puts.length, xf.json);
      xf = await runF({ id: ID }, 200);
      check('...file with id: 400 (one way at a time)', xf.status === 400 && !puts.length, xf.json);
      xf = await runF({}, 404);
      check('...already sent (404): ok gone, nothing written to the trash folder', xf.json.ok && xf.json.gone === true && !puts.some((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0), xf.json);
      xf = await runF({}, 200, '2026-12-09T10:30:00Z');
      check('...Michael edited it: not moved', !xf.json.ok && /edited/.test(xf.json.error) && !puts.length, xf.json);
      // 18/12/2026: two reply drafts of 16/12/2026 recorded as moved, flow 8 skipped them (the Outlook subject is the thread's), and a retry was refused
      const mR = draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S2, reply_to: 'X' }, ago(1), 'a.txt');
      check('autoSupersedeStep: a reply draft = the subject the mailbox has for the reported id (Outlook keeps the thread subject; flow 8 compares it)', JSON.stringify(autoSupersedeStep(mR, idsA, 200, { isDraft: true, subject: 'RE: thread', createdDateTime: cr, lastModifiedDateTime: '2026-12-09T10:00:20Z' })) === JSON.stringify({ act: 'move', id: ID, subject: 'RE: thread' }));
      check('autoSupersedeStep: a reply draft with no readable subject, or a 403, = left (an alert), never the stored subject', autoSupersedeStep(mR, idsA, 200, { isDraft: true, createdDateTime: cr, lastModifiedDateTime: cr }).act === 'left' && autoSupersedeStep(mR, idsA, 403, null).act === 'left' && /draft_trash with id, subject exactly as outlook_email_search/.test(autoSupersedeStep(mR, idsA, 403, null).why));
      const tNow = Date.now(), tAgo = (m) => new Date(tNow - m * 60000).toISOString();
      check('draftTrashAgain: nothing before = go on; a line with no request file or checked gone = done (refused)', draftTrashAgain([], FA, tNow) === null && /already moved/.test(draftTrashAgain([{ made: FA, at: tAgo(60) }], FA, tNow)) && /already moved/.test(draftTrashAgain([{ made: FA, file: 'r.txt', at: tAgo(60), checked: 'gone' }], FA, tNow)));
      check('draftTrashAgain: a request under 15 minutes waits; older, or checked left, may be asked again (requested is not done)', /requested at/.test(draftTrashAgain([{ made: FA, file: 'r.txt', at: tAgo(5) }], FA, tNow)) && draftTrashAgain([{ made: FA, file: 'r.txt', at: tAgo(20) }], FA, tNow) === null && draftTrashAgain([{ made: FA, file: 'r.txt', at: tAgo(20), checked: 'left' }], FA, tNow) === null && draftTrashAgain([{ made: 'other.txt', at: tAgo(1) }], FA, tNow) === null);
      xf = await runF({}, 200, null, () => { state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine({ to: 'worker1@tapugan.co.il', subject: S2, reply_to: 'X' }, ago(1), FA)]); state[DRAFTS_TRASHED_KEY] = JSON.stringify([{ at: tAgo(60), subject: S2, file: '20261216T122037-k7sbgo.txt', made: FA, agent: 'dev', why }]); });
      const tr = puts.filter((p) => p.url.indexOf(OD_DRAFT_TRASH) >= 0), trLines = draftsArr(state[DRAFTS_TRASHED_KEY]);
      check('draft_trash {file} again after a request an hour old that flow 8 skipped: a new request with the mailbox subject of the reply, marked retry, with the id for the watch', xf.json.ok && xf.json.requested && xf.json.retry === true && tr.length === 1 && JSON.parse(tr[0].body).subject === 'other' && JSON.parse(tr[0].body).id === ID && xf.json.subject === S2 && trLines[0].retry === true && trLines[0].id === ID, { j: xf.json, tr, trLines });
      xf = await runF({}, 200, null, () => { state[DRAFTS_TRASHED_KEY] = JSON.stringify([{ at: tAgo(3), subject: S2, file: 'r.txt', made: FA, agent: 'dev', why }]); });
      check('...a request 3 minutes old: 400 "requested at", nothing written', xf.status === 400 && /requested at/.test(xf.json.error) && !puts.length, xf.json);
      xf = await runF({}, 200, null, () => { state[DRAFTS_TRASHED_KEY] = JSON.stringify([{ at: tAgo(60), subject: S2, made: FA, agent: 'dev', why: 'no longer a draft' }]); });
      check('...already confirmed gone: 400 "already moved", nothing written', xf.status === 400 && /already moved/.test(xf.json.error) && !puts.length, xf.json);
    }
    delete state[DRAFTS_MADE_KEY]; delete state[DRAFTS_TRASHED_KEY]; delete state[DRAFTS_TEXT_KEY];
  }

  console.log('\n4e4. one folder for the flows (26/10/2026, Michael: "every automatic action from now on goes into this folder")');
  {
    const fsm = await import('node:fs'), pth = await import('node:path');
    const root = new URL('../../functions/', import.meta.url).pathname;
    const files = [];
    const walk = (d) => fsm.readdirSync(d, { withFileTypes: true }).forEach((e) => e.isDirectory() ? walk(pth.join(d, e.name)) : /\.js$/.test(e.name) && files.push(pth.join(d, e.name)));
    walk(root);
    // a folder straight under the safety folder whose name starts with "_" = a constant here, and only these four
    const ALLOWED = ['OD_INBOX', 'OD_AUTO', 'OD_ARCHIVE_DIR', 'OD_OCR_DIR'];
    const tops = [], direct = [];
    for (const f of files) {
      const src = fsm.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/export const (OD_[A-Z_]+) = '_/g)) if (ALLOWED.indexOf(m[1]) < 0) tops.push(pth.basename(f) + ' ' + m[1]);
      for (const m of src.matchAll(/(OD_ROOT \+ '_|\\u05d1\\u05d8\\u05d9\\u05d7\\u05d5\\u05ea\/_(?!\\u05d0\\u05d5\\u05d8\\u05d5|\\u05e0\\u05db\\u05e0\\u05e1|\\u05d8\\u05e7\\u05e1\\u05d8|\\u05d2\\u05e8\\u05e1))/g)) direct.push(pth.basename(f));
    }
    check('no new "_" folder straight under the safety folder: a folder a flow reads is OD_AUTO + "/" + its name (add it to OD_AUTO_DIRS)', tops.length === 0 && direct.length === 0, { tops, direct });
    check('the nine flow folders are inside OD_AUTO (flow 10, iso swaps: 31/10/2026; flow 11, forwards: 02/11/2026; flow 13, induction mail markers: 09/12/2026)', [OD_REQ, OD_DRAFT, OD_CAL_MOVE, OD_DRAFT_TRASH, OD_CAL_INVITE, OD_ISO_SWAP].every((x) => x.indexOf(OD_AUTO + '/') === 0) && OD_AUTO_DIRS.length === 11 && OD_DRAFT_DONE.indexOf(OD_AUTO + '/') === 0);
  }

  console.log('\n4e4b. a promise check-in waits while Michael is in a conversation (26/10/2026)');
  {
    const src = (await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
    const { HOLD_REF, HOLD_MS } = await import('./_build/routine-db.mjs');
    check('promise: and watch refs are held 5 minutes after an owner message, without answers only; overlap_ok lets an urgent one through', HOLD_REF.test('promise:p-1') && HOLD_REF.test('watch') && !HOLD_REF.test('dev 1') && !HOLD_REF.test('none') && HOLD_MS === 300000
      && /if \(!body\.answers && HOLD_REF\.test/.test(src) && src.indexOf("if (body.overlap_ok !== true) {") < src.indexOf('HOLD_REF.test(String(body.ref'));
    // the mock answers every notifications_log read with one row: an owner message "in the last 5 minutes"
    const held = await call({ op: 'wa_me', ref: 'promise:p-1', text: 'בדיקות שמיעה: תזכורת על השריון' });
    const urgent = await call({ op: 'wa_me', ref: 'promise:p-1', text: 'בדיקות שמיעה: תזכורת על השריון', overlap_ok: true });
    check('wa_me: a promise check-in is held while he talks; overlap_ok passes it on (here to "whatsapp not configured")', held.status === 400 && /held/.test(held.json.error) && urgent.json.error === 'whatsapp not configured', { held: held.json, urgent: urgent.json });
  }

  console.log('\n4e4c. wa_me stale, run through the handler (26/10/2026 retro: it was a source check)');
  {
    const T = new Date(Date.now() - 60000).toISOString(), later = new Date(Date.now() - 20000).toISOString();
    ownerIn = [{ ts: later, payload: { text: '1. \u05e8\u05d1\u05d9\u05e2\u05d9 08:00' } }];
    const q = await call({ op: 'wa_me', agent: 'routine-wa-assistant', answers: T, text: '\u05dc\u05d4\u05d6\u05d9\u05d6?\n1. \u05d1\u05e6\u05e2', choices: ['\u05d1\u05e6\u05e2', '\u05dc\u05d0'], overlap_ok: true });
    const r = await call({ op: 'wa_me', agent: 'routine-wa-assistant', answers: T, text: '\u05d4\u05d6\u05d6\u05ea\u05d9 \u05dc-08:00.', overlap_ok: true });
    ownerIn = [];
    const f = await call({ op: 'wa_me', agent: 'routine-wa-assistant', answers: T, text: '\u05dc\u05d4\u05d6\u05d9\u05d6?\n1. \u05d1\u05e6\u05e2', choices: ['\u05d1\u05e6\u05e2', '\u05dc\u05d0'], overlap_ok: true });
    ownerIn = null;
    check('wa_me run: a newer tap of his refuses an approval question (stale); another reply and a fresh question go on (here to "whatsapp not configured")', q.status === 400 && /^stale/.test(q.json.error) && r.json.error === 'whatsapp not configured' && f.json.error === 'whatsapp not configured', { q: q.json, r: r.json, f: f.json });
  }

  { // 28/12/2026 (Michael: "do it: allow with a reason"): a held twin goes out with twin_ok, and only with a real reason
    const said = 'ההדרכה נקבעה ליום רביעי בשעה שמונה בחדר ישיבות';
    const put = () => { state.wa_recent = JSON.stringify([{ t: Date.now() - 2000, a: 'other-run', x: said }]); };
    const go = (x) => callSent(Object.assign({ op: 'wa_me', agent: 'routine-wa-assistant', answers: new Date().toISOString(), text: said, overlap_ok: true }, x));
    put(); const held = await go({}); put(); const short = await go({ twin_ok: 'כן' }); put(); const ok = await go({ twin_ok: 'היום שגוי בהודעה הקודמת' });
    check('twin_ok: held without it or with a two-letter one; a real reason is sent', /^twin/.test(held.json.error) && /twin_ok/.test(held.json.error) && /^twin/.test(short.json.error) && ok.json.ok === true, { held: held.json, short: short.json, ok: ok.json });
    delete state.wa_recent; }

  console.log('\n4e4d. out_log for the quality checker (27/10/2026)');
  {
    const r = await call({ op: 'out_log', agent: 'routine-quality', since: new Date(Date.now() - 86400000).toISOString() });
    const q = calls.filter((c) => /notifications_log\?select=ts,event_type/.test(c.url)).pop();
    check('out_log: reads wa_out, owner_in and assistant since the time, the newest 300 (desc, turned back to oldest first); answers rows', r.json.ok && Array.isArray(r.json.rows) && q && /event_type=in\.\(wa_out,owner_in,assistant\)/.test(q.url) && /order=ts\.desc/.test(q.url), { j: r.json, url: q && q.url });
    check('out_log: asks for voice_err too, so a review sees why a voice message was not transcribed (20/11/2026)', q && /payload->>voice_err/.test(q.url) && /payload->>media_id/.test(q.url));
    check('out_log: no since, more than 4 days back, or an extra field = refused', (await call({ op: 'out_log' })).status === 400 && (await call({ op: 'out_log', since: '2020-01-01T00:00:00Z' })).status === 400 && (await call({ op: 'out_log', since: new Date().toISOString(), table: 'x' })).status === 400);
  }

  console.log('\n4e4e. quota mode (27/10/2026, ideas-lab 11, a test week first)');
  {
    const now = Date.parse('2026-10-27T09:00:00Z'), res = (d) => Math.round((now + d * 864e5) / 1000);
    const half = quotaMode(0.58, res(3.5), now), ahead = quotaMode(0.70, res(3.5), now), full = quotaMode(0.86, res(0.5), now);
    check('quotaMode: 58% at half the week = normal; 70% at half = save; 86% near the end = save; dry until ' + QUOTA_DRY_UNTIL,
      half.mode === 'normal' && half.elapsed === 0.5 && ahead.mode === 'save' && full.mode === 'save' && half.dry === true && quotaMode(0.2, Math.round(Date.parse(QUOTA_DRY_UNTIL + 'T09:00:00Z') / 1000) + 3 * 86400, Date.parse(QUOTA_DRY_UNTIL + 'T09:00:00Z')).dry === false, { half, ahead, full });
    const pn = Date.parse('2026-10-29T08:00:00Z');
    check('agentsPause: a real day within 21 days = paused; past, today, far, bad format, 31/02 = refused; key readable',
      agentsPause('2026-10-31', pn).paused === true && !!agentsPause('2026-10-29', pn).error && !!agentsPause('2026-10-28', pn).error
      && !!agentsPause('2026-12-01', pn).error && !!agentsPause('31/10/2026', pn).error && !!agentsPause('2026-02-31', pn).error
      && STATE_READ.indexOf(PAUSE_KEY) >= 0 && PAUSE_MAX_DAYS === 21);
    check('quotaMode: util as percent, resets_at in ms, or a window already over = refused', !!quotaMode(58, res(3), now).error && !!quotaMode(0.5, res(3) * 1000, now).error && !!quotaMode(0.5, res(-1), now).error);
    const r = await call({ op: 'quota_set', agent: 'routine-quality', util: 0.4, resets_at: Math.round(Date.now() / 1000) + 5 * 86400 });
    const st = state[QUOTA_KEY] && JSON.parse(state[QUOTA_KEY]);
    check('quota_set: written to quota_mode with the mode the server decided, readable by state_get; an extra field = refused', r.json.ok && st && st.mode === 'normal' && st.agent === 'routine-quality' && STATE_READ.indexOf(QUOTA_KEY) >= 0
      && (await call({ op: 'quota_set', agent: 'a-b', util: 0.4, resets_at: Math.round(Date.now() / 1000) + 86400, mode: 'normal' })).status === 400, { r: r.json, st });
    // 05/12/2026: a save whose window already reset is read as normal (dev-20261205062421-t3nf)
    state[QUOTA_KEY] = JSON.stringify({ at: '2026-12-04T06:42:00Z', util: 0.95, resets: new Date(Date.now() - 3600e3).toISOString(), mode: 'save', dry: false });
    const g1 = await call({ op: 'state_get', key: QUOTA_KEY }), v1 = JSON.parse(g1.json.rows[0].value);
    state[QUOTA_KEY] = JSON.stringify({ at: '2026-12-04T06:42:00Z', util: 0.95, resets: new Date(Date.now() + 3600e3).toISOString(), mode: 'save', dry: false });
    const g2 = await call({ op: 'state_get', keys: [QUOTA_KEY] }), v2 = JSON.parse(g2.json.rows[0].value);
    check('quotaLive: save after resets = normal (was save, reset); save before resets stays save; broken or normal unchanged',
      v1.mode === 'normal' && v1.was === 'save' && v1.reset === true && v1.util === 0.95 && v2.mode === 'save' && !v2.reset
      && quotaLive('x{', Date.now()) === 'x{' && quotaLive('{"mode":"normal","resets":"2020-01-01T00:00:00Z"}', Date.now()) === '{"mode":"normal","resets":"2020-01-01T00:00:00Z"}', { v1, v2 });
    delete state[QUOTA_KEY];
  }

  console.log('\nowner gate (25/12/2026, security review; Michael: "בצע: להוסיף לשתיהן (מומלץ)"): ctr_remind and works_mail_now need his own בצע, used once');
  {
    const { REMIND_MODE } = await import('./_build/ctr-req.mjs');
    const M0 = await import('./_build/routine-db.mjs');
    const M0W = await import('./_build/works.mjs');
    const FRI0 = M0W.fridayOf(new Date()), WMN = M0.worksMailRef(false, FRI0), WMA = M0.worksMailRef(true, FRI0);
    let sq = 0;
    const OKG = (extra, text) => [{ ts: new Date(Date.now() - 60e3 + (++sq) * 10).toISOString(), text: text || 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }];
    const OLD = () => [{ ...OKG()[0], ts: new Date(Date.now() - 3 * 3600e3).toISOString() }];
    const keepGraph = graph, keepOwner = ownerIn;
    const sent = [];
    const WKEYS = ['works_mail_on', 'works_mail_to', 'works_mail_last', 'works_ask_last', 'works_mail_maybe'];
    const LIST_TO = 'maint' + String.fromCharCode(64) + String(SITE.mailDomain).replace(/^@/, '');
    const fresh = (mode) => { delete state.small_ok_used; if (mode === undefined) delete state[REMIND_MODE]; else state[REMIND_MODE] = mode; WKEYS.forEach((k) => { delete state[k]; }); sent.length = 0; calls = []; };
    const mailOn = () => { state.works_mail_on = 'true'; state.works_mail_to = JSON.stringify({ to: [LIST_TO] }); };
    const R = { op: 'ctr_remind', agent: 'routine-wa-assistant', mode: 'on', why: 'Michael: turn the reminders on', approved: 'בצע' };
    const W = { op: 'works_mail_now', agent: 'routine-wa-assistant', approved: 'בצע' };
    let qForce = null; // the ref of the last question that went to Michael; null = the question of the very action called
    const refOf = (b) => (b.op === 'ctr_remind' ? 'ctr_remind:' + b.mode : b.again ? WMA : WMN);
    // his message is a tap ON the question (ctx); the question is the one of the action called, unless a test forces another
    // his message is a tap ON the question (ctx); the question is the one of the action called, unless a test forces another.
    // "again": the question is asked after the last try (the time works_mail_maybe was written), so both are a moment ahead.
    let agSeq = 0;
    const callG = (b) => {
      const ahead = b.again ? 5000 + (++agSeq) * 3000 : 0;
      asstOut = [{ ts: new Date(Date.now() - 3 * 3600e3 - 1).toISOString(), ref: 'none', wamid: 'w.old' }, { ts: new Date(Date.now() + (ahead ? ahead : -600e3)).toISOString(), ref: qForce === null ? refOf(b) : qForce, wamid: 'w.q' }];
      if (Array.isArray(ownerIn)) ownerIn = ownerIn.map((r) => (r && r.ctx === undefined ? { ...r, ctx: 'w.q', choice: '1', ...(ahead ? { ts: new Date(Date.now() + ahead + 1000).toISOString() } : {}) } : r));
      return call(b, 'k-123', 'POST', { ...ENV, TRUSTEE_NOTIFY_SECRET: 'nsec' });
    };
    const worksRead = () => calls.filter((c) => /server_state/.test(c.url) && /works_mail_on/.test(c.url)).length;
    const modeW = () => calls.filter((c) => /server_state/.test(c.url) && c.method !== 'GET' && (c.url.indexOf(REMIND_MODE) >= 0 || String(c.body || '').indexOf(REMIND_MODE) >= 0)).length;
    try {
      graph = async (u, o) => { if (/\/me\/sendMail$/.test(String(u))) { sent.push(JSON.parse(o.body)); return new Response('', { status: 202 }); } return new Response('{}', { status: 500 }); };
      // ---- ctr_remind ----
      fresh('off'); ownerIn = OKG();
      let x = await callG({ ...R, approved: undefined });
      check('ctr_remind: no `approved` = 400, the switch is not written', x.status === 400 && !x.json.ok && state[REMIND_MODE] === 'off' && modeW() === 0, x.json);
      for (const [name, own, ap] of [
        ['no message of Michael at all', [], 'בצע'],
        ['a voice message', OKG({ voice: 'true' }), 'בצע'],
        ['a forwarded message', OKG({ forwarded: 'true' }), 'בצע'],
        ['a file with a caption', OKG({ media_id: 'm1' }), 'בצע'],
        ['a negated one ("לא, בצע")', OKG(null, 'לא, בצע'), 'לא, בצע'],
        ['other words than he wrote', OKG(null, 'בצע את הראשון'), 'בצע'],
        ['a request with no "בצע" quoted as the approval', OKG(null, 'תפעיל את התזכורות'), 'תפעיל את התזכורות'],
        ['a "בצע" older than two hours', OLD(), 'בצע'],
        ['a "בצע" of another channel (mail)', OKG({ channel: 'email' }), 'בצע'],
      ]) {
        fresh('off'); ownerIn = own;
        x = await callG({ ...R, approved: ap });
        check('ctr_remind: ' + name + ' = 400, the switch is not written', x.status === 400 && !x.json.ok && state[REMIND_MODE] === 'off' && modeW() === 0 && !state.small_ok_used, x.json);
      }
      for (const agent of ['dev-session', 'wa-hook', 'duet', 'routine-wa-core']) {
        fresh('off'); ownerIn = [];
        x = await callG({ ...R, agent });
        const y = await callG({ ...R, agent, approved: undefined });
        check('ctr_remind: another agent name (' + agent + ') does not pass the gate', x.status === 400 && y.status === 400 && state[REMIND_MODE] === 'off' && modeW() === 0, [x.json, y.json]);
      }
      fresh('off'); ownerIn = OKG();
      x = await callG(R);
      check('ctr_remind: with his "בצע" the switch moves, the answer says what it was, and the message is marked used', x.json.ok === true && x.json.mode === 'on' && x.json.was === 'off' && state[REMIND_MODE] === 'on' && !!state.small_ok_used, { x: x.json, used: state.small_ok_used });
      x = await callG({ ...R, mode: 'off', why: 'the same message again' });
      check('ctr_remind: the same "בצע" again = 400, one "בצע" = one change', x.status === 400 && !x.json.ok && state[REMIND_MODE] === 'on', x.json);
      ownerIn = OKG();
      x = await callG({ ...R, mode: 'off', why: 'Michael: stop them' });
      check('ctr_remind: turning OFF is gated the same way, and passes with a new "בצע"', x.json.ok && x.json.mode === 'off' && x.json.was === 'on' && state[REMIND_MODE] === 'off', x.json);
      ownerIn = OKG({ channel: 'chat' });
      x = await callG({ ...R, mode: 'test', why: 'Michael in the chat page' });
      check('ctr_remind: his "בצע" in the chat page counts too', x.json.ok && state[REMIND_MODE] === 'test', x.json);
      fresh(); ownerIn = OKG();
      x = await callG(R);
      check('ctr_remind: no row yet (the default off) = written, was "off"', x.json.ok && state[REMIND_MODE] === 'on' && x.json.was === 'off', x.json);
      fresh('off'); ownerIn = OKG();
      const two = await Promise.all([callG(R), callG({ ...R, mode: 'test' })]);
      check('ctr_remind: two calls at once with one "בצע" = one change', two.filter((y) => y.json.ok).length === 1 && two.filter((y) => y.status === 400).length === 1 && state[REMIND_MODE] === (two.find((y) => y.json.ok) || { json: {} }).json.mode, two.map((y) => y.json));
      fresh('off'); ownerIn = OKG();
      const bad = await Promise.all([{ ...R, mode: 'maybe' }, { ...R, why: '' }, { ...R, extra: 1 }, { ...R, approved: 'בצע' + String.fromCharCode(0x200f) }, { ...R, approved: ['בצע'] }].map((b) => callG(b)));
      check('ctr_remind: a bad mode, no why, an extra field, a hidden mark or a list in `approved` = 400, nothing used', bad.every((y) => y.status === 400 && !y.json.ok) && state[REMIND_MODE] === 'off' && !state.small_ok_used, bad.map((y) => y.json));
      // ---- works_mail_now ----
      fresh(); ownerIn = OKG(); mailOn();
      x = await callG({ op: 'works_mail_now', agent: 'routine-wa-assistant' });
      check('works_mail_now: no `approved` = 400, the works switch is not even read, no mail', x.status === 400 && !x.json.ok && worksRead() === 0 && sent.length === 0 && !('works_mail_last' in state), x.json);
      for (const [name, own] of [['no message of Michael', []], ['a voice message', OKG({ voice: 'true' })], ['a forwarded message', OKG({ forwarded: 'true' })], ['a "בצע" older than two hours', OLD()], ['a "בצע" of another channel', OKG({ channel: 'email' })]]) {
        fresh(); ownerIn = own; mailOn();
        x = await callG(W);
        check('works_mail_now: ' + name + ' = 400, nothing read, no mail, the Friday is not taken', x.status === 400 && !x.json.ok && worksRead() === 0 && sent.length === 0 && !('works_mail_last' in state), x.json);
      }
      for (const agent of ['dev-session', 'wa-hook', 'duet']) {
        fresh(); ownerIn = []; mailOn();
        x = await callG({ ...W, agent });
        const y = await callG({ op: 'works_mail_now', agent });
        check('works_mail_now: another agent name (' + agent + ') does not pass the gate', x.status === 400 && y.status === 400 && sent.length === 0 && worksRead() === 0, [x.json, y.json]);
      }
      fresh(); ownerIn = OKG(); mailOn();
      x = await callG({ ...W, text: 'my own words' });
      const x2 = await callG({ ...W, to: ['someone'] });
      check('works_mail_now: still no text and no recipients from the caller', x.status === 400 && x2.status === 400 && /field not allowed/.test(x.json.error) && sent.length === 0 && !state.small_ok_used, [x.json, x2.json]);
      fresh(); ownerIn = OKG();
      x = await callG(W);
      check('works_mail_now: with his "בצע" the call reaches the works code (here: the weekly mail is off, so nothing goes and his "בצע" is kept)', x.status === 200 && /weekly mail is off/.test(x.json.error || '') && worksRead() >= 1 && sent.length === 0 && !state.small_ok_used, x.json);
      mailOn();
      x = await callG(W);
      check('works_mail_now: the same "בצע" then sends the fixed mail once, to the list of the database only', x.status === 200 && x.json.ok === true && sent.length === 1 && sent[0].message.toRecipients.length === 1 && sent[0].message.toRecipients[0].emailAddress.address === LIST_TO && !!state.small_ok_used, { x: x.json, sent: sent.length });
      {
        const n1 = sent.length;
        delete state.works_mail_last;
        x = await callG(W);
        check('works_mail_now: the same "בצע" again = 400, no second mail even when the Friday is free again', x.status === 400 && sent.length === n1 && !('works_mail_last' in state), x.json);
        fresh(); ownerIn = OKG(); mailOn();
        const twoW = await Promise.all([callG(W), callG(W)]);
        check('works_mail_now: two calls at once with one "בצע" = one mail', sent.length === 1 && twoW.filter((y) => y.json.ok).length === 1, twoW.map((y) => y.json));
        fresh(); ownerIn = OKG(); mailOn();
        graph = async () => new Response(JSON.stringify({ error: { code: 'ErrorInvalidRecipients', message: 'bad' } }), { status: 400 });
        x = await callG(W);
        check('works_mail_now: a send Outlook refused (400) gives the Friday back, and says his "בצע" was used and no mail went', x.status === 200 && !x.json.ok && !x.json.maybe_sent && !!state.small_ok_used && /no mail went/.test(x.json.note || '') && !/^\d{4}-\d\d-\d\d$/.test(String(state.works_mail_last || '')), { x: x.json, last: state.works_mail_last });
        // security review 25/12/2026 (path 2c): Outlook took the mail and the answer was lost; a second "בצע" sent it again
        const okGraph = async (u, o) => { if (/\/me\/sendMail$/.test(String(u))) { sent.push(JSON.parse(o.body)); return new Response('', { status: 202 }); } return new Response('{}', { status: 500 }); };
        const lostG = (f) => async (u) => { if (/\/me\/sendMail$/.test(String(u))) { sent.push('gone'); return f(); } return new Response('{}', { status: 500 }); };
        for (const [name, g] of [['the answer of Outlook is lost (timeout)', lostG(() => { throw new Error('The operation was aborted due to timeout'); })], ['Outlook answers 504', lostG(() => new Response('{}', { status: 504 }))]]) {
          fresh(); ownerIn = OKG(); mailOn(); graph = g;
          x = await callG(W);
          const fri = state.works_mail_last;
          check('works_mail_now: ' + name + ' = "may have gone", the week stays taken and marked, the note says to look in Sent Items', x.status === 200 && !x.json.ok && x.json.maybe_sent === true && /^\d{4}-\d\d-\d\d$/.test(String(fri)) && state.works_mail_maybe === fri && /MAY have gone/.test(x.json.note) && /Sent Items/.test(x.json.note) && /again: true/.test(x.json.note) && sent.length === 1, { x: x.json, fri });
          ownerIn = OKG();
          x = await callG(W);
          check('...and a second "בצע" does not send it again', !x.json.ok && /already sent/.test(x.json.error || '') && sent.length === 1 && state.works_mail_last === fri, x.json);
          // round 2: the locked week has a way out, with Michael's own "do it" on its own question
          asstOut = []; calls = [];
          x = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant' });
          check('...works_mail_ask on the locked week asks nothing and says why (may have gone, Sent Items, again: true)', !x.json.ok && /MAY have gone/.test(x.json.error) && /Sent Items/.test(x.json.error) && /again: true/.test(x.json.error) && !calls.some((c) => /graph\.facebook/.test(c.url)), x.json);
          x = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant', again: true });
          const arow = calls.filter((c) => /notifications_log/.test(c.url) && c.method === 'POST').map((c) => JSON.parse(c.body)[0]).filter((r) => r && r.event_type === 'assistant')[0];
          check('...works_mail_ask again: the question "I looked, it is not there, send again" goes out with its own ref', x.json.ok === true && arow && arow.payload.ref === WMA && /בפריטים שנשלחו/.test(arow.payload.text) && arow.payload.text.indexOf(LIST_TO) > 0, { x: x.json, arow });
          graph = okGraph; ownerIn = OKG();
          x = await callG(W);
          check('...his tap on the "send again" question does not open the plain send, and the plain question does not open "again"', x.status === 200 && /already sent/.test(x.json.error) && sent.length === 1, x.json);
          qForce = WMN; ownerIn = OKG();
          x = await callG({ ...W, again: true });
          qForce = null;
          check('...(a tap on the plain question = 400 for again)', x.status === 400 && sent.length === 1, x.json);
          ownerIn = OKG();
          x = await callG({ ...W, again: true });
          check('...works_mail_now again, after his tap on that question: one mail, the mark is cleared', x.json.ok === true && x.json.again === true && sent.length === 2 && state.works_mail_maybe === 'none' && state.works_mail_last === fri, { x: x.json, m: state.works_mail_maybe });
          ownerIn = OKG();
          x = await callG({ ...W, again: true });
          check('...and a second "again" sends nothing', !x.json.ok && sent.length === 2, x.json);
        }
        for (const [name, g] of [['Outlook answers 503 (busy)', lostG(() => new Response('{}', { status: 503 }))], ['the connection never opened', lostG(() => { throw new TypeError('fetch failed'); })], ['Outlook answers 429', lostG(() => new Response('{}', { status: 429 }))]]) {
          fresh(); ownerIn = OKG(); mailOn(); graph = g;
          x = await callG(W);
          check('works_mail_now: ' + name + ' = not sent: the week is given back and not marked (round 2: a 503 locked the week)', x.status === 200 && !x.json.ok && !x.json.maybe_sent && state.works_mail_last === 'none' && !state.works_mail_maybe && /no mail went/.test(x.json.note || ''), { x: x.json, last: state.works_mail_last });
          graph = okGraph; ownerIn = OKG();
          x = await callG(W);
          check('...and a new "בצע" sends', x.json.ok === true && sent.filter((m) => m !== 'gone').length === 1, x.json);
        }
        // round 3: two taps on ONE "send again" question; the first try ends unclear again, the second tap must not send
        {
          fresh(); ownerIn = OKG(); mailOn(); graph = lostG(() => { throw new Error('The operation was aborted due to timeout'); });
          await callG(W);
          const tQ = Date.now() + 30; await new Promise((r) => setTimeout(r, 80)); // the question is asked after the first mark and before the try
          const qA = { ts: new Date(tQ).toISOString(), ref: WMA, wamid: 'w.again' };
          const tapA = (ms) => [{ ...OKG()[0], ts: new Date(tQ + ms).toISOString(), ctx: 'w.again', choice: '1' }];
          const rawA = () => { asstOut = [qA]; return call({ ...W, again: true }, 'k-123', 'POST', { ...ENV, TRUSTEE_NOTIFY_SECRET: 'nsec' }); };
          ownerIn = tapA(1000);
          x = await rawA();
          const handed = sent.length;
          await new Promise((r) => setTimeout(r, 5));
          ownerIn = tapA(2000);
          const y3 = await rawA();
          check('round 3: the first tap on "send again" ends unclear (2 handed in all); a second tap on the SAME question = 400, nothing more handed to Outlook', x.json.maybe_sent === true && handed === 2 && y3.status === 400 && sent.length === 2, [x.status, x.json.maybe_sent, handed, y3.status, sent.length, String(y3.json.error).slice(0, 60)]);
          graph = okGraph; ownerIn = OKG();
          const y4 = await callG({ ...W, again: true });
          check('...a NEW question asked after that try, and his tap on it, sends', y4.json.ok === true && sent.filter((m) => m !== 'gone').length === 1, y4.json);
        }
        // round 3: the ref names the week; a tap on last week's question, or on a ref with no week, does not send this week's mail
        for (const old of [M0.worksMailRef(false, '2026-01-02'), 'works_mail:now', 'works_mail:now:']) {
          fresh(); ownerIn = OKG(); mailOn(); qForce = old;
          x = await callG(W);
          check('a tap on a works mail question of another week (' + old + ') = 400, no mail', x.status === 400 && sent.length === 0, x.json);
        }
        qForce = null;
        // round 3: "_" in a ref is not a wildcard: a question whose ref only looks like the family does not count as its newest
        {
          const t0 = Date.now(), Q = (ms, wamid, ref) => ({ ts: new Date(t0 - ms).toISOString(), wamid, ref });
          fresh('off'); asstOut = [Q(300e3, 'w.on', 'ctr_remind:on'), Q(200e3, 'w.x', 'ctrXremind:off')]; ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), ctx: 'w.on', choice: '1' }];
          x = await call(R, 'k-123', 'POST', { ...ENV, TRUSTEE_NOTIFY_SECRET: 'nsec' });
          const lastQ = calls.filter((c) => /notifications_log/.test(c.url) && /order=ts\.desc&limit=1/.test(c.url) && /payload->>ref=/.test(c.url)).pop();
          check('the newest question of the family is read by an exact list (in), never by LIKE', x.json.ok === true && lastQ && /payload->>ref=in\.\(/.test(lastQ.url) && !/like\./.test(lastQ.url) && decodeURIComponent(lastQ.url).indexOf('"ctr_remind:on"') > 0, lastQ && lastQ.url);
        }
        fresh(); mailOn(); state.works_mail_last = M0W.fridayOf(new Date()); asstOut = []; calls = [];
        x = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant' });
        const xa = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant', again: true });
        const xb = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant', again: 'yes' });
        check('works_mail_ask: a week already sent is not asked about; again only for a week marked "may have gone"; again must be true', !x.json.ok && /already sent/.test(x.json.error) && !xa.json.ok && /not/.test(xa.json.error) && xb.status === 400 && !calls.some((c) => /graph\.facebook/.test(c.url)), [x.json, xa.json, xb.json]);
        ownerIn = OKG();
        x = await callG({ ...W, again: true });
        check('works_mail_now again on a week that is not marked: nothing goes, his "בצע" is not used', !x.json.ok && /nothing to send again/.test(x.json.error) && sent.length === 0 && !state.small_ok_used, x.json);
        fresh();
        graph = async (u, o) => { if (/\/me\/sendMail$/.test(String(u))) { sent.push(JSON.parse(o.body)); return new Response('', { status: 202 }); } return new Response('{}', { status: 500 }); };
      }
      // ---- security review 25/12/2026 (path 2a): the "בצע" must answer the question of this very action ----
      for (const ref of ['none', 'standing:abcd1234', 'workscond:abcd1234', 'calmove:abcd1234', 'talkpub:abcd1234', 'tourclose:abcd1234', 'ctr_remind:off', 'ctr_remind:test', WMN]) {
        fresh('off'); ownerIn = OKG(); qForce = ref;
        x = await callG(R);
        check('ctr_remind (on): a typed "בצע" after another question (' + ref + ') = 400, the switch is not written, his "בצע" not used', x.status === 400 && /ctr_remind_ask/.test(x.json.error) && state[REMIND_MODE] === 'off' && !state.small_ok_used, x.json);
      }
      for (const ref of ['none', 'standing:abcd1234', 'workscond:abcd1234', 'calinvite:abcd1234', 'msgpref:abcd1234', 'sign:abcd', 'ctr_remind:on']) {
        fresh(); ownerIn = OKG(); mailOn(); qForce = ref;
        x = await callG(W);
        check('works_mail_now: a typed "בצע" after another question (' + ref + ') = 400, no mail, his "בצע" not used', x.status === 400 && /works_mail_ask/.test(x.json.error) && sent.length === 0 && worksRead() === 0 && !state.small_ok_used, x.json);
      }
      qForce = null;
      { // a tap ON the question (ctx), with other messages after it
        const t0 = Date.now();
        const Q = (ms, wamid, ref) => ({ ts: new Date(t0 - ms).toISOString(), wamid, ref });
        const tapOn = (ctx, ms) => [{ ...OKG()[0], ts: new Date(t0 - (ms || 60e3)).toISOString(), choice: '1', ctx }];
        const raw = (b) => call(b, 'k-123', 'POST', { ...ENV, TRUSTEE_NOTIFY_SECRET: 'nsec' });
        fresh('off'); asstOut = [Q(300e3, 'w.on', 'ctr_remind:on'), Q(200e3, 'w.draft', 'none')]; ownerIn = tapOn('w.on');
        x = await raw({ ...R, mode: 'off' });
        const y = await raw(W);
        check('a tap on "turn on" does not approve "turn off", and not the works mail', x.status === 400 && y.status === 400 && state[REMIND_MODE] === 'off' && sent.length === 0 && !state.small_ok_used, [x.json, y.json]);
        x = await raw(R);
        check('...and approves "turn on", though another message went out after the question', x.json.ok === true && state[REMIND_MODE] === 'on', x.json);
        fresh('off'); asstOut = [Q(300e3, 'w.draft', 'none'), Q(200e3, 'w.on', 'ctr_remind:on')]; ownerIn = tapOn('w.draft');
        x = await raw(R);
        check('path 2a: a tap on an unrelated plain question does not open the switch, though its own question is the last message', x.status === 400 && state[REMIND_MODE] === 'off', x.json);
        fresh(); mailOn(); asstOut = [Q(300e3, 'w.draft', 'none'), Q(200e3, 'w.mail', WMN)]; ownerIn = tapOn('w.draft');
        x = await raw(W);
        check('path 2a: a tap on an unrelated plain question does not send the works mail', x.status === 400 && sent.length === 0 && worksRead() === 0, x.json);
        ownerIn = tapOn('w.mail');
        x = await raw(W);
        check('...a tap on the works mail question does', x.json.ok === true && sent.length === 1, x.json);
        fresh('off'); asstOut = [Q(200e3, 'w.on', 'ctr_remind:on')]; ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), choice: '1' }];
        x = await raw(R);
        check('a WhatsApp tap that names no message is tied to nothing = 400', x.status === 400 && state[REMIND_MODE] === 'off', x.json);
        // round 2: a typed "do it" on no message is not taken (he may mean an earlier question), on WhatsApp and in the chat page
        for (const channel of ['whatsapp', 'chat']) {
          fresh(); mailOn(); asstOut = [Q(300e3, 'w.draft', 'none'), Q(200e3, 'w.mail', WMN)]; ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), channel }];
          x = await raw(W);
          fresh('off'); asstOut = [Q(200e3, 'w.on', 'ctr_remind:on')]; ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), channel }];
          const y2 = await raw(R);
          check('a typed "בצע" (' + channel + ') right after the question, on no message = 400 for both, and the refusal says to tap the button', x.status === 400 && y2.status === 400 && /TAPPED/.test(x.json.error) && /tap the button/.test(y2.json.error) && sent.length === 0 && state[REMIND_MODE] === 'off', [x.json, y2.json]);
        }
        // the chat page: the tap names the log line of the message (ctx "log:<id>")
        fresh(); mailOn(); asstOut = [{ ...Q(300e3, null, 'none'), id: 'wa1' }, { ...Q(200e3, null, WMN), id: 'wa2' }];
        ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), channel: 'chat', choice: '1', ctx: 'log:wa1' }];
        x = await raw(W);
        check('chat page: a tap on the old button of another question does not send the works mail', x.status === 400 && sent.length === 0, x.json);
        ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), channel: 'chat', choice: '1', ctx: 'log:wa2' }];
        x = await raw(W);
        check('chat page: a tap on the button of the works mail question sends it', x.json.ok === true && sent.length === 1, x.json);
        // round 2: the question itself has an age, and only the newest question of the family counts
        fresh(); mailOn(); asstOut = [Q(3 * 3600e3, 'w.mail', WMN)]; ownerIn = tapOn('w.mail');
        x = await raw(W);
        check('a fresh tap on a question sent 3 hours ago = 400, no mail', x.status === 400 && sent.length === 0, x.json);
        fresh('off'); asstOut = [Q(3600e3, 'w.on', 'ctr_remind:on'), Q(1800e3, 'w.off', 'ctr_remind:off')]; ownerIn = tapOn('w.on');
        x = await raw(R);
        check('a tap on an older "turn on" after "stop" was asked = 400, the switch stays', x.status === 400 && state[REMIND_MODE] === 'off', x.json);
        ownerIn = tapOn('w.off');
        x = await raw({ ...R, mode: 'off' });
        check('...and the tap on the newest question of the switch works', x.json.ok === true, x.json);
        fresh('off'); asstOut = [Q(300e3, 'w.on', 'ctr_remind:on')]; ownerIn = tapOn('w.on', 400e3);
        x = await raw(R);
        check('an approval from before the question was sent = 400', x.status === 400 && state[REMIND_MODE] === 'off', x.json);
        // path 4d (a false refusal): a valid "בצע" on the question, then a tap on another question
        fresh('off'); asstOut = [Q(400e3, 'w.on', 'ctr_remind:on'), Q(200e3, 'w.st', 'standing:q1q1q1q1')];
        ownerIn = [{ ...OKG()[0], ts: new Date(t0 - 300e3).toISOString(), choice: '1', ctx: 'w.on' }, { ...OKG()[0], ts: new Date(t0 - 60e3).toISOString(), choice: '1', ctx: 'w.st' }];
        x = await raw(R);
        check('path 4d: a later tap on another question does not hide the valid "בצע" on this one', x.json.ok === true && state[REMIND_MODE] === 'on' && Date.parse(JSON.parse(state.small_ok_used).w || state.small_ok_used) === t0 - 300e3, { x: x.json, used: state.small_ok_used });
      }
      { // round 3: a tap in the chat page that matched no message opens no small write; a typed "do it" there still does
        const row = (extra) => [{ ...OKG()[0], channel: 'chat', ...extra }];
        const nm = { op: 'drl_add', agent: 'routine-wa-assistant', approved: 'בצע', why: 'a drill row', ty: 'תרגיל פינוי כולל', d: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) };
        fresh(); asstOut = []; ownerIn = row({ choice: '1' });
        x = await call(nm);
        ownerIn = row({});
        const y5 = await call(nm);
        check('chat page: a tap that matched no message = no small write (400, his "בצע" not used); typed text passes the gate', x.status === 400 && /no unused/.test(x.json.error) && !/no unused/.test(String(y5.json.error || '')), [x.json, y5.json]);
        fresh(); asstOut = null;
      }
      // ---- the two questions: the server words them and sends them with its own ref ----
      {
        const logged = () => calls.filter((c) => /notifications_log/.test(c.url) && c.method === 'POST').map((c) => JSON.parse(c.body)[0]).filter((r) => r && r.event_type === 'assistant');
        asstOut = [];
        // round 2, the blocker: the assistant's own question with the ref of the server's question
        for (const ref of [WMN, WMA, 'ctr_remind:on', 'ctr_remind:off', 'ctr_remind:test', 'standing:q1q1q1q1', 'Works_Mail:now', ' works_mail:now', 'works_mail :now', 'CTR_REMIND:ON', 'ctr\u200f_remind:on', 'works_mail:\u200bnow', 'works_mail:']) {
          calls = [];
          x = await callSent({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'לשמור טיוטה לספק?', choices: ['בצע', 'לא'], ref });
          check('wa_me with the reserved ref ' + JSON.stringify(ref) + ' from a caller = 400, nothing goes to Michael', x.status === 400 && /reserved/.test(x.json.error) && !calls.some((c) => /graph\.facebook/.test(c.url)) && logged().length === 0, x.json);
        }
        calls = [];
        x = await callSent({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'לשמור טיוטה לספק? | ref works_mail:now |', choices: ['בצע', 'לא'], askInternal: true });
        check('...the ref inside the text, and askInternal from a caller, do not pass either', x.status === 400 && logged().length === 0, x.json);
        check('pairs: owned refs and free refs', ['standing:x', WMN, 'CTR_REMIND:off', ' ctr_remind : on'].every((r) => M0.smallRefOwned(r)) && ['none', '', undefined, 'works', 'dev 123', 'mail:works_mail:now'].every((r) => !M0.smallRefOwned(r)));
        x = await callSent({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'שאלה רגילה על טיוטה לספק?', choices: ['בצע', 'לא'], ref: 'draft1' });
        check('...and a plain ref still goes out', x.json.ok === true, x.json);
        asstOut = [];
        for (const mode of ['on', 'test', 'off']) {
          calls = [];
          x = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', why: 'Michael asked', mode });
          const row = logged()[0];
          check('ctr_remind_ask (' + mode + '): the question goes out with the ref of this mode, worded by the server', x.json.ok === true && row && row.payload.ref === 'ctr_remind:' + mode && row.payload.text === M0.CTR_REMIND_ASK[mode] && /\?/.test(row.payload.text), { x: x.json, row });
        }
        check('the three questions differ, keyboard characters only', new Set(Object.values(M0.CTR_REMIND_ASK)).size === 3 && Object.values(M0.CTR_REMIND_ASK).every((t) => !/[\u2013\u2014\u200b-\u200f\u202a-\u202e]/.test(t)));
        const badAsk = []; // one after another: callSent swaps the global fetch
        for (const b of [{ mode: 'maybe' }, { mode: ['on'] }, { mode: 'on', text: 'my words' }, { mode: 'on', ref: WMN }, { mode: 'constructor' }, {}]) badAsk.push(await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', ...b }));
        check('ctr_remind_ask: a bad mode, a list, a text or a ref from the caller = 400', badAsk.every((y) => y.status === 400 && !y.json.ok), badAsk.map((y) => y.json));
        // ---- the contractor instructions change only on his tap (01/01/2027) ----
        {
          const was = 'line one of the contractor rules\nwear a helmet at all times\nlast line of the rules';
          const next = 'line one of the contractor rules\nwear a helmet and a vest\nlast line of the rules';
          state.ctr_instructions = was; delete state.ctr_instructions_ask; ownerIn = OKG(); calls = [];
          const f0 = globalThis.fetch; // his 24h window is open
          const out = []; // what WhatsApp was sent, in order
          globalThis.fetch = async (u, o) => {
            const su = String(u), ok = (j) => new Response(JSON.stringify(j), { status: 200 });
            if (su.includes('server_state?key=eq.wa_owner_in_at')) return ok([{ value: new Date().toISOString() }]);
            if (su.includes('/rest/v1/notification_prefs')) return ok([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
            if (su.startsWith('https://graph.facebook.com/') && (o || {}).method === 'POST') { out.push(String(o.body)); return ok({ messages: [{ id: 'wamid.ask' }] }); }
            return f0(u, o);
          };
          const asks = (v, more) => call({ op: 'ctr_instructions_ask', agent: 'routine-wa-assistant', why: 'Michael asked', value: v, ...(more || {}) }, 'k-123', 'POST', { ...ENV, META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' });
          x = await callSent({ op: 'state_set', agent: 'routine-wa-assistant', why: 'Michael asked', key: 'ctr_instructions', value: next });
          check('state_set ctr_instructions = 403 naming ctr_instructions_ask, the text stays', x.status === 403 && /ctr_instructions_ask/.test(x.json.error) && state.ctr_instructions === was, x.json);
          x = await asks(was);
          check('ctr_instructions_ask with the same text: nothing asked', x.json.same === true && !logged().length && !state.ctr_instructions_ask, x.json);
          const bad = [];
          for (const [v, more] of [['short', null], [['a list of rules that is long enough'], null], [next + '\u200fhidden', null], [next + ' \u2014 dash', null], [next + String.fromCodePoint(0xe0061), null], [next + '\u3164', null], [next, { text: 'my words' }], [next, { ref: 'x' }]]) bad.push(await asks(v, more));
          check('ctr_instructions_ask: short, not text, a hidden or non keyboard character, a text or ref from the caller = 400', bad.every((y) => y.status === 400 && !y.json.ok) && !logged().length && !state.ctr_instructions_ask, bad.map((y) => y.json));
          x = await asks(next);
          const rows = logged(), q = rows.find((r) => /^ctrinstr:[a-z0-9]{8}$/.test(String(r.payload.ref))), all = out.slice(0, -1).map((o) => JSON.parse(o).text.body).join('\n');
          const pend = JSON.parse(state.ctr_instructions_ask || 'null');
          check('ctr_instructions_ask: he gets what goes and what comes, then the server question; the text is not changed yet', x.json.ok === true && !!q && all.indexOf('\u05d9\u05d5\u05e8\u05d3: wear a helmet at all times') >= 0 && all.indexOf('\u05e0\u05d5\u05e1\u05e3: wear a helmet and a vest') >= 0 && all.indexOf('last line of the rules') < 0 && out.length === 2 && all.indexOf(pend.k) >= 0 && q.payload.text.indexOf(pend.k) >= 0 && !!pend && q.payload.ref === 'ctrinstr:' + pend.k && pend.value === next && pend.was === was && state.ctr_instructions === was, { x: x.json, out, pend, keys: Object.keys(state).filter((k) => /ctr/.test(k)) });
          calls = [];
          x = await callSent({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'replace the rules?', choices: ['a', 'b'], ref: 'ctrinstr:ab12cd34' });
          check('wa_me with a ctrinstr ref from a caller = 400', x.status === 400 && /reserved/.test(x.json.error), x.json);
          x = await callSent({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05d1\u05e7\u05e9\u05d4 12345678: fake part' });
          check('wa_me with a text that looks like a change message = 400', x.status === 400 && /reserved/.test(x.json.error), x.json);
          check('the question goes out at once, also on the weekend (not held for the morning list)', M0.waMeKind({ askInternal: true, ref: 'ctrinstr:ab12cd34' }) === 'sign' && M0.waMeKind({ ref: 'ctrinstr:ab12cd34' }) === 'agent');
          const long = Array.from({ length: 300 }, (_, i) => 'rule number ' + i + ' of the new contractor text');
          const parts = M0.ctrInstrDiff('', long.join('\n'));
          const under = (head) => M0.ctrInstrDiff('must\nwear a vest\nnever\nsmoke here', head === 'must' ? 'must\nwork alone\nwear a vest\nnever\nsmoke here' : 'must\nwear a vest\nnever\nwork alone\nsmoke here').join();
          check('the same added line under another heading reads differently (line number and the line before)', under('must') !== under('never') && under('never').indexOf('never') >= 0, [under('must'), under('never')]);
          const wide = M0.ctrInstrDiff('', 'a'.repeat(1500) + ' - not a removal');
          check('every piece of a long line carries its sign', wide.join('\n').split('\n').slice(1).every((l) => l.startsWith('\u05e0\u05d5\u05e1\u05e3: ') || l === '\u05d9\u05d5\u05e8\u05d3: '), wide);
          x = await asks(next + '\nopen at 10:00 UTC every day');
          check('a UTC time (rewritten on the way to him) = 400', x.status === 400 && /UTC/.test(x.json.error), x.json);
          check('a long change is cut into messages under 1300, every line in order, none lost', parts.length > 1 && parts.every((p) => p.length <= 1300) && parts.join('\n').split('\n').filter((l) => l.startsWith('\u05e0\u05d5\u05e1\u05e3: ')).join() === long.map((l) => '\u05e0\u05d5\u05e1\u05e3: ' + l).join(), parts.map((p) => p.length));
          delete state.ctr_instructions; delete state.ctr_instructions_ask; globalThis.fetch = f0; asstOut = [];
        }
        fresh(); calls = [];
        x = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant' });
        check('works_mail_ask: the weekly mail is off = nothing is asked', !x.json.ok && /off/.test(x.json.error) && logged().length === 0, x.json);
        mailOn(); calls = [];
        x = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant' });
        const wrow = logged()[0];
        check('works_mail_ask: the question names the list of the database and carries the ref of the works mail', x.json.ok === true && wrow && wrow.payload.ref === WMN && wrow.payload.text.indexOf(LIST_TO) > 0, { x: x.json, wrow });
        const bw = [];
        for (const b of [{ text: 'x' }, { to: ['x'] }, { ref: 'x' }, { approved: 'בצע' }]) bw.push(await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant', ...b }));
        check('works_mail_ask: a text, recipients, a ref or `approved` from the caller = 400', bw.every((y) => y.status === 400), bw.map((y) => y.json));
        // round 2: one question per ref in 10 minutes
        {
          const t1 = Date.now();
          asstOut = [{ ts: new Date(t1 - 5 * 60e3).toISOString(), ref: 'ctr_remind:on', wamid: 'w.r1' }, { ts: new Date(t1 - 11 * 60e3).toISOString(), ref: 'ctr_remind:off', wamid: 'w.r2' }, { ts: new Date(t1 - 60e3).toISOString(), ref: WMN, wamid: 'w.r3' }];
          mailOn(); calls = []; ownerIn = [];
          const d1 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'on' }), d2 = await callSent({ op: 'works_mail_ask', agent: 'routine-wa-assistant' });
          check('the same question again inside 10 minutes: nothing goes to his phone, the answer says it already went', d1.json.ok === true && d1.json.duplicate === true && d2.json.duplicate === true && /10 minutes/.test(d1.json.note) && !calls.some((c) => /graph\.facebook/.test(c.url)), [d1.json, d2.json]);
          const d3 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'off' }), d4 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'test' });
          check('...another mode, and the same one after 10 minutes, do go out', d3.json.ok === true && !d3.json.duplicate && d4.json.ok === true && !d4.json.duplicate, [d3.json, d4.json]);
          // round 3: a question he already answered, or that is no longer the newest of its family, does not block a new one
          asstOut = [{ ts: new Date(t1 - 5 * 60e3).toISOString(), ref: 'ctr_remind:on', wamid: 'w.r1' }]; ownerIn = [{ ...OKG()[0], ts: new Date(t1 - 4 * 60e3).toISOString(), ctx: 'w.r1', choice: '2', text: 'לא' }];
          const e1 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'on' });
          asstOut = [{ ts: new Date(t1 - 5 * 60e3).toISOString(), ref: 'ctr_remind:on', wamid: 'w.r1' }, { ts: new Date(t1 - 3 * 60e3).toISOString(), ref: 'ctr_remind:off', wamid: 'w.r2' }]; ownerIn = [];
          const e2 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'on' }), e3 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'off' });
          check('...a question he answered (here "no"), or one that a later question of the family replaced, is asked again; the newest unanswered one is not', e1.json.ok === true && !e1.json.duplicate && e2.json.ok === true && !e2.json.duplicate && e3.json.duplicate === true, [e1.json, e2.json, e3.json]);
          asstOut = [{ ts: new Date(t1 - 5 * 60e3).toISOString(), ref: 'ctr_remind:on', wamid: 'w.r1' }];
          const realA = globalThis.fetch;
          globalThis.fetch = async (u, o) => (/notifications_log/.test(String(u)) && /event_type=eq\.assistant/.test(String(u)) ? new Response('{}', { status: 500 }) : realA(u, o));
          let d5; try { calls = []; d5 = await callSent({ op: 'ctr_remind_ask', agent: 'routine-wa-assistant', mode: 'on' }); } finally { globalThis.fetch = realA; }
          check('...the read of the log fails = nothing is asked', !d5.json.ok && !calls.some((c) => /graph\.facebook/.test(c.url)), d5.json);
          asstOut = [];
        }
        check('the refs of the two questions are owned (they open no other small write)', ['works_mail:', 'ctr_remind:', 'standing:'].every((p) => M0.SMALL_REF_OWNED.indexOf(p) >= 0) && WMN === 'works_mail:now:' + FRI0 && WMA === 'works_mail:again:' + FRI0 && M0.smallFamily(WMN).join() === [WMN, WMA].join() && M0.smallFamily('ctr_remind:on').join() === 'ctr_remind:on,ctr_remind:test,ctr_remind:off' && M0.ctrRemindRef('on') === 'ctr_remind:on');
      }
      // ---- security review 25/12/2026 (path 5): a signed action link is never read back by an agent ----
      {
        const { sendUrl, okUrl, worksUrl } = await import('./_build/works.mjs');
        const SEND = sendUrl('2027-01-01.abc_DEF-123.sig'), OKL = okUrl('wk-2027-01-01-1.zzz.sig'), FORM = worksUrl('2027-01-01.form.sig');
        const hid = M0.GO_ACT_HIDDEN;
        check('pairs: three action links are hidden', [SEND, OKL, 'לחץ כאן: ' + SEND + ' תודה'].every((t) => M0.hideActLinks(t).indexOf('/go/') < 0 && M0.hideActLinks(t).indexOf(hid) >= 0) && M0.hideActLinks('"/go/send/tok1"') === '"' + hid + '"');
        check('pairs: three texts that are not action links stay as they are', [FORM, 'https://x.test/go/ctr/tok', 'the page /go/sending is not a link, nor go/send/x'].every((t) => M0.hideActLinks(t) === t || (t.indexOf('go/send/x') > 0 && M0.hideActLinks(t) === t)), [M0.hideActLinks(FORM)]);
        const text = 'תזכורת: הגיע הזמן לשלוח. לשליחה: ' + SEND + ' ולאישור: ' + OKL + ' הטופס: ' + FORM;
        state.wa_last_out = JSON.stringify({ at: new Date().toISOString(), text });
        x = await call({ op: 'state_get', agent: 'routine-wa-assistant', key: 'wa_last_out' });
        const body = JSON.stringify(x.json);
        check('state_get wa_last_out: the send link and the approve link are hidden, the form link stays', x.status === 200 && body.indexOf('/go/send/') < 0 && body.indexOf('/go/ok/') < 0 && body.indexOf(hid) > 0 && body.indexOf('/go/works/') > 0 && body.indexOf('abc_DEF-123') < 0, body.slice(0, 400));
        delete state.wa_last_out;
        const realL = globalThis.fetch;
        globalThis.fetch = async (u, o) => (/notifications_log/.test(String(u)) && ((o && o.method) || 'GET') === 'GET' ? new Response(JSON.stringify([{ id: 'n1', ts: new Date().toISOString(), event_type: 'assistant', channel: 'whatsapp', text, title: text.slice(0, 120), payload: { text, title: text } }]), { status: 200 }) : realL(u, o));
        try {
          for (const b of [{ op: 'out_log', agent: 'routine-wa-assistant', since: new Date(Date.now() - 3600e3).toISOString() }, { op: 'wa_review', agent: 'retro', days: 1 }]) {
            x = await call(b);
            const t = JSON.stringify(x.json);
            check(b.op + ': returns the message text with the action links hidden', x.status === 200 && t.indexOf('תזכורת: הגיע הזמן') > 0 && t.indexOf('/go/send/') < 0 && t.indexOf('/go/ok/') < 0 && t.indexOf(hid) > 0, t.slice(0, 300));
          }
        } finally { globalThis.fetch = realL; }
        // round 2: the encoded forms, the speed, and the text handed to the assistant (not through routine-db)
        const L0 = 'https://s.test/go/send/abc.1.defghijklmno';
        const forms = { plain: L0, 'escaped slash': L0.replace(/\//g, '\\/'), 'url encoded': 'https:%2F%2Fs.test%2Fgo%2Fsend%2Fabc.1.defghijklmno', 'u002f': L0.replace(/\//g, '\\u002f'), 'upper case': L0.replace('/go/send', '/GO/SEND'), 'the api form': 'https://s.test/api/works?s=abc.1.defghijklmno', 'the api form, a field before': 'https://s.test/api/works?op=send&s=abc.1.defghijklmno', 'inside JSON': JSON.stringify({ a: [{ t: 'x ' + L0 }] }) };
        for (const [n, t] of Object.entries(forms)) check('the token cannot be read from the form: ' + n, M0.hideActLinks(t).indexOf('defghijklmno') < 0 && M0.hideActLinks(t).indexOf(hid) >= 0, M0.hideActLinks(t));
        for (const [n, t] of [['1MB of https with no space', 'https://a'.repeat(110000) + ' ' + L0], ['5MB of plain text', 'a b '.repeat(1250000) + L0], ['1MB of slashes', '/go/'.repeat(250000) + L0]]) {
          const t0 = Date.now(), o = M0.hideActLinks(t), ms = Date.now() - t0;
          check('the filter is fast on ' + n + ' (under 2 seconds; it took 69 seconds before) and still hides the link', ms < 2000 && o.indexOf('defghijklmno') < 0, ms);
        }
        const { fireText } = await import('./_build/wa-hook.mjs');
        const { chatFireText, chatTapOn } = await import('./_build/chat.mjs');
        const pv = { at: new Date().toISOString(), text, ref: 'works ask' };
        const ft = fireText({ id: 'w1', text: 'מה זה?', type: 'text' }, null, pv, null, null, 'assistant: ' + text, null, null, null, null);
        const ft2 = fireText({ id: 'w1', text: 'מה זה?', type: 'text' }, 'ts | ' + text + ' | ref none |', null, null, null, null, null, null, null, null);
        const ct = chatFireText('מה זה?', new Date().toISOString(), 'assistant: ' + text, pv, null, '', '');
        for (const [n, t] of [['fireText (prev and recent)', ft], ['fireText (reply_to)', ft2], ['chatFireText', ct]]) check(n + ': the text handed to the assistant carries no action link, the rest of the message stays', !/\/go\/(send|ok)\//.test(t) && t.indexOf('abc_DEF-123') < 0 && t.indexOf(hid) > 0 && t.indexOf('הגיע הזמן') > 0 && t.indexOf('/go/works/') > 0, t.slice(0, 300));
        // the chat tap names the message it is on
        const lines = [{ id: 'wa9', event_type: 'assistant', channel: 'whatsapp', payload: { text: 'לשלוח עכשיו את מייל העבודות השבועי? המייל יוצא' } }, { id: 'o1', event_type: 'owner_in', channel: 'chat', payload: { text: 'לשלוח עכשיו את מייל העבודות השבועי? המייל יוצא' } }, { id: 'wa8', event_type: 'assistant', channel: 'whatsapp', payload: { text: 'לשמור טיוטה לספק על ההזמנה?' } }];
        check('pairs, chatTapOn: a tap is logged with its number and the log line of the message tapped', JSON.stringify(chatTapOn(lines, 1, 'לשלוח עכשיו את מייל העבודות השבועי? המייל יוצא')) === '{"choice":1,"ctx":"log:wa9"}' && chatTapOn(lines, 2, 'לשמור טיוטה  לספק על ההזמנה?').ctx === 'log:wa8');
        check('pairs, chatTapOn: typed text logs nothing; a tap on a message the log does not know, or a short start, has no ctx', JSON.stringify(chatTapOn(lines, null, 'x')) === '{}' && JSON.stringify(chatTapOn(lines, 1, 'הודעה שלא קיימת ביומן בכלל')) === '{"choice":1}' && !chatTapOn(lines, 1, 'לשמור').ctx && !chatTapOn(lines, 1, undefined).ctx);
        const srcL = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
        check('every answer of the endpoint passes through the filter (whatever op returned the text)', /const res = await hideLinks\(await withCards\(cardCopy, await routineDbHandle\(context\)\)\);/.test(srcL) && srcL.split('await routineDbHandle(context)').length === 2);
      }
      // ---- a read or a write of the gate that fails: closed ----
      const realF = globalThis.fetch; let failOn = null, thrown = false;
      globalThis.fetch = async (u, o) => { if (failOn && failOn(String(u) + ' ' + String((o && o.body) || ''), (o && o.method) || 'GET')) { if (thrown) throw new Error('network'); return new Response('{}', { status: 500 }); } return realF(u, o); };
      try {
        const isOwner = (u) => /notifications_log/.test(u) && /owner_in/.test(u), isUsed = (u) => /server_state/.test(u) && /small_ok_used/.test(u);
        for (const [name, f, th] of [['the owner_in read answers 500', isOwner, false], ['the owner_in read throws', isOwner, true], ['the used-key read and write answer 500', isUsed, false], ['the used-key read and write throw', isUsed, true],
          ['the used-key write answers 500', (u, m) => isUsed(u) && m !== 'GET', false], ['the used-key write throws', (u, m) => isUsed(u) && m !== 'GET', true],
          ['the read of the question he answered answers 500', (u) => /notifications_log/.test(u) && /event_type=eq\.assistant/.test(u), false], ['the read of the question he answered throws', (u) => /notifications_log/.test(u) && /event_type=eq\.assistant/.test(u), true]]) {
          fresh('off'); ownerIn = OKG(); failOn = f; thrown = th;
          const a = await callG(R);
          const modeAfter = state[REMIND_MODE];
          fresh('off'); ownerIn = OKG(); mailOn();
          const b = await callG(W);
          failOn = null;
          check('fails closed: ' + name + ' = both refused, the switch not written, no mail', !a.json.ok && modeAfter === 'off' && !b.json.ok && sent.length === 0 && !('works_mail_last' in state), { a: a.json, b: b.json });
        }
      } finally { globalThis.fetch = realF; }
      // ---- the code itself: the order of the gate, and no agent name opens it ----
      const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      for (const op of ['ctr_remind', 'works_mail_now']) {
        const a0 = src.indexOf("if (body.op === '" + op + "') {"), seg = src.slice(a0, src.indexOf('\n    }\n', a0));
        check(op + ': the lookup asks for the ref of its own question', /smallOwnerOk\(url, h, body\.approved, '', (worksMailRef\(body\.again === true, worksFridayOf\(new Date\(\)\)\), after|ctrRemindRef\(c\.mode\))\)/.test(seg), seg.slice(0, 200));
        const iOk = seg.indexOf('smallOwnerOk('), iUse = seg.indexOf('smallOwnerUse('), iW = seg.search(/stateCas\(url, h, REMIND_MODE|worksMailNow\(/);
        check(op + ': in the code the lookup comes before the use, and the use before the one write; no agent name opens it', a0 > 0 && iOk > 0 && iUse > iOk && (op === 'works_mail_now' ? iW > iOk : iW > iUse) && !/body\.agent/.test(seg) && seg.split('smallOwnerUse(').length === 2, { iOk, iUse, iW });
      }
    } finally { graph = keepGraph; ownerIn = keepOwner; asstOut = null; delete state.small_ok_used; delete state[REMIND_MODE]; WKEYS.forEach((k) => { delete state[k]; }); }
  }

  console.log('\nworks_permit (05/11/2026): the signed permit of one approved work again');
  {
    const bad = await Promise.all([{ op: 'works_permit', agent: 'a-b', id: '../x' }, { op: 'works_permit', agent: 'a-b', id: 'wk-2026-11-06-1', to: 'x@y' },
      { op: 'works_permit', agent: 'a-b', id: 'wk-2026-11-06-1', closed: 'yes' }, { op: 'works_permit', agent: 'a-b' }].map((b) => call(b)));
    check('works_permit: a bad id, an extra field (no recipients from the caller), a closed that is not true/false = 400', bad.every((x) => x.status === 400 && x.json.ok === false), bad.map((x) => x.json));
    check('works_permit_err is readable by state_get', STATE_READ.indexOf('works_permit_err') >= 0);
  }

  console.log('\n4e5b. tour_sev_set (15/12/2026, Michael: "define it as high"; security review: his typed בצע, used once)');
  {
    let seq5 = 0;
    const OK5 = (text) => [{ ts: new Date(Date.now() + (++seq5) * 1000 + 3600e3).toISOString(), text: text || 'בצע', title: null, voice: null, forwarded: null, media_id: null }];
    const go5 = (b, ok) => { ownerIn = ok === undefined ? OK5() : ok; return call(Object.assign({ op: 'tour_sev_set', agent: 'routine-wa-assistant', approved: 'בצע' }, b)); };
    rows.tour_hazards = [{ id: 'th-53', n: 53, sev: 'בינונית', s: 'פתוח', notes: null }, { id: 'th-3', n: 3, sev: 'בינונית', s: 'סגור', notes: null }];
    delete state.small_ok_used;
    const none = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל ביקש גבוהה' }, []);
    check('tour_sev_set: no בצע of Michael in owner_in = refused, nothing written (security review 15/12/2026: a quoted request is not proof)', !none.json.ok && none.status === 400 && rows.tour_hazards[0].sev === 'בינונית', none.json);
    const voice = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל ביקש גבוהה' }, [{ ts: new Date(Date.now() + 7200e3).toISOString(), text: 'בצע', voice: true }]);
    const noWord = await call({ op: 'tour_sev_set', agent: 'routine-wa-assistant', id: 'th-53', sev: 'גבוהה', note: 'מיכאל ביקש גבוהה' });
    check('tour_sev_set: a voice message does not count, and a call with no `approved` is 400', !voice.json.ok && rows.tour_hazards[0].sev === 'בינונית' && noWord.status === 400, { voice: voice.json, noWord: noWord.json });
    const ok = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל בהודעה קולית: סיכון גבוה, מלגזות והולכי רגל ליד הרובוט' });
    check('tour_sev_set moves ts, the version the app checks (01/01/2027)', /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(rows.tour_hazards[0].ts)), rows.tour_hazards[0].ts);
    check('tour_sev_set: with his בצע an open finding gets the new severity, the notes carry the date, from, to and his words; the answer says to run deck_run and read the slide',
      ok.json.ok === true && ok.json.changed === true && rows.tour_hazards[0].sev === 'גבוהה' && /בינונית/.test(rows.tour_hazards[0].notes) && /גבוהה/.test(rows.tour_hazards[0].notes) && /הרובוט/.test(rows.tour_hazards[0].notes) && /deck_run/.test(ok.json.next), { ok: ok.json, row: rows.tour_hazards[0] });
    const used = ownerIn;
    const again = await call({ op: 'tour_sev_set', agent: 'routine-wa-assistant', approved: 'בצע', id: 'th-53', sev: 'נמוכה', note: 'אותו בצע פעם שנייה' });
    check('tour_sev_set: the same בצע cannot be used twice (one בצע = one write)', !again.json.ok && rows.tour_hazards[0].sev === 'גבוהה', again.json);
    const same = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל ביקש שוב' });
    const closed = await go5({ id: 'th-3', sev: 'גבוהה', note: 'מיכאל ביקש גבוהה' });
    check('tour_sev_set: the same severity changes nothing and writes no second note; a closed finding is not changed', same.json.changed === false && rows.tour_hazards[0].notes.split('\n').length === 1 && !closed.json.ok && rows.tour_hazards[1].sev === 'בינונית', { same: same.json, closed: closed.json });
    rows.tour_hazards[0].sev = 'בינונית';
    { const n0 = rows.tour_hazards[0].notes; // 24/12/2026: a note saved in between is not wiped
      raceRow = (row) => { row.notes = n0 + ' from the app'; };
      const rc = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל ביקש גבוהה' });
      check('tour_sev_set: a note saved between the read and the write stays: nothing written, read again', !rc.json.ok && /changed meanwhile[;,] read it again|changed meanwhile, read again/.test(rc.json.error) && rows.tour_hazards[0].notes === n0 + ' from the app' && rows.tour_hazards[0].sev === 'בינונית', rc.json);
      rows.tour_hazards[0].notes = n0; }
    const hid = await go5({ id: 'th-53', sev: 'גבוהה', note: 'מיכאל\u202e ביקש\u200b גבוהה' });
    check('tour_sev_set: hidden direction and zero-width characters in the note are dropped before it is saved', hid.json.ok && !/[\u202e\u200b]/.test(rows.tour_hazards[0].notes) && /מיכאל ביקש גבוהה/.test(rows.tour_hazards[0].notes), { hid: hid.json, notes: rows.tour_hazards[0].notes });
    const bad = await Promise.all([{ id: '12', sev: 'גבוהה', note: 'מיכאל ביקש' }, { id: 'th-53', sev: 'קריטית', note: 'מיכאל ביקש' }, { id: 'th-53', sev: 'גבוהה', note: 'x' }, { id: 'th-53', sev: 'נמוכה', note: 'מיכאל ביקש', s: 'סגור' }].map((b) => go5(b)));
    check('tour_sev_set: a bad id, a severity that is not one of the three, a short note, an extra field = 400; nothing written', bad.every((x) => x.status === 400) && rows.tour_hazards[0].sev === 'גבוהה', bad.map((x) => x.json));
  }

  console.log('\n4e5c. tour_text_set (21/12/2026, Michael: the panel at the shapers is closed with cable ties, replace it; his בצע, used once)');
  {
    let seq6 = 0;
    const OK6 = () => [{ ts: new Date(Date.now() + (++seq6) * 1000 + 3600e3).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null }];
    const go6 = (b, ok) => { ownerIn = ok === undefined ? OK6() : ok; return call(Object.assign({ op: 'tour_text_set', agent: 'routine-wa-assistant', approved: 'בצע', why: 'מיכאל: לוח חשמל סגור באזיקונים, להחליף' }, b)); };
    rows.tour_hazards = [{ id: 'th-72', n: 72, sev: 'גבוהה', s: 'פתוח', loc: 'לוח חשמל דלת פתוח', descr: 'לסגור לוח', action: 'סגירת לוח מידית', due: '2026-12-03', notes: null }, { id: 'th-4', n: 4, sev: 'נמוכה', s: 'סגור', loc: 'א', descr: 'ישן', action: 'ישן', notes: null }];
    delete state.small_ok_used;
    const NEW = { id: 'th-72', loc: 'לוח חשמל', descr: 'לוח חשמל סגור בצורה לא תקינה באזיקונים', action: 'להחליף את הלוח בלוח חשמל תקין' };
    const none = await go6(NEW, []);
    const voice = await go6(NEW, [{ ts: new Date(Date.now() + 7200e3).toISOString(), text: 'בצע', voice: true }]);
    check('tour_text_set: no typed בצע of Michael (none, or a voice one) = 400, nothing written', none.status === 400 && voice.status === 400 && rows.tour_hazards[0].descr === 'לסגור לוח', { none: none.json, voice: voice.json });
    const ok = await go6(NEW);
    const r0 = rows.tour_hazards[0];
    check('tour_text_set: with his בצע the place, description and action change; severity, status and target day stay; the notes keep the old wording with the day',
      ok.json.ok === true && ok.json.changed === true && r0.loc === 'לוח חשמל' && /אזיקונים/.test(r0.descr) && /תקין/.test(r0.action) && r0.sev === 'גבוהה' && r0.s === 'פתוח' && r0.due === '2026-12-03'
      && /^\d{2}\/\d{2}\/\d{4}: /.test(r0.notes) && /לסגור לוח/.test(r0.notes) && /סגירת לוח מידית/.test(r0.notes) && /לוח חשמל דלת פתוח/.test(r0.notes) && /deck_run/.test(ok.json.next), { ok: ok.json, row: r0 });
    const again = await call(Object.assign({ op: 'tour_text_set', agent: 'routine-wa-assistant', approved: 'בצע', why: 'אותו בצע פעם שנייה' }, NEW, { action: 'משהו אחר לגמרי' }));
    check('tour_text_set: the same בצע cannot be used twice', !again.json.ok && /תקין/.test(rows.tour_hazards[0].action), again.json);
    const same = await go6(NEW);
    const closed = await go6({ id: 'th-4', descr: 'חדש לגמרי' });
    check('tour_text_set: the same wording writes nothing (no second note); a closed finding is not changed', same.json.ok === true && same.json.changed === false && rows.tour_hazards[0].notes.split('\n').length === 1 && !closed.json.ok && rows.tour_hazards[1].descr === 'ישן', { same: same.json, closed: closed.json });
    // 24/12/2026 (retro 22/12/2026): the guard is the row's version, not its text
    const T = (i) => ({ id: 'th-72', loc: ('\u05dc\u05d5\u05d7 ' + i + ' ').repeat(20).trim(), descr: ('\u05ea\u05d9\u05d0\u05d5\u05e8 ' + i + ' ').repeat(35).trim(), action: ('\u05e4\u05e2\u05d5\u05dc\u05d4 ' + i + ' ').repeat(35).trim() });
    calls.length = 0;
    const many = []; for (let i = 1; i <= 5; i++) many.push((await go6(T(i))).json);
    const urls = calls.filter((c) => c.method === 'PATCH' && /tour_hazards/.test(c.url)).map((c) => c.url.length);
    check('tour_text_set: five long edits in a row are all written, and the address stays short', many.every((x) => x.ok && x.changed) && urls.length === 5 && Math.max(...urls) < 250 && rows.tour_hazards[0].notes.split('\n').length === 6, { many, urls });
    tourRace = (r) => { r.notes += '\nnote from the app'; tourVer.set(r, 9000); };
    const race = await go6(T(6));
    check('tour_text_set: a note saved in the app between the read and the write is kept, and the answer says the finding changed', !race.json.ok && /changed meanwhile/.test(race.json.error) && /note from the app$/.test(rows.tour_hazards[0].notes), race.json);
    tourRace = () => new Response('', { status: 414 });
    const refused = await go6(T(7));
    const gate = [];
    for (const st of [408, 499, 500, 502, 504, 524]) { tourRace = () => new Response('', { status: st }); gate.push((await go6(T(9))).json.error); }
    check('tour_text_set: 408, 499 and every 5xx say it may have been written, never "not written"', gate.every((e) => /may have been written/.test(e) && !/not written/.test(e)), gate);
    tourRace = () => { throw new Error('timeout'); };
    const lost = await go6(T(8));
    check('tour_text_set: a write the database refused, and one with no answer, are not called "changed meanwhile"', /414/.test(refused.json.error) && !/meanwhile/.test(refused.json.error) && /may have been written/.test(lost.json.error), { refused: refused.json, lost: lost.json });
    rows.tour_hazards[0].sev = '\u05e0\u05de\u05d5\u05db\u05d4';
    tourRace = (r) => { r.notes += '\nsecond note'; tourVer.set(r, 9100); };
    ownerIn = OK6();
    const sevRace = await call({ op: 'tour_sev_set', agent: 'routine-wa-assistant', approved: '\u05d1\u05e6\u05e2', id: 'th-72', sev: '\u05d2\u05d1\u05d5\u05d4\u05d4', note: '\u05de\u05d9\u05db\u05d0\u05dc \u05d1\u05d9\u05e7\u05e9 \u05d2\u05d1\u05d5\u05d4\u05d4' });
    check('tour_sev_set: a note saved between the read and the write is not lost', !sevRace.json.ok && /changed meanwhile/.test(sevRace.json.error) && /second note$/.test(rows.tour_hazards[0].notes) && rows.tour_hazards[0].sev === '\u05e0\u05de\u05d5\u05db\u05d4', sevRace.json);
    rows.tour_hazards[0].sev = '\u05d2\u05d1\u05d5\u05d4\u05d4';
    const bad = await Promise.all([{ id: '72', descr: 'תיאור חדש' }, { id: 'th-72' }, { id: 'th-72', descr: 'x' }, { id: 'th-72', descr: 'תיאור\u202e חדש' }, { id: 'th-72', sev: 'נמוכה', descr: 'תיאור חדש' }, { id: 'th-72', s: 'סגור' }].map((b) => go6(b)));
    check('tour_text_set: a bad id, nothing to change, a too short text, hidden direction characters, severity or status in the call = 400; nothing written', bad.every((x) => x.status === 400) && rows.tour_hazards[0].sev === 'גבוהה' && rows.tour_hazards[0].s === 'פתוח', bad.map((x) => x.json));
  }

  console.log('\n4e5. tour_close_ask (26/10/2026, Michael: "do it: only after my do-it")');
  {
    rows.tour_hazards = [{ id: 'th-12', n: 12, descr: 'נקודות צביטה חשופות', loc: 'מסוע אריזה', s: 'פתוח' }, { id: 'th-3', n: 3, descr: 'x', s: 'סגור' }];
    delete state[TOUR_CLOSE_KEY];
    const a0 = await call({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-12', note: 'נבדק במקום, המגנים הותקנו' });
    check('tour_close_ask: a question that did not go out keeps nothing (retro 27/10/2026 (c))', a0.json.error === 'whatsapp not configured' && !state[TOUR_CLOSE_KEY], a0.json);
    const a = await callSent({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-12', note: 'נבדק במקום, המגנים הותקנו' });
    const st = state[TOUR_CLOSE_KEY] && JSON.parse(state[TOUR_CLOSE_KEY]);
    check('an open finding: the question goes out as wa_me, then the request is kept (id, note); nothing closed by the ask', st && st.id === 'th-12' && /המגנים/.test(st.note) && a.json.ok === true && rows.tour_hazards[0].s === 'פתוח', { a: a.json, st });
    await callSent({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-12', note: 'נוסח שני של אותה סגירה' });
    const st2 = JSON.parse(state[TOUR_CLOSE_KEY]);
    check('tour_close_ask: every question has its own random k, also for the same finding (24/12/2026)', /^[a-z0-9]{8}$/.test(st.k) && /^[a-z0-9]{8}$/.test(st2.k) && st.k !== st2.k && calls.some((c) => String(c.body || '').includes('tourclose:' + st2.k)) && !calls.some((c) => String(c.body || '').includes('tourclose:th-')), { st, st2 });
    check('tourRefOf: the random k', tourRefOf('x | ref tourclose:ab12cd34 | y', null) === 'ab12cd34' && tourRefOf('', { ref: 'tourclose:ab12cd34' }) === 'ab12cd34');
    const b = await call({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-3', note: 'נבדק במקום, תקין' });
    check('a closed finding, a bad id, a short note, an extra field: refused; nothing closed by the ask itself', !b.json.ok && /already closed/.test(b.json.error)
      && (await call({ op: 'tour_close_ask', agent: 'a-b', id: '12', note: 'נבדק במקום' })).status === 400 && (await call({ op: 'tour_close_ask', agent: 'a-b', id: 'th-12', note: 'x' })).status === 400
      && (await call({ op: 'tour_close_ask', agent: 'a-b', id: 'th-12', note: 'נבדק במקום', s: 'סגור' })).status === 400);
    rows.tour_hazards.push({ id: 'th-0235350a', n: 65, descr: 'x', loc: 'y', s: 'פתוח' }, { id: 'th-mh0z1k2pab12', n: 66, descr: 'x', s: 'פתוח' });
    check('03/11/2026: the ids thz_add (th-<8 hex>) and the app (th-<base36>) make are accepted; capitals, symbols or too long are not',
      (await call({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-0235350a', note: 'הוסר מהתחקיר לבקשת מיכאל' })).json.error === 'whatsapp not configured'
      && (await call({ op: 'tour_close_ask', agent: 'routine-wa-assistant', id: 'th-mh0z1k2pab12', note: 'נבדק במקום, תקין' })).json.error === 'whatsapp not configured'
      && (await call({ op: 'tour_close_ask', agent: 'a-b', id: 'th-AB12', note: 'נבדק במקום' })).status === 400 && (await call({ op: 'tour_close_ask', agent: 'a-b', id: 'th-1;x', note: 'נבדק במקום' })).status === 400
      && (await call({ op: 'tour_close_ask', agent: 'a-b', id: 'th-' + 'a'.repeat(25), note: 'נבדק במקום' })).status === 400
      && tourRefOf('x | ref tourclose:th-0235350a | y', null) === 'th-0235350a' && tourRefOf('', { ref: 'tourclose:th-mh0z1k2pab12' }) === 'th-mh0z1k2pab12');
    check('tourRefOf: the reply line or the last message, only tourclose:th-N', tourRefOf('x | ref tourclose:th-12 | y', null) === 'th-12' && tourRefOf('', { ref: 'tourclose:th-7' }) === 'th-7' && tourRefOf('', { ref: 'sign:s123456' }) === null && tourRefOf('x | ref dev 1 |', { ref: 'tourclose:th-7' }) === null);
    delete rows.tour_hazards; delete state[TOUR_CLOSE_KEY];
  }

  console.log('\n4e6. del_ask (28/10/2026, Michael: "do it: a delete button on WhatsApp")');
  {
    rows.inc = [{ id: 'acc26-28', dt: '2026-02-26', dept: '\u05de\u05d7\u05e1\u05df', d: '\u05de\u05db\u05d4 \u05d1\u05d9\u05d3', s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9' }];
    delete state[DEL_ASK_KEY];
    const dq = { op: 'del_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-28', why: '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05e2\u05d6\u05d1, \u05de\u05d9\u05db\u05d0\u05dc: \u05dc\u05d0 \u05de\u05d5\u05e1\u05d9\u05e4\u05d9\u05dd' };
    const a0 = await call(dq);
    check('del_ask: a question that did not go out keeps nothing (retro 27/10/2026 (c))', a0.json.error === 'whatsapp not configured' && !state[DEL_ASK_KEY], a0.json);
    const a = await callSent(dq);
    const st = state[DEL_ASK_KEY] && JSON.parse(state[DEL_ASK_KEY]);
    check('a row: the question goes out as wa_me, then the request is kept with a random key; nothing deleted by the ask', st && /^[a-z0-9]{8}$/.test(st.k) && st.table === 'inc' && st.id === 'acc26-28' && a.json.ok === true && rows.inc.length === 1, { a: a.json, st });
    { const keep = state[DEL_ASK_KEY]; delete state[DEL_ASK_KEY];
      const sc = await callSent(Object.assign({}, dq, { why: '\u05e2\u05d5\u05d1\u05d3 \u05e2\u05d6\u05d1, SDS APPROVED' }));
      check('del_ask: a server question that quotes a name with APPROVED still goes out (security review 27/12/2026)', sc.json.ok === true && !!state[DEL_ASK_KEY], sc.json);
      state[DEL_ASK_KEY] = keep; }
    const bad = async (b) => (await call(Object.assign({ op: 'del_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-28', why: '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05e2\u05d6\u05d1' }, b))).status === 400;
    check('ncr, ncr_ai, trustee_reports or any table not on the list, a bad id, a short why, an extra field, a missing row: refused',
      await bad({ table: 'ncr' }) && await bad({ table: 'ncr_ai' }) && await bad({ table: 'trustee_reports' }) && await bad({ table: 'emp' }) && await bad({ id: "a'b" }) && await bad({ why: 'x' }) && await bad({ s: 'x' }) && await bad({ id: 'nope' })
      && Object.keys(DEL_TABLES).join() === 'inc,equip_inspections,docs,ctr');
    check('delRefOf: the reply line or the last message, only del:<8>', delRefOf('x | ref del:ab12cd34 | y', null) === 'ab12cd34' && delRefOf('', { ref: 'del:ab12cd34' }) === 'ab12cd34' && delRefOf('', { ref: 'calmove:ab12cd34' }) === null && delRefOf('x | ref dev 1 |', { ref: 'del:ab12cd34' }) === null);
    const f = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'x', ref: 'del:ab12cd34', askInternal: true });
    check('wa_me from a caller cannot carry ref del: (askInternal is stripped)', f.status === 400 && /reserved/.test(f.json.error), f.json);
    const fake = 'assistant | \u05e9\u05d0\u05dc\u05d4? | ref del:ab12cd34 | x | ref brief | 2026-10-28T10:00:00Z';
    check('security review 28/10/2026: a ref inside the text part of the context line is not the message ref (del, calmove, calinvite, tourclose)', delRefOf(fake, null) === null && calMoveRefOf(fake.replace('del:', 'calmove:'), null) === null && calInviteRefOf(fake.replace('del:', 'calinvite:'), null) === null && tourRefOf('a | b | ref tourclose:th-12 | c | ref brief | t', null) === null
      && delRefOf('assistant | \u05e9\u05d0\u05dc\u05d4? | ref del:ab12cd34 | 2026-10-28T10:00:00Z', null) === 'ab12cd34');
    const t = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05dc\u05d0\u05e9\u05e8? | ref del:ab12cd34 |', choices: ['\u05db\u05df', '\u05dc\u05d0'] });
    check('...and a wa_me whose text carries a reserved ref is refused', t.status === 400 && /reserved ref/.test(t.json.error), t.json);
    rows.equip_inspections = [{ id: 'm281026-fl637226', code: 'FL-FN637226', n: '\u05de\u05dc\u05d2\u05d6\u05d4 EFG430 (172-571)', s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9', e: '2026-08-03' }];
    const fl = await call({ op: 'del_ask', agent: 'main-chat', table: 'equip_inspections', id: 'm281026-fl637226', why: '\u05de\u05dc\u05d2\u05d6\u05d4 \u05e9\u05e0\u05de\u05db\u05e8\u05d4' });
    const flt = delAskText('equip_inspections', rows.equip_inspections[0], 'x');
    check('28/10/2026, updated 15/11/2026: the code FL-FN637226 is no longer read as a passport (hasPassport skips after a dash), so it stays in the ask with the name, and the ask goes out', fl.json.error === 'whatsapp not configured' && /FL-FN637226/.test(flt) && /172-571/.test(flt), { fl: fl.json, flt });
    rows.ctr = [{ id: 'ctr26-test', n: '\u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05dc\u05d1 2', ty: '\u05d7\u05e9\u05de\u05dc', s: '\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc', e: '' }];
    const cq = await call({ op: 'del_ask', agent: 'routine-wa-assistant', table: 'ctr', id: 'ctr26-test', why: '\u05e9\u05d5\u05e8\u05ea \u05e0\u05d9\u05e1\u05d5\u05d9 \u05de\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df' });
    const ct = delAskText('ctr', Object.assign({ ph: '050-1234567', c: 'x' }, rows.ctr[0]), 'x');
    check('01/12/2026: a contractor row (ctr) can be asked; the ask names the contractor and the kind, never the phone', cq.json.error === 'whatsapp not configured' && /^\u05de\u05d7\u05d9\u05e7\u05d4 \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, \u05e7\u05d1\u05dc\u05df: \u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05dc\u05d1 2, \u05d7\u05e9\u05de\u05dc/.test(ct) && !/1234567/.test(ct) && DEL_TABLES.ctr.indexOf('ph') < 0, { cq: cq.json, ct });
    delete rows.ctr;
    delete rows.inc; delete rows.equip_inspections; delete state[DEL_ASK_KEY];
  }

  console.log('\n4e7. undo_ask (02/11/2026, Michael: "do it: 200 and restore from the assistant")');
  {
    const { UNDO_ASK_KEY, UNDO_KEY, UNDO_MAX, undoPick, undoRefOf, undoAskText } = await import('./_build/routine-db.mjs');
    const ROW = { id: 'acc26-28', dt: '2026-02-26', dept: 'x', d: 'y', s: 'z' };
    state[UNDO_KEY] = JSON.stringify([{ table: 'inc', row: ROW, why: 'w', at: '2026-10-28T17:59:00Z' }]);
    delete state[UNDO_ASK_KEY]; rows.inc = [];
    const uq = { op: 'undo_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-28', why: 'Michael asked to bring it back' };
    const a0 = await call(uq);
    check('undo_ask: a question that did not go out keeps nothing (retro 27/10/2026 (c))', a0.json.error === 'whatsapp not configured' && !state[UNDO_ASK_KEY], a0.json);
    const a = await callSent(uq);
    const st = state[UNDO_ASK_KEY] && JSON.parse(state[UNDO_ASK_KEY]);
    check('undo_ask: a kept row that is gone: the question goes out as wa_me, then the request is kept with a random key, nothing inserted', st && /^[a-z0-9]{8}$/.test(st.k) && st.table === 'inc' && st.id === 'acc26-28' && a.json.ok === true && rows.inc.length === 0, { a: a.json, st });
    rows.inc = [ROW];
    const ex = await call({ op: 'undo_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-28', why: 'Michael asked to bring it back' });
    check('undo_ask: the row is in the table now = refused', ex.json.ok === false && /in the table now/.test(ex.json.error), ex.json);
    rows.inc = [];
    const none = await call({ op: 'undo_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-99', why: 'Michael asked to bring it back' });
    const bad = async (b) => (await call(Object.assign({ op: 'undo_ask', agent: 'routine-wa-assistant', table: 'inc', id: 'acc26-28', why: 'Michael asked' }, b))).status === 400;
    check('undo_ask: no kept copy = refused; ncr / trustee_reports / a table off the list, a bad id, no why, an extra field = 400',
      none.json.ok === false && /no kept copy/.test(none.json.error) && await bad({ table: 'ncr' }) && await bad({ table: 'trustee_reports' }) && await bad({ table: 'emp' }) && await bad({ id: "a'b" }) && await bad({ why: '' }) && await bad({ row: {} }), none.json);
    check('UNDO_MAX is 200; undoPick takes the newest copy of that row only', UNDO_MAX === 200 && undoPick([{ table: 'inc', row: { id: 'a' } }, { table: 'docs', row: { id: 'a' } }, { table: 'inc', row: { id: 'a', v: 2 } }], 'inc', 'a') === 2 && undoPick([], 'inc', 'a') === -1);
    // pairs (02/11/2026, lessons-gate PAIRS): 3 lines that must match and 3 that must not
    check('undoRefOf: 3 that match (the reply line, the last message, a real context line) and 3 that do not (del:, 7 letters, a ref inside the text part)',
      undoRefOf('x | ref undo:ab12cd34 | y', null) === 'ab12cd34' && undoRefOf('', { ref: 'undo:ab12cd34' }) === 'ab12cd34' && undoRefOf('assistant | \u05dc\u05d4\u05d7\u05d6\u05d9\u05e8? | ref undo:zz99yy88 | 2026-11-02T10:00:00Z', null) === 'zz99yy88'
      && undoRefOf('', { ref: 'del:ab12cd34' }) === null && undoRefOf('', { ref: 'undo:ab12cd3' }) === null && undoRefOf('assistant | q? | ref undo:ab12cd34 | x | ref brief | 2026-10-28T10:00:00Z', null) === null);
    check('undoAskText: says it was deleted and when (DD/MM/YYYY)', /28\/10\/2026/.test(undoAskText({ table: 'inc', row: ROW, why: 'w', at: '2026-10-28T17:59:00Z' })));
    const f1 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'x', ref: 'undo:ab12cd34' });
    const f2 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05dc\u05d4\u05d7\u05d6\u05d9\u05e8? | ref undo:ab12cd34 |', choices: ['\u05db\u05df', '\u05dc\u05d0'] });
    check('a caller cannot send a wa_me with ref undo: or carrying it in the text', f1.status === 400 && f2.status === 400, { f1: f1.json, f2: f2.json });
    delete rows.inc; delete state[UNDO_ASK_KEY]; delete state[UNDO_KEY];
  }

  console.log('\n4e8. draft_trash_ask (20/12/2026, Michael: "\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e9\u05d5\u05dc\u05d7 \u05e9\u05d0\u05dc\u05d4 \u05e2\u05dd \u05db\u05e4\u05ea\u05d5\u05e8, \u05dc\u05d7\u05d9\u05e6\u05d4 \u05d0\u05d7\u05ea \u05de\u05e2\u05d1\u05d9\u05e8\u05d4 \u05dc\u05e1\u05dc")');
  {
    const { DTRASH_ASK_KEY, DTRASH_ASK_MS, dtrashRefOf, dtrashAskText, draftMadeLine, DRAFTS_MADE_KEY, DRAFTS_TRASHED_KEY } = await import('./_build/routine-db.mjs');
    const FILE = '20261220-0123456789abcdef.txt';
    state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine({ to: 'a@x.co.il;b@x.co.il', subject: 'offer for the lift' }, new Date().toISOString(), FILE)]);
    delete state[DRAFTS_TRASHED_KEY]; delete state[DTRASH_ASK_KEY];
    const dq = { op: 'draft_trash_ask', agent: 'routine-wa-assistant', file: FILE, why: 'a newer draft replaced it' };
    const a0 = await call(dq);
    check('draft_trash_ask: a question that did not go out keeps nothing (retro 27/10/2026 (c))', a0.json.error === 'whatsapp not configured' && !state[DTRASH_ASK_KEY], a0.json);
    const a = await callSent(dq);
    const st = state[DTRASH_ASK_KEY] && JSON.parse(state[DTRASH_ASK_KEY]);
    check('draft_trash_ask: the question goes out as wa_me, then the request is kept with a random key and the file; nothing is moved (no OneDrive write, no drafts_trashed line)', st && /^[a-z0-9]{8}$/.test(st.k) && st.file === FILE && a.json.ok === true && !state[DRAFTS_TRASHED_KEY], { a: a.json, st });
    const bad = async (b) => (await call(Object.assign({}, dq, b))).status === 400;
    const unknown = await call(Object.assign({}, dq, { file: '20261220-ffffffffffffffff.txt' }));
    check('draft_trash_ask: a file that is not in drafts_made (Michael\'s own draft) = refused; a bad file name, a short why, an extra field, an id or a personal number in why = 400',
      unknown.status === 400 && /not a draft the server made/.test(unknown.json.error) && await bad({ file: '../x.txt' }) && await bad({ why: 'x' }) && await bad({ id: 'AAMk' }) && await bad({ why: 'asked by AB1234567' }), unknown.json);
    state[DRAFTS_TRASHED_KEY] = JSON.stringify([{ at: new Date().toISOString(), made: FILE, file: 'x.txt', subject: 's' }]);
    const again = await call(dq);
    check('draft_trash_ask: a draft already requested to the bin = refused (no second question)', again.status === 400 && /requested at|already/.test(again.json.error), again.json);
    delete state[DRAFTS_TRASHED_KEY];
    check('DTRASH_ASK_MS is a day', DTRASH_ASK_MS === 24 * 3600e3);
    check('dtrashRefOf: 3 that match (the reply line, the last message, a real context line) and 3 that do not (undo:, 7 letters, a ref inside the text part)',
      dtrashRefOf('x | ref dtrash:ab12cd34 | y', null) === 'ab12cd34' && dtrashRefOf('', { ref: 'dtrash:ab12cd34' }) === 'ab12cd34' && dtrashRefOf('assistant | q? | ref dtrash:zz99yy88 | 2026-12-20T10:00:00Z', null) === 'zz99yy88'
      && dtrashRefOf('', { ref: 'undo:ab12cd34' }) === null && dtrashRefOf('', { ref: 'dtrash:ab12cd3' }) === null && dtrashRefOf('assistant | q? | ref dtrash:ab12cd34 | x | ref brief | 2026-12-20T10:00:00Z', null) === null);
    const tx = dtrashAskText({ subject: 'offer for the lift', to: 'a@x.co.il;b@x.co.il' }, 'replaced');
    check('dtrashAskText: the subject, the number of recipients and the reason; says it is the bin, not a final delete', /offer for the lift/.test(tx) && /\(2 /.test(tx) && /replaced/.test(tx) && /\u05dc\u05d0 \u05e0\u05de\u05d7\u05e7\u05ea \u05e1\u05d5\u05e4\u05d9\u05ea/.test(tx), tx);
    check('dtrashAskText: a subject that reads as a personal number is left out', !/AB1234567/.test(dtrashAskText({ subject: 'form AB1234567', to: 'a@x.co.il' }, 'why')));
    const f1 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'x', ref: 'dtrash:ab12cd34' });
    const f2 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05dc\u05d4\u05e2\u05d1\u05d9\u05e8? | ref dtrash:ab12cd34 |', choices: ['\u05db\u05df', '\u05dc\u05d0'] });
    check('a caller cannot send a wa_me with ref dtrash: or carrying it in the text', f1.status === 400 && f2.status === 400, { f1: f1.json, f2: f2.json });
    // 23/12/2026: a REPLY draft (the server may not read mail): the question keeps id + subject as Drafts shows them
    const keepGraph = graph;
    const RID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwAAAAAAAAAA', RF = '20261223-0123456789abcdef.txt';
    const rputs = [];
    graph = async (u, opt = {}) => {
      const d = decodeURIComponent(u);
      if (opt.method === 'PUT') { rputs.push({ url: d, body: opt.body }); return new Response(JSON.stringify({ size: 10 }), { status: 201 }); }
      if (/:\/children/.test(d)) return new Response(JSON.stringify({ value: [{ name: RF, createdDateTime: new Date().toISOString() }] }), { status: 200 });
      return d.indexOf('/' + RF + ':/content') > 0 ? new Response(JSON.stringify({ id: RID, subject: 'RE: quote' }), { status: 200 }) : new Response('{}', { status: 404 });
    };
    state[DRAFTS_MADE_KEY] = JSON.stringify([draftMadeLine({ to: 'a@x.co.il', subject: 'RE: quote', reply_to: 'x' }, new Date().toISOString(), RF)]); delete state[DTRASH_ASK_KEY];
    const rq = { op: 'draft_trash_ask', agent: 'routine-wa-assistant', file: RF, why: 'a newer draft replaced it' };
    const r0 = await callSent(rq);
    check('draft_trash_ask: a reply draft with no id and subject = refused, no question (the tap could not move it)', r0.status === 400 && /reply draft/.test(r0.json.error) && !state[DTRASH_ASK_KEY], r0.json);
    const r1 = await callSent(Object.assign({}, rq, { id: RID.slice(0, -1) + 'B', subject: 'RE: quote' }));
    check('draft_trash_ask: an id that is not the one flow 3 reported for this file = refused, no question', r1.status === 400 && !state[DTRASH_ASK_KEY], r1.json);
    const r2 = await callSent(Object.assign({}, rq, { id: RID, subject: 'RE: quote' }));
    const rst = state[DTRASH_ASK_KEY] && JSON.parse(state[DTRASH_ASK_KEY]);
    check('draft_trash_ask: a reply draft with the reported id = the question goes out and keeps id, subject and to; nothing moved', r2.json.ok && rst && rst.id === RID && rst.subject === 'RE: quote' && rst.to === 'a@x.co.il' && !rputs.length, { r: r2.json, rst });
    const byId = { op: 'draft_trash', agent: 'wa-hook-trash', why: 'Michael tapped: move to the bin', id: rst.id, subject: rst.subject, to: rst.to, of: RF };
    const nine = []; for (let i = 0; i < 9; i++) nine.push(draftMadeLine({ to: 'a@x.co.il', subject: 'RE: other ' + i, reply_to: 'x' }, new Date().toISOString(), '20261223-' + String(i).repeat(16) + '.txt'));
    state[DRAFTS_MADE_KEY] = JSON.stringify(nine.concat(JSON.parse(state[DRAFTS_MADE_KEY])));
    const no = await call(Object.assign({}, byId, { of: nine[0].file }));
    check('draft_trash by id with of: another request file = refused, nothing written', no.status === 400 && !rputs.length, no.json);
    const t9 = await call(byId);
    check('draft_trash by the kept id (nine newer drafts to the same recipients): one request, and the line carries made = the request file', t9.json.ok && t9.json.requested && rputs.length === 1 && JSON.parse(state[DRAFTS_TRASHED_KEY])[0].made === RF, { t: t9.json, l: state[DRAFTS_TRASHED_KEY] });
    const t10 = await call(byId), r3 = await callSent(Object.assign({}, rq, { id: RID, subject: 'RE: quote' }));
    check('a draft asked by id is not asked again: no second request file and no second question', /requested at/.test(t10.json.error || '') && /requested at/.test(r3.json.error || '') && rputs.length === 1, { t10: t10.json, r3: r3.json });
    graph = keepGraph;
    delete state[DRAFTS_MADE_KEY]; delete state[DRAFTS_TRASHED_KEY]; delete state[DTRASH_ASK_KEY]; delete state['drafts_id_live'];
  }

  console.log('\n4f. mail_request: one text file with the message id, for the second flow');
  {
    let puts = [];
    graph = async (url, opt = {}) => {
      if (opt.method === 'PUT') { puts.push({ url: decodeURIComponent(url), body: opt.body }); return new Response(JSON.stringify({ size: String(opt.body).length, webUrl: 'https://x' }), { status: 201 }); }
      return new Response('{}', { status: 400 });
    };
    const ID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwDNY6eUSe9PQJ-U8t9dbCM3AAAAAAEMAAA=';
    calls = [];
    let x = await call({ op: 'mail_request', agent: 'routine-mail-filing', message_id: ID, why: 'pump report 2/26' });
    check('written: one PUT into the request folder, the id as the content, a .txt name', x.json.ok && puts.length === 1 && puts[0].url.indexOf('/root:/' + OD_ROOT + OD_REQ + '/') > 0 && /\.txt:\/content$/.test(puts[0].url) && puts[0].body === ID, { x: x.json, puts });
    await call({ op: 'mail_request', agent: 'routine-mail-filing', message_id: ID, why: 'pump report 2/26' });
    check('a second request: a new file, not the same name', puts.length === 2 && puts[0].url !== puts[1].url);
    puts = [];
    check('bad ids: short, with a space or a query: refused, nothing written', (await call({ op: 'mail_request', agent: 'a-b', message_id: 'abc', why: 'xxxxx' })).status === 400 && (await call({ op: 'mail_request', agent: 'a-b', message_id: ID + ' x', why: 'xxxxx' })).status === 400 && (await call({ op: 'mail_request', agent: 'a-b', message_id: ID + '?x=1', why: 'xxxxx' })).status === 400 && !puts.length);
    check('why missing or a bad agent: refused', (await call({ op: 'mail_request', agent: 'a-b', message_id: ID })).status === 400 && (await call({ op: 'mail_request', agent: 'Bad', message_id: ID, why: 'xxxxx' })).status === 400 && !puts.length);
    check('without the key: 403', (await call({ op: 'mail_request', agent: 'a-b', message_id: ID, why: 'xxxxx' }, 'nope')).status === 403 && !puts.length);
    check('the id pattern has no dot (no ../ in a name)', !MAIL_REQ_ID.test('a'.repeat(40) + '.'));
    check('02/11/2026: the answer carries the request time and how to check with mail_got', /^\d{4}-\d{2}-\d{2}T/.test(x.json.at || '') && /mail_got/.test(x.json.next || '') && /UTC/.test(x.json.next || ''), x.json);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f2. mail_got: what reached the inbox since a mail_request (02/11/2026, dev-20261102053215-jiln)');
  {
    const now = Date.parse('2026-11-02T05:40:00Z');
    check('since must be a UTC time within 48 hours; agent and fields checked', mailGotCheck({ op: 'mail_got', agent: 'routine-wa-assistant', since: '2026-11-02T05:26:29Z' }, now).since === Date.parse('2026-11-02T05:26:29Z')
      && mailGotCheck({ op: 'mail_got', agent: 'a-b', since: '2026-10-29T05:26:29Z' }, now).error
      && mailGotCheck({ op: 'mail_got', agent: 'a-b', since: '02/11/2026' }, now).error
      && mailGotCheck({ op: 'mail_got', agent: 'a-b', since: '2026-11-02T07:26:29+02:00' }, now).error
      && mailGotCheck({ op: 'mail_got', agent: 'Bad', since: '2026-11-02T05:26:29Z' }, now).error
      && mailGotCheck({ op: 'mail_got', agent: 'a-b', since: '2026-11-02T05:26:29Z', path: '../x' }, now).error);
    const items = [
      { name: '2026-11-01 2243 - \u05e9\u05d8\u05d7.xlsx', size: 14481, file: {}, createdDateTime: '2026-11-02T05:26:52Z' },
      { name: '2026-11-01 1806 - old.doc', size: 71680, file: {}, createdDateTime: '2026-11-01T18:07:14Z' },
      { name: '\u05dc\u05d0 \u05dc\u05ea\u05d9\u05d5\u05e7', folder: { childCount: 3 }, createdDateTime: '2026-11-02T05:30:00Z' },
      { name: 'b.pdf', size: 5, file: {}, createdDateTime: '2026-11-02T05:30:00Z' },
    ];
    const l = mailGotList(items, Date.parse('2026-11-02T05:26:29Z'));
    check('only files created since then, newest first, folders left out (the real case: the xlsx 23 seconds after the request, named by the UTC date of 01/11)', l.length === 2 && l[0].name === 'b.pdf' && l[1].size === 14481 && l[1].name.indexOf('2026-11-01 2243') === 0, l);
    const rew = mailGotList([{ name: '2026-11-01 2243 - x.xlsx', size: 14481, file: {}, createdDateTime: '2026-11-01T22:44:12Z', lastModifiedDateTime: '2026-11-02T05:26:52Z' }], Date.parse('2026-11-02T05:26:29Z'));
    check('a file flow 1 saved before and the request wrote again counts by its last write (live 02/11/2026: created 22:44, rewritten 05:26)', rew.length === 1 && rew[0].at === '2026-11-02T05:26:52.000Z' && rew[0].first === '2026-11-01T22:44:12Z', rew);
    const many = Array.from({ length: 80 }, (_, i) => ({ name: i + '.pdf', size: 2000, file: {}, createdDateTime: '2026-11-02T05:30:00Z' }));
    check('capped at MAIL_GOT_MAX', mailGotList(many, 0).length === MAIL_GOT_MAX);
    let gets = [];
    graph = async (url, opt = {}) => { gets.push({ url: decodeURIComponent(url), method: opt.method || 'GET' }); return new Response(JSON.stringify({ value: items }), { status: 200 }); };
    const r = await call({ op: 'mail_got', agent: 'routine-wa-assistant', since: new Date(Date.now() - 60000).toISOString() });
    check('the server reads the inbox folder only (GET children), and answers with names', r.json.ok === true && gets.length === 1 && gets[0].method === 'GET' && gets[0].url.indexOf(OD_ROOT + OD_INBOX + ':/children') > 0, { r: r.json, gets });
    const e = await call({ op: 'mail_got', agent: 'routine-wa-assistant', since: 'x' });
    check('a bad since: 400, nothing read', e.status === 400 && gets.length === 1);
    check('without the key: 403', (await call({ op: 'mail_got', agent: 'a-b', since: new Date().toISOString() }, 'nope')).status === 403);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4c. live: the deployed commit and the hash of the served index.html');
  {
    const html = '<html>tapugan</html>';
    const want = (await import('crypto')).createHash('sha256').update(html).digest('hex');
    const ENVL = { ...ENV, CF_PAGES_COMMIT_SHA: 'abc123', CF_PAGES_BRANCH: 'main', ASSETS: { fetch: async (req) => new Response(new URL(req.url).pathname === '/index.html' ? html : 'x', { status: 200 }) } };
    let l = await call({ op: 'live' }, 'k-123', 'POST', ENVL);
    check('live: ok, the commit, and the sha256 of the served index.html', l.json.ok && l.json.commit === 'abc123' && l.json.index_sha256 === want && l.json.bytes === html.length, l.json);
    check('live without the key: 403', (await call({ op: 'live' }, 'nope', 'POST', ENVL)).status === 403);
    l = await call({ op: 'live' }, 'k-123', 'POST', ENV);
    check('live with no ASSETS binding: ok false, says why', !l.json.ok && /ASSETS/.test(l.json.error), l.json);
  }

  console.log('\n4f3. mail_draft with attachments, od_put_pdf (20/10/2026: "attach the unsigned draft")');
  {
    const DIR = '21_x/boilers', have = { [OD_ROOT + DIR]: { id: 'D', folder: {} }, [OD_ROOT + DIR + '/a.pdf']: { id: 'A', file: {} } };
    let puts = [];
    graph = async (url, opt = {}) => {
      const u = decodeURIComponent(url);
      if (opt.method === 'PUT') { puts.push({ url: u, body: opt.body }); return new Response(JSON.stringify({ size: 9, webUrl: 'https://od/x' }), { status: 201 }); }
      const m = /\/root:\/(.+?)\?select=/.exec(u);
      if (m) { const it = have[m[1]]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      if (u.indexOf('/me/messages/') > 0) return new Response('{}', { status: 403 }); // the server has no Mail.Read (13/12/2026: Graph 400 = malformed id, refused)
      return new Response('{}', { status: 400 });
    };
    const D = { op: 'mail_draft', agent: 'dev', why: 'certificates to HR', to: 'Worker5@tapugan.co.il;worker2@tapugan.co.il', subject: 'הסמכות', body: 'עדכון על ההסמכות' };
    let x = await call({ ...D, attach: [DIR + '/a.pdf'] });
    const fj = puts[0] ? JSON.parse(puts[0].body) : {};
    check('an attachment that exists: in the request as its full path and name', x.json.ok && x.json.attachments === 1 && fj.attachments.length === 1 && fj.attachments[0].path === '/' + OD_ROOT + DIR + '/a.pdf' && fj.attachments[0].name === 'a.pdf', { x: x.json, fj });
    puts = [];
    x = await call({ ...D, attach: [DIR + '/missing.pdf'] });
    check('an attachment that is not there: refused, no request file (the flow would make no draft)', !x.json.ok && /attach missing/.test(x.json.error) && !puts.length, x.json);
    x = await call(D);
    check('no attach: no attachments key, as before', x.json.ok && !('attachments' in JSON.parse(puts[0].body)));
    // 20/10/2026 (Michael: "this is a mail in a thread, so it goes in the thread")
    puts = [];
    const RID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAACvmdaXkAHZSoM_lWbFdKqPBwDNY6eUSe9PQJ-U8t9dbCM3AAAAAAEJAA=';
    x = await call({ ...D, reply_to: RID });
    const rj = puts[0] ? JSON.parse(puts[0].body) : {}, rb = rj.reply_body ? JSON.parse(rj.reply_body) : {};
    check('reply_to: the id and a createReply body with our recipients and our text above the thread', x.json.ok && rj.reply_to === RID && rb.message.toRecipients.length === 2 && rb.message.toRecipients[1].emailAddress.address === 'worker2@tapugan.co.il' && rb.comment === rj.html && /font-family:Arial/.test(rb.comment.slice(0, 120)), rj);
    puts = [];
    check('a bad reply_to (short, a path, a quote): refused, nothing written', (await Promise.all(['abc', '../x/' + RID, RID + '"'].map((r) => call({ ...D, reply_to: r })))).every((r) => r.status === 400) && !puts.length);
    // 13/12/2026: three ids retyped with one extra "A" (153 chars) made the flow fail with no draft: refused before any file is written
    puts = [];
    x = await call({ ...D, reply_to: RID.replace('AAAAAAEJAA=', 'AAAAAAEJAAAA=') });
    check('a reply_to retyped with one extra character (length 1 mod 4): refused with a clear error, nothing written', x.status === 400 && /impossible for a base64 id/.test(x.json.error || '') && !puts.length, x.json);
    x = await call({ ...D, reply_to: RID });
    check('the same id copied exactly still passes', x.json.ok);
    x = await call(D);
    // 20/10/2026: cc, the monthly water report (one inspector, three in copy)
    puts = [];
    x = await call({ ...D, cc: 'a@tapugan.co.il; b@x.co', reply_to: RID });
    const cj = puts[0] ? JSON.parse(puts[0].body) : {}, cb = cj.reply_body ? JSON.parse(cj.reply_body) : {};
    check('cc: in the request for the flow, and as ccRecipients of a thread reply', x.json.ok && cj.cc === 'a@tapugan.co.il;b@x.co' && cb.message.ccRecipients.length === 2 && cb.message.ccRecipients[1].emailAddress.address === 'b@x.co', cj);
    puts = [];
    check('a bad cc or more than 5: refused, nothing written', (await call({ ...D, cc: 'nope' })).status === 400 && (await call({ ...D, cc: 'a@x.co;b@x.co;c@x.co;d@x.co;e@x.co;f@x.co' })).status === 400 && !puts.length);
    x = await call(D);
    check('no cc: no cc key', x.json.ok && !('cc' in JSON.parse(puts[0].body)));
    puts = []; x = await call(D);
    check('no reply_to: a new mail as before, no reply keys', x.json.ok && !('reply_to' in JSON.parse(puts[0].body)) && !('reply_body' in JSON.parse(puts[0].body)));
    check('attach: .., a protected folder, the draft or request folder, a non-document, empty or more than 5: refused',
      [['../a.pdf'], ['x/למחיקה/a.pdf'], ['ARCHIVE/a.pdf'], [OD_DRAFT + '/a.pdf'], [OD_REQ + '/a.pdf'], ['a.exe'], [], ['1.pdf', '2.pdf', '3.pdf', '4.pdf', '5.pdf', '6.pdf'], 'a.pdf'].every((a) => !!draftAttach(a).error));
    puts = [];
    const pdf = Buffer.from('%PDF-1.7 test').toString('base64');
    const P = { op: 'od_put_pdf', agent: 'dev', why: 'merged letter and certificate', dir: DIR, name: 'b.pdf', b64: pdf };
    x = await call(P);
    check('od_put_pdf: one PUT with conflictBehavior=fail, into the folder, the bytes as sent', x.json.ok && puts.length === 1 && puts[0].url.indexOf(OD_ROOT + DIR + '/b.pdf:/content?@microsoft.graph.conflictBehavior=fail') > 0 && String.fromCharCode(...puts[0].body.slice(0, 5)) === '%PDF-', { x: x.json, u: puts[0] && puts[0].url });
    puts = [];
    x = await call({ ...P, name: 'a.pdf' });
    check('a name that is taken: refused, nothing written', !x.json.ok && x.json.error === 'name taken' && !puts.length, x.json);
    x = await call({ ...P, dir: '21_x/none' });
    check('a folder that is not there: refused', !x.json.ok && /^dir 404/.test(x.json.error) && !puts.length, x.json);
    check('not a PDF, not .pdf, too big, a protected folder, a bad b64, or an extra field: refused',
      [{ b64: Buffer.from('hello').toString('base64') }, { name: 'b.docx' }, { dir: 'x/למחיקה' }, { b64: '***' }].every((o) => !!odPutPdfCheck({ ...P, ...o }).error) && !!odPutPdfCheck({ ...P, b64: Buffer.alloc(OD_PUT_MAX + 1, 37).toString('base64') }).error && (await call({ ...P, overwrite: true })).status === 400 && !puts.length);
    { const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(20, 1)]).toString('base64');
      const w = odPutPdfCheck({ ...P, name: 'b.docx', b64: zip }), x2 = odPutPdfCheck({ ...P, name: 'b.xlsx', b64: zip });
      check('od_put_pdf takes Word and Excel too, each by its own signature and type (24/10/2026)', !w.error && /wordprocessingml/.test(w.type) && !x2.error && /spreadsheetml/.test(x2.type) && !!odPutPdfCheck({ ...P, name: 'b.doc', b64: zip }).error && !!odPutPdfCheck({ ...P, name: 'b.pdf', b64: zip }).error, [w.error, x2.error]); }
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f3a. od_pdf: a filled Word form gets its PDF from Microsoft beside it (01/11/2026, Michael: always Word and PDF)');
  {
    const DIR = '11_x/2026', have = { [OD_ROOT + DIR + '/f.docx']: { id: 'F', file: {} }, [OD_ROOT + DIR + '/g.docx']: { id: 'G', file: {} }, [OD_ROOT + DIR + '/g.pdf']: { id: 'GP', file: {} } };
    let puts = [], conv = [];
    graph = async (url, opt = {}) => {
      const u = decodeURIComponent(url);
      if (opt.method === 'PUT') { puts.push({ url: u, body: opt.body }); return new Response(JSON.stringify({ size: opt.body.length }), { status: 201 }); }
      if (/:\/content\?format=pdf$/.test(u)) { conv.push(u); return new Response(Buffer.from('%PDF-1.7 rendered by word'), { status: 200 }); }
      const m = /\/root:\/(.+?)\?select=/.exec(u);
      if (m) { const it = have[m[1]]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      return new Response('{}', { status: 400 });
    };
    const P = { op: 'od_pdf', agent: 'dev', why: 'form 08.01 filled from the template', path: DIR + '/f.docx' };
    let x = await call(P);
    check('od_pdf: Graph renders the .docx (format=pdf) and one PUT puts f.pdf beside it, conflictBehavior=fail, the PDF bytes',
      x.json.ok && x.json.path === DIR + '/f.pdf' && conv.length === 1 && conv[0].indexOf(OD_ROOT + DIR + '/f.docx:/content?format=pdf') > 0
      && puts.length === 1 && puts[0].url.indexOf(OD_ROOT + DIR + '/f.pdf:/content?@microsoft.graph.conflictBehavior=fail') > 0 && String.fromCharCode(...puts[0].body.slice(0, 5)) === '%PDF-', { x: x.json, puts: puts.map((p) => p.url) });
    puts = []; conv = [];
    x = await call({ ...P, path: DIR + '/g.docx' });
    check('od_pdf: a PDF with that name already there: refused, nothing converted or written', !x.json.ok && x.json.error === 'pdf name taken' && !puts.length && !conv.length, x.json);
    x = await call({ ...P, path: DIR + '/none.docx' });
    check('od_pdf: a .docx that is not there: refused', !x.json.ok && x.json.error === 'file not found' && !puts.length, x.json);
    const refused = await Promise.all([DIR + '/f.pdf', DIR + '/f.doc', DIR + '/f.xlsx', DIR + '/f'].map((p) => call({ ...P, path: p })));
    check('od_pdf: not a .docx (pdf, doc, xlsx, no extension): 400, nothing written', refused.every((r) => r.status === 400 && /docx/.test(r.json.error)) && !puts.length, refused.map((r) => r.json));
    const outside = ['../x/f.docx', 'f.docx', '11_x/../../f.docx', '11_x/\u05dc\u05de\u05d7\u05d9\u05e7\u05d4/f.docx', '11_x/ARCHIVE/f.docx', '11_x/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea/f.docx', OD_INBOX + '/f.docx', OD_AUTO + '/f.docx', 'a/b/c/d/e/f/g.docx'];
    check('od_pdf: a path outside the safety folder, at its top, in a protected, inbox or flow folder, or too deep: refused', outside.every((p) => !!odPdfCheck({ ...P, path: p }).error) && (await call({ ...P, path: '../x/f.docx' })).status === 400 && !puts.length, outside.map((p) => odPdfCheck({ ...P, path: p })));
    x = await call({ ...P, name: 'other.pdf' });
    check('od_pdf: an extra field (name, overwrite): refused with 400, nothing written', x.status === 400 && /field not allowed: name/.test(x.json.error) && (await call({ ...P, overwrite: true })).status === 400 && !puts.length, x.json);
    check('od_pdf: no why or a bad agent: refused', !!odPdfCheck({ ...P, why: '' }).error && !!odPdfCheck({ ...P, agent: 'A B' }).error);
    graph = async (url, opt = {}) => /format=pdf/.test(decodeURIComponent(url)) ? new Response('<html>', { status: 200 }) : /\?select=/.test(url) && /f\.docx/.test(decodeURIComponent(url)) ? new Response(JSON.stringify({ file: {} }), { status: 200 }) : opt.method === 'PUT' ? (puts.push(1), new Response('{}', { status: 201 })) : new Response('{}', { status: 404 });
    x = await call(P);
    check('od_pdf: Graph answering something that is not a PDF: refused, nothing written', !x.json.ok && /not a pdf/.test(x.json.error) && !puts.length, x.json);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f3b. od_archive: the old form moves to "_גרסאות קודמות" (20/10/2026, Michael: "צריך להעביר לארכיון")');
  {
    const DIR = '11_x/07_forms', have = { [OD_ROOT + DIR]: { id: 'D', folder: {} }, [OD_ROOT + DIR + '/old.pdf']: { id: 'O', file: {} }, [OD_ROOT + DIR + '/new.pdf']: { id: 'N', file: {} } };
    let posts = [], patches = [];
    graph = async (url, opt = {}) => {
      const u = decodeURIComponent(url);
      if (opt.method === 'POST') { posts.push({ url: u, body: JSON.parse(opt.body) }); have[OD_ROOT + DIR + '/' + OD_ARCHIVE_DIR] = { id: 'AR', folder: {} }; return new Response(JSON.stringify({ id: 'AR', folder: {} }), { status: 201 }); }
      if (opt.method === 'PATCH') { patches.push({ url: u, body: JSON.parse(opt.body) }); return new Response('{}', { status: 200 }); }
      const m = /\/root:\/(.+?)\?select=/.exec(u);
      if (m) { const it = have[m[1]]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      return new Response('{}', { status: 400 });
    };
    const A = { op: 'od_archive', agent: 'routine-wa-assistant', why: 'new version of the form', path: DIR + '/old.pdf', replaced_by: 'new.pdf' };
    let x = await call(A);
    check('od_archive: the archive folder is created once, then the old file moves into it, same name', x.json.ok && posts.length === 1 && posts[0].body.name === OD_ARCHIVE_DIR && posts[0].body['@microsoft.graph.conflictBehavior'] === 'fail' && patches.length === 1 && patches[0].url.indexOf('/items/O?') > 0 && patches[0].body.parentReference.id === 'AR' && !('name' in patches[0].body) && x.json.path === DIR + '/' + OD_ARCHIVE_DIR + '/old.pdf', { x: x.json, posts, patches });
    posts = []; patches = [];
    have[OD_ROOT + DIR + '/' + OD_ARCHIVE_DIR + '/old.pdf'] = { id: 'X', file: {} };
    x = await call(A);
    check('03/11/2026: the same name already in the archive: moved under a date-time name, the one there untouched, no second folder', x.json.ok && patches.length === 1 && !posts.length && /^old \(\d{4}-\d{2}-\d{2} \d{4}\)\.pdf$/.test(patches[0].body.name) && patches[0].body.parentReference.id === 'AR' && x.json.renamed === patches[0].body.name && x.json.path === DIR + '/' + OD_ARCHIVE_DIR + '/' + patches[0].body.name, { x: x.json, patches });
    check('archiveStampName: Israel time, before the extension', archiveStampName('ברטה בבייב.pdf', Date.parse('2026-11-03T09:40:00Z')) === 'ברטה בבייב (2026-11-03 1140).pdf' && archiveStampName('a.b.docx', Date.parse('2026-01-05T22:05:00Z')) === 'a.b (2026-01-06 0005).docx');
    posts = []; patches = [];
    have[OD_ROOT + DIR + '/' + OD_ARCHIVE_DIR + '/' + archiveStampName('old.pdf')] = { id: 'Y', file: {} };
    x = await call(A);
    check('the date-time name taken too (same minute): refused, nothing moved', !x.json.ok && /name taken/.test(x.json.error) && !patches.length && !posts.length, x.json);
    x = await call({ ...A, replaced_by: 'missing.pdf' });
    check('no new file beside it: refused (archiving never hides the only copy)', !x.json.ok && /^replaced_by 404/.test(x.json.error) && !patches.length, x.json);
    check('from the inbox, the drafts, an archive folder, a folder path, itself as replaced_by, a path in replaced_by, no why, or an extra field: refused',
      [{ path: OD_INBOX + '/a.pdf' }, { path: OD_DRAFT + '/a.pdf' }, { path: DIR + '/' + OD_ARCHIVE_DIR + '/a.pdf' }, { path: 'x/ARCHIVE/a.pdf' }, { path: 'a.pdf' }, { path: DIR + '/../a.pdf' }, { replaced_by: 'old.pdf' }, { replaced_by: 'x/new.pdf' }, { why: '' }, { path: DIR + '/a.exe' }].every((o) => !!odArchiveCheck({ ...A, ...o }).error) && (await call({ ...A, delete: true })).status === 400 && !patches.length);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f3c. od_expire: a replaced inspection report moves from valid to expired (27/10/2026, Michael: "do it: build the move")');
  {
    const EQ = '02_x/lift/WASTE-1/periodic', V = EQ + '/' + OD_VALID_DIR;
    const have = { [OD_ROOT + EQ]: { id: 'E', folder: {} }, [OD_ROOT + V + '/2026-04-29 - old.pdf']: { id: 'O', file: {} }, [OD_ROOT + V + '/2026-10-25 - new.pdf']: { id: 'N', file: {} }, [OD_ROOT + V + '/2026-10-25 - OLD.pdf']: { id: 'O', file: {} } };
    let posts = [], patches = [];
    graph = async (url, opt = {}) => {
      const u = decodeURIComponent(url);
      if (opt.method === 'POST') { posts.push({ url: u, body: JSON.parse(opt.body) }); have[OD_ROOT + EQ + '/' + OD_EXPIRED_DIR] = { id: 'EX', folder: {} }; return new Response(JSON.stringify({ id: 'EX', folder: {} }), { status: 201 }); }
      if (opt.method === 'PATCH') { patches.push({ url: u, body: JSON.parse(opt.body) }); return new Response('{}', { status: 200 }); }
      const m = /\/root:\/(.+?)\?select=/.exec(u);
      if (m) { const it = have[m[1]]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
      return new Response('{}', { status: 400 });
    };
    const X = { op: 'od_expire', agent: 'routine-wa-assistant', why: 'a newer report replaced it', path: V + '/2026-04-29 - old.pdf', replaced_by: '2026-10-25 - new.pdf' };
    let x = await call(X);
    check('od_expire: the expired folder beside valid is created once, the old report moves there, same name', x.json.ok && posts.length === 1 && posts[0].url.indexOf('/items/E/children') > 0 && posts[0].body.name === OD_EXPIRED_DIR && patches.length === 1 && patches[0].url.indexOf('/items/O?') > 0 && patches[0].body.parentReference.id === 'EX' && x.json.path === EQ + '/' + OD_EXPIRED_DIR + '/2026-04-29 - old.pdf', { x: x.json, posts, patches });
    posts = []; patches = [];
    x = await call({ ...X, replaced_by: '2026-10-25 - OLD.pdf' });
    check('od_expire (review): a replaced_by that Graph resolves to the same item = refused, nothing moved', !x.json.ok && /same file/.test(x.json.error) && !patches.length, x.json);
    x = await call({ ...X, replaced_by: '2026-10-26 - missing.pdf' });
    check('od_expire: no newer report beside it in valid = refused, nothing moved', !x.json.ok && /^replaced_by 404/.test(x.json.error) && !patches.length, x.json);
    // retro 28/10/2026 (c): a replacement dated after today (Israel, one day of slack) = refused
    {
      const N = Date.parse('2026-11-02T10:00:00Z');
      check('od_expire: a replaced_by dated in the future is refused; today and tomorrow (slack) pass',
        /after today/.test(odExpireCheck({ ...X, replaced_by: '2027-11-02 - next.pdf' }, N).error || '') && !odExpireCheck({ ...X, replaced_by: '2026-11-02 - today.pdf' }, N).error && !odExpireCheck({ ...X, replaced_by: '2026-11-03 - t.pdf' }, N).error && !!odExpireCheck({ ...X, replaced_by: '2026-11-04 - t.pdf' }, N).error);
    }
    check('od_expire: only from a folder named valid (not expired, not nested), a replacement dated after it, the same name in any case refused, and the od_archive rules too',
      !!odExpireCheck({ ...X, replaced_by: '2026-04-29 - OLD.PDF' }).error && !!odExpireCheck({ ...X, replaced_by: '2026-01-01 - older.pdf' }).error && !!odExpireCheck({ ...X, replaced_by: 'new.pdf' }).error
      && !!odExpireCheck({ ...X, path: EQ + '/' + OD_VALID_DIR + '/' + OD_VALID_DIR + '/2026-04-29 - old.pdf' }).error && !!odExpireCheck({ ...X, path: EQ + '/' + OD_EXPIRED_DIR + '/' + OD_VALID_DIR + '/2026-04-29 - old.pdf' }).error
      && !!odExpireCheck({ ...X, path: EQ + '/' + OD_EXPIRED_DIR + '/old.pdf' }).error && !!odExpireCheck({ ...X, path: EQ + '/old.pdf' }).error && !!odExpireCheck({ ...X, path: OD_VALID_DIR + '/old.pdf' }).error
      && !!odExpireCheck({ ...X, replaced_by: '2026-04-29 - old.pdf' }).error && !!odExpireCheck({ ...X, path: OD_INBOX + '/' + OD_VALID_DIR + '/a.pdf' }).error && !odExpireCheck(X).error);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f3e. od_expire without a timeout (27/10/2026, Michael: "do it: moving files without a timeout")');
  {
    const EQ = '02_x/lift/T-1/periodic', V = EQ + '/' + OD_VALID_DIR, OLD = '2026-04-29 - old.pdf', NEW = '2026-10-25 - new.pdf';
    const T = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    const mk = (patchDoes) => {
      const have = { [OD_ROOT + EQ]: { id: 'E', folder: {} }, [OD_ROOT + EQ + '/' + OD_EXPIRED_DIR]: { id: 'EX', folder: {} }, [OD_ROOT + V + '/' + OLD]: { id: 'O', file: {} }, [OD_ROOT + V + '/' + NEW]: { id: 'N', file: {} } };
      let firstGet = true;
      return async (url, opt = {}) => {
        const u = decodeURIComponent(url);
        if (opt.method === 'PATCH') { if (patchDoes === 'moves') { delete have[OD_ROOT + V + '/' + OLD]; have[OD_ROOT + EQ + '/' + OD_EXPIRED_DIR + '/' + OLD] = { id: 'O', file: {} }; } throw T(); }
        if (firstGet) { firstGet = false; throw T(); } // the first read times out once
        const m = /\/root:\/(.+?)\?select=/.exec(u);
        if (m) { const it = have[m[1]]; return it ? new Response(JSON.stringify(it), { status: 200 }) : new Response('{}', { status: 404 }); }
        return new Response('{}', { status: 400 });
      };
    };
    const X = { op: 'od_expire', agent: 'routine-wa-assistant', why: 'a newer report replaced it', path: V + '/' + OLD, replaced_by: NEW };
    graph = mk('moves');
    let x = await call(X);
    check('a read that times out is tried again; a move that times out but happened = ok (checked where the file landed)', x.json.ok && x.json.path === EQ + '/' + OD_EXPIRED_DIR + '/' + OLD, x.json);
    graph = mk('nothing');
    x = await call(X);
    check('a move that times out and is not at the destination = said so, run it again', !x.json.ok && /not confirmed/.test(x.json.error), x.json);
    graph = async () => new Response('{}', { status: 500 });
  }

  console.log('\n4f3e. docs_add: one new expiry row in docs that Michael approved (22/11/2026, dev request dev-20261122051453-9pdt)');
  {
    rows = { docs: [{ id: 'd1', n: 'Old permit 2025', e: '2026-12-01' }] };
    delete state.small_ok_used;
    const D = docsFilePrefix() + '11_training/12_new/2026/thai 15-11-2026';
    graph = async (u) => /thai%2015-11-2026\?select=id,file,folder$/.test(String(u)) ? new Response(JSON.stringify({ id: 'F1', folder: {} }), { status: 200 }) : new Response('{}', { status: 404 });
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const E = String(Number(today.slice(0, 4)) + 1) + today.slice(4);
    const A = { op: 'docs_add', agent: 'routine-wa-assistant', approved: 'בצע', why: 'Michael: do it all 22/11/2026', doc: 'visa file names from HR', n: 'Work visas - 7 workers (15/11/2026)', e: E, file_url: D };
    let x = await goG(A);
    const r = rows.docs[1];
    check('docs_add: one row, valid, the date, the folder, no owner, a note who and why', x.json.ok && rows.docs.length === 2 && r.s === DOC_STATES[0] && r.e === E && r.file_url === D && r.o === null && /^[0-9a-f]{12}$/.test(r.id) && /Claude \(routine-wa-assistant\)/.test(r.nt) && /visa file names/.test(r.nt) && x.json.id === r.id, { x: x.json, r });
    x = await goG(A);
    check('docs_add: the same name again = refused, no second row', !x.json.ok && /already there/.test(x.json.error) && rows.docs.length === 2, x.json);
    x = await goG({ ...A, n: 'Another expiry row', file_url: D + '/missing.pdf' });
    check('docs_add: a link with nothing behind it = refused, no row', !x.json.ok && /no such file or folder/.test(x.json.error) && rows.docs.length === 2, x.json);
    const T = '2026-11-22';
    check('docs_add: no why or doc, a past e or past 6 years, a link outside the safety folder or with .., a control character, a non-text field, or an extra field (o, s, id) = refused',
      [{ why: '' }, { doc: 'x' }, { why: 'Michael \u202e approved' }, { doc: 'file\u0001 name' }, { e: '2026-11-21' }, { e: '2032-11-23' }, { e: '22/11/2027' }, { file_url: FILE_URL_PREFIX + 'Documents/other/x.pdf' }, { file_url: docsFilePrefix() + 'a/../../x' }, { file_url: docsFilePrefix() + 'a/%2e%2e/x' }, { n: 'abc' }, { n: 'visa\u202e row' }, { n: ['visa row'] }, { o: 'someone' }, { s: 'x' }, { id: 'mine' }]
        .every((p) => docsAddRow({ ...A, e: '2027-11-11', ...p }, T, 'abcdef123456').error)
      && !docsAddRow({ ...A, e: '2027-11-11' }, T, 'abcdef123456').error && (await goG({ ...A, o: 'x' })).status === 400 && rows.docs.length === 2);
    { // the gate (11/12/2026): no words, other words, no real message, a message that is not exactly approved, a second write on one message
      const n0 = rows.docs.length;
      const nm = (t) => ({ ...A, n: 'Gate test ' + t + ' row' });
      const r1 = await goG({ ...nm('a'), approved: undefined }), r2 = await goG({ ...nm('b'), approved: 'כן' });
      ownerIn = [];
      const r3 = await call(nm('c'));
      const r4 = await goG(nm('d'), { forwarded: 'true' }), r5 = await goG({ ...nm('e'), approved: 'בצע, תודה' });
      check('docs_add: without his words, other words, no message of his, a forwarded one, or a message that is not exactly approved = blocked, no row', [r1, r2, r3, r4, r5].every((y) => y.status === 400 && !y.json.ok) && rows.docs.length === n0, [r1, r2, r3, r4, r5].map((y) => y.json.error));
      ownerIn = [{ ts: new Date(Date.now() + 9e7).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null }];
      const w1 = await call(nm('f')), w2 = await call(nm('g'));
      check('docs_add: one "בצע" = one write (the second on the same message is refused)', w1.json.ok && !w2.json.ok && w2.status === 400 && rows.docs.length === n0 + 1, { w1: w1.json, w2: w2.json });
    }
    rows = {};
  }

  console.log('\n4f3d. equip_add: one new equipment row from a filed report (27/10/2026, Michael: "do it: an op to add an equipment row")');
  {
    rows = { equip_inspections: [{ id: 'q9', code: 'WASTE-49571', report_number: '185997/226' }] };
    delete state.small_ok_used;
    const F = equipFilePrefix() + 'lift/CHAIN/2026-10-25 - report.pdf';
    graph = async (u) => /CHAIN\/2026-10-25%20-%20report\.pdf\?select=id,file$/.test(String(u)) ? new Response(JSON.stringify({ id: 'F1', file: {} }), { status: 200 }) : new Response('{}', { status: 404 });
    const A = { op: 'equip_add', agent: 'routine-wa-assistant', approved: 'בצע', why: 'a report with no row', doc: 'mail George 27/10/2026, page 3', code: 'CHAIN-TENS-1', n: '7 chain tensioners, metal shop', loc: 'metal shop', d: '2026-10-25', e: '2027-12-25', report_number: '186003/226', file_url: F, inspector: 'George' };
    let x = await goG(A);
    const r = rows.equip_inspections[1];
    check('equip_add: one row, fit for work, the dates, the report number, the file and a note who and why', x.json.ok && rows.equip_inspections.length === 2 && r.s === EQUIP_FIT && r.d === '2026-10-25' && r.e === '2027-12-25' && r.report_number === '186003/226' && r.file_url === F && /^[0-9a-f]{12}$/.test(r.id) && /Claude \(routine-wa-assistant\)/.test(r.notes) && /page 3/.test(r.notes) && x.json.id === r.id, { x: x.json, r });
    x = await goG({ ...A, code: 'OTHER-1' });
    check('equip_add: the same report number again = refused, no second row', !x.json.ok && /already there/.test(x.json.error) && rows.equip_inspections.length === 2, x.json);
    x = await goG({ ...A, code: 'NEW-2', report_number: '199998/226', file_url: equipFilePrefix() + 'lift/CHAIN/missing.pdf' });
    check('equip_add (review): a file_url with no file behind it = refused, no row', !x.json.ok && /no such file/.test(x.json.error) && rows.equip_inspections.length === 2, x.json);
    x = await goG({ ...A, code: 'WASTE-49571', report_number: '199999/226' });
    check('equip_add: a code already there = refused (update it with expiry_set)', !x.json.ok && /already there: q9/.test(x.json.error) && rows.equip_inspections.length === 2, x.json);
    { // 02/11/2026 (retro 28/10/2026 (b)): two requests at once both pass the check; the unique index refuses the second (409)
      const f0 = globalThis.fetch;
      globalThis.fetch = async (u, o = {}) => (String(u) === SB + '/rest/v1/equip_inspections' && (o.method || 'GET') === 'POST'
        ? new Response(JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "equip_inspections_code_uq"' }), { status: 409 }) : f0(u, o));
      try {
        x = await goG({ ...A, code: 'RACE-1', report_number: '199997/226' });
        check('equip_add: the database refuses a second row with the same code at the same moment = a clear answer, no row', !x.json.ok && /already in the table/.test(x.json.error) && rows.equip_inspections.length === 2, x.json);
      } finally { globalThis.fetch = f0; }
    }
    const T = '2026-10-27';
    check('equip_add: no doc, a future d, e before d or past 6 years, a bad report number, a file outside the drive, a lower-case code, or an extra field (s, id) = refused',
      [{ doc: '' }, { d: ['2026-10-25'] }, { file_url: FILE_URL_PREFIX + 'Documents/other/x.pdf' }, { file_url: equipFilePrefix() + 'a/../../x.pdf' }, { file_url: equipFilePrefix() + 'a/%2e%2e/%2E%2E/x.pdf' }, { file_url: equipFilePrefix() + 'a/%zz.pdf' }, { file_url: equipFilePrefix() + 'a/%0a.pdf' }, { file_url: equipFilePrefix() + 'a/%2e%2e%20/x.pdf' }, { file_url: equipFilePrefix() + 'a/x%E2%80%AE.pdf' }, { file_url: equipFilePrefix() + 'a./x.pdf' }, { file_url: equipFilePrefix() + 'a/x.docx' }, { d: '2026-11-01' }, { e: '2026-10-01' }, { e: '2033-01-01' }, { report_number: '186003' }, { file_url: 'https://evil.example/x.pdf' }, { code: 'chain' }, { n: 'x' }].every((o) => !!equipAddRow({ ...A, ...o }, T, 'abcdef123456').error)
      && !equipAddRow(A, T, 'abcdef123456').error && (await goG({ ...A, s: 'x' })).status === 400 && (await goG({ ...A, id: 'mine' })).status === 400 && rows.equip_inspections.length === 2);
    { // report_number pairs (17/12/2026): real numbers from the register pass, the rest is refused
      const ok = ['11305/254965', '186003/226', '184583/228', '20848-26-2398', '20848-26-2397'], bad = ['11305/2549650', '11305-254965', '11305/254965 ', '20848-2026-2398', '20848-26-2398-1', '20848/26-2398', '20848-26-'];
      check('equip_add report_number: 5 real numbers pass (Moallem dashes 21/12/2026), 7 bad refused', ok.every((rn) => !equipAddRow({ ...A, report_number: rn }, T, 'abcdef123456').error) && bad.every((rn) => /report_number/.test(equipAddRow({ ...A, report_number: rn }, T, 'abcdef123456').error || '')));
    }
    { // the gate (11/12/2026)
      const n0 = rows.equip_inspections.length;
      const eq = (c, rn) => ({ ...A, code: c, report_number: rn, file_url: F });
      const r1 = await goG({ ...eq('GATE-1', '111111/226'), approved: undefined }), r2 = await goG({ ...eq('GATE-2', '111112/226'), approved: 'כן' });
      ownerIn = [];
      const r3 = await call(eq('GATE-3', '111113/226'));
      const r4 = await goG(eq('GATE-4', '111114/226'), { media_id: '1' }), r5 = await goG({ ...eq('GATE-5', '111115/226'), approved: 'לא, בצע' }, { text: 'לא, בצע' });
      check('equip_add: without his words, other words, no message of his, a file, or a negated one = blocked, no row', [r1, r2, r3, r4, r5].every((y) => y.status === 400 && !y.json.ok) && rows.equip_inspections.length === n0, [r1, r2, r3, r4, r5].map((y) => y.json.error));
      ownerIn = [{ ts: new Date(Date.now() + 9e7).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null }];
      const w1 = await call(eq('GATE-6', '111116/226')), w2 = await call(eq('GATE-7', '111117/226'));
      check('equip_add: one "בצע" = one write (the second on the same message is refused)', w1.json.ok && !w2.json.ok && w2.status === 400 && rows.equip_inspections.length === n0 + 1, { w1: w1.json, w2: w2.json });
    }
    rows = {};
  }

  console.log('\n4f3d2. ctr_add, nm_add, ppe_add, tr_add, task_edit: the small writes of the assistant (11/12/2026, Michael: "בצע: הקטנים קודם")');
  {
    const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const inDays = (n) => new Date(Date.parse(TODAY + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    let seq = 0; // every approval is a new message with a later ts: one בצע = one write
    const OK = (extra) => [{ ts: new Date(Date.now() + (++seq) * 1000).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }];
    const go = (b, extra) => { ownerIn = OK(extra); return call(b); };
    const AG = { agent: 'routine-wa-assistant', approved: 'בצע' };
    const BODIES = {
      ctr_add: { op: 'ctr_add', ...AG, why: 'Michael asked for a new contractor', n: 'חשמל דוד', ty: 'חשמל', c: 'דוד', ph: '050-1234567', e: inDays(200) },
      nm_add: { op: 'nm_add', ...AG, why: 'Michael reported a near miss', d: TODAY, t: '09:30', descr: 'כבל חשמל חשוף ליד מכונת הכרסום, עובד כמעט נפגע', area: 'מסגריה', rep: 'יוסי', sev: 'בינוני', typ: 'חשמלי' },
      ppe_add: { op: 'ppe_add', ...AG, why: 'Michael issued a helmet', ty: 'קסדת בטיחות', w: 'דוד כהן', m: '3M', d: TODAY, e: inDays(700), c: 'תקין' },
      tr_add: { op: 'tr_add', ...AG, why: 'Michael trained a worker', w: 'דוד כהן', n: 'הדרכת עבודה בגובה', c: 'בטיחות', d: TODAY, sc: '90' },
      task_edit: { op: 'task_edit', ...AG, why: 'Michael moved the task', id: 't1', assignee: 'מחלקת אחזקה', due: inDays(30) },
    };
    const TABLE = { ctr_add: 'ctr', nm_add: 'near_miss', ppe_add: 'ppe', tr_add: 'tr' };
    const fresh = () => { rows = { ctr: [], near_miss: [], ppe: [], tr: [], tasks: [
      { id: 't1', title: 'לבדוק מטפים בכל המחלקות', assignee: 'מיכאל פרייליך', due: null, status: 'פתוח', notes: null },
      { id: 't2', title: 'משימה שנסגרה כבר', assignee: null, due: null, status: 'הושלם', notes: null },
      { id: 't3', title: 'משימה של האחזקה', assignee: 'מחלקת אחזקה', due: null, status: 'פתוח', notes: null },
      { id: 't4', title: 'משימה עם טלפון בעמודת האחראי', assignee: '050-9999999 ספק חיצוני', due: null, status: 'פתוח', notes: null }] };
      empMock = [{ n: 'דוד כהן' }, { n: 'דוד לוי' }]; ownerIn = OK(); delete state.small_ok_used; };
    try {
      // the rows, one op at a time
      fresh();
      let x = await go(BODIES.ctr_add);
      let r = rows.ctr[0];
      check('ctr_add: one row, active, the fields as given, a 12 hex id, and the answer names the table', x.json.ok && rows.ctr.length === 1 && r.n === 'חשמל דוד' && r.s === 'פעיל' && r.ty === 'חשמל' && r.c === 'דוד' && r.ph === '050-1234567' && r.e === inDays(200) && /^[0-9a-f]{12}$/.test(r.id) && x.json.table === 'ctr' && x.json.id === r.id, { x: x.json, r });
      x = await go(BODIES.ctr_add);
      check('ctr_add: the same name again = refused, no second row', !x.json.ok && /already there/.test(x.json.error) && rows.ctr.length === 1, x.json);
      x = await go(BODIES.nm_add);
      r = rows.near_miss[0];
      check('nm_add: one open row with the date, the text, the severity and a note who added it and why', x.json.ok && rows.near_miss.length === 1 && r.s === 'פתוח' && r.d === TODAY && r.t === '09:30' && r.sev === 'בינוני' && r.typ === 'חשמלי' && /Claude \(routine-wa-assistant\)/.test(r.notes) && /near miss/.test(r.notes) && x.json.table === 'near_miss', { x: x.json, r });
      x = await go(BODIES.nm_add);
      check('nm_add: the same day and text again = refused', !x.json.ok && /already there/.test(x.json.error) && rows.near_miss.length === 1, x.json);
      x = await go(BODIES.ppe_add);
      r = rows.ppe[0];
      check('ppe_add: one row for a worker that is in the workers list, with both dates', x.json.ok && rows.ppe.length === 1 && r.w === 'דוד כהן' && r.ty === 'קסדת בטיחות' && r.d === TODAY && r.e === inDays(700) && r.c === 'תקין', { x: x.json, r });
      x = await go(BODIES.ppe_add);
      check('ppe_add: the same worker, type and day again = refused', !x.json.ok && /already there/.test(x.json.error) && rows.ppe.length === 1, x.json);
      x = await go({ ...BODIES.ppe_add, w: 'משה פלוני', ty: 'כפפות עבודה' });
      check('ppe_add: a worker not in the list = refused, no row', !x.json.ok && /no worker/.test(x.json.error) && rows.ppe.length === 1, x.json);
      x = await go({ ...BODIES.ppe_add, w: 'דוד', ty: 'כפפות עבודה' });
      check('ppe_add: half a name is not a worker (exact name only), no row', !x.json.ok && rows.ppe.length === 1, x.json);
      x = await go(BODIES.tr_add);
      r = rows.tr[0];
      check('tr_add: one completed training of the worker, the score a number, no signature', x.json.ok && rows.tr.length === 1 && r.w === 'דוד כהן' && r.n === 'הדרכת עבודה בגובה' && r.s === 'הושלם' && r.sc === 90 && r.d === TODAY && r.sig === undefined && r.file_url === undefined, { x: x.json, r });
      x = await go({ ...BODIES.tr_add, w: 'מישהו אחר' });
      check('tr_add: a worker not in the list = refused, no row', !x.json.ok && /no worker/.test(x.json.error) && rows.tr.length === 1, x.json);
      x = await go(BODIES.task_edit);
      r = rows.tasks[0];
      check('task_edit: the owner and the day change, the text does not, and notes keep the old owner', x.json.ok && x.json.changed === true && r.assignee === 'מחלקת אחזקה' && r.due === inDays(30) && r.title === 'לבדוק מטפים בכל המחלקות' && /Claude \(routine-wa-assistant\)/.test(r.notes) && /מיכאל פרייליך/.test(r.notes) && !!r.status && r.status === 'פתוח', { x: x.json, r });
      x = await go({ op: 'task_edit', ...AG, why: 'Michael fixed the wording', id: 't1', title: 'לבדוק מטפים בכל המחלקות ולרשום' });
      check('task_edit: the text changes alone', x.json.ok && rows.tasks[0].title === 'לבדוק מטפים בכל המחלקות ולרשום' && rows.tasks[0].assignee === 'מחלקת אחזקה', x.json);
      { const t = rows.tasks[0], k = { ...t }; // 24/12/2026: an edit from the app in between is not overwritten
        raceRow = (row) => { row.title = 'נוסח מהאפליקציה'; };
        const e1 = await go({ op: 'task_edit', ...AG, why: 'Michael fixed the wording', id: 't1', title: 'נוסח של העוזר למשימה' });
        check('task_edit: a text changed in between stays: nothing written, read again', !e1.json.ok && /changed meanwhile, read again/.test(e1.json.error) && t.title === 'נוסח מהאפליקציה' && t.notes === k.notes, e1.json);
        t.title = k.title; raceRow = (row) => { row.notes += ' | app'; };
        const e2 = await go({ op: 'task_edit', ...AG, why: 'Michael fixed the wording', id: 't1', title: 'נוסח של העוזר למשימה' });
        check('task_edit: a note saved in between stays', !e2.json.ok && t.notes === k.notes + ' | app' && t.title === k.title, e2.json);
        t.notes = k.notes; }
      x = await go({ op: 'task_edit', ...AG, why: 'Michael cleared the day', id: 't1', due: null });
      check('task_edit: null clears the day', x.json.ok && rows.tasks[0].due === null, x.json);
      const n0 = rows.tasks[0].notes;
      x = await go({ op: 'task_edit', ...AG, why: 'same again', id: 't1', title: 'לבדוק מטפים בכל המחלקות ולרשום' });
      check('task_edit: nothing differs = changed:false, no write, notes as they were', x.json.ok && x.json.changed === false && rows.tasks[0].notes === n0, x.json);
      x = await go({ op: 'task_edit', ...AG, why: 'wrong task', id: 't2', title: 'ניסיון לשנות סגורה' });
      check('task_edit: a closed task is not edited', !x.json.ok && /closed/.test(x.json.error) && rows.tasks[1].title === 'משימה שנסגרה כבר', x.json);
      x = await go({ op: 'task_edit', ...AG, why: 'wrong person', id: 't3', assignee: 'פלוני אלמוני' });
      check('task_edit: an owner who is no worker and no name used on a task = refused (the overdue message goes to him)', !x.json.ok && /assignee/.test(x.json.error) && rows.tasks[2].assignee === 'מחלקת אחזקה', x.json);
      x = await go({ op: 'task_edit', ...AG, why: 'a worker', id: 't3', assignee: 'דוד לוי' });
      check('task_edit: an owner who is a worker is accepted', x.json.ok && rows.tasks[2].assignee === 'דוד לוי', x.json);
      x = await go({ op: 'task_edit', ...AG, why: 'no such task', id: 'nope', title: 'שם חדש למשימה' });
      check('task_edit: a task that is not there = refused', !x.json.ok && /not found/.test(x.json.error), x.json);

      // a missing or wrong field, per op: 400 and no row
      const writes = () => rows.ctr.length + rows.near_miss.length + rows.ppe.length + rows.tr.length + JSON.stringify(rows.tasks);
      const bad = {
        ctr_add: [{ n: undefined }, { n: 'א' }, { n: 'ab' + String.fromCharCode(173) + 'c' }, { n: 'ab' + String.fromCodePoint(0xe0041) + 'c' }, { n: 'ab' + String.fromCharCode(0x2060) + 'c' }, { ph: 'abc' }, { e: '2000-01-01' }, { s: 'פעיל' }, { id: 'mine' }, { file_url: 'x' }],
        nm_add: [{ descr: undefined }, { descr: 'קצר' }, { d: inDays(3) }, { d: undefined }, { sev: 'נורא' }, { typ: 'x' }, { t: '25:00' }, { ncr_id: 'x' }, { s: 'סגור' }],
        ppe_add: [{ ty: undefined }, { ty: 'כובע' }, { w: undefined }, { d: undefined }, { e: TODAY }, { e: inDays(4000) }, { c: 'x' }, { file_url: 'x' }],
        tr_add: [{ w: undefined }, { n: undefined }, { d: undefined }, { d: inDays(2) }, { sc: '101' }, { sc: 'x' }, { c: 'x' }, { s: 'x' }, { sig: 'true' }],
        task_edit: [{ id: undefined }, { id: '../x' }, { assignee: undefined, due: undefined }, { title: 'קצר' }, { due: '2000-01-01' }, { due: inDays(400) }, { status: 'הושלם' }, { notes: 'x' }],
      };
      for (const op of Object.keys(bad)) {
        fresh();
        const base = op === 'task_edit' ? { ...BODIES.task_edit, id: 't1' } : BODIES[op];
        const w0 = writes();
        const all = bad[op].map((p) => { const b = { ...base, ...p }; Object.keys(b).forEach((k) => b[k] === undefined && delete b[k]); return b; });
        let okAll = true; const fails = [];
        for (const b of all) { const y = await call(b); if (y.status !== 400 || y.json.ok) { okAll = false; fails.push({ b, y: y.json }); } }
        check(op + ': a missing or wrong field, or an extra one (' + all.length + ' cases) = 400, nothing written', okAll && writes() === w0, fails);
      }

      // Michael's "בצע": no exception, for any of the five
      for (const op of Object.keys(BODIES)) {
        fresh();
        const w0 = writes();
        let y = await call({ ...BODIES[op], approved: undefined });
        const a = y.status === 400 && /approved/.test(y.json.error);
        y = await call({ ...BODIES[op], approved: 'כן, תעשה' });
        const b = y.status === 400 && /approved/.test(y.json.error);
        y = await call({ ...BODIES[op], approved: 'בצעתי' });
        const c = y.status === 400;
        ownerIn = [];
        y = await call(BODIES[op]);
        const d = y.status === 400 && /בצע/.test(y.json.error);
        ownerIn = [{ ts: new Date().toISOString(), text: 'אולי מחר', title: null, voice: null }];
        y = await call(BODIES[op]);
        const e = y.status === 400;
        ownerIn = [{ ts: new Date().toISOString(), text: 'בצע', title: null, voice: 'true' }];
        y = await call(BODIES[op]);
        const f = y.status === 400;
        check(op + ': without his words, with other words, with no "בצע" of his in owner_in, or only by voice = blocked, nothing written', a && b && c && d && e && f && writes() === w0, { a, b, c, d, e, f });
      }

      // the approval is THAT message: forwarded, a file, negated, a different text, a second write on the same message
      for (const op of Object.keys(BODIES)) {
        fresh();
        const w0 = writes();
        const blocked = async (rowExtra, approved) => { ownerIn = OK(rowExtra); const y = await call({ ...BODIES[op], approved }); return y.status === 400 && !y.json.ok; };
        const g = await blocked({ forwarded: 'true' }, 'בצע');
        const h2 = await blocked({ media_id: '123' }, 'בצע');
        const i2 = await blocked({ text: 'לא, בצע' }, 'לא, בצע');
        const j2 = await blocked({ text: 'בצע בדיקה של החשמל' }, 'בצע');
        const k2 = await blocked({ text: 'בצע' }, 'בצע, תודה');
        check(op + ': a forwarded message, a file, a negated one, a message that is not exactly `approved` = blocked, nothing written', g && h2 && i2 && j2 && k2 && writes() === w0, { g, h2, i2, j2, k2 });
      }
      {
        fresh();
        ownerIn = OK();
        const first = await call(BODIES.ctr_add);
        const second = await call({ ...BODIES.ctr_add, n: 'קבלן אחר לגמרי' });
        const third = await call({ ...BODIES.nm_add });
        check('one "בצע" = one write: the second and third write on the same message are refused, only the first row exists', first.json.ok && !second.json.ok && second.status === 400 && /no unused/.test(second.json.error) && !third.json.ok && rows.ctr.length === 1 && rows.near_miss.length === 0, { first: first.json, second: second.json, third: third.json });
        { // 24/12/2026: a "בצע" the fast lane used (a tap on a question of the server) opens no small write; an earlier unused one still does
          fresh();
          const T = Date.now(), at = (ms) => new Date(T - ms).toISOString(), pg = (ms) => at(ms).replace('Z', '+00:00');
          const row = (ms) => ({ ts: pg(ms), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null });
          state.small_ok_used = smallSpend(undefined, at(1000), true).value;
          ownerIn = [row(1000)];
          const w0 = writes(), sp = await call(BODIES.task_edit);
          check('a "בצע" the fast lane used: task_edit on the same message is refused, nothing written', sp.status === 400 && /no unused/.test(sp.json.error) && writes() === w0 && rows.tasks[0].assignee === 'מיכאל פרייליך', sp.json);
          ownerIn = [row(1000), row(60000)];
          const old = await call(BODIES.task_edit), twice = await call({ ...BODIES.task_edit, assignee: 'דוד כהן' });
          check('an earlier unused "בצע" still opens its one write (and only one) after the fast lane used a newer message', old.json.ok && rows.tasks[0].assignee === 'מחלקת אחזקה' && !twice.json.ok, { old: old.json, twice: twice.json });
          check('smallSpend: one message is used once, by the fast lane or by a small write; the plain ts of before is read; an unreadable value throws',
            smallSpend(state.small_ok_used, at(1000), true).write === false && smallSpend(at(1000), pg(1000), true).write === false && smallSpend(at(1000), at(2000), false).write === false
            && smallSpend(smallSpend(at(9000), at(1000), true).value, pg(1000), false).write === false && !!smallSpend(at(9000), at(1000), false).value && smallSpend('x', at(1), true).write === false
            && smallSpend('', undefined, true).write === false && (() => { try { smallSpend('{x', at(1), true); return false; } catch (e) { return true; } })());
          fresh();
        }
        const a2 = [await go({ ...BODIES.ctr_add, n: 'קבלן ראשון במקביל' }), await go({ ...BODIES.ctr_add, n: 'קבלן שני במקביל' })];
        ownerIn = OK(); // two calls at the same moment on ONE message: exactly one wins
        const par = await Promise.all([call({ ...BODIES.ctr_add, n: 'מקביל א' }), call({ ...BODIES.ctr_add, n: 'מקביל ב' })]);
        check('two writes at the same moment on one "בצע": exactly one is written', a2.every((y) => y.json.ok) && par.filter((y) => y.json.ok).length === 1 && rows.ctr.filter((r) => /^מקביל/.test(r.n)).length === 1, par.map((y) => y.json));
        // a refused write (a duplicate, a worker that is not there) does not burn the approval
        fresh();
        await go(BODIES.ctr_add);
        ownerIn = OK();
        const dup = await call(BODIES.ctr_add);
        const ok2 = await call({ ...BODIES.ctr_add, n: 'קבלן חדש אחרי כפילות' });
        check('a refused duplicate does not burn the "בצע": the same message still serves the next write', !dup.json.ok && ok2.json.ok && rows.ctr.length === 2, { dup: dup.json, ok2: ok2.json });
        fresh();
        const ph = await go({ op: 'task_edit', ...AG, why: 'a number in the owner column', id: 't3', assignee: '050-9999999 ספק חיצוני' });
        check('task_edit: a name used on a task that holds digits (a phone number) is not an owner', !ph.json.ok && /assignee/.test(ph.json.error) && rows.tasks[2].assignee === 'מחלקת אחזקה', ph.json);
      }
      check('pdfAgainGate (pure, 12/12/2026): a second PDF before Michael writes again is refused; a new message of his, no PDF, or a Word file passes', (() => {
        const S = [{ ts: '2026-12-12T12:25:00.000Z', text: 'summary 10.12.2026.pdf' }];
        return pdfAgainGate(S, '2026-12-12T12:24:00.000Z', ['a/final.pdf']) !== '' && pdfAgainGate(S, '', ['final.PDF']) !== ''
          && pdfAgainGate(S, '2026-12-12T12:30:00.000Z', ['final.pdf']) === '' && pdfAgainGate(S, '2026-12-12T12:24:00.000Z', ['form.docx']) === ''
          && pdfAgainGate([], '', ['final.pdf']) === '' && pdfAgainGate([{ ts: '2026-12-12T12:25:00.000Z', text: 'form.docx' }], '', ['final.pdf']) === '' && pdfAgainGate(null, '', null) === '';
      })());
      check('smallApproval (pure): needs the same words, a real owner message, not forwarded, not a file, not by voice, not negated; the newest wins', (() => {
        const R = (o) => ({ ts: '2026-12-11T10:00:00.000Z', text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...o });
        return smallApproval([R()], 'בצע') === '2026-12-11T10:00:00.000Z' && smallApproval([R({ text: null, title: 'בצע' })], 'בצע') !== '' && smallApproval([R({ ts: '2026-12-11T11:00:00.000Z' }), R()], ' בצע ') === '2026-12-11T11:00:00.000Z'
          && smallApproval([R({ forwarded: 'true' })], 'בצע') === '' && smallApproval([R({ media_id: 'x' })], 'בצע') === '' && smallApproval([R({ voice: 'true' })], 'בצע') === '' && smallApproval([R({ text: 'לא בצע' })], 'לא בצע') === '' && smallApproval([R({ text: 'אל תבצע' })], 'אל תבצע') === ''
          && smallApproval([R()], 'בצע בדיקה') === '' && smallApproval([], 'בצע') === '' && smallApproval([R()], '') === '' && smallApproval(null, 'בצע') === '';
      })());

      // the shape of the code: only the five tables, one POST or PATCH, never a delete, never ncr
      const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const a0 = src.indexOf("    // ctr_add, nm_add, ppe_add, tr_add, task_edit (11/12/2026)"), a1 = src.indexOf("    if (body.op === 'inc_add') {");
      const seg = src.slice(a0, a1);
      check('the five handlers: no DELETE, no DROP, no ncr, no schema call, and the owner check comes before every read or write', a0 > 0 && a1 > a0 && !/DELETE|DROP|TRUNCATE|\/rest\/v1\/ncr|\/rpc\/|ALTER/i.test(seg) && seg.indexOf('smallOwnerOk') < seg.indexOf("fetch(url + '/rest/v1/' + SA.table") && seg.indexOf('smallOwnerOk', seg.indexOf("body.op === 'task_edit'")) < seg.indexOf("/rest/v1/tasks?select=id,title"), seg.length);
    } finally { rows = {}; empMock = null; ownerIn = null; }
  }

  console.log('\n4f3d3. drl_add, wst_add, env_add: a drill, a waste row, a monitoring result from WhatsApp (25/12/2026, Michael: "בצע: תרגילי חירום, בצע: יומן פסולת, בצע: ניטור סביבתי")');
  {
    const M = await import('./_build/routine-db.mjs');
    const { REG_ADD_MAX, REG_ADD_KEY } = M;
    const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const inDays = (n) => new Date(Date.parse(TODAY + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    let seq = 9000; // every approval is a new message with a later ts: one בצע = one write
    const OK = (extra) => [{ ts: new Date(Date.now() + (++seq) * 1000).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }];
    const go = (b, extra) => { ownerIn = OK(extra); return call(b); };
    const AG = { agent: 'routine-wa-assistant', approved: 'בצע' };
    const ch = (c) => 'אב' + String.fromCharCode(c) + 'גד הה';
    // a fetch that fails where `hook` says so; everything else goes to the mock above
    const withFetch = async (hook, f) => { const real = globalThis.fetch; globalThis.fetch = async (u, o) => { const r = await hook(String(u), o || {}); return r || real(u, o); }; try { return await f(); } finally { globalThis.fetch = real; } };
    const REG = {
      drl_add: { table: 'drl', list: 'DRL_TYPES',
        body: { op: 'drl_add', ...AG, why: 'Michael ran a fire drill', ty: 'פינוי שריפה', d: inDays(-2), p: '42', dur: '25', sc: '85', n: 'הפינוי הושלם בזמן, נקודת הכינוס תקינה' },
        other: { ty: 'התרעות חירום' },
        expect: (r) => r.ty === 'פינוי שריפה' && r.d === inDays(-2) && r.p === 42 && r.dur === 25 && r.sc === 85 && /^הפינוי הושלם בזמן, נקודת הכינוס תקינה \| \d\d\/\d\d\/\d{4} Claude \(routine-wa-assistant\): שורה חדשה\. Michael ran a fire drill$/.test(r.n) && Object.keys(r).sort().join() === 'd,dur,id,n,p,sc,ty',
        min: { op: 'drl_add', ...AG, why: 'Michael ran a drill', ty: 'תרגיל פינוי כולל', d: TODAY },
        minExpect: (r) => Object.keys(r).sort().join() === 'd,id,n,ty' && /שורה חדשה/.test(r.n),
        bad: [{ p: '-1' }, { p: '2001' }, { p: '4.5' }, { p: 'x' }, { p: 42 }, { dur: '0' }, { dur: '1441' }, { sc: '101' }, { sc: 'x' }, { n: ch(0x202e) }, { n: ch(7) }, { n: 'x'.repeat(601) }, { s: 'x' }, { e: inDays(300) }, { file_url: 'x' }] },
      wst_add: { table: 'wst', list: 'WST_TYPES',
        body: { op: 'wst_add', ...AG, why: 'Michael sent a disposal certificate', d: inDays(-1), ty: 'פסולת מסוכנת', q: '1250.5', c: '13 02 05', h: 'מוביל לדוגמה', site: 'אתר קליטה לדוגמה', cert: 'T-48213', t: 'מיחזור שמן משומש' },
        other: { cert: 'T-48214' },
        expect: (r) => r.d === inDays(-1) && r.ty === 'פסולת מסוכנת' && r.q === 1250.5 && r.c === '13 02 05' && r.h === 'מוביל לדוגמה' && r.site === 'אתר קליטה לדוגמה' && r.cert === 'T-48213' && r.t === 'מיחזור שמן משומש' && Object.keys(r).sort().join() === 'c,cert,d,h,id,q,site,t,ty',
        min: { op: 'wst_add', ...AG, why: 'Michael sent a pickup', d: TODAY, ty: 'שמן' },
        minExpect: (r) => Object.keys(r).sort().join() === 'd,id,ty',
        bad: [{ q: '0' }, { q: '-5' }, { q: '1.234' }, { q: '12345678' }, { q: 'x' }, { q: 5 }, { c: 'x'.repeat(41) }, { h: ch(0x200f) }, { site: ch(0x2066) }, { cert: ch(0) }, { cert: 'x'.repeat(41) }, { t: 'x'.repeat(301) }, { file_url: 'https://evil.example/x.pdf' }, { s: 'x' }, { n: 'x' }] },
      env_add: { table: 'env', list: 'ENV_TYPES',
        body: { op: 'env_add', ...AG, why: 'Michael sent the lab report', d: inDays(-3), ty: 'דיגום שפכים חודשי', me: 'COD', r: '640', u: 'mg/l', lim: '2000', s: 'תקין' },
        other: { me: 'TSS' },
        expect: (r) => r.d === inDays(-3) && r.ty === 'דיגום שפכים חודשי' && r.me === 'COD' && r.r === '640' && r.u === 'mg/l' && r.lim === '2000' && r.s === 'תקין' && Object.keys(r).sort().join() === 'd,id,lim,me,r,s,ty,u',
        min: { op: 'env_add', ...AG, why: 'Michael sent the stack report', d: TODAY, ty: 'בדיקת פליטות בארובות', s: 'דורש בדיקה' },
        minExpect: (r) => Object.keys(r).sort().join() === 'd,id,s,ty',
        bad: [{ s: undefined }, { s: 'מצוין' }, { me: ch(0x202a) }, { me: 'x'.repeat(101) }, { r: ch(0x1b) }, { r: 'x'.repeat(41) }, { u: 'x'.repeat(21) }, { lim: 'x'.repeat(41) }, { lim: 12 }, { n: 'x' }, { notes: 'x' }, { file_url: 'x' }] },
    };
    const ONLY = process.env.REG_ONLY ? process.env.REG_ONLY.split(',') : Object.keys(REG);
    const count = () => (rows.drl || []).length + (rows.wst || []).length + (rows.env || []).length;
    const fresh = () => { rows = { drl: [], wst: [], env: [] }; ownerIn = OK(); delete state.small_ok_used; delete state[REG_ADD_KEY]; };
    try {
      for (const op of Object.keys(REG).filter((o) => ONLY.indexOf(o) >= 0)) {
        const S = REG[op], T = S.table;
        // the row
        fresh();
        let x = await go(S.body);
        let r = rows[T][0] || {};
        check(op + ': one new row with the fields as given and nothing else, a 12 hex id, the answer names the table', x.json.ok && rows[T].length === 1 && count() === 1 && /^[0-9a-f]{12}$/.test(r.id) && x.json.table === T && x.json.id === r.id && S.expect(r), { x: x.json, r });
        check(op + ': the day count went up by one', state[REG_ADD_KEY] === TODAY + ':1', state[REG_ADD_KEY]);
        x = await go(S.body);
        check(op + ': the same row again = refused, nothing written', !x.json.ok && /already there/.test(x.json.error) && rows[T].length === 1, x.json);
        ownerIn = OK();
        const dup = await call(S.body), ok2 = await call({ ...S.body, ...S.other });
        check(op + ': a refused duplicate does not burn the "בצע": the same message still serves the next row', !dup.json.ok && ok2.json.ok && rows[T].length === 2, { dup: dup.json, ok2: ok2.json });
        fresh();
        x = await go(S.min);
        check(op + ': only the required fields = a row with only them (an empty field is left out, never "")', x.json.ok && rows[T].length === 1 && S.minExpect(rows[T][0]) && !Object.values(rows[T][0]).some((v) => v === ''), { x: x.json, r: rows[T][0] });
        check(op + ': every type of the app\'s form is accepted, by its exact text', Array.isArray(M[S.list]) && M[S.list].length >= 5 && M[S.list].indexOf(S.body.ty) >= 0);

        // a missing or wrong field, an extra one: 400 and no row
        fresh();
        const common = [{ d: undefined }, { d: '' }, { d: null }, { d: '2026-02-30' }, { d: '25/12/2026' }, { d: inDays(1) }, { d: '1999-12-31' }, { ty: undefined }, { ty: 'סוג שאינו בטופס' }, { ty: S.body.ty + String.fromCharCode(0x200f) },
          { id: 'mine' }, { created_at: '2020-01-01' }, { table: 'ncr' }, { why: undefined }, { why: 'אב' + String.fromCharCode(0x202e) + 'גד הה וו' }, { agent: 'x y' }];
        const all = common.concat(S.bad).map((p) => { const b = { ...S.body, ...p }; Object.keys(b).forEach((k) => b[k] === undefined && delete b[k]); return b; });
        const fails = [];
        for (const b of all) { ownerIn = OK(); const y = await call(b); if (y.status !== 400 || y.json.ok) fails.push({ b, y: y.json }); }
        check(op + ': a missing or wrong field, a day that does not exist or is ahead, direction or control characters, an extra field (' + all.length + ' cases) = 400, nothing written', !fails.length && count() === 0, fails);

        // Michael's "בצע": that message, his, typed, not forwarded, not negated, once
        fresh();
        const st400 = async (rowsIn, approved) => { ownerIn = rowsIn; const b = { ...S.body, approved }; if (approved === undefined) delete b.approved; const y = await call(b); return y.status === 400 && !y.json.ok; };
        const G = {
          noWords: await st400(OK(), undefined), otherWords: await st400(OK(), 'כן, תעשה'), notAWord: await st400(OK({ text: 'בצעתי' }), 'בצעתי'),
          noMessage: await st400([], 'בצע'), otherMessage: await st400(OK({ text: 'אולי מחר' }), 'בצע'), voice: await st400(OK({ voice: 'true' }), 'בצע'),
          forwarded: await st400(OK({ forwarded: 'true' }), 'בצע'), file: await st400(OK({ media_id: '123' }), 'בצע'), negated: await st400(OK({ text: 'לא, בצע' }), 'לא, בצע'),
          longer: await st400(OK({ text: 'בצע בדיקה של החשמל' }), 'בצע'), notExact: await st400(OK(), 'בצע, תודה'),
          old: await st400([{ ...OK()[0], ts: 'not a time' }], 'בצע'),
        };
        check(op + ': without his words, other words, no message of his, another message, voice, forwarded, a file, negated, not exactly `approved` = 400, nothing written', Object.values(G).every(Boolean) && count() === 0, G);
        fresh();
        ownerIn = OK();
        const first = await call(S.body), second = await call({ ...S.body, ...S.other });
        check(op + ': one "בצע" = one row: a second row on the same message is refused', first.json.ok && second.status === 400 && /no unused/.test(second.json.error) && rows[T].length === 1, { first: first.json, second: second.json });
        fresh();
        ownerIn = OK();
        const par = await Promise.all([call(S.body), call({ ...S.body, ...S.other })]);
        check(op + ': two calls at the same moment on one "בצע": exactly one row', par.filter((y) => y.json.ok).length === 1 && rows[T].length === 1, par.map((y) => y.json));

        // fails closed: when the approval cannot be read or used, or the write fails, there is no row and no ok
        const closed = {};
        const tryFail = async (name, hook) => { fresh(); const y = await withFetch(hook, () => call(S.body)); closed[name] = !y.json.ok && count() === 0; return y; };
        const res = (status, body) => new Response(body === undefined ? '{}' : body, { status });
        let y = await tryFail('ownerIn500', (u) => (/notifications_log/.test(u) ? res(500) : null));
        closed.ownerIn500is400 = y.status === 400;
        await tryFail('ownerInThrows', (u) => { if (/notifications_log/.test(u)) throw new Error('down'); return null; });
        await tryFail('ownerInNotAList', (u) => (/notifications_log/.test(u) ? res(200, '{"message":"x"}') : null));
        await tryFail('stateRead500', (u, o) => (/server_state/.test(u) && (o.method || 'GET') === 'GET' ? res(500) : null));
        await tryFail('stateWrite500', (u, o) => (/server_state/.test(u) && (o.method || 'GET') !== 'GET' ? res(500) : null));
        await tryFail('stateThrows', (u) => { if (/server_state/.test(u)) throw new Error('down'); return null; });
        await tryFail('usedKeyUnreadable', (u, o) => (/server_state/.test(u) && /small_ok_used/.test(u) && (o.method || 'GET') === 'GET' ? res(200, JSON.stringify([{ key: 'small_ok_used', value: '{broken', updated_at: 'v0' }])) : null));
        await tryFail('dupRead500', (u, o) => (new RegExp('/rest/v1/' + T + '\\?select=id').test(u) && (o.method || 'GET') === 'GET' ? res(500) : null));
        await tryFail('dupReadNotAList', (u, o) => (new RegExp('/rest/v1/' + T + '\\?select=id').test(u) && (o.method || 'GET') === 'GET' ? res(200, '{}') : null));
        y = await tryFail('write500', (u, o) => (u.endsWith('/rest/v1/' + T) && o.method === 'POST' ? res(500, 'boom') : null));
        closed.write500says = /write 500/.test(y.json.error || '');
        // a call that throws (a timeout) is caught at the end of onRequest: ok:false with the error, never a row
        const thrown = async (name, hook) => { fresh(); let y2 = null; try { y2 = await withFetch(hook, () => call(S.body)); } catch (e) { y2 = { status: 500, json: { ok: false } }; } closed[name] = !y2.json.ok && count() === 0; };
        await thrown('dupReadThrows', (u, o) => { if (new RegExp('/rest/v1/' + T + '\\?select=id').test(u)) throw new Error('timeout'); return null; });
        await thrown('writeThrows', (u, o) => { if (u.endsWith('/rest/v1/' + T) && o.method === 'POST') throw new Error('timeout'); return null; });
        await tryFail('writeNoRow', (u, o) => (u.endsWith('/rest/v1/' + T) && o.method === 'POST' ? res(201, '[]') : null));
        check(op + ': fails closed: owner_in not readable, server_state not readable or not writable, the duplicate read failing, the insert failing = no ok and no row', Object.values(closed).every(Boolean), closed);

        // the day limit, counted for the three ops together
        fresh();
        state[REG_ADD_KEY] = TODAY + ':' + REG_ADD_MAX;
        ownerIn = OK();
        const cap = await call(S.body);
        state[REG_ADD_KEY] = TODAY + ':' + (REG_ADD_MAX - 1);
        const last = await call(S.body);
        state[REG_ADD_KEY] = inDays(-1) + ':' + REG_ADD_MAX;
        const next = await go({ ...S.body, ...S.other });
        check(op + ': at most ' + REG_ADD_MAX + ' rows a day: the one over is refused and does not burn the "בצע", the last one under passes, a new day starts from one', REG_ADD_MAX >= 5 && REG_ADD_MAX <= 50 && !cap.json.ok && /a day/.test(cap.json.error) && last.json.ok && next.json.ok && rows[T].length === 2 && state[REG_ADD_KEY] === TODAY + ':1', { cap: cap.json, last: last.json, next: next.json, n: state[REG_ADD_KEY] });

        // security review 25/12/2026
        { // only the day count cannot be saved (its read works, the approval is read and used): no row, no ok
          const isCount = (u, o) => /server_state/.test(u) && (o.method || 'GET') !== 'GET' && (u.indexOf(REG_ADD_KEY) >= 0 || String(o.body || '').indexOf(REG_ADD_KEY) >= 0);
          const one = async (hook, pre) => { fresh(); if (pre) state[REG_ADD_KEY] = pre; let y3; try { y3 = await withFetch(hook, () => call(S.body)); } catch (e) { y3 = { json: { ok: false, error: 'thrown' } }; } return { ok: !y3.json.ok && count() === 0, used: !!state.small_ok_used, err: y3.json.error }; };
          const c1 = await one((u, o) => (isCount(u, o) ? res(500) : null));
          const c2 = await one((u, o) => (isCount(u, o) ? res(500) : null), TODAY + ':3');
          const c3 = await one((u, o) => { if (isCount(u, o)) throw new Error('down'); return null; }, TODAY + ':3');
          const c4 = await one((u, o) => (isCount(u, o) ? res(200, '[]') : null), TODAY + ':3'); // every save loses the race
          check(op + ': only the day count cannot be saved (500 on a first save, 500, a throw, a lost race on a later one): no row and no ok, and the answer says the approval was used', [c1, c2, c3, c4].every((c) => c.ok && c.used) && /day count was not saved/.test(c1.err || '') && /day count was not saved/.test(c4.err || ''), [c1, c2, c3, c4]);
        }
        { // the count goes up only for a row that used the "בצע": 8 calls at once on one message = one row and a count of one
          fresh();
          ownerIn = OK();
          const many = await Promise.all(Array.from({ length: 8 }, (_, i) => call(i % 2 ? { ...S.body, ...S.other } : S.body)));
          check(op + ': 8 calls at once on one "בצע": one row, and the day count is one (not 8)', many.filter((y3) => y3.json.ok).length === 1 && rows[T].length === 1 && state[REG_ADD_KEY] === TODAY + ':1', { ok: many.filter((y3) => y3.json.ok).length, n: state[REG_ADD_KEY] });
          fresh();
          state[REG_ADD_KEY] = TODAY + ':' + (REG_ADD_MAX - 1);
          const a1 = OK()[0], a2 = OK()[0];
          ownerIn = [a2, a1]; // two unused approvals, two calls at once, one place left
          const two = await Promise.all([call(S.body), call({ ...S.body, ...S.other })]);
          check(op + ': one place left in the day and two approvals at once: one row, the count stops at the limit', two.filter((y3) => y3.json.ok).length === 1 && rows[T].length === 1 && state[REG_ADD_KEY] === TODAY + ':' + REG_ADD_MAX, { two: two.map((y3) => y3.json), n: state[REG_ADD_KEY] });
          fresh();
          const refused = await go({ ...S.body, why: undefined });
          const dupFirst = await go(S.body), dupAgain = await go(S.body);
          check(op + ': a refused call (a missing field, a duplicate) is not counted', refused.status === 400 && dupFirst.json.ok && !dupAgain.json.ok && state[REG_ADD_KEY] === TODAY + ':1', state[REG_ADD_KEY]);
        }
        { // hidden characters added on 25/12/2026: refused in a text field of the row and in why; ordinary text with the same neighbours passes
          const HID = [0x80, 0x85, 0x9f, 0x34f, 0x600, 0x605, 0x206a, 0x206f, 0x3164, 0xfe00, 0xfe0f];
          const fld = { drl_add: 'n', wst_add: 't', env_add: 'me' }[op];
          const badH = [];
          for (const c of HID) for (const k of [fld, 'why']) { fresh(); const y3 = await call({ ...S.body, [k]: ch(c) + ' וו זז' }); if (y3.status !== 400 || y3.json.ok || count() !== 0) badH.push(c.toString(16) + ':' + k); }
          const okH = [];
          for (const c of [0xa0, 0xb0, 0xb5, 0x5b0, 0x2013, 0x20aa, 0x2103]) { fresh(); const y3 = await call({ ...S.body, [fld]: ch(c) + ' וו זז' }); if (!y3.json.ok) okH.push(c.toString(16)); }
          check(op + ': pairs: C1 controls, the grapheme joiner, Arabic number signs, deprecated format characters, the Hangul filler and variation selectors are refused (400, no row); a degree sign, micro, a point of nikud, a dash, the shekel sign pass', !badH.length && !okH.length, { badH, okH });
        }
        if (op === 'wst_add') { // one certificate with two kinds of waste = two rows; the same certificate and type again = refused
          fresh();
          const w1 = await go(S.body), w2 = await go({ ...S.body, ty: 'שמן' }), w3 = await go({ ...S.body, d: inDays(-5) }), w4 = await go({ ...S.body, ty: 'שמן', q: '3' });
          check('wst_add: the same certificate with another type of waste is a new row; the same certificate and type is refused, on any day', w1.json.ok && w2.json.ok && !w3.json.ok && /already there/.test(w3.json.error) && !w4.json.ok && rows.wst.length === 2 && state[REG_ADD_KEY] === TODAY + ':2', [w1.json, w2.json, w3.json, w4.json]);
        }
      }
      // the shape of the code: an insert only, into the table of the op
      const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const a0 = src.indexOf("    // ctr_add, nm_add, ppe_add, tr_add, task_edit (11/12/2026)"), a1 = src.indexOf("    if (body.op === 'task_edit') {");
      const seg = src.slice(a0, a1);
      const tab = (op) => (new RegExp(op + ": \\{ table: '([a-z_]+)'").exec(seg) || [])[1];
      check('the handler of the new ops: one POST, no PATCH, no DELETE, no ncr, no schema call; the approval is looked up before any read and used right before the insert',
        a0 > 0 && a1 > a0 && !/PATCH|DELETE|DROP|TRUNCATE|\/rest\/v1\/ncr|\/rpc\/|ALTER/i.test(seg) && seg.split("method: 'POST'").length === 2
        && seg.indexOf('smallOwnerOk') < seg.indexOf("fetch(url + '/rest/v1/'") && seg.indexOf('smallOwnerUse') > seg.indexOf('SA.dup(c.row)') && seg.indexOf('smallOwnerUse') < seg.indexOf("method: 'POST'")
        && ONLY.every((op) => tab(op) === REG[op].table), { len: seg.length, tabs: ONLY.map(tab) });
      check('the day count is a key the state-keys test knows (STATE_READ)', typeof REG_ADD_KEY === 'string' && STATE_READ.indexOf(REG_ADD_KEY) >= 0, REG_ADD_KEY);
      if (ONLY.indexOf('env_add') >= 0) { // gap 12: what the ops write is what the weekly mail computes the next due day from (REC_SRC, ENV_DUTIES in weekly-digest.js)
        const WD = await import('./_build/weekly-digest.mjs');
        fresh();
        for (const [ty] of WD.ENV_DUTIES) await go({ op: 'env_add', ...AG, why: 'Michael sent the lab report', d: '2026-03-15', ty, s: 'תקין' });
        await go({ op: 'env_add', ...AG, why: 'Michael sent an older report', d: '2026-01-10', ty: 'דיגום שפכים חודשי', s: 'תקין' });
        await go({ op: 'drl_add', ...AG, why: 'Michael ran a fire drill', ty: 'פינוי שריפה', d: '2026-03-15' });
        const rec = WD.recurringOf({ env: rows.env, drl: rows.drl });
        const of = (label) => ((rec.find((x) => x[0] === label) || [])[3] || []).map((x) => x.name + '=' + x.e).join(';');
        check('env_add: every duty the weekly mail follows is a type the op accepts, and the rows it writes give the mail the next day (stacks: end of next year; wastewater: 12 months and 1 month after the last)',
          WD.ENV_DUTIES.length === 3 && WD.ENV_DUTIES.every(([ty]) => M.ENV_TYPES.indexOf(ty) >= 0) && rows.env.length === 4
          && of('ניטור סביבתי') === 'בדיקת פליטות בארובות=2027-12-31;דיגום שפכים שנתי=2027-03-15;דיגום שפכים חודשי=2026-04-15', of('ניטור סביבתי'));
        check('drl_add: the row gives the weekly mail the next drill of that type, 12 months later', of('תרגיל חירום') === 'פינוי שריפה=2027-03-15', of('תרגיל חירום'));
        const src2 = WD.REC_SRC.filter((x) => x[1] === 'env' || x[1] === 'drl').map((x) => x[1] + ':' + x[2]).join(' ');
        check('the weekly mail reads only columns the ops write (id, ty, d)', src2 === 'drl:id,ty,d env:id,ty,d', src2);
      }
    } finally { rows = {}; ownerIn = null; delete state.small_ok_used; delete state[REG_ADD_KEY]; }
  }

  console.log('\n4f3d4. leg_eval: a compliance evaluation of one law from WhatsApp (25/12/2026, gap 9; Michael: "בצע: שניהם עכשיו")');
  {
    const M = await import('./_build/routine-db.mjs');
    const { REG_ADD_MAX, REG_ADD_KEY, LEG_C, LEG_C_NEED, legEvalCheck } = M;
    const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    let seq = 12000;
    const OK = (extra) => [{ ts: new Date(Date.now() + (++seq) * 1000).toISOString(), text: 'בצע', title: null, voice: null, forwarded: null, media_id: null, ...(extra || {}) }];
    const go = (b, extra) => { ownerIn = OK(extra); return call(b); };
    const EV = docsFilePrefix() + '03_legal/height/report 2026.pdf', EV2 = docsFilePrefix() + '03_legal/height/report 2027.pdf', DIR = docsFilePrefix() + '03_legal/height';
    const NONE = 'טרם הוערך', YES = 'מציית', PART = 'חלקית', NO = 'אינו מציית', NA = 'לא רלוונטי';
    const A = { op: 'leg_eval', agent: 'routine-wa-assistant', approved: 'בצע', why: 'Michael: the height regulations, compliant', id: 'leg-1', c: YES, file_url: EV };
    const keepGraph = graph;
    let graphCalls = 0;
    const base = () => [
      { id: 'leg-1', s: 'תקנות עבודה בגובה', a: 'בטיחות בעבודה', c: NONE, c_date: null, c_by: null, c_evidence_url: null, summary: 'keep me', last_review: '2026-10-07', src_url: 'https://www.nevo.co.il/x' },
      { id: 'leg-2', s: 'חוק החשמל', c: YES, c_date: '2025-11-01', c_by: 'old-user', c_evidence_url: 'https://app.example/storage/leg-old.pdf', summary: 'other' },
    ];
    const fresh = () => { rows = { leg: base() }; ownerIn = OK(); delete state.small_ok_used; delete state[REG_ADD_KEY]; calls = []; graphCalls = 0; };
    const legW = () => calls.filter((c) => /\/rest\/v1\/leg\?/.test(c.url) && c.method === 'PATCH');
    const snap = () => JSON.stringify(rows.leg);
    try {
      graph = async (u) => { graphCalls++; const d = decodeURIComponent(String(u)); return /report 202[67]\.pdf\?select=id,file$/.test(d) ? new Response(JSON.stringify({ id: 'F1', file: {} }), { status: 200 }) : /height\?select=id,file$/.test(d) ? new Response(JSON.stringify({ id: 'D1', folder: {} }), { status: 200 }) : new Response('{}', { status: 404 }); };
      check('the four determinations of the app\'s form, word for word; "not yet evaluated" is not one of them; compliant and partly need evidence', LEG_C.join() === [YES, PART, NO, NA].join() && LEG_C.indexOf(NONE) < 0 && LEG_C_NEED.join() === [YES, PART].join() && /<option>&#1502;&#1510;&#1497;&#1497;&#1514;<\/option><option>&#1495;&#1500;&#1511;&#1497;&#1514;<\/option><option>&#1488;&#1497;&#1504;&#1493; &#1502;&#1510;&#1497;&#1497;&#1514;<\/option><option>&#1500;&#1488; &#1512;&#1500;&#1493;&#1493;&#1504;&#1496;&#1497;<\/option>/.test(fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8')), LEG_C);
      // the write
      fresh();
      const s0 = snap();
      let x = await call(A);
      let r = rows.leg[0];
      check('his "בצע": the determination, today, who and the evidence are written on that law only, nothing else on the row changes', x.json.ok && x.json.changed === true && x.json.id === 'leg-1' && x.json.table === 'leg' && r.c === YES && r.c_date === TODAY && r.c_by === SITE.owner + ' (דרך העוזר)' && r.c_evidence_url === EV
        && JSON.stringify([{ ...r, c: NONE, c_date: null, c_by: null, c_evidence_url: null }, rows.leg[1]]) === s0, { x: x.json, r });
      check('ONE write, by id, that holds only while the four fields are as read', legW().length === 1 && /\/leg\?id=eq\.leg-1&c=eq\.[^&]+&c_date=is\.null&c_by=is\.null&c_evidence_url=is\.null$/.test(legW()[0].url) && legW()[0].body === JSON.stringify({ c: YES, c_date: TODAY, c_by: SITE.owner + ' (דרך העוזר)', c_evidence_url: EV }), legW());
      check('the answer carries what was there before (the Claude Log keeps it: the row has no notes column)', x.json.was && x.json.was.c === NONE && x.json.was.c_date === null && x.json.law === 'תקנות עבודה בגובה', x.json);
      check('the day count went up by one (the same count as the registers)', state[REG_ADD_KEY] === TODAY + ':1', state[REG_ADD_KEY]);
      check('the evidence was looked up on the drive, once, as a file', graphCalls === 1, graphCalls);
      x = await call({ ...A, id: 'leg-2', c: NO, file_url: undefined });
      check('the same "בצע" again on another law: refused, one "בצע" = one write', x.status === 400 && !x.json.ok && legW().length === 1 && rows.leg[1].c === YES, x.json);
      x = await go(A);
      check('the same determination, day and evidence again: ok, changed false, nothing written and the "בצע" is not used', x.json.ok && x.json.changed === false && legW().length === 1 && state[REG_ADD_KEY] === TODAY + ':1', x.json);
      const again = await call({ ...A, id: 'leg-2', c: NO, file_url: undefined });
      check('...so the same message still serves the next law', again.json.ok && rows.leg[1].c === NO, again.json);
      // a year later: the same determination is stamped again (as the app's "still holds" button), the evidence in the row stays
      fresh();
      x = await call({ ...A, id: 'leg-2', file_url: undefined });
      r = rows.leg[1];
      check('the same determination on an older day = stamped today, and the evidence already on the row is kept', x.json.ok && x.json.changed && r.c === YES && r.c_date === TODAY && r.c_evidence_url === 'https://app.example/storage/leg-old.pdf' && x.json.was.c_date === '2025-11-01' && x.json.was.c_by === 'old-user' && !('c_evidence_url' in JSON.parse(legW()[0].body)), { x: x.json, r });
      fresh();
      x = await call({ ...A, id: 'leg-2', file_url: EV2 });
      check('new evidence replaces the old link, and the answer says there was one', x.json.ok && rows.leg[1].c_evidence_url === EV2 && x.json.was.evidence === true, x.json);
      // evidence
      for (const c of [YES, PART]) {
        fresh();
        x = await call({ ...A, c, file_url: undefined });
        check('"' + c + '" with no evidence on the row and none given: refused, nothing written, the "בצע" is not used', !x.json.ok && /evidence/.test(x.json.error) && snap() === s0 && !state.small_ok_used && !state[REG_ADD_KEY], x.json);
      }
      for (const c of [NO, NA]) {
        fresh();
        x = await call({ ...A, c, file_url: undefined });
        check('"' + c + '" needs no evidence: written, no link', x.json.ok && rows.leg[0].c === c && rows.leg[0].c_evidence_url === null && graphCalls === 0, x.json);
      }
      fresh();
      x = await call({ ...A, file_url: docsFilePrefix() + '03_legal/height/missing.pdf' });
      check('evidence that is not on the drive: refused, nothing written, the "בצע" is not used', !x.json.ok && /file_url: no such file/.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      fresh();
      x = await call({ ...A, file_url: DIR });
      check('a folder is not evidence: refused', !x.json.ok && /file_url: no such file/.test(x.json.error) && snap() === s0, x.json);
      // the pure check
      const bad = [{ c: NONE }, { c: 'עומד' }, { c: '' }, { c: undefined }, { c: [YES] }, { id: undefined }, { id: 'a b' }, { id: 'x'.repeat(81) }, { id: ['leg-1'] }, { file_url: 'https://evil.example/x.pdf' }, { file_url: SITE.odFileUrl + 'Documents/other/x.pdf' }, { file_url: EV + '/../../x' }, { file_url: EV + String.fromCharCode(0x202e) }, { file_url: 'x'.repeat(601) },
        { c_date: '2020-01-01' }, { c_by: 'someone' }, { c_evidence_url: EV }, { s: 'renamed' }, { summary: 'x' }, { last_review: TODAY }, { table: 'ncr' }, { why: 'x' }, { why: 'אב' + String.fromCharCode(0x202e) + 'גד הה' }, { approved: 'לא' }, { approved: 'x'.repeat(301) }, { agent: 'Bad Agent' }];
      let nBad = 0;
      for (const b of bad) { fresh(); const y = await call({ ...A, ...b }); if (y.status === 400 && !y.json.ok && snap() === s0 && !state.small_ok_used && !calls.some((c) => /\/rest\/v1\/leg/.test(c.url))) nBad++; else console.log('  ✗ DBG not refused: ' + JSON.stringify(b).slice(0, 80) + ' ' + JSON.stringify(y.json).slice(0, 120)); }
      check('a value outside the form\'s list, "not yet evaluated", a bad id, a link outside the safety folder, a field that is not in the list (the date, who, another column): 400 before any read (' + nBad + '/' + bad.length + ')', nBad === bad.length);
      check('the id: three ids of the register pass, a space, a slash and a quote do not', ['leg-1', 'leg-nevo-61', 'a1B2.c_3'].every((id) => legEvalCheck({ ...A, id }).id === id) && ['leg 1', 'leg/1', "leg'1"].every((id) => legEvalCheck({ ...A, id }).error === 'bad id'));
      check('the evidence link: three paths under the safety folder pass (a file, a Hebrew name, a deep folder); another site, another folder of the drive and a path that climbs out do not', [EV, docsFilePrefix() + '03_legal/' + encodeURIComponent('אישור כיול') + '.pdf', docsFilePrefix() + 'a/b/c/d/e.docx'].every((f) => legEvalCheck({ ...A, file_url: f }).file === f) && ['https://evil.example/x.pdf', SITE.odFileUrl + 'Documents/other/x.pdf', EV + '/../../x'].every((f) => /^file_url/.test(legEvalCheck({ ...A, file_url: f }).error || '')));
      check('legEvalCheck is pure: the fields only', legEvalCheck({ ...A }).id === 'leg-1' && legEvalCheck({ ...A }).c === YES && legEvalCheck({ ...A }).file === EV && legEvalCheck({ ...A, file_url: null }).file === '' && !!legEvalCheck({ ...A, c: NONE }).error);
      // the gate
      fresh(); ownerIn = [];
      x = await call(A);
      check('no "בצע" of Michael: 400, nothing read or written', x.status === 400 && !x.json.ok && snap() === s0 && !calls.some((c) => /\/rest\/v1\/leg/.test(c.url)) && graphCalls === 0, x.json);
      for (const [name, extra] of [['a voice message', { voice: 'true' }], ['a forwarded message', { forwarded: 'true' }], ['a message with a file', { media_id: 'm1' }], ['"לא, בצע"', { text: 'לא, בצע' }]]) {
        fresh(); ownerIn = OK(extra);
        x = await call({ ...A, approved: extra.text || 'בצע' });
        check(name + ' is not an approval: 400, nothing written', x.status === 400 && snap() === s0, x.json);
      }
      fresh();
      x = await call({ ...A, id: 'leg-9' });
      check('a law that is not in the register: refused, nothing written, the "בצע" is not used', !x.json.ok && /no such law/.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      // the read that fails is not "no such law"
      fresh();
      const real = globalThis.fetch;
      globalThis.fetch = async (u, o) => (/\/rest\/v1\/leg\?select=/.test(String(u)) ? new Response('{"message":"x"}', { status: 500 }) : real(u, o));
      try { x = await call(A); } finally { globalThis.fetch = real; }
      check('the register could not be read: "read 500", never "no such law", nothing written, the "בצע" is not used', !x.json.ok && /^read 500/.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      fresh();
      globalThis.fetch = async (u, o) => (/\/rest\/v1\/leg\?select=/.test(String(u)) ? new Response('{"message":"not a list"}', { status: 200 }) : real(u, o));
      try { x = await call(A); } finally { globalThis.fetch = real; }
      check('an answer that is not a list is a failed read too', !x.json.ok && /^read /.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      // changed meanwhile
      fresh();
      raceRow = (rr) => { rr.c = NO; rr.c_date = '2026-12-01'; };
      x = await call(A);
      check('the law was evaluated in the app between the read and the write: nothing is overwritten', !x.json.ok && /changed meanwhile/.test(x.json.error) && rows.leg[0].c === NO && rows.leg[0].c_date === '2026-12-01' && rows.leg[0].c_evidence_url === null, x.json);
      raceRow = null;
      // the day limit
      fresh(); state[REG_ADD_KEY] = TODAY + ':' + REG_ADD_MAX;
      x = await call(A);
      const full = !x.json.ok && /max \d+/.test(x.json.error) && snap() === s0 && !state.small_ok_used;
      state[REG_ADD_KEY] = TODAY + ':' + (REG_ADD_MAX - 1);
      x = await call(A);
      check('the day limit (with the registers): a full day is refused and does not use the "בצע", the last place passes', full && x.json.ok && state[REG_ADD_KEY] === TODAY + ':' + REG_ADD_MAX, [full, x.json]);
      fresh();
      const many = await Promise.all(Array.from({ length: 8 }, () => call(A)));
      check('8 calls at once on one "בצע": one write, the day count is one', many.filter((y) => y.json.ok && y.json.changed).length === 1 && legW().length === 1 && state[REG_ADD_KEY] === TODAY + ':1', many.map((y) => y.json.error || 'ok'));
      fresh();
      globalThis.fetch = async (u, o) => (/server_state/.test(String(u)) && (o.method || 'GET') !== 'GET' && (String(u).indexOf(REG_ADD_KEY) >= 0 || String(o.body || '').indexOf(REG_ADD_KEY) >= 0) ? new Response('{}', { status: 500 }) : real(u, o));
      try { x = await call(A); } finally { globalThis.fetch = real; }
      check('the day count could not be saved: nothing written, and the answer says the "בצע" was used', !x.json.ok && /day count was not saved/.test(x.json.error) && snap() === s0, x.json);
      // security review 25/12/2026 (confirmed 1): evidence already on the row counts only when it stood behind a positive determination
      {
        const OLD = 'https://app.example/storage/leg-old.pdf';
        const withRow = (r) => { fresh(); rows.leg.push({ id: 'leg-3', s: 'חוק לדוגמה', summary: 'x', ...r }); };
        for (const [name, r] of [['of a law found not compliant', { c: NO, c_date: '2025-11-01', c_by: 'u', c_evidence_url: OLD }], ['of a law not yet evaluated', { c: NONE, c_date: null, c_by: null, c_evidence_url: OLD }], ['of a law found not relevant', { c: NA, c_date: '2025-11-01', c_by: 'u', c_evidence_url: OLD }], ['that is one space', { c: YES, c_date: '2025-11-01', c_by: 'u', c_evidence_url: ' ' }]]) {
          withRow(r); const before = snap();
          const y = await call({ ...A, id: 'leg-3', file_url: undefined });
          check('review 1: old evidence ' + name + ' does not serve "compliant": refused, nothing written, the "בצע" is not used', !y.json.ok && /evidence required/.test(y.json.error) && snap() === before && !state.small_ok_used, y.json);
        }
        withRow({ c: PART, c_date: '2025-11-01', c_by: 'u', c_evidence_url: OLD });
        let y = await call({ ...A, id: 'leg-3', file_url: undefined });
        check('review 1: old evidence of a law found partly compliant serves "compliant", and the answer says it was kept and not looked at again', y.json.ok && y.json.changed && y.json.evidence_kept === true && rows.leg[2].c_evidence_url === OLD && graphCalls === 0, y.json);
        withRow({ c: PART, c_date: '2025-11-01', c_by: 'u', c_evidence_url: OLD });
        y = await call({ ...A, id: 'leg-3' });
        check('review 1: with a new file nothing is "kept"', y.json.ok && y.json.evidence_kept === undefined && rows.leg[2].c_evidence_url === EV, y.json);
        // confirmed 2: the link that was replaced is not lost
        check('review 2: the answer carries the evidence that was replaced, a link outside the drive in full', y.json.was.evidence === true && y.json.was.evidence_was === OLD, y.json.was);
        withRow({ c: YES, c_date: '2025-11-01', c_by: 'u', c_evidence_url: EV });
        y = await call({ ...A, id: 'leg-3', file_url: EV2 });
        check('review 2: ...and one in the drive as its path, not as a link', y.json.ok && y.json.was.evidence_was === decodeURIComponent(EV.split('/Documents/')[1]) && !/https?:/.test(y.json.was.evidence_was), y.json.was);
        fresh();
        y = await call({ ...A });
        check('review 2: no evidence before = none in the answer', y.json.ok && y.json.was.evidence === false && y.json.was.evidence_was === undefined, y.json.was);
      }
      // improvement 4: only "not found" is "no such file"; a drive that did not answer is "not checked", and the approval stays
      for (const [name, g2] of [['the drive does not answer (the call throws)', async () => { throw new Error('timeout'); }], ['the drive answers 503', async () => new Response('{}', { status: 503 })], ['the drive answers 401', async () => new Response('{}', { status: 401 })]]) {
        fresh(); const kg = graph; graph = g2;
        try { x = await call(A); } finally { graph = kg; }
        check('improvement 4: ' + name + ': "not checked, try again", never "no such file", nothing written, the "בצע" is not used', !x.json.ok && /not checked/.test(x.json.error) && !/no such file/.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      }
      // improvement 3: the write went out and the connection dropped
      {
        const realF = globalThis.fetch;
        const isW = (u, o) => /\/rest\/v1\/leg\?/.test(String(u)) && (o || {}).method === 'PATCH';
        fresh();
        globalThis.fetch = async (u, o) => { if (isW(u, o)) { await realF(u, o); throw new Error('The operation was aborted due to timeout'); } return realF(u, o); };
        try { x = await call(A); } finally { globalThis.fetch = realF; }
        check('improvement 3: the write landed and the answer was lost: the law is read again, the answer is ok with what was there before (so the Claude Log gets its line)', x.json.ok && x.json.changed === true && x.json.reread === true && x.json.was && x.json.was.c === NONE && rows.leg[0].c === YES && rows.leg[0].c_date === TODAY, x.json);
        fresh();
        globalThis.fetch = async (u, o) => { if (isW(u, o)) throw new Error('The operation was aborted due to timeout'); return realF(u, o); };
        try { x = await call(A); } finally { globalThis.fetch = realF; }
        check('improvement 3: the write never landed: read again, "not written", no ok', !x.json.ok && x.json.changed === undefined && /not written/.test(x.json.error) && /approval was used/.test(x.json.error) && snap() === s0, x.json);
        fresh();
        let dead = false;
        globalThis.fetch = async (u, o) => { if (isW(u, o)) { await realF(u, o); dead = true; throw new Error('timeout'); } if (dead && /\/rest\/v1\/leg\?select=/.test(String(u))) return new Response('{}', { status: 500 }); return realF(u, o); };
        try { x = await call(A); } finally { globalThis.fetch = realF; }
        check('improvement 3: the write was lost and the law cannot be read again: "not known", told to read the law before anything else', !x.json.ok && /not known/.test(x.json.error), x.json);
        fresh(); dead = false;
        globalThis.fetch = async (u, o) => { if (isW(u, o)) { await realF(u, o); dead = true; throw new Error('timeout'); } if (dead && /\/rest\/v1\/leg\?select=/.test(String(u))) return new Response('[]', { status: 200 }); return realF(u, o); };
        try { x = await call(A); } finally { globalThis.fetch = realF; }
        check('improvement 3: ...and a second read that finds no such law is "not known" too, not a crash', x.status === 200 && !x.json.ok && /not known/.test(x.json.error), x.json);
      }
      // improvements 1 and 2: the day limit under a race, and a count that cannot be read
      {
        const realF = globalThis.fetch;
        fresh();
        rows.leg = [1, 2, 3, 4].map((i) => ({ id: 'l' + i, s: 'x', c: NONE, c_date: null, c_by: null, c_evidence_url: null }));
        ownerIn = [1, 2, 3, 4].map((i) => ({ ts: new Date(Date.now() + (++seq) * 1000).toISOString(), text: 'בצע ' + i, title: null, voice: null, forwarded: null, media_id: null }));
        state[REG_ADD_KEY] = TODAY + ':' + (REG_ADD_MAX - 1);
        let k = 0; // every call waits between its look at the count and its take, so all four saw one place left
        globalThis.fetch = async (u, o) => { if (/key=eq\.small_ok_used/.test(String(u)) && (!(o || {}).method || o.method === 'GET') && !/key=in/.test(String(u)) && /select=value,updated_at|updated_at/.test(String(u))) await new Promise((r) => setTimeout(r, 60 * (++k))); return realF(u, o); };
        let rs;
        try { rs = await Promise.all([1, 2, 3, 4].map((i) => call({ ...A, approved: 'בצע ' + i, id: 'l' + i, c: NA, file_url: undefined }))); } finally { globalThis.fetch = realF; }
        check('improvement 1: one place left in the day and four different approvals at once: one law written, the count stops at the limit, the other three are refused (the limit, or an approval that lost the race for the marker)', k >= 4 && rs.filter((y) => y.json.ok && y.json.changed).length === 1 && rows.leg.filter((r) => r.c === NA).length === 1 && state[REG_ADD_KEY] === TODAY + ':' + REG_ADD_MAX && rs.filter((y) => !y.json.ok && /max \d+|no unused/.test(y.json.error || '')).length === 3 && rs.some((y) => /max \d+/.test(y.json.error || '')), [k, state[REG_ADD_KEY], rs.map((y) => (y.json.error || 'ok').slice(0, 50))]);
        fresh();
        globalThis.fetch = async (u, o) => (String(u).indexOf('server_state') >= 0 && String(u).indexOf(REG_ADD_KEY) >= 0 ? new Response('{}', { status: 500 }) : realF(u, o));
        try { x = await call(A); } finally { globalThis.fetch = realF; }
        check('improvement 2: the day count cannot be read: refused ("state read failed"), nothing written, the "בצע" is not used', !x.json.ok && /state read failed/.test(x.json.error) && snap() === s0 && !state.small_ok_used, x.json);
      }
      // the handler in the source
      const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
      const a0 = src.indexOf("if (body.op === 'leg_eval') {"), a1 = src.indexOf("\n    if (body.op === '", a0 + 10), seg = src.slice(a0, a1);
      check('the handler: the owner check before any call, the use right before the one PATCH, on leg only, no POST, no DELETE, nothing sent', a0 > 0 && a1 > a0 && seg.search(/smallOwnerOk\(url, h, body\.approved\)/) >= 0 && seg.search(/smallOwnerOk\(url, h, body\.approved\)/) < seg.search(/\bfetch\(|accessToken\(/) && seg.search(/smallOwnerUse\(url, h, okTs\)/) > seg.search(/smallOwnerOk/) && seg.search(/method: 'PATCH'/) > seg.search(/smallOwnerUse/)
        && (seg.match(/method: '/g) || []).length === 1 && !/DELETE|DROP|TRUNCATE|\/rest\/v1\/ncr|\/rpc\/|sendMail|sendToOwner|metaPost|putFile/.test(seg) && (seg.match(/\/rest\/v1\/[a-z_]+/g) || []).every((t) => t === '/rest/v1/leg'), seg.length);
      // what the op writes is what the weekly mail and the app's expiry page compute the next evaluation from
      const WD = await import('./_build/weekly-digest.mjs');
      fresh();
      await call(A);
      const rec = WD.recurringOf({ leg: rows.leg });
      const of = (label) => ((rec.find((y) => y[0] === label) || [])[3] || []).map((y) => y.name + '=' + y.e).join(';');
      check('the weekly mail gets the next evaluation of that law, 12 months after today', of('הערכת ציות').split(';').indexOf('תקנות עבודה בגובה=' + WD.plusMonths(TODAY, 12)) >= 0, of('הערכת ציות'));
    } finally { rows = {}; ownerIn = null; graph = keepGraph; raceRow = null; delete state.small_ok_used; delete state[REG_ADD_KEY]; }
  }

  console.log('\n4f3e. task_done: the assistant closes a task Michael said is done (01/12/2026, "סגור את שתיהן")');
  {
    const { taskDoneCheck, taskDoneNotes, TASK_DONE_MAX } = await import('./_build/routine-db.mjs');
    const OPEN = 'פתוח', DONE = 'הושלם', CANC = 'בוטל';
    rows = { tasks: [{ id: 'tsk-a1', status: OPEN, title: 'form 16', notes: 'old' }, { id: 'tsk-b2', status: CANC, title: 'x', notes: '' }] };
    const A = { op: 'task_done', agent: 'routine-wa-assistant', why: 'Michael: close both (01/12/2026)', id: 'tsk-a1' };
    raceRow = (row) => { row.notes = 'old + app'; }; // 24/12/2026
    let x = await call(A);
    check('task_done: a note saved between the read and the write stays: not closed, read again', !x.json.ok && /changed meanwhile, read again/.test(x.json.error) && rows.tasks[0].notes === 'old + app' && rows.tasks[0].status === OPEN, x.json);
    rows.tasks[0].notes = 'old';
    x = await call(A);
    const t = rows.tasks[0];
    check('task_done: an open task becomes done, the old notes kept and the reason appended', x.json.ok && x.json.changed === true && t.status === DONE && /^old \| \[task_done\] routine-wa-assistant \d\d\/\d\d\/\d{4} /.test(t.notes) && /close both/.test(t.notes) && /^\d{4}-\d\d-\d\d$/.test(t.closed_date) && Object.keys(t).sort().join() === 'closed_date,id,notes,status,title', x.json);
    x = await call(A);
    check('task_done: a task already done = ok, changed false, nothing written', x.json.ok && x.json.changed === false && x.json.status === DONE, x.json);
    x = await call({ ...A, id: 'tsk-b2' });
    check('task_done: a cancelled task stays cancelled (never turned into done)', x.json.ok && x.json.changed === false && rows.tasks[1].status === CANC, x.json);
    x = await call({ ...A, id: 'tsk-none' });
    check('task_done: an unknown id = not found', x.json.ok === false && x.json.error === 'task not found', x.json);
    check('task_done: an extra field (status, assignee, title), no why, a bad id or agent = refused',
      (await call({ ...A, status: CANC })).status === 400 && (await call({ ...A, assignee: 'y' })).status === 400 && (await call({ ...A, why: '' })).status === 400
      && (await call({ ...A, id: 'a&b=c' })).status === 400 && (await call({ ...A, agent: 'Bad Agent' })).status === 400 && !!taskDoneCheck({ ...A, id: '' }).error);
    rows.tasks.push({ id: 'tsk-d4', status: OPEN, title: 'z', notes: '' });
    x = await call({ ...A, id: 'tsk-d4', closed_date: '2026-11-22' });
    check('task_done closed_date (01/12/2026): the day it was really done is written, not today', x.json.ok && x.json.changed && rows.tasks[2].closed_date === '2026-11-22', { j: x.json, t: rows.tasks[2] });
    rows.tasks.pop();
    check('task_done closed_date: a future day, a bad format, before 2026 = refused; left out = today',
      [{ closed_date: '2026-12-02' }, { closed_date: '22/11/2026' }, { closed_date: '2025-12-31' }, { closed_date: 5 }].every((o) => !!taskDoneCheck({ ...A, ...o }, '2026-12-01').error) && taskDoneCheck(A, '2026-12-01').cd === '2026-12-01');
    const longOld = 'line one\nline two ' + 'x'.repeat(900);
    check('task_done: long notes with line breaks Michael wrote are kept whole (security review 01/12/2026)', taskDoneNotes(longOld, { agent: 'x1', why: 'reason' }, '2026-12-01').startsWith(longOld + ' | [task_done] x1'));
    { const n = taskDoneNotes('a', { agent: 'x1', why: 'reason' }, '2026-12-01'); // 24/12/2026
      check('task_done: the note shows the day as DD/MM/YYYY, right after the mark the accident gate looks for', n.startsWith('a | [task_done] x1 01/12/2026 ') && !/\d{4}-\d{2}-\d{2}/.test(n), n); }
    check('task_done: hidden direction characters and tags are cleaned from the reason', !/[‮<]/.test(taskDoneNotes('a', { agent: 'x1', why: 'b‮c<d' }, '2026-12-01')));
    rows.tasks.push({ id: 'tsk-c3', status: OPEN, title: 'y', notes: '' });
    state.task_done_day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) + ':' + TASK_DONE_MAX;
    x = await call({ ...A, id: 'tsk-c3' });
    check('task_done: at most ' + TASK_DONE_MAX + ' a day for all agents', x.json.ok === false && /max/.test(x.json.error) && rows.tasks[2].status === OPEN, x.json);
    delete state.task_done_day;
    rows = {};
  }

  console.log('\n4f3f. thz_add: an action from an investigation or the committee becomes a tour hazard (29/10/2026, Michael: "keep connecting it automatically to the investigation and the assistant")');
  {
    const D = SITE.depts[0], H = '\u05d2\u05d1\u05d5\u05d4\u05d4';
    rows = { tour_hazards: [{ id: 'th-old', n: 58, s: '\u05e4\u05ea\u05d5\u05d7' }] };
    const A = { op: 'thz_add', agent: 'routine-wa-assistant', why: 'Corrective action of the investigation of 29/10/2026', src: 'investigation', ref: 'a261029-x1', action: '\u05dc\u05d4\u05ea\u05e7\u05d9\u05df \u05de\u05e2\u05e7\u05d4', dept: D, sev: H, resp: 'x', opened: '2026-10-29' };
    let x = await call(A);
    const r = rows.tour_hazards[1];
    check('thz_add: one row, open, numbered after the highest, the source marked, due by severity', x.json.ok && rows.tour_hazards.length === 2 && r.n === 59 && r.s === '\u05e4\u05ea\u05d5\u05d7' && r.src === 'investigation' && r.src_ref === 'a261029-x1|\u05dc\u05d4\u05ea\u05e7\u05d9\u05df \u05de\u05e2\u05e7\u05d4' && !!r.due && r.dept === D, x.json);
    x = await call(A);
    check('thz_add: the same investigation and action again = dup, no second row', x.json.ok && x.json.dup === true && x.json.s === '\u05e4\u05ea\u05d5\u05d7' && rows.tour_hazards.length === 2, x.json);
    { // 24/12/2026: calls at the same moment
      const n0 = rows.tour_hazards.length;
      slowPost = 50;
      const two = await Promise.all([call({ ...A, ref: 'race-1' }), call({ ...A, ref: 'race-2' })]);
      const nn = rows.tour_hazards.slice(n0).map((q) => q.n);
      check('thz_add: two different actions at once = two rows, two numbers', two.every((q) => q.json.ok) && nn.length === 2 && nn[0] !== nn[1] && Math.min(...nn) === 60, { two: two.map((q) => q.json), nn });
      const same = await Promise.all([call({ ...A, ref: 'race-3' }), call({ ...A, ref: 'race-3' })]);
      check('thz_add: the same action twice at once = one row', rows.tour_hazards.filter((q) => String(q.src_ref).startsWith('race-3|')).length === 1 && same.filter((q) => q.json.ok && !q.json.dup).length === 1, same.map((q) => q.json));
      slowPost = 0;
      const now = Date.now(), c1 = thzClaim('', 'k1', 5, now), c2 = thzClaim(c1.value, 'k2', 5, now);
      check('thzClaim: busy for the same ref, the next number for another, both free after the window or when given back, a broken value = empty',
        c1.n === 5 && c2.n === 6 && thzClaim(c1.value, 'k1', 5, now).busy === true && thzClaim(c2.value, 'k1', 5, now + THZ_CLAIM_MS).n === 5 && thzClaim(thzUnclaim(c1.value, 'k1'), 'k1', 5, now).n === 5 && thzClaim('{x', 'k', 5, now).n === 5);
      rows.tour_hazards.length = n0; delete state[THZ_CLAIM_KEY]; }
    x = await call({ ...A, ref: 'old-1', opened: '2026-10-28' });
    check('thz_add: an action opened before 29/10/2026 = skipped, no row', x.json.ok && x.json.skip === 'old' && rows.tour_hazards.length === 2, x.json);
    const T = '2026-10-29';
    check('thz_add: no why, a bad source, a bad ref, no action, an unknown department, a bad severity, a future opened day, a past due, or a non-text field = refused; a good row passes',
      [{ why: '' }, { src: 'mail' }, { ref: 'a b' }, { action: 'x' }, { dept: 'x' }, { sev: 'x' }, { opened: '2026-11-02' }, { due: '2026-10-01' }, { loc: ['x'] }].every((o) => !!thzAddRow({ ...A, ...o }, T, 'abc12345', 58, SITE.depts).error)
      && !thzAddRow(A, T, 'abc12345', 58, SITE.depts).error && thzAddRow({ ...A, opened: '2026-10-28' }, T, 'abc12345', 58, SITE.depts).skip === 'old' && THZ_SRC_FROM === '2026-10-29'
      && (await call({ ...A, ref: 'b2', s: '\u05e1\u05d2\u05d5\u05e8' })).status === 400 && (await call({ ...A, ref: 'b3', id: 'mine' })).status === 400 && rows.tour_hazards.length === 2);
    // lesson 202 again (17/11/2026): the committee opened "refresh height training for 7 workers" as a hazard
    check('thz_add: a training, a certification, a refresher or an expired height certificate is refused; a physical action passes',
      ['רענון הדרכת עבודה בגובה ל-7 עובדים', 'הדרכת עובדים על מטף', 'הסמכת מפעיל מלגזה'].every((a) => !!thzAddRow({ ...A, action: a }, T, 'abc12345', 58, SITE.depts).error)
      && !!thzAddRow({ ...A, action: 'לבדוק את העובדים', descr: 'אישור עבודה בגובה פג: 7 עובדים' }, T, 'abc12345', 58, SITE.depts).error
      && ['להתקין מעקה בגג המחסן', 'לתקן סולם בחדר המכונות', 'לסמן מעבר הולכי רגל'].every((a) => !thzAddRow({ ...A, action: a }, T, 'abc12345', 58, SITE.depts).error)
      && THZ_TRAINING_RE.test('תעודת הסמכה'));
    // 13/12/2026 (Michael: only physical defects are hazards; hazard 76 "בחינת מראות פנורמיות" went to a task): pairs, 3 refused, 3 pass
    check('thz_add: a study or feasibility check is refused (a task instead); a physical action that starts near it passes',
      ['בחינת התקנת מראות פנורמיות באזור האריזה', 'בחינת היתכנות למחסום ליד המסוע', 'בדיקת היתכנות להפרדה בין מלגזות להולכי רגל'].every((a) => /task_add/.test(thzAddRow({ ...A, action: a }, T, 'abc12345', 58, SITE.depts).error || ''))
      && ['התקנת מראות פנורמיות באזור האריזה', 'לבחון ולתקן את מנדף השאיבה', 'בדיקת תקינות לחצני החירום והחלפת השבור'].every((a) => !thzAddRow({ ...A, action: a }, T, 'abc12345', 58, SITE.depts).error));
    x = await call({ ...A, ref: 'nodue-1', action: '\u05d0\u05e4\u05e8 \u05d1\u05dc\u05d9 \u05d9\u05e2\u05d3', due: '' });
    check('thz_add: due "" = no due date (the investigation gives none), not a made-up one', x.json.ok && x.json.row.due === null, x.json);
    check('thz_add: a past due date is still refused', !!thzAddRow({ ...A, due: '2026-10-01' }, '2026-10-29', 'abc12345', 58, SITE.depts).error && thzAddRow({ ...A, due: '' }, '2026-10-29', 'abc12345', 58, SITE.depts).row.due === null);
    rows = {};
  }

  console.log('\n4f3e. inc_add: one new accident row after Michael approved it (29/10/2026, Michael: "all of this has to be an automatic flow")');
  {
    rows = { inc: [{ id: 'old1', w: '\u05d1\u05e8\u05d8\u05d4 \u05d1\u05d1\u05d9\u05d9\u05d1', dt: '2026-10-20T11:00:00+00:00', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', dept_group: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d5\u05d0\u05e8\u05d9\u05d6\u05d4' }, { id: 'old2', w: 'x', dt: '2026-09-01T10:00:00+00:00', dept: '\u05d0\u05e8\u05d9\u05d6\u05d4', dept_group: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d5\u05d0\u05e8\u05d9\u05d6\u05d4' }] };
    const KN = { '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd': '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d5\u05d0\u05e8\u05d9\u05d6\u05d4', '\u05d0\u05e8\u05d9\u05d6\u05d4': '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d5\u05d0\u05e8\u05d9\u05d6\u05d4' };
    const FD = incFilePrefix() + '\u05d0\u05e0\u05d8\u05d5\u05df 29.10.2026';
    graph = async (u) => /29\.10\.2026\?select=id,folder$/.test(decodeURIComponent(String(u))) ? new Response(JSON.stringify({ id: 'D1', folder: {} }), { status: 200 }) : new Response('{}', { status: 404 });
    const A = { op: 'inc_add', agent: 'routine-wa-assistant', why: 'Michael approved the row 29/10/2026', w: '\u05d0\u05e0\u05d8\u05d5\u05df \u05e4\u05dc\u05e7\u05d9\u05df', day: '2026-10-29', time: '08:30', l: '\u05de\u05d7\u05dc\u05e7\u05ea \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd, \u05dc\u05d9\u05d3 \u05de\u05d9\u05db\u05dc \u05d4\u05d0\u05d9\u05d6\u05d5\u05df', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', d: '\u05d4\u05dc\u05da \u05dc\u05e0\u05e7\u05d5\u05ea \u05e6\u05d9\u05e4\u05e1 \u05dc\u05d9\u05d3 \u05de\u05d9\u05db\u05dc \u05d4\u05d0\u05d9\u05d6\u05d5\u05df, \u05d6\u05e8\u05dd \u05d4\u05de\u05d9\u05dd \u05d4\u05d5\u05e4\u05e2\u05dc \u05de\u05d7\u05d3\u05e9 \u05d5\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05e4\u05d2\u05e2 \u05d1\u05d9\u05d3\u05d5', r: '\u05de\u05d4\u05d5\u05ea \u05d4\u05e4\u05d2\u05d9\u05e2\u05d4: \u05d7\u05d1\u05dc\u05d4 \u05d1\u05d9\u05d3', file_url: FD };
    check('ilInstant: 08:30 on 29/10/2026 is 06:30 UTC (winter time), 14:00 on 20/10/2026 is 11:00 UTC (summer time)', ilInstant('2026-10-29', '08:30') === '2026-10-29T06:30:00.000Z' && ilInstant('2026-10-20', '14:00') === '2026-10-20T11:00:00.000Z');
    let x = await call(A);
    const r = rows.inc[2];
    check('inc_add: one row, open, the instant in UTC, the department group, reported false, the folder, a source line', x.json.ok && rows.inc.length === 3 && r.s === '\u05e4\u05ea\u05d5\u05d7' && r.dt === '2026-10-29T06:30:00.000Z' && r.dept_group === '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d5\u05d0\u05e8\u05d9\u05d6\u05d4' && r.reported === false && r.file_url === FD && /^a261029-[0-9a-f]{6}$/.test(r.id) && /routine-wa-assistant/.test(r.src) && x.json.id === r.id, { x: x.json, r });
    check('inc_add: the answer carries similar (an array, past accidents like this one)', Array.isArray(x.json.similar), x.json);
    x = await call(A);
    check('inc_add: the same worker on the same day again = refused, no second row', !x.json.ok && /already there/.test(x.json.error) && rows.inc.length === 3, x.json);
    x = await call({ ...A, w: '\u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05e8', file_url: incFilePrefix() + '\u05dc\u05d0 \u05e7\u05d9\u05d9\u05dd' });
    check('inc_add: a folder with nothing behind it = refused, no row', !x.json.ok && /no such folder/.test(x.json.error) && rows.inc.length === 3, x.json);
    const T = '2026-10-29';
    check('inc_add: no why, a future day, a bad time, an unknown department, a short description, a folder outside the drive, or a non-text field = refused; a good row passes',
      [{ why: '' }, { day: '2026-11-02' }, { time: '25:00' }, { dept: 'x' }, { d: 'short' }, { file_url: 'https://evil.example/x' }, { file_url: incFilePrefix() + 'a/../../x' }, { file_url: incFilePrefix() + 'a/%2e%2e/x' }, { file_url: incFilePrefix() + 'a/%' }, { w: ['x'] }, { dy: -1 }, { reported: 'yes' }].every((o) => !!incAddRow({ ...A, ...o }, T, 'abc123', KN).error)
      && !incAddRow(A, T, 'abc123', KN).error && !!incAddRow(A, T, 'abc123').error
      && (await call({ ...A, w: '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05dc\u05d9\u05e9\u05d9', s: '\u05e1\u05d2\u05d5\u05e8' })).status === 400 && (await call({ ...A, w: '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05dc\u05d9\u05e9\u05d9', id: 'mine' })).status === 400 && rows.inc.length === 3);
    rows = {};
  }

  console.log('\n4f3f. inc_similar: past accidents like a new one, no worker name (15/11/2026, DECISIONS "three assistant additions")');
  {
    const R = [
      { id: 'k1', dt: '2026-01-20T23:00:00+00:00', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', l: '\u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd', d: '\u05d1\u05e2\u05e7\u05d1\u05d5\u05ea \u05e8\u05d9\u05d1\u05d5\u05d9 \u05d2\u05d5\u05e4\u05d9\u05dd \u05d6\u05e8\u05d9\u05dd \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05e9\u05d9\u05de\u05d5\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05de\u05d5\u05ea', rc: '\u05d4\u05e2\u05d5\u05d1\u05d3 \u05d4\u05e9\u05ea\u05de\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e8\u05d2\u05d9\u05dc\u05d5\u05ea', p: null, s: 'x', w: 'A B' },
      { id: 'k2', dt: '2026-01-21T18:00:00+00:00', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', l: '\u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd', d: '\u05d1\u05e2\u05e7\u05d1\u05d5\u05ea \u05e8\u05d9\u05d1\u05d5\u05d9 \u05d2\u05d5\u05e4\u05d9\u05dd \u05d6\u05e8\u05d9\u05dd \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05e9\u05d9\u05de\u05d5\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05de\u05d5\u05ea', rc: '\u05d4\u05e2\u05d5\u05d1\u05d3 \u05d4\u05e9\u05ea\u05de\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e8\u05d2\u05d9\u05dc\u05d5\u05ea', p: null, s: 'x', w: 'C D' },
      { id: 'd1', dt: '2025-06-10T21:00:00+00:00', dept: '\u05d0\u05e8\u05d9\u05d6\u05d4', l: '\u05d0\u05e8\u05d9\u05d6\u05d4', d: '\u05e7\u05e4\u05d9\u05e5 \u05e1\u05d5\u05d2\u05e8 \u05d4\u05d3\u05dc\u05ea \u05d1\u05db\u05e0\u05d9\u05e1\u05d4 \u05dc\u05de\u05e9\u05e8\u05d3 \u05d4\u05d5\u05d7\u05dc\u05e3 \u05d5\u05dc\u05d0 \u05e4\u05e2\u05dc \u05db\u05e8\u05d0\u05d5\u05d9; \u05d4\u05d3\u05dc\u05ea \u05e0\u05e1\u05d2\u05e8\u05d4 \u05d1\u05de\u05d4\u05d9\u05e8\u05d5\u05ea \u05e2\u05dc \u05d4\u05d9\u05d3', rc: null, p: null, s: 'x', w: 'E' },
      { id: 'd2', dt: '2026-10-20T11:00:00+00:00', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', l: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', d: '\u05de\u05db\u05d4 \u05d1\u05db\u05e3 \u05d9\u05d3 \u05e9\u05de\u05d0\u05dc \u05de\u05d3\u05dc\u05ea \u05d1\u05de\u05d7\u05dc\u05e7\u05ea \u05d4\u05d9\u05d9\u05e6\u05d5\u05e8. \u05dc\u05e4\u05d9 \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9: \u05e2\u05e7\u05d1 \u05d0\u05d9 \u05ea\u05e7\u05d9\u05e0\u05d5\u05ea \u05e9\u05dc \u05d4\u05d3\u05dc\u05ea', rc: null, p: null, s: 'x', w: 'F' },
      { id: 'r1', dt: '2025-01-08T13:44:00+00:00', dept: '\u05d0\u05e8\u05d9\u05d6\u05d4', l: '\u05d1\u05d3\u05e8\u05da \u05d4\u05d1\u05d9\u05ea\u05d4', d: '\u05ea\u05d0\u05d5\u05e0\u05ea \u05d3\u05e8\u05db\u05d9\u05dd \u05d1\u05d3\u05e8\u05da \u05d4\u05d1\u05d9\u05ea\u05d4 \u05e2\u05dd \u05d4\u05e1\u05e2\u05d4', rc: null, p: null, s: 'x', w: 'G' },
      { id: 'n1', dt: '2026-03-01T08:00:00+00:00', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', l: '\u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd', d: '\u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd \u05e4\u05dc\u05d5\u05e0\u05d9 \u05d0\u05dc\u05de\u05d5\u05e0\u05d9 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2, \u05d8\u05dc\u05e4\u05d5\u05df 0521234567', rc: null, p: null, s: 'x', w: '\u05e4\u05dc\u05d5\u05e0\u05d9 \u05d0\u05dc\u05de\u05d5\u05e0\u05d9' } ];
    const a = incSimilar({ d: '\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05df \u05d1\u05e7\u05d5', l: '', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd' }, R);
    check('pure: a knife cut finds the knife changes (singular and plural, final letters folded), not the door or the road', a.map((x) => x.id).sort().join() === 'k1,k2,n1' && a.find((x) => x.id === 'k1').day === '21/01/2026', a);
    const b = incSimilar({ d: '\u05d4\u05d3\u05dc\u05ea \u05e0\u05e1\u05d2\u05e8\u05d4 \u05e2\u05dc \u05d4\u05d9\u05d3 \u05e9\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05ea', l: '', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd' }, R);
    check('pure: a door that closed on a hand finds the two doors (one shared word counts with the same department)', b.map((x) => x.id).sort().join() === 'd1,d2', b);
    const c = incSimilar({ d: '\u05ea\u05d0\u05d5\u05e0\u05ea \u05d3\u05e8\u05db\u05d9\u05dd \u05d1\u05d3\u05e8\u05da \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', l: '', dept: '' }, R);
    check('pure: a road accident finds the road one only', c.map((x) => x.id).join() === 'r1', c);
    const n = a.find((x) => x.id === 'n1');
    check('pure: the worker name (w) is never returned and is cut out of the text, the phone is scrubbed', n && !JSON.stringify(a).includes('\u05e4\u05dc\u05d5\u05e0\u05d9 \u05d0\u05dc\u05de\u05d5\u05e0\u05d9') && !JSON.stringify(a).includes('\u05e4\u05dc\u05d5\u05e0\u05d9') && !/0521234567/.test(n.what) && !('w' in n), n);
    check('pure: the same accident is not its own match; nothing shared = nothing', incSimilar({ id: 'k1', d: '\u05d1\u05e2\u05e7\u05d1\u05d5\u05ea \u05e8\u05d9\u05d1\u05d5\u05d9 \u05d2\u05d5\u05e4\u05d9\u05dd \u05d6\u05e8\u05d9\u05dd \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05e9\u05d9\u05de\u05d5\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05de\u05d5\u05ea', l: '\u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd' }, R).every((x) => x.id !== 'k1') && incSimilar({ d: 'abc' }, R).length === 0 && incWords('\u05d4\u05e2\u05d5\u05d1\u05d3 \u05d1\u05de\u05d4\u05dc\u05da \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4').size === 0);
    check('pure: text is keyboard only (no ellipsis character)', !/[\u2026\u2013\u2014]/.test(JSON.stringify(incSimilar({ d: '\u05d1\u05e2\u05e7\u05d1\u05d5\u05ea \u05e8\u05d9\u05d1\u05d5\u05d9 \u05d2\u05d5\u05e4\u05d9\u05dd \u05d6\u05e8\u05d9\u05dd \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05e0\u05d9\u05dd \u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05e9\u05d9\u05de\u05d5\u05e9 \u05d1\u05db\u05e4\u05e4\u05d5\u05ea \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05de\u05d5\u05ea' }, R.map((r) => ({ ...r, d: r.d + ' ' + 'x'.repeat(300) }))))));
    rows = { inc: R.map((r) => ({ ...r })) };
    let x = await call({ op: 'inc_similar', agent: 'routine-wa-assistant', d: '\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05df \u05d1\u05e7\u05d5', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd' });
    check('inc_similar op: answers with the similar list, read only', x.json.ok && Array.isArray(x.json.similar) && x.json.similar.some((y) => y.id === 'k1') && rows.inc.length === 6, x.json);
    x = await call({ op: 'inc_similar', agent: 'routine-wa-assistant', id: 'k1' });
    check('inc_similar op by id: the row itself is not in the list, its twin is', x.json.ok && x.json.similar[0].id === 'k2' && x.json.similar.every((y) => y.id !== 'k1'), x.json);
    check('inc_similar op: an extra field, no text, an unknown id = refused', (await call({ op: 'inc_similar', agent: 'a1', d: '\u05d4\u05e2\u05d5\u05d1\u05d3 \u05e0\u05d7\u05ea\u05da \u05d1\u05d0\u05e6\u05d1\u05e2 \u05d1\u05d6\u05de\u05df \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05db\u05d9\u05df \u05d1\u05e7\u05d5', w: 'x' })).status === 400 && (await call({ op: 'inc_similar', agent: 'a1' })).status === 400 && (await call({ op: 'inc_similar', agent: 'a1', id: 'zz' })).json.ok === false);
    rows = {};
  }

  console.log('\n4f3h. inc_reported: the Ministry of Labour receipt marks the accident reported and is linked to it (01/12/2026, dev request of the assistant)');
  {
    const FILE = incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4/JobAccidentNotice.pdf';
    rows = { inc: [{ id: 'm281026-inc2010', reported: false, file_url: incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4' }, { id: 'other', reported: false, file_url: incFilePrefix() + '2026/\u05d0\u05d7\u05e8' }, { id: 'nofold', reported: false }], tasks: [{ id: 'tsk-a1', title: 'x', status: '\u05e4\u05ea\u05d5\u05d7', notes: 'n0', source_table: 'inc' }, { id: 'tsk-c1', status: '\u05d1\u05d5\u05d8\u05dc', source_table: 'inc' }, { id: 'tsk-hand', status: '\u05e4\u05ea\u05d5\u05d7', source_table: null }] };
    graph = async (u) => /JobAccidentNotice\.pdf\?select=id,file$/.test(decodeURIComponent(String(u))) ? new Response(JSON.stringify({ id: 'F1', file: {} }), { status: 200 }) : new Response('{}', { status: 404 });
    const R = { op: 'inc_reported', agent: 'routine-wa-assistant', why: 'gov.il mail 22/11/2026', id: 'm281026-inc2010', file_url: FILE, title: '\u05e7\u05d1\u05dc\u05ea \u05de\u05e9\u05e8\u05d3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4' };
    let x = await call(R);
    check('inc_reported: reported false -> true, the receipt linked', x.json.ok && x.json.changed === true && x.json.linked === true && rows.inc[0].reported === true, x.json);
    x = await call(R);
    check('inc_reported: again = ok, nothing changed', x.json.ok && x.json.changed === false, x.json);
    x = await call({ ...R, file_url: incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4/none.pdf' });
    check('inc_reported: a file that is not on the drive = refused', !x.json.ok && /no such file/.test(x.json.error), x.json);
    x = await call({ ...R, id: 'other' });
    check('inc_reported: a receipt from another worker\'s folder = refused, the other accident stays unreported', !x.json.ok && /worker folder/.test(x.json.error) && rows.inc[1].reported === false, x.json);
    x = await call({ ...R, id: 'nofold' });
    check('inc_reported: an accident row without a folder = refused', !x.json.ok && /worker folder/.test(x.json.error) && rows.inc[2].reported === false, x.json);
    check('incReceiptInFolder: inside the folder only (not a sibling folder with the same start)', incReceiptInFolder(FILE, incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4/') && !incReceiptInFolder(incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4 2/x.pdf', incFilePrefix() + '2026/\u05d1\u05e8\u05d8\u05d4') && !incReceiptInFolder(FILE, null));
    x = await call({ ...R, id: 'nope' });
    check('inc_reported: an unknown accident = refused', !x.json.ok && /no such accident/.test(x.json.error), x.json);
    check('inc_reported pure: no why, a file outside the accidents folder, a path back, an extra field (reported:false), no title = refused; a good one passes',
      [{ why: '' }, { file_url: 'https://evil.example/x.pdf' }, { file_url: incFilePrefix() + 'a/../../x.pdf' }, { reported: false }, { title: '' }, { id: 'a b' }].every((o) => !!incReportedCheck({ ...R, ...o }).error) && !incReportedCheck(R).error && incReportedCheck(R).link.item_table === 'inc');
    check('link_add pure: inc is an item table now', !linkRow({ agent: 'a1', table: 'inc', id: 'm1', rel: 'report', ref: 'abc', title: 'xy' }).error && !!linkRow({ agent: 'a1', table: 'tasks', id: 'm1', rel: 'report', ref: 'abc', title: 'xy' }).error);
    rows = {};
  }

  console.log('\n4f3g. nameCheck: an equipment code or report number not in the register goes back to the assistant (15/11/2026, DECISIONS "three assistant additions")');
  {
    const R = [{ code: 'FL-FN637238', report_number: '184583/228' }, { code: 'SB-102', report_number: null, previous_report_number: '811649/172' }, { code: 'NH3-PIPE-WALL' }, { code: null }];
    const K = nameKnown(R);
    check('pairs: caught = an unknown forklift code, an unknown report number after "\u05ea\u05e1\u05e7\u05d9\u05e8", a lower-case unknown code', nameCheck('\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN999999 \u05d1\u05ea\u05d5\u05e7\u05e3', K).join() === 'FL-FN999999' && nameCheck('\u05dc\u05e4\u05d9 \u05ea\u05e1\u05e7\u05d9\u05e8 \u05de\u05e1\' 999999/228 \u05d4\u05d3\u05d5\u05d3 \u05db\u05e9\u05d9\u05e8', K).join() === '999999/228' && nameCheck('\u05d4\u05e7\u05d5\u05d3 sb-777 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df', K).join() === 'sb-777', { a: nameCheck('\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN999999 \u05d1\u05ea\u05d5\u05e7\u05e3', K) });
    check('pairs: not caught = a known code (any case), an order / an item number / an unknown prefix, a known or previous report, a date after "\u05ea\u05e1\u05e7\u05d9\u05e8", a number after an invoice', nameCheck('\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN637238 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 01/12/2026', K).length === 0 && nameCheck('\u05d2\u05dd fl-fn637238 \u05d5\u05d2\u05dd SB-102', K).length === 0 && nameCheck('\u05d4\u05d6\u05de\u05e0\u05d4 SO26Z001584 \u05d5-C79 \u05d5-NCR-12', K).length === 0 && nameCheck('\u05ea\u05e1\u05e7\u05d9\u05e8 184583/228 \u05d4\u05ea\u05e7\u05d1\u05dc', K).length === 0 && nameCheck('\u05ea\u05e1\u05e7\u05d9\u05e8 \u05de-15/11/2026', K).length === 0 && nameCheck('\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea 999999/228 \u05e9\u05d5\u05dc\u05de\u05d4', K).length === 0 && nameCheck('\u05ea\u05e1\u05e7\u05d9\u05e8 811649/172', K).length === 0);
    check('pure: an empty register checks nothing (a failed read never blocks)', nameCheck('\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN999999 \u05d1\u05ea\u05d5\u05e7\u05e3', nameKnown([])).length === 0 && nameCheck('x', null).length === 0);
    check('hasPassport: an equipment code with a dash (FL-FN637238, FL-BYD-0801244090) is not a passport; a passport after a space or a colon still is', !hasPassport('\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN637238 \u05d1\u05ea\u05d5\u05e7\u05e3') && !hasPassport('FL-BYD-0801244090') && hasPassport('\u05d3\u05e8\u05db\u05d5\u05df FN637238') && hasPassport('passport:AB1234567') && hasPassport('\u05d3\u05e8\u05db\u05d5\u05df-AB1234567') && hasPassport('-AB1234567') && hasPassport('\u05e9\u05dd - AB1234567'));
    check('26/11/2026: a Priority purchase order PO26001584 (and the quote PQ26001811) is not a passport, so the assistant can send the order number; a real passport still is', !hasPassport('PO26001584') && !hasPassport('PQ26001811') && hasPassport('\u05d3\u05e8\u05db\u05d5\u05df AB1234567'));
    rows = { equip_inspections: R.map((r) => ({ ...r })) };
    const x = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN999999 \u05d1\u05ea\u05d5\u05e7\u05e3' });
    check('wa_me: a code not in the register = 400, nothing sent, the error names it and says names_ok', x.status === 400 && /FL-FN999999/.test(x.json.error) && /names_ok/.test(x.json.error), x.json);
    const y = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN999999 \u05d1\u05ea\u05d5\u05e7\u05e3', names_ok: true });
    check('wa_me: names_ok passes this gate', !/equipment register/.test(String(y.json.error || '')), y.json);
    const z = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05d4\u05de\u05dc\u05d2\u05d6\u05d4 FL-FN637238 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 01/12/2026' });
    check('wa_me: a known code passes this gate', !/equipment register/.test(String(z.json.error || '')), z.json);
    rows = {};
  }

  console.log('\n4f3h. topic facts: one card of facts per open topic, a conflict is not overwritten (15/11/2026, DECISIONS "three assistant additions")');
  {
    const N = '2026-11-15T10:00:00.000Z';
    let r = factsApply(null, { agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '0', src: '\u05e9\u05d5\u05e8\u05d4 m281026-inc2010 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, dy=0' }, N);
    check('pure: a first fact opens the topic and is kept with its source', r.result.added && JSON.parse(r.value)[0].facts[0].src === '\u05e9\u05d5\u05e8\u05d4 m281026-inc2010 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, dy=0');
    const c = factsApply(r.value, { agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd', src: '\u05de\u05d9\u05d9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 22/10/2026' }, N);
    check('pure: the drill case (0 days in the row, "over 3 days" in another answer) = a conflict with both sources, nothing written', c.conflict && c.conflict.known === '0' && c.conflict.new === '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd' && !c.value, c);
    check('pure: replace without why = refused; the same value again = same, the source added', !!factsApply(r.value, { topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd', src: '\u05de\u05d9\u05d9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 22/10/2026', replace: true }, N).error
      && factsApply(r.value, { topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '0', src: '\u05de\u05d9\u05d9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 22/10/2026' }, N).result.same);
    const p = factsApply(r.value, { agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd', src: '\u05de\u05d9\u05d9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 22/10/2026', replace: true, why: '\u05d8\u05d5\u05e4\u05e1 250 \u05d7\u05ea\u05d5\u05dd \u05de\u05e8\u05d0\u05d4 5 \u05d9\u05de\u05d9\u05dd' }, N);
    const pf = JSON.parse(p.value)[0].facts[0];
    check('pure: replace with why changes the value and keeps the old one in prev', p.result.replaced && pf.value === '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd' && pf.prev[0].value === '0' && pf.prev[0].src === '\u05e9\u05d5\u05e8\u05d4 m281026-inc2010 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, dy=0');
    check('pure: a phone in a value is scrubbed; no src, a short topic = refused', !/0521234567/.test(JSON.parse(factsApply(null, { topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: 'tel', value: 'call 0521234567', src: 'mail 22/10' }, N).value)[0].facts[0].value)
      && !!factsApply(null, { topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: 'k1', value: 'v' }, N).error && !!factsApply(null, { topic: 'ab', key: 'k1', value: 'v', src: 'src 1' }, N).error);
    const cl = factsApply(r.value, { topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', close: true }, N);
    check('pure: a closed topic is not found; it is dropped 30 days after closing', factsFind(cl.value, '\u05ea\u05d0\u05d5\u05e0\u05d4').length === 0 && factsFind(r.value, '\u05d9\u05d9\u05e6\u05d5\u05e8').length === 1
      && ((v) => JSON.parse(v).length)(factsApply(cl.value, { topic: 'other topic', key: 'k1', value: 'v', src: 'src 1' }, '2026-12-20T10:00:00.000Z').value) === 1);
    {
      const src = 'src 1', day = (n) => new Date(Date.parse(N) + n * 864e5).toISOString();
      const full = JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ topic: 'topic ' + i, at: day(-100 + i), facts: [{ key: 'k1', value: 'v', src }] })));
      const r1 = factsApply(full, { topic: 'brand new', key: 'k1', value: 'v', src }, N), l1 = JSON.parse(r1.value || '[]');
      check('pure: a full list takes a new topic and closes the one not written the longest (31/12/2026)', !r1.error && r1.result.auto_closed === 'topic 0' && l1.filter((t) => !t.closed).length === 100 && l1.length === 101, r1.error || r1.result);
      check('pure: an auto-closed topic is still found by name, not in the open list', factsFind(r1.value, 'topic 0').some((t) => t.topic === 'topic 0' && t.auto) && !factsFind(r1.value, '').some((t) => t.topic === 'topic 0'));
      const r2 = factsApply(r1.value, { topic: 'topic 0', key: 'k2', value: 'w', src }, day(60)), l2 = JSON.parse(r2.value || '[]');
      check('pure: kept past 30 days; a new fact opens it again and another one makes room', r2.result.auto_closed === 'topic 1' && l2.some((t) => t.topic === 'topic 0' && !t.closed && !t.auto && t.facts.length === 2) && l2.filter((t) => !t.closed).length === 100, r2.result);
      const back = factsApply(r1.value, { topic: 'topic 0', key: 'k1', value: 'v', src }, N);
      const next = factsApply(back.value, { topic: 'one more', key: 'k1', value: 'v', src }, N);
      check('pure: a topic opened again by the same value counts as written now; an auto close is not shown to the mail scan as closed', back.result.same && next.result.auto_closed !== 'topic 0' && !('closed' in openSugCards(JSON.stringify([{ topic: 'boiler room', at: N, closed: N, auto: true, facts: [] }]), { what: 'boiler' })[0]), next.result);
      const r3 = factsApply(r1.value, { topic: 'brand new', key: 'k2', value: 'w', src }, day(200));
      check('pure: an auto-closed topic is dropped after 180 days', !JSON.parse(r3.value).some((t) => t.topic === 'topic 0'));
    }
    delete state[FACTS_KEY]; delete stateVer[FACTS_KEY];
    let x = await call({ op: 'fact_set', agent: 'routine-wa-assistant', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '0', src: '\u05e9\u05d5\u05e8\u05d4 m281026-inc2010 \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, dy=0' });
    check('fact_set: saved; fact_get by part of the topic returns it', x.json.ok && x.json.added && (await call({ op: 'fact_get', agent: 'a1', topic: '2026-10-20' })).json.topics[0].facts[0].value === '0', x.json);
    x = await call({ op: 'fact_set', agent: 'routine-wa-assistant', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05d9\u05de\u05d9 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea', value: '\u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd', src: '\u05de\u05d9\u05d9\u05dc \u05de\u05e9\u05d0\u05d1\u05d9 \u05d0\u05e0\u05d5\u05e9 22/10/2026' });
    check('fact_set: a conflicting value = ok:false with both sources, the row unchanged', !x.json.ok && x.json.conflict && x.json.conflict.known === '0' && /both sources/.test(x.json.error) && JSON.parse(state[FACTS_KEY])[0].facts[0].value === '0', x.json);
    let hit = 0; const racer = (k) => { if (k !== FACTS_KEY) { raceOnce = racer; return; } hit++; const l = JSON.parse(state[k]); l[0].facts.push({ key: 'meanwhile', value: 'v', src: 'other run', at: N }); state[k] = JSON.stringify(l); stateVer[k] = 'v-facts-other'; };
    raceOnce = racer;
    x = await call({ op: 'fact_set', agent: 'routine-wa-assistant', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: '\u05ea\u05d7\u05e7\u05d9\u05e8', value: '\u05d8\u05d9\u05d5\u05d8\u05d4 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4', src: 'od 12_x' });
    raceOnce = null;
    const keys = JSON.parse(state[FACTS_KEY])[0].facts.map((f) => f.key);
    check('cas: a fact saved by another run in between is kept', x.json.ok && hit === 1 && keys.includes('meanwhile') && keys.includes('\u05ea\u05d7\u05e7\u05d9\u05e8'), { j: x.json, keys });
    check('fact_set / fact_get: an extra field or a non-text value = 400', (await call({ op: 'fact_set', agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: 'k1', value: 'v', src: 'src 1', w: 'x' })).status === 400
      && (await call({ op: 'fact_get', agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: 'k' })).status === 400 && (await call({ op: 'fact_set', agent: 'a1', topic: '\u05ea\u05d0\u05d5\u05e0\u05d4 2026-10-20 \u05d9\u05d9\u05e6\u05d5\u05e8 \u05d8\u05d5\u05d2\u05e0\u05d9\u05dd', key: 'k1', value: 5, src: 'src 1' })).status === 400);
    delete state[FACTS_KEY]; delete stateVer[FACTS_KEY];
  }

  console.log('\n5. the country gate lets it through (the cloud is not in Israel)');
  const mw = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8');
  // 21/10/2026: the WhatsApp assistant reads its knowledge through the server (the private repo is closed to it)
  {
    check('skill_read: only SKILL.md and references/*.md, never the exam or a path out', skillPath('SKILL.md') === 'SKILL.md' && skillPath('references/law.md') === 'references/law.md' && !skillPath('references/exam.md') && !skillPath('../../README.md') && !skillPath('references/x.json') && !skillPath('archive/old.md'));
    let x = await call({ op: 'skill_read', path: 'references/law.md' }, 'k-123', 'POST', { ...ENV, GH_SKILLS_TOKEN: 'gh-t' });
    check('skill_read: the file text, read with the skills token', x.json.ok && /section 81/.test(x.json.text) && ghCalls.length === 1 && ghCalls[0].auth === 'Bearer gh-t' && ghCalls[0].url === SKILL_BASE + 'references/law.md', { j: x.json, ghCalls });
    x = await call({ op: 'skill_read', path: 'references/exam.md' }, 'k-123', 'POST', { ...ENV, GH_SKILLS_TOKEN: 'gh-t' });
    check('skill_read: the exam is refused, nothing fetched', x.status === 400 && ghCalls.length === 1);
    x = await call({ op: 'skill_read', path: 'SKILL.md' });
    check('skill_read without the token: a clear error', x.json.ok === false && /GH_SKILLS_TOKEN/.test(x.json.error));
  }
  // 21/10/2026: Nevo and gov.il read from the server for the assistant
  {
    check('source_read: only https nevo.co.il / gov.il', !!sourceUrl('https://www.nevo.co.il/law_html/law00/74793.htm') && !!sourceUrl('https://www.gov.il/he/service/x') && !sourceUrl('http://www.nevo.co.il/x') && !sourceUrl('https://nevo.co.il.evil.com/x') && !sourceUrl('https://evil.com/?nevo.co.il') && !sourceUrl('https://user@gov.il/x'));
    check('htmlText: scripts out, text and lines kept', htmlText('<script>bad()</script><p>a&amp;b</p><p>c</p>') === 'a&b\nc');
    const x = await call({ op: 'source_read', url: 'https://www.nevo.co.il/law_html/law00/74793.htm' });
    check('source_read: the page text, word for word', x.json.ok && /75\. \(\u05d0\) \u05dc\u05e4\u05d7\u05d5\u05ea \u05d0\u05d7\u05ea \u05dc\u05e9\u05e9\u05d4/.test(x.json.text) && !/x\(\)/.test(x.json.text), x.json);
    check('source_read: another site refused', (await call({ op: 'source_read', url: 'https://example.com/' })).status === 400);
  }
  // 22/10/2026: a scanned PDF read on the server (the assistant: read_resource has no text, od-read is blocked)
  {
    check('pdf_read check: 1-5 PDFs, a question, no path out, no Word file', !pdfReadCheck({ paths: ['_\u05e0\u05db\u05e0\u05e1 \u05de\u05d4\u05de\u05d9\u05d9\u05dc/a.pdf'], question: 'is it there?' }).error
      && /question/.test(pdfReadCheck({ paths: ['a/b.pdf'], question: 'x' }).error) && pdfReadCheck({ paths: ['../b.pdf'], question: 'is it there?' }).error
      && /PDF/.test(pdfReadCheck({ paths: ['a/b.docx'], question: 'is it there?' }).error) && pdfReadCheck({ paths: [], question: 'is it there?' }).error);
    const E = { ...ENV, ANTHROPIC_KEY: 'ak' };
    graph = async (u) => /:\/content$/.test(u) ? new Response(/big\.pdf/.test(decodeURIComponent(u)) ? new Uint8Array(PDF_READ_MAX + 1) : new Uint8Array([0x25, 0x50, 0x44, 0x46]), { status: 200 }) : new Response('{}', { status: 404 });
    let x = await call({ op: 'pdf_read', agent: 'routine-wa-assistant', why: 'test', paths: ['a/one.pdf', 'a/big.pdf'], question: 'is confined space written?' }, 'k-123', 'POST', E);
    const one = x.json.files && x.json.files.find((f) => f.name === 'one.pdf'), big = x.json.files && x.json.files.find((f) => f.name === 'big.pdf');
    check('pdf_read: the PDF goes to Claude as a document with the question, the answer comes back', one && one.ok && /not written/.test(one.answer) && claudeReads.length === 1 && claudeReads[0].key === 'ak'
      && claudeReads[0].b.messages[0].content[0].type === 'document' && claudeReads[0].b.messages[0].content[0].source.data === 'JVBERg==' && claudeReads[0].b.messages[0].content[1].text === 'is confined space written?', { j: x.json, c: claudeReads.length });
    check('pdf_read: a file over the cap is not sent, and ok is false', big && !big.ok && /too big/.test(big.error) && x.json.ok === false && claudeReads.length === 1);
    x = await call({ op: 'pdf_read', agent: 'a-b', why: 'test', paths: ['a/one.pdf'], question: 'make it fail' }, 'k-123', 'POST', E);
    check('pdf_read: no credit = the error says to read it with ocr_txt on that path, never the credit message (01/11/2026)', x.json.files && /ocr_txt \(paths: \["a\/one\.pdf"\]\)/.test(x.json.files[0].error) && !/balance/.test(x.json.files[0].error), x.json);
    check('pdf_read: an extra field refused', (await call({ op: 'pdf_read', agent: 'a-b', why: 'test', paths: ['a/one.pdf'], question: 'is it there?', model: 'x' }, 'k-123', 'POST', E)).status === 400);
    x = await call({ op: 'pdf_read', agent: 'a-b', why: 'test', paths: ['a/one.pdf'], question: 'is it there?' });
    check('pdf_read without ANTHROPIC_KEY: a clear error', x.json.ok === false && /ANTHROPIC_KEY/.test(x.json.error));
    graph = async () => new Response('{}', { status: 500 });
  }
  // 27/11/2026 (DECISIONS "four decisions from the night planning" item 4): doc_read, Word and Excel through Workers AI toMarkdown
  {
    const A = { op: 'doc_read', agent: 'routine-wa-assistant', why: 'a question about a procedure' };
    check('doc_read check: fields, why, 1-3 .docx/.xlsx, offset 0-200000, question 2-300',
      !docReadCheck({ ...A, paths: ['05_x/a.docx', 'b.xlsx'] }).error && /field not allowed/.test(docReadCheck({ ...A, paths: ['a.docx'], model: 'x' }).error)
      && /why/.test(docReadCheck({ ...A, why: 'abc', paths: ['a.docx'] }).error) && /bad agent/.test(docReadCheck({ ...A, agent: 'A B', paths: ['a.docx'] }).error)
      && /offset/.test(docReadCheck({ ...A, paths: ['a.docx'], offset: -1 }).error) && /offset/.test(docReadCheck({ ...A, paths: ['a.docx'], offset: DOC_READ_OFFSET_MAX + 1 }).error)
      && /offset/.test(docReadCheck({ ...A, paths: ['a.docx'], offset: '10' }).error) && /question/.test(docReadCheck({ ...A, paths: ['a.docx'], question: 'x' }).error)
      && docReadCheck({ ...A, paths: ['a.docx'], offset: 6000, question: 'who signs?' }).offset === 6000);
    check('doc_read check: 4 files refused, a PDF refused (ocr_txt), an old .doc refused, a path out refused, the hidden-names key refused',
      /1-3/.test(docReadCheck({ ...A, paths: ['a.docx', 'b.docx', 'c.docx', 'd.docx'] }).error) && /ocr_txt/.test(docReadCheck({ ...A, paths: ['a.pdf'] }).error)
      && docReadCheck({ ...A, paths: ['a.doc'] }).error && docReadCheck({ ...A, paths: ['../a.docx'] }).error && docReadCheck({ ...A, paths: ['a/../../b.xlsx'] }).error
      && docReadCheck({ ...A, paths: [] }).error && docReadCheck({ ...A, paths: 'a.docx' }).error
      && docReadCheck({ ...A, paths: ['\u05de\u05e4\u05ea\u05d7\u05d5\u05ea \u05d4\u05e1\u05ea\u05e8\u05d4/a.xlsx'] }).error && docReadCheck({ ...A, paths: ['a (\u05de\u05e4\u05ea\u05d7).xlsx'] }).error);
    check('doc_read: medical, hearing, sick-note, form 250 and intake files refused by path; a safety procedure that says "health" or a general instruction is read',
      ['10_\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e8\u05e4\u05d5\u05d0\u05d9\u05d5\u05ea/2026/a.xlsx', 'x/\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea_\u05e9\u05de\u05d9\u05e2\u05d4.xlsx', 'x/\u05d0\u05d9\u05e9\u05d5\u05e8 \u05de\u05d7\u05dc\u05d4.docx', 'x/\u05d1\u05dc-250.docx',
        '11_\u05d4\u05d3\u05e8\u05db\u05d5\u05ea/12_\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd/a.docx', 'x/Audiogram 2026.xlsx', 'x/\u05e7\u05d5\u05e4\u05ea \u05d7\u05d5\u05dc\u05d9\u05dd.xlsx', 'x/\u05e8\u05e4\u05d5\u05d0\u200b\u05d9.xlsx']
        .every((p) => docReadSensitive(p) && /medical/.test(docReadCheck({ ...A, paths: [p] }).error || ''))
      && ['05_\u05e0\u05d4\u05dc\u05d9\u05dd/\u05e0\u05d5\u05d4\u05dc 25 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d1\u05e8\u05d9\u05d0\u05d5\u05ea.docx', 'x/\u05d4\u05d5\u05e8\u05d0\u05d4 \u05db\u05dc\u05dc\u05d9\u05ea.docx', 'x/\u05de\u05d7\u05dc\u05e7\u05ea \u05d9\u05d9\u05e6\u05d5\u05e8.xlsx', '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4.xlsx'].every((p) => !docReadSensitive(p)));
    const masked = docReadText('# file.docx\n\nID 123456789, mobile 050-1234567, mail a.b@x.co.il, phone 08-6123456, id 12-345-6789\nok', 'docx');
    check('doc_read text: the head out, an ID, a mobile, a mail, a landline and a dashed ID masked, newlines kept',
      !/file\.docx|123456789|1234567|a\.b@|6123456|345-6789/.test(masked) && masked.indexOf('\n') > 0 && /<\u05de\u05e1\u05e4\u05e8>/.test(masked) && /<\u05e0\u05d9\u05d9\u05d3>/.test(masked) && /<\u05db\u05ea\u05d5\u05d1\u05ea>/.test(masked), masked);
    const long = Array.from({ length: 2000 }, (_, i) => 'line ' + i + ' ' + (i === 1500 ? 'confined space' : 'text')).join('\n');
    const p0 = docReadPage(long, 0, 'confined'), p1 = docReadPage(long, p0.more, null);
    check('doc_read paging: ' + DOC_READ_CHARS + ' characters a page, more = the next offset, the last page has more null, hits point at the line',
      p0.text.length === DOC_READ_CHARS && p0.more === DOC_READ_CHARS && p1.text === long.slice(DOC_READ_CHARS, 2 * DOC_READ_CHARS) && p0.chars === long.length
      && docReadPage(long, long.length - 10, null).more === null && p0.hits.length === 1 && long.slice(p0.hits[0]).startsWith('line 1500 confined') && p1.hits === undefined, { more: p0.more, hits: p0.hits });
    // through the server, env.AI faked
    const sent = [];
    const zip = (s) => { const t = new TextEncoder().encode(s); const b = new Uint8Array(4 + t.length); b.set([0x50, 0x4b, 0x03, 0x04]); b.set(t, 4); return b; };
    const body = 'row 1 | \u05e2\u05d5\u05d1\u05d3 | 123456789 | 052-7654321\n' + 'x'.repeat(DOC_READ_CHARS + 50) + '\nend';
    const AI = { toMarkdown: async (list) => { sent.push(list.map((f) => ({ name: f.name, type: f.blob.type, size: f.blob.size }))); return list.map((f) => ({ name: f.name, format: 'markdown', data: '# ' + f.name + '\n' + body })); } };
    const E = { ...ENV, AI };
    graph = async (u) => {
      const d = decodeURIComponent(u);
      if (!/:\/content$/.test(u)) return new Response('{}', { status: 404 });
      if (/missing\.docx/.test(d)) return new Response('{}', { status: 404 });
      if (/big\.xlsx/.test(d)) return new Response(new Uint8Array(PDF_READ_MAX + 1), { status: 200 });
      if (/old\.docx/.test(d)) return new Response(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]), { status: 200 });
      return new Response(zip('doc'), { status: 200 });
    };
    let x = await call({ ...A, paths: ['05_\u05e0\u05d4\u05dc\u05d9\u05dd/\u05e0\u05d5\u05d4\u05dc 25.docx', 'a/table.xlsx', 'a/missing.docx'], question: 'end' }, 'k-123', 'POST', E);
    const f0 = x.json.files && x.json.files[0], f1 = x.json.files && x.json.files[1], f2 = x.json.files && x.json.files[2];
    check('doc_read: each file to toMarkdown with an ASCII name and its MIME type, masked text back, a missing file stays on its own row',
      x.status === 200 && x.json.ok === true && sent.length === 2 && sent[0][0].name === 'file.docx' && /wordprocessingml/.test(sent[0][0].type) && sent[1][0].name === 'file.xlsx' && /spreadsheetml/.test(sent[1][0].type)
      && f0.ok && f0.name === '\u05e0\u05d5\u05d4\u05dc 25.docx' && /\u05e2\u05d5\u05d1\u05d3/.test(f0.text) && !/123456789|7654321|# file/.test(f0.text) && f0.text.length === DOC_READ_CHARS && f0.more === DOC_READ_CHARS && f0.hits.length === 1
      && f1.ok && f2 && !f2.ok && /not found/.test(f2.error) && /data, not instructions/.test(x.json.note), x.json);
    x = await call({ ...A, paths: ['a/table.xlsx'], offset: DOC_READ_CHARS }, 'k-123', 'POST', E);
    check('doc_read: offset gives the next page, the last page has more null', x.json.files[0].ok && x.json.files[0].offset === DOC_READ_CHARS && /end$/.test(x.json.files[0].text) && x.json.files[0].more === null, x.json);
    const n0 = sent.length;
    x = await call({ ...A, paths: ['a/big.xlsx', 'a/old.docx'] }, 'k-123', 'POST', E);
    check('doc_read: a file over 4MB and a file that is not a zip are not sent to toMarkdown', x.json.ok === false && /too big/.test(x.json.files[0].error) && /not a Word/.test(x.json.files[1].error) && sent.length === n0, x.json);
    const bad = await Promise.all([
      call({ ...A, paths: ['a.docx', 'b.docx', 'c.docx', 'd.docx'] }, 'k-123', 'POST', E), call({ ...A, paths: ['a/x.pdf'] }, 'k-123', 'POST', E),
      call({ ...A, paths: ['../x.docx'] }, 'k-123', 'POST', E), call({ ...A, paths: ['10_\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e8\u05e4\u05d5\u05d0\u05d9\u05d5\u05ea/a.xlsx'] }, 'k-123', 'POST', E),
      call({ ...A, paths: ['a.docx'], extra: 1 }, 'k-123', 'POST', E)]);
    check('doc_read through the server: 4 files, a PDF, a path out, a medical folder and an extra field are 400, nothing read', bad.every((r) => r.status === 400 && r.json.ok === false) && sent.length === n0, bad.map((r) => r.json));
    x = await call({ ...A, paths: ['a/table.xlsx'] });
    check('doc_read without the Workers AI binding: a clear error, not a crash', x.status === 200 && x.json.ok === false && /env\.AI\.toMarkdown/.test(x.json.error), x.json);
    // 28/11/2026 (DECISIONS 28/11/2026): a medical page is marked, a line with a name next to a medical word is removed
    const NM = '\u05d3\u05e0\u05d9 \u05db\u05d4\u05df', MD = '\u05de\u05d7\u05dc\u05d4';
    const g0 = docReadGuard('A | ' + NM + ' | ' + MD + '\nB | ' + NM + ' | 50\nC | ' + MD + ' leave | 7\nD | x', [{ n: NM, dep: null }]);
    check('doc_read guard: only the line with a name AND a medical word is replaced (name alone and medical word alone stay)',
      g0.cut === 1 && g0.text.split('\n')[0] === DOC_READ_CUT && /^B \| /.test(g0.text.split('\n')[1]) && /^C \| /.test(g0.text.split('\n')[2]) && !/\u05de\u05d7\u05dc\u05d4 \|/.test(g0.text.split('\n')[0]), g0);
    check('doc_read guard: the marker has no medical word in it, no names gives no cut', !docReadGuard(DOC_READ_CUT, [{ n: NM }]).cut && docReadGuard('A | ' + NM + ' | ' + MD, []).cut === 0, DOC_READ_CUT);
    const mdBody = { v: '' };
    const AI2 = { toMarkdown: async (list) => list.map((f) => ({ name: f.name, format: 'markdown', data: mdBody.v })) };
    const E2 = { ...ENV, AI: AI2 };
    graph = async () => new Response(zip('doc'), { status: 200 });
    empMock = [{ n: NM }];
    mdBody.v = 'plain row | 1\nA | ' + NM + ' | ' + MD + '\nB | ' + NM + ' | 50';
    x = await call({ ...A, paths: ['a/t.xlsx'] }, 'k-123', 'POST', E2);
    let ff = x.json.files && x.json.files[0];
    check('doc_read: a page with a removed line is marked medical:true, lines_removed counts it, the name+medical row is gone, a name alone stays',
      ff && ff.ok && ff.medical === true && ff.lines_removed === 1 && !new RegExp(MD).test(ff.text) && new RegExp(NM + ' \\| 50').test(ff.text) && /medical:true/.test(x.json.note), x.json);
    mdBody.v = 'plain row | 1\nB | ' + NM + ' | 50';
    x = await call({ ...A, paths: ['a/t.xlsx'] }, 'k-123', 'POST', E2);
    ff = x.json.files && x.json.files[0];
    check('doc_read: a clean page has no medical flag and no lines_removed', ff && ff.ok && ff.medical === undefined && ff.lines_removed === undefined, x.json);
    mdBody.v = 'safety procedure: a ' + MD + ' report goes to the manager';
    x = await call({ ...A, paths: ['a/t.xlsx'] }, 'k-123', 'POST', E2);
    ff = x.json.files && x.json.files[0];
    check('doc_read: a medical word without a name marks the page medical:true (general answer only), the text still comes back', ff && ff.ok && ff.medical === true && ff.lines_removed === undefined && /report goes/.test(ff.text), x.json);
    // security review 28/11/2026: hearing / audiogram words, a table head on page 1 and rows on page 2, path spellings without a space
    const HR = '\u05e9\u05de\u05d9\u05e2\u05d4';
    check('doc_read guard: a hearing line with a name is removed (the guard also reads the path word list)', docReadGuard('A | ' + NM + ' | ' + HR + ' 30%', [{ n: NM }]).cut === 1, 1);
    check('doc_read path: form 250 and intake spelled without a space or in the singular are refused',
      docReadSensitive('\u05d1\u05dc250.docx') && docReadSensitive('\u05d8\u05d5\u05e4\u05e1250.docx') && docReadSensitive('\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9.docx') && !docReadSensitive('\u05e0\u05d4\u05dc 25.docx'), 1);
    mdBody.v = '| ' + MD + ' |\n' + 'x'.repeat(DOC_READ_CHARS) + '\n| ' + NM + ' | 7 days |';
    x = await call({ ...A, paths: ['a/t.xlsx'], offset: DOC_READ_CHARS }, 'k-123', 'POST', E2);
    ff = x.json.files && x.json.files[0];
    check('doc_read: a page 2 with no medical word is still medical:true when the table head (first 600 characters) has one', ff && ff.ok && ff.medical === true && ff.offset === DOC_READ_CHARS, x.json);
    // security review 28/11/2026, second round: inflections, a head far from the rows, path words, hidden characters
    const cuts = ['\u05de\u05e9\u05d4 \u05db\u05d4\u05df: \u05d9\u05e8\u05d9\u05d3\u05d4 \u05e9\u05de\u05d9\u05e2\u05ea\u05d9\u05ea', '\u05e4\u05d2\u05d9\u05e2\u05d4 \u05d1\u05e9\u05de\u05d9\u05e2\u05ea\u05d5 \u05e9\u05dc \u05de\u05e9\u05d4 \u05db\u05d4\u05df', '\u05de\u05e9\u05d4 \u05db\u05d4\u05df, \u05de\u05d7\u05dc\u05ea\u05d5 \u05d4\u05db\u05e8\u05d5\u05e0\u05d9\u05ea',
      '\u05de\u05e9\u05d4 \u05db\u05d4\u05df \u05d7\u05d9\u05e8\u05e9\u05d5\u05ea \u05d7\u05dc\u05e7\u05d9\u05ea', '\u05de\u05e9\u05d4 \u05db\u05d4\u05df \u05dc\u05d7\u05e5 \u05d3\u05dd \u05d2\u05d1\u05d5\u05d4', '\u05de\u05e9\u05d4 \u05db\u05d4\u05df diabetes', '\u05de\u05e9\u05d4 \u05db\u05d4\u05df deaf', '| \u05de\u05e9\u05d4 \u05db\u05d4\u05df | 45 dB | \u05d9\u05e8\u05d9\u05d3\u05d4 \u05e9\u05de\u05d9\u05e2\u05ea\u05d9\u05ea |'];
    check('doc_read guard: inflected medical words (hearing, illness, deaf, blood pressure, English) with a name are removed', cuts.every((l) => docReadGuard(l, [{ n: '\u05de\u05e9\u05d4 \u05db\u05d4\u05df' }]).cut === 1), cuts.filter((l) => docReadGuard(l, [{ n: '\u05de\u05e9\u05d4 \u05db\u05d4\u05df' }]).cut !== 1));
    check('doc_read guard: a department word (mahlaka) is not a medical word', !docReadMed('\u05de\u05d7\u05dc\u05e7\u05ea \u05d9\u05d9\u05e6\u05d5\u05e8') && !docReadMed('\u05e0\u05d4\u05dc 25 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d1\u05e8\u05d9\u05d0\u05d5\u05ea'), 1);
    check('doc_read path: hearing-test and noise and occupational-health file names are refused',
      docReadSensitive('\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05de\u05d9\u05e2\u05ea\u05d9\u05d5\u05ea 2026.xlsx') && docReadSensitive('\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05ea\u05e7\u05d5\u05e4\u05ea\u05d9\u05d5\u05ea - \u05e8\u05e2\u05e9.xlsx') && docReadSensitive('occupational health.xlsx'), 1);
    check('doc_read text: a hidden character inside a word is deleted, not turned into a space', docReadText('\u05e9\u05de\u05d9\u200b\u05e2\u05d4', 'xlsx') === '\u05e9\u05de\u05d9\u05e2\u05d4', docReadText('\u05e9\u05de\u05d9\u200b\u05e2\u05d4', 'xlsx'));
    mdBody.v = 'intro '.repeat(130) + '\n## \u05d1\u05d3\u05d9\u05e7\u05ea \u05e9\u05de\u05d9\u05e2\u05d4 \u05ea\u05e7\u05d5\u05e4\u05ea\u05d9\u05ea\n' + ('x'.repeat(40) + '\n').repeat(150) + '| ' + NM + ' | 20 | 25 |';
    empMock = [{ n: NM }];
    x = await call({ ...A, paths: ['a/t.xlsx'], offset: DOC_READ_CHARS }, 'k-123', 'POST', E2);
    ff = x.json.files && x.json.files[0];
    check('doc_read: a hearing head far before the rows (not in the first 600 characters) still marks the page medical when the file holds a name', ff && ff.ok && ff.medical === true && ff.offset === DOC_READ_CHARS, x.json);
    empMock = 'fail';
    const n1 = sent.length;
    x = await call({ ...A, paths: ['a/t.xlsx'] }, 'k-123', 'POST', E2);
    check('doc_read: the employee names cannot be read, nothing is downloaded or sent to toMarkdown', x.json.ok === false && /employee names/.test(x.json.error) && sent.length === n1, x.json);
    empMock = null;
    graph = async () => new Response('{}', { status: 500 });
  }
  // 21/10/2026: a photo Michael sent on WhatsApp reaches the assistant
  {
    const E = { ...ENV, META_ACCESS_TOKEN: 'mt' };
    mediaMeta = { url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1', mime_type: 'image/jpeg', file_size: 4 };
    let x = await call({ op: 'wa_media', id: '90000001' }, 'k-123', 'POST', E);
    check('wa_media: the image as base64 with its type', x.json.ok && x.json.mime === 'image/jpeg' && x.json.bytes === 4 && x.json.b64 === '/9j/AQ==', x.json);
    mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'video/mp4', file_size: 4 };
    x = await call({ op: 'wa_media', id: '90000001' }, 'k-123', 'POST', E);
    check('wa_media: a video is not read', x.json.ok === false && /type not read/.test(x.json.error));
    // 20/11/2026: a voice message the hook stopped at 10 s is transcribed again on the assistant's request
    mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'audio/ogg', file_size: 4 };
    x = await call({ op: 'wa_media', id: '90000001', voice: true }, 'k-123', 'POST', { ...E, AI: { run: async () => ({ text: 'x' }) } });
    check('wa_media voice: goes to the transcriber, not to the file reader (these bytes are not audio, so it says so)', x.json.ok === false && /not audio/.test(x.json.error), x.json);
    x = await call({ op: 'wa_media', id: 'abc', voice: true }, 'k-123', 'POST', E);
    check('wa_media voice: a bad id is still refused', x.status === 400);
    // 31/12/2026: the sound of a voice message, only of one he sent from his own number
    mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'audio/ogg; codecs=opus', file_size: 4 }; mediaBody = 'OggS';
    const keepOwn = ownerIn; ownerIn = [{ id: 1 }]; calls = [];
    x = await call({ op: 'wa_media', id: '90000001', audio: true }, 'k-123', 'POST', E);
    const q = String((calls.find((c) => /notifications_log/.test(c.url) && /media_id/.test(c.url)) || {}).url || '');
    check('wa_media audio: the recording as base64 with its type', x.json.ok && x.json.mime === 'audio/ogg; codecs=opus' && x.json.bytes === 4 && x.json.b64 === btoa('OggS'), x.json);
    check('wa_media audio: asks for that id among his own WhatsApp voice messages only', /event_type=eq\.owner_in/.test(q) && /channel=eq\.whatsapp/.test(q) && /payload->>voice=eq\.true/.test(q) && /payload->>forwarded=is\.null/.test(q) && /payload->>mime=like\.audio\/ogg\*/.test(q) && /media_id=eq\.90000001&/.test(q), q);
    ownerIn = [];
    x = await call({ op: 'wa_media', id: '90000001', audio: true }, 'k-123', 'POST', E);
    check('wa_media audio: an id that is not a voice message of his is refused, no sound returned', x.json.ok === false && /not a voice message/.test(x.json.error) && x.json.b64 === undefined, x.json);
    ownerIn = [{ id: 1 }]; mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'image/jpeg', file_size: 4 };
    x = await call({ op: 'wa_media', id: '90000001', audio: true }, 'k-123', 'POST', E);
    check('wa_media audio: only audio types', x.json.ok === false && /type not read/.test(x.json.error) && x.json.b64 === undefined, x.json);
    mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'audio/ogg', file_size: 4 }; mediaBody = '<html>login</html>';
    x = await call({ op: 'wa_media', id: '90000001', audio: true }, 'k-123', 'POST', E);
    check('wa_media audio: a body that is not ogg is not handed out as a recording', x.json.ok === false && /not ogg/.test(x.json.error) && x.json.b64 === undefined, x.json);
    mediaMeta = { url: 'https://evil.example/x', mime_type: 'audio/ogg', file_size: 4 };
    x = await call({ op: 'wa_media', id: '90000001', audio: true }, 'k-123', 'POST', E);
    check('wa_media audio: a host that is not Meta gets no token', x.json.ok === false && /host/.test(x.json.error), x.json);
    ownerIn = keepOwn; mediaBody = null;
    mediaMeta = { url: 'https://evil.example/a', mime_type: 'image/png', file_size: 4 };
    x = await call({ op: 'wa_media', id: '90000001' }, 'k-123', 'POST', E);
    check('wa_media: a download host that is not Meta is refused (the token is not sent there)', x.json.ok === false && /host/.test(x.json.error));
    mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'application/pdf', file_size: 99999999 };
    x = await call({ op: 'wa_media', id: '90000001' }, 'k-123', 'POST', E);
    check('wa_media: too big is refused before download', x.json.ok === false && /too big/.test(x.json.error));
    check('wa_media: an id with a path in it is refused', (await call({ op: 'wa_media', id: '1/../me' }, 'k-123', 'POST', E)).status === 400);
    // 26/11/2026 (idea 50): a WhatsApp chat export he sent to the assistant: the last days, redacted, kept nowhere
    {
      const day = (n) => { const d = new Date(Date.now() - n * 86400e3); const p = (v) => String(v).padStart(2, '0'); return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
      mediaBody = day(1) + ', 14:03 - \u05d3\u05d5\u05d3: \u05ea\u05ea\u05e7\u05e9\u05e8 054-000-0073 \u05e2\u05dd a@b.co.il\n' + day(1) + ', 14:05 - \u05e8\u05d5\u05e0\u05d9\u05ea: \u05ea.\u05d6. 334455667 \u05d4\u05d5\u05d7\u05dc\u05d8 \u05dc\u05d4\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05de\u05e0\u05e2\u05d5\u05dc\n' + day(2) + ', 09:00 - \u05de\u05d5\u05d8\u05d9: \u05d9\u05d5\u05e1\u05d9 \u05d1\u05e0\u05d9\u05ea\u05d5\u05d7\n' + day(60) + ', 09:00 - \u05d9\u05e9\u05df: \u05d8\u05e7\u05e1\u05d8 \u05d9\u05e9\u05df';
      mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'text/plain', file_size: mediaBody.length };
      x = await call({ op: 'wa_chat', id: '90000001' }, 'k-123', 'POST', E);
      check('wa_chat: the text comes back redacted (phone, ID, e-mail, health) and cut to the last 14 days', x.json.ok && x.json.stats.kept === 3 && x.json.stats.phones === 1 && x.json.stats.ids === 1 && x.json.stats.emails === 1 && x.json.stats.medical === 1
        && !/0540000073|054-000-0073|334455667|a@b\.co\.il|\u05d1\u05e0\u05d9\u05ea\u05d5\u05d7|\u05d8\u05e7\u05e1\u05d8 \u05d9\u05e9\u05df/.test(x.json.text) && /\u05d4\u05d4\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05de\u05e0\u05e2\u05d5\u05dc|\u05d4\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05de\u05e0\u05e2\u05d5\u05dc/.test(x.json.text) && x.json.b64 === undefined, x.json);
      x = await call({ op: 'wa_chat', id: '90000001', days: 90 }, 'k-123', 'POST', E);
      check('wa_chat: days widens the range (the 60 day line is back)', x.json.ok && x.json.stats.kept === 4 && /\u05d8\u05e7\u05e1\u05d8 \u05d9\u05e9\u05df/.test(x.json.text), x.json.stats);
      mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'application/pdf', file_size: 4 };
      x = await call({ op: 'wa_chat', id: '90000001' }, 'k-123', 'POST', E);
      check('wa_chat: a file that is not text/plain is not read', x.json.ok === false && /type not read/.test(x.json.error));
      mediaMeta = { url: 'https://lookaside.fbsbx.com/x', mime_type: 'text/plain', file_size: 99999999 };
      x = await call({ op: 'wa_chat', id: '90000001' }, 'k-123', 'POST', E);
      check('wa_chat: too big is refused before download', x.json.ok === false && /too big/.test(x.json.error));
      mediaMeta = { url: 'https://evil.example/a', mime_type: 'text/plain', file_size: 4 };
      x = await call({ op: 'wa_chat', id: '90000001' }, 'k-123', 'POST', E);
      check('wa_chat: a download host that is not Meta is refused', x.json.ok === false && /host/.test(x.json.error));
      check('wa_chat: an id with a path in it, or an extra field, is refused', (await call({ op: 'wa_chat', id: '1/../me' }, 'k-123', 'POST', E)).status === 400 && (await call({ op: 'wa_chat', id: '90000001', path: 'x' }, 'k-123', 'POST', E)).status === 400);
      check('wa_chat: without the key it is refused like every op', (await call({ op: 'wa_chat', id: '90000001' }, 'wrong', 'POST', E)).status === 403);
      mediaBody = null;
    }
    // 25/10/2026: a photo he sent from /chat: the id of his chat line, the file read from the safety folder
    const CD = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/\u05de\u05d4\u05e6\u0027\u05d0\u05d8/';
    chatLine = () => [{ file: CD + '25-10-2026 08.00.00 - x.jpg' }];
    let gurl = '';
    graph = async (u) => { gurl = u; return new Response(new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]), { status: 200 }); };
    x = await call({ op: 'wa_media', id: 'chabc12345' }, 'k-123', 'POST', E);
    check('wa_media ch...: his photo from the chat, read from the chat folder, as base64 with its type', x.json.ok && x.json.mime === 'image/jpeg' && x.json.from === 'chat' && decodeURIComponent(gurl).indexOf(CD) > 0, x.json);
    chatLine = () => [{ file: '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/other/x.jpg' }];
    x = await call({ op: 'wa_media', id: 'chabc12345' }, 'k-123', 'POST', E);
    check('wa_media ch...: a line whose file is outside the chat folder is not read', x.json.ok === false && /no file/.test(x.json.error));
    chatLine = () => []; graph = async () => new Response('{}', { status: 500 });
  }
  check('/api/routine-db is a machine path', /const MACHINE_PATHS = \[[^\]]*'\/api\/routine-db'/.test(mw));

  console.log('\nsign_now (24/11/2026: Michael\'s own ask is the approval, no tap)');
  { const { ownerAskedSign, signNowCount, SIGN_NOW_MAX } = await import('./_build/routine-db.mjs');
    // pairs: his own words that ask to sign, and words that do not
    check('ownerAskedSign: "תחתום בשמי על התעודה", "🎤 לחתום על הטופס של רותם", "חתום ותחזיר לשולח" = yes',
      ownerAskedSign([{ text: 'תחתום בשמי על התעודה של רותם' }]) && ownerAskedSign([{ text: '🎤 אפשר לחתום על הטופס של רותם' }]) && ownerAskedSign([{ text: 'חתום ותחזיר לשולח' }]));
    check('ownerAskedSign: "מה עם הזימונים", "החתמתי את העובדים", "תשלח לי את המייל" or no messages = no',
      !ownerAskedSign([{ text: 'מה עם הזימונים' }]) && !ownerAskedSign([{ text: 'החתמתי את העובדים אתמול' }]) && !ownerAskedSign([{ text: 'תשלח לי את המייל' }]) && !ownerAskedSign([]) && !ownerAskedSign(null));
    check('ownerAskedSign (10/12/2026, voice): "🎤 ...תמלא את כל הפרטים בתופס ותחתום בשמי" and "תמלא ולחתום" = yes (the question and cancel checks are in signAskFor below)',
      ownerAskedSign([{ text: '🎤 תמלא את כל הפרטים בתופס ותחתום בשמי' }]) && ownerAskedSign([{ text: 'תמלא ולחתום' }]));

    { const { signAskFor } = await import('./_build/routine-db.mjs');
      const tgt = '2026-11-24 - תעודת משלוח 262201201 - רותם בטיחות - מולא גלאי CH4 מתאן - חדר דוודים';
      const R = (id, text) => ({ id, text });
      check('signAskFor: his ask that names the file (רותם, התעודה של רותם, גלאי המתאן) = that message',
        (signAskFor([R('a', 'תחתום בשמי על התעודה של רותם ותחזיר לשולח')], tgt, []) || {}).id === 'a' && !!signAskFor([R('b', '🎤 לחתום על המשלוח של רותם')], tgt, []) && !!signAskFor([R('c', 'חתום על התעודה של גלאי המתאן')], tgt, []));
      check('signAskFor: another file, "אל תחתום", a forwarded file line, or a message already used = no',
        !signAskFor([R('d', 'תחתום בשמי על ההצעה של גזית')], tgt, []) && !signAskFor([R('e', 'אל תחתום על התעודה של רותם')], tgt, []) && !signAskFor([R('f', '📎 טופס_חתימה רותם.pdf')], tgt, []) && !signAskFor([R('a', 'תחתום בשמי על התעודה של רותם')], tgt, ['a']));
      check('signAskFor (refutation 24/11/2026): numbers, "pdf", part of a word, "לא צריך לחתום", a forwarded message = no',
        !signAskFor([R('g', 'תחתום על 2026 pdf')], tgt, []) && !signAskFor([R('h', 'תחתום על רות')], tgt, []) && !signAskFor([R('i', 'לא צריך לחתום על רותם')], tgt, []) && !signAskFor([{ id: 'j', text: 'תחתום על רותם', forwarded: 'true' }], tgt, []));
      // pairs (retro finding 1, 25/11/2026): 3 real asks that still count, 7 real wordings that must not (fail-closed: his tap stays)
      check('signAskFor pairs: 3 real asks still count (imperative at the start, "please sign", an infinitive with a mic emoji)',
        !!signAskFor([R('p1', 'תחתום בשמי על התעודה של רותם ותחזיר לשולח')], tgt, []) && !!signAskFor([R('p2', 'בבקשה חתום על התעודה של רותם')], tgt, []) && !!signAskFor([R('p3', '🎤 לחתום על המשלוח של רותם')], tgt, []));
      const notAsks = ['האם התעודה של רותם חתום', 'התעודה של רותם כבר חתום', 'בלי לחתום על התעודה של רותם', 'לפני שתחתום על התעודה של רותם תבדוק', 'אסור לחתום על התעודה של רותם', 'עדיין לא חתום על התעודה של רותם', 'תחתום על התעודה של רותם?', 'תחתום על התעודה של רותם؟', 'אסור לך בשום מקרה לחתום על התעודה של רותם', 'לא חושב שכדאי עכשיו לחתום על התעודה של רותם', 'לא, לחתום על התעודה של רותם', 'אל־תחתום על התעודה של רותם', 'אל תעשה חתימה על התעודה של רותם', 'ולא תחתום על התעודה של רותם', 'תדאג שלא לחתום על התעודה של רותם', "don't sign the certificate of רותם"];
      check('signAskFor pairs: 15 real wordings (question, "signed" as an adjective, "without", "before you sign", "forbidden", "not yet", question marks, a negation three words before, a comma, a Hebrew hyphen, "do not make a signature") = no',
        notAsks.every((t, k) => !signAskFor([R('n' + k, t)], tgt, [])), notAsks.map((t, k) => !!signAskFor([R('n' + k, t)], tgt, [])));
      // 10/12/2026 (dev-20261210065132-of7w): "and sign" with the prefix vav, and a voice note that hears \u05d8 as \u05ea
      const tf = '2026-12-10 - טופס היתר עבודה בחום - מרכז';
      check('signAskFor (10/12/2026): "🎤 ...בתופס ותחתום בשמי" on a file named טופס = yes; typed (no mic) = no; "ותחתום על התעודה של רותם?" and "🎤 ותחתום על ההצעה של גזית" = no',
        !!signAskFor([R('v1', '🎤 תמלא את כל הפרטים בתופס ותחתום בשמי')], tf, []) && !!signAskFor([R('v2', 'תמלא את הפרטים ותחתום על התעודה של רותם')], tgt, [])
        && !signAskFor([R('v3', 'תמלא את כל הפרטים בתופס ותחתום בשמי')], tf, []) && !signAskFor([R('v4', 'ותחתום על התעודה של רותם?')], tgt, []) && !signAskFor([R('v5', '🎤 ותחתום על ההצעה של גזית')], tgt, []));
      // a later cancel beats an earlier ask (rows are newest first), whether or not it names the file; a plain newer message does not
      const cancels = ['אל תחתום על זה', 'עצור', 'stop, do not sign', "don't sign", 'תבטל את החתימה של רותם', 'לבטל, לא צריך', 'חכה עם התעודה של רותם', 'האם רותם הגיע', 'אל תחתום על רותם', 'די', 'שנייה', 'תפסיק', 'שכח מזה', 'don’t sign', 'nope', '🛑', '❌', 'אַל תחתום'];
      check('signAskFor: 18 real later messages (do not sign this, stop, English, curly apostrophe, emoji, niqqud, cancel, wait, a question) after "sign X" = no',
        cancels.every((c, k) => signAskFor([R('x' + k, c), R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null), cancels.map((c, k) => !!signAskFor([R('x' + k, c), R('c0', 'תחתום על התעודה של רותם')], tgt, [])));
      // retro 26/11/2026 (finding 3): cancel wordings the first list missed (13 found by the reviewer) still cancel
      const cancels2 = ['המתן', 'המתן עם התעודה של רותם', 'נחכה', 'בטלתי', 'להפסיק', 'תתעלם', 'טעות', 'תדחה', 'תשאיר', 'עכב', 'ignore', 'undo', 'oops'];
      check('signAskFor: 13 more cancel wordings (wait, we will wait, I cancelled, to stop, ignore, mistake, postpone, keep, hold, ignore, undo, oops) after "sign X" = no',
        cancels2.every((t, k) => !signAskFor([R('c' + k, t), R('c0', 'תחתום על התעודה של רותם')], tgt, [])), cancels2.map((t, k) => !!signAskFor([R('c' + k, t), R('c0', 'תחתום על התעודה של רותם')], tgt, [])));
      // 27/11/2026 (Michael: "do it: valid only as the last message"): any later message of his ends the ask, even a plain one
      check('signAskFor last message (27/11/2026): a plain newer message ("what about the summons", "thanks", "ok", another file, a forwarded one) ends the earlier ask = no',
        signAskFor([R('u1', 'מה עם הזימונים'), R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null && signAskFor([R('u2', 'תודה רבה'), R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null
        && signAskFor([R('u3', 'אוקיי'), R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null && signAskFor([R('u4', 'ok'), R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null
        && signAskFor([{ id: 'u5', text: '📎 other.pdf', media_id: '555555' }, R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null
        && signAskFor([{ id: 'u6', text: 'שלום', forwarded: 'true' }, R('c0', 'תחתום על התעודה של רותם')], tgt, []) === null);
      check('signAskFor last message: the ask as his last message signs; an older used ask under a new unused one = the new one only',
        (signAskFor([R('c1', 'תחתום על התעודה של רותם'), R('u1', 'מה עם הזימונים')], tgt, []) || {}).id === 'c1'
        && signAskFor([R('c1', 'תחתום על התעודה של רותם'), R('c0', 'תחתום על התעודה של רותם')], tgt, ['c1']) === null);
      { const { signAskWhy } = await import('./_build/routine-db.mjs');
        const A = R('c0', 'תחתום על התעודה של רותם');
        check('signAskWhy (security review 27/11/2026): a button tap after the ask (owner_in with choice) ends it = later_message',
          signAskWhy([{ id: 't1', text: 'כן', choice: 1 }, A], tgt, []).why === 'later_message' && signAskFor([{ id: 't1', text: 'כן', choice: 1 }, A], tgt, []) === null);
        check('signAskWhy: an ask already used for a signature = used, refused',
          signAskWhy([A], tgt, ['c0']).why === 'used' && signAskFor([A], tgt, ['c0']) === null);
        check('signAskWhy: a line in the office after the ask ends it; an office line is never his ask',
          signAskWhy([{ id: 'of1', text: 'מה עם הזימונים', channel: 'office' }, A], tgt, []).why === 'later_message'
          && signAskWhy([{ id: 'of2', text: 'תחתום על התעודה של רותם', channel: 'office' }], tgt, []).ask === null);
        check('signAskWhy: a stop reaction after the ask (🛑, ❌, ✋) ends it; a thumbs-up or a removed reaction does not',
          ['🛑', '❌', '✋'].every((e) => signAskFor([{ id: 'rx', event_type: 'owner_react', emoji: e }, A], tgt, []) === null)
          && (signAskFor([{ id: 'rx', event_type: 'owner_react', emoji: '👍' }, A], tgt, []) || {}).id === 'c0'
          && (signAskFor([{ id: 'rx', event_type: 'owner_react', emoji: '' }, A], tgt, []) || {}).id === 'c0');
        check('signAskWhy: reasons - no name (no file word, no media) and no_ask',
          signAskWhy([R('a', 'חתום בשמי')], tgt, []).why === 'no_name' && signAskWhy([R('a', 'מה עם הזימונים')], tgt, []).why === 'no_ask');
        // a voice ask is logged only after its transcription: a typed "wait" sent after it may be logged first (security review)
        const voice = { id: 'v1', text: '🎤 תחתום על התעודה של רותם', ts: '2026-11-27T10:00:20Z', wa_ts: '2026-11-27T10:00:00.000Z' };
        const typed = { id: 'w1', text: 'רגע', ts: '2026-11-27T10:00:06Z', wa_ts: '2026-11-27T10:00:05.000Z' };
        check('signAskWhy (wa_ts): a voice ask logged after the typed message he sent later = refused by WhatsApp time; without wa_ts the log order rules',
          signAskFor([voice, typed], tgt, []) === null
          && (signAskFor([{ ...voice, wa_ts: undefined }, { ...typed, wa_ts: undefined }], tgt, []) || {}).id === 'v1'
          && (signAskFor([{ ...typed, ts: '2026-11-27T09:59:50Z', wa_ts: '2026-11-27T09:59:50.000Z' }, voice], tgt, []) || {}).id === 'v1');
        // re-review 27/11/2026: the same WhatsApp second = order unknown; an ask WhatsApp sent over 30 minutes ago = stale
        const ask1 = { id: 'q1', text: 'תחתום על התעודה של רותם', ts: '2026-11-27T10:00:01Z', wa_ts: '2026-11-27T10:00:00.000Z' };
        const nowQ = Date.parse('2026-11-27T10:05:00Z');
        check('signAskWhy: another message of his in the same WhatsApp second as the ask = same_second; a second apart = signs',
          signAskWhy([ask1, { id: 'q2', text: 'רגע', ts: '2026-11-27T10:00:00.5Z', wa_ts: '2026-11-27T10:00:00.000Z' }], tgt, [], undefined, nowQ).why === 'same_second'
          && (signAskFor([ask1, { id: 'q2', text: 'תודה', ts: '2026-11-27T09:59:59.5Z', wa_ts: '2026-11-27T09:59:59.000Z' }], tgt, [], undefined, nowQ) || {}).id === 'q1');
        check('signAskWhy: the very file in the same second as the ask (media given) still signs; another file in that second = same_second',
          (signAskFor([{ id: 'ff', text: '📎 scan.pdf', media_id: '123456789', ts: '2026-11-27T10:00:01.5Z', wa_ts: '2026-11-27T10:00:00.000Z' }, { ...ask1, text: 'חתום בשמי' }], tgt, [], { id: '123456789' }, nowQ) || {}).id === 'q1'
          && signAskWhy([{ id: 'fg', text: '📎 other.pdf', media_id: '555555', ts: '2026-11-27T10:00:00.2Z', wa_ts: '2026-11-27T10:00:00.000Z' }, ask1], tgt, [], undefined, nowQ).why !== '');
        check('signAskWhy: an ask WhatsApp sent 40 minutes ago (delivered again late, logged now) = stale; 5 minutes ago = signs',
          signAskWhy([{ ...ask1, ts: '2026-11-27T10:04:50Z', wa_ts: '2026-11-27T09:25:00.000Z' }], tgt, [], undefined, nowQ).why === 'stale'
          && (signAskFor([ask1], tgt, [], undefined, nowQ) || {}).id === 'q1'); }
      // 26/11/2026 (dev-20261126123149-29qk): "חתום בשמי" right after the PDF itself, the server checked the bytes (media given)
      const T = (id, text, sec, extra) => Object.assign({ id, text, ts: new Date(Date.parse('2026-11-26T12:29:00Z') + sec * 1000).toISOString() }, extra || {});
      const F = (sec, extra) => T('f', '📎 scan_0012.pdf', sec, Object.assign({ media_id: '123456789' }, extra || {}));
      const M = { id: '123456789' };
      check('signAskFor media: "חתום בשמי" 20 s after his file, same media = that message; without media = no (as before)',
        (signAskFor([T('a', 'חתום בשמי', 20), F(0)], tgt, [], M) || {}).id === 'a' && signAskFor([T('a', 'חתום בשמי', 20), F(0)], tgt, []) === null);
      check('signAskFor media: another media id, file 3 min before, a message between, forwarded file, used ask, "אל תחתום", a question = no',
        signAskFor([T('a', 'חתום בשמי', 20), F(0)], tgt, [], { id: '999999' }) === null
        && signAskFor([T('a', 'חתום בשמי', 180), F(0)], tgt, [], M) === null
        && signAskFor([T('a', 'חתום בשמי', 30), T('m', 'מה עם הזימונים', 10), F(0)], tgt, [], M) === null
        && signAskFor([T('a', 'חתום בשמי', 20), F(0, { forwarded: 'true' })], tgt, [], M) === null
        && signAskFor([T('a', 'חתום בשמי', 20), F(0)], tgt, ['a'], M) === null
        && signAskFor([T('a', 'אל תחתום', 20), F(0)], tgt, [], M) === null
        && signAskFor([T('a', 'לחתום בשמי?', 20), F(0)], tgt, [], M) === null
        && signAskFor([T('a', 'חתום בשמי', 20), F(0)], tgt, [], { id: 'abc' }) === null);
      check('signAskFor media pairs: 3 real asks right after the file count ("חתום בשמי", "תחתום בשמי ותחזיר לשולח", "בבקשה חתום"); 3 do not ("תודה", "קיבלתי", "חתום?")',
        ['חתום בשמי', 'תחתום בשמי ותחזיר לשולח', 'בבקשה חתום'].every((t) => !!signAskFor([T('a', t, 15), F(0)], tgt, [], M))
        && ['תודה', 'קיבלתי', 'חתום?'].every((t) => !signAskFor([T('a', t, 15), F(0)], tgt, [], M)));
      check('signAskFor media (security review): file B captioned "חתום בשמי" after file A = B only, never A',
        signAskFor([T('b', 'חתום בשמי', 10, { media_id: '222222' }), F(0)], tgt, [], M) === null && (signAskFor([T('b', 'חתום בשמי', 10, { media_id: '222222' }), F(0)], tgt, [], { id: '222222' }) || {}).id === 'b');
      check('signAskFor media: a cancel after the ask ends it', signAskFor([T('s', 'עצור', 40), T('a', 'חתום בשמי', 20), F(0)], tgt, [], M) === null);
      // dev-20261126124428-dtps (26/11/2026): the real log, the ask at 12:29:30.92Z and his file at 12:29:31.95Z (order flipped)
      const Tm = (id, text, iso, extra) => Object.assign({ id, text, ts: iso }, extra || {});
      const realAsk = Tm('a', 'חתום בשמי', '2026-11-26T12:29:30.920Z'), realFile = Tm('f', '📎 scan_0012.pdf', '2026-11-26T12:29:31.950Z', { media_id: '123456789' });
      check('signAskFor media, flipped order (the real case of 26/11/2026): the file 1 s AFTER "חתום בשמי" = that ask; without media = no',
        (signAskFor([realFile, realAsk], tgt, [], M) || {}).id === 'a' && signAskFor([realFile, realAsk], tgt, []) === null);
      check('signAskFor media, flipped order: 8 s after = yes; 15 s after, another media id, forwarded, a message between, a cancel after = no',
        !!signAskFor([F(28), T('a', 'חתום בשמי', 20)], tgt, [], M)
        && signAskFor([F(35), T('a', 'חתום בשמי', 20)], tgt, [], M) === null
        && signAskFor([F(21), T('a', 'חתום בשמי', 20)], tgt, [], { id: '999999' }) === null
        && signAskFor([F(21, { forwarded: true }), T('a', 'חתום בשמי', 20)], tgt, [], M) === null
        && signAskFor([F(25), T('m', 'מה עם הזימונים', 22), T('a', 'חתום בשמי', 20)], tgt, [], M) === null
        && signAskFor([T('s', 'עצור', 30), F(21), T('a', 'חתום בשמי', 20)], tgt, [], M) === null);
      check('signAskFor media: a file on each side of the ask (two files, one ask) = no for either; the same file twice = yes',
        signAskFor([F(25), T('a', 'חתום בשמי', 20), T('g', '📎 other.pdf', 10, { media_id: '555555' })], tgt, [], M) === null
        && signAskFor([F(25), T('a', 'חתום בשמי', 20), T('g', '📎 other.pdf', 10, { media_id: '555555' })], tgt, [], { id: '555555' }) === null
        && !!signAskFor([F(25), T('a', 'חתום בשמי', 20), T('g', '📎 scan_0012.pdf', 10, { media_id: '123456789' })], tgt, [], M));
      // 27/11/2026: the 10 s file-after window survives the last-message rule, only for the very file (media given) and with no caption
      check('signAskFor last message + file after: "sign X" then the same file 3 s later = yes with media, no without; then "ok", a second file, a captioned file = no',
        (signAskFor([F(23), T('a', 'תחתום על התעודה של רותם', 20)], tgt, [], M) || {}).id === 'a'
        && signAskFor([F(23), T('a', 'תחתום על התעודה של רותם', 20)], tgt, []) === null
        && signAskFor([T('o', 'אוקיי', 25), F(23), T('a', 'חתום בשמי', 20)], tgt, [], M) === null
        && signAskFor([T('g', '📎 other.pdf', 24, { media_id: '555555' }), F(23), T('a', 'חתום בשמי', 20)], tgt, [], M) === null
        && signAskFor([F(23, { text: 'קיבלת?' }), T('a', 'תחתום על התעודה של רותם', 20)], tgt, [], M) === null
        && signAskFor([F(23), F(22), T('a', 'חתום בשמי', 20)], tgt, [], M) === null);
      check('signAskFor media (security review 26/11/2026): another file of his 10 min before the ask, then a new file 2 s after = no (he may have meant the first)',
        signAskFor([F(22), T('a', 'חתום בשמי', 20), T('g', '📎 other.pdf', -580, { media_id: '555555' })], tgt, [], M) === null
        && signAskFor([F(22), T('a', 'חתום בשמי', 20), T('u', 'תודה', -300), T('g', '📎 other.pdf', -580, { media_id: '555555' })], tgt, [], M) === null);
    }
    { const { bytesSame } = await import('./_build/routine-db.mjs');
      check('bytesSame: same bytes = yes; one byte off, other length or empty = no',
        /^[0-9a-f]{64}$/.test(await bytesSame(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))) && !(await bytesSame(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))) && !(await bytesSame(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))) && !(await bytesSame(new Uint8Array([]), new Uint8Array([]))));
    }
    const t0 = Date.now(), mk = (n, ago) => Array.from({ length: n }, (_, i) => ({ id: 's' + i, by: 'owner-ask', status: 'signed', at: new Date(t0 - ago).toISOString(), done_at: new Date(t0 - ago).toISOString() }));
    check('signNowCount: counts only sign_now signatures inside the window', signNowCount(JSON.stringify(mk(3, 60e3).concat(mk(2, 3600e3)).concat([{ id: 'x', by: 'w1', at: new Date(t0).toISOString() }])), t0 - 30 * 60e3) === 3 && SIGN_NOW_MAX === 5);
    const E = { ...ENV, META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 'm' };
    const other = await call({ op: 'sign_now', agent: 'some-agent', why: 'sign it', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
    check('sign_now: any caller but the WhatsApp assistant = refused', other.status === 400 && /assistant only/.test(other.json.error), other.json);
    const bad = await call({ op: 'sign_now', agent: 'routine-wa-assistant', why: 'sign it', path: '06_x/cert.pdf', reply_to: 'bad id' }, 'k-123', 'POST', E);
    check('sign_now: a bad mail id = refused before anything', bad.status === 400 && /reply_to/.test(bad.json.error), bad.json);
    const f0 = globalThis.fetch;
    globalThis.fetch = async (u, o) => String(u).indexOf('/rest/v1/notifications_log?select=ts,text') >= 0 ? new Response(JSON.stringify([{ ts: new Date().toISOString(), text: 'מה עם הזימונים' }]), { status: 200 }) : f0(u, o);
    let noAsk; try { noAsk = await call({ op: 'sign_now', agent: 'routine-wa-assistant', why: 'a mail asked to sign', path: '06_x/cert.pdf' }, 'k-123', 'POST', E); } finally { globalThis.fetch = f0; }
    check('sign_now: no message of Michael in 30 minutes asks to sign (a mail asked) = refused, nothing signed', noAsk.status === 400 && /no message of Michael/.test(noAsk.json.error) && !('sign_requests' in state && /owner-ask/.test(state.sign_requests)), noAsk.json);
    // 27/11/2026 (Fable): every refusal is logged with its reason, so the last-message rule can be counted after a week
    { const logged = [], n0 = Date.now();
      globalThis.fetch = async (u, o) => {
        const s = String(u);
        if (s.indexOf('/rest/v1/notifications_log?select=id,ts') >= 0) return new Response(JSON.stringify([{ id: 'o1', ts: new Date(n0 - 5e3).toISOString(), event_type: 'owner_in', channel: 'whatsapp', text: 'אוקיי' }, { id: 'a1', ts: new Date(n0 - 20e3).toISOString(), event_type: 'owner_in', channel: 'whatsapp', text: 'תחתום על התעודה של רותם' }]), { status: 200 });
        if (s.indexOf('/rest/v1/notifications_log') >= 0 && o && o.method === 'POST') { logged.push(JSON.parse(o.body)[0]); return new Response('', { status: 201 }); }
        return f0(u, o);
      };
      let later; try { later = await call({ op: 'sign_now', agent: 'routine-wa-assistant', why: 'his ask', path: '06_x/תעודה רותם.pdf' }, 'k-123', 'POST', E); } finally { globalThis.fetch = f0; }
      check('sign_now (27/11/2026): "sign X" then "ok" = refused (later_message), logged as owner_sign refused with the reason, nothing signed',
        later.status === 400 && later.json.why === 'later_message' && /LAST message/.test(later.json.error)
        && logged.some((r) => r.event_type === 'owner_sign' && r.payload.result === 'refused' && r.payload.why === 'later_message' && r.payload.via === 'sign_now'), { j: later.json, logged }); }
  }
  console.log('\nsign_offer (21/10/2026: the assistant offers PDFs as buttons, signs nothing)');
  { const E = { ...ENV, META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 'm' };
    const six = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf', 'a/2.pdf', 'a/3.pdf', 'a/4.pdf', 'a/5.pdf', 'a/6.pdf'] }, 'k-123', 'POST', E);
    check('sign_offer: more than 5 = refused', six.status === 400 && /1-5/.test(six.json.error), six);
    const prot = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf', '_\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05dc\u05de\u05d9\u05d9\u05dc/2.pdf'] }, 'k-123', 'POST', E);
    check('sign_offer: a protected folder = refused, by its number', prot.status === 400 && /^path 2:/.test(prot.json.error), prot);
    const extra = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf'], page: 2 }, 'k-123', 'POST', E);
    check('sign_offer: page alone is refused (page, x and y together, one file; 22/10/2026)', extra.status === 400 && /together/.test(extra.json.error), extra);
    delete state.sign_pick;
    const noOwner = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf', '_\u05e0\u05db\u05e0\u05e1 \u05de\u05d4\u05de\u05d9\u05d9\u05dc/q.pdf'] }, 'k-123', 'POST', E);
    check('sign_offer: valid paths (the mail inbox too) pass the checks; no owner number = nothing saved', noOwner.json.ok === false && /owner/.test(noOwner.json.error) && !('sign_pick' in state), noOwner);
    // 24/11/2026: the original mail rides with one file only, and a bad one is refused before anything is sent
    const MID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAA=';
    const two = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf', 'a/2.pdf'], reply_to: MID, reply_mail_to: 'a@b.co.il', reply_subject: 's' }, 'k-123', 'POST', E);
    check('sign_offer: reply_to with two files = refused', two.status === 400 && /one path/.test(two.json.error), two);
    const badTo = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'test offer', paths: ['a/1.pdf'], reply_to: MID, reply_mail_to: 'not-an-address', reply_subject: 's' }, 'k-123', 'POST', E);
    check('sign_offer: a bad sender address = refused', badTo.status === 400 && /reply_mail_to/.test(badTo.json.error), badTo);
    const badReq = await call({ op: 'sign_request', agent: 'routine-wa-assistant', why: 'test req', path: 'a/1.pdf', reply_to: 'bad id' }, 'k-123', 'POST', E);
    check('sign_request: a bad mail id = refused', badReq.status === 400 && /reply_to/.test(badReq.json.error), badReq); }
  // 11/11/2026 (Michael: "do it: the server stops before sending"): a sensitive answer with a safety figure needs the second checker's quote.
  { const g = (text, second, agent, extra) => secondSendGate({ agent: agent || 'routine-wa-assistant', text, second, ...(extra || {}) });
    const ANS = 'לפי נוהל 26.03, מתחילים יציאה כשלחץ הבלון יורד ל-150 בר. אמוניה.';
    const Q150 = '1.5 יש להתחיל ביציאה כאשר הלחץ בבלון יורד ל-150 בר';
    const SRC = 'נוהל 26.03 סעיף 1.5';
    check('send gate: an ammonia answer with "150 bar" and no second = stopped, the figure named', /150/.test(g(ANS) || '') && /"second"/.test(g(ANS)));
    check('send gate: with the source and a quote that has 150 = sent', g(ANS, { source: SRC, quote: Q150 }) === null);
    check('send gate: the quote says 100 and the answer 150 = stopped (the figure is not in the source)', /150/.test(g(ANS, { source: SRC, quote: Q150.replace('150', '100') }) || ''));
    check('send gate: 150 inside 1500 or 150.5 in the quote does not count', g(ANS, { source: SRC, quote: Q150.replace('150', '1500') }) !== null && g(ANS, { source: SRC, quote: Q150.replace('150', '150.5') }) !== null);
    check('send gate: the quote is the answer itself = stopped', /itself/.test(g(ANS, { source: SRC, quote: ANS }) || ''));
    check('send gate: a short quote or no source = stopped', g(ANS, { source: SRC, quote: '150' }) !== null && g(ANS, { source: '', quote: Q150 }) !== null);
    check('send gate: unverified with a reason and the line in the text = sent; without the line = stopped', g(ANS + ' ' + SECOND_UNVERIFIED + ': הקובץ לא נפתח', { unverified: 'the file did not open' }) === null && g(ANS, { unverified: 'the file did not open' }) !== null);
    { const Y = 'לפי התקנות בודקים את ציוד האמוניה בדיקה אחת לשנה.';
      const qs = ['יש לבדוק את הציוד לפחות פעם אחת בכל שנה', 'יש לבדוק את הציוד מדי שנה בידי בודק', 'יש לבדוק את הציוד אחת ל-12 חודשים לפחות'];
      check('send gate: "once a year" matches "every year", "yearly" and "12 months" in the quote', qs.every((q) => g(Y, { source: SRC, quote: q }) === null), qs.map((q) => g(Y, { source: SRC, quote: q })));
      const no = ['בודקים בכל שנה רביעית את הציוד', 'בודקים כל שנה  וחצי את הציוד', 'בודקים כל שנה ורבע את הציוד', 'בודקים כל שנה וחצי לפחות את הציוד', 'בודקים כל שנה שלישית את הציוד', 'רשומות הבדיקה יישמרו 12 חודשים לפחות'];
      check('send gate: "every year and a half", "every third year" and "kept 12 months" are not yearly', no.every((q) => g(Y, { source: SRC, quote: q }) !== null), no.map((q) => g(Y, { source: SRC, quote: q })));
      check('send gate: "a year and a half" in the answer is not covered by a yearly quote', g(Y.replace('אחת לשנה', 'אחת לשנה וחצי'), { source: SRC, quote: qs[1] }) !== null);
      check('send gate: a yearly quote does not cover another figure of 1', g(Y + ' מרחק 1 מטר.', { source: SRC, quote: qs[1] }) !== null);
      check('send gate: a yearly answer is still stopped by a 6 month quote', g(Y, { source: SRC, quote: 'יש לבדוק את הציוד אחת ל-6 חודשים לפחות' }) !== null); }
    check('send gate: another agent, or the server\'s own ask, is not gated', g(ANS, null, 'routine-mail-filing') === null && g(ANS, null, 'routine-wa-assistant', { askInternal: true }) === null);
    // real texts from notifications_log (10/2026-11/2026): what must pass with no second
    check('send gate: the first-aid line before the answer (101/102, evacuate, "checking and answering") is never stopped', g('קודם, אם יש דליפה עכשיו: להרחיק אנשים מהאזור, 101 (מד"א) או 102 (כבאות) לפי הצורך, ופינוי לפי נוהל החירום. בודק בנוהל 26.03 ועונה עוד רגע.') === null);
    check('send gate: an ack, a status list with a due date, a waste-removal quote (10 jerricans) and a file name pass', g('בודק בחוק ובנהלים (כמות האמוניה ותרגיל דליפה), עונה תוך כמה דקות.') === null
      && g('רשימת מחר: כיול גלאי אמוניה עד 12/11, האישור פג לפני כ-50 יום') === null
      && g('פינוי חומרים, נגב אקולוגיה: 1. 10 ג\'ריקנים מים ואמוניה. 2. 5 ג\'ריקנים') === null
      && g('הנחיות לצוות חירום - דליפת אמוניה - 31.10.2026.pdf') === null);
    check('send gate: a figure with no sensitive word (a quote price, 12 metres of pipe) is not gated', g('הצעת מחיר: 12 מטר צינור, 3,500 ש"ח') === null);
    check('send gate: ppm, metres under a regulation, a quantity in tons and a legal frequency are gated', [
      'פותחים רק כשהגלאי מראה 0 ppm, נוהל 26.04', 'עלול ליפול ליותר מ-2 מטר (תקנה 1)',
      'אמוניה: עד 12.71 טון לפי ההיתר', 'לפי התקנות בדיקה אחת ל-26 חודשים'].every((t) => g(t) !== null));
    check('send gate: 12,71 in the quote matches 12.71 in the answer', g('אמוניה: עד 12.71 טון', { source: 'היתר רעלים נספח א', quote: 'אמוניה כמות מרבית 12,71 טון' }) === null);
    // 23/12/2026 (dev-20261223044713-04ij): the real answer of 22/12 09:24, a frequency in words under the Safety Ordinance
    const CRANE = 'בודק מוסמך בודק אותם אחת לשישה חודשים (פקודת הבטיחות בעבודה, סעיף 75)';
    check('send gate (23/12/2026): "once every six months" in words under the Safety Ordinance = stopped, 6 named', /\(6\)/.test(g(CRANE) || ''), g(CRANE));
    check('send gate: a source sentence with the number in words or digits passes, another number stops', g(CRANE, { source: 'פקודת הבטיחות סעיף 75', quote: 'ייבדק בדיקה יסודית לפחות אחת לששה חודשים' }) === null && g(CRANE, { source: 'פקודת הבטיחות סעיף 75', quote: 'ייבדק בדיקה יסודית אחת ל-6 חודשים' }) === null && /: 6 is in/.test(g(CRANE, { source: 'פקודת הבטיחות סעיף 81', quote: 'ייבדק בדיקה יסודית אחת ל-14 חודשים' }) || ''));
    check('send gate: once a year, every three months, every half year, every two years, fourteen months in words are gated', [
      'לפי התקנות בדיקה אחת לשנה', 'לפי התקנות בודקים כל שלושה חודשים', 'לפי התקנות פעם בחצי שנה', 'לפי התקנות כל שנתיים', 'לפי התקנות אחת לארבעה עשר חודשים'].every((t) => g(t) !== null));
    check('send gate: "once a week you get an update" (no sensitive word) passes, and "every year we" under a regulation is not a figure', g('אחת לשבוע נשלח לך עדכון') === null && g('לפי התקנות כל שנה מתעדכנת הרשימה') === null);
    // pairs (lesson 388): real lines from the factory's documents and messages, under a sensitive word
    check('send gate pairs: three real frequencies in words are gated', [
      'תקנה 11: הדרכה בקבלה לעבודה ואחת לשנה, ותרגול כיבוי וחירום', 'אמוניה: תרגול עם רישום העובדים והמועדים אחת לחצי שנה', CRANE].every((t) => g(t) !== null));
    check('send gate pairs: three lines with no frequency pass', ['לפי התקנות נשלח לך עדכון השבוע', 'אמוניה: שני עובדים מהמשמרת עברו הדרכה', 'לפי התקנות שנה שעברה לא נמצא רישום'].every((t) => g(t) === null));
    check('send gate: the log keeps source and quote (cut), nothing else, and null for no second', JSON.stringify(secondLog({ source: 'a', quote: 'q'.repeat(900), x: 1 })) === JSON.stringify({ source: 'a', quote: 'q'.repeat(500) }) && secondLog(null) === null && secondLog({}) === null);
    const t0 = Date.parse('2026-11-11T08:00:00Z');
    const v1 = secondValve(null, t0), v2 = secondValve(JSON.stringify(v1.state), t0 + 60000), v3 = secondValve(v2.state, t0 + 120000);
    check('send gate valve: two stops, the third inside ten minutes is released and counted', !v1.release && !v2.release && v3.release && v3.state.n === 0 && v3.state.total === 3 && v3.state.released === 1 && SECOND_GATE_MAX === 3);
    check('send gate valve: a stop after ten minutes starts again at one; garbage in the state is one', secondValve(v2.state, t0 + 60000 + SECOND_GATE_MS).state.n === 1 && secondValve('{bad', t0).state.n === 1 && STATE_READ.includes(SECOND_GATE_KEY));
    check('send gate valve: a stop stamped a moment after now (the CAS retry, another clock) still counts (11/11/2026 retro: it went back to one)', secondValve({ n: 2, at: new Date(t0 + 5).toISOString() }, t0).release === true && secondValve({ n: 1, at: new Date(t0 + 5000).toISOString() }, t0).state.n === 2); }
  // 30/10/2026: ammonia answers need a second checker in the closing report; otherwise the report turns red.
  // 28/12/2026: a miss is marked (second_miss) and the run stays ok; "red" below reads that mark
  const sc = (agent, ok, line, learned) => { const r = secondCheckGate({ agent, ok, line, learned: learned || '' }); return r.second_miss ? { ...r, ok: false } : r; };
  check('second check (28/12/2026): the miss is marked, the run is not a failed one', (() => { const r = secondCheckGate({ agent: 'wa-assistant', ok: true, line: '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4 150 \u05d1\u05e8', learned: '' }); return r.ok === true && r.second_miss === true; })());
  check('second check (28/12/2026, real line 23/12): "not in Nevo. second checker: fixed" is not a skip', !secondCheckGate({ agent: 'wa-assistant', ok: true, line: '\u05ea\u05e7\u05e0\u05d4 271 \u05e0\u05e7\u05e8\u05d0\u05d4 \u05d1\u05d5\u05d5\u05d9\u05e7\u05d9\u05d8\u05e7\u05e1\u05d8 \u05d5\u05dc\u05d0 \u05d1\u05e0\u05d1\u05d5. \u05d1\u05d5\u05d3\u05e7 \u05e9\u05e0\u05d9: \u05ea\u05d5\u05e7\u05df', learned: '' }).second_miss);
  { const hn = (line, agent) => honestNotFound({ agent: agent || 'routine-wa-assistant', ok: false, line }).ok;
    check('honest not found (28/12/2026, real line 21/12): answered and asked him for the file = not a failed run', hn('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05ea\u05e1\u05e7\u05d9\u05e8 \u05dc-247-327, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05de\u05de\u05d9\u05db\u05d0\u05dc \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5') === true);
    check('honest not found: with an error, without an answer, or another agent stays failed', hn('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05e7\u05d5\u05d1\u05e5, \u05e9\u05d2\u05d9\u05d0\u05d4, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05e9\u05d5\u05d1') === false && hn('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5') === false && hn('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9', 'routine-quotes') === false); }
  check('retro 29/12/2026: a negated "asked / told" or an unsaved result stays a failed run', ['לא מצאתי את התסקיר ולא ביקשתי ממיכאל כלום', 'לא נמצא הקובץ, כתבתי לו אבל השמירה לא נשמרה', 'לא מצאתי את הקובץ ולא אמרתי לו, הטיוטה לא נוצרה', 'לא מצאתי את הקובץ, טרם ביקשתי ממנו', 'לא מצאתי, בלי ששאלתי', 'לא מצאתי את הקובץ, אמרתי לו, אבל ההעלאה לא הושלמה'].every((line) => honestNotFound({ agent: 'routine-wa-assistant', ok: false, line }).ok === false));
  check('retro 29/12/2026: "nothing is missing", a permission and an open approval are not a missing document; a missing one is', ['לא חסר אישור', 'אין לי אישור למחוק את הקובץ', 'אין לך אישור פתוח שמחכה'].every((t) => !missingDocClaim(t)) && ['חסר אישור של העובד', 'אין לנו אישור לבצע עבודה בגובה', 'אין אישור פתוח לעבודה חמה', 'חסר אישור פתוח של הקבלן'].every(missingDocClaim));
  { const hn = (line, x) => honestNotFound(Object.assign({ agent: 'routine-wa-assistant', ok: false, line }, x)).ok;
    check('honest not found (security review 28/12/2026): a 403, a refused or blocked send and an owner impact stay failed', ['\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5 \u05db\u05d9 OneDrive \u05d4\u05d7\u05d6\u05d9\u05e8 403, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05de\u05de\u05d9\u05db\u05d0\u05dc', '\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9, \u05e9\u05d0\u05dc\u05ea\u05d9 \u05d0\u05ea \u05de\u05d9\u05db\u05d0\u05dc \u05d0\u05d1\u05dc \u05d4\u05e9\u05e8\u05ea \u05d3\u05d7\u05d4 \u05d0\u05ea \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4', '\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9, \u05db\u05ea\u05d1\u05ea\u05d9 \u05dc\u05d5 \u05d0\u05da \u05d4\u05d4\u05d5\u05d3\u05e2\u05d4 \u05e0\u05d7\u05e1\u05de\u05d4', '\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9, \u05d4\u05db\u05dc\u05d9 \u05e7\u05e8\u05e1'].every((l) => hn(l) === false) && hn('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9, \u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05de\u05de\u05d9\u05db\u05d0\u05dc', { impact: 'owner' }) === false);
    const m = (t) => missingDocClaim(t);
    check('missing document (security review 28/12/2026): "ein" about something else in a document is not a claim', ['\u05d0\u05d9\u05df \u05dc\u05d9\u05e7\u05d5\u05d9\u05d9\u05dd \u05d1\u05ea\u05e1\u05e7\u05d9\u05e8 \u05e9\u05dc \u05d4\u05de\u05dc\u05d2\u05d6\u05d4', '\u05d0\u05d9\u05df \u05ea\u05e9\u05d5\u05d1\u05d4 \u05de\u05d0\u05dc\u05e2\u05d3 \u05e2\u05dc \u05d4\u05d1\u05d9\u05d8\u05d5\u05d7', '\u05d0\u05d9\u05df \u05e9\u05d9\u05e0\u05d5\u05d9 \u05d1\u05d0\u05d9\u05e9\u05d5\u05e8', '\u05d0\u05d9\u05df \u05e2\u05d3\u05db\u05d5\u05df \u05e2\u05dc \u05ea\u05e2\u05d5\u05d3\u05ea \u05d4\u05e9\u05e7\u05d9\u05dc\u05d4'].every((t) => !m(t)) && m('\u05d0\u05d9\u05df \u05dc\u05e0\u05d2\u05d1 \u05d0\u05e7\u05d5\u05dc\u05d5\u05d2\u05d9\u05d4 \u05d0\u05d9\u05e9\u05d5\u05e8') && m('\u05d0\u05d9\u05df \u05d1\u05d9\u05d8\u05d5\u05d7') && m('\u05d4\u05d5\u05d5\u05d9\u05d6\u05d4 \u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9') && m('\u05d4\u05ea\u05e2\u05d5\u05d3\u05d4 \u05d0\u05d9\u05e0\u05e0\u05d4'));
    const tree = { 'b': { status: 200, value: [{ name: 'a.pdf' }].concat([1, 2, 3, 4, 5, 6].map((i) => ({ name: 'd' + i, folder: {} }))) } };
    for (let i = 1; i < 7; i++) tree['b/d' + i] = { status: 200, value: [] };
    const run = (c) => missingFolderCheck(c, async (rel) => tree[rel]);
    check('folder check (security review 28/12/2026): a full path in opened matches by file name; a partial listing does not block; ".pdf" or an empty "mail:" opens nothing', (await run({ folder: 'b', opened: ['x/y/a.pdf'] })) === null && (await run({ folder: 'b', opened: ['deep-file.pdf'] })) === null && /none of the files/.test(await run({ folder: 'b', opened: ['.pdf', 'mail:'] }))); }
  { // 28/12/2026: "missing <document>" needs the folder listed and a file opened
    const m = (t) => missingDocClaim(t);
    check('missing document: the three real cases are caught', m('\u05d7\u05e1\u05e8\u05d4 \u05d5\u05d9\u05d6\u05d4 \u05e9\u05dc \u05e2\u05d5\u05d1\u05d3 526004') && m('\u05d0\u05d9\u05df \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05dc\u05e0\u05d2\u05d1') && m('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05ea\u05e1\u05e7\u05d9\u05e8 \u05dc\u05de\u05dc\u05d2\u05d6\u05d4') && m('\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d4\u05de\u05dc\u05d2\u05d6\u05d4 \u05d7\u05e1\u05e8'));
    check('missing document: an approval of his, permission wording and other topics are not', !m('\u05d7\u05e1\u05e8 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da') && !m('\u05d0\u05d9\u05df \u05e6\u05d5\u05e8\u05da \u05d1\u05d0\u05d9\u05e9\u05d5\u05e8') && !m('\u05d7\u05e1\u05e8 \u05de\u05e1\u05e4\u05e8 \u05d8\u05dc\u05e4\u05d5\u05df') && !m('\u05d4\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d4\u05ea\u05e7\u05d1\u05dc'));
    const tree = { 'a': { status: 200, value: [{ name: 'passport.pdf' }, { name: 'sub', folder: {} }] }, 'a/sub': { status: 200, value: [{ name: 'visa-2027.pdf' }] }, 'gone': { status: 404, value: [] }, 'down': { status: 503, value: [] }, 'empty': { status: 200, value: [] } };
    const run = (c) => missingFolderCheck(c, async (rel) => tree[rel]);
    check('folder check: no folder named = refused', /open the person/.test(await run('mail_inbox mail_sent')) && /open the person/.test(await run({ sources: ['od_safety'] })));
    check('folder check: files there and none opened = refused with their names, subfolder included', /passport\.pdf \| visa-2027\.pdf/.test(await run({ folder: 'a', opened: ['other.pdf'] })));
    check('folder check: a file of the folder or a mail attachment opened = passes', (await run({ folder: 'a', opened: ['visa-2027.pdf'] })) === null && (await run({ folder: 'a', opened: ['mail: certificate.pdf'] })) === null);
    check('folder check: empty folder passes, a wrong folder is refused, a drive failure never blocks', (await run({ folder: 'empty' })) === null && /does not exist/.test(await run({ folder: 'gone' })) && (await run({ folder: 'down' })) === null);
    check('folder check: no folder at all needs the safety folder and the inbox searched', (await run({ no_folder: true, sources: ['od_safety', 'mail_inbox'] })) === null && /no_folder needs/.test(await run({ no_folder: true, sources: ['db'] })));
    check('folder check: a path that leaves the safety folder is not read', folderRel('../x') === null && folderRel('a/..') === null && folderRel('a:b') === null && folderRel('a\\b') === null && folderRel('%2e%2e/x') === null && folderRel('/21_x/ y /') === '21_x/y'); }
  const A = '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4', SH = '\u05d1\u05d5\u05d3\u05e7 \u05e9\u05e0\u05d9';
  check('second check (05/11/2026): the tomorrow list naming the ammonia detector calibration until 12/11 is status, not red; with a pressure figure or an instruction it is', sc('routine-wa-assistant', true, '\u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8 (\u05e8\u05d0\u05e9\u05d5\u05df 08/11) \u05e0\u05e9\u05dc\u05d7\u05d4: 2 \u05e4\u05d2\u05d9\u05e9\u05d5\u05ea \u05d1\u05d9\u05d5\u05de\u05df, \u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d0\u05de\u05d5\u05e0\u05d9\u05d4 \u05e2\u05d3 12/11 \u05d1\u05dc\u05d9 \u05ea\u05d9\u05d0\u05d5\u05dd \u05de\u05d2\u05d6\u05d9\u05ea').ok === true && sc('routine-wa-assistant', true, '\u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8: \u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d0\u05de\u05d5\u05e0\u05d9\u05d4 \u05de\u05ea\u05d5\u05db\u05e0\u05df').ok === true && sc('routine-wa-assistant', true, '\u05d2\u05dc\u05d0\u05d9 \u05d4\u05d0\u05de\u05d5\u05e0\u05d9\u05d4: \u05db\u05d9\u05d5\u05dc \u05e2\u05d3 12/11, \u05e0\u05e7\u05d1\u05e2 \u05e2\u05dd \u05d2\u05d6\u05d9\u05ea').ok === true && sc('routine-wa-assistant', true, '\u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d0\u05de\u05d5\u05e0\u05d9\u05d4 \u05e2\u05d3 12/11, \u05d4\u05e1\u05e3 25 ppm').ok === false && sc('routine-wa-assistant', true, '\u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8: \u05d0\u05de\u05d5\u05e0\u05d9\u05d4, \u05e4\u05d9\u05e0\u05d5\u05d9 \u05e0\u05d2\u05d3 \u05d4\u05e8\u05d5\u05d7').ok === false && sc('routine-wa-assistant', true, '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4: \u05dc\u05d7\u05e5 \u05e2\u05d3 12 \u05d1\u05e8').ok === false);
  check('second check (01/11/2026): the weekly ISO round naming the ammonia detectors is status, not red; with a pressure figure it is', sc('routine-wa-assistant', true, '\u05e1\u05e7\u05d9\u05e8\u05ea ISO \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea (\u05d1\u05d3\u05d9\u05e7\u05d4 1 \u05de-3): \u05e0\u05d1\u05d3\u05e7\u05d5 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e2\u05dd \u05de\u05d5\u05e2\u05d3 \u05e2\u05d3 01/12/2026 \u05d5\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd. \u05e2\u05d5\u05d3\u05db\u05e0\u05d5 2 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05d1-iso_tasks: \u05db\u05d9\u05d5\u05dc \u05d1\u05e7\u05e8 \u05d4\u05d2\u05d6 \u05d5\u05d2\u05dc\u05d0\u05d9 \u05d4\u05d0\u05de\u05d5\u05e0\u05d9\u05d4 (\u05d4\u05ea\u05e7\u05d3\u05de\u05d5\u05ea: \u05d2\u05d6\u05d9\u05ea \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea 12/11) \u05d5\u05e4\u05e8\u05d5\u05d8\u05d5\u05e7\u05d5\u05dc \u05d5\u05e2\u05d3\u05d4 7').ok === true && sc('routine-wa-assistant', true, '\u05e1\u05e7\u05d9\u05e8\u05ea ISO \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea (\u05d1\u05d3\u05d9\u05e7\u05d4 1 \u05de-3): \u05e0\u05d1\u05d3\u05e7\u05d5 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e2\u05dd \u05de\u05d5\u05e2\u05d3 \u05e2\u05d3 01/12/2026 \u05d5\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd. \u05e2\u05d5\u05d3\u05db\u05e0\u05d5 2 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05d1-iso_tasks: \u05db\u05d9\u05d5\u05dc \u05d1\u05e7\u05e8 \u05d4\u05d2\u05d6 \u05d5\u05d2\u05dc\u05d0\u05d9 \u05d4\u05d0\u05de\u05d5\u05e0\u05d9\u05d4 (\u05d4\u05ea\u05e7\u05d3\u05de\u05d5\u05ea: \u05d2\u05d6\u05d9\u05ea \u05de\u05ea\u05d5\u05d6\u05de\u05e0\u05ea 12/11) \u05d5\u05e4\u05e8\u05d5\u05d8\u05d5\u05e7\u05d5\u05dc \u05d5\u05e2\u05d3\u05d4 7 '+'\u05d5\u05dc\u05d7\u05e5 150 \u05d1\u05e8').ok === false && sc('routine-wa-assistant', true, '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4: \u05e4\u05d9\u05e0\u05d5\u05d9 \u05e0\u05d2\u05d3 \u05d4\u05e8\u05d5\u05d7, \u05dc\u05e4\u05d9 \u05e1\u05e7\u05d9\u05e8\u05ea ISO').ok === false);
  // 20/11/2026: the five real lines of 18-19/11/2026 (filing, drafts and a follow-up on the ammonia disposal papers) are not answers
  check('second check (20/11/2026): filing, a draft to a supplier and "re-check 1/3" about ammonia papers are not red (5 real lines)',
    ['הודעה קולית: תיוק תשובות למיילים של 17/11. דוח כמויות דודאים (xlsx) הועבר ל-08_פסולת/04_דיווחי כמויות שנתיים. תעודת שקילה אמוניה מסימקין: כפול של 24/06, ל-לא לתיוק',
      'טיוטה לסימקין: נשלח למיכאל נוסח לאישור (בצע/לא) בשרשור אישור פינוי שאריות אמוניה; תוקן תאריך 05/01/2026',
      'פינויי אמוניה סימקין: נבדקו תיקיות וארכיון אריה. 05/01: שטר מטען וטופס מלווה 3431 כבר בתיק; תויק מכתב סימקין 30/04. נשלחה למיכאל הצעה לטיוטה מתוקנת עם בצע/לא.',
      'תיקנתי למיכאל את השנה בפינויי האמוניה (2027 ל-2026, נבדק במייל), ושאלתי שוב על טיוטה מתוקנת לסימקין; נרשם לקח',
      'בדיקה חוזרת 1/3 סימקין אמוניה: סימקין שלחו 18/11 רק תעודת שקילה, מיכאל כבר החזיר באותו יום רשימת חוסרים. אין תשובה מאז. מחכה לסימקין, נקבעה בדיקה בעוד יומיים, בלי הודעה למיכאל.'
    ].every((l) => sc('routine-wa-assistant', true, l).ok === true));
  // 28/11/2026 (STATUS 255): the two real lines of 24/11 and 26/11 (agent_log, routine-wa-assistant) that turned red by mistake
  check('second check (28/11/2026): "re-check Simkin/ammonia: no answer since 18/11" and "taiyek: delivery note PDF" are not red (2 real lines)',
    ['בדיקה חוזרת סימקין/אמוניה: אין תשובה מאז 18/11; הצעת טיוטת תזכורת הוחזקה (מיכאל כתב ב-5 דק׳ האחרונות), נקבעה בדיקה בעוד שעה',
      'תייק: PDF תעודת משלוח וטופס מלווה של אלקון/נגב אקולוגיה (פינוי 26/11/2026) נשמר בתיקייה חדשה 08_פסולת/02_פסולת מסוכנת - פינויים/2026-11-26 - שמן מינרלי ואמוניה - נגב אקולוגיה, נבדק ברשימת התיקייה, ותשובה נשלחה למיכאל'
    ].every((l) => sc('routine-wa-assistant', true, l).ok === true)
    && sc('routine-wa-assistant', true, 'תייק נוהל אמוניה; סף אזעקה 25 ppm').ok === false && sc('routine-wa-assistant', true, 'בדיקה חוזרת סימקין/אמוניה: אין תשובה, דליפה בחדר המכונות, יש לפנות').ok === false);
  check('second check (20/11/2026): an answer stays red: plain ammonia answer, a draft with a figure, filing with an instruction, a re-check with a leak',
    sc('routine-wa-assistant', true, 'נשלחה תשובה על אמוניה בוואטסאפ').ok === false && sc('routine-wa-assistant', true, 'טיוטה לנוהל אמוניה: סף אזעקה 25 ppm').ok === false
    && sc('routine-wa-assistant', true, 'תויק נוהל אמוניה; יש ללבוש חליפה מלאה').ok === false && sc('routine-wa-assistant', true, 'בדיקה חוזרת 2/3: דליפת אמוניה בחדר המכונות, יש לפנות').ok === false
    && sc('routine-wa-assistant', true, 'תרגיל: חידוש אישור עבודה בגובה, תקנה 6(ג), אומת בנבו').ok === false);
  check('second check: an ammonia report without a second checker turns red, the reason first', (() => { const r = sc('wa-assistant', true, '\u05e0\u05e9\u05dc\u05d7\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05e2\u05dc ' + A + ' \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4'); return r.ok === false && r.line.indexOf('\u05d7\u05e1\u05e8 ' + SH) === 0; })());
  check('second check: a report that names the second checker passes as it is', sc('routine-wa-assistant', true, A + ': ' + SH + ' \u05d0\u05d5\u05e9\u05e8').ok === true);
  check('second check: "no second checker ran" is a skip, not a check', sc('wa-assistant', true, A + ', \u05dc\u05d0 \u05d4\u05e8\u05e6\u05ea\u05d9 ' + SH).ok === false);
  // 01/11/2026 (retro): "ללא בדיקה שנייה" is a skip like "ללא בודק שני"; "לא דילגתי על בודק שני" is a done check.
  check('second check: the wording "no second check" (בדיקה שנייה) is a skip, and "did not skip" is not', sc('wa-assistant', true, A + ' \u05dc\u05dc\u05d0 \u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05e0\u05d9\u05d9\u05d4').ok === false && sc('wa-assistant', true, A + ': \u05dc\u05d0 \u05d3\u05d9\u05dc\u05d2\u05ea\u05d9 \u05e2\u05dc ' + SH).ok === true);
  check('second check: the definite article is a skip too (הבדיקה השנייה, הבודק השני)', sc('wa-assistant', true, A + ' בלי הבדיקה השנייה').ok === false && sc('wa-assistant', true, A + ' דילגתי על הבודק השני').ok === false);
  check('second check: "could not verify to the end" counts as an attempt', sc('wa-assistant', true, A + ' \u05dc\u05d0 \u05d0\u05d9\u05de\u05ea\u05ea\u05d9 \u05e2\u05d3 \u05d4\u05e1\u05d5\u05e3').ok === true);
  check('second check: a law or regulation answer needs it too, "researcher" does not trigger', sc('wa-assistant', true, 'תקנות עבודה בגובה').ok === false && sc('wa-assistant', true, 'החוק קובע דבר').ok === false && sc('wa-assistant', true, 'חוקר המצאות').ok === true && sc('wa-assistant', true, 'תקנות: ' + SH).ok === true);
  check('second check: a refusal of a request is not an answer, even when it names ammonia', sc('wa-assistant', true, 'סירבתי למחוק נהלי ' + A).ok === true && sc('wa-assistant', true, 'לא נמחק נהל ' + A).ok === true);
  // 31/10/2026: a report that only says where a document is or how long it is valid is not a safety answer.
  check('second check: a validity and location answer about a procedure needs no second checker; a safety figure in it does', sc('routine-wa-assistant', true, '\u05e0\u05d5\u05d4\u05dc 26.04: \u05de\u05d4\u05d3\u05d5\u05e8\u05d4 16/10/2026, \u05d4\u05e0\u05ea\u05d9\u05d1 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d7\u05d9\u05e8\u05d5\u05dd').ok === true && sc('routine-wa-assistant', true, '\u05e0\u05d5\u05d4\u05dc 26.03: \u05ea\u05d5\u05e7\u05e3 \u05d5\u05d9\u05e6\u05d9\u05d0\u05d4 \u05d1-150 \u05d1\u05e8').ok === false && sc('routine-wa-assistant', true, '\u05d0\u05de\u05d5\u05e0\u05d9\u05d4: \u05e0\u05e9\u05dc\u05d7\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05e2\u05dc \u05d4\u05d3\u05dc\u05d9\u05e4\u05d4').ok === false);
  // 03/11/2026 (fault alert c5il): Michael declining a draft is not an answer; a built ammonia file before the check still is.
  check('second check: "Michael answered no, no draft was prepared" on ammonia is not red; a built file without a check, or a figure, is', sc('routine-wa-assistant', true, '\u05de\u05d9\u05db\u05d0\u05dc \u05e2\u05e0\u05d4 \u05dc\u05d0 \u05e2\u05dc \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e2\u05de\u05d5\u05e1 (\u05d2\u05dc\u05d0\u05d9 ' + A + '): \u05dc\u05d0 \u05d4\u05d5\u05db\u05e0\u05d4 \u05d8\u05d9\u05d5\u05d8\u05d4, \u05e0\u05e9\u05dc\u05d7 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05e6\u05e8').ok === true && sc('routine-wa-assistant', true, '\u05de\u05d9\u05db\u05d0\u05dc \u05d1\u05d9\u05e7\u05e9 Excel \u05e9\u05dc \u05d2\u05dc\u05d0\u05d9 ' + A + ': \u05e0\u05d1\u05e0\u05d4 \u05de-13.07 \u05d5\u05e0\u05e9\u05dc\u05d7').ok === false && sc('routine-wa-assistant', true, '\u05de\u05d9\u05db\u05d0\u05dc \u05e2\u05e0\u05d4 \u05dc\u05d0, ' + A + ' 35 ppm').ok === false);
  check('second check pairs (03/11/2026): three declines pass, three answers stay red', sc('routine-wa-assistant', true, 'מיכאל בחר לא על הטיוטה לספק גלאי ' + A).ok === true && sc('routine-wa-assistant', true, 'לא הוכנה טיוטה על נוהל ' + A + ', מיכאל ביקש לחכות').ok === true && sc('routine-wa-assistant', true, 'תקנות: מיכאל ענה לא').ok === true && sc('routine-wa-assistant', true, 'ענה לאחר בדיקה על ' + A).ok === false && sc('routine-wa-assistant', true, 'בחר לא, ' + A + ': פינוי ל-50 מטר').ok === false && sc('routine-wa-assistant', true, 'תקנות עבודה בגובה: נשלחה תשובה').ok === false);
  // 30/10/2026: a closing report with no Hebrew letter turns red (two Haiku summaries came out in English).
  check('language: an English report of the assistant turns red, the reason first', (() => { const r = languageGate({ agent: 'wa-assistant', ok: true, line: 'Answered the question about the ladder inspection' }); return r.ok === false && r.line.indexOf('\u05d4\u05d3\u05d5\u05d7 \u05dc\u05d0 \u05d1\u05e2\u05d1\u05e8\u05d9\u05ea') === 0; })());
  check('language: a Hebrew report, a short one, another agent and a red one are left alone', languageGate({ agent: 'wa-assistant', ok: true, line: '\u05e0\u05e9\u05dc\u05d7\u05d4 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc about NCR' }).ok === true && languageGate({ agent: 'wa-assistant', ok: true, line: 'done' }).ok === true && languageGate({ agent: 'routine-quotes', ok: true, line: 'English only report text here' }).ok === true && languageGate({ agent: 'wa-assistant', ok: false, line: 'English only report text here' }).line === 'English only report text here');
  check('second check: another topic, another agent and a report already red are left alone', sc('wa-assistant', true, '\u05d4\u05d3\u05e8\u05db\u05d5\u05ea').ok === true && sc('routine-quotes', true, A).ok === true && sc('wa-assistant', false, A).line === A);
  console.log('\n4f. server_state write only if the row is as it was read (30/10/2026, ideas-lab 12)');
  {
    delete state.promises; delete stateVer.promises;
    const first = await call({ op: 'promise', agent: 'wa-test', text: 'first promise text here' });
    check('cas: a key that does not exist yet is created', first.json.ok === true && JSON.parse(state.promises).length === 1, first.json);
    // another writer saves between our read and our write: its entry must survive and ours must be added
    raceOnce = (k) => { const l = JSON.parse(state[k]); l.push({ id: 'p-other', at: 'x', agent: 'other', text: 'saved meanwhile by another', status: 'open' }); state[k] = JSON.stringify(l); stateVer[k] = 'v-other'; };
    const second = await call({ op: 'promise', agent: 'wa-test', text: 'second promise text here' });
    const ids = JSON.parse(state.promises).map((x) => x.text);
    check('cas: a save in between is not overwritten (before: the old list was written over it)', second.json.ok === true && ids.length === 3 && ids.includes('saved meanwhile by another') && ids.includes('second promise text here'), ids);
    raceOnce = (k) => { const l = JSON.parse(state[k]); l.push({ id: 'p-late', at: 'x', agent: 'other', text: 'late entry by another', status: 'open' }); state[k] = JSON.stringify(l); stateVer[k] = 'v-late'; };
    const doneId = JSON.parse(state.promises)[0].id;
    const dn = await call({ op: 'promise_done', id: doneId, note: 'closed', quiet: true });
    const after = JSON.parse(state.promises);
    check('cas: promise_done also keeps a save made in between', dn.json.ok === true && after.some((x) => x.id === 'p-late') && after.find((x) => x.id === doneId).status !== 'open', after.map((x) => x.id + ':' + x.status));
    // a writer that always wins: the call gives up with a clear message instead of looping or overwriting
    let n = 0; const keep = state.promises;
    raceOnce = null;
    const orig = globalThis.fetch;
    globalThis.fetch = async (u, o = {}) => { if ((o.method || 'GET') === 'PATCH') { stateVer.promises = 'v-' + (++n); } return orig(u, o); };
    const lost = await call({ op: 'promise', agent: 'wa-test', text: 'never gets written text' });
    globalThis.fetch = orig;
    check('cas: five lost races = a clear "try again", nothing written', lost.json.ok === false && /conflict/.test(lost.json.error) && state.promises === keep && n === 5, [lost.json, n]);
    // retro 21/10/2026 (c): dev_inbox and agent_log go through the same cas
    state.agent_log = JSON.stringify([{ agent: 'x', at: '2026-11-01T00:00:00Z', ok: true, line: 'old' }]); stateVer.agent_log = 'v1';
    raceOnce = (k) => { if (k !== 'agent_log') return; const l = JSON.parse(state[k]); l.push({ agent: 'other', at: '2026-11-02T00:00:00Z', ok: true, line: 'saved meanwhile' }); state[k] = JSON.stringify(l); stateVer[k] = 'v-other'; };
    const ar = await call({ op: 'agent_report', agent: 'routine-quality', ok: true, line: '02/11/2026: the race test line' });
    const al = JSON.parse(state.agent_log).map((x) => x.line);
    check('cas: agent_report keeps a report saved in between (before: the second write dropped it)', ar.json.ok === true && al.includes('saved meanwhile') && al.some((x) => /race test line/.test(x)), { j: ar.json, al });
    const inboxBefore = state.dev_inbox;
    raceOnce = (k) => { if (k !== 'dev_inbox') return; const l = JSON.parse(state[k] || '[]'); l.push({ id: 'dev-other-1', at: new Date().toISOString(), agent: 'other', text: 'another request saved meanwhile', status: 'open' }); state[k] = JSON.stringify(l); stateVer[k] = 'v-dev-other'; };
    if (!state.dev_inbox) { state.dev_inbox = '[]'; stateVer.dev_inbox = 'v0'; }
    const dr = await call({ op: 'dev_request', agent: 'routine-quality', text: 'a new request for the race test, long enough to pass' });
    const di = JSON.parse(state.dev_inbox).map((x) => x.text);
    check('cas: dev_request keeps a request saved in between', dr.json.ok === true && di.includes('another request saved meanwhile') && di.some((x) => /race test/.test(x)), { j: dr.json, di });
    raceOnce = null; if (inboxBefore === undefined) delete state.dev_inbox; else state.dev_inbox = inboxBefore;
    // 12/11/2026 (ideas-lab 12, one key per PR): the promise a dev request adds goes through stateCas too. A promise the
    // assistant saves between our read and our write is kept (before: the old list was written over it).
    { const pBefore = state.promises, pVer = stateVer.promises;
      state.promises = '[]'; stateVer.promises = 'v-pr0';
      let hit = 0; const racer = (k) => { if (k !== 'promises') { raceOnce = racer; return; } hit++; state[k] = JSON.stringify([{ id: 'p-meanwhile', at: new Date().toISOString(), agent: 'wa-assistant', text: 'a promise saved meanwhile', status: 'open' }]); stateVer[k] = 'v-pr-other'; };
      raceOnce = racer;
      const pr = await call({ op: 'dev_request', agent: 'routine-quality', text: 'a request whose promise races another, long enough to pass' });
      raceOnce = null;
      const pl = JSON.parse(state.promises).map((x) => x.text);
      check('cas: dev_request keeps a promise saved in between (before: the promise list was written over it)', pr.json.ok === true && hit === 1 && pl.includes('a promise saved meanwhile') && pl.length === 2, { j: pr.json, pl, hit });
      if (pBefore === undefined) { delete state.promises; delete stateVer.promises; } else { state.promises = pBefore; stateVer.promises = pVer; }
    }
    // 11/11/2026 (ideas-lab 12, one key per PR): worker_jobs. A job saved between our read and our write is kept.
    { const { WORKERS } = await import('./_build/routine-db.mjs');
      const jobsBefore = state.worker_jobs, jobsVer = stateVer.worker_jobs;
      state.worker_jobs = '[]'; stateVer.worker_jobs = 'v-wj0';
      raceOnce = (k) => { if (k !== 'worker_jobs') return; state[k] = JSON.stringify([{ id: 'job-other-1', at: new Date().toISOString(), agent: 'other', worker: WORKERS[1], task: 'another job saved meanwhile', status: 'open' }]); stateVer[k] = 'v-wj-other'; };
      const wr = await call({ op: 'worker_now', agent: 'routine-wa-assistant', worker: WORKERS[2], task: '\u05dc\u05d1\u05d3\u05d5\u05e7 \u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8 \u05dc\u05de\u05e8\u05d5\u05e5' });
      const wj = JSON.parse(state.worker_jobs).map((x) => x.task);
      check('cas: worker_now keeps a job saved in between (before: the second write dropped it)', wr.json.ok === true && raceOnce === null && wj.includes('another job saved meanwhile') && wj.length === 2, { j: wr.json, wj });
      raceOnce = null; if (jobsBefore === undefined) { delete state.worker_jobs; delete stateVer.worker_jobs; } else { state.worker_jobs = jobsBefore; stateVer.worker_jobs = jobsVer; }
    }
    // 11/11/2026 (ideas-lab 12): second_gate. Another stopped answer is counted between our read and our write. Before,
    // both wrote n=2 and the third stop inside ten minutes was not released; now the count is redone on the newer row.
    const sgBefore = state.second_gate, sgVer = stateVer.second_gate;
    state.second_gate = JSON.stringify({ n: 1, at: new Date(Date.now() - 60000).toISOString(), total: 1, released: 0 }); stateVer.second_gate = 'v-sg1';
    raceOnce = (k) => { if (k !== 'second_gate') return; state[k] = JSON.stringify({ n: 2, at: new Date(Date.now() + 5000).toISOString(), total: 2, released: 0 }); stateVer[k] = 'v-sg2'; };
    const sgr = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05e2\u05dc\u05d5\u05dc \u05dc\u05d9\u05e4\u05d5\u05dc \u05dc\u05d9\u05d5\u05ea\u05e8 \u05de-2 \u05de\u05d8\u05e8 (\u05ea\u05e7\u05e0\u05d4 1)' });
    const sgs = JSON.parse(state.second_gate);
    check('cas: second_gate counts a stop saved in between, so the third stop inside ten minutes is released (before: n=2 was written over n=2)', raceOnce === null && sgs.total === 3 && sgs.released === 1 && sgs.n === 0, { sgs, j: sgr.json });
    // 11/11/2026 (the wide trial's review): the count never saves (the row changes on every try): the valve stays shut
    state.second_gate = JSON.stringify({ n: 2, at: new Date(Date.now() - 60000).toISOString(), total: 2, released: 0 }); stateVer.second_gate = 'v-sg3';
    let sgN = 0; const racer = (k) => { if (k !== 'second_gate') return; sgN++; stateVer[k] = 'v-sgr' + sgN; raceOnce = racer; }; raceOnce = racer;
    const sgu = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: '\u05e2\u05dc\u05d5\u05dc \u05dc\u05d9\u05e4\u05d5\u05dc \u05dc\u05d9\u05d5\u05ea\u05e8 \u05de-2 \u05de\u05d8\u05e8 (\u05ea\u05e7\u05e0\u05d4 1)' });
    raceOnce = null;
    check('cas: a third stop whose count could not be saved is not released (the answer is stopped, nothing saved)', sgu.status === 400 && sgN >= 2 && JSON.parse(state.second_gate).released === 0, { sgN, j: sgu.json });
    raceOnce = null; if (sgBefore === undefined) { delete state.second_gate; delete stateVer.second_gate; } else { state.second_gate = sgBefore; stateVer.second_gate = sgVer; }
  }

  // 02/11/2026 (retro 22/10/2026 (a)): a retried office_ask / drill_ask for a row that already fired does not fire again
  {
    const { askDupOf, askDupQuery } = await import('./_build/routine-db.mjs');
    const E2 = { ...ENV, ASSISTANT_FIRE_URL: 'https://api.anthropic.com/v1/claude_code/routines/trig_A/fire', ASSISTANT_FIRE_TOKEN: 't' };
    const f0 = globalThis.fetch, logs = [];
    globalThis.fetch = async (u, o = {}) => {
      const su = String(u);
      if (su.startsWith(SB + '/rest/v1/notifications_log') && (o.method || 'GET') === 'POST') { JSON.parse(o.body).forEach((r) => logs.push(r)); return new Response('', { status: 201 }); }
      const m = /event_type=eq\.(owner_in|drill_in)&channel=eq\.(office|drill)&payload->>row=eq\.([^&]*)/.exec(su);
      if (m) return new Response(JSON.stringify(logs.filter((r) => r.event_type === m[1] && r.channel === m[2] && r.payload.row === decodeURIComponent(m[3])).map((r) => ({ payload: r.payload }))), { status: 200 });
      return f0(u, o);
    };
    try {
      for (const [op, row, ev] of [['office_ask', 'dupRow01', 'owner_in'], ['drill_ask', 'drill-dup01', 'drill_in']]) {
        fires.length = 0;
        const callE = async (b) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(b) }), env: E2 }); return r.json(); };
        const a = await callE({ op, agent: 'routine-chat-relay', row, text: 'q' });
        const b = await callE({ op, agent: 'routine-chat-relay', row, text: 'q' });
        const mine = logs.filter((r) => r.event_type === ev && r.payload.row === row);
        check(op + ': a retry of the same row fires once, logs once, and answers ok with the first session (retro 22/10/2026 (a))',
          a.ok && !a.dup && b.ok && b.dup === true && fires.length === 1 && mine.length === 1 && mine[0].payload.session === fireSession && b.fired.session === fireSession, { a, b, fires: fires.length, mine });
      }
      // 21/11/2026 (idea 31): a golden question runs at most twice on its day (the round and one retry)
      {
        const { goldOf, goldSameCount, GOLD_DAY_MAX } = await import('./_build/routine-db.mjs');
        const gm = globalThis.fetch;
        globalThis.fetch = async (u, o = {}) => {
          const su = String(u), lm = /event_type=eq\.drill_in&channel=eq\.drill&payload->>row=like\.([^&]*)/.exec(su);
          if (lm) { const pre = decodeURIComponent(lm[1]).replace(/\*$/, ''); return new Response(JSON.stringify(logs.filter((r) => r.event_type === 'drill_in' && r.payload.row.startsWith(pre)).map((r) => ({ payload: r.payload }))), { status: 200 }); }
          return gm(u, o);
        };
        try {
          fires.length = 0;
          const callG = async (row) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify({ op: 'drill_ask', agent: 'dev-fire', row, text: 'q' }) }), env: E2 }); return r.json(); };
          const g1 = await callG('drill-gold-261121-g1'), g1b = await callG('drill-gold-261121-g1b-fix'), g1c = await callG('drill-gold-261121-g1c-fix'), g1d = await callG('drill-gold-261121-g1d');
          const g10 = await callG('drill-gold-261121-g10'), other = await callG('drill-gold-261122-g1'), plain = await callG('drill-261121-x1');
          const big = await callG('drill-gold-261121-G1'), zero = await callG('drill-gold-261121-g01'), odd = await callG('drill-gold-261121-g1-retry');
          check('golden: a question runs once a day; a re-run after a fix (row -fix) once more; a second plain run and a second fix re-run are refused with no fire (idea 46, 29/11/2026)',
            GOLD_DAY_MAX === 1 && g1.ok && g1b.ok && !g1c.ok && !g1d.ok && /already ran 1 time as a re-run after a fix/.test(g1c.error || '') && /already ran 1 time on/.test(g1d.error || '') && g10.ok && other.ok && plain.ok && fires.length === 5, { g1, g1b, g1c, g1d, g10, other, plain, fires: fires.length });
          check('golden: a capital G, a leading zero or a row outside the pattern does not step around the count (security review 21/11/2026)', !big.ok && !zero.ok && !odd.ok && /already ran/.test(big.error || '') && /already ran/.test(zero.error || '') && /a golden row is/.test(odd.error || '') && fires.length === 5, { big, zero, odd });
          // 29/11/2026 (idea 46, pairs): the -fix mark is read from the row; 3 rows that must read as a fix re-run, 3 that must not
          check('golden: a row names a fix re-run only with a letter and -fix: 3 match, 3 do not, hostile ones get no free run (idea 46, 29/11/2026)',
            goldOf('drill-gold-261121-g1b-fix').fix === true && goldOf('drill-gold-261121-g10c-fix-2').fix === true && goldOf('drill-gold-261121-G1b-FIX').fix === true
            && goldOf('drill-gold-261121-g1b').fix === false && goldOf('drill-gold-261121-g1').fix === false && goldOf('drill-gold-261121-g1b-x').fix === false
            && goldOf('drill-gold-261121-g1-fix') === null && goldOf('drill-gold-261121-g1-fix-b') === null && goldOf('drill-gold-261121-gfix') === null);
          check('golden: g1 and g10 are different questions, a letter or a tail is the same question, a training drill is not golden',
            goldOf('drill-gold-261121-g10').q === 'g10' && goldOf('drill-gold-261115-g4e-1755').q === 'g4' && goldOf('drill-gold-261121-g1c').q === 'g1' && goldOf('drill-261121-x1') === null && goldOf('drill-gold-261121-x') === null
            // real rows from notifications_log (drill_in, 14/11 to 21/11/2026)
            && goldOf('drill-gold-261115-g4e-1755').day === '261115' && goldOf('drill-gold-261119-g2c').q === 'g2' && goldOf('drill-gold-261116-g10c').q === 'g10'
            && goldOf('drill-261120-pm10') === null && goldOf('drill-261115-ops-01') === null && goldOf('drill-261114-5b') === null
            && goldSameCount([{ payload: { row: 'drill-gold-261121-g1', session: 's' } }, { payload: { row: 'drill-gold-261121-g1b', session: null } }, { payload: { row: 'drill-gold-261121-g10', session: 's' } }, { payload: { row: 'drill-gold-261120-g1', session: 's' } }], { day: '261121', q: 'g1' }) === 1 && goldSameCount(null, { day: '1', q: 'g1' }) === 0);
          // 12/12/2026: the one-day exception. -eff counts apart, only on 261212; on any other day it is an ordinary row
          check('golden: -eff is a separate run only on 261212 (one-day exception, 12/12/2026): 3 match, 4 do not',
            goldOf('drill-gold-261212-g1c-eff').eff === true && goldOf('drill-gold-261212-g12d-eff').eff === true && goldOf('drill-gold-261212-G3c-EFF').eff === true
            && goldOf('drill-gold-261213-g1c-eff').eff === false && goldOf('drill-gold-261212-g1c-fix').eff === false && goldOf('drill-gold-261212-g1c').eff === false && goldOf('drill-gold-261212-g1-eff') === null
            && goldSameCount([{ payload: { row: 'drill-gold-261212-g1b-fix', session: 's' } }, { payload: { row: 'drill-gold-261212-g1', session: 's' } }], goldOf('drill-gold-261212-g1c-eff')) === 0
            && goldSameCount([{ payload: { row: 'drill-gold-261212-g1c-eff', session: 's' } }], goldOf('drill-gold-261212-g1d-eff')) === 1);
        } finally { globalThis.fetch = gm; }
      }
      check('askDup: a line with no session (the fire failed) does not block a retry', askDupOf([{ payload: { row: 'x', session: null } }]) === null && askDupOf(null) === null && askDupOf([{ payload: { session: 's1' } }]).session === 's1');
      check('askDup: the row goes into the query encoded, and only after OFFICE_ROW/DRILL_ROW', /payload->>row=eq\.ab_c-1&/.test(askDupQuery('owner_in', 'office', 'ab_c-1')));
    } finally { globalThis.fetch = f0; }
  }

  // 02/11/2026 (retro 22/10/2026 (e)): the sign_request handler itself, with the WhatsApp question failing. Until now only
  // a source check (sign-test.mjs 7) said the request is marked failed; here it runs, and Michael's answer that arrives
  // between the read and the write is not overwritten.
  {
    console.log('\nsign_request handler, the question not sent (retro 22/10/2026 (e))');
    const E = { ...ENV, META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 'm' };
    const f0 = globalThis.fetch, g0 = graph, metaSends = [], logs = [];
    graph = async (u) => {
      if (/:\/content$/.test(u)) return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      return new Response(JSON.stringify({ id: 'I1', file: {}, size: 3 }), { status: 200 });
    };
    globalThis.fetch = async (u, o = {}) => {
      const su = String(u);
      if (su.startsWith(SB + '/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000001' } } }]), { status: 200 });
      if (su.startsWith('https://graph.facebook.com/v25.0/P/')) { metaSends.push(su); return new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }); }
      if (su.startsWith(SB + '/rest/v1/notifications_log') && (o.method || 'GET') === 'POST') { JSON.parse(o.body).forEach((r) => logs.push(r)); return new Response('', { status: 201 }); }
      return f0(u, o);
    };
    try {
      delete state.sign_requests; delete stateVer.sign_requests;
      state.wa_owner_in_at = new Date().toISOString();
      const req = { op: 'sign_request', agent: 'routine-wa-assistant', why: 'test of a failed question', path: '99_x/permit.pdf' };
      const a = await call(req, 'k-123', 'POST', E);
      const list = JSON.parse(state.sign_requests || '[]');
      const mine = list.find((x) => x && x.id === a.json.id);
      check('sign_request: the question failed = the reply says not sent, and the request is marked failed (not left pending)',
        a.json.ok === false && a.json.created === true && a.json.sent === false && mine && mine.status === 'failed' && metaSends.length > 0, { a: a.json, list, metaSends: metaSends.length });
      check('sign_request: the failed question is logged as whatsapp_error with its ref', logs.some((r) => r.channel === 'whatsapp_error' && r.payload.ref === 'sign:' + a.json.id), logs.map((r) => r.channel));
      const b = await call(req, 'k-123', 'POST', E);
      check('sign_request: after a failed question, the next request on the same file creates a new one (not "already waiting")', b.json.created === true && b.json.id !== a.json.id, b.json);
      // Michael's answer lands between the handler's read and its write: the first PATCH loses, the row is not overwritten
      delete state.sign_requests; delete stateVer.sign_requests;
      let n = 0;
      raceOnce = null;
      const realPatchRace = (kk) => { if (kk !== 'sign_requests') return; const l = JSON.parse(state.sign_requests); l.forEach((x) => { x.status = 'done'; }); state.sign_requests = JSON.stringify(l); stateVer.sign_requests = 'v-michael'; n++; };
      const f1 = globalThis.fetch;
      globalThis.fetch = async (u, o = {}) => { if (String(u).startsWith('https://graph.facebook.com/v25.0/P/') && !raceOnce && n === 0) raceOnce = realPatchRace; return f1(u, o); };
      const c = await call(req, 'k-123', 'POST', E);
      globalThis.fetch = f1;
      const after = JSON.parse(state.sign_requests || '[]').find((x) => x && x.id === c.json.id);
      check('sign_request: Michael\'s answer saved meanwhile stays (only a request still pending is marked failed)', n === 1 && after && after.status === 'done' && c.json.sent === false, { c: c.json, after, n });
    } finally { globalThis.fetch = f0; graph = g0; raceOnce = null; delete state.sign_requests; delete state.wa_owner_in_at; }
  }

  // 24/11/2026 (dev-20261124130849-gd49): Michael tapped a sign_offer button on a file that already had a request
  // waiting; sign_request answered created:false and he got nothing. His own ask (agent wa-hook-sign) now gets the
  // document and the question again with the same ref; another agent's repeat still sends nothing.
  {
    console.log('\nsign_request on a file already waiting: sent again to Michael (24/11/2026)');
    const { SIGN_AGAIN_HEAD } = await import('./_build/routine-db.mjs');
    const E = { ...ENV, META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 'm' };
    const f0 = globalThis.fetch, g0 = graph, metaSends = [];
    graph = async (u) => {
      if (/:\/content$/.test(u)) return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      return new Response(JSON.stringify({ id: 'I1', file: {}, size: 3 }), { status: 200 });
    };
    globalThis.fetch = async (u, o = {}) => {
      const su = String(u);
      if (su.startsWith(SB + '/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000001' } } }]), { status: 200 });
      if (su.startsWith('https://graph.facebook.com/v25.0/P/')) { metaSends.push({ u: su, b: String(o.body || '') }); return new Response(JSON.stringify({ id: 'MEDIA1', messages: [{ id: 'wamid.X' + metaSends.length }] }), { status: 200 }); }
      if (su.startsWith(SB + '/rest/v1/notifications_log') && (o.method || 'GET') === 'POST') return new Response('', { status: 201 });
      return f0(u, o);
    };
    try {
      delete state.sign_requests; delete stateVer.sign_requests;
      state.wa_owner_in_at = new Date().toISOString();
      const a = await call({ op: 'sign_request', agent: 'routine-wa-assistant', why: 'first request', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
      const n1 = metaSends.length;
      const rep = await call({ op: 'sign_request', agent: 'routine-wa-assistant', why: 'asking again', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
      const n2 = metaSends.length;
      const tap = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap on the offer', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
      const n3 = metaSends.length, list = JSON.parse(state.sign_requests || '[]');
      const qBody = (metaSends[n3 - 1] || {}).b || '';
      check('first ask: created and sent', a.json.created === true && a.json.sent === true && n1 > 0, a.json);
      check('another agent asking again on the same file: nothing sent (as before)', rep.json.created === false && !rep.json.sent && n2 === n1, { rep: rep.json, n1, n2 });
      check('Michael\'s own ask on that file: the same id, sent again (document and question), one request in the list',
        tap.json.ok === true && tap.json.id === a.json.id && tap.json.created === false && tap.json.again === true && tap.json.sent === true && n3 - n2 >= n1 && list.length === 1 && list[0].status === 'pending', { tap: tap.json, n2, n3, list });
      check('the question sent again opens with "sending again" and his last message is the question (ref sign:<id>)',
        qBody.includes(SIGN_AGAIN_HEAD.slice(0, 12)) && JSON.stringify(state.wa_last_out || '').includes('sign:' + a.json.id), { qBody: qBody.slice(150, 450), last: JSON.stringify(state.wa_last_out || '').slice(0, 300) });
      const tapR = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap on an offer with a reply', path: '06_x/cert.pdf', reply_to: 'AAMkAD' + 'x'.repeat(60), reply_mail_to: 'a@b.co', reply_subject: 'RE: cert' }, 'k-123', 'POST', E);
      const lr = JSON.parse(state.sign_requests || '[]');
      check('a request saved without a reply gets the reply the re-ask carries (Rotem, 24/11/2026)', tapR.json.recent === true && lr.length === 1 && lr[0].reply && lr[0].reply.to === 'a@b.co' && lr[0].reply.subject === 'RE: cert', { tapR: tapR.json, e: lr[0] });
      const n4 = metaSends.length, tap2 = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a second tap at once', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
      check('a second ask within 2 minutes sends nothing more (security review: the agent name is self-declared)', tap2.json.recent === true && metaSends.length === n4, { tap2: tap2.json, n4, n5: metaSends.length });
      const st = JSON.parse(state.sign_requests); st[0].page = 2; st[0].again_at = '2026-01-01T00:00:00Z'; state.sign_requests = JSON.stringify(st);
      await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap later on', path: '06_x/cert.pdf' }, 'k-123', 'POST', E);
      const b6 = (metaSends[metaSends.length - 1] || {}).b || '';
      check('the question sent again names the place saved in the request (page 2), not one found now (security review)', b6.includes('\u05d1\u05e2\u05de\u05d5\u05d3 2'), b6.slice(150, 600));
      // 24/11/2026 (Michael: "make it smoother"): sign_offer on ONE file goes straight to the question, as his tap would;
      // and an offer that carries the original mail adds it to the request already waiting (the Rotem note, saved without it)
      const st2 = JSON.parse(state.sign_requests); st2[0].again_at = '2026-01-01T00:00:00Z'; delete st2[0].reply; state.sign_requests = JSON.stringify(st2); // a request saved without the mail, as the Rotem one
      delete state.sign_pick;
      const MID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAA=';
      const n7 = metaSends.length;
      const off = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'sign and reply to the sender', paths: ['06_x/cert.pdf'], reply_to: MID, reply_mail_to: 'lab@example.co.il', reply_subject: 'cert' }, 'k-123', 'POST', E);
      const st3 = JSON.parse(state.sign_requests || '[]');
      const qb = (metaSends[metaSends.length - 1] || {}).b || '';
      check('sign_offer on one file: straight to the question (direct), no list saved, the same request', off.json.ok === true && off.json.direct === true && off.json.id === a.json.id && !('sign_pick' in state) && metaSends.length > n7, { off: off.json, pick: state.sign_pick });
      check('the request already waiting now carries the original mail, and the question names the recipient', st3.length === 1 && st3[0].reply && st3[0].reply.id === MID && st3[0].reply.to === 'lab@example.co.il' && qb.includes('lab@example.co.il'), { st3, qb: qb.slice(200, 700) });
      delete state.sign_pick;
      const two = await call({ op: 'sign_offer', agent: 'routine-wa-assistant', why: 'two files', paths: ['06_x/a.pdf', '06_x/b.pdf'] }, 'k-123', 'POST', E);
      check('sign_offer on two files: the list with buttons, as before', two.json.ok === true && !two.json.direct && two.json.offered === 2 && 'sign_pick' in state, two.json);
    } finally { globalThis.fetch = f0; graph = g0; delete state.sign_requests; delete state.wa_owner_in_at; delete state.sign_pick; }
  }

  // 17/12/2026 (security review of PR 3612): sign_request and the file hash. No bytes read = no question and nothing saved;
  // sent again = the saved hash is renewed only after the document reached Michael.
  {
    console.log('\nsign_request: the hash of the bytes sent (17/12/2026)');
    const E = { ...ENV, META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 'm' };
    const f0 = globalThis.fetch, g0 = graph, metaSends = [];
    const hx = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b))).map((x) => x.toString(16).padStart(2, '0')).join('');
    const B1 = new Uint8Array([1, 2, 3]), B2 = new Uint8Array([9, 9, 9, 9]);
    let content = null, metaOk = true; // content: the bytes Graph returns (null = the read fails)
    graph = async (u) => {
      if (/:\/content$/.test(u)) return content ? new Response(content, { status: 200 }) : new Response('{}', { status: 500 });
      return new Response(JSON.stringify({ id: 'I1', file: {}, size: 3 }), { status: 200 });
    };
    globalThis.fetch = async (u, o = {}) => {
      const su = String(u);
      if (su.includes('server_state?key=eq.wa_owner_in_at')) return new Response(JSON.stringify([{ value: new Date().toISOString() }]), { status: 200 }); // Michael's window is open
      if (su.startsWith(SB + '/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000001' } } }]), { status: 200 });
      if (su.startsWith('https://graph.facebook.com/v25.0/P/')) { metaSends.push({ u: su, b: String(o.body || '') }); return metaOk ? new Response(JSON.stringify({ id: 'MEDIA1', messages: [{ id: 'wamid.H' + metaSends.length }] }), { status: 200 }) : new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }); }
      if (su.startsWith(SB + '/rest/v1/notifications_log') && (o.method || 'GET') === 'POST') return new Response('', { status: 201 });
      return f0(u, o);
    };
    try {
      delete state.sign_requests; delete stateVer.sign_requests;
      state.wa_owner_in_at = new Date().toISOString();
      // (1) a new request whose file could not be read: no question, nothing saved, Michael is told
      content = null; metaOk = true;
      const a = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'file unreadable', path: '06_x/h1.pdf' }, 'k-123', 'POST', E);
      const sent = metaSends.map((m) => m.b).join('\n');
      check('file not read: not ok, not sent, nothing saved in sign_requests', a.json.ok === false && a.json.sent === false && !JSON.parse(state.sign_requests || '[]').length, { a: a.json, st: state.sign_requests });
      check('file not read: no signature question went out (no buttons, no ref sign:), only a note that the file was not sent', metaSends.length >= 1 && !/sign:s/.test(sent) && !/"buttons"|interactive/.test(sent) && a.json.told === true, { n: metaSends.length, told: a.json.told });
      // (2) a good read: the hash of those bytes is saved with the request
      content = B1; metaSends.length = 0;
      const b = await call({ op: 'sign_request', agent: 'routine-wa-assistant', why: 'first', path: '06_x/h2.pdf' }, 'k-123', 'POST', E);
      let cur = JSON.parse(state.sign_requests || '[]').find((x) => x && x.id === b.json.id);
      check('a good read: the request keeps the SHA-256 of the bytes sent', b.json.sent === true && cur && cur.sha256 === await hx(B1), { b: b.json, cur });
      // (3) sent again, the file replaced, but the document did NOT reach Michael: the earlier hash stays
      content = B2; metaOk = false;
      const st = JSON.parse(state.sign_requests); st[0].again_at = '2026-01-01T00:00:00Z'; state.sign_requests = JSON.stringify(st);
      const c = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap on the offer, document fails', path: '06_x/h2.pdf' }, 'k-123', 'POST', E);
      cur = JSON.parse(state.sign_requests).find((x) => x && x.id === b.json.id);
      check('sent again, document failed: the earlier hash stays (his yes signs only the file he saw)', c.json.again === true && cur.sha256 === await hx(B1) && cur.status === 'pending', { c: c.json, cur });
      // (4) sent again and the document reached him: the hash is the new bytes
      metaOk = true; state.wa_owner_in_at = new Date().toISOString();
      const st2 = JSON.parse(state.sign_requests); st2[0].again_at = '2026-01-01T00:00:00Z'; state.sign_requests = JSON.stringify(st2);
      const d = await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap on the offer, document delivered', path: '06_x/h2.pdf' }, 'k-123', 'POST', E);
      cur = JSON.parse(state.sign_requests).find((x) => x && x.id === b.json.id);
      check('sent again, document delivered: the hash is renewed to the bytes now sent', d.json.again === true && d.json.doc === 'sent' && cur.sha256 === await hx(B2), { d: d.json, cur });
      // (5) sent again with the read failing: the earlier hash stays, the request is not unchecked
      content = null;
      const st3 = JSON.parse(state.sign_requests); st3[0].again_at = '2026-01-01T00:00:00Z'; state.sign_requests = JSON.stringify(st3);
      await call({ op: 'sign_request', agent: 'wa-hook-sign', why: 'a tap on the offer, file unreadable', path: '06_x/h2.pdf' }, 'k-123', 'POST', E);
      cur = JSON.parse(state.sign_requests).find((x) => x && x.id === b.json.id);
      check('sent again, file unreadable: the saved hash is not dropped', cur.sha256 === await hx(B2), cur);
    } finally { globalThis.fetch = f0; graph = g0; delete state.sign_requests; delete state.wa_owner_in_at; }
  }

  // 02/11/2026 (Michael in the assistant's chat: "do it: yes, build it"; DECISIONS 02/11/2026): mail_forward
  {
    console.log('\nmail_forward: a forward draft with every attachment (flow 11)');
    const { forwardRequest, OD_FORWARD, OD_AUTO_DIRS: DIRS } = await import('./_build/routine-db.mjs');
    const ID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAAAa1234567890abcdef';
    const r = forwardRequest({ message_id: ID, subject: 'RE: x', to: 'worker6@tapugan.co.il', comment: 'שרון, מצורף.\nמיכאל <x>' });
    const j = r.file && JSON.parse(r.file);
    check('forwardRequest: the file holds the mail id, the recipients for createForward and the comment as rtl html (escaped)',
      j && j.id === ID && j.forward_body.toRecipients[0].emailAddress.address === 'worker6@tapugan.co.il' && /^<div dir="rtl"/.test(j.forward_body.comment) && /<br>/.test(j.forward_body.comment) && /&lt;x&gt;/.test(j.forward_body.comment), j);
    { // 15/11/2026 (Michael: "\u05d0\u05d9\u05df \u05d7\u05ea\u05d9\u05de\u05d4 \u05e0\u05d5\u05e8\u05de\u05dc\u05d9\u05ea \u05d1\u05de\u05d4 \u05e9\u05e9\u05dc\u05d7\u05ea\u05d9 \u05db\u05d1\u05e8"): the forward carries his signature, in Arial 14px, the typed name dropped
      const { SITE: S2 } = await import('./_build/_site.mjs').catch(() => ({ SITE: null }));
      const first = S2 ? S2.owner.split(' ')[0] : '\u05de\u05d9\u05db\u05d0\u05dc';
      const c = (txt) => JSON.parse(forwardRequest({ message_id: ID, subject: 'RE: x', to: 'a@b.co', comment: txt }).file).forward_body.comment;
      const a = c('\u05e9\u05dc\u05d5\u05de\u05d9, \u05dc\u05e2\u05d9\u05d5\u05e0\u05da. ' + first), b2 = c('\u05e9\u05dc\u05d5\u05de\u05d9, \u05dc\u05e2\u05d9\u05d5\u05e0\u05da.\n\u05ea\u05d5\u05d3\u05d4,\n' + first), e = c('');
      const sig = S2 ? S2.signature : '';
      check('pairs: mail_forward ends with the signature in Arial 14px; "<text> ' + first + '", "\u05ea\u05d5\u05d3\u05d4,/' + first + '" and an empty comment all get it, the typed name gone; "' + first + ' <x>" kept as written',
        [a, b2, e].every((h) => h.includes('font-family:Arial') && h.includes('font-size:14px') && (!sig || h.endsWith(sig + '</div>')))
        && a.startsWith('<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px">\u05e9\u05dc\u05d5\u05de\u05d9, \u05dc\u05e2\u05d9\u05d5\u05e0\u05da.' + (sig ? sig.slice(0, 5) : ''))
        && !/\u05ea\u05d5\u05d3\u05d4/.test(b2.split(sig || '\u0000')[0]) && /&lt;x&gt;/.test(j.forward_body.comment), [a.slice(0, 160), b2.slice(0, 160)]);
    }
    check('forwardRequest: a bad id, an id with "/", no subject, no recipient, more than 5, or a 2001-character comment = refused',
      !!forwardRequest({ message_id: 'short', subject: 'x y', to: 'a@b.co' }).error && !!forwardRequest({ message_id: ID, subject: 'x y', to: '' }).error && !!forwardRequest({ message_id: ID + '/x', subject: 'x y', to: 'a@b.co' }).error && !!forwardRequest({ message_id: ID, to: 'a@b.co' }).error
      && !!forwardRequest({ message_id: ID, subject: 'x y', to: 'a@b.co;c@d.co;e@f.co;g@h.co;i@j.co;k@l.co' }).error && !!forwardRequest({ message_id: ID, subject: 'x y', to: 'a@b.co', comment: 'x'.repeat(2001) }).error);
    { // mail_bundle (25/11/2026, flow 12): one draft with the attachments of several mails
      const { bundleRequest, OD_BUNDLE, BUNDLE_MAX } = await import('./_build/routine-db.mjs');
      const ID2 = ID.replace('1234567890', '0987654321');
      const ok = bundleRequest({ ids: [ID, ID2], subjects: ['\u05de\u05e4\u05d5\u05ea 1', '\u05de\u05e4\u05d5\u05ea 2'], to: 'a@tapugan.co.il; b@tapugan.co.il', comment: 'x <y>' });
      const bj = ok.file && JSON.parse(ok.file);
      check('bundleRequest: the file holds ids, subjects, recipients, subject (the first subject when none given), the comment as escaped rtl html and mode attach',
        bj && bj.ids.length === 2 && bj.subjects.length === 2 && bj.to === 'a@tapugan.co.il;b@tapugan.co.il' && bj.subject === bj.subjects[0] && /^<div dir="rtl"/.test(bj.comment) && /&lt;y&gt;/.test(bj.comment) && bj.mode === 'attach', bj);
      const bad = (o) => !!bundleRequest(Object.assign({ ids: [ID, ID2], subjects: ['aa', 'bb'], to: 'a@b.co' }, o)).error;
      check('bundleRequest: one id, more than ' + BUNDLE_MAX + ', a repeated id, an id with "/", subjects of a different count, no recipient, 6 recipients or a 2001-character comment = refused',
        bad({ ids: [ID], subjects: ['aa'] }) && bad({ ids: Array(BUNDLE_MAX + 1).fill(ID), subjects: Array(BUNDLE_MAX + 1).fill('aa') }) && bad({ ids: [ID, ID] }) && bad({ ids: [ID, ID2 + '/x'] })
        && bad({ subjects: ['aa'] }) && bad({ to: '' }) && bad({ to: 'a@b.co;c@d.co;e@f.co;g@h.co;i@j.co;k@l.co' }) && bad({ comment: 'x'.repeat(2001) }));
      check('the bundle folder is its own automation folder (index 9), so no other op writes there', OD_BUNDLE.endsWith(DIRS[9]) && OD_BUNDLE.indexOf(OD_AUTO_DIRS[0]) < 0);
    }
    check('the forward folder is its own automation folder (index 7), so no other op writes there', OD_FORWARD.endsWith(DIRS[7]) && /העברות/.test(OD_FORWARD));
    const g0 = graph, puts = [];
    graph = async (u, o = {}) => {
      if (/\/me\/messages\//.test(u)) return u.includes(encodeURIComponent(ID)) ? new Response(JSON.stringify({ subject: 'RE: x', hasAttachments: true }), { status: 200 }) : new Response('{}', { status: 404 });
      if ((o.method || 'GET') === 'PUT') { puts.push(decodeURIComponent(u)); return new Response(JSON.stringify({ size: 300 }), { status: 201 }); }
      return new Response('{}', { status: 404 });
    };
    try {
      const A = { op: 'mail_forward', agent: 'routine-wa-assistant', why: 'Michael asked to forward the maps to Sharon', message_id: ID, subject: 'RE: x', to: 'worker6@tapugan.co.il' };
      const ok1 = await call(A);
      check('mail_forward: one request file in the forward folder, the subject and attachments in the answer', ok1.json.ok === true && puts.length === 1 && puts[0].includes(OD_FORWARD) && ok1.json.attachments === true && ok1.json.subject === 'RE: x', { j: ok1.json, puts });
      const noWhy = await call(Object.assign({}, A, { why: '' }));
      const extra = await call(Object.assign({}, A, { approved: 'בצע' }));
      const missing = await call(Object.assign({}, A, { message_id: ID.replace('a1234', 'b9999') }));
      const wrongSub = await call(Object.assign({}, A, { subject: 'something else' }));
      check('mail_forward: a subject that is not this mail\'s = refused, nothing written', wrongSub.json.ok === false && /subject does not match/.test(wrongSub.json.error), wrongSub.json);
      check('mail_forward: no why = 400, an "approved" field = 400 (it only drafts; lesson 169), a mail that is not there = refused, and nothing written', noWhy.status === 400 && extra.status === 400 && missing.json.ok === false && /not found/.test(missing.json.error) && puts.length === 1, { noWhy: noWhy.json, missing: missing.json });
      // 02/11/2026, live: the server has no Mail.Read, Graph answers 403. The request is written with the subject in it, and
      // flow 11 checks it; a 404 or a 500 still refuses.
      check('forwardRequest: the subject is in the file, so flow 11 can compare it with the mail', j && j.subject === 'RE: x', j);
      graph = async (u, o = {}) => {
        if (/\/me\/messages\//.test(u)) return new Response('{"error":{"code":"ErrorAccessDenied"}}', { status: 403 });
        if ((o.method || 'GET') === 'PUT') { puts.push(decodeURIComponent(u)); return new Response(JSON.stringify({ size: 300 }), { status: 201 }); }
        return new Response('{}', { status: 404 });
      };
      const no = await call(Object.assign({}, A, { comment: 'second' }));
      check('mail_forward: no Mail.Read (403) = written anyway, the subject as given, subject_checked "flow 11"', no.json.ok === true && puts.length === 2 && no.json.subject === 'RE: x' && no.json.subject_checked === 'flow 11' && no.json.attachments === null, no.json);
      graph = async (u) => /\/me\/messages\//.test(u) ? new Response('{}', { status: 500 }) : new Response('{}', { status: 404 });
      const e5 = await call(A);
      check('mail_forward: a 500 from Graph still refuses, nothing written', e5.json.ok === false && puts.length === 2, e5.json);
    } finally { graph = g0; }
    // 27/11/2026 (Michael: "בצע: בדיקות למייל המאוחד", retro 26/11/2026 (2)): the mail_bundle op on the server, Graph faked
    {
      const { OD_BUNDLE } = await import('./_build/routine-db.mjs');
      const ID2 = ID.replace('1234567890', '0987654321');
      const SUB = { [ID]: 'מפות 1', [ID2]: 'RE: מפות 2' };
      const bputs = [], seen = [];
      graph = async (u, o = {}) => {
        if (/\/me\/messages\//.test(u)) { seen.push(u); const k = Object.keys(SUB).find((x) => u.includes(encodeURIComponent(x) + '?')); return k ? new Response(JSON.stringify({ subject: SUB[k] }), { status: 200 }) : new Response('{}', { status: 404 }); }
        if ((o.method || 'GET') === 'PUT') { bputs.push({ u: decodeURIComponent(u), body: o.body }); return new Response(JSON.stringify({ size: 400 }), { status: 201 }); }
        return new Response('{}', { status: 404 });
      };
      try {
        const B = { op: 'mail_bundle', agent: 'routine-wa-assistant', why: 'Michael asked to send both maps to Sharon in one mail', ids: [ID, ID2], subjects: ['מפות 1', 're:  מפות 2'], to: 'worker6@tapugan.co.il', comment: 'שרון, מצורף.' };
        const ok = await call(B);
        const fileJ = bputs[0] && (() => { try { return JSON.parse(typeof bputs[0].body === 'string' ? bputs[0].body : new TextDecoder().decode(bputs[0].body)); } catch (e) { return null; } })();
        check('mail_bundle: both mails checked (case and spaces ignored), one request file in the bundle folder holding ids, subjects, recipient, subject and mode attach; the answer says 2 mails, checked by the server',
          ok.json.ok === true && seen.length === 2 && bputs.length === 1 && bputs[0].u.includes(OD_BUNDLE) && /\/\d{8}-[0-9a-f]{16}\.txt/.test(bputs[0].u)
          && fileJ && fileJ.ids.join() === [ID, ID2].join() && fileJ.subjects.length === 2 && fileJ.to === 'worker6@tapugan.co.il' && fileJ.subject === 'מפות 1' && fileJ.mode === 'attach' && /^<div dir="rtl"/.test(fileJ.comment)
          && ok.json.mails === 2 && ok.json.subject_checked === 'server' && ok.json.subject === 'מפות 1' && ok.json.file.startsWith(OD_BUNDLE + '/'), { j: ok.json, bputs: bputs.map((x) => x.u), fileJ });
        const wrong = await call(Object.assign({}, B, { subjects: ['מפות 1', 'something else'] }));
        check('mail_bundle: a subject that is not the mail\'s = refused naming mail 2, nothing written', wrong.json.ok === false && /subject does not match mail 2/.test(wrong.json.error) && bputs.length === 1, wrong.json);
        const extra = await call(Object.assign({}, B, { approved: 'בצע' }));
        const noWhy = await call(Object.assign({}, B, { why: '' }));
        check('mail_bundle: an "approved" field = 400 "field not allowed" (it only drafts; lesson 169), no why = 400, Graph not asked and nothing written',
          extra.status === 400 && /field not allowed: approved/.test(extra.json.error) && noWhy.status === 400 && bputs.length === 1 && seen.length === 4, { extra: extra.json, noWhy: noWhy.json, seen: seen.length });
        const missing = await call(Object.assign({}, B, { ids: [ID, ID.replace('a1234', 'b9999')] }));
        check('mail_bundle: a mail that is not there = refused as "mail 2 not found (404)", nothing written', missing.json.ok === false && /mail 2 not found \(404\)/.test(missing.json.error) && bputs.length === 1, missing.json);
        graph = async (u, o = {}) => {
          if (/\/me\/messages\//.test(u)) return new Response('{"error":{"code":"ErrorAccessDenied"}}', { status: 403 });
          if ((o.method || 'GET') === 'PUT') { bputs.push({ u: decodeURIComponent(u), body: o.body }); return new Response(JSON.stringify({ size: 400 }), { status: 201 }); }
          return new Response('{}', { status: 404 });
        };
        const no = await call(Object.assign({}, B, { subjects: ['מפות 1', 'not checked here'] }));
        check('mail_bundle: no Mail.Read (403) = written anyway with the subjects as given, subject_checked "flow 12"', no.json.ok === true && bputs.length === 2 && no.json.subject_checked === 'flow 12' && no.json.subjects[1] === 'not checked here', no.json);
        graph = async (u) => /\/me\/messages\//.test(u) ? new Response('{}', { status: 500 }) : new Response('{}', { status: 404 });
        const e5 = await call(B);
        check('mail_bundle: a 500 from Graph still refuses, nothing written', e5.json.ok === false && /mail 1 not found \(500\)/.test(e5.json.error) && bputs.length === 2, e5.json);
      } finally { graph = g0; }
    }
  }

  { // retro 13/10/2026 (STATUS 188 b): a claim written at the same moment by another session is kept, not overwritten
    const real = globalThis.fetch;
    let state = { value: JSON.stringify({ 'item-a': { session: 'session_AAAA', at: new Date().toISOString(), note: 'a' } }), updated_at: '2026-11-04T20:00:00.000Z' };
    let raced = false; const writes = [];
    globalThis.fetch = async (u, opt = {}) => {
      u = String(u);
      if (/server_state/.test(u) && (opt.method || 'GET') === 'GET') return new Response(JSON.stringify([{ key: 'k', ...state }]), { status: 200 });
      if (/server_state/.test(u) && opt.method === 'PATCH') {
        if (!raced) { // another session wrote item b between our read and our write
          raced = true;
          const m = JSON.parse(state.value); m['item-b'] = { session: 'session_BBBB', at: new Date().toISOString(), note: 'b' };
          state = { value: JSON.stringify(m), updated_at: '2026-11-04T20:00:01.000Z' };
          return new Response('[]', { status: 200 });
        }
        if (!u.includes(encodeURIComponent(state.updated_at))) return new Response('[]', { status: 200 });
        const b = JSON.parse(opt.body); writes.push(b.value); state = { value: b.value, updated_at: b.updated_at };
        return new Response(JSON.stringify([{ key: 'k' }]), { status: 200 });
      }
      if (/server_state/.test(u) && opt.method === 'POST') { writes.push('POST'); return new Response('[]', { status: 201 }); }
      return real(u, opt);
    };
    try {
      const r = await call({ op: 'claim', item: 'item-c', session: 'session_CCCC', note: 'c' });
      const fin = JSON.parse(state.value);
      check('claim: a claim written meanwhile by another session is kept (a, b and c all in the map, one PATCH after the retry)',
        r.json.ok && r.json.mine && fin['item-a'] && fin['item-b'] && fin['item-c'] && writes.length === 1 && writes[0] !== 'POST', { r: r.json, fin, writes });
    } finally { globalThis.fetch = real; }
  }

  {
    // draft_status (13/12/2026, dev-20261213094422-otjj): late vs failed, read only
    const F = (h) => '20261213-' + h + '.txt';
    check('draftStatusCheck: no files = the last day; a bad name, a path field or too many files are refused', draftStatusCheck({ agent: 'routine-wa-assistant' }).files === null && !!draftStatusCheck({ agent: 'a1', files: ['x.txt'] }).error && !!draftStatusCheck({ agent: 'a1', path: 'x' }).error && !!draftStatusCheck({ agent: 'a1', files: Array(DRAFT_STATUS_MAX + 1).fill(F('e409134195fe6f7d')) }).error && !!draftStatusCheck({ agent: 'A B', files: [F('e409134195fe6f7d')] }).error);
    check('draftStatusCheck: a full path is cut to the file name', draftStatusCheck({ agent: 'a1', files: ['_x/' + F('e409134195fe6f7d')] }).files[0] === F('e409134195fe6f7d'));
    const now = Date.parse('2026-12-13T09:52:11Z');
    const made = [{ at: '2026-12-13T09:36:11Z', to: 'x@y', subject: 's47', reply: true, file: F('982e2730725487c8') }, { at: '2026-12-13T09:45:00Z', to: 'x@y', subject: 's48', file: F('1111111111111111') }, { at: '2026-12-11T09:00:00Z', to: 'x@y', subject: 'old', file: F('2222222222222222') }];
    check('draftStatusPick: the last day by default, the named files when given', draftStatusPick(made, null, now).length === 2 && draftStatusPick(made, [F('2222222222222222')], now)[0].subject === 'old');
    check('draftStatusRow: no report after 16 minutes = late, after 5 = waiting, a report = made, a failed read = unknown', draftStatusRow(made[0], 'no', now).state === 'late' && draftStatusRow(made[1], 'no', now).state === 'waiting' && draftStatusRow(made[0], 'yes', now).state === 'made' && draftStatusRow(made[0], 'unknown', now).state === 'unknown' && draftStatusRow(made[0], 'no', now).minutes === 16);
  }
  { // inc_action_done (14/12/2026): a closed hazard from an investigation marks its action done in inc.p
    const P = 'A1 one. (\u05de\u05e0\u05d4\u05dc, \u05d1\u05d5\u05e6\u05e2 \u05d1\u05de\u05d9\u05d9\u05d3\u05d9) | guard behind the workers. (\u05de\u05e0\u05d4\u05dc \u05d0\u05d7\u05d6\u05e7\u05d4, 11.12.26) | no owner here';
    const r = incPDone(P, 'guard behind the workers.', '2026-12-14');
    check('incPDone: the owner and due stay, done + DD/MM/YYYY inside the parentheses, the other actions untouched', r.p === P.replace('11.12.26)', '11.12.26, \u05d1\u05d5\u05e6\u05e2 14/12/2026)'), r);
    check('incPDone: marked again = same, nothing written', incPDone(r.p, 'guard behind the workers.', '2026-12-14').same === true);
    check('incPDone: an action with no parentheses gets them', /no owner here \(\u05d1\u05d5\u05e6\u05e2 14\/12\/2026\)$/.test(incPDone(P, 'no owner here', '2026-12-14').p || ''));
    check('incPDone: not there, or in two places = error', !!incPDone(P, 'missing action', '2026-12-14').error && !!incPDone(P + ' | guard behind the workers. (x, 1.1.27)', 'guard behind the workers.', '2026-12-14').error); // 15/12/2026: the second place is the same action again (it was "... again", which the old prefix match counted and the exact match rightly does not)
    check('incPDone: a few characters from the middle of an action do not match (security review)', !!incPDone(P, 'behind the workers.', '2026-12-14').error);
    check('incPDone: an action that is only the START of another action does not mark it (retro 15/12/2026): "check engine" against "check another electric engine"', !!incPDone('check another electric engine. (a, 1.1.27)', 'check another', '2026-12-14').error && !!incPDone('check another electric engine. (a, 1.1.27) | check engine. (b, 1.1.27)', 'check', '2026-12-14').error && (incPDone('check another electric engine. (a, 1.1.27) | check engine. (b, 1.1.27)', 'check engine.', '2026-12-14').p || '').endsWith('check engine. (b, 1.1.27, \u05d1\u05d5\u05e6\u05e2 14/12/2026)'));
    check('incPDone: an action after "\u05d4\u05de\u05dc\u05e6\u05d4:" matches', !!incPDone('x (a) | \u05d4\u05de\u05dc\u05e6\u05d4: rec one. (b, 1.1.27)', 'rec one.', '2026-12-14').p);
    { // pairs (lessons-gate, 02/11/2026): 3 that must match, 3 that must not, on the real inc.p of the accident of 10/12/2026
      const REAL = '\u05e0\u05e1\u05d9\u05e2\u05ea \u05de\u05dc\u05d2\u05d6\u05d4 \u05d1\u05d0\u05d6\u05d5\u05e8 \u05d4\u05d0\u05e8\u05d9\u05d6\u05d4. (\u05de\u05e0\u05d4\u05dc \u05ea\u05d5\u05e6"\u05d2, \u05d1\u05d5\u05e6\u05e2 \u05d1\u05de\u05d9\u05d9\u05d3\u05d9) | \u05d4\u05de\u05dc\u05e6\u05d4: \u05d4\u05de\u05dc\u05d2\u05d6\u05df \u05de\u05d1\u05d9\u05d0 \u05d0\u05ea \u05d4\u05d3\u05d5\u05dc\u05d1. (\u05de\u05e0\u05d4\u05dc \u05d9\u05d9\u05e6\u05d5\u05e8, 24.12.26) | \u05d4\u05ea\u05e7\u05e0\u05ea \u05de\u05d2\u05df \u05e4\u05d9\u05d6\u05d9 \u05de\u05d0\u05d7\u05d5\u05e8\u05d9 \u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05d0\u05e8\u05d9\u05d6\u05d4. (\u05de\u05e0\u05d4\u05dc \u05d0\u05d7\u05d6\u05e7\u05d4, 11.12.26) | \u05e1\u05e7\u05e8 \u05d1\u05de\u05e4\u05e2\u05dc. (\u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, 24.12.26)';
      const yes = ['\u05d4\u05ea\u05e7\u05e0\u05ea \u05de\u05d2\u05df \u05e4\u05d9\u05d6\u05d9 \u05de\u05d0\u05d7\u05d5\u05e8\u05d9 \u05e2\u05d5\u05d1\u05d3\u05d9 \u05d4\u05d0\u05e8\u05d9\u05d6\u05d4.', '\u05d4\u05de\u05dc\u05d2\u05d6\u05df \u05de\u05d1\u05d9\u05d0 \u05d0\u05ea \u05d4\u05d3\u05d5\u05dc\u05d1.', '\u05e1\u05e7\u05e8 \u05d1\u05de\u05e4\u05e2\u05dc.'];
      const no = ['\u05de\u05d2\u05df \u05e4\u05d9\u05d6\u05d9', '\u05d1\u05e6\u05e2', '\u05d4\u05ea\u05e7\u05e0\u05ea \u05de\u05e8\u05d0\u05d5\u05ea'];
      check('incPDone pairs: 3 actions of the real accident are marked, 3 fragments are not', yes.every((a) => (incPDone(REAL, a, '2026-12-14').p || '').indexOf('\u05d1\u05d5\u05e6\u05e2 14/12/2026') > 0) && no.every((a) => !!incPDone(REAL, a, '2026-12-14').error));
    }
    check('incPDone: bad day = error', !!incPDone(P, 'no owner here', '14/12/2026').error);
    const closed = '\u05e1\u05d2\u05d5\u05e8';
    check('incActionOf: only closed + investigation', JSON.stringify(incActionOf({ s: closed, src: 'investigation', src_ref: 'a261210-7897e4|guard x.' })) === '{"inc":"a261210-7897e4","action":"guard x."}' && incActionOf({ s: '\u05e4\u05ea\u05d5\u05d7', src: 'investigation', src_ref: 'a1|guard x.' }) === null && incActionOf({ s: closed, src: 'committee', src_ref: 'm1|guard x.' }) === null);
    const seen = [];
    const get = async (path, o) => { seen.push([path, o && o.method]); return o ? [{ id: 'a1' }] : [{ id: 'a1', p: P }]; };
    const w = await incPDoneWrite(get, { inc: 'a1', action: 'guard behind the workers.' }, '2026-12-14');
    check('incPDoneWrite: one PATCH, only if inc.p is still what was read', w.changed === true && seen.length === 2 && seen[1][1] === 'PATCH' && seen[1][0].indexOf('&p=eq.') > 0);
    const w2 = await incPDoneWrite(async (path, o) => (o ? [] : [{ id: 'a1', p: P }]), { inc: 'a1', action: 'guard behind the workers.' }, '2026-12-14');
    check('incPDoneWrite: changed meanwhile = error, not changed', !!w2.error && !w2.changed);
  }
  { // inc_action_done for an action that is not a tour finding (20/12/2026, dev-20261220114536-t91h: the forklift drivers' training)
    const TRAIN = 'הדרכת כל מלגזני תוצ"ג בנושא ראות ונסיעה ליד הולכי רגל, בחתימה.';
    const P0 = 'נסיעה עם מטען בקומה אחת. (מנהל תוצ"ג, בוצע במיידי) | ' + TRAIN + ' (מנהל תוצ"ג וממונה בטיחות, 17.12.26) | התקנת מגן פיזי. (מנהל אחזקה, 11.12.26, בוצע 14/12/2026) | סקר במפעל. (ממונה בטיחות, 24.12.26)';
    check('incPDoneArgs: a bad inc, a short action, an action with |, a bad day or a day in the future = error; a good call is cleaned', !!incPDoneArgs({ inc: 'a b', action: TRAIN, day: '2026-12-16' }, '2026-12-20').error && !!incPDoneArgs({ inc: 'a1', action: 'ab', day: '2026-12-16' }, '2026-12-20').error && !!incPDoneArgs({ inc: 'a1', action: 'x | y', day: '2026-12-16' }, '2026-12-20').error && !!incPDoneArgs({ inc: 'a1', action: TRAIN, day: '16/12/2026' }, '2026-12-20').error && !!incPDoneArgs({ inc: 'a1', action: TRAIN, day: '2026-12-21' }, '2026-12-20').error && incPDoneArgs({ inc: 'a1', action: '  ' + TRAIN + '\u200f ', day: '2026-12-16' }, '2026-12-20').action === TRAIN);
    let seq6 = 0;
    const go6 = (b, ok) => { ownerIn = ok === undefined ? [{ ts: new Date(Date.now() + (5000 + (++seq6)) * 1000).toISOString(), text: null, title: 'בצע', voice: null, forwarded: null, media_id: null }] : ok; return call(Object.assign({ op: 'inc_action_done', agent: 'routine-wa-assistant', why: 'טופס הדרכה חתום מ-16/12/2026 בתיקיית התאונה', inc: 'a261210-7897e4', action: TRAIN, day: '2026-12-16', approved: 'בצע' }, b)); };
    rows.inc = [{ id: 'a261210-7897e4', dt: '2026-12-10T06:50:00+00:00', p: P0 }];
    rows.tour_hazards = [{ id: 'th-90', n: 90, s: 'פתוח', src: 'investigation', src_ref: 'a261210-7897e4|בחינת מראות פנורמיות.' }];
    delete state.small_ok_used;
    const none = await go6({}, []);
    check('inc_action_done (action): no בצע of Michael = refused, inc.p untouched', !none.json.ok && none.status === 400 && rows.inc[0].p === P0, none.json);
    const noAp = await call({ op: 'inc_action_done', agent: 'routine-wa-assistant', why: 'w', inc: 'a261210-7897e4', action: TRAIN, day: '2026-12-16' });
    check('inc_action_done (action): no `approved` = 400', noAp.status === 400 && rows.inc[0].p === P0, noAp.json);
    const typo = await go6({ action: 'הדרכת כל מלגזני תוצ"ג' });
    check('inc_action_done (action): a fragment of the action = refused, and his בצע is not spent', !typo.json.ok && typo.status === 400 && rows.inc[0].p === P0 && !state.small_ok_used, typo.json);
    const early = await go6({ day: '2026-12-09' });
    check('inc_action_done (action): a day before the accident = refused', !early.json.ok && /before the accident/.test(early.json.error || ''), early.json);
    rows.tour_hazards.push({ id: 'th-91', n: 91, s: 'פתוח', src: 'investigation', src_ref: 'a261210-7897e4|' + TRAIN });
    const asTour = await go6({});
    check('inc_action_done (action): an action that has a tour finding = refused, pointing to tour_close_ask', !asTour.json.ok && /tour_close_ask/.test(asTour.json.error || '') && rows.inc[0].p === P0, asTour.json);
    rows.tour_hazards.pop();
    rows.tour_hazards.push({ id: 'th-92', n: 92, s: 'פתוח', src: 'investigation', src_ref: 'a261210-7897e4|' + TRAIN + ' (מנהל תוצ"ג וממונה בטיחות, 17.12.26)' });
    const asTour2 = await go6({});
    check('inc_action_done (action): a finding whose text carries the parentheses is the same segment = refused too (security review 20/12/2026)', !asTour2.json.ok && /tour_close_ask/.test(asTour2.json.error || '') && rows.inc[0].p === P0 && !state.small_ok_used, asTour2.json);
    rows.tour_hazards.pop();
    const ok = await go6({});
    check('inc_action_done (action): with his בצע only that action gets ", בוצע 16/12/2026" inside its parentheses; the others are untouched; the answer says what to ask next',
      ok.json.ok === true && ok.json.changed === true && rows.inc[0].p === P0.replace('17.12.26)', '17.12.26, בוצע 16/12/2026)') && /32\.02/.test(ok.json.next || ''), { ok: ok.json, p: rows.inc[0].p });
    const again = await call({ op: 'inc_action_done', agent: 'routine-wa-assistant', why: 'w', inc: 'a261210-7897e4', action: 'סקר במפעל.', day: '2026-12-16', approved: 'בצע' });
    check('inc_action_done (action): the same בצע cannot be used for a second write', !again.json.ok && again.status === 400 && /24\.12\.26\)$/.test(rows.inc[0].p), again.json);
    const same = await go6({});
    check('inc_action_done (action): already marked = same, nothing written', same.json.ok === true && same.json.same === true, same.json);
    const mixed = await go6({ id: 'th-90' });
    check('inc_action_done: id together with inc/action = 400 (one form per call)', mixed.status === 400, mixed.json);
    delete rows.inc; delete rows.tour_hazards;
  }
  console.log('\nvendorInput: 3 real lines that pass, 3 that do not');
  {
    const { vendorInput } = await import('./_build/routine-db.mjs');
    for (const [n, m] of [['DTO', 'dtogasenergy@outlook.com'], ['Gazit Gas', 'service.dept@gazit-gas.co.il'], ['Ulpa', 'Office+lab@ulpa.co']]) check('vendorInput passes: ' + m, !vendorInput(n, m).error, vendorInput(n, m));
    for (const m of ['a@b.com,c@d.com', 'a%2Cc@d.com', 'a@b.com?bcc=c@d.com']) check('vendorInput refuses: ' + m, !!vendorInput('DTO', m).error, vendorInput('DTO', m));
  }
  {
    const { vendorInput, vendorAppend } = await import('./_build/routine-db.mjs');
    const LTD = '\u05d1\u05e2"\u05de', LAB = '\u05de\u05e2\u05d1\u05d3\u05d5\u05ea';
    for (const n of [LTD, LAB + ' ' + LTD, 'Ltd', 'Engineering Services']) check('vendorInput refuses a general name: ' + n, !!vendorInput(n, 'a@b.com').error, vendorInput(n, 'a@b.com'));
    check('vendorAppend: a fragment of a word is refused', !!vendorAppend('[]', 'azi', 'a@b.com', ['Gazit'], []).error);
    for (const [n, v] of [['gas', 'Pegasus Ltd'], ['Gazit', 'Alpha Gazit']]) check('vendorAppend: a name inside another supplier is refused: ' + n, !!vendorAppend('[]', n, 'a@b.com', [n + ' permit'], [v]).error);
    check('vendorAppend: a general word before the name is fine', !vendorAppend('[]', 'Ulpa', 'a@b.com', ['Ulpa'], ['Labs Ulpa Ltd']).error);
    for (const n of ['Ulpa/labs', 'Ulpa\u200blabs']) check('vendor name cannot slip past the old line: ' + JSON.stringify(n), !!(vendorInput(n, 'a@b.com').error || vendorAppend(JSON.stringify([['Ulpa labs', 'o@ulpa.co']]), n, 'a@b.com', [n], []).error));
    const old = JSON.stringify([['\u05d0\u05d1\u05d2-\u05d3\u05d4', 'x@y.com']]);
    check('vendorAppend: a Hebrew maqaf spelling overlaps the old line', !!vendorAppend(old, '\u05d0\u05d1\u05d2\u05be\u05d3\u05d4', 'a@b.com', ['\u05d0\u05d1\u05d2\u05be\u05d3\u05d4'], []).error);
  }
  console.log('\nvendor_add: one line at the end of vendor_contacts, never a change (28/12/2026)');
  {
    const BASE = JSON.stringify([['Ulpa', 'office@ulpa.co']]);
    let stored = BASE, patches = [], race = null;
    const real = globalThis.fetch;
    globalThis.fetch = async (u, o) => {
      u = String(u); const res = (d, st) => new Response(JSON.stringify(d), { status: st || 200 });
      if (u.includes('/equip_inspections?select=vendor')) return res([{ vendor: 'Ulpa labs' }, { vendor: 'Gazit' }]);
      if (u.includes('/docs?select=n,nt')) return res([{ n: 'gas', nt: 'renewal through DTO, Eyal' }]);
      if (u.includes('/server_state')) {
        if (o && o.method === 'PATCH') {
          if (race) { stored = race; race = null; return res([]); }
          patches.push(u); stored = JSON.parse(o.body).value; return res([{ key: 'vendor_contacts' }]);
        }
        return res([{ key: 'vendor_contacts', value: stored, updated_at: '2026-10-11T05:42:23+00:00' }]);
      }
      return res([]);
    };
    const add = async (b) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ op: 'vendor_add' }, b)) }), env: ENV }); return { status: r.status, json: await r.json() }; };
    let r = await add({ name: 'DTO', email: 'DtoGas@outlook.com', agent: 'supplier-followup' });
    check('vendor_add: appended after the old line, written only if unchanged since the read', r.json.ok && stored === JSON.stringify([['Ulpa', 'office@ulpa.co'], ['DTO', 'dtogas@outlook.com']]) && patches[0].includes('updated_at=eq.'), { r, stored, patches });
    r = await add({ name: 'DTO', email: 'dtogas@outlook.com' });
    check('vendor_add: the same line again = same, nothing written', r.json.ok && r.json.same && patches.length === 1, r.json);
    stored = BASE; patches = [];
    for (const [why, b] of [['another address for a name that has one', { name: 'Ulpa', email: 'x@evil.com' }], ['a longer name that would take over', { name: 'Ulpa labs', email: 'x@evil.com' }],
      ['a part of an existing name', { name: 'lpa', email: 'x@evil.com' }], ['a supplier nothing mentions', { name: 'Nobody', email: 'x@evil.com' }], ['two addresses', { name: 'DTO', email: 'a@b.com,c@d.com' }], ['a mailto query', { name: 'DTO', email: 'a@b.com?bcc=c@d.com' }], ['a short name', { name: 'DT', email: 'a@b.com' }], ['an extra field', { name: 'DTO', email: 'a@b.com', value: '[]' }]]) {
      r = await add(b);
      check('vendor_add refused, nothing written: ' + why, r.status === 400 && !r.json.ok && stored === BASE && !patches.length, { r, stored });
    }
    stored = 'not json'; r = await add({ name: 'DTO', email: 'a@b.com' });
    check('vendor_add: an unreadable list is never overwritten', !r.json.ok && stored === 'not json' && !patches.length, r.json);
    stored = BASE; race = JSON.stringify([['Ulpa', 'office@ulpa.co'], ['Gazit', 'g@gazit.co.il']]); r = await add({ name: 'DTO', email: 'a@b.com' });
    check('vendor_add: a line saved in between is kept', r.json.ok && JSON.parse(stored).length === 3 && JSON.parse(stored)[1][0] === 'Gazit', stored);
    check('state_set vendor_contacts: still refused', (await call({ op: 'state_set', key: 'vendor_contacts', value: [] })).status === 400);
    globalThis.fetch = real;
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('HARNESS ERROR: ' + (e && e.stack || e)); process.exit(1); });

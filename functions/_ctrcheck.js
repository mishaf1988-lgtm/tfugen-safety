// Contractor documents check (25/12/2026, Michael in the questionnaire: "do it: contractor documents"; ideas-lab idea 35,
// DECISIONS 28/11/2026 and 25/12/2026). routine-db op ctr_docs_check {agent, why, id | company}: READ ONLY. One contractor
// request (server_state ctr_links) is laid beside Michael's own table of required documents (_ctr.js CTR_REQ / CTR_OPT,
// the same list the contractor's page enforces), the contractors' register (table ctr: insurance, approval end), the
// height workers of its talk (toolbox_reads, counted only) and the files in its OneDrive folder (names only). The answer:
// each document as ok / missing / expired / short (ends before the job does) / soon / bad (the file does not fit its
// slot), and up to CHECK_Q_MAX questions for the contractor, the most important first.
// What it never does: no write to the database, no write to Microsoft 365, nothing sent to anyone. The questions go to
// Michael; a mail to the contractor is a draft he sends himself (mail_draft / ctr_wa_link, wa-topics/docs.md).
// Privacy: no worker name, no ID number, no phone, no company number in the answer. A worker's certificate file carries
// his name, so those files and every file the server does not know by its slot name are only counted (agent-common.md:
// a contractor worker's data is not read from the cloud).
// A date here is what the contractor typed beside the file (doc_e), not what the document says: every item says so
// (typed: true) and carries the file's path for pdf_read / ocr_txt.
// A read that failed is never "nothing there" (lesson 179): the folder and the workers come back as null with the
// reason, and the report says what was not read.
import { sbFrom, tmo, SB_TIMEOUT_MS } from './_shared.js';
import { CTR_STATE, CTR_DIR, CTR_DOCS, CTR_DOC_L, CTR_HGT_JOB, CTR_HGT_FILE, RID_RE, requiredDocs, optionalDocs, safeName, stateList, addDays } from './_ctr.js';
import { normName, matchCtr } from './_ctrok.js';
import { workLabel, ilDay } from './api/ctr-link.js';

export const CHECK_Q_MAX = 5;          // questions for the contractor in one answer (idea 35: "up to 5")
export const CHECK_SOON_DAYS = 30;     // a document that ends within this many days is "soon"
export const CHECK_FILES_MAX = 4;      // file names per slot in the answer
export const CHECK_CAND_MAX = 8;       // companies offered when the name fits more than one
export const CHECK_GRAPH_MS = 12000;
const OD_SAFETY = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/';
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const PER_WORKER = 'hgtc';
const HGT_WORKS = ['hgt', 'rof'];
const dmy = (d) => (YMD.test(String(d || '')) ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '');
const one = (s, n) => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// what a model or a contractor typed goes into a question as plain letters only (no markup, no link, no control character)
const plain = (s, n) => one(String(s || '').replace(/[^\u05d0-\u05eaA-Za-z0-9 ,()'-]/g, ' '), n);
// The company's name is typed by the contractor and goes back to Michael in the text (security review 25/12/2026): plain
// letters as above, plus what a Hebrew company name really holds: the quote of "\u05d1\u05e2"\u05de" and the dot of initials
// ("\u05d0.\u05d1."). A dot beside a Latin letter or a digit is dropped, so no address or link survives.
const coName = (s) => one(String(s || '').replace(/[^\u05d0-\u05eaA-Za-z0-9 ,()'".-]/g, ' ').replace(/(?<![\u05d0-\u05ea])\.|\.(?=[A-Za-z0-9])/g, ' '), 80);
const STATUS_L = { sent: '\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1', filled: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da', approved: '\u05de\u05d0\u05d5\u05e9\u05e8', rejecting: '\u05d4\u05d5\u05d7\u05d6\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df, \u05de\u05d7\u05db\u05d4 \u05dc\u05e1\u05d9\u05d1\u05d4', closed: '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4' };
const STATE_L = { ok: '\u05ea\u05e7\u05d9\u05df', missing: '\u05d7\u05e1\u05e8', expired: '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', short: '\u05e4\u05d2 \u05dc\u05e4\u05e0\u05d9 \u05e1\u05d5\u05e3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', soon: '\u05e4\u05d2 \u05d1\u05e7\u05e8\u05d5\u05d1', bad: '\u05d4\u05e7\u05d5\u05d1\u05e5 \u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd \u05dc\u05de\u05e9\u05d1\u05e6\u05ea' };
export const CHECK_RANK = ['bad', 'missing', 'expired', 'short', 'soon', 'ok'];

// ---- pure: which request ----
// {e, others} | {candidates: [...]} | {error}. By id, or by the company's name (normName: no quotes, no "ltd").
export function ctrFind(list, body) {
  const all = (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string');
  const id = body && body.id, company = body && body.company;
  if (id !== undefined && company !== undefined) return { error: 'id or company, not both' };
  if (id !== undefined) {
    if (typeof id !== 'string' || !RID_RE.test(id)) return { error: 'id: a request id from ctr_links (c...)' };
    const e = all.find((x) => x.id === id);
    return e ? { e, others: 0 } : { error: 'no such request' };
  }
  if (typeof company !== 'string' || company.length > 80) return { error: 'company: a name up to 80 characters, or id' };
  const n = normName(company);
  if (n.length < 2) return { error: 'company: at least 2 letters' };
  const named = all.filter((x) => normName(x.company));
  let hit = named.filter((x) => normName(x.company) === n);
  if (!hit.length && n.length >= 3) hit = named.filter((x) => { const o = normName(x.company); return o.length >= 3 && (o.indexOf(n) >= 0 || n.indexOf(o) >= 0); });
  if (!hit.length) return { none: true, name: n };
  const names = Array.from(new Set(hit.map((x) => normName(x.company))));
  if (names.length > 1) {
    return { candidates: names.slice(0, CHECK_CAND_MAX).map((k) => { const x = hit.find((y) => normName(y.company) === k && y.status !== 'closed') || hit.find((y) => normName(y.company) === k);
      return { id: x.id, company: coName(x.company), kind: x.kind || null, status: x.status || null, ds: x.ds || null, de: x.de || null }; }), more: Math.max(0, names.length - CHECK_CAND_MAX) };
  }
  // the list is newest first: the newest request that is not closed, else the newest
  const e = hit.find((x) => x.status !== 'closed') || hit[0];
  return { e, others: hit.length - 1 };
}

// ---- pure: the folder's files by slot ----
// names = the folder's file names, or null when it was not read. {slot: [names]}, hgt = worker certificates (count),
// other = files the server does not know by name (count). The names the contractor's page gives (ctr-link.js submit):
// "<DD-MM-YYYY> - <slot label, 40> - <n>.<ext>" and "<DD-MM-YYYY> - <height certificate> - <worker> - <n>.<ext>".
export function ctrFilesBySlot(names) {
  if (!Array.isArray(names)) return null;
  const by = {}; let hgt = 0, other = 0;
  const marks = CTR_DOCS.map((d) => [d[0], ' - ' + safeName(d[1], 40) + ' - ']);
  for (const raw of names) {
    const nm = String(raw || '');
    if (!nm) continue;
    if (nm.indexOf(' - ' + CTR_HGT_FILE + ' - ') >= 0) { hgt++; continue; }
    const m = marks.find((x) => nm.indexOf(x[1]) >= 0);
    if (m && m[0] !== 'oth') (by[m[0]] = by[m[0]] || []).push(nm); else other++;
  }
  return { by, hgt, other };
}

// One date against today and the job: ok | expired | short | soon.
function dateState(d, today, e) {
  if (d < today) return 'expired';
  if (e && e.kind === 'temp' && YMD.test(String(e.de || '')) && d < e.de) return 'short';
  if (d <= addDays(today, CHECK_SOON_DAYS)) return 'soon';
  return 'ok';
}

// ---- pure: the height workers, counted (never named) ----
// reads = the talk's rows [{job, equip}] or null when not read. null = the request has no height work.
export function ctrHeight(e, reads, today) {
  const works = Array.isArray(e && e.works) ? e.works : [];
  if (!works.some((w) => HGT_WORKS.indexOf(w) >= 0)) return null;
  if (!Array.isArray(reads)) {
    // not read: only the earliest certificate the send kept (w_e)
    const w = YMD.test(String((e && e.w_e) || '')) ? e.w_e : null;
    return { key: PER_WORKER, label: CTR_DOC_L[PER_WORKER], need: 'required', read: false, state: w ? dateState(w, today, e) : null, e: w, typed: true };
  }
  const hs = reads.filter((r) => r && (r.job === CTR_HGT_JOB || (r.equip && r.equip.hgt === true)));
  const o = { key: PER_WORKER, label: CTR_DOC_L[PER_WORKER], need: 'required', read: true, signed: reads.length, n: hs.length, no_date: 0, no_file: 0, expired: 0, short: 0, soon: 0, e: null, typed: true };
  for (const r of hs) {
    const q = r.equip && typeof r.equip === 'object' ? r.equip : {};
    const d = YMD.test(String(q.e || '')) ? q.e : null;
    if (!(Array.isArray(q.files) && q.files.length)) o.no_file++;
    if (!d) { o.no_date++; continue; }
    if (!o.e || d < o.e) o.e = d;
    const s = dateState(d, today, e);
    if (s !== 'ok') o[s]++;
  }
  o.state = !o.n || o.no_date || o.no_file ? 'missing' : o.expired ? 'expired' : o.short ? 'short' : o.soon ? 'soon' : 'ok';
  return o;
}

// ---- pure: the report ----
// e = the request, reg = its register row or null, names = the folder's file names or null (not read),
// reads = the talk's rows or null (not read), today = YYYY-MM-DD. more = { register_read: false } when the register could
// not be read (reg = null then means "unknown", not "no row"), { folder_partial: true } when the folder has more files than were read.
export function ctrDocsReport(e, reg, names, reads, today, more) {
  const regRead = !(more && more.register_read === false), partial = !!(more && more.folder_partial);
  const works = Array.isArray(e.works) ? e.works.filter((w) => typeof w === 'string') : [];
  const docE = e.doc_e && typeof e.doc_e === 'object' ? e.doc_e : {};
  const bad = Array.isArray(e.bad_docs) ? e.bad_docs : [];
  const chk = e.doc_chk && typeof e.doc_chk === 'object' ? e.doc_chk : {};
  const fl = ctrFilesBySlot(names);
  const folder = typeof e.folder === 'string' && e.folder.indexOf(OD_SAFETY) === 0 ? e.folder.slice(OD_SAFETY.length) : null;
  const base = { id: e.id, company: coName(e.company), kind: e.kind === 'temp' ? 'temp' : 'perm', status: e.status || null, ds: e.ds || null, de: e.de || null,
    until: YMD.test(String(e.until || '')) ? e.until : null, works: works.map(workLabel), folder };
  const filled = e.status !== 'sent' && (e.files != null || Object.keys(docE).length > 0 || Number(e.workers) > 0);
  const items = [];
  if (filled) {
    const req = requiredDocs(works, e.ins === true).filter((k) => k !== PER_WORKER);
    const opt = optionalDocs(e.ins === true, works).filter((k) => k !== 'oth' && k !== PER_WORKER);
    for (const k of req.concat(opt)) {
      const need = req.indexOf(k) >= 0 ? 'required' : 'optional';
      const d = YMD.test(String(docE[k] || '')) ? docE[k] : null;
      const fs = fl && fl.by[k] ? fl.by[k] : [];
      const isBad = bad.indexOf(k) >= 0;
      // an optional document nobody sent is not a gap (DECISIONS 15/11/2026: insurance only when asked for)
      if (need === 'optional' && !d && !isBad && !fs.length) continue;
      const it = { key: k, label: CTR_DOC_L[k], need, state: isBad ? 'bad' : !d ? 'missing' : dateState(d, today, e), e: d, typed: !!d };
      if (isBad && chk[k] && chk[k].is) it.seen = plain(chk[k].is, 60);
      if (fl) { it.in_folder = fs.length; if (fs.length && folder) it.files = fs.slice(0, CHECK_FILES_MAX).map((n) => folder + '/' + n); }
      items.push(it);
    }
    const h = ctrHeight(e, reads, today);
    if (h) items.push(h);
  }
  // the register: the insurance the filing agent or an earlier link wrote, when this request carries none
  let register = null;
  if (reg && typeof reg === 'object') {
    register = { name: one(reg.n, 80), e: YMD.test(String(reg.e || '')) ? reg.e : null, active: reg.s || null, ins: YMD.test(String(reg.ins || '')) ? reg.ins : null };
    if (register.ins && !items.some((x) => x.key === 'ins')) items.push({ key: 'ins', label: CTR_DOC_L.ins, need: e.ins === true ? 'required' : 'optional', state: dateState(register.ins, today, e), e: register.ins, typed: false, from: 'register' });
  }
  items.sort((a, b) => CHECK_RANK.indexOf(a.state || 'ok') - CHECK_RANK.indexOf(b.state || 'ok'));
  const questions = filled ? ctrQuestions(e, items) : [];
  const out = Object.assign(base, { filled, items, register, questions: questions.slice(0, CHECK_Q_MAX), questions_more: Math.max(0, questions.length - CHECK_Q_MAX),
    register_read: regRead, folder_partial: partial, folder_read: !!fl, folder_other: fl ? fl.other : null, folder_hgt: fl ? fl.hgt : null, workers_read: Array.isArray(reads), signed: Number(e.workers) || 0 });
  out.text = ctrCheckText(out, today);
  return out;
}

// The questions for the contractor, the most important first (items are already in that order). Plain Hebrew, keyboard
// characters only, no worker name.
export function ctrQuestions(e, items) {
  const qs = [];
  const send = ', \u05e2\u05dd \u05d4\u05ea\u05d0\u05e8\u05d9\u05da \u05e9\u05e2\u05d3 \u05d0\u05dc\u05d9\u05d5 \u05d4\u05d5\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3.';
  for (const it of items) {
    const L = it.label;
    if (it.key === PER_WORKER) {
      if (!it.read) { if (it.state === 'expired') qs.push('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc \u05d0\u05d7\u05d3 \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e4\u05d2 \u05d1-' + dmy(it.e) + '. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3.'); continue; }
      if (!it.n) qs.push('\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05db\u05d5\u05dc\u05dc\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4, \u05d5\u05d0\u05e3 \u05e2\u05d5\u05d1\u05d3 \u05dc\u05d0 \u05e1\u05d5\u05de\u05df \u05db\u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4. \u05de\u05d9 \u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e2\u05d5\u05d1\u05d3 \u05d1\u05d2\u05d5\u05d1\u05d4? \u05e0\u05d0 \u05dc\u05e6\u05e8\u05e3 \u05dc\u05db\u05dc \u05d0\u05d7\u05d3 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3.');
      else if (it.no_date || it.no_file) qs.push('\u05dc-' + Math.max(it.no_date, it.no_file) + ' \u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d7\u05e1\u05e8 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d0\u05d5 \u05d4\u05ea\u05d0\u05e8\u05d9\u05da \u05e9\u05dc\u05d5. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05dc\u05db\u05dc \u05d0\u05d7\u05d3.');
      if (it.expired) qs.push('\u05dc-' + it.expired + ' \u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05dc\u05db\u05dc \u05d0\u05d7\u05d3.');
      else if (it.short) qs.push('\u05dc-' + it.short + ' \u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2 \u05dc\u05e4\u05e0\u05d9 \u05e1\u05d5\u05e3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 (' + dmy(e.de) + '). \u05d4\u05d0\u05dd \u05d9\u05d7\u05d5\u05d3\u05e9 \u05dc\u05e4\u05e0\u05d9 \u05db\u05df?');
      else if (it.soon && it.n) qs.push('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc \u05d0\u05d7\u05d3 \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e4\u05d2 \u05d1-' + dmy(it.e) + '. \u05de\u05ea\u05d9 \u05d9\u05d2\u05d9\u05e2 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05de\u05d7\u05d5\u05d3\u05e9?');
      continue;
    }
    if (it.state === 'bad') qs.push('\u05d1\u05de\u05e9\u05d1\u05e6\u05ea "' + L + '" \u05e6\u05d5\u05e8\u05e3 \u05e7\u05d5\u05d1\u05e5 \u05d0\u05d7\u05e8' + (it.seen ? ' (\u05e0\u05e8\u05d0\u05d4: ' + it.seen + ')' : '') + '. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05ea \u05d4\u05de\u05e1\u05de\u05da \u05d4\u05e0\u05db\u05d5\u05df' + send);
    else if (it.state === 'missing' && it.need === 'required') qs.push('\u05d7\u05e1\u05e8: ' + L + '. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05d5\u05ea\u05d5' + send);
    else if (it.state === 'expired') qs.push(L + ': \u05e4\u05d2 \u05d1-' + dmy(it.e) + '. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05de\u05e1\u05de\u05da \u05d1\u05ea\u05d5\u05e7\u05e3.');
    else if (it.state === 'short') qs.push(L + ': \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(it.e) + ', \u05d5\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e0\u05de\u05e9\u05db\u05ea \u05e2\u05d3 ' + dmy(e.de) + '. \u05d4\u05d0\u05dd \u05d9\u05d7\u05d5\u05d3\u05e9 \u05dc\u05e4\u05e0\u05d9 \u05db\u05df? \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05d0\u05ea \u05d4\u05de\u05e1\u05de\u05da \u05d4\u05de\u05d7\u05d5\u05d3\u05e9.');
    else if (it.state === 'soon') qs.push(L + ': \u05e4\u05d2 \u05d1-' + dmy(it.e) + '. \u05de\u05ea\u05d9 \u05d9\u05d2\u05d9\u05e2 \u05d4\u05de\u05e1\u05de\u05da \u05d4\u05de\u05d7\u05d5\u05d3\u05e9?');
  }
  if (!(Number(e.workers) > 0)) qs.push('\u05d0\u05e3 \u05e2\u05d5\u05d1\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 \u05d7\u05d5\u05e5 (\u05d8\u05d5\u05e4\u05e1 146.03). \u05de\u05d9 \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05d9\u05d2\u05d9\u05e2\u05d5?');
  return qs;
}

// The summary for Michael (WhatsApp: keyboard characters only, dates DD/MM/YYYY).
export function ctrCheckText(r, today) {
  const lines = [];
  const st = STATUS_L[r.status] || r.status || '';
  lines.push(r.company + ' (' + (r.kind === 'temp' ? '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea' + (r.ds && r.de ? ' ' + dmy(r.ds) + ' \u05e2\u05d3 ' + dmy(r.de) : '') : '\u05e7\u05d1\u05dc\u05df \u05e7\u05d1\u05d5\u05e2') + '): ' + st
    + (r.status === 'approved' && r.until ? ' \u05e2\u05d3 ' + dmy(r.until) + (r.until < today ? ' (\u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2)' : '') : '') + '.');
  if (r.works.length) lines.push('\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea: ' + r.works.join(', ') + '.');
  if (!r.filled) { lines.push('\u05d4\u05e7\u05d1\u05dc\u05df \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e9\u05dc\u05d7 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1, \u05d5\u05dc\u05db\u05df \u05d0\u05d9\u05df \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05d1\u05d3\u05d5\u05e7.'); return lines.join('\n'); }
  const line = (it) => {
    if (it.key === PER_WORKER && it.read) return '\u05d0\u05d9\u05e9\u05d5\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4: ' + it.n + ' \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d1\u05d2\u05d5\u05d1\u05d4' + (it.no_date || it.no_file ? ', \u05dc-' + Math.max(it.no_date, it.no_file) + ' \u05d7\u05e1\u05e8 \u05d0\u05d9\u05e9\u05d5\u05e8' : '') + (it.expired ? ', ' + it.expired + ' \u05e4\u05d2\u05d5' : '')
      + (it.short ? ', ' + it.short + ' \u05e4\u05d2\u05d9\u05dd \u05dc\u05e4\u05e0\u05d9 \u05e1\u05d5\u05e3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4' : '') + (it.e ? ', \u05d4\u05e8\u05d0\u05e9\u05d5\u05df \u05e4\u05d2 \u05d1-' + dmy(it.e) : '');
    return it.label + (it.e ? ' (\u05e2\u05d3 ' + dmy(it.e) + (it.from === 'register' ? ', \u05de\u05d4\u05de\u05e8\u05e9\u05dd' : '') + ')' : '') + (it.seen ? ' (\u05e0\u05e8\u05d0\u05d4: ' + it.seen + ')' : '')
      // the folder was read, whole, and holds no file for a slot that has a date: "ok" alone would hide it
      + (it.in_folder === 0 && it.e && !r.folder_partial ? ' (\u05d4\u05e7\u05d5\u05d1\u05e5 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4)' : '') + (it.need === 'optional' ? ' (\u05dc\u05d0 \u05d7\u05d5\u05d1\u05d4)' : '');
  };
  for (const s of CHECK_RANK) {
    const g = r.items.filter((x) => x.state === s && !(s === 'missing' && x.need === 'optional'));
    if (g.length) lines.push(STATE_L[s] + ': ' + g.map(line).join('; ') + '.');
  }
  if (!r.items.length) lines.push('\u05dc\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05d0\u05dc\u05d4 \u05d0\u05d9\u05df \u05de\u05e1\u05de\u05da \u05d7\u05d5\u05d1\u05d4 \u05d1\u05e8\u05e9\u05d9\u05de\u05d4.');
  if (r.items.some((x) => x.typed)) lines.push('\u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05d4\u05dd \u05de\u05d4 \u05e9\u05d4\u05e7\u05d1\u05dc\u05df \u05d4\u05e7\u05dc\u05d9\u05d3, \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05de\u05db\u05d9\u05dd.');
  if (!r.folder_read) lines.push('\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d4 \u05e2\u05db\u05e9\u05d9\u05d5, \u05d4\u05d1\u05d3\u05d9\u05e7\u05d4 \u05dc\u05e4\u05d9 \u05d4\u05e8\u05e9\u05d5\u05de\u05d4 \u05d1\u05dc\u05d1\u05d3.');
  if (r.folder_read && r.folder_partial) lines.push('\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05e7\u05d1\u05dc\u05df \u05e0\u05e7\u05e8\u05d0\u05d4 \u05d7\u05dc\u05e7\u05d9\u05ea (200 \u05d4\u05e7\u05d1\u05e6\u05d9\u05dd \u05d4\u05e8\u05d0\u05e9\u05d5\u05e0\u05d9\u05dd), \u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d9\u05e9 \u05d1\u05d4 \u05e7\u05d1\u05e6\u05d9\u05dd \u05e9\u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8\u05d5.');
  // the register is where the insurance comes from when the request carries none: not read = not checked, said in words
  if (r.register_read === false) lines.push('\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0 \u05e2\u05db\u05e9\u05d9\u05d5, ' + (r.items.some((x) => x.key === 'ins') ? '\u05d4\u05d1\u05d9\u05d8\u05d5\u05d7 \u05dc\u05e4\u05d9 \u05d4\u05e8\u05e9\u05d5\u05de\u05d4 \u05d1\u05dc\u05d1\u05d3.' : '\u05d4\u05d1\u05d9\u05d8\u05d5\u05d7 \u05dc\u05d0 \u05e0\u05d1\u05d3\u05e7.'));
  if (!r.workers_read && r.items.some((x) => x.key === PER_WORKER)) lines.push('\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d1\u05d2\u05d5\u05d1\u05d4 \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d4 \u05e2\u05db\u05e9\u05d9\u05d5.');
  if (r.questions.length) {
    lines.push('\u05e9\u05d0\u05dc\u05d5\u05ea \u05de\u05d5\u05e6\u05e2\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05df:');
    r.questions.forEach((q, i) => lines.push((i + 1) + '. ' + q));
    if (r.questions_more) lines.push('\u05d5\u05e2\u05d5\u05d3 ' + r.questions_more + ' \u05e9\u05d0\u05dc\u05d5\u05ea.');
  } else if (r.register_read !== false) lines.push('\u05d0\u05d9\u05df \u05e9\u05d0\u05dc\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05df \u05de\u05d4\u05e8\u05e9\u05d5\u05de\u05d4.');
  return lines.join('\n').slice(0, 3000);
}

// A contractor that is only in the register (no link request): what the register says, nothing more.
export function ctrRegisterOnly(reg, today) {
  const ins = YMD.test(String(reg.ins || '')) ? reg.ins : null, end = YMD.test(String(reg.e || '')) ? reg.e : null;
  const qs = [];
  if (ins && ins < today) qs.push(CTR_DOC_L.ins + ': \u05e4\u05d2 \u05d1-' + dmy(ins) + '. \u05e0\u05d0 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05de\u05e1\u05de\u05da \u05d1\u05ea\u05d5\u05e7\u05e3.');
  const text = one(reg.n, 80) + ': \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd' + (end ? ', \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d3 ' + dmy(end) + (end < today ? ' (\u05e4\u05d2)' : '') : ', \u05d1\u05dc\u05d9 \u05ea\u05d0\u05e8\u05d9\u05da \u05e1\u05d9\u05d5\u05dd') + '.\n'
    + (ins ? '\u05d1\u05d9\u05d8\u05d5\u05d7 \u05e2\u05d3 ' + dmy(ins) + (ins < today ? ' (\u05e4\u05d2)' : '') + '.' : '\u05d0\u05d9\u05df \u05ea\u05d0\u05e8\u05d9\u05da \u05d1\u05d9\u05d8\u05d5\u05d7 \u05d1\u05de\u05e8\u05e9\u05dd.') + '\n'
    + '\u05d0\u05d9\u05df \u05dc\u05d5 \u05d1\u05e7\u05e9\u05d4 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df, \u05d5\u05dc\u05db\u05df \u05d0\u05d9\u05df \u05d1\u05de\u05e2\u05e8\u05db\u05ea \u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e9\u05dc\u05d5. \u05db\u05d3\u05d9 \u05dc\u05e7\u05d1\u05dc \u05de\u05de\u05e0\u05d5 \u05de\u05e1\u05de\u05db\u05d9\u05dd: \u05e7\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df.'
    + (qs.length ? '\n\u05e9\u05d0\u05dc\u05d5\u05ea \u05de\u05d5\u05e6\u05e2\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05df:\n1. ' + qs[0] : '');
  return { ok: true, found: 'register', register: { name: one(reg.n, 80), e: end, active: reg.s || null, ins }, items: [], questions: qs, text };
}

// ---- the reads (GET only) ----
const hdr = (env) => { const k = env.SUPABASE_SERVICE_ROLE_KEY; return { apikey: k, Authorization: 'Bearer ' + k }; };
async function sbGet(env, path) {
  const r = await fetch(sbFrom(env) + '/rest/v1/' + path, { method: 'GET', headers: hdr(env), signal: tmo(SB_TIMEOUT_MS) });
  if (!r.ok) throw new Error(path.split('?')[0] + ' ' + r.status);
  return r.json();
}
// The folder's file names: an array, or {err} (never an empty list for a read that failed). Only a folder of a
// contractor (under CTR_DIR), no ".." and no empty part.
export async function ctrFolderNames(env, folder, deps) {
  const f = String(folder || '');
  const parts = f.split('/');
  if (f.indexOf(CTR_DIR + '/') !== 0 || parts.some((p) => !p || p === '.' || p === '..')) return { err: 'no folder' };
  let at;
  try { at = await deps.accessToken(env); } catch (x) { return { err: 'onedrive not connected' }; }
  const r = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + parts.map(encodeURIComponent).join('/') + ':/children?$select=name,file&$top=200', { method: 'GET', headers: { Authorization: 'Bearer ' + at.token }, signal: tmo(CHECK_GRAPH_MS) }).catch(() => null);
  if (!r) return { err: 'onedrive timeout' };
  if (r.status === 404) return { err: 'folder not found' };
  if (!r.ok) return { err: 'onedrive ' + r.status };
  const j = await r.json().catch(() => null);
  if (!j || !Array.isArray(j.value)) return { err: 'onedrive answer' };
  return { names: j.value.filter((x) => x && x.file && typeof x.name === 'string').map((x) => x.name), partial: !!j['@odata.nextLink'] };
}

export async function ctrDocsCheck(env, body, nowMs, deps) {
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const today = ilDay(nowMs);
  const rows = await sbGet(env, 'server_state?select=value&key=eq.' + CTR_STATE);
  const f = ctrFind(stateList(rows && rows[0] && rows[0].value), body);
  if (f.error) return { ok: false, error: f.error };
  if (f.candidates) return { ok: true, found: 'many', candidates: f.candidates, more: f.more, text: '\u05d9\u05e9 \u05db\u05de\u05d4 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05d1\u05e9\u05dd \u05d3\u05d5\u05de\u05d4: ' + f.candidates.map((c) => c.company).join(', ') + '. \u05d0\u05d9\u05d6\u05d4 \u05de\u05d4\u05dd?' };
  // the register: no phone, no contact; the company number only to tell two rows apart, never in the answer
  const reg = await sbGet(env, 'ctr?select=id,n,cid,ty,e,s,ins&limit=2000').catch(() => null);
  if (f.none) {
    if (!Array.isArray(reg)) return { ok: false, error: 'read failed: ctr' };
    const hit = reg.filter((x) => x && normName(x.n) === f.name);
    const near = hit.length ? hit : (f.name.length >= 3 ? reg.filter((x) => { const o = normName(x && x.n); return o.length >= 3 && (o.indexOf(f.name) >= 0 || f.name.indexOf(o) >= 0); }) : []);
    if (!near.length) return { ok: true, found: 'none', items: [], questions: [], text: '\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9 \u05e7\u05d1\u05dc\u05df \u05d1\u05e9\u05dd \u05d4\u05d6\u05d4, \u05dc\u05d0 \u05d1\u05d1\u05e7\u05e9\u05d5\u05ea \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d5\u05dc\u05d0 \u05d1\u05de\u05e8\u05e9\u05dd \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.' };
    if (near.length > 1) return { ok: true, found: 'many', candidates: near.slice(0, CHECK_CAND_MAX).map((x) => ({ company: one(x.n, 80), register: true })), more: Math.max(0, near.length - CHECK_CAND_MAX), text: '\u05d9\u05e9 \u05db\u05de\u05d4 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05d1\u05e9\u05dd \u05d3\u05d5\u05de\u05d4 \u05d1\u05de\u05e8\u05e9\u05dd: ' + near.slice(0, CHECK_CAND_MAX).map((x) => one(x.n, 80)).join(', ') + '. \u05d0\u05d9\u05d6\u05d4 \u05de\u05d4\u05dd?' };
    return ctrRegisterOnly(near[0], today);
  }
  const e = f.e;
  let row = null;
  if (Array.isArray(reg)) {
    row = (e.reg && reg.find((x) => x && x.id === e.reg)) || null;
    if (!row) { const m = matchCtr(reg, e); if (m.id) row = reg.find((x) => x.id === m.id) || null; }
  }
  const fo = e.folder ? await ctrFolderNames(env, e.folder, deps).catch(() => ({ err: 'onedrive' })) : { err: 'no folder' };
  const reads = e.talk && e.status !== 'sent' ? await sbGet(env, 'toolbox_reads?select=job,equip&limit=400&talk_id=eq.' + encodeURIComponent(String(e.talk))).catch(() => null) : null;
  const out = ctrDocsReport(e, row, fo.names || null, Array.isArray(reads) ? reads : null, today, { register_read: Array.isArray(reg), folder_partial: !!fo.partial });
  return Object.assign({ ok: true, found: 'request', others: f.others, folder_err: fo.err || null }, out);
}

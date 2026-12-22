// Does the file match its field? (22/12/2026, Michael on WhatsApp: "but this is a height work certificate, by the document I see.
// Why does it say crane here?"). A contractor of the January 2027 shutdown put a height training certificate in the crane
// inspection field and an ID card in the crane operator license field, typed a "valid until" that is not in the document, and
// the approval question then reported that day as the crane inspection. Now each document of the send is shown to a Workers AI
// vision model with the field it was attached to (the scan stays inside our Cloudflare account, as _ocr.js), before the
// approval question: a field whose every file is "no" goes into bad_docs (the same field as routine-db ctr_doc_bad, PR 3707) and
// loses its typed date (doc_e), what the model saw is kept in doc_chk, the question to Michael says so, and the board counts it missing.
// A warning, never a block: the model can be wrong, and Michael decides (as idwarn, 16/12/2026).
import { CTR_DOC_L } from './_ctr.js';
import { OCR_MODELS, aiSee, pdfJpegs } from './_ocr.js';

// What each field must hold, in words the model reads. Not the workers' own height certificates (their row, wi): a later step.
export const DOC_WHAT = {
  ins: 'a certificate of insurance (confirmation of insurance policies) signed by an insurance company',
  plat: "a certified inspector's periodic inspection report for a lifting platform or a lifting device",
  elcl: 'an electrician license',
  crane: "a certified inspector's periodic inspection report for a crane or for lifting accessories (slings, chains, hooks)",
  oper: 'a crane operator license',
  sds: 'a safety data sheet (SDS / MSDS) of a chemical product',
  // 22/12/2026, Michael on WhatsApp: "it is the same thing, when work in a confined space is trained, it is the same work":
  // the height work training approval (appendix A) whose area 4 "inside a confined space" is not struck out counts here.
  cnft: 'a certificate of training for work in a confined space. ALSO ACCEPTED as yes: a training approval for work at height '
    + '(appendix A, in Hebrew \u05e0\u05e1\u05e4\u05d7 \u05d0) in which area 4 "inside a confined space" '
    + '(\u05d1\u05ea\u05d5\u05da \u05de\u05e7\u05d5\u05dd \u05de\u05d5\u05e7\u05e3) is NOT crossed out; if area 4 is crossed out it is no',
  frkl: 'a forklift driving license',
};
export const DOC_CHK_MAX = 8;          // files looked at in one send (each is one model call)
export const DOC_CHK_MS = 25000;       // all of them together; what is not answered by then stays "unsure"
export const DOC_IS_MAX = 60;
export const docPrompt = (k) => 'This file was uploaded in the field for: ' + DOC_WHAT[k] + '. Look at the document. Is it that kind of document? '
  + 'Answer with one line of JSON only: {"match":"yes" or "no" or "unsure","is":"what the document actually is, at most 8 words, in Hebrew"}. '
  + 'An ID card, a different certificate, a different license or an unrelated photo is "no".';

// Keyboard characters only (people-text.md): the model's words reach Michael's WhatsApp.
export const cleanIs = (s) => String(s || '').replace(/[^\u05d0-\u05eaA-Za-z0-9 ,()'"-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DOC_IS_MAX);
// Pure: the model's answer -> {m, is} or null.
export function parseVerdict(s) {
  const t = String(s || '');
  let o = null;
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { o = JSON.parse(t.slice(a, b + 1)); } catch (e) { o = null; } }
  let m = o && typeof o.match === 'string' ? o.match.toLowerCase().trim() : '';
  if (!m) { const r = /"?match"?\s*:\s*"?(yes|no|unsure)/i.exec(t); m = r ? r[1].toLowerCase() : ''; }
  if (['yes', 'no', 'unsure'].indexOf(m) < 0) return null;
  return { m, is: cleanIs(o && o.is) };
}
// The picture of a file: a photo as it is, a PDF's first page when it is a scan (a JPEG inside). null = not looked at.
export function docImage(u8, type) {
  if (!u8 || !u8.length) return null;
  const t = String(type || '');
  if (t === 'image/jpeg' || t === 'image/png') return { img: u8, mime: t };
  if (t === 'application/pdf') { const j = pdfJpegs(u8, 1)[0]; return j ? { img: j, mime: 'image/jpeg' } : null; }
  return null;
}
async function oneFile(env, x) {
  const im = docImage(x.bytes, x.type);
  if (!im) return null;
  for (const model of OCR_MODELS) {
    try { const v = parseVerdict(await aiSee(env, model, im.img, im.mime, docPrompt(x.doc), 120)); if (v) return v; } catch (e) { /* the next model */ }
  }
  return null;
}
// Pure: the files' verdicts -> one per field. Any "yes" = yes; every looked-at file "no" = no; otherwise unsure.
export function docMerge(list) {
  const by = {};
  for (const r of list || []) { if (!r || !r.doc) continue; (by[r.doc] = by[r.doc] || []).push(r.v); }
  const out = {};
  for (const k of Object.keys(by)) {
    const vs = by[k].filter(Boolean);
    if (!vs.length) continue;
    if (vs.some((v) => v.m === 'yes')) out[k] = { m: 'yes' };
    else if (vs.every((v) => v.m === 'no')) out[k] = { m: 'no', is: vs[0].is || '' };
    else out[k] = { m: 'unsure' };
  }
  return Object.keys(out).length ? out : null;
}
// files = the send's saved files ({doc, bytes, type, wi}). {crane: {m, is}, ...} or null (no binding, nothing to look at).
export async function docCheck(env, files, ms) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  const todo = (files || []).filter((x) => x && DOC_WHAT[x.doc] && x.wi == null && x.bytes).slice(0, DOC_CHK_MAX);
  if (!todo.length) return null;
  const res = todo.map(() => null);
  const all = Promise.all(todo.map((x, i) => oneFile(env, x).then((v) => { res[i] = v; }, () => null)));
  let timer;
  await Promise.race([all, new Promise((r) => { timer = setTimeout(r, ms || DOC_CHK_MS); })]);
  clearTimeout(timer);
  return docMerge(todo.map((x, i) => ({ doc: x.doc, v: res[i] })));
}
// The fields marked "no".
export const docBad = (chk) => (chk && typeof chk === 'object' ? Object.keys(chk).filter((k) => CTR_DOC_L[k] && chk[k] && chk[k].m === 'no') : []);
// doc_e without the fields whose file does not match (their typed date says nothing about the document).
export function docEOk(docE, chk) {
  const bad = docBad(chk), o = {};
  for (const k of Object.keys(docE || {})) if (bad.indexOf(k) < 0) o[k] = docE[k];
  return o;
}
// One line for Michael (the approval question, the answer, the board): '' when nothing is marked.
export function docBadLine(e) {
  const chk = (e && e.doc_chk && typeof e.doc_chk === 'object') ? e.doc_chk : {};
  const bad = (Array.isArray(e && e.bad_docs) ? e.bad_docs : []).filter((k) => Object.prototype.hasOwnProperty.call(DOC_WHAT, k));
  if (!bad.length) return '';
  return '\u05e9\u05d9\u05dd \u05dc\u05d1: \u05d4\u05e7\u05d5\u05d1\u05e5 \u05e9\u05e6\u05d5\u05e8\u05e3 \u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd \u05dc\u05de\u05e9\u05d1\u05e6\u05ea: '
    + bad.map((k) => CTR_DOC_L[k] + (chk[k] && chk[k].is ? ' (\u05e0\u05e8\u05d0\u05d4 \u05db\u05de\u05d5: ' + cleanIs(chk[k].is) + ')' : '')).join('; ')
    + '. \u05d4\u05ea\u05d5\u05e7\u05e3 \u05e9\u05d4\u05e7\u05d1\u05dc\u05df \u05d4\u05e7\u05dc\u05d9\u05d3 \u05dc\u05de\u05e9\u05d1\u05e6\u05ea \u05d4\u05d6\u05d5 \u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8, \u05d5\u05d4\u05de\u05e1\u05de\u05da \u05e0\u05d7\u05e9\u05d1 \u05d7\u05e1\u05e8.\n';
}

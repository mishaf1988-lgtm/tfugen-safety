// The signed permit of a work Michael approved (05/11/2026, stage B of the weekly works link, DECISIONS "\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05d4\u05d7\u05ea\u05d5\u05de\u05d4
// \u05dc\u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05d0\u05d5\u05e9\u05e8\u05d4"; Michael: "a work permit form as it exists, signed, to the maintenance manager, to me, and filed").
//
// One PDF per work: the factory's own "\u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4" filled from the work, then its "\u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea" filled, the kinds of
// work and their measures marked, Michael's signature stamped (functions/_sign.js stampPdf). The templates are the
// factory's Word files in OneDrive (safety folder 18), the contractors' ones or the maintenance workers' ones. The
// filled .docx files are put in the filing folder and Microsoft renders each to PDF (Graph ?format=pdf, as Word prints
// it, the logo kept, like od_pdf in routine-db.js); the two PDFs are merged with pdf-lib, stamped and filed beside them
// (Word + PDF, DECISIONS 01/11/2026). Nothing is ever replaced: every upload is conflictBehavior=rename.
//
// The forms have no tables: a blank is a run of underscores inside a paragraph, often split over several runs. A
// paragraph is found by the start of its text (its label), its blanks are filled in order; a value goes in the first
// run of its blank (that run's formatting) and the rest of the blank's underscores are removed; a blank with no value
// stays. A ticked measure: its box (U+F00E in the form's symbol font) becomes an X in Arial. Only word/document.xml
// changes; every other part (the header with the logo, the media) is copied byte for byte (_xlsxpatch writeZip).
//
// Where the signature goes: a hidden marker (white, 8pt) is written in the document beside the safety officer's line;
// the rendered PDF is searched for it (findTextSpot) and the signature drawn there. Not found = the fixed spot
// measured on the contractors' template (PERMIT_SPOT of routine-db.js) or, on the maintenance workers' form, the
// default corner; the result says which.
import { readZip, writeZip, entryText } from './_xlsxpatch.js';
import { PDFDocument } from './_pdflib.js';
import { stampPdf, SIGN_BUCKET, SIGN_OBJ, ilDate } from './_sign.js';
import { findTextSpot, countText } from './_pdftext.js';
import { GRAPH_TIMEOUT_MS as GRAPH_MS, FILE_TIMEOUT_MS as FILE_MS, SB_TIMEOUT_MS as SB_MS, tmo } from './_shared.js';
import { SITE } from './_site.js';
import { buildForm } from './_permitform.js';

// The safety folder (routine-db.js OD_ROOT; not imported: routine-db imports works.js, which imports this file).
export const OD_SAFETY = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/';
export const PERMIT_TOP = '18_\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d1\u05e1\u05d9\u05db\u05d5\u05df \u05d2\u05d1\u05d5\u05d4';
const TPL = PERMIT_TOP + '/01_\u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d5\u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/';
// [the work permit, the safety permit] per who does the work (works.js: 'ctr' a contractor, 'emp' the factory's workers).
// The contractors' ones are .docx copies of the .doc originals (DECISIONS 05/11/2026, "\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd").
export const TEMPLATES = {
  ctr: [TPL + '\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd/2025-10-30 - \u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 - \u05ea\u05d1\u05e0\u05d9\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.docx', TPL + '\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd/2025-10-30 - \u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea - \u05ea\u05d1\u05e0\u05d9\u05ea \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.docx'],
  emp: [TPL + '\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d0\u05d7\u05d6\u05e7\u05d4/2026-06-24 - \u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 - \u05ea\u05d1\u05e0\u05d9\u05ea \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d0\u05d7\u05d6\u05e7\u05d4.docx', TPL + '\u05ea\u05d1\u05e0\u05d9\u05d5\u05ea \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d0\u05d7\u05d6\u05e7\u05d4/2026-06-24 - \u05d4\u05e8\u05e9\u05d0\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea - \u05ea\u05d1\u05e0\u05d9\u05ea \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d0\u05d7\u05d6\u05e7\u05d4.docx'],
};
export const FILED_DIR = PERMIT_TOP + '/02_\u05d4\u05e8\u05e9\u05d0\u05d5\u05ea \u05d7\u05ea\u05d5\u05de\u05d5\u05ea';
export const PERMIT_MAX = 8 * 1024 * 1024;   // a template or a rendered PDF read whole into the Worker
export const ATTACH_MAX = 3 * 1024 * 1024;   // Graph sendMail takes about 4MB a request; above this the mail carries a link
// 03/12/2026 (Michael, after WK-0412-1: "only the relevant sections"): the safety permit without the sections of kinds the
// work does not have. On since 03/12/2026: Michael approved the sample PDF (it changes the look of the factory's form).
export const PERMIT_ONLY_RELEVANT = true;
export const SIGN_MARK = 'qzxSgq';  // no word in Hebrew or English has it ("eSign" collided with "design")
export const SIG_W = 90;
// The live PDF of 05/11/2026: the full stamp (signature, name stamp, date) overlapped the lines above and below the
// officer's line. On a form line: the signature alone, at most this tall (points).
export const SIG_MAX_H = 38;  // Michael 05/11/2026 on 16: "too small, you can't see it's mine"; the room between the lines
// above and below the officer's line is about 45 points, so it dips 8 below the line (SIG_DROP) and fills the rest
export const SIG_DROP = 8;
// PERMIT_SPOT of routine-db.js (measured on the contractors' safety template 22/10/2026), on the safety form's page 2.
export const FALLBACK_SPOT = { x: 225, y: 342, w: 90 };

// The section of each kind in the safety form, by the start of its title, and how the work's measures (works.js CATS
// items, in the form's own order) map to the form's boxes when they are not one to one.
export const HEADS = { hot: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05de\u05d5\u05ea', hgt: '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4', elc: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05e9\u05de\u05dc', eng: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e0\u05d9\u05ea\u05d5\u05e7 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4', lft: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d4\u05e0\u05e4\u05d4',
  chm: '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e7\u05e8\u05d1\u05ea \u05db\u05d9\u05de\u05d9\u05e7\u05dc\u05d9\u05dd', cnf: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d1\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3', rof: '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e2\u05dc \u05d2\u05d2\u05d5\u05ea' };
export const SEC_STOP = '\u05db\u05dc\u05dc\u05d9';
export const BOX_MAP = { elc: { 0: [0, 1] }, rof: { 5: [5, 6] } };
// The boxes in the title of hot work: welding, cutting, grinding, soldering, ticked by the description's words.
export const HOT_SUBS = [/\u05e8\u05d9\u05ea\u05d5?[\u05db\u05da]|\u05dc\u05e8\u05ea\u05da/, /\u05d7\u05d9\u05ea\u05d5?[\u05db\u05da]|\u05dc\u05d7\u05ea\u05d5\u05da/, /\u05d4\u05e9\u05d7\u05d6|\u05dc\u05d4\u05e9\u05d7\u05d9\u05d6|\u05de\u05e9\u05d7\u05d6\u05ea/, /\u05d4\u05dc\u05d7\u05de|\u05dc\u05d4\u05dc\u05d7\u05d9\u05dd/];
export const BOX = '\uf00e';

// ---- the Word file ----
const xesc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xun = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
export const norm = (s) => String(s || '').replace(/[\s\u00a0]+/g, ' ').trim();
// Innermost paragraphs (no paragraph inside), runs, text nodes.
const P_RE = /<w:p\b[^>]*>(?:(?!<w:p\b)[\s\S])*?<\/w:p>/g;
const R_RE = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
const T_RE = /<w:t(\s[^>]*)?>([^<]*)<\/w:t>/g;
const BLANK_RE = /_+(?:[ \t\u00a0]*_+)*/g;
const ARIAL = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>';
const MARK_RUN = '<w:r><w:rPr>' + ARIAL + '<w:color w:val="FFFFFF"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr><w:t>' + SIGN_MARK + '</w:t></w:r>';

function para(px, s) {
  const runs = [], nodes = []; let text = '';
  for (const m of px.matchAll(R_RE)) {
    const ri = runs.length;
    runs.push({ s: m.index, xml: m[0] });
    for (const t of m[0].matchAll(T_RE)) { const txt = xun(t[2]); nodes.push({ ri, s: t.index, len: t[0].length, at: text.length, txt, cur: txt }); text += txt; }
  }
  return { px, s, runs, nodes, text, fills: [], font: {}, before: {}, prefix: '', append: '' };
}
export const blanksOf = (text) => [...String(text).matchAll(BLANK_RE)].map((m) => [m.index, m.index + m[0].length]);
// One character of the paragraph's text, changed in place (same length, so other offsets stay).
function setChar(P, i, ch) {
  const n = P.nodes.find((x) => i >= x.at && i < x.at + x.txt.length);
  if (!n) return false;
  const k = i - n.at;
  n.cur = n.cur.slice(0, k) + ch + n.cur.slice(k + 1);
  P.font[n.ri] = true;
  return true;
}
// A value into a blank: in its first node, the rest of the blank removed; a space where it touches a letter.
function put(P, b, val) {
  const [s, e] = b, t = P.text;
  const v = (s > 0 && !/\s/.test(t[s - 1]) ? ' ' : '') + val + (e < t.length && !/\s/.test(t[e]) ? ' ' : '');
  let first = true;
  for (const n of P.nodes) {
    const ns = n.at, ne = n.at + n.txt.length;
    if (ne <= s || ns >= e) continue;
    const lo = Math.max(s, ns) - ns, hi = Math.min(e, ne) - ns;
    n.cur = n.cur.slice(0, lo) + (first ? v : '') + n.cur.slice(hi);
    first = false;
  }
}
function setFont(x) {
  if (x.indexOf('<w:rPr>') >= 0) return x.replace(/<w:rFonts\b[^>]*\/>/, '').replace('<w:rPr>', '<w:rPr>' + ARIAL);
  return x.replace(/^(<w:r\b[^>]*>)/, '$1<w:rPr>' + ARIAL + '</w:rPr>');
}
function unpara(P) {
  // fills from the last blank back (a node's earlier offsets stay valid), then the title's prefix
  P.fills.sort((a, b) => b[0][0] - a[0][0]).forEach(([b, v]) => { if (v && typeof v === 'object' && v.hidden) return; put(P, b, v); });
  P.fills.forEach(([b, v]) => {
    if (!(v && typeof v === 'object' && v.hidden)) return;
    const n = P.nodes.find((x) => b[0] >= x.at && b[0] < x.at + x.txt.length);
    if (n) P.before[n.ri] = (P.before[n.ri] || '') + MARK_RUN;
  });
  if (P.prefix) { const n = P.nodes.find((x) => x.cur.trim()); if (n) n.cur = n.cur.replace(/^(\s*)/, '$1' + P.prefix); }
  let px = P.px;
  for (let i = P.runs.length - 1; i >= 0; i--) {
    const r = P.runs[i]; let x = r.xml;
    const ns = P.nodes.filter((n) => n.ri === i);
    for (let k = ns.length - 1; k >= 0; k--) { const n = ns[k]; if (n.cur !== n.txt) x = x.slice(0, n.s) + '<w:t xml:space="preserve">' + xesc(n.cur) + '</w:t>' + x.slice(n.s + n.len); }
    if (P.font[i]) x = setFont(x);
    if (P.before[i]) x = P.before[i] + x;
    if (x !== r.xml) px = px.slice(0, r.s) + x + px.slice(r.s + r.xml.length);
  }
  return px + P.append;
}
const BAN_C = 'C00000';
const BAN_BDR = ['top', 'left', 'bottom', 'right'].map((s) => '<w:' + s + ' w:val="single" w:sz="18" w:space="4" w:color="' + BAN_C + '"/>').join('');
const banPara = (text, sz, bold) => '<w:p><w:pPr><w:pBdr>' + BAN_BDR + '</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="FDECEA"/><w:bidi/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>'
  + '<w:r><w:rPr>' + ARIAL + (bold ? '<w:b/><w:bCs/>' : '') + '<w:color w:val="' + BAN_C + '"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:rtl/></w:rPr><w:t xml:space="preserve">' + xesc(text) + '</w:t></w:r></w:p>';
export function bannerXml(b) {
  return banPara(b.title, 32, true) + (b.lines || []).map((l) => banPara(l, 22, true)).join('') + '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>';
}
// A new line after a paragraph, in its paragraph and run formatting (never its section break).
function lineAfter(P, text, marker) {
  const ppr = ((/<w:pPr>[\s\S]*?<\/w:pPr>/.exec(P.px) || [''])[0]).replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/, '');
  const r0 = P.nodes.length ? P.runs[P.nodes[0].ri].xml : '';
  const rpr = (/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r0) || [''])[0];
  return '<w:p>' + ppr + '<w:r>' + rpr + '<w:t xml:space="preserve">' + xesc(text) + ' </w:t></w:r>' + (marker ? MARK_RUN : '') + '</w:p>';
}

// spec = {
//   fill: [{ at: label (start of the paragraph's text), nth: which paragraph with that start (0), vals: [value per
//          blank in order; '' / null = left blank; { hidden: true } = the signature marker] }],
//   sections: [{ head, mark: true (an X before the title), boxes: [box index in the section], headBoxes: [box index
//          in the title], other: text for the section's "other" blank (its box ticked) }],
//   append: { after: label, text, marker: true } }
// Returns { bytes, report: { filled, ticked, missing: [what was not found] } }.
export async function fillPermit(bytes, spec) {
  const entries = readZip(bytes);
  const doc = entries.find((e) => e.name === 'word/document.xml');
  if (!doc) throw new Error('not a word file');
  const xml = await entryText(doc, 4 * 1024 * 1024);
  const paras = [...xml.matchAll(P_RE)].map((m) => para(m[0], m.index));
  const report = { filled: 0, ticked: 0, missing: [] };
  const starts = (P, at) => norm(P.text).indexOf(norm(at)) === 0;
  const find = (at, nth) => paras.filter((P) => starts(P, at))[nth || 0] || null;
  for (const f of (spec.fill || [])) {
    const P = find(f.at, f.nth);
    if (!P) { if (f.vals.some((v) => v)) report.missing.push(f.at); continue; }
    const bl = blanksOf(P.text);
    f.vals.forEach((v, i) => {
      if (!v) return;
      if (!bl[i]) { report.missing.push(f.at + ' #' + i); return; }
      P.fills.push([bl[i], typeof v === 'object' ? v : String(v)]); report.filled++;
    });
  }
  const heads = Object.values(HEADS).map(norm);
  const bound = (P) => { const t = norm(P.text); return t.indexOf(SEC_STOP) === 0 || heads.some((h) => t.indexOf(h) === 0); };
  const boxesIn = (P) => { const o = []; for (let i = 0; i < P.text.length; i++) if (P.text[i] === BOX) o.push(i); return o; };
  for (const sec of (spec.sections || [])) {
    const hi = paras.findIndex((P) => starts(P, sec.head));
    if (hi < 0) { report.missing.push(sec.head); continue; }
    const H = paras[hi];
    if (sec.mark) H.prefix = 'X ';
    const hb = boxesIn(H);
    (sec.headBoxes || []).forEach((j) => { if (hb[j] !== undefined && setChar(H, hb[j], 'X')) report.ticked++; else report.missing.push(sec.head + ' title #' + j); });
    const body = [];
    for (let i = hi + 1; i < paras.length && !bound(paras[i]); i++) body.push(paras[i]);
    const boxes = [].concat(...body.map((P) => boxesIn(P).map((i) => [P, i])));
    (sec.boxes || []).forEach((j) => { if (boxes[j] && setChar(boxes[j][0], boxes[j][1], 'X')) report.ticked++; else report.missing.push(sec.head + ' #' + j); });
    if (sec.other) {
      // the blank right after the word "other" (the electrical section's motor / electrician blanks are not it)
      const otherAt = (x) => blanksOf(x.text).find((b) => /\u05d0\u05d7\u05e8\s*$/.test(x.text.slice(0, b[0])));
      const P = body.find((x) => otherAt(x));
      if (!P) {
        // A section whose form has no "other" blank (06/11/2026, handoff gap (c)): the text goes on its own line
        // under the section's last line, so what the worker wrote is not lost.
        const last = body.length ? body[body.length - 1] : H;
        last.append += lineAfter(last, '\u05d0\u05d7\u05e8: ' + sec.other); report.filled++;
        continue;
      }
      const b = otherAt(P);
      const box = boxesIn(P).filter((i) => i < b[0]).pop();
      if (box !== undefined && setChar(P, box, 'X')) report.ticked++;
      P.fills.push([b, sec.other]); report.filled++;
    }
  }
  // spec.drop: heads of sections left out whole (the head and its lines up to the next section). No section break
  // lives inside a paragraph of these forms; one that did is kept, never cut.
  for (const head of (spec.drop || [])) {
    const hi = paras.findIndex((P) => starts(P, head));
    if (hi < 0) { report.missing.push(head); continue; }
    for (let i = hi; i < paras.length && (i === hi || !bound(paras[i])); i++) if (paras[i].px.indexOf('<w:sectPr') < 0) paras[i].drop = true;
  }
  // The work permit's list of kinds ("\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4:, \u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d7\u05e9\u05de\u05dc,: ..."): "X " before each kind of the work, in the line
  // where it appears (the live PDF of 05/11/2026 showed the work permit with none marked). Right to left within a
  // paragraph, so an insertion never moves the next one.
  const marks = new Map();
  for (const word of (spec.markWords || [])) {
    const P = paras.find((x) => x.text.indexOf(word) >= 0);
    if (!P) { report.missing.push(word); continue; }
    if (!marks.has(P)) marks.set(P, []);
    marks.get(P).push(P.text.indexOf(word));
  }
  for (const [P, at] of marks) at.sort((a, b) => b - a).forEach((i) => { if (setChar(P, i, 'X ' + P.text[i])) report.ticked++; });
  if (spec.under) {
    const P = find(spec.under.at, 0);
    if (P) { spec.under.lines.forEach((t) => { P.append += lineAfter(P, t); report.filled++; }); } else report.missing.push(spec.under.at);
  }
  for (const a of [].concat(spec.append || [], spec.appends || [])) {  // appends: several lines, in order, after their paragraphs
    const P = find(a.after, 0);
    if (P) { P.append += lineAfter(P, a.text, a.marker); report.filled++; } else report.missing.push(a.after);
  }
  let out = xml;
  for (let i = paras.length - 1; i >= 0; i--) {
    const P = paras[i], nx = P.drop ? '' : unpara(P);
    if (nx !== P.px) out = out.slice(0, P.s) + nx + out.slice(P.s + P.px.length);
  }
  // spec.banner: { title, lines } = a red box (paragraph borders, so Word draws one frame) at the top of the body.
  if (spec.banner) {
    const at = out.search(/<w:body>/);
    if (at >= 0) { const k = at + '<w:body>'.length; out = out.slice(0, k) + bannerXml(spec.banner) + out.slice(k); report.filled++; } else report.missing.push('banner');
  }
  doc.text = out;
  return { bytes: await writeZip(entries), report };
}

// ---- what goes where (pure) ----
const dmy = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
// The signature marker never comes from what a link user typed (security review 05/11/2026): "eSign" in a value
// would move Michael's signature next to it. Removed in both directions, any spacing.
// Until nothing changes (security review 06/11/2026): one pass turned "qzxqzxSgqSgq" into the marker itself.
export const unmark = (s) => {
  let x = String(s), y;
  do { y = x; x = x.replace(/q\s*z\s*x\s*s\s*g\s*q|q\s*g\s*s\s*x\s*z\s*q/gi, ''); } while (x !== y);
  return x;
};
// Invisible format characters out first (soft hyphen, word joiner, CGJ, variation selectors...): a converter that drops
// them would join the marker back (security review 06/11/2026).
const INVIS = /[\p{Cf}\u034f\ufe00-\ufe0f]/gu;
const one = (s, max) => unmark(norm(String(s || '').replace(INVIS, '').replace(/[\r\n]+/g, ', '))).slice(0, max);
const DESC_AT = '\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4';
export const COND_HEAD = '\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05e7\u05d1\u05e2 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea';
export function condLines(w) {
  const st = (w && w.st) || {}, c = Array.isArray(st.cond) ? st.cond : [], fw = st.chk && st.chk.hot && st.chk.hot.fw;
  const out = [];
  if (c.length) { out.push(COND_HEAD + ':'); c.forEach((x, i) => out.push((i + 1) + '. ' + one(x, 200))); }
  if (fw) out.push('\u05e6\u05d5\u05e4\u05d4 \u05d4\u05d0\u05e9: ' + one(fw, 60));
  return out;
}
export const CLOSED_TITLE = '\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4';
// The lines of the closed banner (pure). o.cdate: the day it was closed (DD/MM/YYYY).
export function closedBanner(w, o, nm) {
  const st = (w && w.st) || {}, c = (st.chk && st.chk.close) || {};
  const tm = (v) => (/^\d{1,2}:\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : '');
  const day = /^\d{2}\/\d{2}\/\d{4}$/.test(String(st.cld || '')) ? st.cld : (/^\d{2}\/\d{2}\/\d{4}$/.test(String(o.cdate || '')) ? o.cdate : '');
  const a = [], b = [];
  if (day) a.push('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d2\u05d9\u05e8\u05d4: ' + day);
  if (tm(c.end)) a.push('\u05e9\u05e2\u05ea \u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4: ' + tm(c.end));
  if (tm(c.c30)) b.push('\u05d1\u05d3\u05d9\u05e7\u05d4 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd: ' + tm(c.c30));
  const by = nm(c.by);
  if (by) b.push('\u05e0\u05e1\u05d2\u05e8\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9: ' + by);
  const lines = [a.join(' | '), b.join(' | '), '\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4, \u05d4\u05de\u05e7\u05d5\u05dd \u05e0\u05e7\u05d9 \u05d5\u05d1\u05d8\u05d5\u05d7' + (Array.isArray(st.cond) && st.cond.length ? ', \u05d5\u05d4\u05ea\u05e0\u05d0\u05d9\u05dd \u05e9\u05dc \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d5\u05e6\u05e2\u05d5' : '')].filter(Boolean);
  // the title alone: a permit number in brackets is turned around in a right-to-left line (seen in the render 06/12/2026)
  return { title: CLOSED_TITLE, lines };
}
// w: a work as works.js rowToWork gives it (who, con, sup, ph, wkr, area, dep, ds, de, ts, te, desc, cats, st);
// o: { num, date (DD/MM/YYYY, the approval), closed }. form: 'work' | 'safety'.
export const nm = (v) => one(v, 60).split(/[,;]/)[0].replace(/[^\p{L} '\-.\u05f3]/gu, ' ').replace(/\u05d0\u05d5\u05e9\u05e8 \u05e2\u05dc \u05d9\u05d3\u05d9|\u05d4\u05d5\u05d2\u05e9 \u05e2\u05dc \u05d9\u05d3\u05d9|\u05e0\u05e1\u05d2\u05e8 \u05e2\u05dc \u05d9\u05d3\u05d9|\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);  // a name: letters only, up to the first comma
export function permitSpec(form, w, o) {
  const ctr = w.who === 'ctr';
  const okn = w.st && w.st.okn;
  const desc = one(w.desc, 600) + (okn ? ' | \u05d4\u05e2\u05e8\u05d5\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4: ' + one(okn, 200) : '');
  const firstWkr = one(String(w.wkr || '').split(/[,;\n]/)[0], 60);
  const fill = [
    { at: '\u05de\u05e1\u05e4\u05e8 \u05d4\u05e8\u05e9\u05d0\u05d4', vals: [one(o.num, 20)] },
    { at: '\u05ea\u05d0\u05e8\u05d9\u05da \u05ea\u05d7\u05d9\u05dc\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', vals: [dmy(w.ds), dmy(w.de), w.ts, w.te] },
    { at: ctr ? '\u05e9\u05dd \u05e7\u05d1\u05dc\u05df' : '\u05e9\u05dd \u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d6\u05e7\u05d4', vals: [ctr ? one(w.con, 80) : (firstWkr || one(w.sup, 60)), one(w.sup, 60), one(w.ph, 20)] },
    { at: '\u05e9\u05de\u05d5\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd', vals: [one(w.wkr, 300)] },
    { at: '\u05de\u05e7\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', vals: [one(w.area, 80), one(w.dep, 80)] },
    { at: '\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', vals: [desc] },
  ];
  const chk = (w.st && w.st.chk) || {};
  if (o.closed && chk.close) {
    fill.push({ at: '\u05d0\u05e0\u05d9 \u05de\u05d0\u05e9\u05e8 \u05d1\u05d6\u05d4 \u05db\u05d9 \u05e1\u05d9\u05d9\u05de\u05ea\u05d9', vals: [chk.close.end] });
    fill.push({ at: '\u05e9\u05dd \u05d4\u05de\u05d1\u05e6\u05e2', nth: 1, vals: [one(chk.close.by, 60)] });
  }
  // 03/12/2026 (DECISIONS "\u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d4\u05e8\u05e9\u05d0\u05d4"): Michael's conditions (works.js COND_MARK) and the fire watch, as lines under
  // the description in both forms, marked as his.
  const under = condLines(w);
  // 03/12/2026 (DECISIONS "חתימות דיגיטליות בהרשאת עבודה"): who submitted, who approved and who closed are lines of text from the system's own
  // record (no handwriting, no signature marker); the performer's signature in the field stays blank for a hand.
  // a typed name is one name (to the first comma, letters only, 40 characters); the words of another line are removed (security review and refutation 03/12/2026: a typed "approved by ..." stays a name's own text, already printed on the "responsible" line)
  // nm: module level (permitData uses it too)
  const digital = [];
  if (nm(w.sup)) digital.push({ after: '\u05e9\u05dd \u05de\u05e0\u05d4\u05dc', text: '\u05d4\u05d5\u05d2\u05e9 \u05e2\u05dc \u05d9\u05d3\u05d9 ' + nm(w.sup) });
  digital.push({ after: '\u05e9\u05dd \u05de\u05e0\u05d4\u05dc', text: '\u05d0\u05d5\u05e9\u05e8 \u05e2\u05dc \u05d9\u05d3\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, ' + SITE.owner + ', ' + o.date });
  if (o.closed && chk.close && nm(chk.close.by)) digital.push({ after: '\u05e9\u05dd \u05de\u05e4\u05e7\u05d7/ \u05e0\u05e6\u05d9\u05d2 \u05de\u05e4\u05e2\u05dc', text: '\u05e0\u05e1\u05d2\u05e8 \u05e2\u05dc \u05d9\u05d3\u05d9 ' + nm(chk.close.by) + (chk.close.end ? ', \u05d1\u05e9\u05e2\u05d4 ' + one(chk.close.end, 5) : '') });
  // 06/12/2026 (Michael on the closed WK-0412-1: "not clear where it says the permit was closed, a bit messy"): a red
  // box at the top of both forms says it was closed, the day, the end time, the 30-minute check and who closed.
  const banner = o.closed && chk.close ? closedBanner(w, o, nm) : null;
  if (form === 'work') return Object.assign({ fill, appends: digital, markWords: (w.cats || []).filter((k) => HEADS[k]).map((k) => HEADS[k]) }, under.length ? { under: { at: DESC_AT, lines: under } } : {}, banner ? { banner } : {});
  if (chk.elc) fill.push({ at: "\u05de\u05e1' \u05de\u05e0\u05d5\u05e2/\u05de\u05db\u05d5\u05e0\u05d4 \u05e9\u05e0\u05d5\u05ea\u05e7", vals: [one(chk.elc.mot, 80), one(chk.elc.ele, 80)] });
  if (ctr) fill.push({ at: '\u05e9\u05dd \u05de\u05de\u05d5\u05e0\u05d4', vals: [SITE.owner, o.date, { hidden: true }] });
  const sections = (w.cats || []).filter((k) => HEADS[k]).map((k) => {
    const x = chk[k] || { items: [] }, map = BOX_MAP[k] || {};
    const boxes = [].concat(...(x.items || []).map((i) => map[i] || [i]));
    const sec = { head: HEADS[k], mark: true, boxes, other: x.other ? one(x.other, 120) : '' };
    if (k === 'hot') sec.headBoxes = HOT_SUBS.map((re, j) => (re.test(String(w.desc || '')) ? j : -1)).filter((j) => j >= 0);
    return sec;
  });
  const spec = { fill, sections };
  if (banner) spec.banner = banner;
  if (o.onlyRelevant) spec.drop = Object.keys(HEADS).filter((k) => (w.cats || []).indexOf(k) < 0).map((k) => HEADS[k]);
  if (under.length) spec.under = { at: DESC_AT, lines: under };
  // The maintenance workers' form has no line for the safety officer (Michael 05/11/2026: "a line at the bottom").
  if (!ctr) spec.append = { after: '\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d5\u05db\u05df \u05e2\u05dc \u05d9\u05d3\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', text: '\u05d0\u05d5\u05e9\u05e8 \u05e2\u05dc \u05d9\u05d3\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, ' + SITE.owner + ', ' + o.date, marker: true };
  return spec;
}

// The data of the new form (06/12/2026, _permitform.js), pure. kinds: works.js CATS ({k, t, items, fields}); loto:
// works.js LOTO. o: { num, date (the approval, DD/MM/YYYY), closed, cdate (the day the PDF is made) }. Every value a
// link user typed goes through one() (one line, no format characters, no signature marker, capped) or nm().
const tm = (v) => (/^\d{1,2}:\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : '');
const dmyOk = (v) => (/^\d{2}\/\d{2}\/\d{4}$/.test(String(v || '')) ? String(v) : '');
// Half a marker in a value (security review 06/12/2026): "...qzx" in one cell and "Sgq..." in the next could join in
// the rendered PDF's text, two markers = the signature off its cell. Every fragment of the marker leaves every value.
const FRAG = /q\s*z\s*x|s\s*g\s*q|q\s*g\s*s|x\s*z\s*q/gi;
const unfrag = (v) => (typeof v === 'string' ? v.replace(FRAG, '').trim() : Array.isArray(v) ? v.map(unfrag) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unfrag(x)])) : v);
export function permitData(w, o, kinds, loto) { return unfrag(permitData0(w, o, kinds, loto)); }
function permitData0(w, o, kinds, loto) {
  const st = (w && w.st) || {}, chk = st.chk || {}, cats = (w && w.cats) || [];
  const fieldsOf = (spec, x) => (spec.fields || []).map((f) => [String(f[1]).replace(/\s*\([^)]*\)\s*$/, ''), f[2] === 'h' ? tm(x[f[0]]) : one(x[f[0]], 80)]);
  const ks = (kinds || []).map((K) => {
    const x = chk[K.k] || {}, on = cats.indexOf(K.k) >= 0;
    const ticked = (Array.isArray(x.items) ? x.items : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < (K.items || []).length);
    return { k: K.k, t: K.t, on, items: (K.items || []).slice(), ticked, other: on ? one(x.other, 120) : '', fields: on ? fieldsOf(K, x).filter((f) => f[1] || K.k === 'hot') : [] };
  });
  const c = chk.close || {};
  const lx = chk.loto;
  const lotoOn = loto && lx && cats.some((k) => k === 'elc' || k === 'eng');
  return {
    num: one(o.num, 20), ctr: w.who === 'ctr', con: one(w.con, 80), wkr: one(w.wkr, 300), sup: nm(w.sup), ph: one(w.ph, 20),
    area: one(w.area, 80), dep: one(w.dep, 80), ds: dmy(w.ds), de: dmy(w.de), ts: tm(w.ts), te: tm(w.te), desc: one(w.desc, 600),
    okn: st.okn ? one(st.okn, 200) : '', rep: chk.week ? one(chk.week.rep, 60) : '', rph: chk.week ? one(chk.week.rph, 20) : '',
    kinds: ks, hot: cats.indexOf('hot') >= 0, fw: chk.hot ? one(chk.hot.fw, 60) : '',
    loto: lotoOn ? fieldsOf(loto, lx).concat((loto.items || []).map((t, i) => [t, (lx.items || []).map(Number).indexOf(i) >= 0 ? 'X' : ''])) : null,
    cond: (Array.isArray(st.cond) ? st.cond : []).map((x) => one(x, 200)).filter(Boolean).slice(0, 8),
    owner: SITE.owner, okd: dmyOk(o.date),
    close: o.closed ? { date: dmyOk(st.cld) || dmyOk(o.cdate), end: tm(c.end), c30: tm(c.c30), by: nm(c.by) } : null,
  };
}
// The signature on the new form: one marker (in the signature cell, at its bottom) = the signature centred on it,
// its bottom on the marker's line. None or more than one (one typed in a field) = not found, the last page's corner.
export async function formSpot(pdf) {
  const doc = await PDFDocument.load(pdf);
  const m = countText(doc, SIGN_MARK) === 1 ? findTextSpot(doc, SIGN_MARK) : null;
  if (!m) return { page: doc.getPageCount(), found: false };
  const cx = m.x + SIGN_MARK.length * (m.size || 8) * 0.275;
  return { page: m.page, x: Math.round(cx - SIG_W / 2), right: Math.round(cx + SIG_W / 2), y: Math.round(m.y), w: SIG_W, found: true };
}
// The new form's base: the maintenance workers' work permit (its header has the logo, its footer the certificates).
export const FORM_BASE = TEMPLATES.emp[0];

// A name OneDrive and Windows accept: no path or reserved characters, no direction marks, one space, no dot at the end.
export function safeName(s, max) {
  return String(s || '').replace(/[\u0000-\u001f\u007f"*:<>?/\\|#%~&{}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\.{2,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[.\s]+$/, '').trim();
}
// "<YYYY-MM-DD> - \u05d4\u05e8\u05e9\u05d0\u05d4 <num> - <short description>" (+ " - \u05e1\u05d2\u05d5\u05e8\u05d4").
export function permitBase(w, num, closed) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(w.ds || '')) ? w.ds : '0000-00-00';
  return d + ' - \u05d4\u05e8\u05e9\u05d0\u05d4 ' + (safeName(num, 20) || '\u05dc\u05dc\u05d0 \u05de\u05e1\u05e4\u05e8') + ' - ' + (safeName(w.desc, 40) || '\u05e2\u05d1\u05d5\u05d3\u05d4') + (closed ? ' - \u05e1\u05d2\u05d5\u05e8\u05d4' : '');
}

// ---- OneDrive, the rendering, the signature ----
const G = 'https://graph.microsoft.com/v1.0/me/drive/';
const enc = (p) => String(p).split('/').filter(Boolean).map(encodeURIComponent).join('/');
async function readBytes(r, max) {
  if (+(r.headers.get('content-length') || 0) > max) throw new Error('file over ' + max);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > max) throw new Error('file over ' + max);
  return b;
}
async function readTemplate(gh, path) {
  const r = await fetch(G + 'root:/' + enc(OD_SAFETY + path) + ':/content', { headers: gh, signal: tmo(FILE_MS) });
  if (!r.ok) throw new Error((r.status === 404 ? 'template missing: ' : 'template ' + r.status + ': ') + path.split('/').pop());
  const b = await readBytes(r, PERMIT_MAX);
  if (b[0] !== 0x50 || b[1] !== 0x4b) throw new Error('template is not a docx: ' + path.split('/').pop());
  return b;
}
// The month folder under the filing folder, made when missing (conflictBehavior=fail: an existing one is used as it is).
async function monthDir(gh, ym) {
  const parent = OD_SAFETY + FILED_DIR, path = parent + '/' + ym;
  const got = await fetch(G + 'root:/' + enc(path) + '?select=id,folder', { headers: gh, signal: tmo(GRAPH_MS) });
  if (got.ok) { if (!(await got.json().catch(() => ({}))).folder) throw new Error('month is not a folder'); return path; }
  if (got.status !== 404) throw new Error('month folder ' + got.status);
  const par = await fetch(G + 'root:/' + enc(parent) + '?select=id,folder', { headers: gh, signal: tmo(GRAPH_MS) });
  if (!par.ok) throw new Error('filing folder ' + par.status);
  const pj = await par.json();
  if (!pj.folder) throw new Error('filing folder is not a folder');
  const mk = await fetch(G + 'items/' + encodeURIComponent(pj.id) + '/children', { method: 'POST', headers: { ...gh, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: ym, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }), signal: tmo(GRAPH_MS) });
  if (!mk.ok && mk.status !== 409) throw new Error('month folder create ' + mk.status);
  return path;
}
// A new file, never replacing one (rename on a clash). { id, name, webUrl }.
async function upload(gh, dir, name, bytes, type) {
  const r = await fetch(G + 'root:/' + enc(dir + '/' + name) + ':/content?@microsoft.graph.conflictBehavior=rename', { method: 'PUT', headers: { ...gh, 'Content-Type': type }, body: bytes, signal: tmo(FILE_MS) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error('put ' + r.status);
  return { id: j.id, name: j.name || name, webUrl: j.webUrl || null };
}
async function toPdf(gh, id) {
  const r = await fetch(G + 'items/' + encodeURIComponent(id) + '/content?format=pdf', { headers: gh, signal: tmo(FILE_MS) });
  if (!r.ok) throw new Error('convert ' + r.status);
  const b = await readBytes(r, PERMIT_MAX);
  if (b.length < 5 || String.fromCharCode(...b.slice(0, 5)) !== '%PDF-') throw new Error('convert: not a pdf');
  return b;
}
async function signature(env, sbUrl) {
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(sbUrl + '/storage/v1/object/' + SIGN_BUCKET + '/' + SIGN_OBJ, { headers: { apikey: k, Authorization: 'Bearer ' + k }, signal: tmo(SB_MS) });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 404 ? 'no signature image' : 'signature ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
// Where the signature goes on the merged PDF, its bottom on the marker's line, only on a safety-form page; else the
// fixed spot. Contractors: the marker stands right of the signature line (bidi: "\u05d7\u05ea\u05d9\u05de\u05d4" <marker> "____" in an RTL
// line), so the signature is centred on the line left of it (seen in a LibreOffice render 05/11/2026; Word's own render
// was not seen). Maintenance workers: the line is new and right-aligned, so the signature goes at the left margin of its
// row (the marker sits inside the date's left-to-right run, its x is not reliable). Pure but for the PDF read.
export const EMP_SIG_X = 40;
export async function signSpot(merged, workPages, ctr) {
  const doc = await PDFDocument.load(merged);
  const n = doc.getPageCount();
  // More than one marker = one was typed in a field: the fixed spot, never next to a link user's text.
  const m = countText(doc, SIGN_MARK) === 1 ? findTextSpot(doc, SIGN_MARK) : null;
  // contractors: on the blank after "\u05d7\u05ea\u05d9\u05de\u05d4", its right edge at the marker (the live PDF of 05/11/2026: a left edge at marker-80 put a
  // narrow signature over "\u05e0\u05d9\u05d9\u05d3")
  if (m && m.page > workPages) return { page: m.page, x: ctr ? Math.max(20, Math.round(m.x - 80)) : EMP_SIG_X, right: ctr ? Math.round(m.x - 4) : undefined, y: Math.round(m.y - SIG_DROP), w: SIG_W, found: true };
  if (ctr) return { page: Math.min(n, workPages + 2), x: FALLBACK_SPOT.x, y: FALLBACK_SPOT.y, w: FALLBACK_SPOT.w, found: false };
  return { page: n, found: false };
}
export async function mergePdfs(list) {
  const out = await PDFDocument.create();
  const counts = [];
  for (const b of list) {
    const d = await PDFDocument.load(b);
    const pages = await out.copyPages(d, d.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    counts.push(pages.length);
  }
  return { bytes: await out.save(), counts };
}

// The whole permit of one work: templates, filling, the month folder, the two Word files, their PDFs, the merge, the
// signature, the signed PDF. job = { w, num, friday, closed, nowMs }. Returns { ok, path (under the safety folder),
// name, webUrl, bytes, docx: [names], spot: 'marker' | 'fixed', missing } or throws.
export async function buildPermit(env, sbUrl, token, job) {
  const w = job.w, closed = !!job.closed;
  if (!TEMPLATES[w.who]) throw new Error('unknown who');
  if (!Array.isArray(job.kinds) || !job.kinds.length) throw new Error('no kinds');
  const gh = { Authorization: 'Bearer ' + token };
  // The closed version keeps the day Michael approved (06/11/2026, handoff gap (b)): the line "approved on" and
  // the signature are his approval, not the closing. Older rows without it: today, as before.
  const okd = w.st && /^\d{2}\/\d{2}\/\d{4}$/.test(String(w.st.okd || '')) ? w.st.okd : '';
  const date = closed && okd ? okd : ilDate(job.nowMs);
  // 06/12/2026 (Michael approved the new form, "one for both"): one Word file of the new form for contractors and
  // maintenance workers alike, on the factory's own base file (_permitform.js).
  const base = await readTemplate(gh, FORM_BASE);
  const D = permitData(w, { num: job.num, date, closed, cdate: ilDate(job.nowMs) }, job.kinds, job.loto);
  const f = await buildForm(base, D, closed, SIGN_MARK);
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(String(w.ds || '')) ? w.ds : job.friday;
  const dir = await monthDir(gh, ymd.slice(0, 7));
  const name = permitBase(Object.assign({}, w, { ds: ymd }), job.num, closed);
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const ud = await upload(gh, dir, name + '.docx', f.bytes, DOCX);
  const pdf = await toPdf(gh, ud.id);
  const spot = await formSpot(pdf);
  const sig = await signature(env, sbUrl);
  const signed = await stampPdf(pdf, sig, date, spot.found ? { page: spot.page, x: spot.x, right: spot.right, y: spot.y, w: spot.w, bare: true, maxH: SIG_MAX_H } : { page: spot.page });
  const up = await upload(gh, dir, name + '.pdf', signed, 'application/pdf');
  return { ok: true, path: dir.slice(OD_SAFETY.length) + '/' + up.name, name: up.name, webUrl: up.webUrl, bytes: signed, docx: [ud.name],
    spot: spot.found ? 'marker' : 'fixed', missing: [] };
}
// Graph fileAttachment of a PDF.
export function pdfAttachment(name, bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { '@odata.type': '#microsoft.graph.fileAttachment', name, contentType: 'application/pdf', contentBytes: btoa(s) };
}

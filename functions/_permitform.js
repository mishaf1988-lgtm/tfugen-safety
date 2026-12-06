// The new, clearer permit (06/12/2026, Michael by voice: "build a new form that includes my signature and all the points
// more clearly, easier to read both when you open the permit and when you close it"; he approved the sample of
// tools/permit-sample.py on WK-0412-1 and chose "one for both": contractors and maintenance workers get the same form).
//
// One controlled form "work and safety permit" instead of the two old forms one after the other. The base is the
// factory's own Word file (the maintenance workers' work permit, TEMPLATES.emp[0]): its default header keeps the logo
// image (the header's own image relationship), its footer with the certificates and everything else are kept byte for
// byte; the header is rebuilt as a table: logo, the form's name, form number, edition, date and "page X of Y".
// The body is new, in tables, right to left (bidiVisual, bidi, Arial, never jc=right on a bidi paragraph):
//   a status bar on top: approved for work (green) / the permit was closed (dark), with the closing day, end time,
//   the 30-minute check and who closed
//   1. the work's details  2. the kinds of work (all eight, the work's ones X)  3. the measures of each of the work's
//   kinds as a checklist, its typed fields (fire watch, gas test, motor...), lock-out, the officer's conditions
//   4. general rules  5. approval: submitted by, approved by, the day, and the officer's signature in its own cell
//   (a hidden marker at the bottom of the cell; the signature is drawn there, in a fixed, visible place)
//   6. closing: end day and time, the 30-minute check, who closed (filled when closed, blank lines when open).
// Pure: the bytes of the base in, the bytes of the new .docx out. Every value from a link user goes through clean()
// (one line, no format characters, the signature marker removed, capped), then xesc.
import { readZip, writeZip, entryText } from './_xlsxpatch.js';

export const FORM_NO = '18.01';
export const FORM_ED = '1';
export const FORM_DATE = '06/12/2026';
export const FORM_NAME = '\u05d4\u05e8\u05e9\u05d0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d5\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea';
export const FORM_SUB = '\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d1\u05e1\u05d9\u05db\u05d5\u05df \u05d2\u05d1\u05d5\u05d4';
export const OPEN_TITLE = '\u05de\u05d0\u05d5\u05e9\u05e8\u05ea \u05dc\u05d1\u05d9\u05e6\u05d5\u05e2';
export const CLOSED_TITLE2 = '\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4';
const NAVY = '1F3864', LIGHT = 'DEEAF6', GREEN = 'E2EFDA', GREY = 'D9D9D9';
const WIDTH = 9921;  // A4 minus the base's side margins (1134 + 851 twips)
const SIG_CELL = 3000;
// the general rules of the old forms, one line each (the sample Michael approved)
export const RULES = [
  '\u05dc\u05d4\u05d9\u05e9\u05de\u05e2 \u05dc\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc \u05d5\u05dc\u05d4\u05e9\u05ea\u05de\u05e9 \u05d1\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df \u05d0\u05d9\u05e9\u05d9 \u05dc\u05e4\u05d9 \u05d4\u05e1\u05d9\u05db\u05d5\u05e0\u05d9\u05dd \u05db\u05dc \u05d6\u05de\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4. \u05d0\u05d9\u05e1\u05d5\u05e8 \u05e2\u05d9\u05e9\u05d5\u05df \u05d1\u05de\u05d1\u05e0\u05d4.',
  '\u05d0\u05d9\u05df \u05dc\u05d7\u05e1\u05d5\u05dd \u05de\u05e2\u05d1\u05e8\u05d9\u05dd, \u05d3\u05e8\u05db\u05d9 \u05de\u05d9\u05dc\u05d5\u05d8 \u05d5\u05d0\u05de\u05e6\u05e2\u05d9 \u05db\u05d9\u05d1\u05d5\u05d9.',
  '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05de\u05ea\u05e7\u05e0\u05d9\u05dd \u05d5\u05d1\u05de\u05db\u05d5\u05e0\u05d5\u05ea \u05e8\u05e7 \u05d0\u05d7\u05e8\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4 \u05d5\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05e4\u05e2\u05dc\u05d4. \u05d4\u05e8\u05de\u05d4 \u05d1\u05de\u05db\u05e9\u05d9\u05e8 \u05d4\u05e8\u05de\u05d4 \u05e8\u05e7 \u05e2\u05dc \u05d9\u05d3\u05d9 \u05de\u05d5\u05e1\u05de\u05da.',
  '\u05dc\u05e4\u05e0\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dc \u05de\u05db\u05d5\u05e0\u05d4 \u05d0\u05d5 \u05dc\u05d5\u05d7 \u05d7\u05e9\u05de\u05dc: \u05e0\u05d9\u05ea\u05d5\u05e7, \u05e0\u05e2\u05d9\u05dc\u05d4 \u05d5\u05ea\u05d9\u05d5\u05d2 (LOTO) \u05d5\u05d1\u05d3\u05d9\u05e7\u05ea \u05d0\u05e4\u05e1 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4.',
  '\u05dc\u05e4\u05e0\u05d9 \u05e4\u05ea\u05d9\u05d7\u05ea \u05e7\u05d5, \u05de\u05e9\u05d0\u05d1\u05d4 \u05d0\u05d5 \u05de\u05d9\u05db\u05dc \u05e9\u05d4\u05db\u05d9\u05dc \u05db\u05d9\u05de\u05d9\u05e7\u05dc\u05d9\u05dd: \u05dc\u05e9\u05d7\u05e8\u05e8 \u05dc\u05d7\u05e5, \u05dc\u05e0\u05e7\u05d6 \u05d5\u05dc\u05e9\u05d8\u05d5\u05e3 \u05dc\u05e4\u05d9 \u05d2\u05d9\u05dc\u05d9\u05d5\u05df SDS \u05e9\u05dc \u05d4\u05d7\u05d5\u05de\u05e8.',
  '\u05dc\u05e9\u05d4\u05d5\u05ea \u05d1\u05d0\u05d6\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05dc\u05d1\u05d3. \u05d0\u05d9\u05df \u05dc\u05d4\u05d6\u05d9\u05d6 \u05e6\u05d9\u05d5\u05d3 \u05d0\u05d5 \u05dc\u05d4\u05ea\u05d7\u05d1\u05e8 \u05dc\u05de\u05e7\u05d5\u05e8 \u05d0\u05e0\u05e8\u05d2\u05d9\u05d4 \u05d1\u05dc\u05d9 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc.',
];

const xesc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>';
const PRPR = '<w:rPr>' + FONT + '</w:rPr>';

function run(text, o) {
  const x = o || {};
  const sz = x.mark ? 16 : (x.size || 20);
  const color = x.mark ? 'FFFFFF' : x.color;
  return '<w:r><w:rPr>' + FONT + (x.bold ? '<w:b/><w:bCs/>' : '') + (color ? '<w:color w:val="' + color + '"/>' : '')
    + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:rtl/></w:rPr><w:t xml:space="preserve">' + xesc(text) + '</w:t></w:r>';
}
function para(runs, o) {
  const x = o || {};
  return '<w:p><w:pPr>' + (x.keep ? '<w:keepNext/>' : '') + '<w:bidi/><w:spacing w:before="' + (x.before || 0) + '" w:after="' + (x.after || 0) + '" w:line="240" w:lineRule="auto"/>'
    + (x.center ? '<w:jc w:val="center"/>' : '') + PRPR + '</w:pPr>' + [].concat(runs).join('') + '</w:p>';
}
const EMPTY_P = '<w:p><w:pPr><w:bidi/>' + PRPR + '</w:pPr></w:p>';
// content: a run string, or a list of paragraphs / tables
function cell(content, w, o) {
  const x = o || {};
  const bd = x.borders ? '<w:tcBorders>' + ['top', 'start', 'bottom', 'end'].map((s) => '<w:' + s + ' w:val="single" w:sz="' + x.borders[0] + '" w:space="0" w:color="' + x.borders[1] + '"/>').join('') + '</w:tcBorders>' : '';
  const shd = x.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + x.fill + '"/>' : '';
  const list = Array.isArray(content) ? content : [content];
  const body = list.map((p) => (!p ? '' : p.indexOf('<w:p>') === 0 || p.indexOf('<w:tbl>') === 0 ? p : para(p, { center: x.center }))).join('') || EMPTY_P;
  return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (x.span > 1 ? '<w:gridSpan w:val="' + x.span + '"/>' : '') + (x.vmerge || '') + bd + shd
    + '<w:vAlign w:val="' + (x.valign || 'center') + '"/></w:tcPr>' + body + '</w:tc>';
}
function row(cells, h) {
  return '<w:tr><w:trPr><w:cantSplit/>' + (h ? '<w:trHeight w:val="' + h + '" w:hRule="atLeast"/>' : '') + '</w:trPr>' + cells.join('') + '</w:tr>';
}
function table(widths, rows, border, bsz) {
  const b = border || 'BFBFBF', z = bsz || 4;
  return '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="' + widths.reduce((a, c) => a + c, 0) + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>'
    + ['top', 'start', 'bottom', 'end', 'insideH', 'insideV'].map((s) => '<w:' + s + ' w:val="single" w:sz="' + z + '" w:space="0" w:color="' + b + '"/>').join('')
    + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="28" w:type="dxa"/><w:start w:w="85" w:type="dxa"/><w:bottom w:w="28" w:type="dxa"/><w:end w:w="85" w:type="dxa"/></w:tblCellMar>'
    + '<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>'
    + widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + rows.join('') + '</w:tbl>';
}
const gap = (tw) => '<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0" w:line="' + (tw || 140) + '" w:lineRule="exact"/>' + PRPR + '</w:pPr></w:p>';
function heading(n, text) {
  return table([WIDTH], [row([cell(para(run(n + '. ' + text, { bold: true, size: 22, color: 'FFFFFF' }), { keep: true }), WIDTH, { fill: NAVY })])], NAVY);
}
// a tick box as a bordered cell: X when ticked, empty when not (keyboard characters only)
const box = (on) => cell(para(run(on ? 'X' : ' ', { bold: true, size: 22, color: NAVY }), { center: true }), 340, { fill: on ? LIGHT : 'FFFFFF', borders: [8, NAVY] });
function checklist(items, ticked, cols) {
  const c = cols || 2, lw = Math.floor((WIDTH - 340 * c) / c), widths = [];
  for (let j = 0; j < c; j++) widths.push(340, lw);
  const rows = [];
  for (let i = 0; i < items.length; i += c) {
    const cs = [];
    for (let j = 0; j < c; j++) {
      const k = i + j;
      if (k < items.length) cs.push(box(ticked.has(k)), cell(run(items[k], { bold: ticked.has(k), size: 19 }), lw));
      else cs.push(cell('', 340), cell('', lw));
    }
    rows.push(row(cs, 330));
  }
  return table(widths, rows);
}
// [label, value] = a whole row; [label, value, label, value] = two pairs
function labelRows(pairs, lwIn) {
  const lw = lwIn || 1900, vw = Math.floor((WIDTH - 2 * lw) / 2), last = WIDTH - 2 * lw - vw;
  return table([lw, vw, lw, last], pairs.map((p) => (p.length === 2
    ? row([cell(run(p[0], { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(p[1], { size: 20 }), WIDTH - lw, { span: 3 })], 380)
    : row([cell(run(p[0], { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(p[1], { size: 20 }), vw), cell(run(p[2], { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(p[3], { size: 20 }), last)], 380))));
}

// D = permitData(...) of _permit.js: every string already cleaned. closed: the closed version.
export function formBody(D, closed, mark) {
  const blank = '_____________', out = [];
  const c = D.close || {};
  const facts = closed
    ? [['\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d2\u05d9\u05e8\u05d4', c.date || '-'], ['\u05e9\u05e2\u05ea \u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', c.end || '-'], ['\u05d1\u05d3\u05d9\u05e7\u05ea 30 \u05d3\u05e7\u05d5\u05ea', c.c30 || (D.hot ? '-' : '\u05dc\u05d0 \u05e0\u05d3\u05e8\u05e9\u05ea')], ['\u05e0\u05e1\u05d2\u05e8\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9', c.by || '-']]
    : [['\u05d0\u05d5\u05e9\u05e8\u05d4 \u05d1\u05ea\u05d0\u05e8\u05d9\u05da', D.okd || '-'], ['\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', D.ds || '-'], ['\u05e2\u05d3 \u05d4\u05e9\u05e2\u05d4', D.te || '-'], ['\u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05dc\u05e1\u05d2\u05d5\u05e8 \u05d1\u05de\u05e7\u05d8\u05e2 6']];
  const fg = closed ? 'FFFFFF' : '375623', bg = closed ? '404040' : GREEN, edge = closed ? '404040' : '548235';
  const q = Math.floor(WIDTH / 4), qs = [q, q, q, WIDTH - 3 * q];
  out.push(table(qs, [
    row([cell(para(run(closed ? CLOSED_TITLE2 : OPEN_TITLE, { bold: true, size: 32, color: fg }), { center: true }), WIDTH, { fill: bg, span: 4 })], 560),
    row(facts.map((f, i) => cell([para(run(f[0], { size: 16, color: fg }), { center: true }), para(run(f[1], { bold: true, size: 22, color: fg }), { center: true })], qs[i], { fill: bg })), 560),
  ], edge, 12));
  out.push(gap());
  // 1. details
  out.push(heading(1, '\u05e4\u05e8\u05d8\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4'));
  const det = [
    ['\u05de\u05e1\u05e4\u05e8 \u05d4\u05e8\u05e9\u05d0\u05d4', D.num || '-', '\u05de\u05d1\u05e6\u05e2', D.ctr ? (D.con || '\u05e7\u05d1\u05dc\u05df') : '\u05e2\u05d5\u05d1\u05d3\u05d9 \u05d0\u05d7\u05d6\u05e7\u05d4 \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc'],
    ['\u05e9\u05de\u05d5\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd', D.wkr || blank, '\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d1\u05e9\u05d8\u05d7', (D.sup || blank) + (D.ph ? ' | ' + D.ph : '')],
    ['\u05de\u05e7\u05d5\u05dd: \u05d0\u05d6\u05d5\u05e8', D.area || blank, '\u05de\u05d7\u05dc\u05e7\u05d4', D.dep || blank],
    ['\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd', (D.ds || blank) + (D.de && D.de !== D.ds ? ' \u05e2\u05d3 ' + D.de : ''), '\u05e9\u05e2\u05d5\u05ea', (D.ts || blank) + ' \u05e2\u05d3 ' + (D.te || blank)],
  ];
  if (D.rep) det.push(['\u05e0\u05e6\u05d9\u05d2 \u05d4\u05de\u05e4\u05e2\u05dc \u05d1\u05d0\u05ea\u05e8', D.rep + (D.rph ? ' | ' + D.rph : '')]);
  det.push(['\u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', D.desc || blank]);
  if (D.okn) det.push(['\u05d4\u05e2\u05e8\u05d5\u05ea \u05d4\u05de\u05de\u05d5\u05e0\u05d4', D.okn]);
  out.push(labelRows(det));
  out.push(gap());
  // 2. kinds
  out.push(heading(2, '\u05e1\u05d5\u05d2\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 (\u05de\u05e1\u05d5\u05de\u05df X = \u05d9\u05e9 \u05d1\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05d6\u05d5)'));
  out.push(checklist(D.kinds.map((k) => k.t), new Set(D.kinds.map((k, i) => (k.on ? i : -1)).filter((i) => i >= 0)), 4));
  out.push(gap());
  // 3. measures of the work's kinds
  out.push(heading(3, '\u05d0\u05de\u05e6\u05e2\u05d9 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d4\u05e0\u05d3\u05e8\u05e9\u05d9\u05dd (X = \u05e0\u05d3\u05e8\u05e9 \u05d5\u05d0\u05d5\u05e9\u05e8)'));
  const on = D.kinds.filter((k) => k.on);
  if (!on.length) out.push(labelRows([['\u05d0\u05de\u05e6\u05e2\u05d9\u05dd', '\u05dc\u05d0 \u05e1\u05d5\u05de\u05df \u05e1\u05d5\u05d2 \u05e2\u05d1\u05d5\u05d3\u05d4']]));
  for (const k of on) {
    out.push(table([WIDTH], [row([cell(para(run(k.t, { bold: true, size: 20, color: NAVY }), { keep: true }), WIDTH, { fill: LIGHT })], 300)]));
    const items = k.items.concat(k.other ? ['\u05d0\u05d7\u05e8: ' + k.other] : []);
    const ticked = new Set(k.ticked.concat(k.other ? [k.items.length] : []));
    if (items.length) out.push(checklist(items, ticked));
    if (k.fields.length) out.push(labelRows(k.fields.map((f) => [f[0], f[1] || blank]), 2600));
  }
  if (D.loto) out.push(table([WIDTH], [row([cell(para(run('\u05e0\u05e2\u05d9\u05dc\u05d4 \u05d5\u05ea\u05d9\u05d5\u05d2 (LOTO)', { bold: true, size: 20, color: NAVY }), { keep: true }), WIDTH, { fill: LIGHT })], 300)]), labelRows(D.loto.map((f) => [f[0], f[1] || blank]), 2600));
  if (D.cond.length) out.push(labelRows([['\u05ea\u05e0\u05d0\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', D.cond.map((x, i) => (i + 1) + '. ' + x).join(' | ')]], 2600));
  out.push(gap());
  // 4. general rules
  out.push(heading(4, '\u05db\u05dc\u05dc\u05d9 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05db\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4'));
  out.push(table([WIDTH], [row([cell(RULES.map((r, i) => para(run((i + 1) + '. ' + r, { size: 18 }), { after: 20 })), WIDTH)])]));
  out.push(gap());
  // 5. approval: the signature in its own cell, the marker at its bottom (the signature is drawn up from it)
  out.push(heading(5, '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4'));
  const lw = 1900, vw = WIDTH - SIG_CELL;
  const sig = cell([para(run('\u05d7\u05ea\u05d9\u05de\u05ea \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', { bold: true, size: 16, color: '7F7F7F' }), { center: true }),
    para(run(mark, { mark: true }), { center: true, before: 820 })], SIG_CELL, { valign: 'top', borders: [8, NAVY] });
  // one row (cantSplit) holding the three lines in a table of their own and the signature cell: the approval and the
  // signature never part over two pages (seen in the render 06/12/2026: three rows with a merged cell did)
  const iw = vw - 170;
  const lines = table([lw, iw - lw], [
    row([cell(run('\u05d4\u05d5\u05d2\u05e9\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9', { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(D.sup ? D.sup + ' (\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d1\u05e9\u05d8\u05d7)' : blank, { size: 20 }), iw - lw)], 500),
    row([cell(run('\u05d0\u05d5\u05e9\u05e8\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9', { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(D.owner + ', \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', { bold: true, size: 20 }), iw - lw)], 500),
    row([cell(run('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8', { bold: true, size: 19 }), lw, { fill: LIGHT }), cell(run(D.okd || blank, { size: 20 }), iw - lw)], 500),
  ]);
  out.push(table([vw, SIG_CELL], [row([cell([lines, gap(20)], vw, { valign: 'top' }), sig])], 'FFFFFF'));
  out.push(para(run('\u05d4\u05e6\u05d4\u05e8\u05ea \u05d4\u05de\u05d1\u05e6\u05e2: \u05e7\u05d9\u05d1\u05dc\u05ea\u05d9, \u05e7\u05e8\u05d0\u05ea\u05d9 \u05d5\u05d4\u05d1\u05e0\u05ea\u05d9 \u05d0\u05ea \u05d4\u05e0\u05d7\u05d9\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, \u05e7\u05d9\u05d1\u05dc\u05ea\u05d9 \u05d4\u05d3\u05e8\u05db\u05d4 \u05d5\u05d0\u05e9\u05d2\u05d9\u05d7 \u05e2\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd.', { size: 17 }), { before: 60, after: 40, keep: true }));
  const l2 = 1900, v2 = Math.floor((WIDTH - 3 * l2) / 3), s2 = WIDTH - 3 * l2 - 2 * v2;
  const signRow = (t) => row([cell(run(t, { bold: true, size: 18 }), l2, { fill: LIGHT }), cell('', v2), cell(run('\u05ea\u05d0\u05e8\u05d9\u05da', { bold: true, size: 18 }), l2, { fill: LIGHT }), cell('', v2), cell(run('\u05d7\u05ea\u05d9\u05de\u05d4', { bold: true, size: 18 }), l2, { fill: LIGHT }), cell('', s2)], 420);
  out.push(table([l2, v2, l2, v2, l2, s2], [signRow('\u05e9\u05dd \u05d4\u05de\u05d1\u05e6\u05e2'), signRow('\u05de\u05e0\u05d4\u05dc \u05de\u05d7\u05dc\u05e7\u05d4/\u05d0\u05d7\u05d6\u05e7\u05d4')]));
  out.push(gap());
  // 6. closing
  out.push(heading(6, '\u05e1\u05d2\u05d9\u05e8\u05ea \u05d4\u05d4\u05e8\u05e9\u05d0\u05d4' + (closed ? ' (\u05e0\u05e1\u05d2\u05e8\u05d4)' : ' (\u05de\u05de\u05dc\u05d0\u05d9\u05dd \u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4)')));
  const cc = closed ? c : {};
  const l3 = 2100, v3 = Math.floor((WIDTH - 2 * l3) / 2), s3 = WIDTH - 2 * l3 - v3;
  const fillOf = (v) => (closed && v ? { fill: GREY } : {});
  const c30 = D.hot ? (cc.c30 ? '\u05d1\u05d5\u05e6\u05e2\u05d4 \u05d1\u05e9\u05e2\u05d4 ' + cc.c30 : '') : '\u05dc\u05d0 \u05e0\u05d3\u05e8\u05e9\u05ea (\u05d0\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d7\u05de\u05d4)';
  const pairs = [['\u05ea\u05d0\u05e8\u05d9\u05da \u05e1\u05d9\u05d5\u05dd', cc.date || '', '\u05e9\u05e2\u05ea \u05e1\u05d9\u05d5\u05dd', cc.end || ''], ['\u05d1\u05d3\u05d9\u05e7\u05ea 30 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05d4\u05e1\u05d9\u05d5\u05dd', c30, '\u05e6\u05d5\u05e4\u05d4 \u05d4\u05d0\u05e9', D.hot ? (D.fw || '') : '-'], ['\u05e0\u05e1\u05d2\u05e8\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9', cc.by || '', '\u05d7\u05ea\u05d9\u05de\u05d4', '']];
  out.push(table([l3, v3, l3, s3], pairs.map((p) => row([cell(run(p[0], { bold: true, size: 19 }), l3, { fill: LIGHT }), cell(run(p[1], { bold: true, size: 21 }), v3, fillOf(p[1])),
    cell(run(p[2], { bold: true, size: 19 }), l3, { fill: LIGHT }), cell(run(p[3], { bold: true, size: 21 }), s3, fillOf(p[3]))], 460)), NAVY, 8));
  out.push(para(run('\u05d4\u05e1\u05d5\u05d2\u05e8 \u05de\u05d0\u05e9\u05e8: \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d4\u05e1\u05ea\u05d9\u05d9\u05de\u05d4, \u05d4\u05de\u05e7\u05d5\u05dd \u05e0\u05e7\u05d9 \u05d5\u05d1\u05d8\u05d5\u05d7, \u05d4\u05e0\u05e2\u05d9\u05dc\u05d5\u05ea \u05d4\u05d5\u05e1\u05e8\u05d5 \u05d5\u05d4\u05e6\u05d9\u05d5\u05d3 \u05d7\u05d6\u05e8 \u05dc\u05e9\u05d9\u05e8\u05d5\u05ea' + (D.cond.length ? ', \u05d5\u05ea\u05e0\u05d0\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d5\u05e6\u05e2\u05d5' : '') + '.', { size: 17 }), { before: 60 }));
  return out.join('');
}

// The header: the logo (the base header's own image relationship) on the right, the form's name in the middle, form
// number, edition, date and page X of Y on the left. Keeps the root element and its namespaces.
export function headerXml(oldHdr, logoRid) {
  const open = (/^[\s\S]*?<w:hdr\b[^>]*>/.exec(oldHdr) || [])[0];
  if (!open) throw new Error('base header has no root');
  const fr = '<w:rPr>' + FONT + '<w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr>';
  const fld = (instr) => '<w:r>' + fr + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + fr + '<w:instrText xml:space="preserve"> ' + instr + ' </w:instrText></w:r><w:r>' + fr
    + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + fr + '<w:t>1</w:t></w:r><w:r>' + fr + '<w:fldChar w:fldCharType="end"/></w:r>';
  const cx = 118 * 12700, cy = Math.round(118 * 12700 * 321 / 630);
  const logo = '<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="901" name="logo"/>'
    + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="901" name="logo"/><pic:cNvPicPr/></pic:nvPicPr>'
    + '<pic:blipFill><a:blip r:embed="' + logoRid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>'
    + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  const cp = (inner) => '<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>' + inner + '</w:p>';
  const widths = [2600, 4321, 3000];
  const t = table(widths, [row([
    cell(cp(logo), widths[0]),
    cell([para(run(FORM_NAME, { bold: true, size: 30, color: NAVY }), { center: true }), para(run(FORM_SUB, { size: 18, color: '595959' }), { center: true })], widths[1]),
    cell([para(run('\u05de\u05e1\u05e4\u05e8 \u05d8\u05d5\u05e4\u05e1: ' + FORM_NO, { bold: true, size: 18 }), { center: true }), para(run('\u05de\u05d4\u05d3\u05d5\u05e8\u05d4 ' + FORM_ED, { size: 16 }), { center: true }),
      para(run('\u05ea. \u05e2\u05d3\u05db\u05d5\u05df: ' + FORM_DATE, { size: 16 }), { center: true }), cp(run('\u05e2\u05de\u05d5\u05d3 ', { size: 18 }) + fld('PAGE') + run(' \u05de\u05ea\u05d5\u05da ', { size: 18 }) + fld('NUMPAGES'))], widths[2]),
  ])], NAVY, 8);
  return open + t + EMPTY_P + '</w:hdr>';
}

const relTarget = (rels, id) => { const m = new RegExp('<Relationship\\b[^>]*\\bId="' + id + '"[^>]*>').exec(rels); return m ? (/\bTarget="([^"]+)"/.exec(m[0]) || [])[1] : null; };

// base: the factory's Word file (its default header has the logo). Returns { bytes, logo: true }.
export async function buildForm(base, D, closed, mark) {
  const entries = readZip(base);
  const get = (n) => entries.find((e) => e.name === n);
  const doc = get('word/document.xml'), drels = get('word/_rels/document.xml.rels');
  if (!doc || !drels) throw new Error('base is not a word file');
  const xml = await entryText(doc, 4 * 1024 * 1024), rels = await entryText(drels, 256 * 1024);
  const sect = (/<w:sectPr\b[\s\S]*?<\/w:sectPr>/.exec(xml) || [])[0];
  if (!sect) throw new Error('base has no section');
  const hid = (/<w:headerReference\b[^>]*w:type="default"[^>]*>/.exec(sect) || [''])[0].match(/r:id="([^"]+)"/);
  const htarget = hid && relTarget(rels, hid[1]);
  const hdr = htarget && get('word/' + htarget.replace(/^\/?word\//, ''));
  if (!hdr) throw new Error('base has no default header');
  const hrels = get('word/_rels/' + hdr.name.split('/').pop() + '.rels');
  const hr = hrels ? await entryText(hrels, 64 * 1024) : '';
  const img = /<Relationship\b[^>]*Type="[^"]*\/image"[^>]*>/.exec(hr);
  const logoRid = img && (/\bId="([^"]+)"/.exec(img[0]) || [])[1];
  if (!logoRid) throw new Error('base header has no logo');
  hdr.text = headerXml(await entryText(hdr, 256 * 1024), logoRid);
  // only the default header and footer (no first-page or even-page ones), a top margin for the header table
  const ns = sect.replace(/<w:(header|footer)Reference\b[^>]*w:type="(even|first)"[^>]*\/>/g, '').replace(/<w:titlePg\/>/g, '')
    .replace(/<w:pgMar\b[^>]*\/>/, '<w:pgMar w:top="2400" w:right="1134" w:bottom="1700" w:left="851" w:header="340" w:footer="340" w:gutter="0"/>');
  const start = xml.indexOf('<w:body>');
  if (start < 0) throw new Error('base has no body');
  doc.text = xml.slice(0, start + '<w:body>'.length) + formBody(D, closed, mark) + ns + '</w:body></w:document>';
  return { bytes: await writeZip(entries), logo: true };
}

// Update the EXISTING committee deck in place (28/09, Michael: "the existing
// presentation must be updated from the data, looking exactly the same, the
// same design, by itself, in its folder"). DECISIONS 2026-09-28.
//
// Only numbers and the few data texts change. Every other byte of the deck is
// copied as it is (readZip/writeZip: untouched entries keep their compressed
// bytes). Shapes are found by the names the deck gives them (ClosedNote,
// DaysSafeText, HighSevPanel ...). Inside a paragraph the runs are kept: when
// the new text has the same shape as the old one apart from its numbers, only
// the digits are replaced run by run (so a bold number keeps its size and
// colour); otherwise the text goes into the first run and the others are
// dropped. List items are cloned from the deck's own first item, so a new line
// looks like the old ones; a list longer than the deck had room for ends with
// "\u05d5\u05e2\u05d5\u05d3 N" instead of spilling out of its box. Slide 4 (near misses) is not
// touched. A shape or part that is missing is skipped and reported, never
// invented.
import { readZip, writeZip, entryText } from './_xlsxpatch.js';
import { weekBefore, isMed } from './_meeting.js';

// Control characters (a Word paste carries \u0007) are not legal in XML: PowerPoint offers to "repair" the deck (security review 29/10/2026).
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const RUN = /<a:r>([\s\S]*?)<a:t>([\s\S]*?)<\/a:t><\/a:r>/g;
const skel = (t) => String(t).replace(/\d+/g, '#');

// One <a:p>: new = function(oldText) -> newText, or a string, or an array of
// run texts (used as is when the paragraph has that many runs).
export function patchPara(p, next) {
  const runs = []; let m; RUN.lastIndex = 0;
  while ((m = RUN.exec(p))) runs.push({ all: m[0], pr: m[1], t: unesc(m[2]) });
  if (!runs.length) return p;
  // A function marked .perRun changes each run on its own (the header's date sits in a
  // small grey run after the big red title; 06/10/2026).
  if (typeof next === 'function' && next.perRun) { RUN.lastIndex = 0; return p.replace(RUN, (all, pr, t) => '<a:r>' + pr + '<a:t>' + esc(next(unesc(t))) + '</a:t></a:r>'); }
  const old = runs.map((r) => r.t).join('');
  if (Array.isArray(next) && next.length === runs.length) {
    let i = 0;
    return p.replace(RUN, (all, pr) => '<a:r>' + pr + '<a:t>' + esc(next[i++]) + '</a:t></a:r>');
  }
  const nt = Array.isArray(next) ? next.join('') : typeof next === 'function' ? next(old) : String(next);
  if (nt === old) return p;
  // Digits only when each number sits whole in one run (PowerPoint may split
  // "12" into "1" + "2"; 28/09 review).
  const groups = runs.reduce((n, r) => n + (r.t.match(/\d+/g) || []).length, 0);
  if (skel(nt) === skel(old) && groups === (nt.match(/\d+/g) || []).length) {
    const nums = nt.match(/\d+/g) || []; let k = 0;
    return p.replace(RUN, (all, pr, t) => '<a:r>' + pr + '<a:t>' + esc(unesc(t).replace(/\d+/g, () => nums[k++])) + '</a:t></a:r>');
  }
  let first = true;
  return p.replace(RUN, (all, pr) => { if (!first) return ''; first = false; return '<a:r>' + pr + '<a:t>' + esc(nt) + '</a:t></a:r>'; });
}
const paraText = (p) => { let t = ''; let m; RUN.lastIndex = 0; while ((m = RUN.exec(p))) t += unesc(m[2]); return t; };

function findShape(xml, name) {
  const re = /<p:sp>[\s\S]*?<\/p:sp>/g; let m;
  while ((m = re.exec(xml))) if (m[0].indexOf('name="' + name + '"') >= 0) return { start: m.index, end: m.index + m[0].length, xml: m[0] };
  return null;
}
// Position and size of a named shape (or chart frame) in points; a no-op when it is already there (13/12/2026).
export function setGeom(xml, name, g, report) {
  const i = xml.indexOf('name="' + name + '"');
  if (i < 0) return xml; // a deck without the shape (a fixture) is not an error: only its place is not changed
  const j = xml.substring(i).search(/<a:off x="-?\d+" y="-?\d+"\/><a:ext cx="\d+" cy="\d+"\/>/);
  if (j < 0) return xml;
  const E = 12700, at = i + j;
  const old = xml.substring(at).match(/^<a:off x="-?\d+" y="-?\d+"\/><a:ext cx="\d+" cy="\d+"\/>/)[0];
  return xml.substring(0, at) + '<a:off x="' + Math.round(g.x * E) + '" y="' + Math.round(g.y * E) + '"/><a:ext cx="' + Math.round(g.w * E) + '" cy="' + Math.round(g.h * E) + '"/>' + xml.substring(at + old.length);
}
function splitParas(sp) {
  const i = sp.indexOf('<p:txBody>'), j = sp.lastIndexOf('</p:txBody>');
  if (i < 0 || j < 0) return null;
  const body = sp.substring(i, j), paras = [];
  const re = /<a:p>[\s\S]*?<\/a:p>|<a:p\/>/g; let m, last = 0, head = null;
  while ((m = re.exec(body))) { if (head == null) head = body.substring(0, m.index); paras.push(m[0]); last = m.index + m[0].length; }
  return { pre: sp.substring(0, i) + (head || ''), paras, post: body.substring(last) + sp.substring(j) };
}
// Set paragraphs by index: list[i] = next (see patchPara) or undefined to keep.
export function setShape(xml, name, list, report) {
  const s = findShape(xml, name); if (!s) { report.push('missing shape ' + name); return xml; }
  const sp = splitParas(s.xml); if (!sp) return xml;
  let paras = sp.paras.map((p, i) => (list[i] === undefined ? p : patchPara(p, list[i])));
  // list.exact (07/10/2026): exactly list.length lines, extra ones cloned from the last;
  // list.sz: a font size per line (hundredths of a point), so three lines fit the card.
  if (list.exact) {
    // 15/12/2026 (Michael: "4 in high severity" over three lines): the live card ended with an empty paragraph (no run), where
    // patchPara cannot put text, so the fourth line stayed empty. A line whose paragraph has no run is cloned from the last paragraph that has one.
    const withRun = (p) => /<a:r>/.test(p);
    const last = sp.paras.slice().reverse().find(withRun) || sp.paras[sp.paras.length - 1];
    paras = list.map((it, i) => (i < sp.paras.length && withRun(sp.paras[i]) ? paras[i] : patchPara(last, it)));
  }
  // list.algn {from, val} (13/12/2026): paragraphs from index `from` aligned val ('r', 'l', 'ctr'), the first ones keep the card's centre.
  if (list.algn) paras = paras.map((p, i) => (i >= list.algn.from ? p.replace(/(<a:pPr\b[^>]*?\balgn=")[a-z]+"/, '$1' + list.algn.val + '"') : p));
  if (list.sz) paras = paras.map((p, i) => (list.sz[i] ? p.replace(/(<a:(?:rPr|endParaRPr|defRPr)\b[^>]*?\bsz=")\d+"/g, '$1' + list.sz[i] + '"') : p));
  // list.tight: 85% line spacing and no top/bottom inset, so 3 lines fit the card's
  // height (LibreOffice with a Calibri-metric font clipped the third line otherwise).
  // Set or undone on every run, so a week back to 2 lines gets the deck's own spacing.
  let pre = sp.pre;
  if (list.tight !== undefined) {
    paras = paras.map((p) => {
      p = p.replace(/<a:lnSpc>[\s\S]*?<\/a:lnSpc>/, '').replace(/<a:pPr([^>]*?)><\/a:pPr>/, '<a:pPr$1/>');
      if (!list.tight) return p;
      const ln = '<a:lnSpc><a:spcPct val="85000"/></a:lnSpc>';
      return /<a:pPr[^>]*\/>/.test(p) ? p.replace(/<a:pPr([^>]*?)\/>/, '<a:pPr$1>' + ln + '</a:pPr>') : /<a:pPr[^>]*>/.test(p) ? p.replace(/(<a:pPr[^>]*>)/, '$1' + ln) : p.replace('<a:p>', '<a:p><a:pPr>' + ln + '</a:pPr>');
    });
    pre = pre.replace(/<a:bodyPr\b[^>]*>/, (t) => t.replace(/\b([tb]Ins=")\d+"/g, '$1' + (list.tight ? 0 : 25400) + '"'));
  }
  // list.clip (03/11/2026): the box's own vertOverflow="clip" hid a second line that fits (LibreOffice and Microsoft's view);
  // false takes it off for the two-line week, true puts it back.
  if (list.clip !== undefined) pre = pre.replace(/<a:bodyPr\b[^>]*>/, (t) => { t = t.replace(/\s+vertOverflow="[^"]*"/, ''); return list.clip ? t.replace('<a:bodyPr', '<a:bodyPr vertOverflow="clip"') : t; });
  return xml.substring(0, s.start) + pre + paras.join('') + sp.post + xml.substring(s.end);
}
// A shape holding sections: [{match: RegExp on the header text, header: next,
// items: [next...], empty: text}]. Items are cloned from the section's first
// item; at most as many as the deck had (the last one then says "\u05d5\u05e2\u05d5\u05d3 N").
export function setList(xml, name, sections, more, report) {
  const s = findShape(xml, name); if (!s) { report.push('missing shape ' + name); return xml; }
  const sp = splitParas(s.xml); if (!sp) return xml;
  const heads = sections.map((sec) => sp.paras.findIndex((p) => sec.match.test(paraText(p))));
  if (heads.some((h) => h < 0)) { report.push('missing section in ' + name); return xml; }
  const order = heads.map((h, k) => ({ h, k })).sort((a, b) => a.h - b.h);
  const out = sp.paras.slice(0, order[0].h);
  order.forEach(({ h, k }, n) => {
    const end = n + 1 < order.length ? order[n + 1].h : sp.paras.length;
    const sec = sections[k], tmpl = sp.paras[h + 1] && h + 1 < end ? sp.paras[h + 1] : null;
    out.push(patchPara(sp.paras[h], sec.header));
    if (!tmpl) return;
    // The room never shrinks: unused lines stay as empty lines with the
    // item's runs, and sec.room (the deck's own first layout) is the floor
    // (28/09 review: a week with 0 items used to leave one line for good).
    const room = Math.max(1, end - h - 1, sec.room || 0);
    const nRuns = (tmpl.match(/<a:r>/g) || []).length;
    const asRuns = (it) => (Array.isArray(it) ? it : nRuns > 1 ? [String(it)].concat(Array(nRuns - 1).fill('')) : it);
    let items = sec.items.length ? sec.items.slice() : [sec.empty];
    if (items.length > room) { const rest = items.length - (room - 1); items = items.slice(0, room - 1).concat([(sec.more || more)(rest)]); }
    items.forEach((it) => out.push(patchPara(tmpl, asRuns(it))));
    for (let q = items.length; q < room; q++) out.push(patchPara(tmpl, Array(nRuns).fill('')));
  });
  return xml.substring(0, s.start) + sp.pre + out.join('') + sp.post + xml.substring(s.end);
}

export const catName = (v) => unesc(v).replace(/_x000D_/gi, '\r').split(/\r\n|\r|\n/)[0].trim();
const pts = (vals) => '<c:ptCount val="' + vals.length + '"/>' + vals.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + esc(v) + '</c:v></c:pt>').join('');
// Stacked bar by department: series values by the chart's own category order.
// fix: by series name, a last change to its XML; '' removes the series (07/10/2026).
export function setBars(xml, bySeries, maxAxis, report, labels, fix) {
  let n = 0;
  xml = xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
    const name = unesc((/<c:tx>\s*(?:<c:strRef>[\s\S]*?<c:v>|<c:v>)([\s\S]*?)<\/c:v>/.exec(ser) || [])[1] || '');
    const vals = bySeries[name]; if (!vals) { report.push('chart series not updated: ' + name); return ser; }
    const cats = []; const cr = /<c:pt idx="(\d+)">\s*<c:v>([\s\S]*?)<\/c:v>/g; const cs = (/<c:cat>([\s\S]*?)<\/c:cat>/.exec(ser) || [])[1] || ''; let m;
    // 13/10/2026: PowerPoint saved the two-line label as "dept\r\n...". Split on '\n' alone
    // left "dept\r", no department matched, and every bar was written 0 (all "all closed").
    while ((m = cr.exec(cs))) cats[+m[1]] = catName(m[2]);
    if (Object.keys(vals).length) cats.forEach((c) => { if (vals[c] == null && c) report.push('chart category not matched: ' + name + '/' + c); });
    n++;
    // 06/10/2026 (Michael: "how many closed in each department"): the label's second line.
    if (labels) ser = ser.replace(/(<c:cat>\s*<c:strLit>)[\s\S]*?(<\/c:strLit>)/, (a, x, y) => x + pts(cats.map((c) => labels[c] || c)) + y);
    ser = ser.replace(/(<c:val>[\s\S]*?<c:numLit>(?:<c:formatCode>[\s\S]*?<\/c:formatCode>)?)[\s\S]*?(<\/c:numLit>)/, (all, a, b) => a + pts(cats.map((c) => (vals[c] == null ? 0 : vals[c]))) + b);
    return fix && fix[name] ? fix[name](ser) : ser;
  });
  // A removed series: the rest renumbered 0..n-1, and a hidden legend entry (by position)
  // follows its series, or "Totals" shows up in the legend.
  const map = {}; let k = 0;
  xml = xml.replace(/<c:ser><c:idx val="(\d+)"\/><c:order val="\d+"\/>/g, (a, i) => { map[i] = k; return '<c:ser><c:idx val="' + k + '"/><c:order val="' + k++ + '"/>'; });
  xml = xml.replace(/(<c:legendEntry><c:idx val=")(\d+)"/g, (a, x, i) => x + (map[i] != null ? map[i] : i) + '"');
  if (maxAxis != null) xml = xml.replace(/(<c:valAx>[\s\S]*?<c:scaling>[\s\S]*?)<c:max val="[^"]*"\/>/, '$1<c:max val="' + maxAxis + '"/>');
  if (!n) report.push('no chart series updated');
  return xml;
}
// A single-series line: categories and values rebuilt.
export function setLine(xml, cats, vals, report) {
  if (!/<c:ser>/.test(xml)) { report.push('line chart has no series'); return xml; }
  return xml.replace(/(<c:cat>\s*<c:strLit>)[\s\S]*?(<\/c:strLit>)/, (a, x, y) => x + pts(cats) + y)
    .replace(/(<c:val>\s*<c:numLit>(?:<c:formatCode>[\s\S]*?<\/c:formatCode>)?)[\s\S]*?(<\/c:numLit>)/, (a, x, y) => x + pts(vals) + y);
}

// ---- the deck's content, from the meeting data ----
const ddmm = (ymd) => ymd.substring(8, 10) + '/' + ymd.substring(5, 7);
// CLAUDE.md: dates people read are DD/MM/YYYY (06/10/2026: the deck said 06.10.2026).
const dmy = (ymd) => ymd.substring(8, 10) + '/' + ymd.substring(5, 7) + '/' + ymd.substring(0, 4);
const HEB_MONTHS = ['\u05d9\u05e0\u05d5\u05d0\u05e8', '\u05e4\u05d1\u05e8\u05d5\u05d0\u05e8', '\u05de\u05e8\u05e5', '\u05d0\u05e4\u05e8\u05d9\u05dc', '\u05de\u05d0\u05d9', '\u05d9\u05d5\u05e0\u05d9', '\u05d9\u05d5\u05dc\u05d9', '\u05d0\u05d5\u05d2\u05d5\u05e1\u05d8', '\u05e1\u05e4\u05d8\u05de\u05d1\u05e8', '\u05d0\u05d5\u05e7\u05d8\u05d5\u05d1\u05e8', '\u05e0\u05d5\u05d1\u05de\u05d1\u05e8', '\u05d3\u05e6\u05de\u05d1\u05e8'];
// Michael, 28/09: 2024 stays 9 as in the deck (the 2024 file has 14 rows).
const NO_DEPT_ = '\u05dc\u05dc\u05d0 \u05de\u05d7\u05dc\u05e7\u05d4';
export const FIXED_YEARS = { 2024: 9 };

// m = /api/meeting-data result for the meeting date; rows = register rows
// (for the open lists and the month's closures).
// "פתוחים 5" above a bar, "הכל סגור" when none is open (Excel number format, XML-escaped).
const OPEN_FMT = '&quot;\u05e4\u05ea\u05d5\u05d7\u05d9\u05dd &quot;#,##0;;&quot;\u05d4\u05db\u05dc \u05e1\u05d2\u05d5\u05e8&quot;';
// The mark nm_sent writes (a whole " | " part of the notes); the last one wins. Free text that only mentions it does not count.
const sentOn = (x) => { const all = String((x && x.notes) || '').split(' | ').map((v) => /^\u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e9\u05dc\u05d7 (\d{2}\/\d{2}\/\d{4})$/.exec(v.trim())).filter(Boolean); return all.length ? all[all.length - 1][1] : ''; };
// the description's sentences before the cause, medical ones left out; cut first, so a huge report cannot stall the build
const nmSentences = (d) => String(d || '').slice(0, 2000).replace(/\s+/g, ' ').split('\u05e1\u05d9\u05d1\u05d4:')[0].split(/(?<=[.!?]) /).map((v) => { let s = v.trim(); while (s.endsWith('.') || s.endsWith(' ')) s = s.slice(0, -1); return s; }).filter((s) => s && !isMed(s) && !/\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e9\u05dc\u05d7/.test(s));
export function deckContent(m, rows, meetingDate, opts) {
  const h = m.hazards, a = m.accidents;
  const y = meetingDate.substring(0, 4), month = meetingDate.substring(0, 7);
  const by = {}; h.byDept.forEach((d) => { by[d.dept] = d; });
  const listDepts = (k) => h.byDept.filter((d) => d[k] > 0).sort((p, q) => q[k] - p[k]).map((d) => d.dept);
  // "dept N, dept N" in one line of its card; past 38 characters the rest is "ועוד N".
  const countDepts = (k) => {
    const all = h.byDept.filter((d) => d[k] > 0).sort((p, q) => q[k] - p[k]).map((d) => d.dept + ' ' + d[k]);
    for (let n = all.length; n > 0; n--) { const t = all.slice(0, n).join(', ') + (n < all.length ? ', \u05d5\u05e2\u05d5\u05d3 ' + (all.length - n) : ''); if (t.length <= 38 || n === 1) return t; }
    return '';
  };
  // Slide 1 counts the five departments of its chart (06/10/2026: the card said 17 and the
  // bars 16, a finding with no department). The rest is named on the card, not hidden.
  const inDepts = new Set(h.byDept.map((d) => d.dept));
  const open = rows.filter((r) => r[10] !== '\u05e1\u05d2\u05d5\u05e8' && inDepts.has(r[3]));
  const otherRows = rows.filter((r) => r[10] !== '\u05e1\u05d2\u05d5\u05e8' && !inDepts.has(r[3]));
  const openOther = otherRows.length;
  // 13/10/2026: the card said "no department" for a finding routed to maintenance. It names them now.
  const otherDepts = [...new Set(otherRows.map((r) => r[3] || NO_DEPT_))];
  const otherNames = otherDepts.every((d) => d === NO_DEPT_) ? ' \u05d1\u05dc\u05d9 \u05de\u05d7\u05dc\u05e7\u05d4' : ' (' + otherDepts.map((d) => (d === NO_DEPT_ ? '\u05d1\u05dc\u05d9 \u05de\u05d7\u05dc\u05e7\u05d4' : d)).join(', ') + ')';
  const sevOf = (s) => open.filter((r) => r[6] === s);
  const d10 = (v) => (v && typeof v === 'object' ? v.date : v) || '';
  // 13/12/2026 (Michael: "3 more in high severity that you do not show"): every open high-severity hazard, also one that sits
  // in a department outside the chart (maintenance), so the panel and the count say the same.
  const allOpen = open.concat(otherRows);
  const highs = allOpen.filter((r) => r[6] === '\u05d2\u05d1\u05d5\u05d4\u05d4').slice().sort((p, q) => String(d10(p[1]) || '9').localeCompare(String(d10(q[1]) || '9')));
  // Short, like the hand-written deck: the part of a description before its
  // " - " (the hazard, not the explanation), cut at a word, never mid-word.
  const short = (t, n) => {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    if (t.length <= n) return t;
    const cut = t.substring(0, n - 3); const sp = cut.lastIndexOf(' ');
    return (sp > n / 2 ? cut.substring(0, sp) : cut).replace(/[\s,:;-]+$/, '') + '...';
  };
  // Never inside parentheses: "מסוע (חיבור שני מסועים - יציאה)" stays whole.
  const head = (t) => {
    t = String(t || ''); let depth = 0;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (!depth && t.substr(i, 3) === ' - ') return t.substring(0, i).trim();
    }
    return t.trim();
  };
  // One line in its box, like the deck's own items: n counts the department.
  // 76 = the longest one-line item of the 22/09 deck (Chrome check 29/09).
  // The hazard matters more than where: a location that does not fit with it is left out.
  // 07/10/2026 (Michael: "2 in high severity, but it does not show what they are"): a line
  // per open high-severity hazard, "גבוהה: dept - hazard", smaller (11pt) when there are two;
  // more than two: the second line is "ועוד N". 50 characters fit a line at 11pt, 42 at 13pt.
  // 23/11/2026 (Michael: "show all the high-severity ones on slide 1"): a line for each, up to four,
  // smaller as they grow, in the same card (52pt high, 268pt wide inside; DECISIONS 07/10/2026 keeps the
  // three cards one height): 3 = 12pt + 10pt (55 characters), 4 = 10pt + 8.5pt (60; 11pt + 9pt lost the last line in LibreOffice); five or more: three and "ועוד N".
  const highLine = (r, n) => { const pre = '\u05d2\u05d1\u05d5\u05d4\u05d4: ' + (r[3] || '-') + ' - '; return pre + short(head(r[5]), Math.max(12, n - pre.length)); };
  const HIGH_FIT = [null, null, { n: 50, sz: [1400, 1100] }, { n: 55, sz: [1200, 1000] }, { n: 60, sz: [1000, 850] }];
  const highFit = (k) => HIGH_FIT[Math.min(4, k)] || null;
  const highLines = (hs) => {
    if (!hs.length) return ['\u05d0\u05d9\u05df \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05d1\u05d7\u05d5\u05de\u05e8\u05d4 \u05d2\u05d1\u05d5\u05d4\u05d4'];
    if (hs.length === 1) return [highLine(hs[0], 42)];
    const f = highFit(hs.length);
    if (hs.length <= 4) return hs.map((r) => highLine(r, f.n));
    return hs.slice(0, 3).map((r) => highLine(r, f.n)).concat(['\u05d5\u05e2\u05d5\u05d3 ' + (hs.length - 3) + ' \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05d1\u05d7\u05d5\u05de\u05e8\u05d4 \u05d2\u05d1\u05d5\u05d4\u05d4']);
  };
  // 13/12/2026 (Michael: show them all on slide 1, and say the total): the red card is now a tall panel on the right
  // (setGeom below): the total, where they are, "N in high severity:" and a line for each (11pt, up to PANEL_MAX, then "ועוד N").
  const PANEL_MAX = 8;
  const panelLines = () => {
    const total = open.length + openOther;
    const where = openOther ? open.length + ' \u05d1\u05de\u05d7\u05dc\u05e7\u05d5\u05ea \u05d1\u05d2\u05e8\u05e3, \u05d5\u05e2\u05d5\u05d3 ' + openOther + otherNames : '\u05db\u05d5\u05dc\u05dd \u05d1\u05de\u05d7\u05dc\u05e7\u05d5\u05ea \u05d1\u05d2\u05e8\u05e3';
    const L = [total + (total === 1 ? ' \u05de\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7' : ' \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd'), where];
    if (!highs.length) return L.concat(['\u05d0\u05d9\u05df \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05d1\u05d7\u05d5\u05de\u05e8\u05d4 \u05d2\u05d1\u05d5\u05d4\u05d4']);
    L.push(highs.length + ' \u05d1\u05d7\u05d5\u05de\u05e8\u05d4 \u05d2\u05d1\u05d5\u05d4\u05d4:');
    // a hazard that came from an investigation or the committee: its action (what to do), not the accident's description
    const act = new Set((opts && opts.actionOnly) || []);
    // 13/12/2026 (Michael: "a running number 1, 2, 3, it is a deck for management, the hazard's own number matters less"): the order, not the hazard number
    const line = (r, i) => (i + 1) + '. ' + (r[3] || '-') + ': ' + short(act.has(+r[0]) && r[8] ? String(r[8]).split('\n')[0].trim() : head(r[5]), 88);
    if (highs.length <= PANEL_MAX) return L.concat(highs.map(line));
    return L.concat(highs.slice(0, PANEL_MAX - 1).map(line), ['\u05d5\u05e2\u05d5\u05d3 ' + (highs.length - (PANEL_MAX - 1)) + ' \u05d1\u05d7\u05d5\u05de\u05e8\u05d4 \u05d2\u05d1\u05d5\u05d4\u05d4']);
  };
  const panelSz = (n) => [2000, 1400, 1400].concat(Array(Math.max(0, n - 3)).fill(1200)).slice(0, n);
  const highSz = (k) => { const f = highFit(k); return f ? [f.sz[0]].concat(Array(Math.min(4, k)).fill(f.sz[1])) : [1500, 1300]; };
  const item = (r, n) => {
    const room = Math.max(20, n - String(r[3] || '').length - 3), d = head(r[5]), l = r[4] ? head(r[4]) : '';
    return [r[3], ' - ' + short(l && (l + ': ' + d).length <= room ? l + ': ' + d : d, room)];
  };
  const closedMonth = {}; rows.forEach((r) => { if (r[10] === '\u05e1\u05d2\u05d5\u05e8' && d10(r[11]).substring(0, 7) === month) closedMonth[r[3]] = (closedMonth[r[3]] || 0) + 1; });
  const closedList = Object.keys(closedMonth).sort((p, q) => closedMonth[q] - closedMonth[p]).map((d) => d + ': ' + (closedMonth[d] === 1 ? '\u05de\u05e4\u05d2\u05e2 \u05d0\u05d7\u05d3 \u05e0\u05e1\u05d2\u05e8' : closedMonth[d] + ' \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05e0\u05e1\u05d2\u05e8\u05d5'));
  const nClosedMonth = Object.values(closedMonth).reduce((s, x) => s + x, 0);
  const maxTotal = h.byDept.reduce((s, d) => Math.max(s, d.total), 0);
  const inWeek = a.inWeek || 0;
  const minorWeek = (m.minor && m.minor.week) || [];
  const nw = h.total.newThisWeek, nc = h.summary.newClosed, no = h.summary.newStillOpen;
  const hi = sevOf('\u05d2\u05d1\u05d5\u05d4\u05d4').length, med = sevOf('\u05d1\u05d9\u05e0\u05d5\u05e0\u05d9\u05ea').length, low = sevOf('\u05e0\u05de\u05d5\u05db\u05d4').length;
  const last = a.lastAccident;
  // 23/11/2026 (Michael: "add the near miss to slide one or two, briefly"): the near misses of the meeting's week
  // (weekBefore, like the accidents and the minor injuries) under the accidents line on slide 2; no name (near_miss has none,
  // the description is cut short). Three lines fit the 34pt box at 12/10pt, tight, unclipped (as the minor-injuries line).
  const wkNm = weekBefore(meetingDate);
  const nmWeek = ((opts && opts.nearMiss) || []).filter((x) => { const d = String((x && x.d) || '').substring(0, 10); return d >= wkNm.start && d <= wkNm.end; })
    .sort((p, q) => String(p.d).localeCompare(String(q.d)));
  // 28/12/2026 (Michael on WhatsApp: the line looked cut and did not say what happened or that the investigation went out):
  // whole sentences of the description, the cause on its own line, and the date the investigation was sent. The date
  // comes only from the mark nm_sent writes into near_miss.notes, never guessed from the status.
  const nmState = (x) => (sentOn(x) ? '\u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e9\u05dc\u05d7 ' + sentOn(x) : x.s === '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' ? '\u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05d1\u05d1\u05d9\u05e6\u05d5\u05e2' : x.s === S_DONE_ ? '\u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e1\u05d2\u05e8' : '');
  const nmWhat = (x, max) => {
    const all = nmSentences(x.descr);
    if (!all.length) return '';
    if (all[0].length > max) return short(all[0].split(/[,;]\s/)[0], max);
    return all.length > 1 && all[0].length + all[1].length + 2 <= max ? all[0] + '. ' + all[1] : all[0];
  };
  const nmCause = (x) => {
    const k = /\u05e1\u05d9\u05d1\u05d4:\s*([^.]+)/.exec(String(x.descr || '').slice(0, 2000));
    const c = k ? k[1].split(/[,;]\s/)[0].trim() : '';
    return c && !isMed(c) ? short(c, 90) : '';
  };
  // one near miss: two paragraphs (what happened; cause and investigation); two or more: one line
  const nmLines = () => {
    const NM = '\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2';
    if (nmWeek.length > 1) return [NM + ': ' + nmWeek.length + ', ' + nmWeek.map((x) => ddmm(String(x.d).substring(0, 10)) + (x.area && !isMed(x.area) ? ' ' + short(x.area, 20) : '') + (sentOn(x) ? ' (\u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e9\u05dc\u05d7)' : '')).join(', ')];
    const x = nmWeek[0];
    const what = NM + ' ' + ddmm(String(x.d).substring(0, 10)) + (x.area && !isMed(x.area) ? ', ' + short(x.area, 20) : '') + ': ' + (nmWhat(x, minorWeek.length ? 100 : 165) || '-');
    const more = [nmCause(x) ? '\u05e1\u05d9\u05d1\u05d4: ' + nmCause(x) : '', nmState(x)].filter(Boolean).join('. ');
    return more ? [what, more] : [what];
  };
  const s2Note = () => {
    const accLine = inWeek ? (inWeek === 1 ? '\u05ea\u05d0\u05d5\u05e0\u05d4 \u05d0\u05d7\u05ea \u05d1\u05e9\u05d1\u05d5\u05e2 \u05e9\u05e2\u05d1\u05e8' : inWeek + ' \u05ea\u05d0\u05d5\u05e0\u05d5\u05ea \u05d1\u05e9\u05d1\u05d5\u05e2 \u05e9\u05e2\u05d1\u05e8') : null;
    if (!minorWeek.length && !nmWeek.length) return Object.assign([accLine || '\u05dc\u05dc\u05d0 \u05e9\u05d9\u05e0\u05d5\u05d9, \u05dc\u05dc\u05d0 \u05d0\u05d9\u05e8\u05d5\u05e2\u05d9\u05dd \u05de\u05e9\u05d1\u05d5\u05e2 \u05e9\u05e2\u05d1\u05e8'], { exact: true, sz: [1500], tight: false, clip: true });
    const lines = [accLine || '\u05dc\u05dc\u05d0 \u05ea\u05d0\u05d5\u05e0\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e9\u05d1\u05d5\u05e2 \u05e9\u05e2\u05d1\u05e8'];
    if (minorWeek.length) lines.push('\u05e4\u05d2\u05d9\u05e2\u05d5\u05ea \u05e7\u05dc\u05d5\u05ea \u05dc\u05dc\u05d0 \u05d4\u05d9\u05e2\u05d3\u05e8\u05d5\u05ea (\u05dc\u05d0 \u05ea\u05d0\u05d5\u05e0\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4): ' + minorWeek.length + ', ' + minorWeek.map((x) => dmy(x.d).substring(0, 5) + (x.dept ? ' ' + x.dept : '')).join(', '));
    if (nmWeek.length) lines.push(...nmLines());
    return Object.assign(lines, { exact: true, sz: [1300].concat(lines.slice(1).map(() => 1200)), tight: true, clip: false });
  };
  const yearTotal = (yy) => (FIXED_YEARS[yy] != null ? FIXED_YEARS[yy] : a.byYear[yy] || 0);
  // Slide 3 is the monthly report (Michael, 29/09: "updated for the month,
  // at the start of each month"): the state at the end of that month and its
  // closures, then left alone until the next month begins.
  const buildS3 = (rep) => {
    const end = rep + '-31';
    const asOf = rows.filter((r) => !d10(r[1]) || d10(r[1]) <= end).map((r) => {
      if (r[10] !== S_DONE_) return r;
      const cd = d10(r[11]);
      return !cd || cd <= end ? r : Object.assign(r.slice(), { 10: 'פתוח' });
    });
    const openM = asOf.filter((r) => r[10] !== S_DONE_);
    const sevM = (x) => openM.filter((r) => r[6] === x);
    const hiM = sevM('גבוהה').length, medM = sevM('בינונית').length, lowM = sevM('נמוכה').length;
    const cm = {}; asOf.forEach((r) => { if (d10(r[11]).substring(0, 7) === rep && r[10] === S_DONE_) cm[r[3]] = (cm[r[3]] || 0) + 1; });
    const cl = Object.keys(cm).sort((p, q) => cm[q] - cm[p]).map((d) => d + ': ' + (cm[d] === 1 ? 'מפגע אחד נסגר' : cm[d] + ' מפגעים נסגרו'));
    const nCl = Object.values(cm).reduce((a2, x) => a2 + x, 0);
    const yR = rep.substring(0, 4);
    // 13/10/2026: the title said "up-to-date data" over a month-end snapshot (17 open there,
    // 18 on slide 1), so it says the date the numbers are from.
    const lastDay = new Date(Date.UTC(+rep.substring(0, 4), +rep.substring(5, 7), 0)).toISOString().substring(0, 10);
    const asOfDay = opts && opts.s3Now === rep ? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) : lastDay;
    const stamp = '\u05e0\u05db\u05d5\u05df \u05dc-' + dmy(asOfDay);
    return {
      Title: [Object.assign((t) => t.replace(/\u05e0\u05ea\u05d5\u05e0\u05d9\u05dd \u05de\u05e2\u05d5\u05d3\u05db\u05e0\u05d9\u05dd|\u05e0\u05db\u05d5\u05df \u05dc-\d{2}\/\d{2}\/\d{4}/, stamp), { perRun: true })],
      Card0: [String(asOf.length)],
      Card1: [String(asOf.length - openM.length)],
      Card2: [String(openM.length), 'פתוחים - ' + [hiM ? hiM + ' בחומרה גבוהה' : '', medM ? medM + ' בינונית' : '', lowM ? lowM + ' נמוכה' : ''].filter(Boolean).join(', ')],
      high: [{ match: /^מפגעים פתוחים בחומרה גבוהה/, header: 'מפגעים פתוחים בחומרה גבוהה (' + hiM + ')', items: sevM('גבוהה').map((r) => item(r, 76)), empty: 'אין', room: 5 },
        { match: /פעולות סגירה/, header: (t) => (/^\s/.test(t) ? ' ' : '') + 'פעולות סגירה - ' + HEB_MONTHS[+rep.substring(5, 7) - 1] + ' ' + yR + ' (' + nCl + ')', items: cl, empty: 'לא נסגרו מפגעים בחודש', room: 6, more: (n) => ['ועוד ' + n + ' מחלקות', ''] }],
      med: [{ match: /^מפגעים פתוחים בחומרה בינונית/, header: 'מפגעים פתוחים בחומרה בינונית (' + medM + ')', items: sevM('בינונית').map((r) => item(r, 76)), empty: 'אין', room: 12 }],
    };
  };
  const S_DONE_ = '\u05e1\u05d2\u05d5\u05e8';
  // Slide 4 (06/10/2026, Michael: "connect it too"): near misses of the report
  // month, and every investigation still open (near_miss.s not closed), oldest first.
  const buildS4 = (nm, rep) => {
    const inM = nm.filter((x) => String(x.d || '').substring(0, 7) === rep).length;
    const open = nm.filter((x) => x.s !== S_DONE_).sort((p, q) => String(p.d || '').localeCompare(String(q.d || '')));
    const yR = rep.substring(0, 4), cur = open.filter((x) => String(x.d || '').substring(0, 4) === yR).length, older = open.length - cur;
    const oldest = older ? String(open[0].d || '').substring(0, 4) : '';
    const parts = [cur ? (cur === 1 ? '\u05d0\u05d9\u05e8\u05d5\u05e2 \u05d0\u05d7\u05d3' : cur + ' \u05d0\u05d9\u05e8\u05d5\u05e2\u05d9\u05dd') + ' \u05d1-' + yR : '', older ? (older === 1 ? '1 \u05ea\u05d7\u05e7\u05d9\u05e8 \u05e4\u05ea\u05d5\u05d7' : older + ' \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd') + ' \u05de-' + oldest : ''].filter(Boolean);
    return {
      Event1Card: [!inM ? '\u05d4\u05d7\u05d5\u05d3\u05e9 \u05dc\u05d0 \u05d0\u05d9\u05e8\u05e2\u05d5 \u05d0\u05d9\u05e8\u05d5\u05e2\u05d9 "\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2"' : inM === 1 ? '\u05d4\u05d7\u05d5\u05d3\u05e9 \u05d3\u05d5\u05d5\u05d7 \u05d0\u05d9\u05e8\u05d5\u05e2 "\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2" \u05d0\u05d7\u05d3' : '\u05d4\u05d7\u05d5\u05d3\u05e9 \u05d3\u05d5\u05d5\u05d7\u05d5 ' + inM + ' \u05d0\u05d9\u05e8\u05d5\u05e2\u05d9 "\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2"',
        HEB_MONTHS[+rep.substring(5, 7) - 1] + ' ' + yR + ' - \u05d3\u05d5\u05d7 \u05d7\u05d5\u05d3\u05e9\u05d9'],
      list: [{ match: /^\u05e1\u05e7\u05d9\u05e8\u05ea \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd/, header: parts.length ? '\u05e1\u05e7\u05d9\u05e8\u05ea \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd - ' + parts.join(' \u05d5-') + ':' : '\u05e1\u05e7\u05d9\u05e8\u05ea \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd: \u05d0\u05d9\u05df \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd',
        items: open.map((x) => [x.d ? dmy(String(x.d).substring(0, 10)) : '-', ' - ' + short((!isMed(x.area) && x.area) || '-', 30) + ': ', short(nmSentences(x.descr)[0] || '-', 90) + (sentOn(x) ? ' - \u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05e0\u05e9\u05dc\u05d7 ' + sentOn(x) : x.s === '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' ? ' - \u05d4\u05ea\u05d7\u05e7\u05d9\u05e8 \u05d1\u05d1\u05d9\u05e6\u05d5\u05e2' : '')]),
        empty: ['', '', ''], room: 4, more: (n) => ['', '\u05d5\u05e2\u05d5\u05d3 ' + n + ' \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd', ''] }],
    };
  };
  // Slide 5 (29/10/2026, Michael: "keep connecting it to the deck"): the open actions that came from an
  // investigation or the committee (tour_hazards.src), overdue first and then by due date. The slide itself is added by
  // addCommitteeSlide (a copy of slide 4, whose look it keeps); here only its texts. Up to COM_ROOM lines, the last
  // one "and N more". The card is red when something is overdue, green when nothing is.
  const buildS5 = (list) => {
    const todayIL = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const late = (r) => !!r.due && String(r.due).substring(0, 10) < todayIL;
    const rowsC = list.slice().sort((p, q) => (late(q) - late(p)) || String(p.due || '9999').localeCompare(String(q.due || '9999')) || ((+p.n || 0) - (+q.n || 0)));
    const nLate = rowsC.filter(late).length, n = rowsC.length;
    return {
      CommitteeCard: [!n ? '\u05d0\u05d9\u05df \u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea \u05de\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd \u05d5\u05de\u05d4\u05d5\u05d5\u05e2\u05d3\u05d4' : n === 1 ? '\u05e4\u05e2\u05d5\u05dc\u05d4 \u05d0\u05d7\u05ea \u05e4\u05ea\u05d5\u05d7\u05d4 \u05de\u05ea\u05d7\u05e7\u05d9\u05e8 \u05d0\u05d5 \u05de\u05d4\u05d5\u05d5\u05e2\u05d3\u05d4' : n + ' \u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea \u05de\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd \u05d5\u05de\u05d4\u05d5\u05d5\u05e2\u05d3\u05d4',
        (nLate ? '\u05d1\u05d0\u05d9\u05d7\u05d5\u05e8: ' + nLate : '\u05d0\u05e3 \u05d0\u05d7\u05ea \u05dc\u05d0 \u05d1\u05d0\u05d9\u05d7\u05d5\u05e8') + ' | \u05e0\u05db\u05d5\u05df \u05dc-' + dmy(todayIL)],
      cardColor: nLate ? 'C00000' : '196B24',
      add: !(opts && opts.addSlide === false),
      list: [{ match: /^\u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05dc\u05d5\u05d5\u05e2\u05d3\u05d4/, header: n ? '\u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05dc\u05d5\u05d5\u05e2\u05d3\u05d4 - ' + n + ' \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea, \u05dc\u05e4\u05d9 \u05d9\u05e2\u05d3:' : '\u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05dc\u05d5\u05d5\u05e2\u05d3\u05d4:',
        items: rowsC.map((r) => [r.due ? dmy(String(r.due).substring(0, 10)) : '-', ' - ' + short(r.dept || '-', 30) + (r.resp ? ' / ' + short(r.resp, 20) : '') + ': ', short(r.action || r.descr || '-', 58) + (late(r) ? ' (\u05d1\u05d0\u05d9\u05d7\u05d5\u05e8)' : '')]),
        empty: ['\u05d0\u05d9\u05df \u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea', '', ''], room: COM_ROOM, more: (k) => ['', '\u05d5\u05e2\u05d5\u05d3 ' + k + ' \u05e4\u05e2\u05d5\u05dc\u05d5\u05ea', ''] }],
    };
  };
  return {
    s1: {
      Header: [Object.assign((t) => t.replace(/20\d{2}/, y).replace(/\s*\u00b7\s*/, ', ').replace(/\d{2}[./]\d{2}[./]\d{4}/, dmy(meetingDate)), { perRun: true })],
      ClosedNote: [h.total.closedThisWeek === 1 ? '\u05de\u05e4\u05d2\u05e2 \u05d0\u05d7\u05d3 \u05e0\u05e1\u05d2\u05e8 \u05d4\u05e9\u05d1\u05d5\u05e2' : h.total.closedThisWeek ? h.total.closedThisWeek + ' \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05e0\u05e1\u05d2\u05e8\u05d5 \u05d4\u05e9\u05d1\u05d5\u05e2' : '\u05dc\u05d0 \u05e0\u05e1\u05d2\u05e8\u05d5 \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05d4\u05e9\u05d1\u05d5\u05e2', countDepts('closedThisWeek') || '-'],
      OpenNote: (() => { const L = panelLines(); return Object.assign(L, { exact: true, sz: panelSz(L.length), tight: false, clip: false, algn: { from: 3, val: 'r' } }); })(),
      // 30/09/2026 (Michael: «8 new hazards» was no longer true, some were
      // closed): the first line says what became of them, the second where.
      NewNote: [!nw ? '\u05dc\u05d0 \u05e0\u05e4\u05ea\u05d7\u05d5 \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd \u05d4\u05e9\u05d1\u05d5\u05e2'
        : (nw === 1 ? '\u05de\u05e4\u05d2\u05e2 \u05d7\u05d3\u05e9 \u05d0\u05d7\u05d3' : nw + ' \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd')
          + (nw === 1 ? (nc ? ', \u05db\u05d1\u05e8 \u05e0\u05e1\u05d2\u05e8' : ', \u05e2\u05d3\u05d9\u05d9\u05df \u05e4\u05ea\u05d5\u05d7')
            : !nc ? ', \u05db\u05d5\u05dc\u05dd \u05e2\u05d3\u05d9\u05d9\u05df \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd' : !no ? ', \u05db\u05d5\u05dc\u05dd \u05db\u05d1\u05e8 \u05e0\u05e1\u05d2\u05e8\u05d5'
            : ': ' + (nc === 1 ? '\u05d0\u05d7\u05d3 \u05e0\u05e1\u05d2\u05e8' : nc + ' \u05e0\u05e1\u05d2\u05e8\u05d5') + ', ' + (no === 1 ? '\u05d0\u05d7\u05d3 \u05e4\u05ea\u05d5\u05d7' : no + ' \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd')),
        nw ? (nw === 1 ? '\u05e0\u05e4\u05ea\u05d7 \u05d4\u05e9\u05d1\u05d5\u05e2: ' : '\u05e0\u05e4\u05ea\u05d7\u05d5 \u05d4\u05e9\u05d1\u05d5\u05e2: ') + countDepts('newThisWeek') : '-'],
      bars: {
        // 07/10/2026 (Michael: "16 open, but the chart shows fewer red"): one red
        // for every open hazard, new or old, and the orange series is removed.
        // Above each bar the open count ("פתוחים N"), so the reds add up to the card.
        // New this week stays on the department label and on the orange card.
        '\u05e1\u05d2\u05d5\u05e8': Object.fromEntries(h.byDept.map((d) => [d.dept, d.closed])),
        '\u05e4\u05ea\u05d5\u05d7': Object.fromEntries(h.byDept.map((d) => [d.dept, d.open])),
        '\u05d7\u05d3\u05e9 \u05d4\u05e9\u05d1\u05d5\u05e2': {},
        'Totals': Object.fromEntries(h.byDept.map((d) => [d.dept, d.open])),
      },
      fix: {
        '\u05d7\u05d3\u05e9 \u05d4\u05e9\u05d1\u05d5\u05e2': () => '',
        // The hidden series sits on the bar (inBase): its label is the open count, in red.
        Totals: (ser) => ser.replace(/(<c:dLbls><c:numFmt formatCode=")[^"]*"/, '$1' + OPEN_FMT + '"').replace(/(<c:dLbls>[\s\S]*?<a:srgbClr val=")595959"/, '$1C00000"'),
      },
      axisMax: Math.max(1, Math.ceil(maxTotal * 1.25 * 10) / 10),
      labels: Object.fromEntries(h.byDept.map((d) => [d.dept, d.dept + '\n\u05e0\u05e1\u05d2\u05e8\u05d5 ' + d.closedThisWeek + '\n\u05d7\u05d3\u05e9\u05d9\u05dd ' + d.newThisWeek])),
    },
    s2: {
      Header: [(t) => t.replace(/20\d{2}/, y)],
      NoAccBadge: Object.assign(['\u05e1\u05d4"\u05db ' + a.summary.total + ' \u05ea\u05d0\u05d5\u05e0\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1-' + y,
        a.summary.reported + ' \u05de\u05d3\u05d5\u05d5\u05d7\u05d5\u05ea, ' + a.summary.notReported + ' \u05dc\u05d0 \u05de\u05d3\u05d5\u05d5\u05d7\u05d5\u05ea',
        // 13/12/2026 (Michael: the last accident was cut mid-sentence, "not clear what happened"): the whole first sentence of its description (up to 150 characters), no cut at 35.
        last ? '\u05d0\u05d7\u05e8\u05d5\u05e0\u05d4: ' + dmy(last.date) + (last.dept ? ', ' + last.dept : '') + (last.what ? ': ' + last.what : '') : '\u05d0\u05d9\u05df \u05ea\u05d0\u05d5\u05e0\u05d5\u05ea \u05d4\u05e9\u05e0\u05d4',
        last ? (last.offSite ? '\u05de\u05d7\u05d5\u05e5 \u05dc\u05e9\u05d8\u05d7 \u05d4\u05de\u05e4\u05e2\u05dc: ' + short(last.location, 30) : '\u05d1\u05e9\u05d8\u05d7 \u05d4\u05de\u05e4\u05e2\u05dc: ' + short(last.location, 30)) : '-'], { sz: [1500, 1300, 1200, 1200] }),
      // 06/10/2026: the years' totals here, apart from the monthly line (a line from a
      // year's total to one month read as a drop from 13 to 3).
      Y2026Box: ['\u05e1\u05d4"\u05db \u05dc\u05e9\u05e0\u05d4: ' + (+y - 2) + ': ' + yearTotal(+y - 2) + ', ' + (+y - 1) + ': ' + yearTotal(+y - 1), y + ' \u05e2\u05d3 \u05d4\u05d9\u05d5\u05dd: ' + a.summary.total],
      DaysSafeText: [String(a.daysSinceLastAccident == null ? '-' : a.daysSinceLastAccident)],
      // 03/11/2026: the box is 34pt high and clips (vertOverflow=clip): two lines fit only at 13/11pt, tight; a week with none is one 15pt line again.
      NoChangeNote: s2Note(),
      line: { cats: a.byMonth.map((x) => x.month), vals: a.byMonth.map((x) => x.count) },
      chartTitle: '\u05ea\u05d0\u05d5\u05e0\u05d5\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 ' + y + ' \u05dc\u05e4\u05d9 \u05d7\u05d5\u05d3\u05e9',
    },
    s3: opts && opts.s3Month ? buildS3(opts.s3Month) : null,
    s4: opts && opts.nearMiss && opts.repMonth ? buildS4(opts.nearMiss, opts.repMonth) : null,
    s5: opts && opts.committee ? buildS5(opts.committee) : null,
    s6: opts && opts.trustees ? withAdd(buildS6(opts.trustees, meetingDate), opts.addTrustees) : null,
  };
}

const withAdd = (s, add) => (s ? Object.assign(s, { add }) : null);
const COM_ROOM = 9;
// The committee slide (29/10/2026): a copy of slide 4 (same layout, picture and look) under the name the next
// run finds it by. Added once; only when slide 4 is the plain card + list one the deck has (no notes, no chart),
// otherwise skipped and reported, never forced. The five parts it touches: the slide and its rels (new),
// [Content_Types].xml, presentation.xml (slide list) and its rels.
// The slide that holds the CommitteeCard shape, wherever PowerPoint numbered it (it renumbers parts on save).
export async function findCommitteeSlide(entries) {
  for (const e of entries.filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x.name))) if (/name="CommitteeCard"/.test(await entryText(e))) return e.name;
  return null;
}
// c.s5.add false = the slide was added before (deck_s5 in server_state): a deleted slide stays deleted.
export async function addCommitteeSlide(entries, report) {
  const get = (n) => entries.find((e) => e.name === n);
  if (get(SLIDE(5))) { report.push('committee slide not added: slide5.xml is another slide'); return false; }
  const need = [SLIDE(4), 'ppt/slides/_rels/slide4.xml.rels', '[Content_Types].xml', 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels'];
  const miss = need.filter((n) => !get(n));
  if (miss.length) { report.push('committee slide not added, missing ' + miss.join(',')); return false; }
  const x4 = await entryText(get(SLIDE(4))), r4 = await entryText(get(need[1]));
  if (!/name="Event2Card"/.test(x4) || /relationships\/(notesSlide|chart|slide)"/.test(r4)) { report.push('committee slide not added: slide 4 is not the card and list slide'); return false; }
  const pres = await entryText(get('ppt/presentation.xml')), prels = await entryText(get('ppt/_rels/presentation.xml.rels')), ct = await entryText(get('[Content_Types].xml'));
  const ids = [...pres.matchAll(/<p:sldId id="(\d+)"/g)].map((m) => +m[1]);
  const rids = [...prels.matchAll(/Id="rId(\d+)"/g)].map((m) => +m[1]);
  if (!ids.length || !rids.length || pres.indexOf('</p:sldIdLst>') < 0 || ct.indexOf('</Types>') < 0 || prels.indexOf('</Relationships>') < 0) { report.push('committee slide not added: unexpected deck structure'); return false; }
  const rid = 'rId' + (Math.max(...rids) + 1);
  const x5 = x4.replace(/name="Event1Card"/, 'name="CommitteeCard"').replace(/name="Event2Card"/, 'name="CommitteeList"')
    .replace(/(<p14:creationId [^>]*val=")\d+"/, '$1' + (1000000000 + Math.floor(Math.random() * 900000000)) + '"')
    .replace(/<a:t>\u05e1\u05e7\u05d9\u05e8\u05ea \u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd[^<]*<\/a:t>/, '<a:t>\u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05dc\u05d5\u05d5\u05e2\u05d3\u05d4:</a:t>');
  entries.push({ name: SLIDE(5), text: x5 }, { name: 'ppt/slides/_rels/slide5.xml.rels', text: r4 });
  get('[Content_Types].xml').text = ct.replace('</Types>', '<Override PartName="/ppt/slides/slide5.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>');
  get('ppt/_rels/presentation.xml.rels').text = prels.replace('</Relationships>', '<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide5.xml"/></Relationships>');
  const nid = Math.max(...ids) + 1;
  let pr = pres.replace('</p:sldIdLst>', '<p:sldId id="' + nid + '" r:id="' + rid + '"/></p:sldIdLst>');
  // A deck with sections lists every slide in one of them: the new slide goes into the last one.
  const sec = pr.lastIndexOf('</p14:sldIdLst>');
  if (pr.indexOf('<p14:sectionLst') >= 0 && sec > 0) pr = pr.substring(0, sec) + '<p14:sldId id="' + nid + '"/>' + pr.substring(sec);
  get('ppt/presentation.xml').text = pr;
  return true;
}
// ---- the trustee slide (29/12/2026, Michael: progress of the safety trustees by department, for the managers) ----
// A native table, one row per active trustee: distinct tasks this week and this month (the closing follow-up 8 is
// not one of them) and the last report, then what they check. Michael, 29/12/2026: the target is at least 2 different
// checks every week (the deck is shown weekly), the whole catalogue over the month. Rewritten on every run; added
// once, as a copy of slide 4's frame.
const T_CLOSURE = 8, T_ROWS = 14, T_WEEK = 2;
const dmyT = (ymd) => ymd.substring(8, 10) + '/' + ymd.substring(5, 7) + '/' + ymd.substring(0, 4);
export function buildS6(t, meetingDate) {
  const roster = (t && t.trustees || []).filter((x) => x && x.n && x.active !== false);
  const ids = new Set((t && t.tasks || []).filter((x) => x.active !== false && +x.n !== T_CLOSURE).map((x) => +x.n));
  if (!roster.length || !ids.size) return null;
  const day = (r) => String(r.d).substring(0, 10);
  // A report the manager marked "not a defect" counts as never reported (DECISIONS 30/09/2026).
  const reps = (t.reports || []).filter((r) => r && r.u && r.d && day(r) <= meetingDate && !/^\s*\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9/.test(String(r.mgr_note || '')));
  const cur = meetingDate.substring(0, 7);
  // The week = the 7 days that end on the meeting day.
  const from = new Date(Date.parse(meetingDate + 'T12:00:00Z') - 6 * 86400000).toISOString().substring(0, 10);
  const count = (list) => new Set(list.filter((r) => ids.has(+r.t)).map((r) => +r.t)).size;
  const rows = roster.map((p) => {
    const mine = reps.filter((r) => r.u === p.n);
    return {
      dep: String(p.dep || ''), name: String(p.n), mgr: String((t.managerOf && t.managerOf(p.dep)) || ''),
      week: count(mine.filter((r) => day(r) >= from)),
      month: count(mine.filter((r) => day(r).substring(0, 7) === cur)),
      last: mine.map(day).sort().pop() || '',
    };
  }).sort((a, b) => a.dep.localeCompare(b.dep, 'he') || a.name.localeCompare(b.name, 'he'));
  const names = new Set(roster.map((p) => p.n));
  // What the trustees are asked to check (29/12/2026, Michael: "what is expected of the trustees, what they need to check"): the catalogue's names.
  const checks = (t.tasks || []).filter((x) => ids.has(+x.n) && x.active !== false).sort((a, b) => a.n - b.n).map((x) => String(x.t || '')).filter(Boolean);
  // Where the month should stand by the meeting: 2 more every 7 days, up to the whole catalogue.
  const due = Math.min(ids.size, T_WEEK * Math.ceil(+meetingDate.substring(8, 10) / 7));
  return { total: ids.size, checks, due, rows, onTarget: rows.filter((r) => r.week >= T_WEEK).length, last: reps.filter((r) => names.has(r.u)).map(day).sort().pop() || '', date: meetingDate };
}

const tRun = (text, sz, color, b) => '<a:r><a:rPr lang="he-IL" sz="' + sz + '" b="' + (b ? 1 : 0) + '" dirty="0"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill><a:latin typeface="Calibri"/><a:cs typeface="Calibri"/></a:rPr><a:t>' + esc(text) + '</a:t></a:r>';
const tPara = (algn, runs) => '<a:p><a:pPr algn="' + algn + '" rtl="1"><a:buNone/></a:pPr>' + runs + '</a:p>';
const tLine = (tag, color, w) => '<a:' + tag + ' w="' + w + '"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:' + tag + '>';
const tCell = (runs, algn, fill) => '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + tPara(algn, runs) + '</a:txBody><a:tcPr marL="91440" marR="91440" marT="0" marB="0" anchor="ctr">' +
  tLine('lnL', 'FFFFFF', 38100) + tLine('lnR', 'FFFFFF', 38100) + tLine('lnT', fill ? 'FFFFFF' : 'E0E0E0', 12700) + tLine('lnB', fill ? 'FFFFFF' : 'E0E0E0', fill ? 38100 : 12700) +
  (fill ? '<a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill>' : '<a:noFill/>') + '</a:tcPr></a:tc>';
const tBox = (id, name, y, h, runs) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="508000" y="' + y + '"/><a:ext cx="11176000" cy="' + h + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="0" rIns="91440" bIns="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + [].concat(runs).map((r) => tPara('r', r)).join('') + '</p:txBody></p:sp>';
// The shapes of the slide. Columns are laid left to right, so the department is the rightmost one.
export function trusteeShapes(s) {
  const rows = s.rows.slice(0, T_ROWS), more = s.rows.length - rows.length;
  const month = HEB_MONTHS[+s.date.substring(5, 7) - 1];
  const W = [2200000, 2200000, 2200000, 2200000];
  W.push(11176000 - W.reduce((a, b) => a + b, 0));
  const rowH = Math.min(420000, Math.floor(3360000 / Math.max(rows.length, 1)));
  const tr = (h, cells) => '<a:tr h="' + h + '">' + cells.join('') + '</a:tr>';
  const head = (text, algn) => tCell(tRun(text, 1200, '595959', true), algn || 'ctr');
  const mark = (n, of, good, some) => tCell(tRun(n + '/' + of, 1400, 'FFFFFF', true), 'ctr', good ? '196B24' : some ? 'E97132' : 'C00000');
  const body = rows.map((r) => tr(rowH, [
    tCell(tRun(r.last ? dmyT(r.last) : '\u05de\u05e2\u05d5\u05dc\u05dd \u05dc\u05d0', 1400, '404040'), 'ctr'),
    mark(r.month, s.total, r.month >= s.due, r.month > 0),
    mark(r.week, T_WEEK, r.week >= T_WEEK, r.week > 0),
    tCell(tRun(r.name, 1400, '404040'), 'r'),
    tCell(tRun(r.dep, 1400, '0E2841', true) + (r.mgr ? tRun('  ' + r.mgr, 1200, '595959') : ''), 'r'),
  ]));
  const table = '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="121" name="TrusteeTable"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="508000" y="1524000"/><a:ext cx="11176000" cy="' + (360000 + rowH * rows.length) + '"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid>' +
    W.map((w) => '<a:gridCol w="' + w + '"/>').join('') + '</a:tblGrid>' +
    tr(360000, [head('\u05d3\u05d9\u05d5\u05d5\u05d7 \u05d0\u05d7\u05e8\u05d5\u05df'), head(month + ' (\u05e6\u05e8\u05d9\u05da \u05e2\u05d3 \u05e2\u05db\u05e9\u05d9\u05d5: ' + s.due + ')'), head('\u05d4\u05e9\u05d1\u05d5\u05e2'), head('\u05e0\u05d0\u05de\u05df', 'r'), head('\u05de\u05d7\u05dc\u05e7\u05d4 \u05d5\u05de\u05e0\u05d4\u05dc', 'r')]) +
    body.join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  const sub = tBox(120, 'TrusteeSub', 1016000, 420000,
    tRun('\u05d4\u05d9\u05e2\u05d3: \u05dc\u05e4\u05d7\u05d5\u05ea ' + T_WEEK + ' \u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05d5\u05e0\u05d5\u05ea \u05d1\u05db\u05dc \u05e9\u05d1\u05d5\u05e2, \u05d5-' + s.total + ' \u05d1\u05d7\u05d5\u05d3\u05e9.  ', 1600, '595959') +
    tRun('\u05d4\u05e9\u05d1\u05d5\u05e2 \u05e2\u05de\u05d3\u05d5 \u05d1\u05d9\u05e2\u05d3 ' + s.onTarget + ' \u05de\u05ea\u05d5\u05da ' + s.rows.length + ' \u05e0\u05d0\u05de\u05e0\u05d9\u05dd' + (!s.onTarget && s.last && s.rows.every((r) => !r.week) ? '. \u05d0\u05d9\u05df \u05d3\u05d9\u05d5\u05d5\u05d7 \u05de\u05d0\u05d6 ' + dmyT(s.last) : ''), 1600, s.onTarget * 2 >= s.rows.length ? '196B24' : 'C00000', true));
  const note = tBox(122, 'TrusteeNote', 6350000, 300000, tRun('\u05d4\u05e9\u05d1\u05d5\u05e2: 7 \u05d4\u05d9\u05de\u05d9\u05dd \u05e2\u05d3 \u05d4\u05d9\u05e9\u05d9\u05d1\u05d4 \u05e9\u05dc ' + dmyT(s.date) + '. \u05de\u05e2\u05e7\u05d1 \u05e1\u05d2\u05d9\u05e8\u05d4 \u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8. \u05d3\u05d9\u05d5\u05d5\u05d7 \u05e2\u05dc \u05dc\u05d9\u05e7\u05d5\u05d9 \u05dc\u05d0 \u05e0\u05d6\u05e7\u05e3 \u05dc\u05d7\u05d5\u05d1\u05ea \u05d4\u05de\u05d7\u05dc\u05e7\u05d4.' + (more > 0 ? ' \u05d5\u05e2\u05d5\u05d3 ' + more + ' \u05e0\u05d0\u05de\u05e0\u05d9\u05dd.' : ''), 1200, '595959'));
  // Two lines of our own, so no separator is left hanging at the end of a wrapped one.
  const list = s.checks || [], half = Math.ceil(list.length / 2);
  const checks = tBox(123, 'TrusteeChecks', 5334000, 914400, [tRun('\u05de\u05d4 \u05d1\u05d5\u05d3\u05e7\u05d9\u05dd \u05db\u05dc \u05d7\u05d5\u05d3\u05e9: ', 1500, '0E2841', true) + tRun(list.slice(0, half).join(' | '), 1500, '404040')]
    .concat(list.length > half ? [tRun(list.slice(half).join(' | '), 1500, '404040')] : []));
  return { TrusteeSub: sub, TrusteeTable: table, TrusteeChecks: checks, TrusteeNote: note };
}
// The shape or table of that name, whole.
function findBlock(xml, name) {
  const re = /<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g; let m;
  while ((m = re.exec(xml))) if (m[0].indexOf('name="' + name + '"') >= 0) return { start: m.index, end: m.index + m[0].length, xml: m[0] };
  return null;
}
// Text and colours only: PowerPoint rewrites the XML on save, and that alone is not a change.
const tLook = (x) => (x.match(/<a:t>[^<]*<\/a:t>|<a:srgbClr val="[0-9A-Fa-f]{6}"/g) || []).join('');
export function setTrusteeShapes(xml, s) {
  Object.entries(trusteeShapes(s)).forEach(([name, next]) => {
    const old = findBlock(xml, name);
    if (old && tLook(old.xml) === tLook(next)) return;
    if (old) xml = xml.substring(0, old.start) + next + xml.substring(old.end);
    else xml = xml.replace('</p:spTree>', () => next + '</p:spTree>');
  });
  return xml;
}
export async function findTrusteeSlide(entries) {
  for (const e of entries.filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x.name))) if (/name="TrusteeTable"/.test(await entryText(e))) return e.name;
  return null;
}
// A new last slide with slide 4's header, rule and pictures, without its two cards.
export async function addTrusteeSlide(entries, report) {
  const get = (n) => entries.find((e) => e.name === n);
  const need = [SLIDE(4), 'ppt/slides/_rels/slide4.xml.rels', '[Content_Types].xml', 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels'];
  const miss = need.filter((n) => !get(n));
  if (miss.length) { report.push('trustee slide not added, missing ' + miss.join(',')); return null; }
  let x = await entryText(get(SLIDE(4)));
  const r4 = await entryText(get(need[1]));
  if (!/name="Event2Card"/.test(x) || /relationships\/(notesSlide|chart|slide)"/.test(r4)) { report.push('trustee slide not added: slide 4 is not the card and list slide'); return null; }
  const pres = await entryText(get('ppt/presentation.xml')), prels = await entryText(get('ppt/_rels/presentation.xml.rels')), ct = await entryText(get('[Content_Types].xml'));
  const ids = [...pres.matchAll(/<p:sldId id="(\d+)"/g)].map((m) => +m[1]);
  const rids = [...prels.matchAll(/Id="rId(\d+)"/g)].map((m) => +m[1]);
  if (!ids.length || !rids.length || pres.indexOf('</p:sldIdLst>') < 0 || ct.indexOf('</Types>') < 0 || prels.indexOf('</Relationships>') < 0) { report.push('trustee slide not added: unexpected deck structure'); return null; }
  let n = 5; while (get(SLIDE(n))) n++;
  for (const k of ['Event1Card', 'Event2Card']) { const b = findBlock(x, k); if (b) x = x.substring(0, b.start) + x.substring(b.end); }
  x = x.replace(/<p:timing>[\s\S]*?<\/p:timing>/, '').replace(/(<p14:creationId [^>]*val=")\d+"/, '$1' + (1000000000 + Math.floor(Math.random() * 900000000)) + '"');
  const rid = 'rId' + (Math.max(...rids) + 1);
  entries.push({ name: SLIDE(n), text: x }, { name: 'ppt/slides/_rels/slide' + n + '.xml.rels', text: r4 });
  get('[Content_Types].xml').text = ct.replace('</Types>', '<Override PartName="/' + SLIDE(n) + '" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>');
  get('ppt/_rels/presentation.xml.rels').text = prels.replace('</Relationships>', '<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/></Relationships>');
  const nid = Math.max(...ids) + 1;
  let pr = pres.replace('</p:sldIdLst>', '<p:sldId id="' + nid + '" r:id="' + rid + '"/></p:sldIdLst>');
  const sec = pr.lastIndexOf('</p14:sldIdLst>');
  if (pr.indexOf('<p14:sectionLst') >= 0 && sec > 0) pr = pr.substring(0, sec) + '<p14:sldId id="' + nid + '"/>' + pr.substring(sec);
  get('ppt/presentation.xml').text = pr;
  return SLIDE(n);
}
// points on the 960 x 540 slide
const S1_GEOM = { Chart: { x: 40, y: 88, w: 575, h: 352 }, OpenNote: { x: 635, y: 88, w: 285, h: 352 }, ClosedNote: { x: 40, y: 460, w: 450, h: 52 }, NewNote: { x: 510, y: 460, w: 410, h: 52 } };
const S2_BADGE = { x: 45, y: 105, w: 270, h: 205 };
// The line under the chart: one 15pt line keeps the deck's small box; more lines get the full width under the cards
// (28/12/2026, the near miss did not fit in 560 x 34).
const S2_NOTE = { x: 200, y: 488, w: 560, h: 34 }, S2_NOTE_BIG = { x: 45, y: 482, w: 875, h: 56 };
const SLIDE = (n) => 'ppt/slides/slide' + n + '.xml';
export async function patchDeck(bytes, c) {
  const entries = readZip(bytes), report = [];
  const get = (n) => entries.find((e) => e.name === n);
  const changed = [];
  const edit = async (name, fn) => { const e = get(name); if (!e) { report.push('missing part ' + name); return; } const old = await entryText(e); const nt = fn(old); if (nt !== old) { e.text = nt; changed.push(name); } };
  const shapes = (xml, obj) => { Object.keys(obj).forEach((k) => { if (Array.isArray(obj[k])) xml = setShape(xml, k, obj[k], report); }); return xml; };
  const more = (n) => ['\u05d5\u05e2\u05d5\u05d3 ' + n + ' \u05de\u05e4\u05d2\u05e2\u05d9\u05dd', ''];
  // 13/12/2026: the chart a little narrower and the red card a tall panel on its right (all the high-severity hazards);
  // the two other cards share the bottom row. Same height for the cards, as DECISIONS 07/10/2026.
  await edit(SLIDE(1), (x) => {
    x = shapes(x, { Header: c.s1.Header, ClosedNote: c.s1.ClosedNote, OpenNote: c.s1.OpenNote, NewNote: c.s1.NewNote });
    for (const [n, g] of Object.entries(S1_GEOM)) x = setGeom(x, n, g, report);
    return x;
  });
  await edit('ppt/charts/chart1.xml', (x) => setBars(x, c.s1.bars, c.s1.axisMax, report, c.s1.labels, c.s1.fix).replace(/(<a:t>[^<]*?)\s*\/\s*\u05d7\u05d3\u05e9 \u05d4\u05e9\u05d1\u05d5\u05e2(<\/a:t>)/, '$1$2'));
  await edit(SLIDE(2), (x) => {
    // The brace over the 2026 months and the yellow marker went with the years (06/10/2026).
    const brace = findShape(x, 'Y2026Brace'); if (brace) x = x.substring(0, brace.start) + x.substring(brace.end);
    const box = findShape(x, 'Y2026Box'); if (box) x = x.substring(0, box.start) + box.xml.replace(/<a:highlight>[\s\S]*?<\/a:highlight>/g, '') + x.substring(box.end);
    x = setGeom(x, 'NoAccBadge', S2_BADGE, report);
    if (c.s2.NoChangeNote) x = setGeom(x, 'NoChangeNote', c.s2.NoChangeNote.length > 1 ? S2_NOTE_BIG : S2_NOTE, report);
    return shapes(x, { Header: c.s2.Header, NoAccBadge: c.s2.NoAccBadge, Y2026Box: c.s2.Y2026Box, DaysSafeText: c.s2.DaysSafeText, NoChangeNote: c.s2.NoChangeNote });
  });
  await edit('ppt/charts/chart2.xml', (x) => setLine(x, c.s2.line.cats, c.s2.line.vals, report)
    .replace(/(<c:valAx>(?:(?!<c:majorUnit)[\s\S])*?<c:crossBetween [^>]*\/>)(?!<c:majorUnit)/, '$1<c:majorUnit val="1"/>')
    // Room above the line for the yearly box (06/10/2026: a month of 3 sat under it).
    .replace(/(<c:valAx>[\s\S]*?<c:scaling>(?:<c:logBase [^>]*\/>)?<c:orientation [^>]*\/>)(?:<c:max val="[^"]*"\/>)?/, '$1<c:max val="' + (Math.max(0, ...c.s2.line.vals) + 2) + '"/>').replace(/(<c:title>[\s\S]*?<a:t>)[^<]*(<\/a:t>)/, (a, p, q) => p + esc(c.s2.chartTitle) + q));
  if (c.s3) await edit(SLIDE(3), (x) => {
    x = shapes(x, { Title: c.s3.Title, Card0: c.s3.Card0, Card1: c.s3.Card1, Card2: c.s3.Card2 });
    x = setList(x, 'HighSevPanel', c.s3.high, more, report);
    return setList(x, 'MedSevPanel', c.s3.med, more, report);
  });
  if (c.s5) {
    let cs = await findCommitteeSlide(entries);
    if (!cs && c.s5.add) { if (await addCommitteeSlide(entries, report)) { cs = SLIDE(5); report.push('committee slide added'); } }
    else if (!cs) report.push('committee slide not in the deck, not added again');
    if (cs) await edit(cs, (x) => {
      x = shapes(x, { Header: [['\u05e4\u05e2\u05d5\u05dc\u05d5\u05ea \u05dc\u05d5\u05d5\u05e2\u05d3\u05d4', '   |   \u05de\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9\u05dd \u05d5\u05de\u05d4\u05d5\u05d5\u05e2\u05d3\u05d4']], CommitteeCard: c.s5.CommitteeCard });
      // The card's own fill only (inside its <p:spPr>), never a text colour.
      const card = findShape(x, 'CommitteeCard');
      if (card) { const k = card.xml.indexOf('</p:spPr>'); if (k > 0) x = x.substring(0, card.start) + card.xml.substring(0, k).replace(/(<a:solidFill><a:srgbClr val=")[0-9A-Fa-f]{6}"/, '$1' + c.s5.cardColor + '"') + card.xml.substring(k) + x.substring(card.end); }
      return setList(x, 'CommitteeList', c.s5.list, (k) => ['\u05d5\u05e2\u05d5\u05d3 ' + k + ' \u05e4\u05e2\u05d5\u05dc\u05d5\u05ea', ''], report);
    });
  }
  if (c.s6) {
    let ts = await findTrusteeSlide(entries);
    if (!ts && c.s6.add) { ts = await addTrusteeSlide(entries, report); if (ts) report.push('trustee slide added'); }
    else if (!ts) report.push('trustee slide not in the deck, not added again');
    if (ts) await edit(ts, (x) => setTrusteeShapes(shapes(x, { Header: [['\u05e0\u05d0\u05de\u05e0\u05d9 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', '   |   \u05de\u05d4 \u05d1\u05d5\u05e6\u05e2 \u05d1\u05db\u05dc \u05de\u05d7\u05dc\u05e7\u05d4']] }), c.s6));
  }
  if (c.s4) await edit(SLIDE(4), (x) => setList(shapes(x, { Event1Card: c.s4.Event1Card }), 'Event2Card', c.s4.list, more, report));
  return { bytes: changed.length ? await writeZip(entries) : bytes, report, changed };
}

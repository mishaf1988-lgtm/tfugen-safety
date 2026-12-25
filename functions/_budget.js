// Safety spending by supplier and by category (25/12/2026, ideas-lab 41; Michael in the questionnaire 25/12/2026:
// "do it: first a 2026 report by supplier" and "also a sheet in OneDrive"; DECISIONS 25/12/2026, replaces the
// deferral of 13/11/2026). Stage A: read only. The invoices table holds every invoice that reached the safety
// manager, far more than the safety budget, so the figures mean something only per supplier, and per category once
// Michael says which supplier belongs to which. Pure functions, no fetch: routine-db (op budget_get) and xlsx-gaps
// (the sheet "by supplier <year>") do the reads. No alerts yet (stage B, after Michael sets a budget).
//
// server_state key BUDGET_KEY (not in STATE_READ / STATE_WRITE: agents get it only through budget_get, and no op
// writes it in stage A), a JSON object:
//   { map: { "<supplier_key>": "<category>" }, years: { "2027": { total: <ILS>, categories: { "<category>": <ILS> } } } }
// Sums are kept in agorot (whole numbers) so 0.1 + 0.2 stays 0.3; only ILS is summed, another currency is listed
// beside it with no conversion, rows marked "to check" (chk) are summed apart, a row with no amount is only counted.
export const BUDGET_KEY = 'safety_budget', BUDGET_MAX = 1000, BUDGET_TEXT_MAX = 1500, BUDGET_CAT_MAX = 40;
export const BUDGET_NONE = '\u05dc\u05d0 \u05de\u05e9\u05d5\u05d9\u05da';
const CUR_NAME = { ILS: '\u05e9"\u05d7', EUR: '\u05d0\u05d9\u05e8\u05d5', USD: '\u05d3\u05d5\u05dc\u05e8', GBP: '\u05dc\u05d9\u05e9"\u05d8' };
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// The same key as invoiceKey in routine-db.js (budget-test compares the two): two spellings are one supplier.
export function budgetKey(supplier) { return clean(supplier, 80).replace(/\u05d1\u05e2["\u05f4']?\u05de|\bltd\b\.?|\binc\b\.?/gi, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(); }
// A category as a person typed it (the sheet, the config): one short line, never a formula or a control character.
// review 25/12/2026: one pass of the sign class left "= =1+1" as "=1+1", and a hidden character (soft hyphen, word joiner,
// BOM) or a full-width twin of the sign stood before it. NFKC folds the full-width signs to the plain ones, the hidden
// characters go, and the whole run of signs and spaces at the start goes in one match.
export function budgetCat(v) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  return clean(String(v).normalize('NFKC').replace(/[\u00ad\u061c\u180e\u2060-\u2064\ufeff]/g, ''), BUDGET_CAT_MAX).replace(/^[\s=+\-@\u2212]+/, '').trim();
}
export function budgetYear(v) { const y = Number(v); return Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : 0; }
// Pure: the query of one year's invoices, or null. The year is the invoice date's, and the received day's only when
// there is no invoice date (a day wider on both sides for the Israel offset; budgetStatus keeps the exact year).
// PostgREST stops at 1000 rows without a word, so the limit is said and budgetStatus raises `cut` when it is reached.
export function budgetRead(year) {
  const y = budgetYear(year);
  if (!y) return null;
  return 'invoices?select=supplier,supplier_key,amount,currency,inv_date,received_at,chk'
    + '&or=(and(inv_date.gte.' + y + '-01-01,inv_date.lt.' + (y + 1) + '-01-01),and(inv_date.is.null,received_at.gte.' + (y - 1) + '-12-31,received_at.lt.' + (y + 1) + '-01-02))'
    + '&order=inv_date.asc.nullslast,id.asc&limit=' + BUDGET_MAX;
}
const ilYear = (ts) => { const d = new Date(ts); return isNaN(d) ? 0 : Number(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).slice(0, 4)); };
// Pure: the year a row belongs to (0 = no date at all).
export function budgetRowYear(r) {
  if (!r) return 0;
  const m = /^(\d{4})-\d{2}-\d{2}/.exec(String(r.inv_date || ''));
  if (m) return Number(m[1]);
  return r.received_at ? ilYear(r.received_at) : 0;
}
// Pure: the stored value (a JSON string or an object) -> { map: Map(supplier_key -> category), years: Map(year -> { total, cats: Map }) },
// or null when nothing usable is there. Maps, never plain objects: a supplier key such as "constructor" must not hit a prototype.
export function budgetCfg(raw) {
  let o = raw;
  if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch (e) { return null; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const ils = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1e9 ? Math.round(v * 100) : null);
  const map = new Map(), years = new Map();
  Object.keys(obj(o.map)).slice(0, 500).forEach((k) => { const key = budgetKey(k), c = budgetCat(o.map[k]); if (key && c && c !== BUDGET_NONE) map.set(key, c); });
  Object.keys(obj(o.years)).slice(0, 20).forEach((k) => {
    const y = budgetYear(k), v = obj(o.years[k]); if (!y) return;
    const cats = new Map();
    Object.keys(obj(v.categories)).slice(0, 100).forEach((c) => { const name = budgetCat(c), a = ils(v.categories[c]); if (name && a !== null) cats.set(name, a); });
    years.set(y, { total: ils(v.total), cats });
  });
  return map.size || years.size ? { map, years } : null;
}
const nis = (agorot) => Math.round(agorot) / 100;
const pctOf = (spent, budget) => (budget > 0 ? Math.round((spent / budget) * 100) : null);
// Pure. cfg: budgetCfg's result or the raw value (null = no budget yet: suppliers only). rows: invoices as read.
// Returns { year, count, cut, ils, chk: { count, ils }, no_amount, foreign, suppliers: [...], categories: [...] | null, budget | null }.
export function budgetStatus(cfg, rows, year) {
  const y = budgetYear(year);
  const all = Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object') : [];
  const c = cfg && cfg.map instanceof Map ? cfg : budgetCfg(cfg);
  const by = new Map();
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const tot = { count: 0, ils: 0, chk: 0, chkIls: 0, noAmt: 0, foreign: {}, chkForeign: {} };
  all.forEach((r) => {
    if (!y || budgetRowYear(r) !== y) return;
    const name = clean(r.supplier, 80), key = budgetKey(r.supplier_key) || budgetKey(name) || '?';
    let s = by.get(key);
    if (!s) { s = { supplier: name || '?', key, count: 0, ils: 0, chk: 0, chkIls: 0, noAmt: 0, foreign: {}, chkForeign: {} }; by.set(key, s); }
    if (s.supplier === '?' && name) s.supplier = name;
    const n = r.amount === null || r.amount === undefined || r.amount === '' || typeof r.amount === 'boolean' ? NaN : Number(r.amount);
    const has = isFinite(n) && n >= 0 && n <= 1e9, a = has ? Math.round(n * 100) : 0, isChk = r.chk === true;
    const cur = r.currency == null || r.currency === '' ? 'ILS' : (/^[A-Z]{3}$/.test(String(r.currency)) ? String(r.currency) : '?');
    [s, tot].forEach((t) => {
      t.count++;
      if (isChk) t.chk++;
      if (!has) { t.noAmt++; return; }
      if (cur === 'ILS') { if (isChk) t.chkIls += a; else t.ils += a; } else add(isChk ? t.chkForeign : t.foreign, cur, a);
    });
  });
  const money = (o) => { const out = {}; Object.keys(o).sort().forEach((k) => { out[k] = nis(o[k]); }); return out; };
  const list = Array.from(by.values()).sort((a, b) => b.ils - a.ils || b.count - a.count || (a.supplier < b.supplier ? -1 : 1));
  const suppliers = list.map((s) => {
    const o = { supplier: s.supplier, count: s.count, ils: nis(s.ils), no_amount: s.noAmt, chk: s.chk, chk_ils: nis(s.chkIls) };
    if (Object.keys(s.foreign).length) o.foreign = money(s.foreign);
    if (Object.keys(s.chkForeign).length) o.chk_foreign = money(s.chkForeign);
    if (c) o.category = c.map.get(s.key) || BUDGET_NONE;
    return o;
  });
  const out = { year: y, count: tot.count, cut: all.length >= BUDGET_MAX, ils: nis(tot.ils), chk: { count: tot.chk, ils: nis(tot.chkIls) }, no_amount: tot.noAmt, foreign: money(tot.foreign), chk_foreign: money(tot.chkForeign), suppliers, categories: null, budget: null };
  if (!c) return out;
  const yr = c.years.get(y) || { total: null, cats: new Map() };
  const cats = new Map();
  const cat = (name) => { let x = cats.get(name); if (!x) { x = { category: name, count: 0, ils: 0, chkIls: 0, suppliers: [] }; cats.set(name, x); } return x; };
  list.forEach((s) => { const x = cat(c.map.get(s.key) || BUDGET_NONE); x.count += s.count; x.ils += s.ils; x.chkIls += s.chkIls; x.suppliers.push(s.supplier); });
  yr.cats.forEach((v, name) => { cat(name); });
  out.categories = Array.from(cats.values()).sort((a, b) => (a.category === BUDGET_NONE) - (b.category === BUDGET_NONE) || b.ils - a.ils || (a.category < b.category ? -1 : 1)).map((x) => {
    const o = { category: x.category, count: x.count, ils: nis(x.ils), chk_ils: nis(x.chkIls), suppliers: x.suppliers };
    const b = yr.cats.has(x.category) ? yr.cats.get(x.category) : null;
    if (b !== null) { o.budget = nis(b); o.left = nis(b - x.ils); o.pct = pctOf(x.ils, b); }
    return o;
  });
  // the total is measured only against what was assigned to a category: the table also holds invoices that are not safety money
  const assigned = Array.from(cats.values()).filter((x) => x.category !== BUDGET_NONE).reduce((n, x) => n + x.ils, 0);
  const total = yr.total !== null ? yr.total : (yr.cats.size ? Array.from(yr.cats.values()).reduce((n, v) => n + v, 0) : null);
  out.assigned_ils = nis(assigned);
  if (total !== null) out.budget = { total: nis(total), spent: nis(assigned), left: nis(total - assigned), pct: pctOf(assigned, total) };
  return out;
}
const fmt = (n) => (Math.round(Number(n) || 0)).toLocaleString('en-US');
const kb = (s) => String(s || '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/[\u201c\u201d\u05f4]/g, '"').replace(/[\u2018\u2019\u05f3]/g, "'").replace(/\u2026/g, '...');
const curText = (o) => Object.keys(o || {}).map((k) => fmt(o[k]) + ' ' + (CUR_NAME[k] || k)).join(', ');
// Pure: the answer to "budget" as a short message. Keyboard characters only, at most BUDGET_TEXT_MAX.
export function budgetText(st, top = 10) {
  if (!st || !st.year) return '\u05dc\u05d0 \u05d4\u05ea\u05e7\u05d1\u05dc\u05d4 \u05e9\u05e0\u05d4 \u05ea\u05e7\u05d9\u05e0\u05d4.';
  const head = '\u05d4\u05d5\u05e6\u05d0\u05d5\u05ea \u05dc\u05e4\u05d9 \u05e1\u05e4\u05e7 ' + st.year;
  if (!st.count) return head + ': \u05d0\u05d9\u05df \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea \u05e8\u05e9\u05d5\u05de\u05d5\u05ea \u05dc\u05e9\u05e0\u05d4 \u05d4\u05d6\u05d5.';
  const lines = [head + ':', '- ' + st.count + ' \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea, ' + fmt(st.ils) + ' \u05e9"\u05d7 \u05d1\u05e9\u05d5\u05e8\u05d5\u05ea \u05e9\u05e0\u05d1\u05d3\u05e7\u05d5'];
  if (st.chk.count) lines.push('- \u05dc\u05d1\u05d3\u05d5\u05e7: ' + st.chk.count + ' \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea' + (st.chk.ils ? ', ' + fmt(st.chk.ils) + ' \u05e9"\u05d7 \u05e9\u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8\u05d5 \u05d1\u05e1\u05db\u05d5\u05dd' : ''));
  if (st.no_amount) lines.push('- \u05d1\u05dc\u05d9 \u05e1\u05db\u05d5\u05dd: ' + st.no_amount);
  const fo = curText(st.foreign), cfo = curText(st.chk_foreign);
  if (fo || cfo) lines.push('- \u05de\u05d8\u05d1\u05e2 \u05d6\u05e8 (\u05dc\u05d0 \u05d4\u05d5\u05de\u05e8, \u05dc\u05d0 \u05d1\u05e1\u05db\u05d5\u05dd): ' + [fo, cfo ? '\u05dc\u05d1\u05d3\u05d5\u05e7 ' + cfo : ''].filter(Boolean).join('; '));
  if (st.budget) lines.push('- \u05ea\u05e7\u05e6\u05d9\u05d1 ' + fmt(st.budget.total) + ' \u05e9"\u05d7, \u05e9\u05d5\u05d9\u05da ' + fmt(st.budget.spent) + (st.budget.pct === null ? '' : ' (' + st.budget.pct + '%)') + ', \u05e0\u05e9\u05d0\u05e8 ' + fmt(st.budget.left));
  if (st.categories) {
    lines.push('\u05dc\u05e4\u05d9 \u05e7\u05d8\u05d2\u05d5\u05e8\u05d9\u05d4:');
    st.categories.forEach((x) => lines.push('- ' + x.category + ': ' + fmt(x.ils) + ' \u05e9"\u05d7' + (x.budget !== undefined ? ' \u05de\u05ea\u05d5\u05da ' + fmt(x.budget) + (x.pct === null ? '' : ' (' + x.pct + '%)') : '') + (x.category === BUDGET_NONE ? ', ' + x.suppliers.length + ' \u05e1\u05e4\u05e7\u05d9\u05dd' : '')));
  } else lines.push('- \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05e7\u05d1\u05e2\u05d5 \u05ea\u05e7\u05e6\u05d9\u05d1 \u05d5\u05e7\u05d8\u05d2\u05d5\u05e8\u05d9\u05d5\u05ea: \u05d4\u05e1\u05db\u05d5\u05de\u05d9\u05dd \u05d4\u05dd \u05e9\u05dc \u05db\u05dc \u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea \u05e9\u05d4\u05d2\u05d9\u05e2\u05d5, \u05dc\u05d0 \u05e8\u05e7 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea');
  const sup = st.suppliers.slice(0, Math.max(0, top));
  const tail = [];
  if (sup.length) { tail.push('\u05d4\u05e1\u05e4\u05e7\u05d9\u05dd \u05d4\u05d2\u05d3\u05d5\u05dc\u05d9\u05dd:'); sup.forEach((s) => tail.push('- ' + s.supplier + ': ' + fmt(s.ils) + ' \u05e9"\u05d7, ' + s.count + ' \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea' + (s.chk ? ' (' + s.chk + ' \u05dc\u05d1\u05d3\u05d5\u05e7)' : ''))); }
  if (st.suppliers.length > sup.length) tail.push('\u05d5\u05e2\u05d5\u05d3 ' + (st.suppliers.length - sup.length) + ' \u05e1\u05e4\u05e7\u05d9\u05dd \u05d1\u05d2\u05d9\u05dc\u05d9\u05d5\u05df "\u05dc\u05e4\u05d9 \u05e1\u05e4\u05e7 ' + st.year + '" \u05d1\u05e1\u05e4\u05e8 \u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea.');
  if (st.cut) tail.unshift('\u05e9\u05d9\u05dd \u05dc\u05d1: \u05e0\u05e7\u05e8\u05d0\u05d5 \u05e8\u05e7 ' + BUDGET_MAX + ' \u05d4\u05e9\u05d5\u05e8\u05d5\u05ea \u05d4\u05e8\u05d0\u05e9\u05d5\u05e0\u05d5\u05ea, \u05d4\u05e1\u05db\u05d5\u05dd \u05d7\u05dc\u05e7\u05d9.');
  let text = kb(lines.concat(tail).join('\n'));
  while (text.length > BUDGET_TEXT_MAX && tail.length > 1) { tail.splice(tail.length - 2, 1); text = kb(lines.concat(tail).join('\n')); }
  return text.slice(0, BUDGET_TEXT_MAX);
}

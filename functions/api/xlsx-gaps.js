// Cloudflare Pages Function: the control board in Excel, rebuilt from the app every night (28/10/2026,
// Michael in the questionnaire: "\u05d1\u05e6\u05e2: \u05e2\u05d3\u05db\u05d5\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9 \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 (\u05de\u05d5\u05de\u05dc\u05e5)"; DECISIONS 28/10/2026 replaces 08/10).
//
// Until 28/10 this endpoint read "00_\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05de\u05e8\u05db\u05d6\u05d9 - \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4.xlsx" and listed what the Excel said and
// the app did not (the gap check of 08/10/2026). The board was last edited on 11/10, so it showed stale dates
// while the app was right (the full validity check of 28/10/2026). Now the app writes the board: three sheets from
// docs, equip_inspections and tasks, same name, same place. A row the app marks "\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9" is left out.
// Read only for people: a change in the Excel does not come back to the app.
//
// Written every night, so the days left are right. When the stored values changed since the last run (a hash in
// server_state.xlsx_gaps), the board in place first moves to 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea with the date in its
// name; otherwise the new one replaces it (OneDrive keeps its version history). Nothing is deleted.
// pg_cron calls it every night with the Vault secret (private.xlsx_gaps_tick, 03:05 UTC); the path and the state
// key kept their old names so the cron and the weekly mail line did not have to move.
//
// The invoice ledger (14/11/2026, stage 3 of DECISIONS 13/11/2026 "\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea", Michael: "\u05d1\u05e6\u05e2: \u05d2\u05dd \u05e7\u05d5\u05d1\u05e5 Excel
// \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4"): after the board, the same run reads the invoices table (one read with the service key; the table
// is closed to anon) and writes 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea/\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea.xlsx (from 15/11/2026), one sheet, replaced every night (OneDrive keeps the
// version history). It is also the backup of the table (backup-cron.js has no request budget left for it). A failed
// read or write never fails the board: it is kept in server_state.xlsx_gaps.invoices as { rows, ok, err }.
// From 25/12/2026 the book also has a sheet "by supplier" per year (ideas-lab 41 stage A, see supplierSheet below).
// Requests per run, worst case: 18 of Cloudflare's 50 (tests/harness/xlsx-gaps-test.mjs counts them).

import { jsonResp, GRAPH_TIMEOUT_MS as GRAPH_MS, tmo, secretOk } from '../_shared.js';
import { odConfigured, accessToken, stateGet, stateSet, putFile } from '../_onedrive.js';
import { buildXlsxBook, XLSX_TYPE } from '../_xlsx.js';
import { readAll } from './hazard-file.js';
import { ROOT } from './od-read.js';
import { BUDGET_KEY, budgetStatus, budgetKey, budgetCat, budgetCfg, budgetRowYear, BUDGET_NONE } from '../_budget.js';
import { readSheetRows, sheetNames } from '../_xlsxpatch.js';

export const STATE_KEY = 'xlsx_gaps';
export const BOARD_NAME = '00_\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05de\u05e8\u05db\u05d6\u05d9 - \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4.xlsx';
export const BOARD = ROOT + BOARD_NAME;
export const ARCHIVE = ROOT + '00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea';
// A row taken out of tracking on purpose (Michael, 08/10/2026).
export const OFF = /^\s*\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9/;
const DAY = 86400000;
const ymd = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).substring(0, 10) : null);
export const fdd = (v) => { const d = ymd(v); return d ? d.substring(8, 10) + '/' + d.substring(5, 7) + '/' + d.substring(0, 4) : ''; };
export const daysTo = (v, today) => { const d = ymd(v); return d ? Math.round((Date.parse(d) - Date.parse(today)) / DAY) : null; };
// Thresholds of the old board's legend: over 90 days fine, 31-90 near, up to 30 urgent, past expired.
export const BANDS = ['\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', '\u05d3\u05d7\u05d5\u05e3', '\u05e7\u05e8\u05d5\u05d1', '\u05ea\u05e7\u05d9\u05df', '\u05dc\u05dc\u05d0 \u05ea\u05d0\u05e8\u05d9\u05da'];
export function band(days) { return days === null ? 4 : days < 0 ? 0 : days <= 30 ? 1 : days <= 90 ? 2 : 3; }
// A link only to the two places files live (28/10/2026 security review: the label hides the host).
export const LINK_HOST = /^https:\/\/([a-z0-9-]+\.)*(sharepoint\.com|supabase\.co)\//i;
const link = (u) => (LINK_HOST.test(String(u || '')) ? { text: '\u05e4\u05ea\u05d7 \u05e7\u05d5\u05d1\u05e5', link: String(u) } : '');
const closed = (s) => s === '\u05d4\u05d5\u05e9\u05dc\u05dd' || s === '\u05d1\u05d5\u05d8\u05dc';
const cut = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().substring(0, n);

// The equipment domain: the responsibility area, else calibrations ("\u05d0\u05d7\u05e8") or inspections.
export function eqDomain(r) { return cut(r.resp_area, 40) || (r.inspection_type === '\u05d0\u05d7\u05e8' ? '\u05db\u05d9\u05d5\u05dc\u05d9\u05dd \u05d5\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea' : '\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05e6\u05d9\u05d5\u05d3'); }

// docs, eq, tasks: rows as read; today: YYYY-MM-DD (Israel). Returns { sheets, data, counts }. data is what the
// hash covers: the stored values only, not the days left or the band, which move every night (28/10/2026
// security review: with them in, every night counted as a change and was archived). Pure.
export function boardSheets(docs, eq, tasks, today, stamp) {
  const items = [];
  (docs || []).forEach((r) => { if (r && !OFF.test(String(r.s || ''))) items.push({ dom: cut(r.c, 40) || '\u05de\u05e1\u05de\u05db\u05d9\u05dd', n: cut(r.n, 120), e: ymd(r.e), who: cut(r.o, 60), url: r.file_url }); });
  (eq || []).forEach((r) => { if (r && !OFF.test(String(r.s || ''))) items.push({ dom: eqDomain(r), n: cut((r.code ? r.code + ' - ' : '') + (r.n || ''), 120), e: ymd(r.e), who: cut(r.vendor, 60), url: r.file_url }); });
  items.forEach((x) => { x.days = daysTo(x.e, today); x.b = band(x.days); });
  items.sort((a, b) => (a.days === null) - (b.days === null) || (a.days || 0) - (b.days || 0) || a.dom.localeCompare(b.dom) || a.n.localeCompare(b.n));

  const doms = {};
  items.forEach((x) => { const d = doms[x.dom] || (doms[x.dom] = [0, 0, 0, 0, 0]); d[x.b]++; });
  const names = Object.keys(doms).sort((a, b) => a.localeCompare(b));
  const tot = [0, 0, 0, 0, 0];
  const sum = [['\u05ea\u05d7\u05d5\u05dd', '\u05e1\u05d4"\u05db'].concat(BANDS)];
  names.forEach((n) => { const d = doms[n]; d.forEach((v, i) => { tot[i] += v; }); sum.push([n, d.reduce((a, b) => a + b, 0)].concat(d)); });
  sum.push(['\u05e1\u05d4"\u05db', items.length].concat(tot));

  const tk = (tasks || []).filter(Boolean).map((t) => ({ t, days: daysTo(t.due, today), done: closed(t.status) }));
  tk.sort((a, b) => a.done - b.done || (a.days === null) - (b.days === null) || (a.days || 0) - (b.days || 0) || String(a.t.title || '').localeCompare(String(b.t.title || '')));
  const open = tk.filter((x) => !x.done), late = open.filter((x) => x.days !== null && x.days < 0);

  sum.push([]);
  sum.push(['\u05de\u05e9\u05d9\u05de\u05d5\u05ea \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea: ' + open.length + ', \u05de\u05d4\u05df \u05d1\u05d0\u05d9\u05d7\u05d5\u05e8: ' + late.length + '. \u05d4\u05e4\u05d9\u05e8\u05d5\u05d8 \u05d1\u05d2\u05d9\u05dc\u05d9\u05d5\u05df "\u05de\u05e9\u05d9\u05de\u05d5\u05ea \u05d5\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9\u05dd".']);
  sum.push(['\u05de\u05e7\u05e8\u05d0: \u05ea\u05e7\u05d9\u05df = \u05de\u05e2\u05dc 90 \u05d9\u05d5\u05dd, \u05e7\u05e8\u05d5\u05d1 = 31-90 \u05d9\u05d5\u05dd, \u05d3\u05d7\u05d5\u05e3 = \u05e2\u05d3 30 \u05d9\u05d5\u05dd, \u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3 = \u05e2\u05d1\u05e8 \u05d4\u05ea\u05d0\u05e8\u05d9\u05da.']);
  sum.push(['\u05e7\u05d5\u05d1\u05e5 \u05dc\u05e7\u05e8\u05d9\u05d0\u05d4 \u05d1\u05dc\u05d1\u05d3: \u05e9\u05d9\u05e0\u05d5\u05d9 \u05db\u05d0\u05df \u05dc\u05d0 \u05d7\u05d5\u05d6\u05e8 \u05dc\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4. \u05de\u05e2\u05d3\u05db\u05e0\u05d9\u05dd \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4, \u05d5\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e0\u05d1\u05e0\u05d4 \u05de\u05d7\u05d3\u05e9 \u05d1\u05dc\u05d9\u05dc\u05d4.']);

  const sched = [['\u05ea\u05d7\u05d5\u05dd', '\u05e4\u05e8\u05d9\u05d8', '\u05ea\u05d0\u05e8\u05d9\u05da \u05ea\u05d5\u05e7\u05e3', '\u05d9\u05de\u05d9\u05dd', '\u05e1\u05d8\u05d8\u05d5\u05e1', '\u05e1\u05e4\u05e7 / \u05d2\u05d5\u05e8\u05dd', '\u05e7\u05d9\u05e9\u05d5\u05e8']];
  items.forEach((x) => sched.push([x.dom, x.n, fdd(x.e), x.days === null ? '' : x.days, BANDS[x.b], x.who, link(x.url)]));
  const tasksAoa = [['\u05de\u05e1"\u05d3', '\u05de\u05e9\u05d9\u05de\u05d4 / \u05dc\u05d9\u05e7\u05d5\u05d9', '\u05ea\u05d0\u05e8\u05d9\u05da \u05d9\u05e2\u05d3', '\u05d9\u05de\u05d9\u05dd', '\u05e1\u05d8\u05d8\u05d5\u05e1', '\u05d0\u05d7\u05e8\u05d0\u05d9', '\u05d4\u05e2\u05e8\u05d5\u05ea', '\u05ea\u05d0\u05e8\u05d9\u05da \u05e1\u05d2\u05d9\u05e8\u05d4']];
  tk.forEach((x) => tasksAoa.push([cut(x.t.ext_id || x.t.id, 30), cut(x.t.title, 200), fdd(x.t.due), x.done || x.days === null ? '' : x.days,
    cut(x.t.status, 30) + (!x.done && x.days !== null && x.days < 0 ? ' - \u05d1\u05d0\u05d9\u05d7\u05d5\u05e8' : ''), cut(x.t.assignee, 60), cut(x.t.notes, 300), fdd(x.t.closed_date)]));

  const data = { items: items.map((x) => [x.dom, x.n, x.e, x.who, x.url || '']), tasks: tk.map((x) => [x.t.ext_id || x.t.id, x.t.title, x.t.due, x.t.status, x.t.assignee, x.t.notes, x.t.closed_date]) };
  const head = sum.concat([[], ['\u05e2\u05d5\u05d3\u05db\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4: ' + stamp]]);
  return {
    data,
    counts: { items: items.length, expired: tot[0], urgent: tot[1], open: open.length, late: late.length },
    sheets: [
      { name: '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05e8\u05d0\u05e9\u05d9', aoa: head, widths: [70, 10, 10, 10, 10, 10, 12] },
      { name: '\u05dc\u05d5\u05d7 \u05d6\u05de\u05e0\u05d9\u05dd', aoa: sched, widths: [18, 60, 13, 8, 12, 26, 11] },
      { name: '\u05de\u05e9\u05d9\u05de\u05d5\u05ea \u05d5\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9\u05dd', aoa: tasksAoa, widths: [16, 60, 13, 8, 18, 18, 50, 13] },
    ],
  };
}

// The invoice ledger (stage 3, 14/11/2026), replaced every night. From 15/11/2026 in its own folder,
// 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea, beside the invoice PDFs by month (Michael in the questionnaire: "\u05d1\u05e6\u05e2: 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea (\u05de\u05d5\u05de\u05dc\u05e5)";
// DECISIONS 15/11/2026). The copy left in 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1 moves once to ARCHIVE with the date, never deleted.
export const INV_TOP = '00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea';
export const INV_DIR = ROOT + INV_TOP;
export const INV_NAME = '\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea.xlsx';
export const INV_OLD = ROOT + '00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/' + INV_NAME;
export const INV_READ = 'invoices?select=supplier,supplier_key,num,amount,currency,inv_date,received_at,forwarded_at,approved_at,has_report,report_ref,chk,note&order=received_at.asc.nullslast';
export const CUR = { ILS: '\u05e9"\u05d7', EUR: '\u05d0\u05d9\u05e8\u05d5', GBP: '\u05dc\u05d9\u05e9"\u05d8', USD: '\u05d3\u05d5\u05dc\u05e8' };
// A timestamp is shown as its day in Israel (03:00 UTC is already the next day there); a plain date as is.
export const fday = (v) => {
  const s = String(v || '');
  if (!/T|\d \d/.test(s)) return fdd(s);
  const d = new Date(s);
  return isNaN(d) ? '' : fdd(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }));
};
// rows: invoices as read; stamp: the build time as shown. Returns the one sheet. Pure.
export function invoiceSheets(rows, stamp) {
  const yes = '\u05db\u05df';
  const aoa = [['\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea - \u05e2\u05d5\u05d3\u05db\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4: ' + stamp],
    ['\u05e1\u05e4\u05e7', '\u05de\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea', '\u05e1\u05db\u05d5\u05dd', '\u05de\u05d8\u05d1\u05e2', '\u05ea\u05d0\u05e8\u05d9\u05da \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea', '\u05d4\u05ea\u05e7\u05d1\u05dc\u05d4', '\u05d4\u05d5\u05e2\u05d1\u05e8\u05d4 \u05dc\u05d0\u05d9\u05dc\u05e0\u05d4', '\u05d0\u05d5\u05e9\u05e8\u05d4', '\u05d9\u05e9 \u05ea\u05e1\u05e7\u05d9\u05e8/\u05d3\u05d5\u05d7', '\u05dc\u05d1\u05d3\u05d5\u05e7', '\u05d4\u05e2\u05e8\u05d4']];
  (rows || []).filter(Boolean).forEach((r) => {
    const amt = r.amount === null || r.amount === undefined || r.amount === '' ? '' : Number(r.amount);
    const rep = r.has_report === true ? yes + (r.report_ref ? ' - ' + cut(r.report_ref, 80) : '') : r.has_report === false ? '\u05dc\u05d0' : cut(r.report_ref, 80);
    aoa.push([cut(r.supplier, 80), cut(r.num, 40), isNaN(amt) ? '' : amt, CUR[r.currency] || cut(r.currency, 10) || CUR.ILS,
      fdd(r.inv_date), fday(r.received_at), fday(r.forwarded_at), fday(r.approved_at), rep, r.chk === true ? yes : '', cut(r.note, 300)]);
  });
  return [{ name: '\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea', aoa, widths: [30, 16, 12, 8, 13, 13, 15, 13, 22, 8, 50] }];
}
// The sheet "by supplier <year>" in the same book (25/12/2026, ideas-lab 41 stage A; Michael in the questionnaire: "do it:
// first a 2026 report by supplier" and "also a sheet in OneDrive"; DECISIONS 25/12/2026): a row per supplier of the year's
// invoices (the invoice date's year, else the received day's): how many, the ILS sum of the rows that are not "to
// check", how many have no amount, how many are "to check" and their ILS sum, another currency as written, and the
// column Michael fills: the category. The book is replaced every night, so what he typed in that column is read from
// the book in place first and written back (keptCats); with nothing typed there, what he typed for that supplier in the
// other year's sheet, and then the category of server_state safety_budget.
export const SUP_SHEET = (year) => '\u05dc\u05e4\u05d9 \u05e1\u05e4\u05e7 ' + year, SUP_CAT_COL = 7, SUP_MAX_ROWS = 3000, SUP_BOOK_MAX = 8000000, SUP_XML_MAX = 16000000;
// The title and the two headings keptCats knows the title row and the heading row by, wherever a sort left them.
const SUP_TITLE = '\u05d4\u05d5\u05e6\u05d0\u05d5\u05ea \u05dc\u05e4\u05d9 \u05e1\u05e4\u05e7 ', SUP_HEAD = '\u05e1\u05e4\u05e7', SUP_CAT_HEAD = '\u05e7\u05d8\u05d2\u05d5\u05e8\u05d9\u05d4';
// The years that get a sheet: this year, and last year while it has invoices (the 2026 report is what the 2027 budget is set from).
export function supplierYears(rows, year) { return (rows || []).some((r) => budgetRowYear(r) === year - 1) ? [year - 1, year] : [year]; }
// rows: invoices as read; cfg: the stored safety_budget (or null); kept: Map(supplier key -> the category typed in the sheet). Pure.
export function supplierSheet(rows, year, stamp, cfg, kept) {
  const c = budgetCfg(cfg), st = budgetStatus(c, rows, year);
  const money = (o) => Object.keys(o || {}).map((k) => o[k] + ' ' + (CUR[k] || k)).join(', ');
  const aoa = [[SUP_TITLE + year + ' - \u05e2\u05d5\u05d3\u05db\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4: ' + stamp + '. ' + st.count + ' \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea, ' + st.ils + ' \u05e9"\u05d7 \u05d1\u05dc\u05d9 \u05e9\u05d5\u05e8\u05d5\u05ea "\u05dc\u05d1\u05d3\u05d5\u05e7". \u05d1\u05e2\u05de\u05d5\u05d3\u05d4 "\u05e7\u05d8\u05d2\u05d5\u05e8\u05d9\u05d4" \u05db\u05d5\u05ea\u05d1\u05d9\u05dd \u05dc\u05d0\u05d9\u05d6\u05d4 \u05e1\u05e2\u05d9\u05e3 \u05d4\u05e1\u05e4\u05e7 \u05e9\u05d9\u05d9\u05da (\u05d0\u05d5 "\u05dc\u05d0 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea"); \u05de\u05d4 \u05e9\u05e0\u05db\u05ea\u05d1 \u05e0\u05e9\u05de\u05e8 \u05de\u05dc\u05d9\u05dc\u05d4 \u05dc\u05dc\u05d9\u05dc\u05d4'],
    [SUP_HEAD, '\u05de\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea', '\u05e1\u05db\u05d5\u05dd \u05e9"\u05d7', '\u05d1\u05dc\u05d9 \u05e1\u05db\u05d5\u05dd', '\u05dc\u05d1\u05d3\u05d5\u05e7', '\u05e9"\u05d7 \u05d1\u05e9\u05d5\u05e8\u05d5\u05ea \u05dc\u05d1\u05d3\u05d5\u05e7', '\u05de\u05d8\u05d1\u05e2 \u05d6\u05e8 (\u05dc\u05d0 \u05d4\u05d5\u05de\u05e8)', SUP_CAT_HEAD]];
  st.suppliers.forEach((s) => {
    const typed = kept && kept.get(budgetKey(s.supplier));
    aoa.push([cut(s.supplier, 80), s.count, s.ils, s.no_amount || '', s.chk || '', s.chk_ils || '', [money(s.foreign), s.chk_foreign ? '\u05dc\u05d1\u05d3\u05d5\u05e7: ' + money(s.chk_foreign) : ''].filter(Boolean).join('; '),
      typed || (s.category && s.category !== BUDGET_NONE ? s.category : '')]);
  });
  return { name: SUP_SHEET(year), aoa, widths: [30, 12, 14, 10, 8, 16, 20, 24], head: 2 };
}
// Pure: the rows read back from one "by supplier" sheet -> Map(supplier key -> category). Text a person typed: one short
// line, no control characters, no leading formula sign (budgetCat). Every row is read, from row 1: a sort in Excel
// moves a supplier to any row (review 25/12/2026: with the filter on row 1 the heading row moved too, a supplier landed
// in row 2 and its category was dropped). So the title row and the heading row are known by their text, not their place.
const isHeadRow = (x) => { const a = x && x.v && x.v[0], h = x && x.v && x.v[SUP_CAT_COL]; return typeof a === 'string' && a.trim() === SUP_HEAD && String(h == null ? '' : h).trim() === SUP_CAT_HEAD; };
export function keptCats(sheetRows) {
  const out = new Map();
  (sheetRows || []).forEach((x) => {
    const a = x && x.v && x.v[0], h = x && x.v && x.v[SUP_CAT_COL];
    if (isHeadRow(x) || (typeof a === 'string' && a.trim().startsWith(SUP_TITLE))) return;
    const k = budgetKey(a), c = budgetCat(h);
    if (k && c) out.set(k, c);
  });
  return out;
}
// The categories typed in the book in place, per year. No book yet (404), or a year whose sheet is not in the book yet =
// nothing kept. A book that is there and cannot be downloaded or opened throws: replacing it would lose what Michael typed,
// so that night the ledger is not written. Review 25/12/2026 (refuted in a run): an empty catch here took a book with a
// password, a cut download and an empty 200 for "no such sheet", and the book was replaced with no categories and ok:true.
async function readKept(token, years) {
  const out = new Map();
  const r = await fetch(G + enc(INV_DIR + '/' + INV_NAME) + ':/content', { headers: { Authorization: 'Bearer ' + token }, signal: tmo(GRAPH_MS) });
  if (r.status === 404) return out;
  out.exists = true; // a book is in place (with no book at all there is nothing to lose)
  if (!r.ok) throw new Error('the ledger in place could not be read (onedrive ' + r.status + '): not replaced, so the categories typed in it stay');
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > SUP_BOOK_MAX) throw new Error('the ledger in place is too big to read: not replaced');
  const read = new Map();
  try {
    const names = await sheetNames(bytes, SUP_XML_MAX);
    for (const y of years) {
      if (!names.includes(SUP_SHEET(y))) continue; // no such sheet yet
      read.set(y, await readSheetRows(bytes, { sheet: SUP_SHEET(y), minRow: 1, maxRow: SUP_MAX_ROWS, lastCol: SUP_CAT_COL, dateCols: [], maxText: SUP_XML_MAX }));
    }
  } catch (e) {
    throw new Error('the ledger in place could not be opened (' + String((e && e.message) || e).substring(0, 60) + '): not replaced, so the categories typed in it stay');
  }
  for (const [y, rows] of read) {
    // rows and no heading row where the app wrote it (A and H): a column was inserted or moved, so H is no longer the category
    if (rows.length && !rows.some(isHeadRow)) throw new Error('the sheet by supplier ' + y + ' in the ledger in place has no heading row in columns A and H (a column inserted or moved?): not replaced');
    out.set(y, keptCats(rows));
  }
  return out;
}
// Reads and writes the ledger. Never throws: returns { rows, ok, err } for the state.
// Two guards from the state of the last run, for a book that opens fine and still cannot give the categories back:
// years = the by-supplier sheets written then; one of them that is wanted tonight and is not in the book was renamed or
// deleted by a person, so the book is not replaced (a new year's sheet was never written, so the first of January passes).
// cats = how many categories were read back; above 0 then and 0 now = not replaced either (the count cannot tell a moved
// column from an emptied one, and a kept book loses nothing). Both are carried in the failed state, so the guards hold
// on the nights after. A state that cannot be read leaves them open (readKept still stops a book that cannot be opened).
export async function writeInvoices(env, token, stamp, now) {
  let rows = null, before = 0, wrote = [];
  try {
    if (!token) throw new Error('no OneDrive token');
    const list = await readAll(env, INV_READ);
    rows = list.length;
    const years = supplierYears(list, Number((now || new Date()).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).slice(0, 4)));
    const st = await stateGet(env, [BUDGET_KEY, STATE_KEY]).catch(() => ({}));
    try { const p = JSON.parse((st && st[STATE_KEY] && st[STATE_KEY].value) || '{}').invoices; before = Number(p.cats) || 0; wrote = Array.isArray(p.years) ? p.years.filter(Number.isInteger).slice(0, 4) : []; } catch (e) { before = 0; wrote = []; }
    const kept = await readKept(token, years);
    const gone = years.filter((y) => wrote.includes(y) && !kept.has(y));
    if (gone.length && kept.exists) throw new Error('the sheet by supplier ' + gone[0] + ' written on the last run is not in the ledger in place (renamed or deleted?): not replaced');
    const cats = Array.from(kept.values()).reduce((n, m) => n + m.size, 0);
    if (before > 0 && cats === 0 && kept.exists) throw new Error('the ledger in place had ' + before + ' typed categories and none can be read now (sheet renamed or columns moved?): not replaced');
    const cfg = st && st[BUDGET_KEY] ? st[BUDGET_KEY].value : null;
    // a supplier's category typed in one year's sheet also fills the other year's sheet where nothing was typed there
    const keptFor = (y) => new Map([...years.filter((x) => x !== y).flatMap((x) => [...(kept.get(x) || [])]), ...(kept.get(y) || [])]);
    const sheets = invoiceSheets(list, stamp).concat(years.slice().reverse().map((y) => supplierSheet(list, y, stamp, cfg, keptFor(y))));
    await putFile(token, INV_DIR, INV_NAME, buildXlsxBook(sheets), XLSX_TYPE);
    return { rows, ok: true, err: '', old: await retireOldLedger(token, now), cats, years };
  } catch (e) {
    return Object.assign({ rows, ok: false, err: String((e && e.message) || e).substring(0, 200) }, before > 0 ? { cats: before } : {}, wrote.length ? { years: wrote } : {});
  }
}

export async function hashOf(data) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(b)).map((x) => ('0' + x.toString(16)).slice(-2)).join('').substring(0, 32);
}
// "DD-MM-YYYY HH.MM" in Israel time, for the archived copy's name (no "/" in a file name).
export function stampName(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  return p.day + '-' + p.month + '-' + p.year + ' ' + p.hour + '.' + p.minute;
}

const G = 'https://graph.microsoft.com/v1.0/me/drive/root:/';
const enc = (p) => String(p).split('/').filter(Boolean).map(encodeURIComponent).join('/');

// Moves the board in place, if any, into ARCHIVE (made if missing) with the date in its name. Returns the new
// name, or null when there was no board. conflictBehavior=fail: a copy is never overwritten.
async function archiveBoard(token, now) {
  const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const cur = await fetch(G + enc(BOARD) + '?select=id,file,parentReference', { headers: h, signal: tmo(GRAPH_MS) });
  if (cur.status === 404) return null;
  if (!cur.ok) throw new Error('board ' + cur.status);
  const cj = await cur.json();
  if (!cj.file) throw new Error('board is not a file');
  let dir = await fetch(G + enc(ARCHIVE) + '?select=id,folder', { headers: h, signal: tmo(GRAPH_MS) });
  if (dir.status === 404) {
    const parts = ARCHIVE.split('/'), leaf = parts.pop();
    const par = await fetch(G + enc(parts.join('/')) + '?select=id', { headers: h, signal: tmo(GRAPH_MS) });
    if (!par.ok) throw new Error('archive parent ' + par.status);
    dir = await fetch('https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent((await par.json()).id) + '/children', {
      method: 'POST', headers: h, body: JSON.stringify({ name: leaf, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }), signal: tmo(GRAPH_MS) });
    if (!dir.ok) throw new Error('archive create ' + dir.status);
  } else if (!dir.ok) throw new Error('archive ' + dir.status);
  const dj = await dir.json();
  const name = BOARD_NAME.replace(/\.xlsx$/, '') + ' - ' + stampName(now) + '.xlsx';
  const mv = await fetch('https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent(cj.id) + '?@microsoft.graph.conflictBehavior=fail', {
    method: 'PATCH', headers: h, body: JSON.stringify({ parentReference: { id: dj.id }, name }), signal: tmo(GRAPH_MS) });
  if (!mv.ok) throw new Error('archive move ' + mv.status);
  return { name, id: cj.id, home: cj.parentReference && cj.parentReference.id };
}
// The ledger left in 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1 before 15/11/2026 moves to ARCHIVE with the date (fail, never over a file),
// only after the new one was written. One GET (404) on the nights after. Never throws: '' none, 'moved', or the error.
async function retireOldLedger(token, now) {
  try {
    const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const cur = await fetch(G + enc(INV_OLD) + '?select=id,file', { headers: h, signal: tmo(GRAPH_MS) });
    if (cur.status === 404) return '';
    if (!cur.ok) return 'old ' + cur.status;
    const cj = await cur.json();
    if (!cj.file) return 'old is not a file';
    const dir = await fetch(G + enc(ARCHIVE) + '?select=id,folder', { headers: h, signal: tmo(GRAPH_MS) });
    if (!dir.ok) return 'archive ' + dir.status;
    const name = INV_NAME.replace(/\.xlsx$/, '') + ' - ' + stampName(now || new Date()) + '.xlsx';
    const mv = await fetch('https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent(cj.id) + '?@microsoft.graph.conflictBehavior=fail', {
      method: 'PATCH', headers: h, body: JSON.stringify({ parentReference: { id: (await dir.json()).id }, name }), signal: tmo(GRAPH_MS) });
    return mv.ok ? 'moved' : 'old move ' + mv.status;
  } catch (e) { return String((e && e.message) || e).substring(0, 100); }
}
// retro 29/10/2026 (e): the board moved to the archive before the new one was written, so a write that failed left a
// day with no board in place. The archived copy goes back to its place and name (fail, never over a file).
async function unarchiveBoard(token, a) {
  if (!a || !a.id || !a.home) return false;
  const r = await fetch('https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent(a.id) + '?@microsoft.graph.conflictBehavior=fail', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ parentReference: { id: a.home }, name: BOARD_NAME }), signal: tmo(GRAPH_MS) }).catch(() => null);
  return !!(r && r.ok);
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, {});
  const want = env.TRUSTEE_NOTIFY_SECRET;
  if (!want || !(await secretOk(request.headers.get('x-notify-secret'), want))) return jsonResp({ error: 'forbidden' }, 403, {});
  if (!odConfigured(env) || !env.SUPABASE_SERVICE_ROLE_KEY) return jsonResp({ ok: false, error: 'server not configured' }, 200, {});
  const now = new Date(), at = now.toISOString();
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const save = (o) => stateSet(env, { [STATE_KEY]: JSON.stringify(Object.assign({ at, gaps: [] }, o)) }).catch(() => {});
  const stamp = fdd(today) + ' ' + stampName(now).split(' ')[1].replace('.', ':');
  let token = null;
  // The invoice ledger runs after the board, whatever the board did; its failure is only written in the state.
  const done = async (o) => { o.invoices = await writeInvoices(env, token, stamp, now); await save(o); return o; };
  try {
    const [docs, eq, tasks, st] = await Promise.all([
      readAll(env, 'docs?select=n,c,e,s,o,file_url'),
      readAll(env, 'equip_inspections?select=code,n,e,s,vendor,file_url,resp_area,inspection_type'),
      readAll(env, 'tasks?select=id,ext_id,title,due,status,assignee,notes,closed_date'),
      stateGet(env, [STATE_KEY]).catch(() => ({})),
    ]);
    const b = boardSheets(docs, eq, tasks, today, stamp);
    const hash = await hashOf(b.data);
    let prev = null; try { prev = JSON.parse((st && st[STATE_KEY] && st[STATE_KEY].value) || 'null'); } catch (e) { prev = null; }
    const same = !!(prev && prev.board && prev.board.hash === hash);
    token = (await accessToken(env)).token;
    const arc = same ? null : await archiveBoard(token, now);
    const archived = arc ? arc.name : null;
    const parts = BOARD.split('/'); parts.pop();
    try { await putFile(token, parts.join('/'), BOARD_NAME, buildXlsxBook(b.sheets), XLSX_TYPE); }
    catch (e) { const back = await unarchiveBoard(token, arc); e.message = String(e.message || e) + (arc ? (back ? '; the old board is back in place' : '; the old board stays in the archive') : ''); throw e; }
    const board = Object.assign({ hash, written: at, changed: !same, archived: archived || '' }, b.counts);
    const o = await done({ ok: true, error: '', board });
    return jsonResp({ ok: true, changed: !same, archived: !!archived, invoices: o.invoices.ok }, 200, {});
  } catch (e) {
    const why = String((e && e.message) || e).substring(0, 200);
    const o = await done({ ok: false, error: why });
    return jsonResp({ ok: false, error: why, invoices: o.invoices.ok }, 200, {});
  }
}

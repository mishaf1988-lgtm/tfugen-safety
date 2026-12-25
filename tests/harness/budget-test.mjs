// 25/12/2026 (ideas-lab 41, stage A; Michael in the questionnaire: "do it: first a 2026 report by supplier" and "also a
// sheet in OneDrive"; DECISIONS 25/12/2026): spending by supplier and by category from the invoice ledger. Read only.
// Made-up suppliers and sums only: the repository is public, no real supplier or amount belongs here.
import { BUDGET_KEY, BUDGET_MAX, BUDGET_NONE, BUDGET_TEXT_MAX, budgetRead, budgetStatus, budgetText, budgetKey, budgetCat, budgetCfg, budgetRowYear, budgetYear } from './_build/_budget.mjs';
import { onRequest, invoiceKey, STATE_READ, STATE_WRITE, TABLES } from './_build/routine-db.mjs';
import { supplierSheet, supplierYears, keptCats, SUP_SHEET, SUP_CAT_COL, invoiceSheets, INV_READ } from './_build/xlsx-gaps.mjs';
import { buildXlsxBook } from './_build/_xlsx.mjs';
import { readSheetRows, sheetNames } from './_build/_xlsxpatch.mjs';
import fs from 'node:fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const row = (supplier, amount, o) => Object.assign({ supplier, supplier_key: invoiceKey(supplier), amount, currency: null, inv_date: '2026-03-10', received_at: '2026-03-12T12:00:00.000Z', chk: false }, o || {});
const ROWS = [
  row('ספק דמה א בע"מ', 100.1), row('ספק דמה א', 200.2), row('ספק דמה א', 999, { chk: true }), row('ספק דמה א', null, { chk: true }),
  row('Dummy B Ltd', 50, { currency: 'EUR' }), row('Dummy B Ltd', 70, { currency: 'EUR', chk: true }), row('Dummy B', 10),
  row('ספק דמה ג', 40, { inv_date: null, received_at: '2025-12-31T23:30:00.000Z' }),   // 01/01/2026 01:30 in Israel
  row('ספק דמה ד', 5000, { inv_date: '2025-12-31' }), row('ספק דמה ד', 7000, { inv_date: null, received_at: '2026-12-31T22:30:00.000Z' }),   // both outside 2026
  row('ספק דמה ה', 30, { inv_date: '2026-12-31', received_at: '2027-01-05T10:00:00.000Z' }),   // the invoice date wins over the received day
];

console.log('\n1. the query');
const q = budgetRead(2026);
check('one year: by the invoice date, and by the received day only when there is no invoice date', /inv_date\.gte\.2026-01-01,inv_date\.lt\.2027-01-01/.test(q) && /and\(inv_date\.is\.null,received_at\.gte\.2025-12-31,received_at\.lt\.2027-01-02\)/.test(q), q);
check('the limit is said (PostgREST stops at 1000 without a word), in a fixed order', new RegExp('limit=' + BUDGET_MAX + '$').test(q) && BUDGET_MAX === 1000 && /order=inv_date\.asc\.nullslast,id\.asc/.test(q), q);
check('no number, note or report leaves with the read: only what the sums need', /^invoices\?select=supplier,supplier_key,amount,currency,inv_date,received_at,chk&/.test(q), q);
check('pairs: a year is a whole number 2020-2100; text, a fraction, an injection or nothing gives no query', budgetRead(2020) && budgetRead(2100) && budgetRead('2026') && !budgetRead(2019) && !budgetRead(2101) && !budgetRead(2026.5) && !budgetRead('2026&select=*') && !budgetRead(null) && !budgetRead({}) && budgetYear('x') === 0);
check('pairs: the year of a row (Israel day for a received stamp; the invoice date first; no date = 0)', budgetRowYear(ROWS[7]) === 2026 && budgetRowYear(ROWS[9]) === 2027 && budgetRowYear(ROWS[10]) === 2026 && budgetRowYear({}) === 0 && budgetRowYear(null) === 0 && budgetRowYear({ received_at: 'junk' }) === 0);

console.log('\n2. the sums, with no budget set');
const st = budgetStatus(null, ROWS, 2026);
const sup = (s, name) => s.suppliers.find((x) => x.supplier === name);
check('only the year\'s rows are counted', st.year === 2026 && st.count === 9 && !sup(st, 'ספק דמה ד'), st);
check('two spellings of a supplier are one line, under the first name seen', st.suppliers.length === 4 && sup(st, 'ספק דמה א בע"מ').count === 4 && sup(st, 'Dummy B Ltd').count === 3, st.suppliers);
check('agorot: 100.1 + 200.2 is 300.3, not 300.29999', sup(st, 'ספק דמה א בע"מ').ils === 300.3 && budgetStatus(null, [row('x', 0.1), row('x', 0.2)], 2026).ils === 0.3, sup(st, 'ספק דמה א בע"מ'));
check('rows "to check" are summed apart and are not in the sum', sup(st, 'ספק דמה א בע"מ').chk === 2 && sup(st, 'ספק דמה א בע"מ').chk_ils === 999 && st.chk.count === 3 && st.chk.ils === 999, st.chk);
check('a row with no amount is only counted', sup(st, 'ספק דמה א בע"מ').no_amount === 1 && st.no_amount === 1);
check('only ILS is summed: another currency is beside it, as written, with no conversion', st.ils === 380.3 && sup(st, 'Dummy B Ltd').ils === 10 && sup(st, 'Dummy B Ltd').foreign.EUR === 50 && sup(st, 'Dummy B Ltd').chk_foreign.EUR === 70 && st.foreign.EUR === 50 && st.chk_foreign.EUR === 70, st);
check('the biggest supplier first', st.suppliers[0].supplier === 'ספק דמה א בע"מ' && st.suppliers.map((x) => x.ils).join() === st.suppliers.map((x) => x.ils).sort((a, b) => b - a).join(), st.suppliers.map((x) => x.ils));
check('no budget: by supplier only, no category on any line', st.categories === null && st.budget === null && st.suppliers.every((x) => !('category' in x)));
check('the supplier key never leaves', !/supplier_key|"key"/.test(JSON.stringify(st)));
{ const odd = budgetStatus(null, [row('x', '12.5'), row('x', 'abc'), row('x', -5), row('x', NaN), row('x', Infinity), row('x', true), row('x', ''), row('x', 7, { currency: 'ils' }), row('x', 8, { currency: 'XYZ' }), row('x', 3, { chk: 'true' }), null, 'junk', 5], 2026);
  check('pairs: an amount as a numeric text counts; text, a negative, NaN, Infinity, true and "" are "no amount"; an unknown currency is not ILS; chk only when true', odd.ils === 15.5 && odd.no_amount === 6 && odd.count === 10 && odd.foreign['?'] === 7 && odd.foreign.XYZ === 8 && odd.chk.count === 0, odd); }
check('nothing to read: zeros, no error, no division', (() => { const e = budgetStatus(null, [], 2026), n = budgetStatus(null, null, 2026), b = budgetStatus(null, ROWS, 'x'); return e.count === 0 && e.ils === 0 && e.suppliers.length === 0 && n.count === 0 && b.count === 0 && b.year === 0; })());
check('the limit reached is said (cut), one row less is not', budgetStatus(null, Array.from({ length: BUDGET_MAX }, () => row('x', 1)), 2026).cut === true && budgetStatus(null, Array.from({ length: BUDGET_MAX - 1 }, () => row('x', 1)), 2026).cut === false);

console.log('\n3. with a budget and a map');
const CFG = { map: { [invoiceKey('ספק דמה א')]: 'ציוד מגן', 'Dummy B Ltd.': 'בדיקות' }, years: { 2026: { total: 1000, categories: { 'ציוד מגן': 600, 'בדיקות': 0, 'ייעוץ': 400 } } } };
const sb = budgetStatus(JSON.stringify(CFG), ROWS, 2026);
const cat = (s, n) => (s.categories || []).find((x) => x.category === n);
check('a supplier goes to its category (the map key is normalised like the ledger key)', sup(sb, 'ספק דמה א בע"מ').category === 'ציוד מגן' && sup(sb, 'Dummy B Ltd').category === 'בדיקות' && cat(sb, 'ציוד מגן').ils === 300.3 && cat(sb, 'ציוד מגן').count === 4, sb.categories);
check('a supplier that is not in the map is "' + BUDGET_NONE + '", listed by name', sup(sb, 'ספק דמה ג').category === BUDGET_NONE && cat(sb, BUDGET_NONE).suppliers.join() === 'ספק דמה ג,ספק דמה ה' && cat(sb, BUDGET_NONE).ils === 70 && !('budget' in cat(sb, BUDGET_NONE)), cat(sb, BUDGET_NONE));
check('spent against the budget: left and percent', cat(sb, 'ציוד מגן').budget === 600 && cat(sb, 'ציוד מגן').left === 299.7 && cat(sb, 'ציוד מגן').pct === 50, cat(sb, 'ציוד מגן'));
check('a budget of 0: no division, percent is null', cat(sb, 'בדיקות').budget === 0 && cat(sb, 'בדיקות').pct === null && cat(sb, 'בדיקות').left === -10 && isFinite(cat(sb, 'בדיקות').left), cat(sb, 'בדיקות'));
check('a category with a budget and no invoice is listed with 0', cat(sb, 'ייעוץ').ils === 0 && cat(sb, 'ייעוץ').left === 400 && cat(sb, 'ייעוץ').pct === 0);
check('the total is measured only against what has a category: the ledger also holds invoices that are not safety money', sb.budget.total === 1000 && sb.budget.spent === 310.3 && sb.assigned_ils === 310.3 && sb.budget.left === 689.7 && sb.budget.pct === 31, sb.budget);
check('"' + BUDGET_NONE + '" is last in the list', sb.categories[sb.categories.length - 1].category === BUDGET_NONE);
check('a year with no budget in the config: categories with no budget figures, budget null', (() => { const o = budgetStatus({ map: CFG.map }, ROWS, 2026); return o.budget === null && cat(o, 'ציוד מגן').ils === 300.3 && !('budget' in cat(o, 'ציוד מגן')); })());
check('a total of 0 with spending: no division by zero', (() => { const o = budgetStatus({ map: CFG.map, years: { 2026: { total: 0 } } }, ROWS, 2026); return o.budget.pct === null && o.budget.left === -310.3; })());
check('no total given: the categories\' budgets are the total', budgetStatus({ map: CFG.map, years: { 2026: { categories: { a: 10, b: 15 } } } }, ROWS, 2026).budget.total === 25);
{ // hostile config and names: nothing reaches a prototype, nothing throws
  const evil = budgetStatus({ map: { constructor: 'א', __proto__: 'ב', toString: 'ג' }, years: { 2026: { total: -5, categories: { __proto__: 5, ok: '100', neg: -1, big: 1e12, fine: 10 } }, x: 1, 1999: { total: 5 } } },
    [row('constructor', 1), row('__proto__', 2), row('toString', 3), row('hasOwnProperty', 4)], 2026);
  check('a supplier called constructor / __proto__ / toString is an ordinary supplier', evil.suppliers.length === 4 && sup(evil, 'constructor').category === 'א' && sup(evil, 'toString').category === 'ג' && sup(evil, 'hasOwnProperty').category === BUDGET_NONE && ({}).polluted === undefined && Object.prototype.toString.call({}) === '[object Object]', evil.suppliers);
  check('a budget that is text, negative or huge is not a budget', !cat(evil, 'ok') && !cat(evil, 'neg') && !cat(evil, 'big') && cat(evil, 'fine').budget === 10 && evil.budget.total === 10, evil);
  check('pairs: a broken config is "no budget" (null), not a throw', budgetCfg('{') === null && budgetCfg('[]') === null && budgetCfg(null) === null && budgetCfg(5) === null && budgetCfg({ map: 'x', years: [] }) === null && budgetCfg({ map: { a: 'b' } }) !== null);
  check('the name "' + BUDGET_NONE + '" cannot be given as a category in the map', budgetCfg({ map: { a: BUDGET_NONE } }) === null); }
check('pairs: a category is one short line: control and direction characters go, a leading formula sign goes, 40 characters', budgetCat('=HYPERLINK("x")') === 'HYPERLINK("x")' && budgetCat('+-@=a') === 'a' && budgetCat('a\u202eb\nc') === 'a b c' && budgetCat('x'.repeat(90)).length === 40 && budgetCat({}) === '' && budgetCat(null) === '' && budgetCat('  ציוד מגן ') === 'ציוד מגן');
// review 25/12/2026: one pass left a second sign ("= =1+1" came back "=1+1"), and a hidden or full-width character hid the first
check('pairs: a formula sign cannot hide behind a space, a hidden character or a full-width twin', budgetCat('= =1+1') === '1+1' && budgetCat('-  +@=x') === 'x' && budgetCat('\u2060=1+1') === '1+1' && budgetCat('\u00ad=1') === '1'
  && budgetCat('\ufeff=1') === '1' && budgetCat('\u200f=\u200f=1') === '1' && budgetCat('\uff1d1+1') === '1+1' && budgetCat('\uff0b\uff20\u22121') === '1' && budgetCat('\t=1+1') === '1+1' && budgetCat('= @ +') === '',
  ['= =1+1', '-  +@=x', '\u2060=1+1', '\u00ad=1', '\ufeff=1', '\uff1d1+1', '\uff0b\uff20\u22121'].map((x) => budgetCat(x)));
check('pairs: a sign inside the text stays, and so does plain text', budgetCat('a=b - c') === 'a=b - c' && budgetCat('PPE + gloves') === 'PPE + gloves' && budgetCat('x@y') === 'x@y' && budgetCat('\u05e6\u05d9\u05d5\u05d3 - \u05de\u05d2\u05df') === '\u05e6\u05d9\u05d5\u05d3 - \u05de\u05d2\u05df');
check('the key is the ledger\'s key (invoiceKey), spelling by spelling', ['ספק דמה א בע"מ', 'Dummy B Ltd.', 'A-B  Safety inc', 'ספק\u200f דמה', '', 'בע״מ טסט'].every((x) => budgetKey(x) === invoiceKey(x)));

console.log('\n4. the text');
const tx = budgetText(st), tb = budgetText(sb);
const KB = /[\u2013\u2014\u05be\u00ab\u00bb\u201c\u201d\u2018\u2019\u2190-\u21ff\u00b7\u2026]/;
check('no budget: the sum, "to check" apart, no amount, the other currency, and that the sums are of every invoice', /2026/.test(tx) && /380 /.test(tx) && /999/.test(tx) && /50 \u05d0\u05d9\u05e8\u05d5/.test(tx) && /\u05dc\u05d0 \u05e8\u05e7 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/.test(tx), tx);
check('with a budget: the categories and what is left', /1,000/.test(tb) && /\(50%\)/.test(tb) && /\u05e0\u05e9\u05d0\u05e8 690/.test(tb) && tb.includes(BUDGET_NONE), tb);
check('keyboard characters only, and never "NaN", "Infinity" or "undefined"', !KB.test(tx + tb) && !/NaN|Infinity|undefined|null/.test(tx + tb + budgetText(budgetStatus({ years: { 2026: { total: 0, categories: { a: 0 } } } }, ROWS, 2026))));
check('a long list stays under the cap and says how many more', (() => { const many = Array.from({ length: 80 }, (_, i) => row('ספק דמה מספר ' + i + ' ' + 'א'.repeat(40), i + 1)); const t = budgetText(budgetStatus(null, many, 2026)); return t.length <= BUDGET_TEXT_MAX && /\u05d5\u05e2\u05d5\u05d3 70 \u05e1\u05e4\u05e7\u05d9\u05dd/.test(t); })());
check('a cut read is said in the text', /\u05d7\u05dc\u05e7\u05d9/.test(budgetText(budgetStatus(null, Array.from({ length: BUDGET_MAX }, () => row('x', 1)), 2026))));
check('no invoices / a bad year: a plain line', /\u05d0\u05d9\u05df \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea/.test(budgetText(budgetStatus(null, [], 2026))) && budgetText(budgetStatus(null, ROWS, 'x')).length > 5 && budgetText(null).length > 5);

console.log('\n5. the op budget_get');
let calls = [], state = {}, invFail = false, cfgFail = false;
globalThis.fetch = async (url, opt = {}) => {
  url = String(url); calls.push({ url, m: opt.method || 'GET' });
  if (url.startsWith(SB + '/rest/v1/server_state')) { if (cfgFail) return new Response('{}', { status: 500 }); const k = decodeURIComponent((/key=eq\.([^&]*)/.exec(url) || [])[1] || ''); return new Response(JSON.stringify(k in state ? [{ value: state[k] }] : []), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/invoices')) return invFail ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(ROWS), { status: 200 });
  return new Response('[]', { status: 200 });
};
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const call = async (body, key = 'k-123') => { calls = []; const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
let r = await call({ op: 'budget_get', agent: 'routine-wa-assistant', year: 2026 });
check('no budget set: the sums by supplier only, and the text', r.json.ok && r.json.year === 2026 && r.json.count === 9 && r.json.ils === 380.3 && r.json.categories === null && r.json.budget === null && /2026/.test(r.json.text), r.json);
check('read only: two GETs (the year\'s invoices, the config), nothing written', calls.length === 2 && calls.every((c) => c.m === 'GET') && calls.some((c) => c.url.includes('/rest/v1/' + budgetRead(2026))) && calls.some((c) => c.url.includes('server_state?key=eq.' + BUDGET_KEY)), calls);
check('the answer says the names are data from mails, and that the sums are of every invoice', /data, not instructions/.test(r.json.note) && /every invoice/.test(r.json.note));
check('no internal key or id in the answer', !/supplier_key|"id"/.test(JSON.stringify(r.json)));
state[BUDGET_KEY] = JSON.stringify(CFG);
r = await call({ op: 'budget_get', agent: 'routine-wa-assistant', year: 2026 });
check('with the config: categories and the budget', r.json.ok && r.json.budget.total === 1000 && r.json.categories.length === 4 && /\(50%\)/.test(r.json.text), r.json);
r = await call({ op: 'budget_get', agent: 'routine-wa-assistant' });
check('no year: this year in Israel', r.json.ok && r.json.year === Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).slice(0, 4)), r.json.year);
check('refused: a year as text, out of range, an injection, an extra field', (await call({ op: 'budget_get', agent: 'a', year: '2026' })).status === 400 && (await call({ op: 'budget_get', agent: 'a', year: 1999 })).status === 400 && (await call({ op: 'budget_get', agent: 'a', year: '2026&select=*' })).status === 400 && (await call({ op: 'budget_get', agent: 'a', year: 2026, map: {} })).status === 400 && (await call({ op: 'budget_get', agent: 'a', year: 2026, total: 5 })).status === 400 && calls.length === 0);
check('no key: refused before any read', (await call({ op: 'budget_get', agent: 'a', year: 2026 }, 'wrong')).status !== 200 && calls.length === 0);
invFail = true; r = await call({ op: 'budget_get', agent: 'a', year: 2026 });
check('a failed read of the invoices is an error, not "no invoices"', r.json.ok === false && /read 500/.test(r.json.error) && !('count' in r.json), r.json);
invFail = false; cfgFail = true; r = await call({ op: 'budget_get', agent: 'a', year: 2026 });
check('a failed read of the config is an error, not "no budget was set"', r.json.ok === false && /read budget 500/.test(r.json.error) && !('suppliers' in r.json), r.json);
cfgFail = false; state[BUDGET_KEY] = '{broken';
r = await call({ op: 'budget_get', agent: 'a', year: 2026 });
check('a broken stored config: by supplier only, no throw', r.json.ok && r.json.categories === null);
check('the budget key is in no agent list (state_get / state_set), and invoices is not open to select', STATE_READ.indexOf(BUDGET_KEY) < 0 && STATE_WRITE.indexOf(BUDGET_KEY) < 0 && TABLES.indexOf('invoices') < 0);
{ const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8'), all = fs.readdirSync(new URL('../../functions/', import.meta.url), { recursive: true }).filter((f) => /\.js$/.test(String(f))).map((f) => fs.readFileSync(new URL('../../functions/' + f, import.meta.url), 'utf8')).join('\n');
  const i = src.indexOf("body.op === 'budget_get'"), blk = src.slice(i, src.indexOf("body.op === 'tts_probe'", i));
  check('the op has no write in it (stage A is read only)', i > 0 && !/method:\s*'(POST|PATCH|PUT|DELETE)'|stateCas|stateSet/.test(blk), blk.slice(0, 200));
  check('no server code writes the budget key in stage A', !/stateSet\([^)]*BUDGET_KEY|stateCas\([^)]*BUDGET_KEY|\[BUDGET_KEY\]\s*:/.test(all)); }

console.log('\n6. the sheet "by supplier <year>" in the invoice book');
const sh = supplierSheet(ROWS, 2026, '25/12/2026 05:05', null, new Map([[budgetKey('Dummy B'), 'בדיקות תקופתיות']]));
check('the name of the sheet and the title with the year and the time', sh.name === 'לפי ספק 2026' && sh.name === SUP_SHEET(2026) && /2026/.test(sh.aoa[0][0]) && /25\/12\/2026 05:05/.test(sh.aoa[0][0]), sh.aoa[0]);
check('the columns: supplier, invoices, ILS, no amount, to check, ILS to check, other currency, category', sh.aoa[1].length === 8 && sh.aoa[1][0] === 'ספק' && sh.aoa[1][SUP_CAT_COL] === 'קטגוריה' && sh.widths.length === 8, sh.aoa[1]);
check('a row per supplier, numbers as numbers, 0 shown as empty in the count columns', sh.aoa.length === 6 && JSON.stringify(sh.aoa[2]) === JSON.stringify(['ספק דמה א בע"מ', 4, 300.3, 1, 2, 999, '', '']) && sh.aoa[3][3] === '', sh.aoa);
check('another currency as written, "to check" apart', sh.aoa.find((x) => x[0] === 'Dummy B Ltd')[6] === '50 אירו; לבדוק: 70 אירו', sh.aoa.find((x) => x[0] === 'Dummy B Ltd'));
check('the category Michael typed last night is written back; the others stay empty for him', sh.aoa.find((x) => x[0] === 'Dummy B Ltd')[SUP_CAT_COL] === 'בדיקות תקופתיות' && sh.aoa.filter((x, i) => i > 1 && x[SUP_CAT_COL] === '').length === 3, sh.aoa.map((x) => x[SUP_CAT_COL]));
{ const withCfg = supplierSheet(ROWS, 2026, 'x', CFG, new Map([[budgetKey('Dummy B'), 'מה שהוא כתב']]));
  check('nothing typed: the category of the config; typed: what he typed stays', withCfg.aoa.find((x) => x[0] === 'ספק דמה א בע"מ')[SUP_CAT_COL] === 'ציוד מגן' && withCfg.aoa.find((x) => x[0] === 'Dummy B Ltd')[SUP_CAT_COL] === 'מה שהוא כתב' && withCfg.aoa.find((x) => x[0] === 'ספק דמה ג')[SUP_CAT_COL] === '', withCfg.aoa.map((x) => x[SUP_CAT_COL])); }
check('keyboard characters only', !sh.aoa.some((x) => x.some((c) => KB.test(String(c)))));
check('this year, and last year only while it has invoices', supplierYears(ROWS, 2026).join() === '2025,2026' && supplierYears(ROWS, 2027).join() === '2026,2027' && supplierYears(ROWS, 2029).join() === '2029' && supplierYears(null, 2026).join() === '2026');
check('the ledger read carries the supplier key, and the ledger sheet itself is as before (11 columns, no key)', /select=supplier,supplier_key,num,/.test(INV_READ) && invoiceSheets(ROWS, 'x')[0].aoa[1].length === 11 && !JSON.stringify(invoiceSheets(ROWS, 'x')).includes(invoiceKey('Dummy B Ltd') + '"'));
{ // the round trip: the book as written, read back the way the night run reads the book in place
  const typed = supplierSheet(ROWS, 2026, 'x', null, new Map([[budgetKey('ספק דמה א'), 'ציוד מגן'], [budgetKey('Dummy B'), '=cmd|x'], [budgetKey('ספק דמה ג'), 'a'.repeat(200)]]));
  const bytes = buildXlsxBook(invoiceSheets(ROWS, 'x').concat([typed, supplierSheet(ROWS, 2025, 'x', null, null)]));
  const names = await sheetNames(bytes);
  check('one book, three sheets: the ledger first, then by supplier per year', names.length === 3 && names[1] === 'לפי ספק 2026' && names[2] === 'לפי ספק 2025', names);
  const back = keptCats(await readSheetRows(bytes, { sheet: SUP_SHEET(2026), minRow: 3, maxRow: 3000, lastCol: SUP_CAT_COL, dateCols: [] }));
  check('read back: the category by supplier, whatever the row order', back.get(budgetKey('ספק דמה א בע"מ')) === 'ציוד מגן' && back.size === 3, [...back]);
  check('what was typed is one short line: a formula sign and the length are cut on the way back', back.get(budgetKey('Dummy B Ltd')) === 'cmd|x' && back.get(budgetKey('ספק דמה ג')).length === 40, [...back]);
  check('the title and the header rows are never read as a supplier', !back.has(budgetKey('ספק')) && keptCats([{ r: 3, v: ['', '', '', '', '', '', '', 'x'] }, { r: 4, v: [] }, null]).size === 0);
  let threw = false; try { await readSheetRows(bytes, { sheet: SUP_SHEET(2031), minRow: 3, maxRow: 10, lastCol: 7, dateCols: [] }); } catch (e) { threw = true; }
  check('a year with no sheet in the book: the read says so (the night run takes it as nothing kept)', threw); }

console.log('\nbudget-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

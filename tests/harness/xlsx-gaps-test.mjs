// /api/xlsx-gaps since 28/10/2026 (Michael in the questionnaire: "\u05d1\u05e6\u05e2: \u05e2\u05d3\u05db\u05d5\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9 \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 (\u05de\u05d5\u05de\u05dc\u05e5)"): the Excel
// control board is rebuilt from docs, equip_inspections and tasks every night, the board in place moves to
// 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/_\u05d2\u05e8\u05e1\u05d0\u05d5\u05ea \u05e7\u05d5\u05d3\u05de\u05d5\u05ea first, and nothing is written when the data did not change. The weekly mail line.
// The rows below are made up; the real board is never copied into the public repo.
import { onRequest, boardSheets, band, eqDomain, fdd, fday, invoiceSheets, STATE_KEY, BOARD, ARCHIVE, INV_DIR, INV_NAME, INV_OLD, INV_TOP, supplierSheet, keptCats, SUP_SHEET, SUP_CAT_COL } from './_build/xlsx-gaps.mjs';
import { buildXlsxBook } from './_build/_xlsx.mjs';
import { readSheetRows, sheetNames, readZip, entryText, writeZip } from './_build/_xlsxpatch.mjs';
import { xlsxGapsLine, invLine } from './_build/weekly-digest.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const DAY = 86400000;
const DOCS = [
  { n: '\u05d4\u05d9\u05ea\u05e8 \u05e8\u05e2\u05dc\u05d9\u05dd', c: '\u05e8\u05d9\u05e9\u05d5\u05d9 \u05d5\u05d4\u05d9\u05ea\u05e8\u05d9\u05dd', e: '2026-10-20', s: '\u05d1\u05ea\u05d5\u05e7\u05e3', o: '\u05de\u05e9\u05e8\u05d3 \u05d4\u05e1\u05d1\u05d9\u05d1\u05d4', file_url: 'https://x.sharepoint.com/a.pdf' },
  { n: '\u05d8\u05d5\u05e4\u05e1 7', c: '\u05d8\u05e4\u05e1\u05d9\u05dd', e: '2027-12-01', s: '\u05d1\u05ea\u05d5\u05e7\u05e3', file_url: 'od:F1|a.pdf' },
  { n: '\u05d9\u05e9\u05df', c: '\u05d8\u05e4\u05e1\u05d9\u05dd', e: '2020-01-01', s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9 - \u05d4\u05d5\u05e6\u05d0' },
];
const EQ = [
  { code: 'FL-1', n: '\u05de\u05dc\u05d2\u05d6\u05d4', e: '2026-11-10', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', vendor: "\u05d2'\u05d5\u05e8\u05d2' \u05e4\u05e8\u05d9\u05d3", resp_area: null, inspection_type: '\u05de\u05dc\u05d2\u05d6\u05d4' },
  { code: 'CAL-1', n: '\u05db\u05d9\u05d5\u05dc', e: '2027-01-15', s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9', resp_area: null, inspection_type: '\u05d0\u05d7\u05e8' },
  { code: 'NH3', n: '\u05e6\u05e0\u05e8\u05ea', e: null, s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9', resp_area: '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4', inspection_type: '\u05d0\u05d7\u05e8' },
];
const TK = [
  { id: 't1', ext_id: 'xl1008-t3', title: '\u05dc\u05d9\u05e7\u05d5\u05d9 \u05ea\u05e8\u05de\u05d5\u05d2\u05e8\u05e4\u05d9', due: '2026-09-30', status: '\u05e4\u05ea\u05d5\u05d7', assignee: '\u05d0\u05d7\u05d6\u05e7\u05d4' },
  { id: 't2', ext_id: 'xl1008-t2', title: '\u05db\u05d9\u05d5\u05dc \u05e9\u05e4\u05db\u05d9\u05dd', due: null, status: '\u05d4\u05d5\u05e9\u05dc\u05dd', closed_date: '2026-09-09' },
  { id: 't3', title: '\u05ea\u05db\u05e0\u05d9\u05ea \u05d0\u05e9', due: '2026-12-31', status: '\u05d1\u05d4\u05ea\u05e7\u05d3\u05de\u05d5\u05ea' },
];
// The invoice ledger (stage 3, 14/11/2026): made-up rows.
const INV = [
  { supplier: '\u05e1\u05e4\u05e7 \u05d0', num: '1001', amount: 1234.5, currency: 'ILS', inv_date: '2026-11-02', received_at: '2026-11-03T22:30:00+00:00', forwarded_at: '2026-11-05T08:00:00+00:00', approved_at: null, has_report: true, report_ref: 'R-7', chk: false, note: null },
  { supplier: '\u05e1\u05e4\u05e7 \u05d1', num: 'EU-9', amount: 800, currency: 'EUR', inv_date: null, received_at: '2026-11-10T09:00:00+00:00', forwarded_at: null, approved_at: null, has_report: false, report_ref: null, chk: true, note: '\u05e1\u05db\u05d5\u05dd \u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd' },
  { supplier: '\u05e1\u05e4\u05e7 \u05d2', num: '7', amount: null, currency: 'GBP', inv_date: '2026-11-11', received_at: null, forwarded_at: null, approved_at: null, has_report: null, report_ref: null, chk: false, note: null },
];

(async () => {
  console.log('1. the sheets');
  check('bands: past = expired, up to 30 urgent, 31-90 near, more fine, no date', band(-1) === 0 && band(0) === 1 && band(30) === 1 && band(31) === 2 && band(90) === 2 && band(91) === 3 && band(null) === 4);
  check('equipment domain: area, else calibrations for "\u05d0\u05d7\u05e8", else inspections', eqDomain(EQ[2]) === '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4' && eqDomain(EQ[1]) === '\u05db\u05d9\u05d5\u05dc\u05d9\u05dd \u05d5\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea' && eqDomain(EQ[0]) === '\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05e6\u05d9\u05d5\u05d3');
  check('dates DD/MM/YYYY, empty for none', fdd('2027-01-15') === '15/01/2027' && fdd(null) === '' && fdd('x') === '');
  const b = boardSheets(DOCS, EQ, TK, '2026-10-28', '28/10/2026 13:00');
  const [sum, sched, tasks] = b.sheets.map((x) => x.aoa);
  check('three sheets with the old names', b.sheets.map((x) => x.name).join('|') === '\u05dc\u05d5\u05d7 \u05d1\u05e7\u05e8\u05d4 \u05e8\u05d0\u05e9\u05d9|\u05dc\u05d5\u05d7 \u05d6\u05de\u05e0\u05d9\u05dd|\u05de\u05e9\u05d9\u05de\u05d5\u05ea \u05d5\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9\u05dd');
  check('"\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9" is left out: 5 items', sched.length === 6 && !sched.some((r) => r[1] === '\u05d9\u05e9\u05df') && b.counts.items === 5, sched);
  check('the schedule: most urgent first, no date last', sched[1][1] === '\u05d4\u05d9\u05ea\u05e8 \u05e8\u05e2\u05dc\u05d9\u05dd' && sched[1][3] === -8 && sched[1][4] === '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3' && sched[2][1] === 'FL-1 - \u05de\u05dc\u05d2\u05d6\u05d4' && sched[2][4] === '\u05d3\u05d7\u05d5\u05e3' && sched[5][4] === '\u05dc\u05dc\u05d0 \u05ea\u05d0\u05e8\u05d9\u05da', sched);
  check('a link only for an https file, the date as DD/MM/YYYY', sched[1][6].link === 'https://x.sharepoint.com/a.pdf' && sched[1][2] === '20/10/2026' && sched.find((r) => r[1] === '\u05d8\u05d5\u05e4\u05e1 7')[6] === '', sched);
  const tot = sum.find((r) => r[0] === '\u05e1\u05d4"\u05db');
  check('the summary: a row per domain and a total by band', tot && tot[1] === 5 && tot[2] === 1 && tot[3] === 1 && sum.some((r) => r[0] === '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4' && r[6] === 1), sum);
  check('the summary says it is read only, and when it was built', sum.some((r) => /\u05dc\u05e7\u05e8\u05d9\u05d0\u05d4 \u05d1\u05dc\u05d1\u05d3/.test(r[0] || '')) && /28\/10\/2026 13:00/.test(sum[sum.length - 1][0]));
  check('tasks: open first, late marked, closed last with its date', tasks[1][1] === '\u05dc\u05d9\u05e7\u05d5\u05d9 \u05ea\u05e8\u05de\u05d5\u05d2\u05e8\u05e4\u05d9' && /\u05d1\u05d0\u05d9\u05d7\u05d5\u05e8/.test(tasks[1][4]) && tasks[1][3] === -28 && tasks[3][1] === '\u05db\u05d9\u05d5\u05dc \u05e9\u05e4\u05db\u05d9\u05dd' && tasks[3][7] === '09/09/2026' && tasks[3][3] === '', tasks);
  check('open and late counted', b.counts.open === 2 && b.counts.late === 1);
  const b2 = boardSheets(DOCS, EQ, TK, '2026-10-28', '28/10/2026 23:59');
  check('the hashed data leaves out the time it was built', JSON.stringify(b2.data) === JSON.stringify(b.data));
  const b3 = boardSheets(DOCS, EQ, TK, '2026-11-15', '15/11/2026 03:05');
  check('...and the days left, which move every night (security review 28/10/2026)', JSON.stringify(b3.data) === JSON.stringify(b.data) && b3.sheets[1].aoa[1][3] !== b.sheets[1].aoa[1][3]);
  const b4 = boardSheets([Object.assign({}, DOCS[0], { e: '2027-10-20' })].concat(DOCS.slice(1)), EQ, TK, '2026-10-28', 'x');
  check('a new expiry date changes it', JSON.stringify(b4.data) !== JSON.stringify(b.data));
  const b5 = boardSheets([Object.assign({}, DOCS[0], { file_url: 'https://evil.example/a.pdf' })], [], [], '2026-10-28', 'x');
  check('a link only to SharePoint or Supabase', b5.sheets[1].aoa[1][6] === '');

  console.log('\n2. the endpoint');
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs', TRUSTEE_NOTIFY_SECRET: 'nsec' };
  function world(o) {
    const w = { state: Object.assign({}, o.state || {}), calls: [], n: 0, puts: {}, raw: {}, reads: [] };
    globalThis.fetch = async (url, init) => {
      const u = String(url), mth = (init && init.method) || 'GET', d = decodeURIComponent(u);
      w.n++;
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'a@b', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'offline_access User.Read Files.ReadWrite Mail.Send' }]);
      if (u.startsWith(SB + '/rest/v1/server_state')) {
        if (mth !== 'GET') { JSON.parse(init.body).forEach((x) => { w.state[x.key] = x.value; }); return new Response(null, { status: 201 }); }
        return json(Object.keys(w.state).map((k) => ({ key: k, value: w.state[k], updated_at: '2026-10-28T00:00:00Z' })));
      }
      if (u.startsWith(SB + '/rest/v1/docs')) return json(DOCS);
      if (u.startsWith(SB + '/rest/v1/equip_inspections')) return json(EQ);
      if (u.startsWith(SB + '/rest/v1/tasks')) return json(TK);
      if (u.startsWith(SB + '/rest/v1/invoices')) { w.reads.push({ d, key: init && init.headers && init.headers.apikey }); return o.invReadFail ? json({ message: 'x' }, 500) : json(o.inv || INV); }
      if (u.startsWith('https://graph.microsoft.com/')) {
        w.calls.push(mth + ' ' + d);
        if (mth === 'GET' && d.includes(BOARD + '?')) return o.noBoard ? json({}, 404) : json({ id: 'B1', file: {}, parentReference: { id: 'H1' } });
        if (mth === 'GET' && d.includes(INV_DIR + '/' + INV_NAME + ':/content')) return o.bookFail ? json({ error: 'x' }, 503) : o.book ? new Response(o.book, { status: 200 }) : json({}, 404);
        if (mth === 'GET' && d.includes(INV_OLD + '?')) return o.oldInv ? json({ id: 'L1', file: {} }) : json({}, 404);
        if (mth === 'GET' && d.includes(ARCHIVE + '?')) return o.noArchive ? json({}, 404) : json({ id: 'A1', folder: {} });
        if (mth === 'GET') return json({ id: 'P1' });
        if (mth === 'POST') return json({ id: 'A2', folder: {} }, 201);
        if (mth === 'PATCH' && o.oldMoveFail && d.includes('/items/L1')) return json({ error: 'locked' }, 423);
        if (mth === 'PATCH') return o.moveFail ? json({ error: 'locked' }, 423) : json({ id: 'B1' });
        if (mth === 'PUT') { w.puts[d.split('?')[0]] = new TextDecoder().decode(init.body); w.raw[d.split('?')[0]] = init.body; }
        if (mth === 'PUT' && d.includes(INV_NAME)) return o.invPutFail ? json({ error: { code: 'locked' } }, 423) : json({ webUrl: 'https://w', size: 9 }, 201);
        if (mth === 'PUT') return o.putFail ? json({ error: { code: 'x' } }, 500) : json({ webUrl: 'https://w', size: 9 }, 201);
      }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  const req = (h) => new Request('https://x/api/xlsx-gaps', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}), body: '{}' });
  const S = { 'x-notify-secret': 'nsec' };
  let w = world({});
  let res = await onRequest({ request: req(), env: ENV });
  check('no secret: 403, nothing touched', res.status === 403 && !w.calls.length);
  res = await onRequest({ request: req(S), env: ENV });
  let s = JSON.parse(w.state[STATE_KEY] || '{}');
  const move = w.calls.find((c) => c.startsWith('PATCH')), put = w.calls.find((c) => c.startsWith('PUT'));
  check('first run: the old board moves to the archive with the date, never overwritten', !!move && /conflictBehavior=fail/.test(move) && w.calls.indexOf(move) < w.calls.indexOf(put), w.calls);
  check('then the new board is written in the same place and name', !!put && put.includes(BOARD + ':/content'), w.calls);
  check('state: ok, written, a hash, the counts', s.ok === true && s.board && s.board.changed === true && s.board.hash && s.board.items === 5 && /^00_.*\d{2}-\d{2}-\d{4} \d{2}\.\d{2}\.xlsx$/.test(s.board.archived), s);
  const st1 = w.state[STATE_KEY];
  w = world({ state: { [STATE_KEY]: st1 } });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('same data the next night: nothing archived, the board rewritten in place (days left move)', !w.calls.some((c) => c.startsWith('PATCH')) && w.calls.some((c) => c.startsWith('PUT')) && s.ok === true && s.board.changed === false && s.board.archived === '', { calls: w.calls, s });
  w = world({ noBoard: true, noArchive: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('no board in place: nothing moved, the board is written', !w.calls.some((c) => c.startsWith('PATCH')) && w.calls.some((c) => c.startsWith('PUT')) && s.ok && s.board.archived === '', w.calls);
  w = world({ moveFail: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('the move fails: no new board over the old one, ok false with the reason', !w.calls.some((c) => c.startsWith('PUT') && c.includes(BOARD)) && s.ok === false && /archive move 423/.test(s.error), s);
  // retro 29/10/2026 (e): the new board fails to write after the old one was archived: the old one goes back
  w = world({ putFail: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  { const pm = w.calls.filter((c) => c.startsWith('PATCH'));
    check('the write fails after the archive move: the old board moves back to its place (a second move, never over a file), ok false says so',
      pm.length === 2 && /conflictBehavior=fail/.test(pm[1]) && s.ok === false && /old board is back in place/.test(s.error), { calls: w.calls, s }); }
  w = world({ noArchive: true });
  await onRequest({ request: req(S), env: ENV });
  check('no archive folder: made once, then the move', w.calls.some((c) => c.startsWith('POST')) && w.calls.some((c) => c.startsWith('PATCH')), w.calls);

  console.log('\n3. the invoice ledger (stage 3, 14/11/2026)');
  const inv = invoiceSheets(INV, '14/11/2026 05:05')[0].aoa;
  check('first row: the title with "\u05e2\u05d5\u05d3\u05db\u05df" and the date', /\u05e2\u05d5\u05d3\u05db\u05df/.test(inv[0][0]) && /14\/11\/2026 05:05/.test(inv[0][0]), inv[0]);
  check('the headers in order', inv[1].join('|') === '\u05e1\u05e4\u05e7|\u05de\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea|\u05e1\u05db\u05d5\u05dd|\u05de\u05d8\u05d1\u05e2|\u05ea\u05d0\u05e8\u05d9\u05da \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea|\u05d4\u05ea\u05e7\u05d1\u05dc\u05d4|\u05d4\u05d5\u05e2\u05d1\u05e8\u05d4 \u05dc\u05d0\u05d9\u05dc\u05e0\u05d4|\u05d0\u05d5\u05e9\u05e8\u05d4|\u05d9\u05e9 \u05ea\u05e1\u05e7\u05d9\u05e8/\u05d3\u05d5\u05d7|\u05dc\u05d1\u05d3\u05d5\u05e7|\u05d4\u05e2\u05e8\u05d4', inv[1]);
  check('a row per invoice, the amount a number', inv.length === 5 && inv[2][0] === '\u05e1\u05e4\u05e7 \u05d0' && inv[2][2] === 1234.5 && inv[4][2] === '', inv);
  check('pairs: timestamps take the Israel day (2026-11-04T22:30:00Z, 2026-11-04 23:15:00+00, 2026-11-04T10:00:00.000Z); plain dates and junk stay as written (2026-11-04, 2026-02-29 not shifted, empty/null)',
    fday('2026-11-04T22:30:00Z') === '05/11/2026' && fday('2026-11-04 23:15:00+00') === '05/11/2026' && fday('2026-11-04T10:00:00.000Z') === '04/11/2026'
    && fday('2026-11-04') === '04/11/2026' && fday('2026-03-31') === '31/03/2026' && fday('') === '' && fday(undefined) === '' && fday('garbage') === '');
  check('dates DD/MM/YYYY; a timestamp as its day in Israel (22:30 UTC = the next day)', inv[2][4] === '02/11/2026' && inv[2][5] === '04/11/2026' && inv[2][6] === '05/11/2026' && inv[2][7] === '' && fday('2026-11-11') === '11/11/2026' && fday(null) === '', inv[2]);
  check('currency in Hebrew: ILS, EUR, GBP', inv[2][3] === '\u05e9"\u05d7' && inv[3][3] === '\u05d0\u05d9\u05e8\u05d5' && inv[4][3] === '\u05dc\u05d9\u05e9"\u05d8' && invoiceSheets([{ currency: 'USD' }], 'x')[0].aoa[2][3] === '\u05d3\u05d5\u05dc\u05e8', inv.map((r) => r[3]));
  check('to check: "\u05db\u05df" or empty; the report yes with its ref, no, or empty', inv[3][9] === '\u05db\u05df' && inv[2][9] === '' && inv[2][8] === '\u05db\u05df - R-7' && inv[3][8] === '\u05dc\u05d0' && inv[4][8] === '' && inv[3][10] === '\u05e1\u05db\u05d5\u05dd \u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd', inv);
  const KB = /[\u2013\u2014\u05be\u00ab\u00bb\u201c\u201d\u2018\u2019\u2190-\u21ff\u00b7\u2026]/;
  check('keyboard characters only (people-text)', !inv.some((r) => r.some((c) => KB.test(String(c)))));
  w = world({});
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  const invPut = Object.keys(w.puts).find((k) => k.includes(INV_NAME));
  check('the ledger is written after the board, in 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea, replaced (no conflict fail)', !!invPut && invPut.includes(INV_DIR + '/' + INV_NAME + ':/content')
    && !w.calls.find((c) => c.startsWith('PUT') && c.includes(INV_NAME)).includes('conflictBehavior') && w.calls.findIndex((c) => c.includes(INV_NAME)) > w.calls.findIndex((c) => c.startsWith('PUT') && c.includes(BOARD)), w.calls);
  check('its own folder 00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea under the safety folder (DECISIONS 15/11/2026)', INV_TOP === '00_\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea' && INV_DIR.endsWith('\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/' + INV_TOP) && INV_OLD.includes('00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/'));
  check('no old copy: one GET, nothing moved, old ""', s.invoices.old === '' && w.calls.filter((c) => c.includes(INV_OLD)).length === 1 && !w.calls.some((c) => c.startsWith('PATCH') && c.includes('/items/L1')), s.invoices);
  { const w2 = world({ oldInv: true });
    await onRequest({ request: req(S), env: ENV });
    const s2 = JSON.parse(w2.state[STATE_KEY] || '{}');
    const iPut = w2.calls.findIndex((c) => c.startsWith('PUT') && c.includes(INV_NAME)), iMv = w2.calls.findIndex((c) => c.startsWith('PATCH') && c.includes('/items/L1'));
    check('the old copy in 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1 moves to the archive after the new one is written, never over a file, nothing deleted',
      iPut >= 0 && iMv > iPut && /conflictBehavior=fail/.test(w2.calls[iMv]) && s2.invoices.ok === true && s2.invoices.old === 'moved' && !w2.calls.some((c) => c.startsWith('DELETE')), { calls: w2.calls, inv: s2.invoices }); }
  { const w3 = world({ oldInv: true, oldMoveFail: true });
    await onRequest({ request: req(S), env: ENV });
    const s3 = JSON.parse(w3.state[STATE_KEY] || '{}');
    check('the old move fails: the ledger still ok, the reason in old', s3.invoices.ok === true && /old move 423/.test(s3.invoices.old), s3.invoices); }
  { const w4 = world({ oldInv: true, invPutFail: true });
    await onRequest({ request: req(S), env: ENV });
    check('the new ledger fails: the old copy is not moved', !w4.calls.some((c) => c.startsWith('PATCH') && c.includes('/items/L1')), w4.calls); }
  check('one read of invoices, with the service key, ordered by received', w.reads.length === 1 && w.reads[0].key === 'srv' && /order=received_at\.asc\.nullslast/.test(w.reads[0].d), w.reads);
  check('the file holds the headers, a date, a currency and the marked row', invPut && ['\u05d4\u05d5\u05e2\u05d1\u05e8\u05d4 \u05dc\u05d0\u05d9\u05dc\u05e0\u05d4', '04/11/2026', '\u05d0\u05d9\u05e8\u05d5', 'EU-9'].every((x) => w.puts[invPut].includes(x)) && /rightToLeft="1"/.test(w.puts[invPut]));
  check('state: invoices { rows, ok, err }, the board ok', s.ok === true && s.invoices && s.invoices.rows === 3 && s.invoices.ok === true && s.invoices.err === '', s);
  check('requests in budget: well under Cloudflare\'s 50', w.n > 0 && w.n <= 20, w.n);
  w = world({ noArchive: true });
  await onRequest({ request: req(S), env: ENV });
  check('the archive folder made, no book in place yet: 17 requests at most (the worst path, 18, is counted in 3b)', w.n <= 17, w.n);
  w = world({ invReadFail: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('invoices read fails: the board still written and ok, the ledger not written, ok false with the reason', s.ok === true && s.board && s.board.items === 5 && Object.keys(w.puts).some((k) => k.includes(BOARD)) && !Object.keys(w.puts).some((k) => k.includes(INV_NAME))
    && s.invoices.ok === false && /read invoices failed \(500\)/.test(s.invoices.err) && s.invoices.rows === null, s);
  w = world({ invPutFail: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('ledger write fails: the board ok, invoices ok false with the reason, nothing deleted', s.ok === true && s.invoices.ok === false && s.invoices.rows === 3 && /onedrive 423/.test(s.invoices.err) && !w.calls.some((c) => c.startsWith('DELETE')), s);
  w = world({ putFail: true });
  await onRequest({ request: req(S), env: ENV });
  s = JSON.parse(w.state[STATE_KEY] || '{}');
  check('the board fails: the ledger is still written (it is the backup)', s.ok === false && s.invoices && s.invoices.ok === true, s);

  // 25/12/2026 (ideas-lab 41, stage A): the sheet "by supplier <year>" in the same book, and the category Michael typed in
  // the book in place is read first and written back. Made-up suppliers; the years follow the clock so the test does not age.
  console.log('\n3b. the sheet by supplier, and the typed categories kept from night to night');
  { const Y = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).slice(0, 4));
    const inv = [{ supplier: 'Dummy A Ltd', supplier_key: 'dummya', num: '1', amount: 100, currency: null, inv_date: Y + '-02-01', chk: false }, { supplier: 'Dummy A', supplier_key: 'dummya', num: '2', amount: 50.5, currency: null, inv_date: Y + '-03-01', chk: false },
      { supplier: 'Dummy B', supplier_key: 'dummyb', num: '3', amount: null, currency: null, inv_date: Y + '-03-02', chk: true }, { supplier: 'Dummy C', supplier_key: 'dummyc', num: '4', amount: 7, currency: null, inv_date: (Y - 1) + '-06-01', chk: false },
      { supplier: 'Dummy A', supplier_key: 'dummya', num: '5', amount: 3, currency: null, inv_date: (Y - 1) + '-07-01', chk: false }];
    const bookOf = async (wd) => wd.raw[Object.keys(wd.raw).find((k) => k.includes(INV_NAME))];
    const cats = async (bytes, y) => Object.fromEntries((await readSheetRows(bytes, { sheet: SUP_SHEET(y), minRow: 3, maxRow: 100, lastCol: SUP_CAT_COL, dateCols: [] })).map((x) => [x.v[0], x.v[SUP_CAT_COL] || '']));
    let wb = world({ inv });
    await onRequest({ request: req(S), env: ENV });
    let sb = JSON.parse(wb.state[STATE_KEY] || '{}'), bytes = await bookOf(wb);
    check('first night (no book in place): the ledger sheet, then this year and last year by supplier', sb.invoices.ok === true && sb.invoices.cats === 0 && JSON.stringify(sb.invoices.years) === JSON.stringify([Y - 1, Y]) && (await sheetNames(bytes)).join('|') === ['\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea', SUP_SHEET(Y), SUP_SHEET(Y - 1)].join('|'), { inv: sb.invoices, names: await sheetNames(bytes) });
    const rowsY = await readSheetRows(bytes, { sheet: SUP_SHEET(Y), minRow: 3, maxRow: 100, lastCol: SUP_CAT_COL, dateCols: [] });
    check('a row per supplier with its sum, the category column empty', rowsY.length === 2 && rowsY[0].v[0] === 'Dummy A Ltd' && rowsY[0].v[1] === 2 && rowsY[0].v[2] === 150.5 && rowsY[0].v[SUP_CAT_COL] === undefined && rowsY[1].v[3] === 1 && rowsY[1].v[4] === 1, rowsY);
    check('the book is read before it is replaced', wb.calls.findIndex((c) => c.startsWith('GET') && c.includes(INV_NAME + ':/content')) >= 0 && wb.calls.findIndex((c) => c.startsWith('GET') && c.includes(INV_NAME + ':/content')) < wb.calls.findIndex((c) => c.startsWith('PUT') && c.includes(INV_NAME)), wb.calls);
    // Michael types two categories (one with a formula sign) and a new supplier arrives the next day
    const typed = buildXlsxBook(invoiceSheets(inv, 'x').concat([supplierSheet(inv, Y, 'x', null, new Map([['dummya', '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df'], ['dummyb', '=1+1']])), supplierSheet(inv, Y - 1, 'x', null, new Map([['dummyc', '\u05d9\u05d9\u05e2\u05d5\u05e5']]))]));
    const inv2 = inv.concat([{ supplier: 'Dummy D', supplier_key: 'dummyd', num: '9', amount: 900, currency: null, inv_date: Y + '-04-01', chk: false }]);
    wb = world({ inv: inv2, book: typed });
    await onRequest({ request: req(S), env: ENV });
    sb = JSON.parse(wb.state[STATE_KEY] || '{}'); bytes = await bookOf(wb);
    const c1 = await cats(bytes, Y), c0 = await cats(bytes, Y - 1);
    check('the next night: what he typed is written back per supplier and per year, the new supplier is empty', sb.invoices.ok === true && sb.invoices.cats === 3 && c1['Dummy A Ltd'] === '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df' && c1['Dummy D'] === '' && c0['Dummy C'] === '\u05d9\u05d9\u05e2\u05d5\u05e5', { c1, c0, inv: sb.invoices });
    check('a typed formula comes back as plain text with no leading sign', c1['Dummy B'] === '1+1', c1);
    check('a category typed in one year\'s sheet fills the same supplier in the other year\'s sheet where nothing was typed', c0['Dummy A'] === '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df' && c1['Dummy D'] === '', { c0, c1 });
    check('the config category shows only where nothing was typed', await (async () => { const w5 = world({ inv: inv2, book: typed, state: { safety_budget: JSON.stringify({ map: { dummya: 'X', dummyd: '\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea' } }) } }); await onRequest({ request: req(S), env: ENV }); const c = await cats(await bookOf(w5), Y); return c['Dummy A Ltd'] === '\u05e6\u05d9\u05d5\u05d3 \u05de\u05d2\u05df' && c['Dummy D'] === '\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea'; })());
    wb = world({ inv: inv2, bookFail: true });
    await onRequest({ request: req(S), env: ENV });
    sb = JSON.parse(wb.state[STATE_KEY] || '{}');
    check('the book in place cannot be downloaded: it is NOT replaced (his categories stay), the reason is kept, the board is fine', sb.ok === true && sb.invoices.ok === false && /could not be read \(onedrive 503\)/.test(sb.invoices.err) && !Object.keys(wb.puts).some((k) => k.includes(INV_NAME)) && Object.keys(wb.puts).some((k) => k.includes(BOARD)), sb);
    wb = world({ inv: inv2, book: new TextEncoder().encode('not a zip at all') });
    await onRequest({ request: req(S), env: ENV });
    sb = JSON.parse(wb.state[STATE_KEY] || '{}');
    // review 25/12/2026 (refuted in a run): a book in place that cannot be read was replaced with no categories and ok:true.
    // Whatever stops the read stops the replace that night; only a year whose sheet is not in the book yet is skipped.
    const notReplaced = async (label, book, extra) => {
      const wx = world(Object.assign({ inv: inv2, book }, extra || {}));
      await onRequest({ request: req(S), env: ENV });
      const sx = JSON.parse(wx.state[STATE_KEY] || '{}');
      check(label + ': the book is NOT replaced, ok false with the reason, the board is fine', sx.ok === true && sx.invoices.ok === false && /not replaced/.test(sx.invoices.err) && !Object.keys(wx.puts).some((k) => k.includes(INV_NAME)) && Object.keys(wx.puts).some((k) => k.includes(BOARD)), sx.invoices);
      return sx;
    };
    await notReplaced('a book in place that is not a workbook', new TextEncoder().encode('not a zip at all'));
    await notReplaced('a book with a password to open (a CFB container, not a zip)', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].concat(new Array(3000).fill(7))));
    await notReplaced('a download cut in the middle', typed.slice(0, 2000));
    await notReplaced('an empty 200', new Uint8Array(0));
    { const en = readZip(typed), t = en.find((e) => e.name.endsWith('sheet2.xml'));
      t.text = (await entryText(t)).replace('</sheetData>', '</sheetData>' + ' '.repeat(40e6));
      const wbE = en.find((e) => e.name === 'xl/workbook.xml'); wbE.text = await entryText(wbE); // rewritten, so it is deflated like a book Excel saved
      const bomb = await writeZip(en);
      const sx = await notReplaced('a small book whose sheet inflates to 40MB', bomb);
      check('the inflate stops at the cap (the file itself is under 1MB)', bomb.length < 1e6 && /larger than/.test(sx.invoices.err), { size: bomb.length, err: sx.invoices.err });
      let capped = ''; try { await readSheetRows(bomb, { sheet: SUP_SHEET(Y), minRow: 1, maxRow: 9, lastCol: 7, dateCols: [], maxText: 1e6 }); } catch (e) { capped = String(e.message); }
      let names = ''; try { await sheetNames(bomb, 100); } catch (e) { names = String(e.message); }
      check('readSheetRows and sheetNames take a cap; with no cap they read as before (the other callers)', /larger than 1000000/.test(capped) && /larger than 100 /.test(names) && (await sheetNames(typed)).length === 3 && (await readSheetRows(typed, { sheet: SUP_SHEET(Y), minRow: 1, maxRow: 9, lastCol: 7, dateCols: [] })).length === 4, { capped, names }); }
    const oneSheet = (mod) => { const sh = supplierSheet(inv, Y, 'x', null, new Map([['dummya', 'PPE'], ['dummyb', 'Tests']])); if (mod) mod(sh); return buildXlsxBook(invoiceSheets(inv, 'x').concat([sh])); };
    const nightOf = async (book, state) => { const wx = world({ inv, book, state }); await onRequest({ request: req(S), env: ENV }); const out = await bookOf(wx); return { inv: JSON.parse(wx.state[STATE_KEY] || '{}').invoices, cats: out ? await cats(out, Y) : null, out }; };
    const prevState = { [STATE_KEY]: JSON.stringify({ invoices: { rows: 5, ok: true, err: '', cats: 2 } }) };
    let n = await nightOf(oneSheet(), prevState);
    check('control: one by-supplier sheet with two categories comes back whole', n.inv.ok === true && n.inv.cats === 2 && n.cats['Dummy A Ltd'] === 'PPE' && n.cats['Dummy B'] === 'Tests', n);
    const sr = await notReplaced('the sheet was renamed, and last night had categories', oneSheet((sh) => { sh.name = 'mine'; }), { state: prevState });
    check('the count of last night is carried in the failed state, so the night after is guarded too', sr.invoices.cats === 2, sr.invoices);
    await notReplaced('a column was inserted before A (nothing readable where the categories were)', oneSheet((sh) => { sh.aoa = sh.aoa.map((r) => [''].concat(r)); }), { state: prevState });
    // the same two on the very day he first typed (last night's count was still 0, so the count cannot see it)
    const sd = await notReplaced('the sheet renamed on the first day (the last run wrote it, its count was 0)', oneSheet((sh) => { sh.name = 'mine'; }), { state: { [STATE_KEY]: JSON.stringify({ invoices: { rows: 5, ok: true, err: '', cats: 0, years: [Y] } }) } });
    check('the reason names the sheet, and the years written are carried for the night after', /sheet by supplier .* is not in the ledger/.test(sd.invoices.err) && JSON.stringify(sd.invoices.years) === JSON.stringify([Y]), sd.invoices);
    const sc = await notReplaced('a column inserted before A on the first day (no state at all)', oneSheet((sh) => { sh.aoa = sh.aoa.map((r) => [''].concat(r)); }));
    check('the reason says the heading row is not where the app wrote it', /no heading row/.test(sc.invoices.err), sc.invoices);
    { const wx = world({ inv, state: { [STATE_KEY]: JSON.stringify({ invoices: { rows: 5, ok: true, err: '', cats: 2, years: [Y - 1, Y] } }) } });
      await onRequest({ request: req(S), env: ENV });
      const sx = JSON.parse(wx.state[STATE_KEY] || '{}');
      check('no book in place at all (404): nothing to lose, the ledger is written whatever the last run kept', sx.invoices.ok === true && sx.invoices.cats === 0 && Object.keys(wx.puts).some((k) => k.includes(INV_NAME)), sx.invoices); }
    n = await nightOf(oneSheet(), { [STATE_KEY]: JSON.stringify({ invoices: { rows: 5, ok: true, err: '', cats: 2, years: [Y] } }) });
    check('a wanted sheet the last run did not write is missing from the book (as on the first of January): written, the other sheet kept', n.inv.ok === true && n.inv.cats === 2 && n.cats['Dummy B'] === 'Tests', n.inv);
    n = await nightOf(buildXlsxBook(invoiceSheets(inv, 'x')), { [STATE_KEY]: JSON.stringify({ invoices: { rows: 5, ok: true, err: '' } }) });
    check('the night of the deploy (a readable book with the ledger sheet only, nothing kept before): written', n.inv.ok === true && n.inv.cats === 0 && !!n.out, n.inv);
    // sorted through the filter in Excel: the heading row moves like any row, and a supplier lands in row 2
    n = await nightOf(oneSheet((sh) => { const [t, h, ...r] = sh.aoa; sh.aoa = [t].concat(r.reverse(), [h]); }), prevState);
    check('sorted in Excel (a supplier in row 2, the heading row last): both categories kept, the heading row is not a supplier', n.inv.ok === true && n.inv.cats === 2 && n.cats['Dummy A Ltd'] === 'PPE' && n.cats['Dummy B'] === 'Tests', n);
    n = await nightOf(oneSheet((sh) => { sh.aoa.shift(); }), prevState);
    check('the title row deleted (headings in row 1, suppliers from row 2): both categories kept', n.inv.ok === true && n.inv.cats === 2 && n.cats['Dummy A Ltd'] === 'PPE' && n.cats['Dummy B'] === 'Tests', n);
    { const head = supplierSheet(inv, Y, 'x', null, null).aoa;
      const k = keptCats([{ r: 1, v: head[0] }, { r: 2, v: ['Dummy B', 1, 0, '', '', '', '', 'Tests'] }, { r: 3, v: head[1] }]);
      check('keptCats: the title row and the heading row are skipped wherever they are', k.size === 1 && k.get('dummyb') === 'Tests', Array.from(k)); }
    { const xmlOf = async (b, i) => entryText(readZip(b).find((e) => e.name.endsWith('sheet' + i + '.xml')));
      const sx = await xmlOf(n.out, 2), lx = await xmlOf(n.out, 1);
      check('the filter of the by-supplier sheet sits on the heading row (row 2), so a sort leaves rows 1-2 in place; the ledger sheet keeps row 1', /<autoFilter ref="A2:H\d+"\/>/.test(sx) && /<pane ySplit="2" topLeftCell="A3"/.test(sx) && /<autoFilter ref="A1:/.test(lx) && /<pane ySplit="1" topLeftCell="A2"/.test(lx), { s: (/<autoFilter[^>]*>/.exec(sx) || [])[0], l: (/<autoFilter[^>]*>/.exec(lx) || [])[0] });
      check('buildXlsxBook: head is per sheet, the default stays row 1 (the control board)', /<autoFilter ref="A1:B3"\/>/.test(await xmlOf(buildXlsxBook([{ name: 'a', aoa: [['h', 'g'], [1, 2], [3, 4]] }]), 1)) && /<autoFilter ref="A2:B3"\/>/.test(await xmlOf(buildXlsxBook([{ name: 'a', head: 2, aoa: [['t'], ['h', 'g'], [3, 4]] }]), 1)) && !/autoFilter/.test(await xmlOf(buildXlsxBook([{ name: 'a', head: 2, aoa: [['t'], ['h', 'g']] }]), 1))); }
    wb = world({ inv: inv2, book: typed, noArchive: true, oldInv: true });
    await onRequest({ request: req(S), env: ENV });
    check('the worst path counted (archive folder made, the book in place read, the old copy moved): 18 requests', wb.n === 18, wb.n);
    wb = world({ inv: inv2, book: typed });
    await onRequest({ request: req(S), env: ENV });
    check('requests with the book read and the config read: still under 20', wb.n <= 20, wb.n); }

  console.log('\n4. the weekly mail');
  const now = Date.parse('2026-10-29T04:00:00Z'), at = '2026-10-29T03:05:00Z';
  const j = (x) => JSON.stringify(x);
  check('never ran: grey', !xlsxGapsLine(null, now).red && /\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05d1\u05e0\u05d4/.test(xlsxGapsLine(null, now).text));
  const l = xlsxGapsLine(j({ at, ok: true, board: { written: '2026-10-28T03:05:00Z', items: 5, expired: 1, open: 2 } }), now);
  check('built: grey with the date and the counts', !l.red && /\u05e0\u05d1\u05e0\u05d4 \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 \u05d1-28\/10\/2026, 5 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd, 1 \u05e4\u05d2\u05d9 \u05ea\u05d5\u05e7\u05e3, 2 \u05de\u05e9\u05d9\u05de\u05d5\u05ea/.test(l.text), l);
  check('failed: red with the reason', xlsxGapsLine(j({ at, ok: false, error: 'archive move 423' }), now).red);
  { const base = { at, ok: true, board: { written: '2026-11-15T03:05:00Z', items: 5, expired: 1, open: 2 } };
    const ok = xlsxGapsLine(j({ ...base, invoices: { rows: 132, ok: true, err: '' } }), now), bad = xlsxGapsLine(j({ ...base, invoices: { rows: 132, ok: false, err: 'onedrive 423' } }), now), none = xlsxGapsLine(j(base), now);
    check('pairs: the ledger in the weekly line: ok = "\u05e1\u05e4\u05e8 \u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea: 132 \u05e9\u05d5\u05e8\u05d5\u05ea." grey; failed = red with the reason; no state = nothing said',
      /\u05e1\u05e4\u05e8 \u05d4\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea: 132 \u05e9\u05d5\u05e8\u05d5\u05ea\.$/.test(ok.text) && !ok.red && bad.red && /\u05dc\u05d0 \u05e0\u05db\u05ea\u05d1 \(onedrive 423\)/.test(bad.text) && !none.red && !/\u05e1\u05e4\u05e8/.test(none.text)
      && invLine(null).text === '' && invLine('x').text === '', [ok, bad, none]); }
  check('older than 3 days: red (the cron stopped)', xlsxGapsLine(j({ at: new Date(now - 4 * DAY).toISOString(), ok: true, board: { written: at } }), now).red);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('HARNESS ERROR: ' + (e && e.stack || e)); process.exit(1); });

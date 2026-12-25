// Stored XSS, every table at once (24/12/2026). The NCR list wrote the description, number and owner raw, and the risk list the
// area and the hazard: text typed in one session ran as code in the browser of everyone who opened the list. Instead of
// a list of fields, every column of every table gets the same hostile text, every page, record view, edit form and
// print window is opened, and any element or handler born from the text fails the test with the name of its column.
const fs = require('fs');
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const COLS = JSON.parse(fs.readFileSync(path.join(__dirname, 'db-columns.json'), 'utf8'));
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 1500) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' })).newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const res = await page.evaluate((cols) => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window.sbIns = window.sbUpd = window.sbDel = window.sdb = window.addLog = window.toast = window._notifyEvent = function () {};
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    const hits = {}, seen = { rows: {}, pages: 0, prints: 0, views: 0 }, threw = {};
    const evil = (t, c) => '<b data-zz="' + t + '.' + c + '">\');__zz(\'' + t + '.' + c + '\')//"><b data-zz="' + t + '.' + c + '">';
    // Columns a screen filters on get a real value in the second and third rows, so the row is not left out of the list.
    const DATES = /^(d|e|u|ds|de|sd|cd|dt|due|ts|created_at|next_due|test_date|src_date|closed_d|start_date|end_date|.*_at|.*_date)$/;
    const day = new Date().toISOString().slice(0, 10);
    const real = (c) => c === 's' || c === 'status' ? '\u05e4\u05ea\u05d5\u05d7' : DATES.test(c) ? day : /^(p|sv|sev|priority)$/.test(c) ? '\u05e7\u05e8\u05d9\u05d8\u05d9' : c === 'active' ? true : c === 'level' ? 1 : c === 'parent_id' ? null : c === 'entity_table' ? 'ncr' : c === 'entity_id' ? 'zz2-ncr' : c === 'location_id' ? evil('locations', 'id') : c === 'issue_type_id' ? evil('issue_types', 'id') : undefined;
    for (const t of Object.keys(cols)) {
      if (!Array.isArray(cols[t])) continue;
      const mk = (id, f) => { const o = {}; cols[t].forEach((c) => { const v = t === 'trustee_tasks' && c === 'n' ? 5 : f(c);  // an integer column, text cannot get in
        o[c] = v === undefined ? evil(t, c) : v; }); o.id = id; return o; };
      DB[t] = [mk('zz1-' + t, () => undefined), mk('zz2-' + t, real), mk(evil(t, 'id'), real)];
      if (t === 'rsk') { DB[t][1].p = 4; DB[t][1].sv = 4; }
      if (t === 'saved_views') DB[t] = [];
      seen.rows[t] = 1;
    }
    const hit = (k, where) => { hits[k] = hits[k] || []; if (hits[k].length < 3 && !hits[k].includes(where)) hits[k].push(where); };
    const scan = (where, root) => {
      root.querySelectorAll('[data-zz]').forEach((e) => hit(e.getAttribute('data-zz') + ' html', where));
      root.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (/^on/.test(a.name)) { const m = /(^|[^\\])'\);__zz\('([^']*)'/.exec(a.value); if (m) hit(m[2] + ' handler', where); } });
    };
    const step = (where, f) => { try { f(); } catch (e) { threw[where] = String(e.message).slice(0, 80); } scan(where, document); };
    const pages = [...document.querySelectorAll('.page')].map((p) => p.id.replace(/^pg-/, '')).filter((x) => x !== 'view' && x !== 'ptw-view');
    pages.forEach((p) => { step('page ' + p, () => goPage(p)); seen.pages++; });
    window.open = function () { const d = { h: '' }; return { document: { write(x) { d.h += x; }, close() { const b = new DOMParser().parseFromString(d.h, 'text/html'); scan(window.__where, b); seen.prints++; }, open() {}, title: '', body: document.createElement('div') }, focus() {}, print() {}, close() {}, addEventListener() {}, setTimeout() {} }; };
    Object.keys(seen.rows).forEach((t) => ['zz1-' + t, 'zz2-' + t, evil(t, 'id')].forEach((id) => {
      step('view ' + t, () => { showView(t, id); seen.views++; });
      window.__where = 'print ' + t; step('print ' + t, () => printReport(t, id));
      if (typeof _EDIT_MODS !== 'undefined' && _EDIT_MODS[t] && typeof _genEdit === 'function') step('edit ' + t, () => { _genEdit(t, id); closeModal(_EDIT_MODS[t].m); });
      step('delete ' + t, () => { askDel(t, id); }); try { cancelDel(); } catch (e) {}
    }));
    ['zz1-ptw', 'zz2-ptw', evil('ptw', 'id')].forEach((id) => step('ptw view', () => rPtwView(id)));
    return { hits, seen: { rows: Object.keys(seen.rows).length, pages: seen.pages, prints: seen.prints, views: seen.views }, threw };
  }, COLS);
  if (process.env.SHOW) console.log(JSON.stringify(res, null, 1));
  check('the run covered the app', res.seen.rows >= 25 && res.seen.pages >= 30 && res.seen.views >= 50 && res.seen.prints >= 10, res.seen);
  const k = Object.keys(res.hits);
  check('no column of any table becomes an element', !k.some((x) => / html$/.test(x)), res.hits);
  check('no column of any table lands inside an inline handler', !k.some((x) => / handler$/.test(x)), res.hits);
  // The OneDrive inbox (24/12/2026, security review): the file name comes from OneDrive, not from a table, so the columns above do
  // not reach it. The buttons are really clicked: esc() plus a quote replace looked safe, and ran code on the click.
  const od = await page.evaluate(async () => {
    const name = "a');window.__od='ran';//\\ & \"x\" <b data-zz>.pdf", id = "i'd\\1", got = [], file = (i, n) => ({ id: i, name: n, size: 2048, file: {}, createdDateTime: '2026-12-24' });
    window._odToken = () => ({ account: 'a' }); window._odEnsureToken = () => Promise.resolve('t'); window._odClassifyOne = () => {};
    window.confirm = () => true; window.__od = null;
    window._odManualClassify = (i, n) => got.push(['import', i, n]); window._odDeleteItem = (i) => got.push(['delete', i]);
    const f0 = window.fetch; window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ value: [file('id-1', name), file(id, 'b.pdf')] }) });
    let box = document.getElementById('od-inbox-list'); if (!box) { box = document.createElement('div'); box.id = 'od-inbox-list'; document.body.appendChild(box); }
    window._odLoadInbox(); await new Promise((r) => setTimeout(r, 150)); window.fetch = f0;
    const b = [...box.querySelectorAll('button[onclick]')]; b.forEach((x) => { try { x.click(); } catch (e) {} });
    return { ran: window.__od, born: box.querySelectorAll('[data-zz]').length, buttons: b.length, same: JSON.stringify(got) === JSON.stringify([['import', 'id-1', name], ['delete', 'id-1'], ['import', id, 'b.pdf'], ['delete', id]]), got };
  });
  check('a hostile file name in the OneDrive inbox stays text, also on a click', od.buttons === 4 && od.ran === null && od.born === 0, od);
  check('...and the buttons get the exact id and name', od.same, od.got);
  const links = await page.evaluate(() => {
    const bad = 'javascript:window.__od=1', ok = 'https://example.com/a?x=1&y=2', hrefs = (h) => [...new DOMParser().parseFromString(h, 'text/html').querySelectorAll('a')].map((a) => a.getAttribute('href'));
    const plan = (u) => { DB.train_plan = [{ id: 'tp1', yr: new Date().getFullYear(), n: 1, t: 'x', q: '1', done: [{ d: new Date().getFullYear() + '-01-02', by: 'x', file_url: u }] }]; window._tpOpen('tp1'); return hrefs(document.getElementById('tp-body').innerHTML); };
    return { doc: [hrefs(_tbtDocTag({ doc_url: bad })), hrefs(_tbtDocTag({ doc_url: ok }))], plan: [plan(bad), plan(ok)], ok };
  });
  check('a stored link that is not a web address does not become a link', ['doc', 'plan'].every((k) => links[k][0].length === 0 && links[k][1][0] === links.ok), links);
  // 25/12/2026: screens the run above does not reach (the trustee form and board are drawn by their own functions), and
  // the answer of Vitre, an outside service: its values stay text and only an https link of its opens.
  const more = await page.evaluate(async () => {
    const evil = (k) => '<b data-zz="' + k + '">x</b>', born = () => [...new Set([...document.querySelectorAll('[data-zz]')].map((e) => e.getAttribute('data-zz')))];
    document.querySelectorAll('[data-zz]').forEach((e) => e.remove());
    DB.trustee_tasks = [{ id: 'tk5', n: 5, icon: evil('icon'), t: 'x', how: 'x', active: true }];
    DB.trustee_reports = []; DB.trustee_winners = [];
    window._truSenderSeen(); window._truFormRender(); window._truFormToggle(5);
    const tru = born(), drawn = document.querySelectorAll('[data-tru-chip]').length + document.querySelectorAll('.tru-task').length;
    document.querySelectorAll('[data-zz]').forEach((e) => e.remove());
    let box = document.getElementById('dash-vitre-result'); if (!box) { box = document.createElement('div'); box.id = 'dash-vitre-result'; document.body.appendChild(box); }
    const f0 = window.fetch, say = (j) => { window.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j) }); }, wait = () => new Promise((r) => setTimeout(r, 60));
    const row = { id: evil('id'), title: 'x', externalId: '1', displayName: 'x' };
    const j = { count: evil('count'), limit: evil('limit'), open: evil('open'), rows: [row], env: {}, reachability: { status: evil('reach') }, auth: { status: evil('auth') } };
    const vit = [];
    for (const op of ['ping', 'employees', 'tasks']) { say(j); window._vitreCall(op); await wait(); vit.push(...born()); box.innerHTML = ''; }
    const opened = [], get0 = window._vitreGet, open0 = window.open; window.open = (u) => { opened.push(u); return {}; };
    for (const u of ['javascript:window.__od=2', ' JavaScript:window.__od=3', 'data:text/html,x', 'https://files.example.com/p.jpg', 'HTTPS://files.example.com/q.jpg', 'https://a.example.net/r?sig=1&x=2']) { window._vitreGet = () => Promise.resolve({ url: u }); window._vitreOpenPhoto('1'); await wait(); }
    window._vitreGet = get0; window.open = open0; window.fetch = f0;
    return { tru, drawn, vit, opened };
  });
  check('a trustee task icon stays text on the form and the list', more.drawn > 0 && more.tru.length === 0, more);
  check('the Vitre answer stays text', more.vit.length === 0, more.vit);
  check('only an https link from Vitre is opened', JSON.stringify(more.opened) === JSON.stringify(['https://files.example.com/p.jpg', 'HTTPS://files.example.com/q.jpg', 'https://a.example.net/r?sig=1&x=2']), more.opened);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });

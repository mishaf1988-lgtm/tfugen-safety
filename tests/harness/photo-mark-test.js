// Marking a hazard on its photo (01/01/2027, Michael on the card: "do it: the three small ones"): the real
// _attachRender, the real editor and a real drag. Only the upload is stubbed; the network is closed.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', (r) => /^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    window.__toasts = []; window.toast = (m) => window.__toasts.push(String(m));
    const c = document.createElement('canvas'); c.width = 600; c.height = 400;
    const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 600, 400);
    window.__pic = c.toDataURL('image/jpeg', 0.9);
    window.__sent = [];
    window.__net = true;
    _fileUpload = (file, prefix, cb) => { window.__sent.push({ prefix, file }); cb(window.__net ? 'https://x.co/storage/v1/object/public/incidents-photos/' + prefix + '-2.jpg' : null, 'net'); };
    // the file page cannot fetch a signed storage URL here: hand the editor the picture the area shows
    _fetchT = (u) => fetch(window.__pic);
    window.__show = (a) => {
      let el = document.getElementById(a); if (!el) { el = document.createElement('div'); el.id = a; document.body.appendChild(el); }
      _attachUrls[a] = 'https://x.co/storage/v1/object/public/incidents-photos/orig.jpg';
      _attachRender(a, _attachUrls[a], '');
      el.querySelector('img').setAttribute('src', window.__pic);
    };
  });
  const open = async (a) => {
    await page.evaluate((a) => { window.__show(a); document.querySelector('#' + a + ' [data-mark]').click(); }, a);
    await page.waitForSelector('#mark-cv', { timeout: 4000 });
  };
  const drag = async () => {
    const b = await (await page.$('#mark-cv')).boundingBox();
    await page.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.25); await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.75, b.y + b.height * 0.75, { steps: 4 }); await page.mouse.up();
  };
  const red = () => page.evaluate(() => {
    const d = document.getElementById('mark-cv').getContext('2d').getImageData(0, 0, 600, 400).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 100 && d[i + 2] < 100) n++; return n;
  });

  const btns = await page.evaluate(() => ['thz-attach-area', 'nm-photo-area', 'inc-attach-area', 'doc-attach-area'].map((a) => { window.__show(a); return !!document.querySelector('#' + a + ' [data-mark]'); }));
  check('the button is on a hazard, a near miss and an incident photo, and not on a document', String(btns) === 'true,true,true,false', btns);

  await open('thz-attach-area');
  check('the editor opens on the picture at its own size, nothing drawn', (await red()) === 0 && await page.evaluate(() => document.getElementById('mark-cv').width === 600));
  await drag();
  const circle = await red();
  check('a drag draws a red circle', circle > 500, circle);
  await page.click('#mark-undo');
  check('undo takes it off', (await red()) === 0);
  await page.click('#mark-arrow'); await drag();
  check('the arrow draws too', (await red()) > 300);
  await page.click('#mark-save');
  await page.waitForFunction(() => !document.getElementById('m-mark'));
  const saved = await page.evaluate(() => ({ url: _attachUrls['thz-attach-area'], prefix: window.__sent.at(-1).prefix, type: window.__sent.at(-1).file.type, busy: _attachBusy() }));
  check('save uploads a new JPEG with the hazard prefix and the record points at it', /thz-2\.jpg$/.test(saved.url) && saved.prefix === 'thz' && saved.type === 'image/jpeg' && saved.busy === false, saved);

  await page.evaluate(() => { window.__net = false; });
  await open('inc-attach-area'); await drag(); await page.click('#mark-save');
  await page.waitForTimeout(400);
  const off = await page.evaluate(() => ({ url: _attachUrls['inc-attach-area'], open: !!document.getElementById('m-mark'), busy: _attachBusy(), said: window.__toasts.length, prefix: window.__sent.at(-1).prefix }));
  check('no network: the original photo stays, the editor stays for another try, and it says so', /orig\.jpg$/.test(off.url) && off.open && !off.busy && off.said === 1 && off.prefix === 'inc', off);
  await page.click('#mark-cancel');

  await page.evaluate(() => { window.__net = true; window.__sent = []; });
  await open('nm-photo-area'); await drag();
  await page.evaluate(() => _attachClear('nm-photo-area'));
  await page.click('#mark-save');
  check('the photo was removed under the editor: nothing is uploaded and nothing comes back', await page.evaluate(() => window.__sent.length === 0 && _attachUrls['nm-photo-area'] === null && !document.getElementById('m-mark')));

  await page.evaluate(() => { window.__sent = []; window.__held = null; _fileUpload = (f, p, cb) => { window.__held = cb; }; });
  await open('thz-attach-area'); await drag(); await page.click('#mark-save');
  await page.waitForFunction(() => window.__held);
  await page.click('#mark-cancel');
  await page.evaluate(() => window.__held(null, 'net'));
  check('closed while saving: the form is not left waiting and the original photo stays', await page.evaluate(() => !_attachBusy() && /orig\.jpg$/.test(_attachUrls['thz-attach-area'])));

  check('no page errors', !errs.length, errs);
  console.log(`\nphoto-mark-test: ${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();

// One annual training for safety, environment and quality (30/12/2026, Michael: "the signature is in the app, in one place,
// but in the end there are different forms for quality, environment and safety"). 170 signers, built in the real index.html
// and filed by the real talk.js: three forms 08.01, each with its own topics and everyone who signed, and one mail.
import { createRequire } from 'module';
import { talkSignInfo, talkPublishFields } from './_build/routine-db.mjs';
import path from 'path';
import { fileURLToPath } from 'url';
import { onRequest, fileDigital0801, talkCloseStart, form0801Html, partsOf, f0801Cut, f0801Base, qaUnsigned, TOPICS_ENV, TOPICS_QA } from './_build/talk.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', ORIGIN = 'https://tapugan-safety.pages.dev', GR = 'https://graph.microsoft.com/v1.0/';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec' };
const N = 170, SAFE = ['כיבוי אש', 'מלגזות', 'נושא חופשי'];
const sig = (x) => SB + '/storage/v1/object/public/incidents-photos/sig-' + x + '.png';
const TALK = { id: 'jt1', d: '2027-01-12', title: 'הדרכה שנתית לשנת 2027', body: '', subjects: SAFE.concat(TOPICS_ENV, TOPICS_QA).join('\n'), s: 'פורסמה', kind: 'annual', link_v: 0, trainer: 'מדריך א', trainer_qual: 'ממונה', dur: 'שעתיים', trainer_signed_at: '2027-01-12T06:00:00Z', trainer_sig_url: sig('tr'), eff_req: true, eff_ok: true, eff_by: 'מדריך א', mail_cc: '', qa_tr: { name: 'מדריכה ב', qual: 'איכות', sig_url: sig('qa'), at: '2027-01-12T06:00:00Z', subj: TOPICS_QA.join('\n') } };
const READS = Array.from({ length: N }, (_, i) => ({ id: 'r' + i, emp_name: 'עובד ' + (i + 1), dept: 'אריזה', id_no: String(100000000 + i), sig_url: sig('r' + i), read_at: '2027-01-12T07:00:00Z' }));
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
let w;
const reset = (reads, failAt) => { w = { reads, puts: [], mails: [], patches: [], calls: 0, failAt: failAt || '', extra: {} }; };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET'; w.calls++;
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith(SB + '/rest/v1/toolbox_talks') && m === 'PATCH' && u.includes('qa_tr-')) {
    const q = new URL(u).searchParams, t = { ...TALK, ...w.extra }, a = t.qa_tr || {}; w.qaUrl = decodeURIComponent(u);
    if (w.before) { w.before(); w.before = null; return json([]); }
    const ok = q.get('id') === 'eq.' + t.id && q.get('closed_at') === 'is.null' && !t.closed_at && q.get('qa_tr->>name') === 'eq.' + a.name && q.get('qa_tr->>qual') === 'eq.' + a.qual && q.get('qa_tr->>at') === (a.at ? 'eq.' + a.at : 'is.null');
    if (ok) { Object.assign(w.extra, JSON.parse(init.body)); w.patches.push(JSON.parse(init.body)); }
    return json(ok ? [t] : []);
  }
  if (u.startsWith(SB + '/storage/v1/object/') && m === 'POST') { w.ups = (w.ups || []).concat([[u.split('/').pop(), init.headers['x-upsert']]]); return new Response('{}', { status: 200 }); }
  if (u.startsWith(SB + '/rest/v1/toolbox_talks') && m === 'PATCH') { w.patches.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); }
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json([{ ...TALK, ...w.extra }]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) return json(w.reads);
  if (u.startsWith(SB + '/storage/v1/object/')) return new Response(png, { status: 200 });
  if (u === SB + '/auth/v1/user') return json({ id: 'u1', email: 'manager@tfugen.local' });
  if (u.startsWith(SB + '/rest/v1/app_users')) return json([{ role: 'מנהל', active: true }]);
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'owner@example.com', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite Mail.Send' }]);
  if (u.startsWith(GR + 'me/sendMail')) { w.mails.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }
  if (u.startsWith(GR) && m === 'PUT') { const p = decodeURIComponent(u); if (w.failAt && p.includes(w.failAt)) return json({ error: 'x' }, 507); w.puts.push({ path: p, txt: /html/.test(init.headers['Content-Type']) ? new TextDecoder().decode(init.body) : '' }); return json({ webUrl: 'https://od.example/' + w.puts.length }); }
  if (u.startsWith(GR) && u.includes('format=pdf')) { const b = new Uint8Array(1200); b.set([0x25, 0x50, 0x44, 0x46], 0); return new Response(b, { status: 200 }); }
  return json({ error: 'unexpected ' + u }, 599);
};
const srv = async (url, method, headers, body) => { const r = await onRequest({ request: new Request(ORIGIN + url, { method, headers: { Origin: ORIGIN, ...headers }, body: method === 'POST' ? body : undefined }), env: ENV }); return { status: r.status, text: await r.text() }; };
const has = (h, t) => h.includes('<td>' + t + '</td>');
const sheets = (h) => h.split('class="pg"').slice(1);
const filed = () => w.puts.filter((p) => /11_הדרכות\//.test(p.path)).map((p) => p.path.replace(/^.*11_הדרכות\//, '').replace(/:\/content.*$/, ''));
const WANT = ['הדרכה שנתית/2027/12-01-2027 - הדרכה שנתית לשנת 2027 - בטיחות - 08.01.pdf', 'הדרכה שנתית/2027/12-01-2027 - הדרכה שנתית לשנת 2027 - איכות סביבה - 08.01.pdf', 'הדרכת איכות/2027/12-01-2027 - הדרכה שנתית לשנת 2027 - איכות - 08.01.pdf'];

(async () => {
  console.log('\n1. which forms');
  const ps = partsOf(TALK);
  check('three forms: safety, environment, quality; a free topic goes to safety', ps && ps.map((p) => p.part).join() === 'safety,env,quality' && ps[0].talk.subjects === SAFE.join('\n') && ps[1].talk.subjects === TOPICS_ENV.join('\n') && ps[2].talk.subjects === TOPICS_QA.join('\n'));
  check('a training of one field, a quality training and a weekly one stay one form', partsOf({ ...TALK, subjects: SAFE.join('\n') }) === null && partsOf({ ...TALK, kind: 'quality' }) === null && partsOf({ ...TALK, kind: 'weekly' }) === null);

  { const long = { ...TALK, title: 'הדרכה שנתית לכל עובדי המפעל בנושאים רבים מאוד '.repeat(3) }, f = partsOf(long).map((p) => f0801Base(p.talk, '2027-01-12'));
    check('a long title: still three file names, each ending with its field (one name would send a form to the to-delete folder)', new Set(f.concat(f0801Base(long, '2027-01-12'))).size === 4 && ['בטיחות', 'איכות סביבה', 'איכות'].every((x, i) => f[i].endsWith(' - ' + x + ' - 08.01')), f); }

  console.log('\n2. ' + N + ' signers, built in the app, filed by the server');
  reset(READS);
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/*', (r) => (r.request().url().startsWith('file://') ? r.continue() : r.abort()));
  let up = 0; await page.exposeFunction('__srv', async (u, m, h, b) => { const c = w.calls, r = await srv(u, m, h, b); if (/op=form0801/.test(u)) up = w.calls - c; return r; });
  await page.goto('file://' + path.resolve(HERE, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const run = () => page.evaluate(async () => {
    window.sdb = function () {}; window.addLog = function () {}; window.toast = function () {}; window.confirm = () => true;
    window._sbToken = 'good'; _currentUser = { username: 'admin' };
    DB.toolbox_talks = [{ id: 'jt1', title: 'x', s: 'פורסמה', kind: 'annual', d: '2027-01-12' }];
    if (!document.getElementById('tbt-0801-res')) { const d = document.createElement('div'); d.id = 'tbt-0801-res'; document.body.appendChild(d); }
    const pngB = await new Promise((res) => { const c = document.createElement('canvas'); c.width = 300; c.height = 90; c.getContext('2d').fillRect(9, 9, 200, 9); c.toBlob(res, 'image/png'); });
    let sigs = 0;
    window.fetch = async (u, init) => { u = String(u); init = init || {};
      if (u.indexOf('/storage/v1/object/authenticated/') >= 0) { sigs++; return new Response(pngB, { status: 200 }); }
      const b = init.body && typeof init.body !== 'string' ? await init.body.text() : init.body;
      const r = await window.__srv(u, init.method || 'GET', init.headers || {}, b); return new Response(r.text, { status: r.status }); };
    const res = await tbtForm0801('jt1');
    return { res, sigs, html: document.getElementById('tbt-0801-res').innerHTML, formAt: DB.toolbox_talks[0].form_at || null, subj: _TBT_SUBJ };
  });
  const out = await run();
  check('filed: three PDFs, each by its field\'s name, quality in the quality folder, all under 2027', out.res === 'ok' && JSON.stringify(filed()) === JSON.stringify(WANT), { f: filed(), h: out.html });
  const src = w.puts.filter((p) => p.txt).map((p) => p.txt);
  check('all ' + N + ' workers in each of the three forms, once, each with a signature', src.length === 3 && src.every((h) => READS.every((x) => h.split('>' + x.id_no + '<').length === 2) && !/tap-sig/.test(h) && (h.match(/<\/td><td><img class="sig"[^>]*><\/td><\/tr>/g) || []).length >= N), src.map((h) => h.length));
  check('each form has its own topics only', src.length === 3 && ps.every((p, i) => ps.every((q, k) => q.talk.subjects.split('\n').every((t) => has(src[i], t) === (i === k)))));
  check('every sheet stands alone: topic, date, trainer, his signature, page X of its own form', src.length === 3 && src.every((h, i) => { const s = sheets(h), n = Math.ceil(N / 15); return s.length === n && s.every((g, k) => g.includes('עמוד ' + (k + 1) + ' מתוך ' + n + '<') && g.includes('12/01/2027') && /חתימת המדריך:<\/td><td><img class="sig"/.test(g) && has(g, ps[i].talk.subjects.split('\n')[0])); }), src.map((h) => sheets(h).length));
  check('the effectiveness check once in each form', src.length === 3 && src.every((h) => h.split('בדיקת אפקטיביות').length === 2));
  const mail = w.mails[0] && w.mails[0].message;
  check('one mail, with the three forms attached and a link to each', w.mails.length === 1 && mail.attachments.length === 3 && new Set(mail.attachments.map((a) => a.name)).size === 3 && (mail.body.content.match(/https:\/\/od\.example\//g) || []).length === 3, w.mails.length);
  check('each signature was loaded once, not three times', out.sigs === N + 2, out.sigs);
  check('the screen links each form, and form_at is set', ['בטיחות', 'איכות סביבה', 'איכות'].every((x) => out.html.includes('טופס ' + x + '<')) && !!out.formAt, out.html);
  check('calls out on the server: ' + up + ' (the free plan allows 50)', up > 0 && up <= 35, up);
  check('the app and the server cut the topics by the same lists', JSON.stringify([out.subj.env, out.subj.quality]) === JSON.stringify([TOPICS_ENV, TOPICS_QA]) && !out.subj.safety.some((t) => TOPICS_ENV.concat(TOPICS_QA).includes(t)));

  console.log('\n3. one form fails, a wrong body, the server path');
  reset(READS, 'איכות סביבה - 08.01.pdf');
  const bad = await run();
  check('one form that is not filed: said with its name, no mail and no form_at, so it is produced again', bad.res === 'failed' && /איכות סביבה/.test(bad.html) && !w.mails.length && !w.patches.length && !bad.formAt, bad.html);

  console.log('\n4. the quality form has its own trainer');
  reset(READS.slice(0, 30)); w.extra = { qa_tr: { name: 'מדריכה ב', qual: 'איכות', sig_url: sig('qa'), at: '2027-01-12T06:00:00Z', subj: TOPICS_QA.join('\n') } };
  const own = await run(), os = w.puts.filter((x) => x.txt).map((x) => x.txt), q1 = (h) => sheets(h)[0];
  check('her name, qualification and effectiveness on the quality form only, the main trainer on the other two', own.res === 'ok' && os.length === 3 && [0, 1].every((i) => os[i].includes('מדריך א, ממונה') && !os[i].includes('מדריכה ב')) && q1(os[2]).includes('מדריכה ב, איכות') && !os[2].includes('מדריך א') && !/tap-sig/.test(os.join('')), os.map((h) => q1(h).length));
  check('...with her own signature loaded, 30 workers and two trainers', own.sigs === 32, own.sigs);
  { const A = 'data:image/png;base64,MAIN', B = 'data:image/png;base64,QUAL', t = { ...TALK, ...w.extra }, h = partsOf(t).map((x) => form0801Html(x.talk, READS, () => null, A, B)), all2 = form0801Html(t, READS, () => null, A, B);
    check('each signature under its own name, never the other\'s, also in the preview', [0, 1].every((i) => h[i].includes(A) && !h[i].includes(B)) && h[2].includes(B) && !h[2].includes(A) && all2.split(B).length === h[2].split(B).length);
    const nt = 'הודרך גם על ידי מדריך חיצוני <b>', hn = partsOf({ ...t, trainer_note: nt }).map((x) => form0801Html(x.talk, READS, () => null, A, B)), en = 'מדריך חיצוני &lt;b&gt;';
    check('a note on an outside trainer: under the main trainer on every page of his forms, never on the quality form', [0, 1].every((i) => hn[i].split(en).length - 1 === sheets(hn[i]).length) && !hn[2].includes('חיצוני') && !h[0].includes('חיצוני'));
    check('she has not signed yet: an empty box, not the main trainer\'s signature', !form0801Html(partsOf(t)[2].talk, READS, () => null, A, null).includes(A)); }
  { const link = (op) => srv('/api/talk', 'POST', { 'Content-Type': 'application/json', Authorization: 'Bearer good' }, JSON.stringify({ op, id: 'jt1' })), signed = w.extra.qa_tr, st = [];
    for (const q of [null, { name: 'מדריכה ב', qual: 'איכות', sig_url: null, at: null }, signed]) { w.extra = { qa_tr: q }; st.push((await link('link')).status, (await link('group')).status); }
    check('no link and no group link without the name of the quality trainer; with it they open, also before she signed', st.slice(0, 2).every((x) => x === 409) && st.slice(2).every((x) => x !== 409), st);
    const D = { ...TALK, s: 'טיוטה', trainer: null, trainer_qual: null, trainer_signed_at: null, trainer_sig_url: null }, prev = [{ kind: 'annual', trainer: 'בעל', trainer_qual: 'ממונה', dur: 'שעה' }], pf = (q, x) => talkPublishFields({ ...D, qa_tr: q, ...x }, prev, {}, 'בעל', '2027-01-12', '2027-01-12T00:00:00Z');
    check('the assistant does not publish it either, and says what is missing; a training of safety only is not affected', /quality trainer/.test(pf(null).error || '') && !!pf(signed).fields && !!pf(null, { subjects: 'כיבוי אש' }).fields && talkSignInfo({ ...TALK, qa_tr: null }, 'x').missing.includes('שם ותפקיד של מדריך האיכות') && !talkSignInfo({ ...TALK, qa_tr: { ...signed, at: null, sig_url: null } }, 'x').missing.length, [pf(null), pf(signed)]);
    check('qaUnsigned: a quality training by itself has one trainer', !qaUnsigned({ ...TALK, kind: 'quality' }) && !qaUnsigned({ ...TALK, subjects: 'CCP' })); }
  const ui = await page.evaluate(async (T) => {
    const o = {}, box = () => document.getElementById('tbt-qa-f').style.display !== 'none', tick = (vs) => { document.querySelectorAll('.tbt-subj').forEach((c) => { c.checked = vs.includes(c.value); }); document.getElementById('tbt-subj').dispatchEvent(new Event('change', { bubbles: true })); };
    const up = []; window._fileUpload = (f, n, cb) => { up.push(n); cb('https://x/' + n + '.jpg'); }; window.sbUpd = () => {}; window._svPut = (t, r) => { DB.toolbox_talks = [r]; }; window.rTbt = () => {}; window._svEditId = () => (o.edit || null); let last = ''; window.toast = (m) => { last = m; };
    openModal('m-tbt'); document.getElementById('tbt-kind').value = 'annual'; _tbtKindUi(); _tbtTypedFill({});
    tick(['כיבוי אש']); o.safetyOnly = box(); tick(['CCP']); o.qaOnly = box(); tick(['כיבוי אש', 'CCP']); o.joint = box();
    const set = (i, v) => { document.getElementById(i).value = v; };
    set('tbt-title', 'x'); set('tbt-d', '2027-01-12'); set('tbt-trainer', 'א'); set('tbt-trainer-q', 'ב'); set('tbt-dur', 'שעה'); set('tbt-eff-ok-f', '1'); set('tbt-s', T);
    DB.toolbox_talks = []; _tbtSigDrawn = true; svTbt(); o.miss = last; o.savedEarly = DB.toolbox_talks.length > 0;
    set('tbt-qa-n', 'ג'); set('tbt-qa-q', 'ד'); const c = document.getElementById('tbt-qasig'), r = c.getBoundingClientRect(), ev = (t, x) => c.dispatchEvent(new PointerEvent(t, { clientX: r.left + x, clientY: r.top + 40, bubbles: true }));
    ev('pointerdown', 20); ev('pointermove', 90); ev('pointerup', 90); o.drawn = _tbtQaDrawn; _tbtSigDrawn = true;
    set('tbt-note', 'גם מדריך חיצוני'); o.noteBox = document.getElementById('tbt-note-f').style.display !== 'none'; svTbt(); await new Promise((z) => setTimeout(z, 400)); const x = DB.toolbox_talks[0]; o.row = JSON.parse(JSON.stringify(x)); o.up = up.slice().sort();
    _tbtTypedFill(x); tick(['כיבוי אש']); o.off = _tbtQaRead(x); tick(['כיבוי אש', 'CCP']);
    window._svEditId = () => x.id; let done; window._fileUpload = (f, n, cb) => { done = () => cb('https://x/late.jpg'); }; window.tbtLink = () => { o.linkAt = (DB.toolbox_talks[0].qa_tr || {}).sig_url; return 'l'; };
    set('tbt-title', 'x'); set('tbt-d', '2027-01-12'); set('tbt-trainer', 'א'); set('tbt-trainer-q', 'ב'); _tbtQaDrawn = true; const ps = svTbt(1); await new Promise((z) => setTimeout(z, 300)); o.early = o.linkAt || null; done(); await ps;
    _tbtTypedFill(x); o.filled = [document.getElementById('tbt-qa-n').value, document.getElementById('tbt-qasig-st').textContent]; set('tbt-qa-n', 'אחר'); o.renamed = _tbtQaRead(x); set('tbt-qa-n', 'ג'); o.kept = _tbtQaRead(x);
    Object.assign(x, { title: 'ניסיון - x', s: 'טיוטה', qa_tr: { name: 'ג', qual: 'ד', sig_url: 'https://x/t.png', at: 'z', subj: 'CCP' } }); DB.toolbox_talks = [x]; window._svEditId = () => x.id; window.confirm = () => false; _tbtQaDrawn = false;
    const save = (t) => { set('tbt-title', t); set('tbt-d', '2027-01-12'); set('tbt-trainer', 'א'); set('tbt-trainer-q', 'ב'); set('tbt-qa-n', 'ג'); set('tbt-qa-q', 'ד'); set('tbt-s', 'טיוטה'); tick(['כיבוי אש', 'CCP']); _tbtQaDrawn = false; svTbt(); return DB.toolbox_talks[0]; };
    const asks = []; window.confirm = (m) => { asks.push(m); return false; }; DB.toolbox_talks = [{ id: 'z1', trainer_note: 'גם מדריך חיצוני' }, { id: 'z2' }]; tbtClose('z1', 'close'); tbtClose('z2', 'close'); o.ask = asks; DB.toolbox_talks = [x];
    o.trialKept = { ...save('ניסיון - y') }; o.trialReal = { ...save('הדרכה שנתית') };
    return o;
  }, 'פורסמה');
  check('the box for the quality trainer shows only when quality is ticked next to another field', !ui.safetyOnly && !ui.qaOnly && ui.joint, ui);
  check('not published without her name and qualification; her signature may come later, on her link', /שם וכשירות של מדריך האיכות/.test(ui.miss) && !/חתימת מדריך האיכות/.test(ui.miss) && !ui.savedEarly, ui.miss);
  check('saved: her name and her signature, in a file of its own next to the main trainer\'s', ui.drawn && ui.row.qa_tr && ui.row.qa_tr.name === 'ג' && /trainer-qa/.test(ui.row.qa_tr.sig_url) && !!ui.row.qa_tr.at && ui.row.trainer_sig_url !== ui.row.qa_tr.sig_url && ui.up.length === 2, [ui.row.qa_tr, ui.up]);
  check('save and send: the link waits until her signature is uploaded; topics taken off for a while do not lose it', ui.early === null && ui.linkAt === 'https://x/late.jpg' && !!ui.off.sig_url, [ui.early, ui.linkAt, ui.off]);
  check('a trial renamed to a real training drops the quality signature; a trial that stays a trial keeps it', ui.trialKept.title === 'ניסיון - y' && !!ui.trialKept.qa_tr.sig_url && ui.trialReal.title === 'הדרכה שנתית' && ui.trialReal.qa_tr.name === 'ג' && ui.trialReal.qa_tr.sig_url === null, [ui.trialKept, ui.trialReal]);
  check('opened again: filled; another name drops the signature, the same name keeps it', ui.filled[0] === 'ג' && /נחתם ב/.test(ui.filled[1]) && ui.renamed.sig_url === null && ui.renamed.at === null && !!ui.kept.sig_url, [ui.filled, ui.renamed]);
  check('the note on the trainers is saved with the training', ui.noteBox && ui.row.trainer_note === 'גם מדריך חיצוני', ui.row.trainer_note);
  check('closing shows the note first, so it is approved or fixed; without a note the question is as before', ui.ask[0].includes('גם מדריך חיצוני') && !/המדריכים/.test(ui.ask[1]), ui.ask);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log('\n6. the personal link of the quality trainer (30/12/2026)');
  {
    const QA = { name: 'מדריכה ב', qual: 'מנהלת איכות', sig_url: null, at: null }, J = { 'Content-Type': 'application/json', Authorization: 'Bearer good' };
    const op = (o, h) => srv('/api/talk', 'POST', h || J, JSON.stringify({ op: o, id: 'jt1', file: false }));
    const T = TOPICS_QA.join(' | '); const big = new Uint8Array(2000); big.set(png.slice(0, 8)); const SIG = 'data:image/png;base64,' + Buffer.from(big).toString('base64');
    const post = (q, x) => srv('/api/talk', 'POST', { 'Content-Type': 'application/x-www-form-urlencoded' }, new URLSearchParams({ q, sig: SIG, ok: '1', subj: T, ...x }).toString());
    const start = (x) => { reset(READS.slice(0, 3)); w.extra = { qa_tr: { ...QA }, ...x }; };
    start(); const made = await op('qa_link'), url = JSON.parse(made.text).url || '', q = decodeURIComponent(url.split('/go/qa/')[1] || ''), get = (t) => srv('/api/talk?q=' + encodeURIComponent(t), 'GET', {});
    start(); check('the link is made by a signed-in manager only', made.status === 200 && (await op('qa_link', { 'Content-Type': 'application/json' })).status >= 401);
    const pg = await get(q);
    check('her page: her name and role, the quality topics only, not the main trainer', pg.status === 200 && pg.text.includes('מדריכה ב') && pg.text.includes('מנהלת איכות') && TOPICS_QA.every((t) => pg.text.includes(t)) && !pg.text.includes(TOPICS_ENV[1]) && !pg.text.includes('כיבוי אש') && !pg.text.includes('מדריך א'));
    start({ s: 'טיוטה', trainer_signed_at: null }); check('it works also before the training is published', (await op('qa_link')).status === 200 && (await get(q)).status === 200);
    start(); check('it is not closed before she signed: said with a reason, nothing written', (await op('close')).text.includes('qa_unsigned') && !w.patches.length);
    check('and no form is filed before she signed', (await op('form0801')).text.includes('qa_unsigned') && !w.puts.length);
    check('no confirmation or no signature: nothing saved', (await post(q, { ok: '' })).status === 400 && (await post(q, { sig: 'x' })).status === 400 && !w.patches.length && !w.ups);
    const ok = await post(q, { name: 'זר', qual: 'זר' }), p = w.patches[0] || {};
    check('signed: only her signature is written, under the name Michael wrote, in a new file', ok.status === 200 && /נשמרה/.test(ok.text) && w.patches.length === 1 && Object.keys(p).sort().join() === 'qa_tr,ts' && p.qa_tr.name === 'מדריכה ב' && p.qa_tr.qual === 'מנהלת איכות' && !!p.qa_tr.at && /sig-jt1-trainer-qa-/.test(p.qa_tr.sig_url) && w.ups.length === 1 && w.ups[0][1] === 'false', [ok.status, p, w.ups]);
    const again = await post(q); check('a second time: the first signature stays', again.status === 200 && /כבר נשמרה/.test(again.text) && w.patches.length === 1 && w.ups.length === 1);
    check('after she signed no new link is made, and the training closes', (await op('qa_link')).text.includes('qa_signed') && (await op('close')).status === 200);
    start(); w.before = () => { w.extra.qa_tr = { ...QA, sig_url: 'u', at: 'z', subj: TOPICS_QA.join('\n') }; }; check('two at once: the second one writes nothing', /כבר נשמרה/.test((await post(q)).text) && !w.patches.length);
    start(); check('the topics changed after the page was opened: nothing is signed', (await post(q, { subj: 'CCP' })).status === 409 && !w.patches.length && !w.ups);
    start({ qa_tr: { ...QA, sig_url: sig('qa'), at: '2027-01-12T06:00:00Z', subj: 'CCP' } }); const re = [qaUnsigned({ ...TALK, ...w.extra }), (await get(q)).text.includes('<form'), (await post(q)).status];
    check('the topics changed after she signed: the old signature does not count, and the same link takes a new one', re[0] && re[1] && re[2] === 200 && w.extra.qa_tr.subj === TOPICS_QA.join('\n') && !qaUnsigned({ ...TALK, ...w.extra }), re);
    { const F = '<!doctype html><title>08.01</title>x', L = F.length; start(); const up = await srv('/api/talk?op=form0801&id=jt1&parts=safety:' + L + ',env:' + L + ',quality:' + L, 'POST', { Authorization: 'Bearer good', 'Content-Type': 'text/html' }, F + F + F);
      check('the forms the browser built are not filed either before she signed', up.status === 409 && up.text.includes('qa_unsigned') && !w.puts.length && !w.mails.length, up); }
    { const F = '<!doctype html><title>08.01</title>x', L = F.length, up = (x) => srv('/api/talk?op=form0801&id=jt1&parts=safety:' + L + ',env:' + L + ',quality:' + L + x, 'POST', { Authorization: 'Bearer good', 'Content-Type': 'text/html' }, F + F + F);
      start({ qa_tr: TALK.qa_tr }); const old = await up('&qa=2027-01-01'), none = await up(''), nof = !w.puts.length, good = await up('&qa=' + encodeURIComponent(TALK.qa_tr.at));
      check('she signed while the browser was building: the old forms are refused, the ones built after it are filed', old.text.includes('qa_changed') && none.text.includes('qa_changed') && nof && good.status === 200 && w.puts.length > 0, [old, none, good.status]);
      start({ video_url: 'https://youtu.be/abcdefghijk' }); const c = await talkCloseStart(ENV, { ...TALK, id: 'jt1', qa_tr: { name: 'x', qual: 'y' }, closed_at: null });
      check('a close on request never starts without the quality trainer signature', /לא חתמה/.test(c.error || '') && !w.puts.length && !w.mails.length, c); }
    for (const x of [null, { ...QA }, { ...QA, sig_url: sig('qa'), at: 'z', subj: 'CCP' }]) { const h = form0801Html(partsOf({ ...TALK, qa_tr: x, trainer_note: 'חיצוני' })[2].talk, READS.slice(0, 2), () => null, 'data:image/png;base64,MAIN', 'data:image/png;base64,QUAL').replace(/data:image\/jpeg[^"]*/g, ''); check('the quality form never carries the main trainer, his signature or his note: ' + (x ? x.subj || 'not signed' : 'no name'), !h.includes('מדריך א') && !h.includes('MAIN') && !h.includes('חיצוני')); }
    { const vid = { video_url: 'https://youtu.be/abcdefghijk' }; start(vid); const a = await fileDigital0801(ENV, 'jt1'), h1 = w.puts.map((x) => x.txt).join(''); start({ ...vid, qa_tr: TALK.qa_tr }); const b = await fileDigital0801(ENV, 'jt1'), h2 = w.puts.map((x) => x.txt).join('');
      check('a training with a video: the running file has no quality form until she signs, then it has', !a.error && !!a.quality_form && !h1.includes('HACCP') && h1.includes('כיבוי אש') && !b.error && !b.quality_form && h2.includes('HACCP'), [a, b.error, h1.length, h2.length]); }
    start({ closed_at: '2027-01-12T10:00:00Z' }); check('a closed training takes no signature', (await get(q)).status === 410 && (await post(q)).status === 410 && !w.ups);
    start({ qa_tr: { ...QA, name: 'אחרת' } }); check('another name in the training: the old link stops', (await get(q)).status === 403 && (await post(q)).status === 403);
    start({ subjects: 'כיבוי אש' }); check('no quality topics: nothing to sign', (await get(q)).status === 403);
    start(); const link = new URL(JSON.parse((await op('link')).text).url).searchParams.get('k');
    check('a worker\'s link is not her link, and hers is not a worker\'s', (await get(link)).status === 403 && (await post(link)).status === 403 && (await srv('/api/talk?k=' + encodeURIComponent(q), 'GET', {})).status !== 200);
    for (const bad of ['', 'jt1', q.slice(0, -2) + 'xx', q.replace('jt1', 'jt2'), '../x.1.y']) check('a broken link: ' + bad.slice(0, 12), (await get(bad)).status === 403);
    const b2 = await pw.chromium.launch(), errs = [];
    for (const vp of [{ width: 390, height: 844, hasTouch: true }, { width: 1366, height: 768 }]) {
      start(); const pp = await b2.newPage({ viewport: { width: vp.width, height: vp.height } }); pp.on('pageerror', (e) => errs.push(String(e)));
      const html = (await get(q)).text; let sent = null;
      await pp.route('**/*', (rt) => { if (rt.request().method() === 'POST') { sent = rt.request().postData(); return rt.fulfill({ body: 'ok' }); } return rt.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); });
      await pp.goto('https://x.example/api/talk?q=1'); await pp.check('input[name=ok]'); const c = await pp.locator('#pad').boundingBox();
      await pp.mouse.move(c.x + 30, c.y + 60); await pp.mouse.down(); await pp.mouse.move(c.x + 150, c.y + 110, { steps: 8 }); await pp.mouse.move(c.x + 220, c.y + 50, { steps: 8 }); await pp.mouse.up();
      if (process.env.QA_SHOT) await pp.screenshot({ path: process.env.QA_SHOT + '-' + vp.width + '.png', fullPage: true });
      const wide = await pp.evaluate(() => document.documentElement.scrollWidth > innerWidth); await pp.click('#go'); await pp.waitForTimeout(300);
      const done = sent ? await srv('/api/talk', 'POST', { 'Content-Type': 'application/x-www-form-urlencoded' }, sent) : {};
      check('signed in a real browser with the mouse, width ' + vp.width, !wide && done.status === 200 && w.patches.length === 1, [wide, done.status]); await pp.close();
    }
    check('no page errors on her page', !errs.length, errs); await b2.close();
  }
  const enc = (s) => new TextEncoder().encode(s), F = '<!doctype html><title>08.01</title>x', L = F.length;
  const spec = 'safety:' + L + ',env:' + L + ',quality:' + L;
  check('the body is cut only when every part is there, in order, a form 08.01, with nothing left over', (f0801Cut(TALK, spec, enc(F + F + F)).list || []).length === 3
    && [[spec, F + F], [spec, F + F + F + 'x'], [spec, F + 'y'.repeat(L) + F], ['safety:' + L + ',env:' + 2 * L, F + F + F], ['env:' + L + ',safety:' + L + ',quality:' + L, F + F + F]].every(([s, b]) => f0801Cut(TALK, s, enc(b)).error === 'parts')
    && f0801Cut({ ...TALK, kind: 'quality' }, spec, enc(F + F + F)).error === 'parts');
  reset(READS.slice(0, 5)); w.extra = { qa_tr: { name: 'מדריכה ב', qual: 'איכות', sig_url: sig('qa'), at: '2027-01-12T06:00:00Z', subj: TOPICS_QA.join('\n') } };
  { const r = await srv('/api/talk', 'POST', { 'Content-Type': 'application/json', Authorization: 'Bearer good' }, JSON.stringify({ op: 'form0801', id: 'jt1' })); check('a small training built on the server: the same three forms, one mail', r.status === 200 && JSON.stringify(filed()) === JSON.stringify(WANT) && w.mails.length === 1, [r.text, filed()]); }
  const all = form0801Html(TALK, READS, () => null, null);
  check('the preview shows the three forms one after the other', (all.match(/<!doctype/g) || []).length === 1 && sheets(all).length === src.reduce((a, h) => a + sheets(h).length, 0), sheets(all).length);
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ crashed: ' + (e && e.stack)); process.exit(1); });

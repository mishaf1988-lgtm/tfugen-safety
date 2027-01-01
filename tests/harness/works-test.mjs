// The weekly works link (05/11/2026, Michael in the questionnaire): maintenance fills the Friday works in a signed
// link, every work becomes a ptw row waiting for Michael's approval, the contractor is checked against ctr, the gas test
// of a confined space and the fire watch of hot work must be in before approval, lock-out / tag-out, attachments
// (by their bytes), closing from the phone (never with a lock open), the Friday's plant representative.
// The 5-minute clock: Wednesday 18:00 the mail (only when works_mail_on), Thursday 12:00 the reminder, Sunday 08:00
// permits not closed. Mocked network, nothing leaves.
import { goTarget } from './_build/_golink.mjs';
import { workerCount, onRequest, makeWorksToken, readWorksToken, fridayOf, CATS, S_PEND, S_CANCEL, S_REJ, S_CLOSED, EMP_LABEL, CHECK_MARK, GATE_MARK, NOTE_LINE, REJ_MARK, kindsIn, ctrKey, ctrIssue,
  parseSafety, buildSafety, OKD_MARK, assess, GAS_LIMITS, worksTick, worksTryMail, worksApproveMail, worksMailNow, permitRun, TRY_PREFIX, mailHtml, mailList, MAIL_SUBJECT, submitText, remindText, openText, MAX_ROWS, DEPTS, fileType, closeCheck, mailDeps, makeOkToken, readOkToken, OK_PREFIX, S_OK, APPROVE_SUBJECT, OKN_MARK, DECIDE_SUBJECT,
  PERMIT_MARK, PERMIT_ERR, PERMIT_TO, PERMIT_SUBJECT, permitHtml, worksPermit, makeSendToken, readSendToken, SEND_PREFIX, askText, ASK_SUBJECT, subNoteSend, waTold, subDue, clashFlags, placeKey, rowToWork, REASK_HOUR } from './_build/works.mjs';
import { readFileSync } from 'fs';
import { readZip, entryText } from './_build/_xlsxpatch.mjs';
import { PDFDocument, PDFName, StandardFonts } from './_build/_pdflib.mjs';
import { SIGN_MARK, FILED_DIR, OD_SAFETY } from './_build/_permit.mjs';
import { makeLinkToken } from './_build/_closelink.mjs';
import { run as morningRun } from './_build/wa-morning.mjs';
import { SITE } from './_build/_site.mjs';
import { isAllowedCaller } from './_build/_shared.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ORIGIN = 'https://tapugan-safety.pages.dev';
const URL0 = ORIGIN + '/api/works';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', META_PHONE_NUMBER_ID: 'pid', META_ACCESS_TOKEN: 'mtok' };
// Thursday 05/11/2026 10:00 Israel; the Friday is 06/11/2026.
let NOW = Date.parse('2026-11-05T08:00:00Z');
const FRI = '2026-11-06';

const db = {};
const resetDb = () => Object.assign(db, { ptw: {}, state: {}, wa: [], mails: [], ptwPosts: 0, patches: [], ctrFail: false, files: {}, approveAfterRead: null });
// The approval mail (05/11/2026) goes through these, never to Graph.
mailDeps.accessToken = async () => ({ token: 'gt', email: 'owner@tapugan.co.il' });
mailDeps.sendMailTo = async (t, to, cc, subj, html, att, opts) => { db.mails.push({ to, cc, subj, html, save: !!(opts && opts.save) }); return true; };
resetDb();
const CTR = [
  { n: 'ט"ס פרויקטים בע"מ', e: '2027-03-01', s: 'פעיל', tr: 'הוכשר', ins: '2027-01-31' },
  { n: 'נגב אקולוגיה', e: '2026-10-01', s: 'פעיל', tr: 'הוכשר' },
];
const sFilter = (u) => {
  const inn = /[?&]s=in\.\(([^)]*)\)/.exec(u), notin = /[?&]s=not\.in\.\(([^)]*)\)/.exec(u), neq = /[?&]s=neq\.([^&]+)/.exec(u);
  if (inn) { const l = decodeURIComponent(inn[1]).split(','); return (s) => l.indexOf(s) >= 0; }
  if (notin) { const l = decodeURIComponent(notin[1]).split(','); return (s) => l.indexOf(s) < 0; }
  if (neq) { const v = decodeURIComponent(neq[1]); return (s) => s !== v; }
  const eq = /[?&]s=eq\.([^&]+)/.exec(u);
  if (eq) { const v = decodeURIComponent(eq[1]); return (s) => s === v; }
  return () => true;
};
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith(SB + '/rest/v1/app_users')) return json([u.includes('michael') ? { role: 'מנהל', active: true } : { role: 'צופה', active: true }]);
  if (u.startsWith(SB + '/rest/v1/ptw')) {
    const ok = sFilter(u);
    if (m === 'GET') {
      const eq = /id=eq\.([^&]+)/.exec(u);
      const like = decodeURIComponent((/id=like\.([^&]+)/.exec(u) || [])[1] || '').replace(/\*$/, '');
      const out = json(Object.values(db.ptw).filter((r) => (eq ? r.id === decodeURIComponent(eq[1]) : r.id.startsWith(like)) && ok(r.s)).sort((a, b) => a.id.localeCompare(b.id)).map((r) => ({ ...r })));
      if (db.approveAfterRead) { db.ptw[db.approveAfterRead].s = 'פתוח'; db.approveAfterRead = null; }  // Michael approves meanwhile
      return out;
    }
    if (m === 'POST') {
      const rows = JSON.parse(init.body);
      if (/on_conflict/.test(u) || rows.some((r) => db.ptw[r.id])) return json({ code: '23505' }, 409);
      db.ptwPosts++; rows.forEach((r) => { db.ptw[r.id] = Object.assign({}, r); }); return new Response(null, { status: 201 });
    }
    if (m === 'PATCH') {
      const ids = decodeURIComponent((/id=in\.\(([^)]*)\)/.exec(u) || /id=eq\.([^&]+)/.exec(u) || [])[1] || '').split(',');
      const b = JSON.parse(init.body); db.patches.push({ ids, b });
      if (db.flipOnPatch && ids.indexOf(db.flipOnPatch) >= 0 && 'safety' in b) { db.ptw[db.flipOnPatch].s = S_PEND; db.flipOnPatch = null; }
      if ('id' in b) return json({ message: 'id must not change' }, 400);
      const hit = [];
      ids.forEach((id) => { if (db.ptw[id] && ok(db.ptw[id].s)) { Object.assign(db.ptw[id], b); hit.push({ ...db.ptw[id] }); } });
      const pref = String((init.headers && (init.headers.Prefer || init.headers.prefer)) || '');
      return /return=representation/.test(pref) ? json(hit) : new Response(null, { status: 204 });
    }
  }
  if (u.startsWith(SB + '/rest/v1/ctr')) return db.ctrFail ? json({ message: 'down' }, 500) : json(CTR);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'POST') {
      const ign = /ignore-duplicates/.test((init.headers && init.headers.Prefer) || ''), done = [];
      JSON.parse(init.body).forEach((r) => { if (ign && r.key in db.state) return; db.state[r.key] = r.value; done.push(r); });
      return /return=representation/.test((init.headers && init.headers.Prefer) || '') ? json(done) : new Response(null, { status: 201 });
    }
    if (m === 'PATCH') {
      const k = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || ''), v = /value=eq\.([^&]*)/.exec(u);
      if (!(k in db.state) || (v && db.state[k] !== decodeURIComponent(v[1]))) return json([]);
      if (db.casRace) { db.casRace = false; db.state[k] = JSON.parse(init.body).value; return json([]); }
      db.state[k] = JSON.parse(init.body).value; return json([{ key: k, value: db.state[k] }]);
    }
    const one = /key=eq\.([^&]+)/.exec(u), many = /key=in\.\(([^)]*)\)/.exec(u);
    if (one) { const k = decodeURIComponent(one[1]); return json(k in db.state ? [{ key: k, value: db.state[k] }] : []); }
    if (many) return json(decodeURIComponent(many[1]).split(',').filter((k) => k in db.state).map((k) => ({ key: k, value: db.state[k] })));
    return json([]);
  }
  if (u === SB + '/rest/v1/rpc/guess_hit') { const k = JSON.parse(init.body).p_key; db.guess = db.guess || {}; db.guess[k] = (db.guess[k] || 0) + 1; return json(db.guess[k]); }
  if (u.startsWith(SB + '/rest/v1/notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000001' } } }]);
  if (u.startsWith(SB + '/rest/v1/')) return json([]);
  if (u.startsWith(SB + '/storage/v1/object/list/incidents-photos')) {
    const pre = JSON.parse(init.body).prefix;
    if (db.staleList) { db.staleList = false; return json([]); }
    return json(Object.keys(db.files).filter((p) => p.startsWith(pre)).map((p) => ({ name: p.slice(pre.length), metadata: { size: db.files[p].size } })));
  }
  if (u.startsWith(SB + '/storage/v1/object/sign/incidents-photos')) return json(JSON.parse(init.body).paths.map((p) => ({ path: p, signedURL: '/object/sign/incidents-photos/' + p + '?token=t' })));
  if (u.startsWith(SB + '/storage/v1/object/incidents-photos/') && m === 'DE' + 'LETE') { delete db.files[decodeURIComponent(u.slice((SB + '/storage/v1/object/incidents-photos/').length))]; return json({}); }
  if (u.startsWith(SB + '/storage/v1/object/incidents-photos/') && m === 'POST') {
    const p = decodeURIComponent(u.slice((SB + '/storage/v1/object/incidents-photos/').length));
    db.files[p] = { size: init.body.length, type: init.headers['Content-Type'] }; return json({ Key: p });
  }
  if (u === SB + '/auth/v1/user') { const tok = init.headers.Authorization.replace('Bearer ', ''); return tok === 'admin' || tok === ADMIN2 || tok === ADMIN1 || (ADMIN_ALSO && tok === ADMIN_ALSO) ? json({ id: 'u0', email: SITE.adminEmail }) : tok === 'good' ? json({ id: 'u1', email: 'michael@tfugen.local' }) : json({ id: 'u2', email: 'viewer@tfugen.local' }); }
  if (u.startsWith('https://graph.facebook.com/')) { db.wa.push(JSON.parse(init.body)); return json({ messages: [{ id: 'wamid.' + db.wa.length }] }); }
  return json({ error: 'unexpected ' + u }, 599);
};
const realNow = Date.now; Date.now = () => NOW;
const open = async (u) => { const r = await onRequest({ request: new Request(u), env: ENV }); return { st: r.status, h: await r.text(), r }; };
const WEEKF = [['f_w_week_rep', 'יוסי לוי'], ['f_w_week_rph', '050-7654321']];
const post = async (fields, opts) => {
  const p = new URLSearchParams();
  for (const [k, v] of (opts && opts.noWeek ? [] : WEEKF).concat(fields)) p.append(k, v);
  const r = await onRequest({ request: new Request(URL0, { method: 'POST', body: p.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: ENV });
  return { st: r.status, h: await r.text() };
};
const tok = await makeWorksToken(ENV, FRI, NOW);
const waText = (b) => (b && (b.text ? b.text.body : (b.interactive ? b.interactive.body.text : JSON.stringify(b.template || b)))) || '';
const work = (i, o) => Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k + '_' + i, x]) : [[k + '_' + i, v]]));
const W1 = { rid: '', desc: 'חדר אנרגיה: החלפת מד ספיקה 6 אינץ\' עם במת הרמה; החלפת מלכודת קיטור, ריתוך', area: 'חדר אנרגיה', dep: '', who: 'ctr', con: 'ט.ס פרויקטים', sup: 'נחום', ph: '050-1234567', wkr: 'יוסי, דני', ts: '07:00', te: '13:00', cat: ['hgt', 'hot'] };
const W2 = { rid: '', desc: 'מחלקת קילוף: ניקוי מיכל לחץ קיטור', area: 'קילוף', who: 'ctr', con: 'נגב אקולוגיה', sup: 'שלומי', ts: '06:00', te: '10:00', cat: ['cnf'] };
const W3 = { rid: '', desc: 'החלפת נורה במשרד', who: 'emp', sup: 'אלינה' };
// chk: {kind: [measure indexes]}, fld: {kind: {field: value}}
const fieldsOf = (i, w, chk, fld) => {
  const o = Object.assign({}, w); delete o.cat;
  const out = work(i, o).concat((w.cat || []).map((k) => ['cat_' + i, k]));
  Object.entries(chk || {}).forEach(([k, arr]) => arr.forEach((j) => out.push(['chk_' + i + '_' + k, String(j)])));
  Object.entries(fld || {}).forEach(([k, o2]) => Object.entries(o2).forEach(([f, v]) => out.push(['f_' + i + '_' + k + '_' + f, v])));
  return out;
};
const GAS = { o2: '20.9', lel: '0', h2s: '0', co: '2', gat: '06:45', gby: 'שלומי', att: 'דני', rsc: 'חבל חילוץ וחצובה ליד הפתח' };

console.log('\n1. the token');
check('a token for a Friday reads back as that Friday', (await readWorksToken(ENV, tok, NOW)).id === FRI);
check('expired after 8 days', (await readWorksToken(ENV, tok, NOW + 9 * 86400000)).error === 'expired');
check('a token signed for another purpose (talk) is refused', (await readWorksToken(ENV, await makeLinkToken(ENV, 'talk-link:v1:', FRI, 8, NOW), NOW)).error === 'bad');
check('a works token whose id is not a date is refused', (await readWorksToken(ENV, await makeLinkToken(ENV, 'works-link:v1:', 'abc', 8, NOW), NOW)).error === 'bad');
check('a forged signature is refused', (await readWorksToken(ENV, tok.slice(0, -2) + 'xx', NOW)).error === 'bad');
check('the Friday of the week: Thursday -> tomorrow, Friday -> today, Saturday -> next week',
  fridayOf(new Date('2026-11-05T08:00:00Z')) === FRI && fridayOf(new Date('2026-11-06T08:00:00Z')) === FRI && fridayOf(new Date('2026-11-07T08:00:00Z')) === '2026-11-13');

console.log('\n2. the page');
let p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('opens 200, RTL Hebrew, the Friday in DD/MM/YYYY', p.st === 200 && p.h.includes('dir="rtl"') && p.h.includes('lang="he"') && p.h.includes('06/11/2026'), p.st);
check('mobile first: viewport, no-store, CSP with a nonce, no framing', p.h.includes('width=device-width') && p.r.headers.get('cache-control') === 'no-store' && /script-src 'nonce-[0-9a-f]{24}'/.test(p.r.headers.get('content-security-policy')) && p.r.headers.get('x-frame-options') === 'DENY');
check('all 8 kinds of the permit form with their measures', CATS.length === 8 && CATS.every((c) => p.h.includes(c.t)) && p.h.includes('קו חיים תקין') && p.h.includes('בדיקה סופית 30 דקות אחרי הסיום'));
check('the gas test, attendant and rescue plan under confined space; the fire watch under hot work; lock-out / tag-out', ['f_0_cnf_o2', 'f_0_cnf_lel', 'f_0_cnf_h2s', 'f_0_cnf_co', 'f_0_cnf_gat', 'f_0_cnf_gby', 'f_0_cnf_att', 'f_0_cnf_rsc', 'f_0_hot_fw', 'f_0_loto_pts', 'f_0_loto_lby', 'f_0_loto_rby', 'f_0_loto_rat', 'chk_0_loto'].every((n) => p.h.includes('name="' + n + '"')));
check('the Friday: plant representative and his phone; no first-aider field (Michael 05/11/2026)', p.h.includes('name="f_w_week_rep"') && p.h.includes('name="f_w_week_rph"') && !p.h.includes('name="f_w_week_aid"'));
check('the contractor list comes from ctr (datalist)', p.h.includes('<datalist id="ctrl">') && p.h.includes('נגב אקולוגיה'));
check('departments from SITE in a select, plus a free place field', DEPTS.length >= 5 && DEPTS.every((d) => p.h.includes('<option>' + d + '</option>')) && p.h.includes('name="area_0"'));
check('add-row template, a "no works" box, one list submit', p.h.includes('<template id="tpl">') && p.h.includes('name="none"') && (p.h.match(/type="submit" id="go"/g) || []).length === 1);
check('the page has only keyboard characters of its own (no long dash)', !/[–—…]/.test(p.h));
check('a bad token: 403 in Hebrew', (await open(URL0 + '?k=xx.yy.zz')).st === 403);
const expired = await open(URL0 + '?k=' + encodeURIComponent(await makeWorksToken(ENV, FRI, NOW - 9 * 86400000)));
check('an expired token: 403 "the link expired"', expired.st === 403 && expired.h.includes('הקישור פג'), expired.st);
check('a Friday already past with nothing in it: closed (410)', (await open(URL0 + '?k=' + encodeURIComponent(await makeWorksToken(ENV, '2026-10-30', NOW)))).st === 410);

console.log('\n3. the keywords');
check('welding / lift platform / tank / roof / crane / panel / isolation / solvent each name their kind', kindsIn('ריתוך צנרת').join() === 'hot' && kindsIn('עם במת הרמה').join() === 'hgt' && kindsIn('ניקוי מיכל').join() === 'cnf'
  && kindsIn('תיקון על הגג').join() === 'rof' && kindsIn('הרמה עם מנוף').join() === 'lft' && kindsIn('תיקון לוח').join() === 'elc' && kindsIn('נעילת מגוף').join() === 'eng' && kindsIn('ניקוי עם ממס').join() === 'chm');
check('pairs that must not match: "avur" (for) is not a pit, "mitachat" is not electrical, plain painting is nothing', kindsIn('עבור המחלקה').length === 0 && kindsIn('צביעת קיר מתחת לחלון').length === 0 && kindsIn('החלפת נורה במשרד').length === 0);
check('hot and ammonia lines are isolation work (24/12/2026)', ['החלפת אטם קיטור', 'פירוק ברז בקו שמן חם', 'תיקון נזילה בצנרת שמן תרמי', 'החלפת משאבת אמוניה', 'ניקוז קו שמן והחלפת משאבה', 'פתיחת מגוף בקו השמן', 'החלפת אטמים במשאבת שמן', 'טיפול בחדר הדוודים', 'תיקון קו מים חמים', 'נזילה בצינור השמן החם', 'בידוד צנרת שמן', 'טיפול בדוד שמן'].every((t) => kindsIn(t).join() === 'eng'));
check('and what is not one of them stays quiet: a sink tap, a metal shelf, a fridge gasket, washing with hot water, a man named David', ['החלפת ברז בכיור', 'התקנת מדף ברזל', 'החלפת אטם בדלת מקרר', 'שטיפה במים חמים', 'לתאם עם דוד', 'לתאם עם דודי', 'החלפת שמן למלגזה', 'צביעת צנרת'].every((t) => kindsIn(t).length === 0));
check('steam welding names both kinds', kindsIn('ריתוך צינור קיטור').join() === 'hot,eng');
check('isolation without the zero-energy tick: a yellow note, not a block', (() => { const l = { pts: 'מגוף 3', lby: 'נחום' }; const a = assess({ chk: { eng: { items: [0] }, loto: { ...l, items: [] } }, files: 0 }, ['eng']), b = assess({ chk: { eng: { items: [0] }, loto: { ...l, items: [0] } }, files: 0 }, ['eng']); return a.gate.length === 0 && a.notes.length === 1 && /אפס אנרגיה/.test(a.notes[0]) && b.notes.length === 0; })());
check('prefix letters: "u-ve-ritukh", "la-gag"', kindsIn('ובריתוך').join() === 'hot' && kindsIn('עלייה לגג').join() === 'rof');

console.log('\n4. the contractor check');
check('the name matches without quotes, dots or Ltd', ctrKey('ט.ס פרויקטים') === ctrKey('ט"ס פרויקטים בע"מ'));
check('a valid contractor: no flag', ctrIssue('ט.ס פרויקטים', CTR, FRI) === '');
check('an expired agreement: flagged with the date', /פג ב-01\/10\/2026/.test(ctrIssue('נגב אקולוגיה', CTR, FRI)));
check('not in the register: flagged', /לא במרשם הקבלנים/.test(ctrIssue('קבלן חדש', CTR, FRI)));
// 15/11/2026 (Michael in the interview: "contractor insurance", "a red flag, you decide"; "a clash in the same area")
check('insurance: no date = no insurance flag (Michael: only where needed), an expired one = flagged with the date, a valid one = nothing',
  !/\u05d1\u05d9\u05d8\u05d5\u05d7/.test(ctrIssue('נגב אקולוגיה', CTR, FRI))
  && /\u05d4\u05d1\u05d9\u05d8\u05d5\u05d7 \u05e4\u05d2 \u05d1-01\/09\/2026/.test(ctrIssue('ט.ס פרויקטים', [{ ...CTR[0], ins: '2026-09-01' }], FRI))
  && ctrIssue('ט.ס פרויקטים', CTR, FRI) === '');
{
  const W = (cats, dep, area, ds, de) => ({ cats, dep, area, ds, de: de || ds, flags: [], desc: cats.join('+') + ' work' });
  let r = clashFlags([W(['hot'], 'אחזקה', '', '2026-11-20'), W(['cnf'], 'אחזקה', '', '2026-11-20')]);
  check('clash: hot work and a confined space in the same department on the same day: a flag on both, naming the other work by its description (security review: the list number can change)',
    r[0].flags.length === 1 && r[1].flags.length === 1 && /"cnf work"$/.test(r[0].flags[0]) && /"hot work"$/.test(r[1].flags[0]), r.map((x) => x.flags));
  r = clashFlags([W(['hot'], 'אחזקה', '', '2026-11-18', '2026-11-20'), W(['cnf'], 'אחזקה', '', '2026-11-20', '2026-11-21')]);
  check('clash: overlapping days count', r[0].flags.length === 1);
  r = clashFlags([W(['hot'], 'אחזקה', '', '2026-11-18'), W(['cnf'], 'אחזקה', '', '2026-11-20')]);
  check('no clash: other days', !r[0].flags.length && !r[1].flags.length);
  r = clashFlags([W(['hot'], 'אחזקה', '', '2026-11-20'), W(['cnf'], 'ייצור', '', '2026-11-20')]);
  check('no clash: another department', !r[0].flags.length);
  r = clashFlags([W(['hot', 'cnf'], 'אחזקה', '', '2026-11-20')]);
  check('one work that is both: not a clash with itself', !r[0].flags.length);
  r = clashFlags([W(['hot'], '', 'מיכל 3, קומה ב', '2026-11-20'), W(['cnf'], '', 'מיכל 3 קומה ב', '2026-11-20'), W(['cnf'], '', '', '2026-11-20')]);
  check('no department: the place typed, cleaned, is compared; an empty place never clashes', r[0].flags.length === 1 && r[1].flags.length === 1 && !r[2].flags.length && placeKey('A-b, (c)') === 'a b c');
  r = clashFlags([W(['hot'], 'אחזקה', '', '2026-11-20'), W(['hgt'], 'אחזקה', '', '2026-11-20')]);
  check('no clash: hot work and work at height', !r[0].flags.length);
}

console.log('\n5. submit');
resetDb();
let r = await post([['k', tok]].concat(fieldsOf(0, W1, { hgt: [0, 1, 4], hot: [0, 1, 2] }, { hot: { fw: 'משה' } }), fieldsOf(1, W2, {})));
check('200 "sent for approval"', r.st === 200 && r.h.includes('נשלח לאישור') && r.h.includes('נשלחו 2 עבודות'), [r.st, r.h.slice(0, 300)]);
const ids = Object.keys(db.ptw).sort();
check('two ptw rows, stable ids wk-<friday>-1/2, one insert', ids.join() === 'wk-2026-11-06-1,wk-2026-11-06-2' && db.ptwPosts === 1, ids);
let a = db.ptw['wk-2026-11-06-1'], b = db.ptw['wk-2026-11-06-2'];
check('pending approval, dates = the Friday, times, contractor, responsible', a.s === S_PEND && a.ds === FRI && a.de === FRI && a.ts === '07:00' && a.te === '13:00' && a.con === 'ט.ס פרויקטים' && a.sup === 'נחום' && a.ph === '050-1234567', a);
check('types in the app\'s names, in the form\'s order', a.types === 'עבודות חמות, עבודה בגובה', a.types);
check('the ticked measures are kept per kind, with the fire watch', a.safety.includes('עבודה בגובה: רתמת בטיחות; קסדה; פיגום עם אישור') && a.safety.includes('עבודות חמות: היתר עבודה בחום; הרחקת חומרים דליקים לרדיוס 10 מטר או כיסוי בשמיכת ריתוך; מטף כיבוי באתר; צופה האש (שם): משה'), a.safety);
const pa = parseSafety(a.safety);
// 01/01/2027: the hot-work measure got its 10 metres; a permit saved with the old wording keeps the tick
check('a permit saved with the old wording of a measure keeps its tick', JSON.stringify(parseSafety('עבודות חמות: היתר עבודה בחום; הרחקת חומרים דליקים; מטף כיבוי באתר').chk.hot.items) === '[0,1,2]' && a.safety.includes('לרדיוס 10 מטר'), parseSafety('עבודות חמות: היתר עבודה בחום; הרחקת חומרים דליקים; מטף כיבוי באתר').chk.hot);
check('...and read back the same (the page that opens again)', JSON.stringify(pa.chk.hgt.items) === '[0,1,4]' && JSON.stringify(pa.chk.hot.items) === '[0,1,2]' && pa.chk.hot.fw === 'משה', pa);
check('the Friday\'s representative and phone are on every work (no first-aider, Michael 05/11/2026)', pa.chk.week && pa.chk.week.rep === 'יוסי לוי' && pa.chk.week.rph === '050-7654321' && !pa.chk.week.aid && !parseSafety(b.safety).chk.week.aid);
// 24/12/2026: W1 replaces a steam trap and nobody ticked isolation: that is the one red flag, and it does not block.
check('a valid contractor, fire watch given: the one red flag is the steam trap with no isolation, nothing missing for approval', a.safety.split(CHECK_MARK).length === 2 && a.safety.includes(CHECK_MARK.trim() + ' בתיאור יש ניתוק אנרגיה, ולא סומן') && !a.safety.includes(GATE_MARK), a.safety);
check('a height work with no attachment: a yellow note, not a block', a.safety.includes(NOTE_LINE + 'לא צורפו אישורים'), a.safety);
check('expired contractor and a kind with no measure: red flags', b.safety.includes(CHECK_MARK) && b.safety.includes('פג ב-01/10/2026') && b.safety.includes('חלל מוקף: לא סומן אף אמצעי'), b.safety);
check('confined space without a gas test: missing for approval, naming what', b.safety.includes(GATE_MARK + 'חלל מוקף: חסרה בדיקת גזים מלאה (חמצן O2 (%)'), b.safety);
check('the sign-off fields stay empty for stage B', !('sg1n' in a) && !('sg4n' in a));
check('Michael gets one WhatsApp with counts, the red flag and the app link', db.wa.length === 1 && /התקבלה: 2 עבודות/.test(waText(db.wa[0])) && /נגב אקולוגיה/.test(waText(db.wa[0])) && /חסרה בדיקת גזים/.test(waText(db.wa[0])) && waText(db.wa[0]).includes('/#ptw'), db.wa.map(waText));
check('works_sub notes the Friday', JSON.parse(db.state.works_sub).friday === FRI);

console.log('\n5h. a send kept for Sunday is not "told" (retro 08/11/2026)');
{ const t0 = '2026-11-06T08:00:00.000Z', ms0 = Date.parse(t0);
  check('held: held_at, notified_at stays empty', (() => { const x = subNoteSend({ notified_at: null }, { ok: true, via: 'held', held: true }, t0); return x.held_at === t0 && !x.notified_at; })());
  check('sent: notified_at', subNoteSend({}, { ok: true }, t0).notified_at === t0);
  check('failed: neither', (() => { const x = subNoteSend({}, { ok: false }, t0); return !x.notified_at && !x.held_at; })());
  check('waTold: sent yes; held, duplicate, failed no', waTold({ ok: true }) && !waTold({ ok: true, via: 'held', held: true }) && !waTold({ ok: true, via: 'dup', duplicate: true }) && !waTold({ ok: false }) && !waTold(null));
  check('due: another Friday or nothing before', subDue(null, FRI, ms0) && subDue({ friday: '2026-10-30', held_at: t0 }, FRI, ms0));
  check('not due within the gap after a held send', !subDue({ friday: FRI, held_at: t0 }, FRI, ms0 + 60000));
  check('due after the gap', subDue({ friday: FRI, held_at: t0 }, FRI, ms0 + 16 * 60000) && subDue({ friday: FRI }, FRI, ms0)); }

console.log('\n5b. approval from the mail (Michael 05/11/2026: "a mail with approve buttons")');
{ const am = db.mails.filter((x) => x.subj === APPROVE_SUBJECT(FRI, false));
  check('one approval mail, to the connected mailbox only, both works, a button each', am.length === 1 && am[0].to.join() === 'owner@tapugan.co.il' && !am[0].cc.length && (am[0].html.match(/\/go\/ok\//g) || []).length === 2 && am[0].html.includes('נגב אקולוגיה'), am.map((x) => x.subj));
  check('the mail shows the red flag and the "missing before approval" line, right-to-left', /פג ב-01\/10\/2026/.test(am[0].html) && /חסרה בדיקת גזים/.test(am[0].html) && /^<div dir="rtl" style="direction:rtl;text-align:right;/.test(am[0].html));
  const toks = [...am[0].html.matchAll(/\/go\/ok\/([^"&]+)/g)].map((x) => decodeURIComponent(x[1]));
  check('each button is a token for its own row, with its own prefix', (await readOkToken(ENV, toks[0], NOW)).id === 'wk-2026-11-06-1' && (await readOkToken(ENV, toks[1], NOW)).id === 'wk-2026-11-06-2');
  check('the weekly-list token is refused as an approval token, and an approval token is no list link', (await readOkToken(ENV, tok, NOW)).error && (await readWorksToken(ENV, toks[0], NOW)).error);
  const forged = await makeLinkToken(ENV, OK_PREFIX, 'ctr26-1', 8, NOW);
  check('a token for a row that is not a weekly work: refused', (await readOkToken(ENV, forged, NOW)).error === 'bad');
  const pg = await open(URL0 + '?a=' + encodeURIComponent(toks[0]));
  check('opening the button (GET, as mail scanners do) only shows the work: nothing changes', pg.st === 200 && pg.h.includes('מאשר את תחילת העבודה') && db.ptw['wk-2026-11-06-1'].s === S_PEND);
  const pg2 = await open(URL0 + '?a=' + encodeURIComponent(toks[1]));
  check('a work missing a gas test: no approve button, reject only', pg2.st === 200 && !pg2.h.includes('value="approve"') && pg2.h.includes('value="reject"'));
  const decide = async (t, act, why) => { const body = new URLSearchParams({ op: 'decide', a: t, act, why: why || '' }).toString(); const r = await onRequest({ request: new Request(URL0, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'content-length': String(body.length) } }), env: ENV }); return { st: r.status, h: await r.text() }; };
  let r = await decide(toks[1], 'approve');
  check('approving it anyway (a forged POST): refused, still pending', r.st === 409 && db.ptw['wk-2026-11-06-2'].s === S_PEND, r.st);
  r = await decide(toks[1], 'reject', '');
  check('a reject with no reason: refused', r.st === 400 && db.ptw['wk-2026-11-06-2'].s === S_PEND);
  const nm0 = db.mails.length;
  r = await decide(toks[1], 'reject', 'חסרה בדיקת גזים, להשלים');
  check('a reject with a reason: rejected, the reason is first in safety for the link', r.st === 200 && db.ptw['wk-2026-11-06-2'].s === S_REJ && db.ptw['wk-2026-11-06-2'].safety.startsWith(REJ_MARK + 'חסרה בדיקת גזים, להשלים'), db.ptw['wk-2026-11-06-2'].s);
  { const m = db.mails.slice(nm0);
    check('notes back to maintenance: one mail, a trial to Michael only while the weekly mail is off, the notes and the week link', m.length === 1 && m[0].to.join() === 'owner@tapugan.co.il' && m[0].subj.indexOf(TRY_PREFIX + 'לתיקון: ') === 0 && m[0].subj.includes('(יום שישי 06/11/2026)') && m[0].html.includes('חסרה בדיקת גזים, להשלים') && m[0].html.includes('/go/works/') && /^<div dir="rtl"/.test(m[0].html), m.map((x) => x.subj));
    check('...the page says where it went', r.h.includes('נשלח מייל ל: owner@tapugan.co.il')); }
  db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il'], cc: ['boss@tapugan.co.il'] });
  const np = db.patches.length;
  r = await decide(toks[0], 'approve');
  const last = db.patches[np];
  check('approve: open, only while pending (the update is filtered by status), the approval day first in safety', r.st === 200 && db.ptw['wk-2026-11-06-1'].s === S_OK && last && Object.keys(last.b).join() === 's,safety' && last.b.safety.startsWith(OKD_MARK), [r.st, last]);
  { const m = db.mails[db.mails.length - 1];
    check('approve while the weekly mail is on: to the maintenance list with its copy, not a trial', m.to.join() === 'worker14@tapugan.co.il' && m.cc.join() === 'boss@tapugan.co.il' && m.subj.indexOf(TRY_PREFIX) !== 0 && m.subj.indexOf('אושרה: ') === 0, m && [m.to, m.subj]); }
  r = await decide(toks[0], 'approve');
  check('a second click: "already handled", nothing written', r.st === 409 && db.patches.length === np + 1);
  delete db.state.works_mail_on; delete db.state.works_mail_to;
  db.ptw['wk-2026-11-06-1'].s = S_PEND;
  r = await decide(toks[0], 'approve', 'לגדר את האזור; עובד נוסף צופה');
  check('approve with notes: open, the notes first in safety, the link shows them', r.st === 200 && db.ptw['wk-2026-11-06-1'].s === S_OK && db.ptw['wk-2026-11-06-1'].safety.startsWith(OKN_MARK + 'לגדר את האזור') && parseSafety(db.ptw['wk-2026-11-06-1'].safety).okn.includes('עובד נוסף צופה') && buildSafety(parseSafety(db.ptw['wk-2026-11-06-1'].safety)).startsWith(OKN_MARK), db.ptw['wk-2026-11-06-1'].safety);
  check('...and the mail carries the notes', db.mails[db.mails.length - 1].html.includes('הערות הממונה: </b>לגדר את האזור'));
  db.ptw['wk-2026-11-06-2'].s = S_PEND; db.ptw['wk-2026-11-06-2'].ver = '2026-11-05T08:00:00Z';
  const pv = await open(URL0 + '?a=' + encodeURIComponent(toks[1]));
  check('the page carries the version it showed', pv.h.includes('name="v" value="2026-11-05T08:00:00Z"'));
  const decideV = async (t, v) => { const body = new URLSearchParams({ op: 'decide', a: t, act: 'reject', why: 'x', v }).toString(); const rr = await onRequest({ request: new Request(URL0, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'content-length': String(body.length) } }), env: ENV }); return rr.status; };
  check('maintenance changed the work after the page opened: no decision, "open it again"', (await decideV(toks[1], '2026-11-05T07:00:00Z')) === 409 && db.ptw['wk-2026-11-06-2'].s === S_PEND);
  delete db.ptw['wk-2026-11-06-2'].ver;
  r = await decide(toks[0].slice(0, -2) + 'zz', 'approve');
  check('a tampered token: refused', r.st === 403);
  db.ptw['wk-2026-11-06-1'].s = S_PEND; db.ptw['wk-2026-11-06-2'].s = S_PEND; db.ptw['wk-2026-11-06-2'].safety = db.ptw['wk-2026-11-06-2'].safety.split('\n').filter((x) => x.indexOf(REJ_MARK) !== 0).join('\n'); }

console.log('\n6. the page opens again, resubmit updates');
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('shows what was sent, editable, with the row numbers and the Friday\'s details', p.h.includes('הרשימה כבר נשלחה') && p.h.includes('ט.ס פרויקטים') && p.h.includes('name="rid_0" value="1"') && p.h.includes('name="rid_1" value="2"') && p.h.includes('value="יוסי לוי"') && !p.h.includes('f_w_week_aid'));
check('the ticked measures are ticked again', /name="chk_0_hgt" value="0" checked/.test(p.h) && /name="chk_0_hot" value="2" checked/.test(p.h) && p.h.includes('value="משה"'));
check('what is missing shows on the page', p.h.includes('חסר לפני אישור: חלל מוקף'));
check('a saved work offers attachments (its own small form)', p.h.includes('<form id="fu2"') && p.h.includes('form="fu2"'));
r = await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W1, { rid: '1' }), { hgt: [0, 1, 4], hot: [0, 1, 2] }, { hot: { fw: 'משה' } }), fieldsOf(1, Object.assign({}, W2, { rid: '2' }), { cnf: [0, 1, 2] }, { cnf: GAS })));
b = db.ptw['wk-2026-11-06-2'];
check('the gas test filled: kept, and the work is no longer blocked', r.st === 200 && !b.safety.includes(GATE_MARK) && parseSafety(b.safety).chk.cnf.o2 === '20.9' && parseSafety(b.safety).chk.cnf.rsc === GAS.rsc, b.safety);
check('thresholds are on (Michael approved 05/11/2026)', GAS_LIMITS.on === true);
GAS_LIMITS.on = false;
check('with the thresholds off: an O2 of 15 is recorded, not red', assess({ chk: { cnf: Object.assign({}, GAS, { o2: '15' }) }, files: 1 }, ['cnf']).red.length === 0);
GAS_LIMITS.on = true;
check('with the thresholds on: O2 15 / LEL 12 / CO 30 are red, 20.9 / 0 / 2 are not', assess({ chk: { cnf: Object.assign({}, GAS, { o2: '15', lel: '12', co: '30' }) }, files: 1 }, ['cnf']).red.length === 3 && assess({ chk: { cnf: GAS }, files: 1 }, ['cnf']).red.length === 0);
// 03/12/2026 (WK-0412-1: "no work alone" ticked with one worker, and no hours): a contradiction blocks the approval.
{
  const LONE = { chk: { rof: { items: [0, 2] } }, files: 1 }, NOLONE = { chk: { rof: { items: [0, 1] } }, files: 1 };
  const hasGate = (r, re) => r.gate.some((g) => re.test(g));
  check('no work alone ticked + one worker: blocked', hasGate(assess(LONE, ['rof'], { wkr: 'נחום', ts: '08:00', te: '12:00' }), /יחיד/));
  check('no work alone ticked + no worker listed: blocked', assess(LONE, ['rof'], { wkr: '', ts: '08:00', te: '12:00' }).gate.length === 1);
  check('no work alone ticked + two workers (comma, newline): not blocked', assess(LONE, ['rof'], { wkr: 'נחום, דני', ts: '08:00', te: '12:00' }).gate.length === 0 && assess(LONE, ['rof'], { wkr: 'נחום\nדני', ts: '08:00', te: '12:00' }).gate.length === 0);
  check('two workers joined by vav or ampersand: not blocked (retro 06/12/2026)', ['נחום ו דני', 'נחום & דני'].every((n) => assess(LONE, ['rof'], { wkr: n, ts: '08:00', te: '12:00' }).gate.length === 0) && workerCount('נחום') === 1);
  check('a single name that starts with vav stays one worker, so the gate still blocks (challenger 06/12/2026)', ['אבי ויקטור כהן', 'אבי ורד', 'אבי בן ויקטור'].every((n) => workerCount(n) === 1));
  check('one worker without the tick: not blocked', assess(NOLONE, ['rof'], { wkr: 'נחום', ts: '08:00', te: '12:00' }).gate.length === 0);
  check('the same name twice is one worker', assess(LONE, ['rof'], { wkr: 'נחום, נחום', ts: '08:00', te: '12:00' }).gate.length === 1);
  check('no hours: blocked (start or end missing)', assess(NOLONE, ['rof'], { wkr: 'נחום', ts: '', te: '' }).gate.length === 1 && assess(NOLONE, ['rof'], { wkr: 'נחום', ts: '08:00', te: '' }).gate.length === 1);
  check('both contradictions are two lines', assess(LONE, ['rof'], { wkr: 'נחום', ts: '', te: '' }).gate.length === 2);
  check('without the work (old callers): nothing new', assess(LONE, ['rof']).gate.length === 0);
  const oldRow = { id: 'wk-2026-12-04-1', num: 'WK-0412-1', s: S_PEND, con: EMP_LABEL, sup: 'נחום', wkr: 'נחום', ts: '', te: '', safety: buildSafety({ blocks: ['rof'], chk: { rof: { items: [2] } }, files: 0, flags: [], gate: [], notes: [], rej: '' }), desc: 'x' };
  check('a pending row saved before the gate existed is blocked when read', rowToWork(oldRow, '2026-12-04').st.gate.length === 2 && rowToWork(Object.assign({}, oldRow, { s: S_CLOSED }), '2026-12-04').st.gate.length === 0);
}
check('a change within 15 minutes: no second WhatsApp', db.wa.length === 1, db.wa.length);
db.ptw['wk-2026-11-06-1'].s = 'פתוח';
r = await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W1, { rid: '1', desc: 'שונה אחרי אישור' }), {}), fieldsOf(5, W3, {})));
check('resubmit 200', r.st === 200, [r.st, r.h.slice(0, 300)]);
check('the approved row is not changed', db.ptw['wk-2026-11-06-1'].desc.indexOf('שונה') < 0 && db.ptw['wk-2026-11-06-1'].s === 'פתוח');
check('the removed row is cancelled, not deleted', db.ptw['wk-2026-11-06-2'].s === S_CANCEL, db.ptw['wk-2026-11-06-2']);
check('the new row takes a new number (3), employee work', db.ptw['wk-2026-11-06-3'] && db.ptw['wk-2026-11-06-3'].con === EMP_LABEL && db.ptw['wk-2026-11-06-3'].s === S_PEND, Object.keys(db.ptw));
db.ptw['wk-2026-11-06-3'].s = S_REJ; db.ptw['wk-2026-11-06-3'].safety = REJ_MARK + 'חסר מספר נייד\n' + db.ptw['wk-2026-11-06-3'].safety;
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('a rejected work shows the reason on the page', p.h.includes('נדחתה: חסר מספר נייד'));
r = await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W3, { rid: '3', ph: '0521111111' }), {})));
check('a fixed rejected work is pending again, the same id', db.ptw['wk-2026-11-06-3'].s === S_PEND && db.ptw['wk-2026-11-06-3'].ph === '0521111111' && !db.ptw['wk-2026-11-06-3'].safety.includes(REJ_MARK), db.ptw['wk-2026-11-06-3']);
db.approveAfterRead = 'wk-2026-11-06-3';
r = await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W3, { rid: '3', desc: 'שינוי ברגע האישור' }), {})));
check('an approval that lands between read and write is kept (the update is filtered by status)', db.ptw['wk-2026-11-06-3'].s === 'פתוח' && db.ptw['wk-2026-11-06-3'].desc.indexOf('שינוי') < 0, db.ptw['wk-2026-11-06-3']);

console.log('\n7. validation (content is data)');
resetDb();
const bad = async (extra, label, opts) => { const x = await post([['k', tok]].concat(extra), opts); check(label, x.st === 400 && !db.ptwPosts, [x.st, x.h.slice(0, 200)]); };
await bad(fieldsOf(0, Object.assign({}, W1, { desc: 'x'.repeat(700) }), {}), 'a description over 600 characters: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { cat: ['hot', 'nuke'] }), {}), 'an unknown kind: refused');
await bad(fieldsOf(0, W1, { hot: [99] }), 'an unknown measure: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { ts: '25:00' }), {}), 'a bad time: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { ds: '2027-01-01', de: '2027-01-01' }), {}), 'a date far from the Friday: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { who: 'boss' }), {}), 'performer not employee / contractor: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { con: '' }), {}), 'a contractor work with no contractor: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { dep: 'מחלקה מומצאת' }), {}), 'an unknown department: refused');
await bad(fieldsOf(0, Object.assign({}, W1, { sup: '' }), {}), 'no responsible person: refused');
await bad(fieldsOf(0, W2, { cnf: [0] }, { cnf: { o2: 'abc' } }), 'a gas reading that is not a number: refused');
await bad(fieldsOf(0, W2, { cnf: [0] }, { cnf: { gat: '7am' } }), 'a gas test time that is not a time: refused');
await bad(fieldsOf(0, W3, {}), 'works without the Friday\'s representative: refused', { noWeek: true });
await bad(Array.from({ length: MAX_ROWS + 1 }, (_, i) => fieldsOf(i, W3, {})).flat(), 'more than ' + MAX_ROWS + ' works: refused');
await bad([], 'nothing at all (no works, "none" not ticked): refused');
const big = await post([['k', tok], ['desc_0', 'x'.repeat(130 * 1024)]]);
check('a body over 120KB: 413', big.st === 413);
const js = await onRequest({ request: new Request(URL0, { method: 'POST', body: 'k=' + tok, headers: { 'Content-Type': 'text/plain' } }), env: ENV });
check('not a form: 415', js.status === 415);
const forged = await post([['k', tok.slice(0, -3) + 'abc']].concat(fieldsOf(0, W1, {})));
check('a forged token: 403, nothing written', forged.st === 403 && !db.ptwPosts);
r = await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W3, { desc: '<script>alert(1)</script>‮abc\u0000 החלפת נורה' }), {})));
const sx = db.ptw['wk-2026-11-06-1'];
check('tags stay text in the row, direction and control characters are dropped', r.st === 200 && sx.desc.includes('<script>') && !/[‮\u0000]/.test(sx.desc), sx && sx.desc);
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('...and the page escapes them', !p.h.includes('<script>alert(1)') && p.h.includes('&lt;script&gt;alert(1)'));
resetDb();
await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W3, { desc: 'ריתוך מעקה בחצר' }), {})));
check('"welding" in the text, hot work not ticked: flagged', db.ptw['wk-2026-11-06-1'].safety.includes('בתיאור יש עבודות חמות, ולא סומן'), db.ptw['wk-2026-11-06-1'].safety);
resetDb(); db.ctrFail = true;
await post([['k', tok]].concat(fieldsOf(0, W1, { hgt: [0], hot: [0] }, { hot: { fw: 'משה' } })));
check('ctr cannot be read: saved, and flagged "not checked"', db.ptw['wk-2026-11-06-1'] && db.ptw['wk-2026-11-06-1'].safety.includes('לא נבדק מול מרשם הקבלנים'));
resetDb();
r = await post([['k', tok], ['none', '1']], { noWeek: true });
check('"no special works": 200 without the Friday\'s details, Michael told, works_sub notes it', r.st === 200 && /אין עבודות מיוחדות/.test(waText(db.wa[0])) && JSON.parse(db.state.works_sub).none === true, db.wa.map(waText));

console.log('\n8. attachments');
resetDb();
await post([['k', tok]].concat(fieldsOf(0, W1, { hgt: [0], hot: [0] }, { hot: { fw: 'משה' } })));
const upload = async (n, kind, bytes, name, type, k) => {
  const mk = () => { const fd = new FormData(); fd.append('op', 'file'); fd.append('k', k || tok); fd.append('n', String(n)); fd.append('kind', kind); fd.append('file', new Blob([bytes], { type: type || 'application/pdf' }), name || 'x.pdf'); return fd; };
  const len = (await new Request(URL0, { method: 'POST', body: mk() }).arrayBuffer()).byteLength;
  const base = new Request(URL0, { method: 'POST', body: mk() });
  const hd = new Headers(base.headers); hd.set('content-length', String(len));
  const r2 = await onRequest({ request: new Request(URL0, { method: 'POST', body: await base.arrayBuffer(), headers: hd }), env: ENV });
  return { st: r2.status, h: await r2.text() };
};
const pdf = new Uint8Array(2000); pdf.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
const jpg = new Uint8Array(1500); jpg.set([0xff, 0xd8, 0xff, 0xe0], 0);
const exe = new Uint8Array(1500); exe.set([0x4d, 0x5a], 0);
check('magic bytes: PDF, JPG, PNG yes; an EXE or HTML no', fileType(pdf)[0] === 'pdf' && fileType(jpg)[0] === 'jpg' && fileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))[0] === 'png' && fileType(exe) === null && fileType(new TextEncoder().encode('<html><script>')) === null);
let u = await upload(1, 'cert', pdf, '../../evil.pdf');
const keys = Object.keys(db.files);
check('a PDF certificate is kept under works/<friday>/<n>/ with a name of ours (never the sent name)', u.st === 200 && keys.length === 1 && /^works\/2026-11-06\/1\/cert-[a-z0-9]+\.pdf$/.test(keys[0]) && db.files[keys[0]].type === 'application/pdf', [u.st, keys, u.h.slice(0, 200)]);
check('the work counts it, and the "no attachment" note is gone', parseSafety(db.ptw['wk-2026-11-06-1'].safety).files === 1 && !db.ptw['wk-2026-11-06-1'].safety.includes(NOTE_LINE), db.ptw['wk-2026-11-06-1'].safety);
u = await upload(1, 'insp', exe, 'report.pdf', 'application/pdf');
check('a file that says PDF but is not: refused (415)', u.st === 415 && Object.keys(db.files).length === 1);
{ // uploads at the same time saw the old list (security review 05/11/2026): the count after the upload decides
  const pre = 'works/2026-11-06/1/'; for (let i = 0; i < 5; i++) db.files[pre + 'other-race' + i + '.pdf'] = { size: 10, type: 'application/pdf' };
  db.staleList = true;
  const r = await upload(1, 'cert', pdf, 'race.pdf');
  check('an upload past 6 files, sent alongside others: removes its own file, 409', r.st === 409 && Object.keys(db.files).filter((k) => k.startsWith(pre)).length === 6, [r.st, Object.keys(db.files)]);
  for (let i = 0; i < 5; i++) delete db.files[pre + 'other-race' + i + '.pdf']; }
u = await upload(1, 'virus', jpg, 'a.jpg', 'image/jpeg');
check('an unknown kind: refused', u.st === 400);
u = await upload(9, 'cert', jpg, 'a.jpg', 'image/jpeg');
check('a work that does not exist: 404', u.st === 404);
u = await upload(1, 'cert', jpg, 'a.jpg', 'image/jpeg', tok.slice(0, -2) + 'zz');
check('a forged token: 403', u.st === 403 && Object.keys(db.files).length === 1);
const huge = new Uint8Array(4 * 1024 * 1024 + 10); huge.set([0x25, 0x50, 0x44, 0x46], 0);
u = await upload(1, 'cert', huge);
check('over 4MB: 413', u.st === 413);
for (let i = 0; i < 5; i++) await upload(1, 'ins', jpg, 'b.jpg', 'image/jpeg');
u = await upload(1, 'ins', jpg, 'b.jpg', 'image/jpeg');
check('at most 6 files a work', u.st === 409 && Object.keys(db.files).length === 6, [u.st, Object.keys(db.files).length]);
// a session token as Supabase signs it, with the level of the sign-in inside (aal2 = with the second factor)
const jwtOf = (aal) => 'h.' + Buffer.from(JSON.stringify({ aal })).toString('base64url') + '.s';
const ADMIN2 = jwtOf('aal2'), ADMIN1 = jwtOf('aal1');
let ADMIN_ALSO = null; // one more token the sign-in mock accepts as the admin (hostile token shapes)
const app = async (body, auth) => { const x = await onRequest({ request: new Request(URL0, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(auth ? { Authorization: 'Bearer ' + auth } : {}) } }), env: ENV }); return { st: x.status, j: await x.json().catch(() => null) }; };
let ap = await app({ op: 'files', id: 'wk-2026-11-06-1' }, 'good');
check('the app lists them with links that open for an hour', ap.st === 200 && ap.j.files.length === 6 && ap.j.files[0].url.startsWith(SB + '/storage/v1/object/sign/') && ap.j.files[0].kind === 'תעודות עובדים', ap.j);
check('a bad id in the files op: 400; a viewer: 403', (await app({ op: 'files', id: '../x' }, 'good')).st === 400 && (await app({ op: 'files', id: 'wk-2026-11-06-1' }, 'viewer')).st === 403);

console.log('\n9. closing from the phone, lock-out / tag-out');
resetDb();
await post([['k', tok]].concat(fieldsOf(0, Object.assign({}, W1, { cat: ['hot', 'elc'] }), { hot: [0], elc: [0], loto: [0] }, { hot: { fw: 'משה' }, elc: { mot: 'M-12' }, loto: { pts: 'לוח 3, מפסק 7', lby: 'נחום' } })));
const close = async (n, f) => post([['k', tok], ['op', 'close'], ['n', String(n)]].concat(Object.entries(f)));
let w1 = db.ptw['wk-2026-11-06-1'];
check('lock-out / tag-out kept with an electrical work', parseSafety(w1.safety).chk.loto.pts === 'לוח 3, מפסק 7' && parseSafety(w1.safety).chk.loto.lby === 'נחום' && parseSafety(w1.safety).chk.loto.items[0] === 0, w1.safety);
let c = await close(1, { done: '1', end: '13:00', c30: '13:30', by: 'נחום' });
check('a permit not yet approved cannot be closed', c.st === 409 && w1.s === S_PEND);
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('...and the page offers no closing before approval', !p.h.includes('id="fc1"'));
w1.s = 'פתוח';
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('approved: the page offers closing, with the 30-minute check of hot work and the open lock', p.h.includes('<form id="fc1"') && p.h.includes('name="c30"') && p.h.includes('הנעילה של נחום עוד פתוחה'));
c = await close(1, { done: '1', end: '13:00', c30: '13:30', by: 'נחום' });
check('a lock still open: not closed', c.st === 409 && c.h.includes('הנעילה של נחום עוד פתוחה') && w1.s === 'פתוח', c.h.slice(0, 300));
c = await close(1, { end: '13:00', c30: '13:30', by: 'נחום', rby: 'נחום', rat: '13:10' });
check('"finished, clean and safe" not ticked: not closed', c.st === 409 && w1.s === 'פתוח');
c = await close(1, { done: '1', end: '13:00', by: 'נחום', rby: 'נחום', rat: '13:10' });
check('hot work without the 30-minute check: not closed', c.st === 409 && w1.s === 'פתוח');
c = await close(1, { done: '1', end: '13:00', c30: '13:30', by: 'נחום', rby: 'נחום', rat: '13:10' });
w1 = db.ptw['wk-2026-11-06-1'];
const cs = parseSafety(w1.safety);
check('closed: status, end time, the release and the closing line', c.st === 200 && w1.s === S_CLOSED && w1.te === '13:00' && cs.chk.loto.rby === 'נחום' && cs.chk.loto.rat === '13:10' && cs.chk.close.end === '13:00' && cs.chk.close.c30 === '13:30' && cs.chk.close.items[0] === 0, [w1.s, w1.safety]);
check('closed: the closing day is kept in the row ([נסגר ב-] DD/MM/YYYY) and read back', /^\d{2}\/\d{2}\/\d{4}$/.test(cs.cld) && w1.safety.indexOf('[נסגר ב-] ' + cs.cld) >= 0 && parseSafety(buildSafety(cs)).cld === cs.cld, w1.safety);
check('closeCheck: a lock released in the row already lets it close', closeCheck({ chk: { loto: { lby: 'x', rby: 'y', rat: '10:00' } } }, ['elc'], { done: true, end: '11:00', by: 'z' }) === '');
u = await upload(1, 'cert', pdf);
check('no attachment to a closed permit', u.st === 409);
NOW = Date.parse('2026-11-07T08:00:00Z');
db.ptw['wk-2026-11-06-9'] = { id: 'wk-2026-11-06-9', con: EMP_LABEL, desc: 'תיקון', sup: 'x', s: 'פתוח', safety: buildSafety({ blocks: [], chk: {}, flags: [], gate: [], notes: [] }) };
p = await open(URL0 + '?k=' + encodeURIComponent(tok));
check('Saturday: the page opens for attachments and closing only (no list submit)', p.st === 200 && !p.h.includes('id="go"') && p.h.includes('<form id="fc9"'), p.st);
r = await post([['k', tok]].concat(fieldsOf(0, W3, {})));
check('Saturday: the list itself can no longer be changed (410)', r.st === 410);
c = await close(9, { done: '1', end: '12:00', by: 'אלינה' });
check('Saturday: a permit is still closed from the link', c.st === 200 && db.ptw['wk-2026-11-06-9'].s === S_CLOSED);
NOW = Date.parse('2026-11-05T08:00:00Z');

// retro 10/11/2026: a list submitted on Friday (Israel): the message is held for Sunday, so works_sub says held, not "notified",
// and a second submit within the gap sends nothing more. A mock that reaches the real send, and each branch broken on purpose.
resetDb(); NOW = Date.parse('2026-11-06T06:00:00Z');
const tokF = await makeWorksToken(ENV, FRI, NOW);
const postF = async (fields) => { const q = new URLSearchParams(); for (const [k, v] of [['k', tokF]].concat(fields)) q.append(k, v); const rr = await onRequest({ request: new Request(URL0, { method: 'POST', body: q.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: ENV }); return { st: rr.status, h: await rr.text() }; };
let fr = await postF([['none', '1']]);
let subF = db.state.works_sub ? JSON.parse(db.state.works_sub) : {};
check('Friday submit: held for Sunday, no WhatsApp call, works_sub has held_at and no notified_at', fr.st === 200 && db.wa.length === 0 && subF.held_at && !subF.notified_at && !!db.state.weekend_held, { st: fr.st, wa: db.wa.length, subF, held: !!db.state.weekend_held });
const heldBefore = db.state.weekend_held;
NOW += 5 * 60000;
await postF([['none', '1']]);
check('a second submit within the gap adds no held line and no message, and works_sub keeps the first held_at (not renewed)', db.state.weekend_held === heldBefore && db.wa.length === 0 && JSON.parse(db.state.works_sub).held_at === subF.held_at, { wa: db.wa.length, held_at: JSON.parse(db.state.works_sub).held_at, first: subF.held_at });
{ const s0 = JSON.parse(db.state.works_sub); s0.mailed_at = '2026-11-06T06:00:00.000Z'; db.state.works_sub = JSON.stringify(s0); NOW += 60000;
  await postF([['none', '1']]);
  check('a repeat submit of the same Friday keeps mailed_at (like notified_at)', JSON.parse(db.state.works_sub).mailed_at === s0.mailed_at, JSON.parse(db.state.works_sub)); }
NOW = Date.parse('2026-11-05T08:00:00Z'); resetDb();

console.log('\n10. the copy-link op (app)');
ap = await app({ op: 'link' }, 'good');
check('a manager gets this week\'s link', ap.st === 200 && ap.j.friday === FRI && ap.j.url.startsWith(ORIGIN + '/go/works/'), ap);
// 09/12/2026: the link is a /go link; the route sends the browser to the handler, opened here directly
check('...which opens the page', (await open(ORIGIN + goTarget('works', decodeURIComponent(ap.j.url.split('/go/works/')[1])))).st === 200);
check('a viewer is refused (403)', (await app({ op: 'link' }, 'viewer')).st === 403);
check('no sign-in: 401', (await app({ op: 'link' })).st === 401);
{ const NOW0 = NOW; NOW = Date.parse('2026-11-07T08:00:00Z');  // Saturday: this week's link already points to the next Friday
  const nx = await app({ op: 'link' }, 'good'), ls = await app({ op: 'link', week: 'last' }, 'good');
  check('week last (06/12/2026): the Friday that passed, on Saturday too; the plain link is the next Friday', ls.st === 200 && ls.j.friday === '2026-11-06' && nx.j.friday === '2026-11-13', [ls.j, nx.j]);
  NOW = NOW0; }

console.log('\n11. the clock: Wednesday mail, Thursday reminder, Sunday "not closed"');
const deps = { accessToken: async () => ({ token: 'gt' }), sendMailTo: async (t, to, cc, subj, html) => { db.mails.push({ to, cc, subj, html }); return true; } };
const WED18 = new Date('2026-11-04T16:05:00Z'), WED17 = new Date('2026-11-04T14:55:00Z'), THU12 = new Date('2026-11-05T10:05:00Z'), MON = new Date('2026-11-02T10:00:00Z'), SUN8 = new Date('2026-11-08T06:05:00Z');
resetDb();
let reads = 0; const _g = globalThis.fetch; globalThis.fetch = async (x, i) => { reads++; return _g(x, i); };
check('outside Wednesday evening, Thursday noon and Sunday morning: no request at all', (await worksTick(ENV, MON, deps)) === null && (await worksTick(ENV, WED17, deps)) === null && reads === 0, reads);
globalThis.fetch = _g;
check('the flag off (default): no mail', (await worksTick(ENV, WED18, deps)).off === true && !db.mails.length);
db.state.works_mail_on = 'true';
check('on, but no recipients in the database: no mail', (await worksTick(ENV, WED18, deps)).error === 'no recipients' && !db.mails.length);
db.state.works_mail_to = JSON.stringify({ to: ['coord@tapugan.co.il', 'maint1@tapugan.co.il', 'maint2@tapugan.co.il', 'evil@gmail.com'], cc: ['mgr@tapugan.co.il'] });
db.state.works_mail_mode = 'auto';
const t1 = await worksTick(ENV, WED18, deps);
check('on: one mail, company addresses only, cc kept', t1.mail === true && db.mails.length === 1 && db.mails[0].to.length === 3 && db.mails[0].to.indexOf('evil@gmail.com') < 0 && db.mails[0].cc.join() === 'mgr@tapugan.co.il', [t1, db.mails[0] && db.mails[0].to]);
check('the subject and the link for the coming Friday', db.mails[0].subj === MAIL_SUBJECT(FRI) && db.mails[0].subj.includes('06/11/2026') && db.mails[0].html.includes('/go/works/'));
const mtok = decodeURIComponent(/\/go\/works\/([^"&]+)/.exec(db.mails[0].html)[1]);
check('the mailed link is valid for that Friday', (await readWorksToken(ENV, mtok, WED18.getTime())).id === FRI);
await worksTick(ENV, new Date(WED18.getTime() + 5 * 60000), deps);
check('the next tick: no second mail', db.mails.length === 1);
check('the mail text: keyboard characters only, signed with the owner\'s own signature (SITE.signature, 05/11/2026)', !/[–—…־]/.test(db.mails[0].html) && db.mails[0].html.includes(SITE.signature) && SITE.signature.length > 100);
check('the mail is right-to-left in the style too (Outlook drops dir=, 05/11/2026)', /^<div dir="rtl" style="direction:rtl;text-align:right;/.test(db.mails[0].html));
// Michael, 25/12/2026 ("do it: do not send again, tell me"): the automatic Wednesday send and an unclear answer of Outlook
{
  const W = await import('./_build/works.mjs');
  const keepLast = db.state.works_mail_last, keepMails = db.mails;
  for (const msg of ['The operation was aborted due to timeout', 'outlook 504', 'graph 500']) {
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = []; db.wa = [];
    let handed = 0;
    const lostDeps = { ...deps, sendMailTo: async () => { handed++; throw new Error(msg); } };
    const m1 = await worksTick(ENV, WED18, lostDeps);
    check('auto, an unclear answer of Outlook (' + msg + '): the Friday stays taken, ONE WhatsApp to Michael with no send link', m1 && m1.mail === false && m1.maybe_sent === true && m1.wa === true && handed === 1 && db.state.works_mail_last === FRI && db.state.works_mail_maybe === FRI && db.state.works_maybe_told === FRI && m1.told === true && db.wa.length === 1 && /ייתכן שהמייל יצא/.test(waText(db.wa[0])) && /בפריטים שנשלחו/.test(waText(db.wa[0])) && !/\/go\//.test(waText(db.wa[0])), [m1, db.state.works_mail_last, db.wa.map(waText)]);
    await worksTick(ENV, new Date(WED18.getTime() + 5 * 60000), deps);
    await worksTick(ENV, new Date(WED18.getTime() + 10 * 60000), lostDeps);
    check('...the next ticks send no mail and no second message', db.mails.length === 0 && handed === 1 && db.wa.length === 1, [db.mails.length, handed, db.wa.length]);
  }
  check('the message: the date as DD/MM/YYYY, Sent Items, by hand, keyboard characters only', /06\/11\/2026/.test(W.MAYBE_SENT_TEXT(FRI)) && /בפריטים שנשלחו/.test(W.MAYBE_SENT_TEXT(FRI)) && /ביד/.test(W.MAYBE_SENT_TEXT(FRI)) && !/[–—…־]/.test(W.MAYBE_SENT_TEXT(FRI)), W.MAYBE_SENT_TEXT(FRI));
  for (const [name, d] of [['a clear refusal of Outlook (400)', { ...deps, sendMailTo: async () => { throw new Error('outlook 400: ErrorInvalidRecipients'); } }], ['Outlook is busy (503)', { ...deps, sendMailTo: async () => { throw new Error('outlook 503'); } }], ['the connection never opened', { ...deps, sendMailTo: async () => { throw new TypeError('fetch failed'); } }], ['a failure before the hand-over (no token)', { ...deps, accessToken: async () => { throw new Error('not connected'); } }]]) {
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = []; db.wa = [];
    const m2 = await worksTick(ENV, WED18, d);
    check('auto, ' + name + ': the Friday is given back, no message to Michael', m2 && m2.mail === false && !m2.maybe_sent && db.state.works_mail_last === 'none' && !db.state.works_mail_maybe && db.wa.length === 0 && db.mails.length === 0, [m2, db.state.works_mail_last]);
    const m3 = await worksTick(ENV, new Date(WED18.getTime() + 5 * 60000), deps);
    check('...and the next tick tries again and sends, as before', m3 && m3.mail === true && db.mails.length === 1 && db.state.works_mail_last === FRI, m3);
  }
  // round 3: the message that did not reach Michael is kept and tried again (the message only), then falls back to his own mailbox
  {
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; delete db.state.works_maybe_told; db.mails = []; db.wa = [];
    let handed = 0;
    const noWa = { ...ENV, META_ACCESS_TOKEN: '' }, lostDeps = { ...deps, accessToken: async () => ({ token: 'gt', email: 'owner' + String.fromCharCode(64) + 'x.test' }), sendMailTo: async (tok, to, cc, subj, html) => { if (/ייתכן/.test(subj)) { db.mails.push({ to, cc, subj, html }); return true; } handed++; throw new Error('The operation was aborted due to timeout'); } };
    const n1 = await worksTick(noWa, WED18, lostDeps);
    check('auto, unclear, and WhatsApp is down: nothing delivered, the message is kept (try 1), no backup mail yet', n1.maybe_sent === true && n1.told === false && n1.mailed === false && db.state.works_maybe_told === FRI + '#1' && db.mails.length === 0 && handed === 1, [n1, db.state.works_maybe_told]);
    const n2 = await worksTick(noWa, new Date(WED18.getTime() + 5 * 60000), lostDeps);
    check('...the next tick tries the message again, not the weekly mail; WhatsApp still down = a mail to his own mailbox only, with no signed link', n2.retold === true && n2.mailed === true && n2.told === true && handed === 1 && db.mails.length === 1 && db.mails[0].to.length === 1 && db.mails[0].cc.length === 0 && !/\/go\//.test(db.mails[0].html) && /בפריטים שנשלחו/.test(db.mails[0].html) && db.state.works_maybe_told === FRI, [n2, db.mails[0]]);
    const n3 = await worksTick(noWa, new Date(WED18.getTime() + 10 * 60000), lostDeps);
    check('...and once delivered, nothing more', n3 === null && db.mails.length === 1 && handed === 1, n3);
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; delete db.state.works_maybe_told; db.mails = []; db.wa = [];
    await worksTick(noWa, WED18, lostDeps);
    const n4 = await worksTick(ENV, new Date(WED18.getTime() + 5 * 60000), lostDeps);
    check('...WhatsApp is back at the next tick: one WhatsApp, no backup mail', n4.retold === true && n4.wa === true && n4.mailed === false && db.wa.length === 1 && db.mails.length === 0 && db.state.works_maybe_told === FRI, n4);
    const n5 = await worksTick(noWa, new Date(WED18.getTime() + 5 * 60000), { ...lostDeps, accessToken: async () => { throw new Error('not connected'); } });
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; delete db.state.works_maybe_told; db.mails = []; db.wa = [];
    await worksTick(noWa, WED18, lostDeps);
    const n6 = await worksTick(noWa, new Date(WED18.getTime() + 5 * 60000), { ...lostDeps, accessToken: async () => { throw new Error('not connected'); } });
    check('...both ways fail: the count goes up and the next tick tries again', n5 === null && n6.told === false && db.state.works_maybe_told === FRI + '#2', [n5, n6, db.state.works_maybe_told]);
    delete db.state.works_maybe_told; db.wa = []; db.mails = [];
  }
  // pairs: what "may have gone" is
  const E = (msg, code, name) => { const e = new Error(msg); if (code) e.cause = { code }; if (name) e.name = name; return e; };
  check('pairs: unclear = handed to Outlook and no clear answer', [E('The operation was aborted due to timeout'), E('outlook 500'), E('outlook 502'), E('outlook 504'), E('graph 500'), E('fetch failed', 'ECONNRESET'), E('fetch failed', 'UND_ERR_SOCKET'), E('Network connection lost.'), 'timeout'].every((e) => W.unclearSend(e, true)));
  check('pairs: not sent = a 4xx, a 503, a connection that never opened, or nothing handed over', [E('outlook 400: x'), E('outlook 401'), E('outlook 429'), E('outlook 503'), E('fetch failed'), E('fetch failed', 'ECONNREFUSED'), E('fetch failed', 'ENOTFOUND')].every((e) => !W.unclearSend(e, true)) && [E('timeout'), E('graph 500'), null].every((e) => !W.unclearSend(e, false)));
  // the Thursday reminder does not imply the mail reached maintenance when the week is marked "may have gone"
  for (const maybe of [true, false]) {
    db.state.works_mail_last = FRI; if (maybe) db.state.works_mail_maybe = FRI; else delete db.state.works_mail_maybe;
    delete db.state.works_remind_last; delete db.state.works_sub; db.wa = [];
    await worksTick(ENV, THU12, deps);
    check('Thursday reminder, the week ' + (maybe ? 'marked "may have gone": says the mail may not have gone' : 'sent: the plain reminder'), db.wa.length === 1 && /ייתכן שהמייל לאחזקה לא יצא/.test(waText(db.wa[0])) === maybe, db.wa.map(waText));
  }
  delete db.state.works_mail_maybe; delete db.state.works_remind_last; db.wa = [];
  db.state.works_mail_last = keepLast; db.mails = keepMails;
}
db.wa = [];
await worksTick(ENV, THU12, deps);
check('Thursday 12:00, nothing came: one WhatsApp reminder', db.wa.length === 1 && /לא התקבלה רשימת העבודות ליום שישי 06\/11\/2026/.test(waText(db.wa[0])), db.wa.map(waText));
await worksTick(ENV, new Date(THU12.getTime() + 5 * 60000), deps);
check('...once', db.wa.length === 1);
db.wa = []; delete db.state.works_remind_last; db.state.works_sub = JSON.stringify({ friday: FRI, n: 2 });
await worksTick(ENV, THU12, deps);
check('Thursday, the list came: no reminder', db.wa.length === 0);
db.state.works_mail_on = 'false'; delete db.state.works_sub; delete db.state.works_remind_last;
await worksTick(ENV, THU12, deps);
check('Thursday with the mail off: no reminder (the process has not started)', db.wa.length === 0);
check('mailList: bad JSON / no company address = null', mailList('nope') === null && mailList(JSON.stringify({ to: ['x@gmail.com'] })) === null);
db.wa = [];
db.ptw = { 'wk-2026-11-06-1': { id: 'wk-2026-11-06-1', desc: 'ריתוך בחדר האנרגיה', con: 'x', s: 'פתוח', safety: 'נעילה ותיוג: מי נעל: נחום' },
  'wk-2026-11-06-2': { id: 'wk-2026-11-06-2', desc: 'נסגר', s: S_CLOSED, safety: '' }, 'wk-2026-11-06-3': { id: 'wk-2026-11-06-3', desc: 'לא אושר', s: S_PEND, safety: '' } };
const so = await worksTick(ENV, SUN8, deps);
check('Sunday 08:00: one WhatsApp on the approved permit not closed (not the closed, not the pending), lock named, even with the mail off', so && so.open === 1 && db.wa.length === 1 && /שעוד לא נסגרו: 1/.test(waText(db.wa[0])) && /נעילה עוד פתוחה/.test(waText(db.wa[0])), [so, db.wa.map(waText)]);
{ // 06/12/2026 (Michael: the Sunday link opened the app, where nothing closes): the signed link of that Friday, valid on Sunday
  const u = (/https:[^\s"]+\/go\/works\/[^\s"\\]+/.exec(waText(db.wa[0])) || [''])[0], k = decodeURIComponent(u.split('/go/works/')[1] || '');
  const t = await readWorksToken(ENV, k, SUN8.getTime() + 5 * 86400000), t2 = await readWorksToken(ENV, k, SUN8.getTime() + 7 * 86400000);
  check('Sunday: the message carries the signed link of last Friday (not the app screen), open through Friday, closed the Sunday after (counted from that Friday)', !!u && t.id === '2026-11-06' && t2.error === 'expired' && !/#ptw/.test(waText(db.wa[0])), [u, t, t2]); }
await worksTick(ENV, new Date(SUN8.getTime() + 5 * 60000), deps);
check('...once', db.wa.length === 1);
resetDb(); db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['coord@tapugan.co.il'], cc: [] }); db.state.works_mail_last = FRI;
const wm = await morningRun(Object.assign({}, ENV), THU12, { watch: true });
check('wa-morning watch runs the works step (the reminder)', wm && wm.works && wm.works.remind === true, wm && wm.works);

console.log('\n11b. reminder and approval (05/11/2026, Michael: "a reminder that it is time to send, and the moment I approve, it is sent")');
{ resetDb(); NOW = WED18.getTime();
  db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il', 'worker15@tapugan.co.il'], cc: ['owner@tapugan.co.il'] });
  const a = await worksTick(ENV, WED18, mailDeps);
  check('no works_mail_mode (the default): Wednesday 18:00 sends no mail to maintenance, one WhatsApp to Michael', a && a.ask === true && a.wa === true && !db.mails.length && db.wa.length === 1 && db.state.works_mail_last === undefined, [a, db.mails.length, db.wa.length]);
  const wt = waText(db.wa[0]);
  check('...the WhatsApp names the Friday, the recipients, and a send link', /06\/11\/2026/.test(wt) && /worker14, worker15, owner/.test(wt) && /\/go\/send\//.test(wt), wt);
  await worksTick(ENV, new Date(WED18.getTime() + 5 * 60000), mailDeps);
  check('...once per Friday', db.wa.length === 1 && db.state.works_ask_last === FRI);
  const stok = decodeURIComponent(/\/go\/send\/([A-Za-z0-9._%-]+)/.exec(wt)[1]);
  check('the send token has its own prefix: not a works link, not an approval link', (await readSendToken(ENV, stok, NOW)).id === FRI && (await readWorksToken(ENV, stok, NOW)).error && (await readOkToken(ENV, stok, NOW)).error);
  const wtok = await makeWorksToken(ENV, FRI, NOW);
  const g = await open(URL0 + '?s=' + encodeURIComponent(stok));
  check('opening the link (GET): shows the recipients and a send button, sends nothing', g.st === 200 && g.h.includes('worker14@tapugan.co.il') && g.h.includes('name="op" value="send"') && !db.mails.length, g.st);
  check('a works-link token as a send link: refused, nothing sent', (await open(URL0 + '?s=' + encodeURIComponent(wtok))).st === 403 && (await post([['op', 'send'], ['s', wtok]], { noWeek: true })).st === 403 && !db.mails.length);
  db.state.works_mail_on = 'false';
  const offp = await post([['op', 'send'], ['s', stok]], { noWeek: true });
  check('the weekly mail switched off meanwhile: the POST sends nothing', offp.st === 503 && !db.mails.length, offp.st);
  db.state.works_mail_on = 'true';
  db.state.works_mail_last = '2026-10-30'; db.casRace = true;
  const race = await post([['op', 'send'], ['s', stok]], { noWeek: true });
  check('two clicks at once (the other took the Friday first): this one sends nothing', !db.mails.length && race.st === 200 && db.state.works_mail_last === FRI, [race.st, db.mails.length]);
  delete db.state.works_mail_last;
  const ok = await post([['op', 'send'], ['s', stok]], { noWeek: true });
  check('the weekly mail to maintenance is kept in Sent Items (05/11/2026, "for the record"); the ask to Michael is not', db.mails[0] && db.mails[0].save === true);
  check('the POST (Michael approves): one mail to the list from the database, the link inside, the Friday stamped', ok.st === 200 && db.mails.length === 1 && db.mails[0].to.join() === 'worker14@tapugan.co.il,worker15@tapugan.co.il' && db.mails[0].cc.join() === 'owner@tapugan.co.il' && db.mails[0].subj === MAIL_SUBJECT(FRI) && db.mails[0].html.includes('/go/works/') && db.state.works_mail_last === FRI, [ok.st, db.mails[0] && db.mails[0].to]);
  const again = await post([['op', 'send'], ['s', stok]], { noWeek: true });
  check('a second click: "already sent", no second mail', again.st === 200 && db.mails.length === 1 && (await open(URL0 + '?s=' + encodeURIComponent(stok))).h.includes('כבר נשלח'));
  await worksTick(ENV, new Date(WED18.getTime() + 10 * 60000), mailDeps);
  check('the clock after the send: nothing more', db.mails.length === 1 && db.wa.length === 1);
  // a failed send gives the Friday back
  delete db.state.works_mail_last; db.mails = [];
  // security review 25/12/2026: only a clear refusal of Outlook (4xx) is "not sent"; a lost answer may be a mail that went
  const failDeps = { accessToken: mailDeps.accessToken, sendMailTo: async () => { throw new Error('outlook 400: ErrorInvalidRecipients'); } };
  const fr = await worksMailNow(ENV, THU12, failDeps);
  check('a send Outlook refused: not stamped (given back as "none"), so a second try can send', fr.ok === false && !fr.maybe_sent && db.state.works_mail_last === 'none', [fr, db.state.works_mail_last]);
  const noTok = await worksMailNow(ENV, THU12, { accessToken: async () => { throw new Error('not connected'); }, sendMailTo: mailDeps.sendMailTo });
  check('a failure before the send was handed over (no token) is "not sent" too', noTok.ok === false && !noTok.maybe_sent && db.state.works_mail_last === 'none' && db.mails.length === 0, noTok);
  for (const msg of ['The operation was aborted due to timeout', 'outlook 504', 'graph 500']) {
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = [];
    const lost = await worksMailNow(ENV, THU12, { accessToken: mailDeps.accessToken, sendMailTo: async () => { throw new Error(msg); } });
    const again = await worksMailNow(ENV, THU12, mailDeps);
    check('an unclear answer of Outlook (' + msg + '): the mail may have gone, the Friday stays taken and marked, a second try sends nothing', lost.ok === false && lost.maybe_sent === true && db.state.works_mail_last === FRI && db.state.works_mail_maybe === FRI && again.ok === false && again.maybe_sent === true && /already sent/.test(again.error) && db.mails.length === 0, [lost, again]);
    // 25/12/2026: the mark "may have gone" is retried; two failed writes do not leave the week held with no way out
  delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = [];
  { const through = globalThis.fetch; let drops = 0;
    globalThis.fetch = async (u, o) => { if (o && o.method === 'POST' && /server_state/.test(String(u)) && /"works_mail_maybe"/.test(String(o.body)) && drops < 2) { drops++; return new Response('', { status: 500 }); } return through(u, o); };
    const lost = await worksMailNow(ENV, THU12, { accessToken: mailDeps.accessToken, sendMailTo: async () => { throw new Error('outlook 504'); } });
    globalThis.fetch = through;
    check('the "may have gone" mark is written on the third try', drops === 2 && lost.maybe_sent === true && db.state.works_mail_maybe === FRI, [drops, db.state.works_mail_maybe]); }
  // "send again" (Michael looked in his Sent Items): only for the marked week, one mail even from two calls at once
    let gates = 0;
    const two = await Promise.all([1, 2].map(() => worksMailNow(ENV, THU12, { ...mailDeps, again: true, gate: async () => { gates++; return true; } })));
    check('...send again, two calls at once: one mail, the mark is cleared', two.filter((r) => r.ok === true && r.again === true).length === 1 && db.mails.length === 1 && db.state.works_mail_maybe === 'none' && db.state.works_mail_last === FRI && gates === 2, two);
    const third = await worksMailNow(ENV, THU12, { ...mailDeps, again: true });
    check('...and nothing to send again after it', third.ok === false && /nothing to send again/.test(third.error) && db.mails.length === 1, third);
  }
  { // send again that is refused clearly keeps the mark (he can be asked again); refused by the gate sends nothing
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = [];
    await worksMailNow(ENV, THU12, { accessToken: mailDeps.accessToken, sendMailTo: async () => { throw new Error('graph 500'); } });
    const noGate = await worksMailNow(ENV, THU12, { ...mailDeps, again: true, gate: async () => false });
    const ref = await worksMailNow(ENV, THU12, { accessToken: mailDeps.accessToken, again: true, sendMailTo: async () => { throw new Error('outlook 400: bad'); } });
    check('send again: the gate says no = nothing goes; Outlook refuses = the mark stays for another question', noGate.gate === false && ref.ok === false && !ref.maybe_sent && db.state.works_mail_maybe === FRI && db.mails.length === 0, [noGate, ref]);
    const plain = await worksMailNow(ENV, THU12, { ...mailDeps, again: true });
    check('...and then it sends', plain.ok === true && db.mails.length === 1, plain);
    delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = [];
    const none = await worksMailNow(ENV, THU12, { ...mailDeps, again: true });
    check('send again on a week that was never tried: nothing goes', none.ok === false && db.mails.length === 0 && db.state.works_mail_last === undefined, none);
  }
  delete db.state.works_mail_last; db.mails = [];
  const fr2 = await worksMailNow(ENV, THU12, mailDeps);
  check('...and after a clear refusal the second try sends', fr2.ok === true && db.mails.length === 1 && db.state.works_mail_last === FRI, fr2);
  db.mails = [];
  // an old week's link
  NOW = Date.parse('2026-11-11T16:05:00Z');
  const oldp = await post([['op', 'send'], ['s', await makeSendToken(ENV, FRI, Date.parse('2026-11-10T08:00:00Z'))]], { noWeek: true });
  check('last week\'s link in the next week: refused (410), nothing sent', oldp.st === 410 && !db.mails.length, oldp.st);
  const exp = await open(URL0 + '?s=' + encodeURIComponent(await makeSendToken(ENV, FRI, Date.parse('2026-10-20T00:00:00Z'))));
  check('an expired send link: refused', exp.st === 403);
  // WhatsApp fails: the link to Michael's own mailbox
  resetDb(); db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il'], cc: [] });
  const noWa = Object.assign({}, ENV); delete noWa.META_ACCESS_TOKEN;
  const b = await worksTick(noWa, WED18, mailDeps);
  check('WhatsApp not available: one mail to Michael\'s own mailbox only, with the send link; nothing to maintenance', b.ask && !b.wa && b.mailed && db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && db.mails[0].subj === ASK_SUBJECT(FRI) && db.mails[0].html.includes('/go/send/'), [b, db.mails[0] && db.mails[0].to]);
  check('...that mail to Michael himself is not kept in Sent Items', db.mails[0].save === false);
  // Thursday: no "nothing came" while the mail was not sent
  db.wa = []; db.mails = [];
  await worksTick(ENV, THU12, mailDeps);
  check('Thursday 12:00 and the mail was not sent yet: no "nothing came from maintenance" message', db.wa.length === 0);
  check('the ask texts: keyboard characters only', !/[–—…־“”]/.test(askText(FRI, { to: ['a@tapugan.co.il'], cc: [] }, 'u')));
  NOW = Date.parse('2026-11-05T08:00:00Z'); resetDb(); }

console.log('\n11c. the clock on Friday (Israel): each path held for Sunday, stamped, once (after PR 3194, waTold)');
{ const FRI10 = new Date('2026-11-06T08:00:00Z'), LAST = '2026-10-30';
  const heldN = () => (db.state.weekend_held ? JSON.parse(db.state.weekend_held).length : 0);
  const only = (k) => ({ accessToken: mailDeps.accessToken, sendMailTo: mailDeps.sendMailTo, due: { mail: () => k === 'mail', remind: () => k === 'remind', open: () => k === 'open' } });
  const twice = async (k) => { NOW = FRI10.getTime(); const a = await worksTick(ENV, FRI10, only(k)); const n1 = heldN(); NOW += 5 * 60000; const b = await worksTick(ENV, new Date(NOW), only(k)); return { a, b, n1, n2: heldN() }; };
  // the ask to Michael (reminder mode, Wednesday's path run on a Friday)
  resetDb(); db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il'], cc: [] });
  let x = await twice('mail');
  check('Friday, the ask: wa false (not told), held, works_ask_last stamped, no WhatsApp and no mail', x.a && x.a.ask === true && x.a.wa === false && x.a.held === true && db.state.works_ask_last === FRI && db.wa.length === 0 && !db.mails.length && x.n1 === 1, [x.a, db.state.works_ask_last, db.wa.length, db.mails.length, x.n1]);
  check('...a second tick adds no line to weekend_held', x.b === null && x.n2 === x.n1, [x.b, x.n1, x.n2]);
  // the open permits of last Friday (Sunday's path run on a Friday)
  resetDb(); db.ptw = { ['wk-' + LAST + '-1']: { id: 'wk-' + LAST + '-1', desc: 'ריתוך', con: 'x', s: 'פתוח', safety: '' } };
  x = await twice('open');
  check('Friday, the open report: sent false, held, works_open_last stamped, no WhatsApp', x.a && x.a.open === 1 && x.a.sent === false && x.a.held === true && db.state.works_open_last === LAST && db.wa.length === 0 && x.n1 === 1, [x.a, db.state.works_open_last, db.wa.length, x.n1]);
  check('...a second tick adds no line to weekend_held', x.b === null && x.n2 === x.n1, [x.b, x.n1, x.n2]);
  // the "nothing came" reminder (Thursday's path run on a Friday)
  resetDb(); db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il'], cc: [] }); db.state.works_mail_last = FRI;
  x = await twice('remind');
  check('Friday, the reminder: sent false, held, works_remind_last stamped, no WhatsApp', x.a && x.a.remind === true && x.a.sent === false && x.a.held === true && db.state.works_remind_last === FRI && db.wa.length === 0 && x.n1 === 1, [x.a, db.state.works_remind_last, db.wa.length, x.n1]);
  check('...a second tick adds no line to weekend_held', x.b === null && x.n2 === x.n1, [x.b, x.n1, x.n2]);
  NOW = Date.parse('2026-11-05T08:00:00Z'); resetDb(); }

console.log('\n12. the texts');
console.log('--- MAIL subject: ' + MAIL_SUBJECT(FRI));
console.log(mailHtml(FRI, 'https://tapugan-safety.pages.dev/api/works?k=...').replace(/<br>/g, '\n').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, ''));
const sample = [{ desc: 'חדר אנרגיה: החלפת מד ספיקה', cats: ['hgt', 'hot'], st: { flags: [], gate: [], notes: ['לא צורפו אישורים (תעודות, תסקירים)'] } },
  { desc: 'מחלקת קילוף: ניקוי מיכל לחץ קיטור', cats: ['cnf'], st: { flags: ['הקבלן נגב אקולוגיה: ההסכם פג ב-01/10/2026'], gate: ['חלל מוקף: חסרה בדיקת גזים מלאה (חמצן O2 (%), דליקות LEL (%))'], notes: [] } }];
console.log('--- WA submit:\n' + submitText(FRI, sample, false));
console.log('--- WA none:\n' + submitText(FRI, [], false));
console.log('--- WA remind:\n' + remindText(FRI));
console.log('--- WA Sunday:\n' + openText(FRI, [{ id: 'wk-2026-11-06-1', desc: 'ריתוך מעקה בחצר', s: 'פתוח', safety: 'נעילה ותיוג: מי נעל: נחום' }]));
check('the texts have keyboard characters only', ![submitText(FRI, sample, false), remindText(FRI), mailHtml(FRI, 'u'), openText(FRI, [])].some((s) => /[–—…־“”]/.test(s)));

console.log('\n13. the trial mail to Michael (05/11/2026)');
{ db.mails = []; const dm = { accessToken: async () => ({ token: 'gt', email: 'owner@tapugan.co.il' }), sendMailTo: deps.sendMailTo };
  db.state.works_mail_on = 'false';
  const r = await worksTryMail(ENV, THU12, dm);
  check('the trial: one mail, to the connected account only, marked as a trial, the same link', r.ok && db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && !db.mails[0].cc.length && db.mails[0].subj === TRY_PREFIX + MAIL_SUBJECT(FRI) && db.mails[0].html.includes('/go/works/'), [r, db.mails[0]]);
  check('...the weekly switch untouched (still off), no last-sent stamp', db.state.works_mail_on === 'false' && db.state.works_mail_last !== FRI, db.state);
  const r2 = await worksTryMail(ENV, THU12, { accessToken: async () => ({ token: 'gt' }), sendMailTo: deps.sendMailTo });
  check('no connected address: nothing sent', r2.ok === false && db.mails.length === 1, r2); }
console.log('\n13b. the weekly link now (05/11/2026)');
{ db.mails = []; const dm = { accessToken: async () => ({ token: 'gt', email: 'owner@tapugan.co.il' }), sendMailTo: deps.sendMailTo };
  delete db.state.works_mail_last; db.state.works_mail_on = 'false'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il', 'x@gmail.com'], cc: [] });
  const off = await worksMailNow(ENV, THU12, dm);
  check('mail off: nothing sent', off.ok === false && !db.mails.length, off);
  db.state.works_mail_on = 'true';
  const r = await worksMailNow(ENV, THU12, dm);
  check('on: one mail to the list only (outside address dropped), no trial prefix, the link, the Friday stamped', r.ok && db.mails.length === 1 && db.mails[0].to.join() === 'worker14@tapugan.co.il' && db.mails[0].subj === MAIL_SUBJECT(FRI) && db.mails[0].html.includes('/go/works/') && db.state.works_mail_last === FRI, [r, db.mails[0] && db.mails[0].subj]);
  const again = await worksMailNow(ENV, THU12, dm);
  check('a second time the same week: refused, nothing sent', again.ok === false && db.mails.length === 1, again);
  delete db.state.works_mail_on; delete db.state.works_mail_to; delete db.state.works_mail_last; }
console.log('\n14. the approval mail again, for works still pending (05/11/2026)');
{ db.mails = []; const dm = { accessToken: async () => ({ token: 'gt', email: 'owner@tapugan.co.il' }), sendMailTo: deps.sendMailTo };
  db.ptw = {}; ['wk-' + FRI + '-1', 'wk-' + FRI + '-2', 'wk-' + FRI + '-3'].forEach((id, i) => { db.ptw[id] = { id, num: '', con: 'x', sup: 's', ph: '', wkr: '', area: 'a', dep: '', ds: FRI, de: FRI, ts: '', te: '', types: '', safety: '', desc: 'work ' + i, s: i === 2 ? S_OK : S_PEND }; });
  const pend = 2;
  const r = await worksApproveMail(ENV, THU12, dm);
  check('one mail to Michael only, one approve button per pending work', r.ok && r.n === pend && pend > 0 && db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && !db.mails[0].cc.length && db.mails[0].subj === APPROVE_SUBJECT(FRI, false) && (db.mails[0].html.match(/\/go\/ok\//g) || []).length === pend, [r, pend, db.mails[0] && db.mails[0].subj]);
  Object.values(db.ptw).forEach((x) => { if (x.s === S_PEND) x.s = S_OK; });
  const r2 = await worksApproveMail(ENV, THU12, dm);
  check('nothing pending: no mail', r2.ok && r2.n === 0 && db.mails.length === 1, r2); }
console.log('\n15. the signed permit (stage B, 05/11/2026): approve -> filled, rendered, signed, filed, mailed');
{
  NOW = Date.parse('2026-11-05T08:00:00Z');
  resetDb();
  const GR = 'https://graph.microsoft.com/v1.0/me/drive/';
  const g = { files: {}, ids: {}, folders: {}, mk: [], puts: [], noTemplate: false, n: 0 };
  g.folders[OD_SAFETY + FILED_DIR] = 'fid';
  const fx = (n) => new Uint8Array(readFileSync(new URL('../fixtures/permit/' + n + '.docx', import.meta.url)));
  const TPL = { 'הרשאת עבודה - תבנית לקבלנים': fx('ctr-work'), 'הרשאת בטיחות - תבנית לקבלנים': fx('ctr-safety'), 'הרשאת עבודה - תבנית לעובדי אחזקה': fx('emp-work'), 'הרשאת בטיחות - תבנית לעובדי אחזקה': fx('emp-safety') };
  const SIG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAECAIAAADAusJtAAAAFklEQVR4nGP4z8DwnwEJMMEZVBMBAD3wA/0HPNdUAAAAAElFTkSuQmCC', 'base64'));
  // Microsoft's rendering, mocked: the one form of 06/12/2026 (_permitform.js), 2 pages, the marker in the signature cell on page 2
  const render = async (name) => {
    const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica);
    const n = 2;
    for (let i = 1; i <= n; i++) { const pg = d.addPage([595, 842]); pg.drawText('p' + i, { x: 40, y: 800, size: 10, font: f }); if (n === 2 && i === 2) pg.drawText(SIGN_MARK, { x: 300, y: 340, size: 8, font: f }); }
    return d.save();
  };
  const base = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url), m = (init && init.method) || 'GET';
    const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (u === SB + '/storage/v1/object/backups/owner-signature/sig.png') return new Response(SIG, { status: 200 });
    if (!u.startsWith(GR)) return base(url, init);
    if (u.startsWith(GR + 'items/')) {
      if (/\/children$/.test(u) && m === 'POST') { const b = JSON.parse(init.body); g.mk.push(b); g.folders[g.mkParent + '/' + b.name] = 'mid'; return json({ id: 'mid', name: b.name, folder: {} }, 201); }
      const id = decodeURIComponent(/items\/([^/]+)\/content\?format=pdf/.exec(u)[1]);
      return new Response(await render(g.ids[id]), { status: 200 });
    }
    const path = decodeURIComponent(u.slice((GR + 'root:/').length).replace(/(:\/content)?(\?.*)?$/, ''));
    if (/:\/content/.test(u) && m === 'GET') {
      const k = Object.keys(TPL).find((x) => path.endsWith(x + '.docx'));
      return k && !g.noTemplate ? new Response(TPL[k], { status: 200 }) : json({ error: { code: 'itemNotFound' } }, 404);
    }
    if (/:\/content/.test(u) && m === 'PUT') {
      if (!/conflictBehavior=rename/.test(u)) return json({ error: 'replace' }, 400);
      let p2 = path; while (g.files[p2]) p2 = p2.replace(/(\.\w+)$/, ' 1$1');
      const id = 'f' + (++g.n); g.files[p2] = new Uint8Array(init.body); g.ids[id] = p2; g.puts.push(p2);
      return json({ id, name: p2.split('/').pop(), webUrl: 'https://od/' + id }, 201);
    }
    if (/\?select=id,folder/.test(u)) {
      if (g.folders[path]) return json({ id: g.folders[path], folder: { childCount: 0 } });
      g.mkParent = path.split('/').slice(0, -1).join('/');
      return json({ error: { code: 'itemNotFound' } }, 404);
    }
    return json({ error: 'unexpected ' + u }, 599);
  };
  mailDeps.sendMailTo = async (t, to, cc, subj, html, att, opts) => { db.mails.push({ to, cc, subj, html, att: att || [], save: !!(opts && opts.save) }); return true; };
  const ID = 'wk-2026-11-06-1', MONTH = OD_SAFETY + FILED_DIR + '/2026-11';
  const hotSt = { blocks: ['hot'], chk: { hot: { items: [0, 1, 6], fw: 'יוסי' } }, files: 0, flags: [], gate: [], notes: [] };
  const row = (id, o) => Object.assign({ id, num: 'WK-0611-1', con: 'ט"ס פרויקטים', sup: 'נועם', ph: '050-1234567', wkr: 'אבי, משה', area: 'חדר אנרגיה', dep: '', ds: FRI, de: FRI, ts: '07:00', te: '15:00',
    types: 'עבודות חמות', safety: buildSafety(hotSt), desc: 'החלפת מלכודת קיטור, ריתוך', s: S_PEND, ver: '2026-11-05T06:00:00Z' }, o || {});
  db.ptw[ID] = row(ID);
  const decide = async (id, act) => { const t = await makeOkToken(ENV, id, NOW); const body = new URLSearchParams({ op: 'decide', a: t, act, why: '', v: db.ptw[id].ver }).toString(); const r = await onRequest({ request: new Request(URL0, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: ENV }); return { st: r.status, h: await r.text() }; };
  let r = await decide(ID, 'approve');
  check('approved; the page says the signed permit was filed and mailed', r.st === 200 && db.ptw[ID].s === S_OK && r.h.includes('ההרשאה החתומה תויקה ונשלחה במייל'), r.h.slice(-400));
  const base0 = MONTH + '/2026-11-06 - הרשאה WK-0611-1 - החלפת מלכודת קיטור, ריתוך';
  check('the month folder was made (conflictBehavior=fail) under the filing folder', g.mk.length === 1 && g.mk[0].name === '2026-11' && g.mk[0]['@microsoft.graph.conflictBehavior'] === 'fail', g.mk);
  check('filed: one Word file of the new form and the PDF, by name, never replacing (06/12/2026)', g.puts.join('|') === [base0 + '.docx', base0 + '.pdf'].join('|'), g.puts);
  const sx = await entryText(readZip(g.files[base0 + '.docx']).find((e) => e.name === 'word/document.xml'));
  check('the new form, filled: number, the safety officer, the approval day, the marker', sx.includes('WK-0611-1') && sx.includes(SITE.owner) && sx.includes('05/11/2026') && sx.includes(SIGN_MARK));
  const pdf = await PDFDocument.load(g.files[base0 + '.pdf']);
  const xo = (i) => { const res = pdf.getPage(i).node.Resources(); const d = res && res.lookup(PDFName.of('XObject')); return d ? d.entries().length : 0; };
  check('the PDF: the form\'s 2 pages, signed on the marker\'s page only, the signature alone (no stamp, no date: 05/11/2026 live PDF)', pdf.getPageCount() === 2 && xo(1) === 1 && xo(0) === 0, [pdf.getPageCount(), xo(0), xo(1)]);
  const st = parseSafety(db.ptw[ID].safety);
  check('the row: the filed path on its own line, the measures kept', st.permit === FILED_DIR + '/2026-11/2026-11-06 - הרשאה WK-0611-1 - החלפת מלכודת קיטור, ריתוך.pdf' && st.chk.hot.fw === 'יוסי' && db.ptw[ID].safety.split('\n').filter((x) => x.indexOf(PERMIT_MARK) === 0).length === 1, db.ptw[ID].safety);
  const pm = db.mails.filter((x) => x.att.length);
  check('the weekly mail off: one permit mail, to Michael only, a trial, the PDF attached', pm.length === 1 && pm[0].to.join() === 'owner@tapugan.co.il' && !pm[0].cc.length && pm[0].subj === TRY_PREFIX + PERMIT_SUBJECT({ desc: 'החלפת מלכודת קיטור, ריתוך' }, FRI, false)
    && pm[0].att[0]['@odata.type'] === '#microsoft.graph.fileAttachment' && /\.pdf$/.test(pm[0].att[0].name) && pm[0].att[0].contentBytes.indexOf('JVBER') === 0, pm.map((x) => [x.subj, x.to, x.att.length]));
  check('the permit mail: right-to-left, Michael\'s signature, keyboard characters only', /^<div dir="rtl" style="direction:rtl;/.test(pm[0].html) && pm[0].html.includes(SITE.signature) && !/[–—־«»“”…]/.test(pm[0].html.replace(SITE.signature, '')));
  check('no error recorded', !(PERMIT_ERR in db.state), db.state[PERMIT_ERR]);

  // the weekly mail on and works_permit_to set: maintenance, Michael in copy; an address outside the company dropped
  db.state.works_mail_on = 'true'; db.state[PERMIT_TO] = JSON.stringify({ to: ['worker14@tapugan.co.il', 'x@gmail.com'], cc: ['boss@tapugan.co.il'] });
  db.mails = [];
  const again = await worksPermit(ENV, ID, false, mailDeps);
  check('again (routine-db works_permit): a NEW file " 1", the row line replaced, not added', again.ok && g.puts[g.puts.length - 1] === base0 + ' 1.pdf' && parseSafety(db.ptw[ID].safety).permit.endsWith(' 1.pdf') && db.ptw[ID].safety.split('\n').filter((x) => x.indexOf(PERMIT_MARK) === 0).length === 1, again);
  check('the routine-db op mails Michael only, as a trial, even with the weekly mail on (security review 05/11/2026)', db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && !db.mails[0].cc.length && db.mails[0].subj.indexOf('ניסיון: ') === 0, db.mails.map((x) => [x.to, x.subj]));
  db.mails = [];
  await permitRun(ENV, ID, false, Date.now(), mailDeps);
  check('to maintenance, copy to the boss and Michael, not a trial, outside addresses dropped', db.mails.length === 1 && db.mails[0].to.join() === 'worker14@tapugan.co.il' && db.mails[0].cc.join() === 'boss@tapugan.co.il,owner@tapugan.co.il' && db.mails[0].subj.indexOf(TRY_PREFIX) < 0, db.mails[0] && [db.mails[0].to, db.mails[0].cc, db.mails[0].subj]);
  check('the signed permit to maintenance: Michael in copy and kept in his Sent Items, for the record (05/11/2026)', db.mails[0].save === true && db.mails[0].cc.indexOf('owner@tapugan.co.il') >= 0);
  // 11/12/2026 (security review): a manager change sends the approved work back to pending while the PDF is built
  { const okS = db.ptw[ID].s; db.mails = []; db.flipOnPatch = ID;
    const w = await permitRun(ENV, ID, false, Date.now(), mailDeps);
    check('a change that sends the work back to pending during the build: no signed permit mail, "withdrawn"', !w.ok && w.error === 'withdrawn' && db.mails.length === 0 && db.ptw[ID].s === S_PEND, [w, db.mails.length, db.ptw[ID].s]);
    db.ptw[ID].s = okS; db.flipOnPatch = null; }
  db.state[PERMIT_TO] = JSON.stringify({ to: ['x@gmail.com'] }); db.mails = [];
  await worksPermit(ENV, ID, false, mailDeps);
  check('works_permit_to with no company address: Michael only, a trial', db.mails[0].to.join() === 'owner@tapugan.co.il' && db.mails[0].subj.indexOf(TRY_PREFIX) === 0);
  db.ptw['wk-2026-11-06-5'] = row('wk-2026-11-06-5');
  check('the op refuses: a missing work, a bad id, a pending one', (await worksPermit(ENV, 'wk-2026-11-06-9', false, mailDeps)).error === 'missing' && (await worksPermit(ENV, '../x', false, mailDeps)).error === 'bad id'
    && (await worksPermit(ENV, 'wk-2026-11-06-5', false, mailDeps)).error === 'status: ' + S_PEND);
  check('the closed version only of a closed row', (await worksPermit(ENV, ID, true, mailDeps)).error === 'status: ' + S_OK);
  delete db.ptw['wk-2026-11-06-5'];

  // closing from the link: the closed version, to Michael only
  db.state.works_mail_on = 'false'; db.mails = []; const nput = g.puts.length;
  const c = await post([['k', tok], ['op', 'close'], ['n', '1'], ['done', '1'], ['end', '14:30'], ['c30', '15:00'], ['by', 'נועם']], { noWeek: true });
  check('closed; the page as before', c.st === 200 && db.ptw[ID].s === S_CLOSED, c.st);
  const cpdf = g.puts.slice(nput).find((x) => /\.pdf$/.test(x)) || '';
  check('the closed version filed beside: " - סגורה"', cpdf === MONTH + '/2026-11-06 - הרשאה WK-0611-1 - החלפת מלכודת קיטור, ריתוך - סגורה.pdf', g.puts.slice(nput));
  const cwn = g.puts.slice(nput).find((x) => / - סגורה\.docx$/.test(x));
  const cw = cwn ? await entryText(readZip(g.files[cwn]).find((e) => e.name === 'word/document.xml')) : '';
  check('...with the end time and who closed', cw.includes('14:30') && cw.includes('נועם'));
  check('...to Michael only, not a trial, attached', db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && !db.mails[0].cc.length && db.mails[0].subj.indexOf('הרשאה סגורה: ') === 0 && db.mails[0].att.length === 1, db.mails.map((x) => x.subj));
  const cst = parseSafety(db.ptw[ID].safety);
  check('the row keeps both lines: the approved and the closed', cst.permit.endsWith('.pdf') && cst.permitc.endsWith(' - סגורה.pdf') && cst.chk.close.end === '14:30', db.ptw[ID].safety);

  // a failure never undoes the approval
  const ID2 = 'wk-2026-11-06-2'; db.ptw[ID2] = row(ID2); g.noTemplate = true; db.mails = [];
  r = await decide(ID2, 'approve');
  const err = JSON.parse(db.state[PERMIT_ERR] || '{}');
  check('a template missing: still approved, the page says so in red, the error kept', r.st === 200 && db.ptw[ID2].s === S_OK && r.h.includes('ההרשאה החתומה לא נוצרה') && err.id === ID2 && /template missing/.test(err.error), [r.st, err]);
  check('...and maintenance still got the decision mail', db.mails.length === 1 && db.mails[0].subj.indexOf('אושרה: ') >= 0, db.mails.map((x) => x.subj));
  g.noTemplate = false;

  // the factory's workers: the same new form (06/12/2026, "one for both"), the performer "maintenance workers", the marker
  const ID3 = 'wk-2026-11-06-3'; db.ptw[ID3] = row(ID3, { con: EMP_LABEL, num: 'WK-0611-3' }); delete db.state[PERMIT_ERR];
  r = await decide(ID3, 'approve');
  const ex = Object.keys(g.files).find((x) => /WK-0611-3 .*\.docx$/.test(x));
  const exx = ex ? await entryText(readZip(g.files[ex]).find((e) => e.name === 'word/document.xml')) : '';
  check('maintenance workers: the same form, performer = maintenance workers, the officer and the marker', !!ex && exx.includes('עובדי אחזקה של המפעל') && exx.includes(SITE.owner + ', ממונה הבטיחות') && exx.includes(SIGN_MARK) && !(PERMIT_ERR in db.state), [ex, db.state[PERMIT_ERR]]);
  check('a big PDF: the mail carries the link, not the file', permitHtml({ desc: 'x', cats: [] }, FRI, false, 'a.pdf', 'https://od/x', false).includes('href="https://od/x"') && !permitHtml({ desc: 'x', cats: [] }, FRI, false, 'a.pdf', 'https://od/x', true).includes('https://od/x'));

  // the app decides (06/11/2026, Michael: "approve and return from the app"): the same path as the mail link
  console.log('\n9. the app decides: op decide');
  { const A = 'wk-2026-11-06-4', B = 'wk-2026-11-06-5', C = 'wk-2026-11-06-6', D = 'wk-2026-11-06-7';
    [A, B, C, D].forEach((i) => { db.ptw[i] = row(i, { num: 'WK-0611-' + i.slice(-1) }); });
    db.ptw[B].safety = GATE_MARK + 'חסר מבחן גזים' + '\n' + db.ptw[B].safety;
    delete db.state[PERMIT_ERR]; db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['worker14@tapugan.co.il'], cc: ['boss@tapugan.co.il'] });
    db.mails = []; const np0 = g.puts.length;
    let x = await app({ op: 'decide', id: A, ver: db.ptw[A].ver, act: 'approve', why: 'לגדר את האזור' }, 'admin');
    check('app approve (weekly mail on): row approved, notes first in safety, the response carries them', x.st === 200 && x.j.ok && x.j.s === S_OK && db.ptw[A].s === S_OK && db.ptw[A].safety.startsWith(OKN_MARK + 'לגדר את האזור') && x.j.safety.startsWith(OKN_MARK + 'לגדר את האזור'), x);
    check('...the decision mail went to the weekly list (not a trial) and the response says so', db.mails.some((m) => m.subj.indexOf('אושרה: ') === 0 && m.to.join() === 'worker14@tapugan.co.il' && m.cc.join() === 'boss@tapugan.co.il' && m.html.includes('הערות הממונה: </b>לגדר את האזור')) && x.j.mailed.to.join() === 'worker14@tapugan.co.il' && !x.j.mailed.trial, [x.j.mailed, db.mails.map((m) => m.subj)]);
    check('...and the signed permit run started and finished (filed, mailed)', x.j.permit === 'done' && g.puts.length > np0 && db.mails.some((m) => m.att.length), [x.j.permit, g.puts.length - np0]);
    db.state.works_mail_on = 'false'; db.mails = []; const np1 = g.puts.length;
    x = await app({ op: 'decide', id: C, ver: db.ptw[C].ver, act: 'approve' }, 'admin');
    check('app approve (weekly mail off): the decision mail is a trial to the owner only', x.st === 200 && x.j.mailed.trial === true && x.j.mailed.to.join() === 'owner@tapugan.co.il' && db.mails.some((m) => m.subj.indexOf(TRY_PREFIX + 'אושרה: ') === 0 && m.to.join() === 'owner@tapugan.co.il'), [x.st, x.j && x.j.mailed, db.mails.map((m) => m.subj)]);
    check('...no notes: no notes line, the permit filed', db.ptw[C].s === S_OK && db.ptw[C].safety.indexOf(OKN_MARK) < 0 && g.puts.length > np1);
    // 06/11/2026 (handoff gap (b)): the day of the approval is kept, so the closed permit signs with it, not the closing day
    { const okd = parseSafety(db.ptw[C].safety).okd, okdA = parseSafety(db.ptw[A].safety);
      check('...the approval day is kept in safety (DD/MM/YYYY), with notes or without, and survives a rebuild', /^\d{2}\/\d{2}\/\d{4}$/.test(okd) && /^\d{2}\/\d{2}\/\d{4}$/.test(okdA.okd) && okdA.okn === 'לגדר את האזור' && parseSafety(buildSafety(okdA)).okd === okdA.okd, [okd, okdA]); }
    db.mails = []; const np2 = g.puts.length;
    x = await app({ op: 'decide', id: B, ver: db.ptw[B].ver, act: 'approve' }, 'admin');
    check('app approve with a gate line: 409, still pending, nothing sent, no permit', x.st === 409 && /gate/.test(x.j.error) && db.ptw[B].s === S_PEND && !db.mails.length && g.puts.length === np2, [x.st, x.j]);
    x = await app({ op: 'decide', id: D, ver: db.ptw[D].ver, act: 'reject', why: '' }, 'good');
    check('app reject without a reason: 400, still pending, nothing sent', x.st === 400 && db.ptw[D].s === S_PEND && !db.mails.length, [x.st, x.j]);
    x = await app({ op: 'decide', id: D, ver: db.ptw[D].ver, act: 'reject', why: 'להשלים בדיקת גזים' }, 'good');
    check('app reject with a reason: S_REJ, the REJ_MARK line first, the "for fix" mail, no permit', x.st === 200 && x.j.s === S_REJ && db.ptw[D].s === S_REJ && db.ptw[D].safety.startsWith(REJ_MARK + 'להשלים בדיקת גזים') && x.j.permit === '' && g.puts.length === np2 && db.mails.length === 1 && db.mails[0].subj.indexOf(TRY_PREFIX + 'לתיקון: ') === 0 && db.mails[0].html.includes('להשלים בדיקת גזים'), [x.st, x.j, db.mails.map((m) => m.subj)]);
    db.mails = [];
    x = await app({ op: 'decide', id: A, ver: db.ptw[A].ver, act: 'reject', why: 'x' }, 'good');
    check('already decided: 409, nothing written or sent', x.st === 409 && db.ptw[A].s === S_OK && !db.mails.length, [x.st, x.j]);
    x = await app({ op: 'decide', id: B, ver: db.ptw[B].ver, act: 'reject', why: 'x' }, 'viewer');
    check('a viewer role: 403, still pending', x.st === 403 && db.ptw[B].s === S_PEND, x.st);
    x = await app({ op: 'decide', id: B, ver: db.ptw[B].ver, act: 'reject', why: 'x' });
    check('no sign-in: 401', x.st === 401 && db.ptw[B].s === S_PEND, x.st);
console.log('\n15b. works_permit_err after a good run of the same work (24/12/2026: never cleared)');
{
  const { permitErrClear } = await import('./_build/works.mjs');
  const X = 'wk-2026-11-06-9', Y = 'wk-2026-11-06-10';
  const keep = [db.state.works_mail_on, db.state.works_mail_to, db.state[PERMIT_ERR]];
  db.state.works_mail_on = 'false'; db.ptw[X] = row(X, { num: 'WK-0611-9' }); db.ptw[Y] = row(Y, { num: 'WK-0611-10' });
  const old = (id, error, more) => JSON.stringify({ id, closed: false, at: '2026-11-05T08:00:00.000Z', error, ...more });
  const errNow = () => JSON.parse(db.state[PERMIT_ERR]);
  db.state[PERMIT_ERR] = old(X, 'template missing');
  let x = await app({ op: 'decide', id: X, ver: db.ptw[X].ver, act: 'approve' }, 'admin');
  check('the permit of the failed work is filed on a later run: error null, the old one kept as last', x.j.permit === 'done' && errNow().error === null && errNow().last.error === 'template missing' && errNow().last.id === X, [x.j.permit, db.state[PERMIT_ERR]]);
  db.state[PERMIT_ERR] = old(X, 'template missing');
  x = await app({ op: 'decide', id: Y, ver: db.ptw[Y].ver, act: 'approve' }, 'admin');
  check('a good run of ANOTHER work leaves it: that permit is still missing', x.j.permit === 'done' && errNow().error === 'template missing', db.state[PERMIT_ERR]);
  const r = await worksPermit(ENV, X, false, mailDeps);
  check('the recovery op (routine-db works_permit) clears it too', r.ok && errNow().error === null, [r.ok, db.state[PERMIT_ERR]]);
  db.state[PERMIT_ERR] = old(X, 'mail: 500');
  await worksPermit(ENV, X, false, mailDeps);
  check('... but not a failed mail to maintenance: the recovery mails Michael only', errNow().error === 'mail: 500', db.state[PERMIT_ERR]);
  const T0 = Date.parse('2026-11-06T00:00:00Z');
  check('an error newer than the run, a failed closed version after an approved run, or no error: left', permitErrClear(old(X, 'e', { at: '2026-11-06T01:00:00.000Z' }), X, false, T0, false, T0) === null
    && permitErrClear(old(X, 'e', { closed: true }), X, false, T0, false, T0) === null && permitErrClear(undefined, X, false, T0, false, T0) === null
    && JSON.parse(permitErrClear(old(X, 'e'), X, true, T0, false, T0)).error === null);
  [db.state.works_mail_on, db.state.works_mail_to, db.state[PERMIT_ERR]] = keep; if (keep[2] === undefined) delete db.state[PERMIT_ERR];
  delete db.ptw[X]; delete db.ptw[Y];
}

    { const E = 'wk-2026-11-06-8'; db.ptw[E] = row(E, { num: 'WK-0611-8' }); db.mails = [];
      const m = await app({ op: 'decide', id: E, act: 'approve' }, 'good');
      check('security review 06/11/2026: a manager who is not the safety officer cannot approve (the permit carries his signature): 403, nothing sent', m.st === 403 && db.ptw[E].s === S_PEND && !db.mails.length, m);
      db.ptw[E].ver = '2026-11-06T09:00:00Z';
      const v1 = await app({ op: 'decide', id: E, act: 'approve', ver: '2026-11-06T08:00:00Z' }, 'admin');
      check('...the row changed after the screen loaded (another ver): 409 "changed", nothing sent', v1.st === 409 && v1.j.error === 'changed' && db.ptw[E].s === S_PEND && !db.mails.length, v1);
      const v0 = await app({ op: 'decide', id: E, act: 'approve' }, 'admin');
      check('...no ver from the screen while the row has one: 409', v0.st === 409 && db.ptw[E].s === S_PEND, v0);
      const v2 = await app({ op: 'decide', id: E, act: 'approve', ver: '2026-11-06T09:00:00Z' }, 'admin');
      check('...the same ver: approved', v2.st === 200 && db.ptw[E].s === S_OK, v2); }
    check('a bad id or a bad act: 400', (await app({ op: 'decide', id: '../x', act: 'approve' }, 'admin')).st === 400 && (await app({ op: 'decide', id: 'ctr26-1', act: 'approve' }, 'admin')).st === 400 && (await app({ op: 'decide', id: B, ver: db.ptw[B].ver, act: 'nuke' }, 'good')).st === 400 && db.ptw[B].s === S_PEND);
    delete db.state.works_mail_on; delete db.state.works_mail_to; [A, B, C, D].forEach((i) => delete db.ptw[i]); }
  globalThis.fetch = base;
}
console.log('\n16. op reask: an approved work a manager changed goes back to Michael (11/12/2026)');
{ db.mails = []; db.guess = {};
  const P = 'wk-2026-11-06-9', Q = 'wk-2026-11-06-10';
  db.ptw[P] = { id: P, num: 'WK-0611-9', con: 'x', sup: 's', ph: '', wkr: 'w', area: 'a', dep: '', ds: '2026-11-06', de: '2026-11-06', ts: '', te: '', types: '', safety: '', desc: 'moved work', s: S_PEND, ver: 'v1' };
  db.ptw[Q] = Object.assign({}, db.ptw[P], { id: Q, num: 'WK-0611-10', s: S_OK });
  let x = await app({ op: 'reask', id: P }, 'good');
  check('a pending work: one approval mail, to Michael only, with its approve button', x.st === 200 && x.j.ok && db.mails.length === 1 && db.mails[0].to.join() === 'owner@tapugan.co.il' && !db.mails[0].cc.length && (db.mails[0].html.match(/\/go\/ok\//g) || []).length === 1, [x.st, x.j, db.mails.length]);
  x = await app({ op: 'reask', id: Q }, 'good');
  check('a work that is not pending: 409, no mail', x.st === 409 && db.mails.length === 1, [x.st, x.j]);
  x = await app({ op: 'reask', id: '../x' }, 'good');
  check('a bad id: 400', x.st === 400 && db.mails.length === 1, x.st);
  x = await app({ op: 'reask', id: P }, 'viewer');
  check('a viewer: 403, no mail', x.st === 403 && db.mails.length === 1, x.st);
  x = await app({ op: 'reask', id: P });
  check('no sign-in: 401, no mail', x.st === 401 && db.mails.length === 1, x.st);
  { const OLD = 'wk-2026-10-30-1'; db.ptw[OLD] = Object.assign({}, db.ptw[P], { id: OLD, num: 'WK-3010-1' }); const n0 = db.mails.length;
    const y = await app({ op: 'reask', id: OLD }, 'good');
    check('a pending work whose Friday passed: 409, no mail', y.st === 409 && /friday/.test(y.j.error) && db.mails.length === n0, [y.st, y.j]); delete db.ptw[OLD]; }
  for (let i = 0; i < 4; i++) x = await app({ op: 'reask', id: P }, 'good');
  check('more than REASK_HOUR an hour for one work: 429, no more mail', x.st === 429 && db.mails.length === REASK_HOUR, [x.st, db.mails.length]);
}

console.log('\n17. the weekly mail to maintenance from the app (25/12/2026, ops mail_state / mail_send)');
{ const keepState = db.state, keepMails = db.mails, keepNow = NOW, keepSend = mailDeps.sendMailTo;
  NOW = Date.parse('2026-11-05T08:00:00Z');
  const AT = String.fromCharCode(64), A1 = 'worker14' + AT + 'tapugan.co.il', A2 = 'worker15' + AT + 'tapugan.co.il', OWN = 'owner' + AT + 'tapugan.co.il';
  db.state = { works_mail_on: 'true', works_mail_to: JSON.stringify({ to: [A1, A2], cc: [OWN] }) }; db.mails = [];
  let x = await app({ op: 'mail_state' }, ADMIN2);
  check('mail_state (admin): the Friday, on, open, not sent, the list from the database; sends nothing', x.st === 200 && x.j.friday === FRI && x.j.on === true && x.j.open === true && x.j.sent === false && x.j.maybe === false && x.j.to.join() === A1 + ',' + A2 && x.j.cc.join() === OWN && !db.mails.length, [x.st, x.j]);
  { const r1 = [(await app({ op: 'mail_state' }, ADMIN1)), (await app({ op: 'mail_send', friday: FRI }, ADMIN1)), (await app({ op: 'mail_send', friday: FRI }, 'admin'))];
    check('the admin without the second factor in this session (aal1, or a token with no level): 401 "mfa required" on both ops, nothing sent', r1.every((r) => r.st === 401 && r.j.error === 'mfa required') && !db.mails.length && !db.state.works_mail_last, r1.map((r) => [r.st, r.j])); }
  const refused = [];
  for (const op of ['mail_state', 'mail_send']) for (const who of ['good', 'viewer', undefined]) refused.push((await app({ op, friday: FRI }, who)).st);
  check('a manager, a viewer and no sign-in: refused on both ops (403, 403, 401), nothing sent, the week not taken', refused.join() === '403,403,401,403,403,401' && !db.mails.length && !db.state.works_mail_last, refused);
  { const r = await onRequest({ request: new Request(URL0, { method: 'POST', body: JSON.stringify({ op: 'mail_send', friday: FRI }), headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Authorization: 'Bearer ' + ADMIN2 } }), env: ENV });
    check('another origin with the admin session: 403, nothing sent', r.status === 403 && !db.mails.length, r.status); }
  x = await app({ op: 'mail_send', friday: '2026-10-30' }, ADMIN2);
  const noFri = await app({ op: 'mail_send' }, ADMIN2);
  check('mail_send for a week the screen did not show (or none): 409, nothing sent', x.st === 409 && x.j.error === 'another week' && noFri.st === 409 && !db.mails.length && !db.state.works_mail_last, [x.st, noFri.st]);
  db.casRace = true; db.state.works_mail_last = '2026-10-30';
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  check('two clicks at once (the other took the Friday first): 409 "already sent", this one sends nothing', x.st === 409 && x.j.error === 'already sent' && !db.mails.length, [x.st, x.j]);
  delete db.state.works_mail_last;
  x = await app({ op: 'mail_send', friday: FRI, to: ['thief' + AT + 'tapugan.co.il'], cc: ['x' + AT + 'evil.example'], html: '<b>x</b>', subject: 'x' }, ADMIN2);
  check('mail_send (admin): ONE mail, to the list from the database only (nothing of the mail comes from the caller), kept in Sent Items, the Friday stamped',
    x.st === 200 && x.j.ok === true && db.mails.length === 1 && db.mails[0].to.join() === A1 + ',' + A2 && db.mails[0].cc.join() === OWN && db.mails[0].subj === MAIL_SUBJECT(FRI) && db.mails[0].html.includes('/go/works/') && !db.mails[0].html.includes('<b>x</b>') && db.mails[0].save === true && db.state.works_mail_last === FRI, [x.st, x.j, db.mails.length]);
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  const st2 = await app({ op: 'mail_state' }, ADMIN2);
  check('a second click: 409 "already sent", no second mail; mail_state says sent', x.st === 409 && x.j.error === 'already sent' && db.mails.length === 1 && st2.j.sent === true && st2.j.maybe === false, [x.st, st2.j]);
  delete db.state.works_mail_last; db.state.works_mail_on = 'false'; db.mails = [];
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  const stOff = await app({ op: 'mail_state' }, ADMIN2);
  check('the weekly mail switched off: 409, nothing sent, the week not taken; mail_state says off', x.st === 409 && x.j.error === 'off' && !db.mails.length && !db.state.works_mail_last && stOff.j.on === false, [x.st, x.j]);
  db.state.works_mail_on = 'true'; db.state.works_mail_to = JSON.stringify({ to: ['a' + AT + 'evil.example'], cc: [] });
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  check('a list in the database that is not of the factory domain: 409, nothing sent', x.st === 409 && !db.mails.length, [x.st, x.j]);
  db.state.works_mail_to = JSON.stringify({ to: [A1], cc: [] });
  mailDeps.sendMailTo = async () => { throw new Error('outlook 500'); };
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  const st3 = await app({ op: 'mail_state' }, ADMIN2);
  mailDeps.sendMailTo = keepSend;
  const after = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  check('an unclear answer of Outlook: 502 "maybe sent", the Friday stays taken and marked, mail_state says maybe, a second click sends nothing and says "maybe sent" again',
    x.st === 502 && x.j.maybe_sent === true && db.state.works_mail_last === FRI && db.state.works_mail_maybe === FRI && st3.j.sent === true && st3.j.maybe === true && after.st === 502 && after.j.maybe_sent === true && !db.mails.length, [x.st, x.j, st3.j, after.st]);
  delete db.state.works_mail_last; delete db.state.works_mail_maybe;
  mailDeps.sendMailTo = async () => { throw new Error('outlook 403'); };
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  mailDeps.sendMailTo = keepSend;
  check('a send Outlook refused: 502 "not sent", the Friday given back', x.st === 502 && x.j.error === 'not sent' && !x.j.maybe_sent && db.state.works_mail_last === 'none', [x.st, x.j, db.state.works_mail_last]);
  // hostile input (25/12/2026; the separate agent's run was blocked, so its cases are here)
  { delete db.state.works_mail_last; delete db.state.works_mail_maybe; db.mails = [];
    const raw = async (headers, body) => { const r = await onRequest({ request: new Request(URL0, { method: 'POST', body, headers: { Origin: ORIGIN, ...headers } }), env: ENV }); let j = null; try { j = await r.clone().json(); } catch (e) {} return { st: r.status, j }; };
    const J = { 'Content-Type': 'application/json' }, send = JSON.stringify({ op: 'mail_send', friday: FRI });
    const bad = [];
    for (const f of [[FRI], { toString: 1 }, 20261106, true, null, FRI + ' ', ' ' + FRI, FRI + '\n']) bad.push((await app({ op: 'mail_send', friday: f }, ADMIN2)).st);
    check('friday that is not exactly the string of this week (an array holding it, a number, an object, spaces): 409, nothing sent', bad.every((st) => st === 409) && !db.mails.length && !db.state.works_mail_last, bad);
    const opArr = await app({ op: ['mail_send'], friday: FRI }, ADMIN2);
    check('op as an array: unknown op, nothing sent', opArr.st === 400 && !db.mails.length, opArr.st);
    const b64 = (v) => 'h.' + Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url') + '.s';
    const toks = [{ aal: ['aal2'] }, { aal: 'AAL2' }, { aal: 'aal2 ' }, { aal: 'aal3' }, { aal: 2 }, { aal: null }, { aal: { aal: 'aal2' } }, '["aal2"]', '"aal2"', 'null'].map(b64)
      .concat(['h.%%%.s', 'h..s', ADMIN2.split('.')[1], 'x'.repeat(200000)]);
    const aalSt = []; for (const t of toks) { ADMIN_ALSO = t; aalSt.push((await raw({ ...J, Authorization: 'Bearer ' + t }, send)).st); } ADMIN_ALSO = null;
    check('an accepted admin session whose token does not say exactly aal2 (a list, other case, a space, other shapes, not a token): 401 each, nothing sent', aalSt.every((st) => st === 401) && !db.mails.length && !db.state.works_mail_last, aalSt);
    const noJson = await raw({ ...J, Authorization: 'Bearer ' + ADMIN2 }, '{op:');
    const huge = await raw({ ...J, Authorization: 'Bearer ' + ADMIN2 }, '{"op":"mail_send","friday":"' + FRI + '","__proto__":{"role":"admin","ok":true},"constructor":{"prototype":{"ok":true}},"pad":"' + 'x'.repeat(1000000) + '"}');
    check('a body that is not JSON: unknown op; a 1MB body with __proto__: handled as an ordinary send (one mail), only the fixed fields come back', noJson.st === 400 && huge.st === 200 && db.mails.length === 1 && Object.keys(huge.j).sort().join() === 'cc,friday,ok,to', [noJson.st, huge.st, db.mails.length]);
    delete db.state.works_mail_last; db.mails = [];
    const many = await Promise.all(Array.from({ length: 20 }, () => app({ op: 'mail_send', friday: FRI }, ADMIN2)));
    check('20 sends at once: ONE mail, one 200, the rest 409', db.mails.length === 1 && many.filter((r) => r.st === 200).length === 1 && many.filter((r) => r.st === 409).length === 19, [db.mails.length, many.map((r) => r.st).join()]);
    delete db.state.works_mail_last; db.mails = [];
    db.state.works_mail_to = JSON.stringify({ to: ['<img src=x onerror=1>' + AT + 'tapugan.co.il', 'a\r\nBcc: x' + AT + 'tapugan.co.il', 'ok' + AT + 'tapugan.co.il.evil.example', A1], cc: Array.from({ length: 500 }, (_, i) => 'w' + i + AT + 'tapugan.co.il') });
    const odd = await app({ op: 'mail_state' }, ADMIN2);
    check('odd values in the list of the database: only plain factory addresses come back (no markup, no control characters), at most 6 and 4', odd.st === 200 && odd.j.to.join() === A1 && odd.j.cc.length === 4 && !/[<>\r\n]/.test(JSON.stringify(odd.j)), odd.j);
    db.state.works_mail_to = JSON.stringify({ to: [A1], cc: [] });
  }
  NOW = Date.parse('2026-11-07T08:00:00Z');
  x = await app({ op: 'mail_send', friday: FRI }, ADMIN2);
  check('a click with last week\'s Friday after it passed: 409, nothing sent', x.st === 409 && x.j.error === 'another week' && !db.mails.length, [x.st, x.j]);
  db.state = keepState; db.mails = keepMails; NOW = keepNow; mailDeps.sendMailTo = keepSend;
}

console.log('\na permit that is still open after its end day (25/12/2026, integration matrix gap 13)');
{ const WK = await import('./_build/works.mjs');
  const T = '2026-12-27';
  const rows = [
    { id: 'p1', ds: '2026-12-10', de: '2026-12-12', s: '\u05e4\u05ea\u05d5\u05d7', con: 'CONTRACTOR-NAME', desc: 'FREE-TEXT' },   // 15 days after the end
    { id: 'wk-2026-12-18-2', ds: '2026-12-18', de: '2026-12-18', s: '\u05d1\u05d1\u05d9\u05e6\u05d5\u05e2' },                                // in work is open too; an older Friday
    { id: 'p3', ds: '2026-12-27', de: '2026-12-27', s: '\u05e4\u05ea\u05d5\u05d7' },                                               // ends today: not yet
    { id: 'p4', ds: '2026-12-01', de: '2026-12-01', s: '\u05e1\u05d2\u05d5\u05e8' },
    { id: 'p5', ds: '2026-12-01', de: '2026-12-01', s: '\u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8' },                                       // never approved = never opened
    { id: 'p6', ds: '2026-12-01', de: '2026-12-01', s: '\u05de\u05d1\u05d5\u05d8\u05dc' }, { id: 'p7', ds: '2026-12-01', de: '2026-12-01', s: '\u05e0\u05d3\u05d7\u05d4' },
    { id: 'p8', ds: '2026-12-20', de: null, s: '\u05e4\u05ea\u05d5\u05d7' },                                                       // no end day: the start day
    { id: 'p9', ds: null, de: null, s: '\u05e4\u05ea\u05d5\u05d7' }];                                                              // no day at all: not counted
  const has = typeof WK.ptwOverdue === 'function' && typeof WK.ptwOverdueLine === 'function';
  check('gap 13: ptwOverdue and ptwOverdueLine are there', has);
  const o = has ? WK.ptwOverdue(rows, T) : null;
  check('gap 13: open (also in work) and the end day passed; not one that ends today, not closed, cancelled, rejected or waiting for approval', o && o.n === 3 && o.oldest === 15, o);
  check('gap 13: nothing = null, not read = null', has && WK.ptwOverdue([rows[2], rows[3]], T) === null && WK.ptwOverdue(null, T) === null);
  check('gap 13: the line, many', has && WK.ptwOverdueLine(o) === '\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d4\u05dd \u05e2\u05d1\u05e8: 3. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05dc\u05e4\u05e0\u05d9 15 \u05d9\u05de\u05d9\u05dd.', has && WK.ptwOverdueLine(o));
  check('gap 13: the line, one', has && WK.ptwOverdueLine(WK.ptwOverdue([rows[1]], T)) === '\u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d5 \u05e2\u05d1\u05e8 \u05dc\u05e4\u05e0\u05d9 9 \u05d9\u05de\u05d9\u05dd.', has && WK.ptwOverdueLine(WK.ptwOverdue([rows[1]], T)));
  check('gap 13: no line for nothing', has && WK.ptwOverdueLine(null) === '');
  check('gap 13: the read asks for id, days and state only, and leaves out what was never open', has && /^ptw\?select=id,ds,de,s&s=not\.in\.\(/.test(WK.PTW_OVERDUE_Q) && !/desc|con|wkr/.test(WK.PTW_OVERDUE_Q), has && WK.PTW_OVERDUE_Q);
  // 25/12/2026 (review of the gaps PR): open is "open" or "in work" only (as wa-topics/ops.md says), one day is said in words
  check('review: a state the app does not give an open permit ("waiting for a check", empty) is not counted; "in work" with a space is', has && WK.ptwOverdue([{ id: 'a', ds: '2026-12-01', de: '2026-12-01', s: '\u05de\u05de\u05ea\u05d9\u05df \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4' }, { id: 'b', ds: '2026-12-01', de: '2026-12-01', s: null }, { id: 'c', ds: '2026-12-01', de: '2026-12-01', s: '\u05d8\u05d9\u05d5\u05d8\u05d4' }], T) === null
    && (WK.ptwOverdue([{ id: 'a', ds: '2026-12-20', de: '2026-12-20', s: ' \u05d1\u05d1\u05d9\u05e6\u05d5\u05e2 ' }], T) || {}).n === 1 && Array.isArray(WK.PTW_OPEN) && WK.PTW_OPEN.length === 2, WK.ptwOverdue([{ id: 'c', ds: '2026-12-01', de: '2026-12-01', s: '\u05d8\u05d9\u05d5\u05d8\u05d4' }], T));
  check('review: one permit that ended yesterday: "yesterday", never "1 days"', has && WK.ptwOverdueLine(WK.ptwOverdue([{ id: 'a', ds: '2026-12-26', de: '2026-12-26', s: '\u05e4\u05ea\u05d5\u05d7' }], T)) === '\u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d5 \u05e2\u05d1\u05e8 \u05d0\u05ea\u05de\u05d5\u05dc.', has && WK.ptwOverdueLine(WK.ptwOverdue([{ id: 'a', ds: '2026-12-26', de: '2026-12-26', s: '\u05e4\u05ea\u05d5\u05d7' }], T)));
  check('review: many, the oldest from yesterday, and from two days ago', has && /\u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05d0\u05ea\u05de\u05d5\u05dc\.$/.test(WK.ptwOverdueLine({ n: 2, oldest: 1 })) && /\u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05dc\u05e4\u05e0\u05d9 \u05d9\u05d5\u05de\u05d9\u05d9\u05dd\.$/.test(WK.ptwOverdueLine({ n: 2, oldest: 2 })) && !/1 \u05d9\u05de\u05d9\u05dd/.test(WK.ptwOverdueLine({ n: 1, oldest: 1 }) + WK.ptwOverdueLine({ n: 2, oldest: 1 })));
  check('review: an end day that is no day is not counted (never "NaN days")', has && WK.ptwOverdue([{ id: 'a', ds: '2026-12-01', de: '2026-13-45', s: '\u05e4\u05ea\u05d5\u05d7' }], T) === null);
}
{ // 25/12/2026: an Origin that is present decides alone; the Referer is read only when there is no Origin
  const ours = 'https://tapugan-safety.pages.dev', req = (h) => isAllowedCaller(new Request(ours + '/api/x', { headers: h }), [ours]);
  check('allowed: our Origin / no Origin with our Referer / our Origin with a foreign Referer', req({ origin: ours }) && req({ referer: ours + '/p' }) && req({ origin: ours, referer: 'https://evil.example/' }));
  check('refused: foreign Origin with our Referer / "null" Origin with our Referer / nothing at all', !req({ origin: 'https://evil.example', referer: ours + '/p' }) && !req({ origin: 'null', referer: ours + '/p' }) && !req({}));
}
Date.now = realNow;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

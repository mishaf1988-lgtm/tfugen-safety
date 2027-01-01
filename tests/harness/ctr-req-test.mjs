// The requester's link and the list of contractors (11/12/2026, the plant shutdown of January 2027; DECISIONS 11/12/2026
// "עצירת מפעל: קישור מזמין עבודה"). The plant's project manager gets a link of his own: he registers a contractor and
// gets the contractor's link, whose page opens filled with what he typed; Michael's list becomes requests at once.
// Mocked network, nothing leaves.
import { goTarget } from './_build/_golink.mjs';
import { reqDigestDue, reqReportRows, reqReportHtml, reqReportSubject, reqReportNow, ctrProbe } from './_build/ctr-req.mjs';
import { remindDue, remindText, remindSubject, remindTick, remindDeps, REMIND_MODE, FIRST_PER_REQ, REMIND_N, plainName, waRemind, CTR_TEMPLATES, CTR_TPL_FIRST, CTR_TPL_AGAIN } from './_build/ctr-req.mjs';
import { ctrWaStatus, boardRows, boardText, boardDue, eventBoard, readBoardToken, BOARD_LAST, batchSentText } from './_build/ctr-req.mjs';
import { onRequest, reqCheck, addCheck, batchCheck, makeReqToken, readReqToken, inviteText, waLink, mailLink, REQ_STATE, sameOpen } from './_build/ctr-req.mjs';
import { stopOkText, stopOkSend, stopOkWaDue, stopOkCond, waStopOk, isStopEv, CTR_TPL_OK, NO_COND } from './_build/ctr-req.mjs';
import { onRequest as ctrRequest, readCtrToken, ctrExtra, formHtml as ctrFormHtml } from './_build/ctr-link.mjs';
import { onRequest as rdbRequest } from './_build/routine-db.mjs';
import { CTR_STATE, CTR_STATE_MAX, stateAdd, stateDone } from './_build/_ctr.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', ROUTINE_KEY: 'k-123', WEEKEND_QUIET: 'off' };
const BAD = /[—–־«»“”‘’→←…]/;
const NOW = Date.now();
const today = new Date(NOW).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const viaGo = (u) => { const m = /^(https:\/\/[^/]+)\/go\/(\w+)\/(.+)$/.exec(String(u)); return m ? m[1] + goTarget(m[2], decodeURIComponent(m[3])) : u; };

const db = { state: {}, talks: {}, guess: 0, reads: [] };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
const q = (u, k) => { const m = new RegExp('[?&]' + k + '=([^&]*)').exec(u); return m ? decodeURIComponent(m[1]) : null; };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/rpc/guess_hit')) { db.guess++; return json(db.guess); }
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET') {
      const eq = q(u, 'key'); if (!eq) return json([]);
      const keys = eq.startsWith('eq.') ? [eq.slice(3)] : eq.startsWith('in.(') ? eq.slice(4, -1).split(',') : [];
      return json(keys.filter((k) => db.state[k]).map((k) => ({ key: k, value: db.state[k].value, updated_at: db.state[k].updated_at })));
    }
    const rows = JSON.parse(init.body);
    if (m === 'PATCH') {
      const k = q(u, 'key').slice(3), at = q(u, 'updated_at');
      if (!db.state[k] || (at && db.state[k].updated_at !== at.slice(3))) return json([]);
      db.state[k] = { value: rows.value, updated_at: rows.updated_at }; return json([{ key: k }]);
    }
    const r = rows[0];
    if (db.state[r.key] && /ignore-duplicates/.test(init.headers.Prefer || '')) return json([]);
    db.state[r.key] = { value: r.value, updated_at: r.updated_at }; return json([{ key: r.key }]);
  }
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) { const m2 = /talk_id=in\.\(([^)]*)\)/.exec(decodeURIComponent(u)); const ids = m2 ? m2[1].split(',') : []; return json(db.reads.filter((r) => ids.indexOf(r.talk_id) >= 0)); }
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) {
    if (m === 'POST') { for (const r of JSON.parse(init.body)) db.talks[r.id] = { ...r }; return json([], 201); }
    return json([]);
  }
  return json([]);
};
const rdb = async (b) => (await rdbRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(b) }), env: ENV })).json();
const links = () => JSON.parse(db.state[CTR_STATE] ? db.state[CTR_STATE].value : '[]');
const reqs = () => JSON.parse(db.state[REQ_STATE] ? db.state[REQ_STATE].value : '[]');
const post = async (tok, fields, works) => {
  const p = new URLSearchParams(); p.set('k', tok); p.set('op', 'add');
  for (const [k, v] of Object.entries(fields)) p.set(k, v);
  for (const w of works || []) p.append('works', w);
  const body = p.toString();
  return onRequest({ request: new Request('https://x/api/ctr-req', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length), 'cf-connecting-ip': '1.2.3.4' }, body }), env: ENV });
};
const get = async (tok) => onRequest({ request: new Request('https://x/api/ctr-req?k=' + encodeURIComponent(tok)), env: ENV });
const tokOf = (u) => decodeURIComponent(/\/go\/\w+\/(.+)$/.exec(u)[1]);
const DS = addD(today, 30), DE = addD(today, 40);
const GOOD = { company: 'אלקטרו בע"מ', contact: 'דני כהן', mobile: '050-1234567', email: 'dani@example.test', ds: DS, de: DE };

console.log('reqCheck (ctr_req_link)');
{
  const base = { op: 'ctr_req_link', name: 'יוסי לוי', mobile: '0521234567', until: addD(today, 50), ins: true, ev: 'stop-2027-01', evn: 'עצירת ינואר' };
  check('a full request passes', !reqCheck(base, today).error, reqCheck(base, today));
  check('a field outside the list is refused', /not allowed/.test(reqCheck({ ...base, to: 'x' }, today).error || ''));
  check('a wrong mobile is refused', /mobile/.test(reqCheck({ ...base, mobile: '12345' }, today).error || ''));
  check('a wrong mail is refused', /email/.test(reqCheck({ ...base, email: 'no-at' }, today).error || ''));
  check('until in the past is refused', /past/.test(reqCheck({ ...base, until: addD(today, -1) }, today).error || ''));
  check('until too far is refused', /days ahead/.test(reqCheck({ ...base, until: addD(today, 400) }, today).error || ''));
  check('ins must be said', /ins/.test(reqCheck({ ...base, ins: undefined }, today).error || ''));
  check('ev must be a slug', /ev/.test(reqCheck({ ...base, ev: 'עצירה' }, today).error || ''));
}

console.log('addCheck (one contractor)');
{
  const ok = addCheck({ ...GOOD, works: ['hgt', 'hot'] }, today, 'both');
  check('a full contractor passes, mobile without dashes', ok.v && ok.extra.mobile === '0501234567' && ok.v.kind === 'temp', ok);
  check('both: no mail = an error in Hebrew', (addCheck({ ...GOOD, email: '' }, today, 'both').errors || []).some((e) => /מייל/.test(e)));
  check('both: a wrong mobile = an error', (addCheck({ ...GOOD, mobile: '0301234567' }, today, 'both').errors || []).some((e) => /נייד/.test(e)));
  check('one: a mobile alone is enough', !addCheck({ ...GOOD, email: '', contact: '' }, today, 'one').errors);
  check('one: neither = an error', (addCheck({ ...GOOD, email: '', mobile: '' }, today, 'one').errors || []).some((e) => /נייד או מייל/.test(e)));
  check('an unknown work is refused', !!addCheck({ ...GOOD, works: ['zzz'] }, today, 'both').errors);
  check('end before start is refused', !!addCheck({ ...GOOD, ds: DE, de: DS }, today, 'both').errors);
  check('a job that ended is refused', !!addCheck({ ...GOOD, ds: addD(today, -5), de: addD(today, -1) }, today, 'both').errors);
  check('errors are keyboard characters only', (addCheck({}, today, 'both').errors || []).every((e) => !BAD.test(e)));
}

console.log('ctrExtra (what a request may carry)');
{
  const x = ctrExtra({ req: 'qabc1234', rname: 'יוסי', contact: 'דני', mobile: '050 1234567', email: 'a@b.co', works: ['hgt', 'nope', 'hgt'], ev: 'stop-2027-01', src: 'req', status: 'approved', id: 'cxxx' });
  check('only the known fields, cleaned', x.req === 'qabc1234' && x.mobile === '0501234567' && x.works.length === 1 && !('status' in x) && !('id' in x), x);
  check('a bad mail or event is dropped', !('email' in ctrExtra({ email: 'x' })) && !('ev' in ctrExtra({ ev: 'A B' })));
}

console.log('ctr_req_link and the requester page');
let reqTok, reqId;
{
  const r = await rdb({ op: 'ctr_req_link', agent: 'wa', name: 'יוסי לוי', mobile: '0521234567', email: 'yossi@example.test', until: addD(today, 50), ins: true, ev: 'stop-2027-01', evn: 'עצירת ינואר' });
  check('the link comes back with a text to forward', r.ok && /\/go\/req\//.test(r.url) && r.text.indexOf(r.url) >= 0 && !BAD.test(r.text), r);
  check('the requester is kept in ctr_reqs', reqs().length === 1 && reqs()[0].ins === true && reqs()[0].ev === 'stop-2027-01');
  check('the /go link opens /api/ctr-req', /\/api\/ctr-req\?k=/.test(viaGo(r.url)));
  reqTok = tokOf(r.url); reqId = r.id;
  const t = await readReqToken(ENV, reqTok, NOW);
  check('the token is a requester token', t.id === reqId);
  const ctrTok = await readCtrToken(ENV, reqTok, NOW);
  check('a requester token does not open a contractor page', !!ctrTok.error);
  const pg = await get(reqTok); const h = await pg.text();
  check('the page opens with his name and the form', pg.status === 200 && h.indexOf('יוסי') >= 0 && /name="company"/.test(h) && /name="works"/.test(h), pg.status);
  const bad = await get(reqTok.slice(0, -2) + 'xx');
  check('a forged token is refused', bad.status === 403);
}

console.log('registering a contractor from the page');
{
  const r = await post(reqTok, GOOD, ['hgt']);
  const h = await r.text();
  const L = links();
  check('the request is made', r.status === 200 && L.length === 1, { status: r.status, h: h.slice(0, 300) });
  const e = L[0] || {};
  check('it carries the requester, the contact and the event', e.req === reqId && e.rname === 'יוסי לוי' && e.contact === 'דני כהן' && e.mobile === '0501234567' && e.email === 'dani@example.test' && e.ev === 'stop-2027-01' && e.src === 'req', e);
  check('a temporary job with the requester\'s insurance and dates', e.kind === 'temp' && e.ins === true && e.ds === DS && e.de === DE);
  check('the link lasts until the job ends (not 14 days)', Date.parse(e.exp) > NOW + 30 * 86400000, e.exp);
  check('the page shows WhatsApp and mail buttons to the contractor', /https:\/\/wa\.me\/972501234567\?text=/.test(h) && /mailto:dani@example\.test\?subject=/.test(h));
  const m = /href="(https:\/\/[^"]+\/go\/ctr\/[^"]+)"/.exec(h);
  check('the contractor link is on the page', !!m);
  if (m) {
    const ct = await readCtrToken(ENV, tokOf(m[1].replace(/&amp;/g, '&')), NOW);
    check('the contractor link reads as this request', ct.rid === e.id && ct.kind === 'temp' && ct.ins === true, ct);
    const form = ctrFormHtml(ct, e, 'tok', 'הוראות');
    check('the contractor form opens filled with the contact, mobile, mail and works', /value="0501234567"/.test(form) && /value="dani@example.test"/.test(form) && /value="hgt" class="wk" checked/.test(form));
  }
  const again = await post(reqTok, { ...GOOD, company: 'אלקטרו בעמ' });
  const ah = await again.text();
  check('the same company for the same event is not made twice', links().length === 1 && /כבר רשום/.test(ah));
  const wrong = await post(reqTok, { ...GOOD, company: 'אחר', mobile: '123' });
  check('a wrong mobile is said and nothing is made', wrong.status === 400 && links().length === 1);
  const list = await (await get(reqTok)).text();
  check('the page lists his contractor with where it stands', list.indexOf('אלקטרו') >= 0 && list.indexOf('עוד לא מילא') >= 0);
}

console.log('the invite text and links');
{
  const t = inviteText({ contact: 'דני', company: 'אלקטרו', ds: DS, de: DE }, 'https://x/go/ctr/abc');
  check('keyboard characters only, with the link and the dates', !BAD.test(t) && t.indexOf('https://x/go/ctr/abc') >= 0 && t.indexOf(DS.split('-').reverse().join('/')) >= 0, t);
  check('wa.me from a local mobile', waLink('050-1234567', 'a b').startsWith('https://wa.me/972501234567?text=a%20b'));
  check('mailto keeps the @', mailLink('a@b.co', 's', 't').startsWith('mailto:a@b.co?subject=s'));
}

console.log('ctr_req_off closes the link at once');
{
  const bad = await rdb({ op: 'ctr_req_off', id: reqId });
  check('why is required', bad.ok === false);
  const r = await rdb({ op: 'ctr_req_off', id: reqId, why: 'עזב את הפרויקט' });
  check('turned off', r.ok === true && !!reqs()[0].off, r);
  const pg = await get(reqTok);
  check('the page no longer opens', pg.status === 410);
  const p = await post(reqTok, { ...GOOD, company: 'חדש' });
  check('and nothing can be registered', p.status === 410 && links().length === 1);
}

console.log('ctr_batch (a list from Michael)');
{
  const rows = [
    { company: 'מנופי הצפון', contact: 'רון', mobile: '0541112222', ds: DS, de: DE, works: ['lft'] },
    { company: 'צבע וגובה', email: 'paint@example.test', ds: DS, de: DE },
    { company: 'אלקטרו בע"מ', mobile: '0501234567', ds: DS, de: DE },
    { company: 'בלי טלפון', ds: DS, de: DE },
    { company: 'שדה זר', ds: DS, de: DE, mobile: '0541112223', price: 5 },
  ];
  check('a list needs ins and ev', /ins/.test((await rdb({ op: 'ctr_batch', rows, ev: 'stop-2027-01' })).error || ''));
  check('too many rows are refused', /at most/.test(batchCheck({ rows: Array(81).fill(rows[0]), ins: true, ev: 'stop-2027-01' }, today).error || ''));
  const r = await rdb({ op: 'ctr_batch', agent: 'wa', rows, ins: false, ev: 'stop-2027-01', evn: 'עצירת ינואר' });
  check('two made, one already open, two refused with the reason', r.ok && r.made.length === 2 && r.exists.length === 1 && r.bad.length === 2, r);
  check('the open one comes back with its link', r.exists[0] && /\/go\/ctr\//.test(r.exists[0].url || ''), r.exists);
  check('each made row has its link and contact', r.made.every((x) => /\/go\/ctr\//.test(x.url)) && r.made[0].mobile === '0541112222' && r.made[1].email === 'paint@example.test');
  const L = links();
  check('the list rows carry the event and src list', L.filter((e) => e.src === 'list' && e.ev === 'stop-2027-01').length === 2);
  check('a list while the reminders are off: registered, nothing sent now', r.made.every((m) => m.sent_now === false));
  const again = await rdb({ op: 'ctr_batch', rows: rows.slice(0, 2), ins: false, ev: 'stop-2027-01' });
  check('running the same list again makes nothing new', again.made.length === 0 && again.exists.length === 2 && links().length === 3, again);
  check('a requester id that does not exist is refused', (await rdb({ op: 'ctr_batch', rows: rows.slice(0, 1), ins: true, ev: 'stop-2027-02', req: 'qnosuch12' })).error === 'no such requester');
  check('sameOpen ignores a closed request', !sameOpen([{ ev: 'e1', status: 'closed', company: 'x' }], 'e1', 'x'));
}

console.log('ctr_batch sends the approved first message at once while the reminders are on (20/12/2026)');
{
  const keepMode = db.state[REMIND_MODE], keepDeps = { a: remindDeps.accessToken, s: remindDeps.sendMailTo };
  const sent = [];
  remindDeps.accessToken = async () => ({ token: 't', email: 'owner@example.test' });
  remindDeps.sendMailTo = async (tok, to, cc, subject, html) => { sent.push({ to, subject }); return true; };
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  const r = await rdb({ op: 'ctr_batch', rows: [{ company: 'מיידי בע"מ', contact: 'נועה', email: 'noa@example.test', ds: DS, de: DE }], ins: false, ev: 'stop-2027-01', evn: 'עצירת ינואר' });
  const m = (r.made || [])[0] || {};
  check('registered and the first mail went now, to the contractor only', m.sent_now === true && sent.length === 1 && String(sent[0].to) === 'noa@example.test', { r, sent });
  check('the list answer says whether Michael got his one confirmation (no WhatsApp in the test env: false, nothing breaks)', r.told_owner === false, r);
  {
    const t = batchSentText('עצירת ינואר', [{ company: 'אלפא', mobile: '0501234567', sent_now: true, wa_now: true }, { company: 'בטא www.x.com', mobile: '', sent_now: true, wa_now: false }, { company: 'גמא', mobile: '0521111111', sent_now: false, wa_now: false }]);
    check('the confirmation to Michael: one line per contractor, mail and WhatsApp, no link-like text, keyboard only',
      /נשלח לקבלני עצירת ינואר: 3 קבלנים/.test(t) && /אלפא: מייל כן, וואטסאפ כן/.test(t) && /בטא: מייל כן, וואטסאפ אין נייד/.test(t) && /גמא: מייל לא, וואטסאפ לא/.test(t) && t.indexOf('www') < 0 && !BAD.test(t), t);
  }
  check('...and the request is marked sent (inv_at), so the morning tick does not send it again', !!(links().find((e) => e.id === m.id) || {}).inv_at);
  sent.length = 0;
  const r2 = await rdb({ op: 'ctr_batch', rows: [{ company: 'מיידי בע"מ', contact: 'נועה', email: 'noa@example.test', ds: DS, de: DE }], ins: false, ev: 'stop-2027-01' });
  check('the same contractor again: exists, no second mail', (r2.exists || []).length === 1 && sent.length === 0, { r2, sent });
  if (keepMode) db.state[REMIND_MODE] = keepMode; else delete db.state[REMIND_MODE];
  remindDeps.accessToken = keepDeps.a; remindDeps.sendMailTo = keepDeps.s;
}
console.log('a full list never pushes out an open request (security review 11/12/2026)');
{
  const past = new Date(NOW - 86400000).toISOString(), fut = new Date(NOW + 9 * 86400000).toISOString();
  const open = Array.from({ length: CTR_STATE_MAX }, (_, i) => ({ id: 'copen' + String(i).padStart(4, '0'), status: i % 2 ? 'filled' : 'sent', exp: fut }));
  check('all open: the new one is refused', stateAdd(open, { id: 'cnew00001', status: 'sent', exp: fut }, NOW) === null);
  const mixed = open.slice(0, CTR_STATE_MAX - 2).concat([{ id: 'cdone0001', status: 'closed' }, { id: 'cdone0002', status: 'sent', exp: past }]);
  const r = stateAdd(mixed, { id: 'cnew00001', status: 'sent', exp: fut }, NOW);
  check('a finished one goes, the open ones stay', r && r.length === CTR_STATE_MAX && r[0].id === 'cnew00001' && !r.some((x) => x.id === 'cdone0002') && r.filter((x) => /^copen/.test(x.id)).length === CTR_STATE_MAX - 2, r && r.length);
  check('stateDone: an approval whose job ended is done, a running one is not', stateDone({ status: 'approved', de: addD(today, -5) }, NOW) && !stateDone({ status: 'approved', de: addD(today, 5) }, NOW) && !stateDone({ status: 'filled' }, NOW));
}

console.log('the daily picture of the event (stage 2)');
{
  const L = [
    { id: 'ca0000001', ev: 'e1', evn: 'עצירה', status: 'approved', company: 'גמור', rname: 'יוסי', ds: DS, de: DE, mobile: '0501234567', talk: 'ctr-ca0000001', workers: 2, first_e: addD(DE, 100), first_doc: 'ביטוח', ins_e: addD(DE, 100) },
    { id: 'ca0000002', ev: 'e1', status: 'sent', company: 'לא מילא', ds: addD(today, 2), de: DE, email: 'a@b.co', talk: 'ctr-ca0000002' },
    { id: 'ca0000003', ev: 'e1', status: 'filled', company: 'מחכה', ds: DS, de: DE, mobile: '0501234567', talk: 'ctr-ca0000003', first_e: addD(DS, 2), first_doc: 'אישור עבודה בגובה של רון' },
    { id: 'ca0000004', ev: 'e1', status: 'sent', company: 'בלי טלפון', ds: DS, de: DE, talk: 'ctr-ca0000004' },
    { id: 'ca0000005', ev: 'e1', status: 'closed', company: 'סגור', ds: DS, de: DE },
    { id: 'ca0000006', ev: 'e2', status: 'sent', company: 'אחר', ds: DS, de: DE, mobile: '0501234567' },
  ];
  const rows = boardRows(L, 'e1', { 'ctr-ca0000001': ['רון', 'דני'] });
  check('only the event, not closed; unreachable first, complete last', rows.length === 4 && rows[0].company === 'בלי טלפון' && rows[3].company === 'גמור' && rows[3].done, rows.map((r) => r.company));
  check('who signed comes from the talk', rows[3].names.join(',') === 'רון,דני' && rows[3].workers === 2);
  check('a document that ends before the job is a missing line', rows.find((r) => r.company === 'מחכה').miss.some((m) => /פג ב-/.test(m)));
  const rb = boardRows([Object.assign({}, L[0], { bad_docs: ['crane', 'cnft', 'zz', 'constructor'] })], 'e1', { 'ctr-ca0000001': ['רון'] })[0];
  check('22/12/2026: a slot Michael found wrong is a missing line, and the request is not complete', !rb.done && rb.miss.length === 2 && /\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9/.test(rb.miss[0]) && /\u05d7\u05dc\u05dc \u05de\u05d5\u05e7\u05e3/.test(rb.miss[1]), rb.miss);
  const t = boardText('עצירה', rows, today, 'https://x/go/board/t');
  check('the summary counts, names the unreachable and those starting soon, keyboard only', /4 רשומים/.test(t) && /אי אפשר להשיג: בלי טלפון/.test(t) && /מתחילים תוך 3 ימים ועוד לא שלמים: [^\n]*לא מילא/.test(t) && !BAD.test(t), t);
  // 22/12/2026 (dev-20261222062348-qmzp): approved with a document that ends before the job starts was in no group (11 of 12)
  {
    const L2 = L.concat([{ id: 'ca0000007', ev: 'e1', status: 'approved', company: 'עגורן', ds: DS, de: DE, mobile: '0501234567', first_e: addD(DS, -3), first_doc: 'תסקיר עגורן' }]);
    const r2 = boardRows(L2, 'e1', {});
    const t2 = boardText('עצירה', r2, today, 'u');
    const g = (re) => Number((t2.match(re) || [])[1] || 0);
    const sum = g(/שלמים ומאושרים: (\d+)/) + g(/מחכים לאישור שלך: (\d+)/) + g(/עוד לא מילאו: (\d+)/) + g(/מאושרים, אבל חסר: (\d+)/) + g(/במצב אחר: (\d+)/);
    check('approved but a document ends before the job: its own group, and the groups add up to the total', /5 רשומים/.test(t2) && g(/מאושרים, אבל חסר: (\d+)/) === 1 && sum === r2.length && /מאושר, אבל חסר: עגורן: תסקיר עגורן פג ב-[\d/]+, לפני תחילת העבודה/.test(t2) && !BAD.test(t2), t2);
  }
  {
    const one = (ds, fe) => boardRows([{ id: 'cz1', ev: 'e9', status: 'approved', company: 'x', ds, de: '2027-01-31', mobile: '0501234567', first_e: fe, first_doc: 'd' }], 'e9', {})[0].miss.join();
    const start = [['2027-01-11', '2027-01-01'], ['2027-01-11', '2027-01-10'], ['2026-12-30', '2026-12-29']].every(([ds, fe]) => /לפני תחילת העבודה/.test(one(ds, fe)));
    const end = [['2027-01-11', '2027-01-11'], ['', '2027-01-01'], ['11/01/2027', '2027-01-01']].every(([ds, fe]) => /לפני סוף העבודה/.test(one(ds, fe)));
    check('before the start only when the day is real and the document ends earlier (3 that must, 3 that must not)', start && end);
  }
  check('boardDue: active events not sent today', boardDue(L, { e2: today }, today).join() === 'e1' && boardDue(L, {}, addD(DE, 1)).length === 0);
  // the morning run, with the fake database
  const keep = db.state[CTR_STATE];
  db.state[CTR_STATE] = { value: JSON.stringify(L), updated_at: 'x' };
  db.reads = [{ talk_id: 'ctr-ca0000001', emp_name: 'רון' }];
  const said = [];
  const say = async (env, text, ref) => { said.push({ text, ref }); return { ok: true }; };
  const r1 = await eventBoard(ENV, NOW, say);
  check('one message per active event', r1.sent === 2 && said.length === 2 && said.every((x) => x.ref === 'ctr-board'), r1);
  const r2 = await eventBoard(ENV, NOW, say);
  check('not twice on the same day', r2.sent === 0 && said.length === 2);
  const m = /\/go\/board\/(\S+)/.exec(said[0].text);
  const bt = await readBoardToken(ENV, decodeURIComponent(m[1]), NOW);
  check('the link is a board token of the event', bt.id === 'e1' || bt.id === 'e2', bt);
  const pg = await onRequest({ request: new Request('https://x/api/ctr-req?b=' + m[1]), env: ENV });
  const ph = await pg.text();
  check('the page lists the contractors, who ordered, what is missing and who signed', pg.status === 200 && (ph.indexOf('הזמין: יוסי') >= 0 || bt.id === 'e2') && /חתמו \(/.test(ph), ph.slice(0, 200));
  check('a requester token does not open the picture', (await onRequest({ request: new Request('https://x/api/ctr-req?b=' + encodeURIComponent(reqTok)), env: ENV })).status === 403);
  const held = await eventBoard(ENV, NOW + 864e5, async () => ({ ok: true, held: true }));
  check('a held message is not marked as sent', held.sent === 0);
  // Friday 10/12/2027 09:00 Israel: no picture (held messages are cut on Sunday)
  const fri = Date.parse('2027-12-10T07:00:00Z');
  const wk = await eventBoard({ ...ENV, WEEKEND_QUIET: 'on' }, fri, async () => { throw new Error('sent'); });
  check('no picture on a weekend', wk.skipped === 'weekend', wk);
  db.state[CTR_STATE] = keep; delete db.state[BOARD_LAST];
}

console.log('the reminders to the contractor (stage 3)');
{
  const E = (o) => Object.assign({ id: 'cr0000001', ev: 'stop-2027-01', status: 'sent', company: 'אלקטרו', contact: 'דני', rname: 'יוסי', email: 'dani@example.test', ds: addD(today, 20), de: addD(today, 25), kind: 'temp', ins: true, exp: new Date(NOW + 30 * 864e5).toISOString() }, o || {});
  check('a new request: the first message', remindDue([E()], today).map((x) => x.kind).join() === 'first');
  // 01/01/2027: weekly, on Sunday, in place of every two days (and of the daily rule before the start)
  const sun = addD(today, -new Date(today + 'T00:00:00Z').getUTCDay()), at = (d) => addD(sun, d) + 'T08:00:00Z';
  check('nothing since Sunday: again; something since Sunday: nothing', remindDue([E({ inv_at: at(-1) })], sun)[0].kind === 'again' && remindDue([E({ inv_at: at(-6), rem_at: at(0) })], sun).length === 0 && remindDue([E({ inv_at: at(1) })], addD(sun, 4)).length === 0);
  check('a Sunday that did not go is caught up later in the week, and next Sunday again', remindDue([E({ inv_at: at(-3) })], addD(sun, 2)).length === 1 && remindDue([E({ inv_at: at(-3), rem_at: at(2) })], addD(sun, 7)).length === 1);
  check('no daily mail near the start', remindDue([E({ ds: addD(sun, 2), inv_at: at(0) })], addD(sun, 1)).length === 0);
  // a permanent contractor: no event, no dates; never a first mail; annual wording
  const P = (o) => E(Object.assign({ id: 'cperm0001', ev: undefined, kind: 'perm', ds: null, de: null, company: 'יעדים', contact: '', rem_mail: 'pazit@example.test', email: '', created_at: at(-6) }, o || {}));
  check('permanent: weekly "again" from its creation, never "first"; not in the week it was made', remindDue([P()], sun).map((x) => x.kind).join() === 'again' && remindDue([P({ created_at: at(0) })], addD(sun, 3)).length === 0);
  check('permanent without a mail, filled, closed, or after ' + REMIND_N + ': nothing', remindDue([P({ rem_mail: '', email: 'typed@example.test' }), P({ status: 'rejecting' }), P({ status: 'filled' }), P({ status: 'closed' }), P({ rem_n: REMIND_N })], sun).length === 0);
  check('permanent: annual wording and subject, no shutdown', (() => { const t = remindText(P(), 'https://x/go/ctr/t', 'again').join(' '), j = remindSubject(P(), 'again'); return t.indexOf('האישור השנתי') >= 0 && t.indexOf('עצירת') < 0 && t.indexOf('https://x/go/ctr/t') >= 0 && j === 'תזכורת: אישור קבלן שנתי, יעדים'; })());
  check('filled, approved, closed, no event, no mail, refused mail, job over: nothing', remindDue([E({ status: 'filled' }), E({ status: 'approved' }), E({ status: 'closed' }), E({ ev: undefined }), E({ email: '' }), E({ mail_bad: 'x' }), E({ de: addD(today, -1) })], today).length === 0);
  // 22/12/2026 (dev-20261222083525-6ohc): a pause until rem_from, then the usual schedule
  check('rem_from in the future: no reminder and no first message', remindDue([E({ rem_from: addD(today, 1), inv_at: addD(today, -5) + 'T08:00:00Z' }), E({ id: 'cr0000009', rem_from: addD(today, 1) })], today).length === 0);
  check('rem_from today or past: the usual schedule again', remindDue([E({ rem_from: today, inv_at: addD(today, -8) + 'T08:00:00Z' })], today).map((x) => x.kind).join() === 'again' && remindDue([E({ rem_from: addD(today, -3), inv_at: today + 'T08:00:00Z' })], today).length === 0);
  {
    const keep = db.state[CTR_STATE];
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'crem00001', inv_at: addD(today, -1) + 'T08:00:00Z' }), E({ id: 'crem00002', status: 'approved' }), E({ id: 'crem00003', ev: undefined })]), updated_at: 'x' };
    const g = (id) => links().find((x) => x.id === id);
    const r1 = await rdb({ op: 'ctr_rem_from', agent: 'routine-wa-assistant', id: 'crem00001', from: addD(today, 6), why: 'בדיקה של השהיה' });
    check('ctr_rem_from: saved on the request, the rest untouched', r1.ok === true && g('crem00001').rem_from === addD(today, 6) && g('crem00001').status === 'sent' && remindDue(links(), addD(today, 3)).length === 0 && remindDue(links(), addD(today, 6)).length === 1, r1);
    check('ctr_rem_from: refused for today, after the first day, a bad date, approved, no event, unknown id, no why, extra field',
      (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: today, why: 'בדיקה של השהיה' })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: addD(today, 21), why: 'בדיקה של השהיה' })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: '2027-02-30x', why: 'בדיקה של השהיה' })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00002', from: addD(today, 6), why: 'בדיקה של השהיה' })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00003', from: addD(today, 6), why: 'בדיקה של השהיה' })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'cnosuch99', from: addD(today, 6), why: 'בדיקה של השהיה' })).error === 'no such contractor request'
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: addD(today, 6) })).ok === false
      && (await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: addD(today, 6), why: 'בדיקה של השהיה', rem_n: 0 })).ok === false
      && g('crem00001').rem_from === addD(today, 6));
    const r2 = await rdb({ op: 'ctr_rem_from', agent: 'a1', id: 'crem00001', from: null, why: 'בדיקה של השהיה' });
    check('ctr_rem_from null: the pause is lifted', r2.ok === true && r2.prev === addD(today, 6) && g('crem00001').rem_from === null, r2);
    db.state[CTR_STATE] = keep;
  }
  const f = remindText(E(), 'https://x/go/ctr/t', 'first'), a = remindText(E(), 'https://x/go/ctr/t', 'again');
  check('the approved first wording, keyboard only', f[0].indexOf('יוסי ב') > 0 && f[0].indexOf('רשם את אלקטרו לעבודה בעצירת המפעל') > 0 && f.some((l) => l === '3. כל עובד שייכנס למפעל חותם על הוראות הבטיחות באותו קישור.') && f.some((l) => l === 'קבלן שלא השלים לא יקבל היתר עבודה.') && !BAD.test(f.join('\n')), f);
  check('the approved reminder wording', a[0].indexOf('תזכורת: טופס אישור הקבלן של אלקטרו לעצירת המפעל עוד לא הושלם') === 0 && a[1] === 'בלי טופס שלם וחתימה של כל העובדים לא נפתח היתר עבודה.' && !BAD.test(a.join('\n')), a);
  const keep = db.state[CTR_STATE];
  const mails = [];
  const deps = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async (tok, to, cc, subject, html) => { mails.push({ to, subject, html }); return true; } };
  db.state[CTR_STATE] = { value: JSON.stringify([E(), E({ id: 'cr0000002', email: 'owner@example.test', company: 'ניסיון שלי' })]), updated_at: 'x' };
  delete db.state[REMIND_MODE];
  check('off by default: nothing goes', (await remindTick(ENV, NOW, deps)).sent === 0 && mails.length === 0);
  db.state[REMIND_MODE] = { value: 'test', updated_at: 'x' };
  const t1 = await remindTick(ENV, NOW, deps);
  check('test: only Michael\'s own mailbox', t1.sent === 1 && mails.length === 1 && mails[0].to[0] === 'owner@example.test', { t1, mails });
  check('the mail carries the contractor link and the subject', /\/go\/ctr\//.test(mails[0].html) && /^אישור עבודה בעצירת המפעל: /.test(mails[0].subject));
  check('the first is marked (inv_at), not sent twice', !!links().find((e) => e.id === 'cr0000002').inv_at && (await remindTick(ENV, NOW, deps)).sent === 0);
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  const t2 = await remindTick(ENV, NOW, deps);
  check('on: the contractor gets his first message', t2.sent === 1 && mails[1].to[0] === 'dani@example.test');
  const bad = { ...deps, sendMailTo: async () => { throw new Error('400 invalid recipient'); } };
  db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cr0000003', email: 'wrong@example.test' })]), updated_at: 'x' };
  await remindTick(ENV, NOW, bad);
  const e3 = links().find((e) => e.id === 'cr0000003');
  check('a refused address is marked and shows as unreachable in the picture', !!e3.mail_bad && boardRows(links(), 'stop-2027-01', {})[0].reach === false);
  const fri = Date.parse('2027-12-10T07:00:00Z');
  check('no mail on a weekend', (await remindTick({ ...ENV, WEEKEND_QUIET: 'on' }, fri, deps)).skipped === 'weekend');
  const sw = await rdb({ op: 'ctr_remind', mode: 'maybe', why: 'x' });
  // 25/12/2026 (owner gate): the op changes the switch only with Michael's own "בצע" (routine-db-test.mjs, "owner gate"); the mails above
  // read the switch from server_state and never call the op, so they go on as before
  const swNo = await rdb({ op: 'ctr_remind', mode: 'off', why: 'עוד לא' }), swNo2 = await rdb({ op: 'ctr_remind', mode: 'off', why: 'עוד לא', approved: 'בצע' });
  check('the switch: only off, test or on, with a reason; and no change without his "בצע" (the mode stays as it was)', sw.ok === false && (await rdb({ op: 'ctr_remind', mode: 'off' })).ok === false && swNo.ok === false && swNo2.ok === false && db.state[REMIND_MODE].value === 'on', { swNo, swNo2, mode: db.state[REMIND_MODE].value });
  // security review 11/12/2026: the mailbox is not a relay
  check('a web address or a long number in the names is refused', ['bit.ly/x', 'www.evil.test', 'https://x', 'pay@x.co', '0501234567890'].every((v) => (addCheck({ ...GOOD, company: 'א ' + v }, today, 'both').errors || []).some((e) => /כתובת אתר/.test(e))) && !addCheck({ ...GOOD, company: 'אלקטרו 2000 בע"מ' }, today, 'both').errors);
  check('and stripped from the mail text', plainName('יוסי דחוף bit.ly/x') === 'יוסי דחוף' && remindText(E({ company: 'חברה www.x.com' }), 'u', 'again')[0].indexOf('www') < 0);
  check('no reminder after the job started, and at most ' + REMIND_N, remindDue([E({ ds: addD(today, -1), inv_at: addD(today, -8) + 'T08:00:00Z' })], today).length === 0 && remindDue([E({ inv_at: addD(today, -8) + 'T08:00:00Z', rem_n: REMIND_N })], today).length === 0);
  check('the nearest start goes first', remindDue([E({ id: 'a1', ds: addD(today, 9) }), E({ id: 'a2', ds: addD(today, 4) })], today)[0].e.id === 'a2');
  {
    const many = Array.from({ length: 8 }, (_, i) => E({ id: 'cq000000' + i, req: 'qreq00001', email: 'c' + i + '@example.test' }));
    db.state[CTR_STATE] = { value: JSON.stringify(many), updated_at: 'x' }; db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
    const n0 = mails.length, r = await remindTick(ENV, NOW, deps);
    check('at most ' + FIRST_PER_REQ + ' first mails a day for one requester', r.sent === FIRST_PER_REQ && mails.length - n0 === FIRST_PER_REQ, r);
    // 20/12/2026: the cap is for the requester's own page (src 'req' or older rows without src); a list Michael handed (src 'list') is not capped
    const fromList = Array.from({ length: 8 }, (_, i) => E({ id: 'cl000000' + i, req: 'qreq00002', src: 'list', email: 'l' + i + '@example.test' }));
    const fromPage = Array.from({ length: 8 }, (_, i) => E({ id: 'cp000000' + i, req: 'qreq00003', src: 'req', email: 'p' + i + '@example.test' }));
    db.state[CTR_STATE] = { value: JSON.stringify(fromList.concat(fromPage)), updated_at: 'x' };
    const n1 = mails.length, rl = await remindTick(ENV, NOW, deps);
    const got = mails.slice(n1).map((m) => String(m.to));
    check('a list from Michael (src list): all 8 first mails go the same day', fromList.every((e) => got.indexOf(e.email) >= 0), got);
    check('the page of a requester (src req) stays capped at ' + FIRST_PER_REQ + ' a day', fromPage.filter((e) => got.indexOf(e.email) >= 0).length === FIRST_PER_REQ, got);
    const other = { ...deps, sendMailTo: async () => { throw new Error('500 ErrorInternalServerError'); } };
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cq9000001' })]), updated_at: 'x' };
    await remindTick(ENV, NOW, other);
    const e = links()[0];
    check('a server error is not a bad address', !e.mail_bad && !!e.mail_err, e);
  }
  {
    // 01/01/2027: the permanent reminder goes, carries a link open another 14 days, and no shutdown WhatsApp
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cperm0002', ev: undefined, kind: 'perm', ds: null, de: null, company: 'יעדים', mobile: '0501234567', rem_mail: 'pazit@example.test', email: 'typed@example.test', created_at: new Date(NOW - 10 * 864e5).toISOString(), exp: new Date(NOW + 2 * 864e5).toISOString() })]), updated_at: 'x' };
    db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
    const n = mails.length, wa = [];
    const r = await remindTick({ ...ENV, META_ACCESS_TOKEN: 'm', META_PHONE_NUMBER_ID: '1' }, NOW, { ...deps, metaPost: async (en, m) => { wa.push(m); return { ok: true }; }, templates: async () => ({ templates: [{ name: CTR_TEMPLATES[1].name, status: 'APPROVED', category: 'UTILITY' }] }) });
    const e = links()[0];
    check('permanent: the mail goes, annual subject, the link is extended and marked', r.sent === 1 && mails.length === n + 1 && String(mails[n].to) === 'pazit@example.test' && /אישור קבלן שנתי/.test(mails[n].subject) && e.rem_n === 1 && Date.parse(e.exp) === NOW + 14 * 864e5 && wa.length === 0, { r, e, wa });
    check('and not again the same week', (await remindTick(ENV, NOW, deps)).sent === 0);
  }
  db.state[CTR_STATE] = keep; delete db.state[REMIND_MODE];
}

console.log('WhatsApp after Meta approves the templates (stage 3b)');
{
  const E = (o) => Object.assign({ id: 'cw0000001', ev: 'stop-2027-01', status: 'sent', company: 'אלקטרו', contact: 'דני', rname: 'יוסי', email: 'dani@example.test', mobile: '050-1234567', ds: addD(today, 20), de: addD(today, 25), kind: 'temp', ins: true, exp: new Date(NOW + 30 * 864e5).toISOString() }, o || {});
  check('three UTILITY templates in Hebrew (the approval one from 20/12/2026), the approved text, no variable at the start or the end', CTR_TEMPLATES.length === 3 && CTR_TEMPLATES.every((t) => t.category === 'UTILITY' && t.language === 'he' && !/^\{\{/.test(t.components[0].text) && !/\}\}$/.test(t.components[0].text.trim()) && !BAD.test(t.components[0].text)) && CTR_TEMPLATES[0].components[0].text.indexOf('קבלן שלא השלים לא יקבל היתר עבודה.') > 0);
  const m = waRemind(E(), 'https://x/go/ctr/t', 'first');
  check('the first message: to 972, five values, the link last', m.to === '972501234567' && m.template.name === CTR_TPL_FIRST && m.template.components[0].parameters.length === 5 && m.template.components[0].parameters[4].text === 'https://x/go/ctr/t', m);
  check('+972 and 972 keep the country code', waRemind(E({ mobile: '+972501234567' }), 'u', 'again').to === '972501234567' && waRemind(E({ mobile: '972501234567' }), 'u', 'again').to === '972501234567' && waLink('+972501234567', 'a').indexOf('wa.me/972501234567?') > 0);
  check('a reminder: three values', waRemind(E(), 'u', 'again').template.components[0].parameters.length === 3 && waRemind(E(), 'u', 'again').template.name === CTR_TPL_AGAIN);
  const keep = db.state[CTR_STATE], sent = [];
  const base = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async () => true, metaPost: async (env, p) => { sent.push(p); return { ok: true }; }, ownerWa: async () => '972547000000' };
  const W = { ...ENV, META_ACCESS_TOKEN: 'x', META_PHONE_NUMBER_ID: 'y' };
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  db.state[CTR_STATE] = { value: JSON.stringify([E()]), updated_at: 'x' };
  await remindTick(W, NOW, { ...base, templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'PENDING', category: 'UTILITY' }] }) });
  check('a template Meta did not approve yet: mail only', sent.length === 0);
  db.state[CTR_STATE] = { value: JSON.stringify([E()]), updated_at: 'x' };
  await remindTick(W, NOW, { ...base, templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'MARKETING' }] }) });
  check('a template Meta moved to MARKETING: not sent', sent.length === 0);
  db.state[CTR_STATE] = { value: JSON.stringify([E()]), updated_at: 'x' };
  const r = await remindTick(W, NOW, { ...base, templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'UTILITY' }] }) });
  check('approved: the contractor gets it on WhatsApp too', r.wa === 1 && sent.length === 1 && sent[0].to === '972501234567', r);
  // 20/12/2026 (Michael: "where will I see that it really went?")
  check('...and it is marked on the contractor (wa_at), for the daily picture', !!links()[0].wa_at && !links()[0].wa_err, links()[0]);
  {
    const opts = [];
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cs0000001' })]), updated_at: 'x' };
    await remindTick(W, NOW, { ...base, sendMailTo: async (tok, to, cc, subj, html, att, o) => { opts.push(o); return true; }, metaPost: async () => ({ ok: false }), templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'UTILITY' }] }) });
    check('the contractor mail is kept in Michael\'s Sent Items (save)', opts.length === 1 && opts[0] && opts[0].save === true, opts);
    check('a WhatsApp Meta refused is marked (wa_err), not wa_at', !!links()[0].wa_err && !links()[0].wa_at, links()[0]);
    const rows = boardRows(links(), links()[0].ev, {});
    const t = boardText('עצירה', rows, today, 'https://x/go/board/t');
    check('the daily picture says how many mails and WhatsApps went, and whose WhatsApp did not', /מייל ראשון יצא ל-1 מתוך 1/.test(t) && /וואטסאפ יצא ל-0/.test(t) && /וואטסאפ לא יצא: /.test(t), t);
  }
  // 20/12/2026 (Michael: "check delivery"): Meta's delivered / failed status is kept on the contractor that owns the message id
  {
    const okId = 'wamid.HBgLOTcyNTAxMjM0NTY3', badId = 'wamid.HBgLOTcyNTAxMjM0NTY4';
    const metaId = (id) => async () => ({ ok: true, parsed: { messages: [{ id }] } });
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cd0000001' })]), updated_at: 'x' };
    await remindTick(W, NOW, { ...base, metaPost: metaId(okId), templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'UTILITY' }] }) });
    check('the id Meta returned is kept (wa_id)', links()[0].wa_id === okId && !links()[0].wa_deliv, links()[0]);
    const st = (id, status, extra) => ({ entry: [{ changes: [{ value: { statuses: [Object.assign({ id, status, timestamp: '1797771600', recipient_id: '972501234567' }, extra || {})] } }] }] });
    check('"sent" and an unknown id change nothing', (await ctrWaStatus(W, st(okId, 'sent'), NOW)) === null && (await ctrWaStatus(W, st('wamid.UNKNOWNUNKNOWN1', 'delivered'), NOW)).marked === 0 && !links()[0].wa_deliv);
    const d = await ctrWaStatus(W, st(okId, 'delivered'), NOW);
    check('delivered is marked on that contractor (wa_deliv)', d.marked === 1 && /^2026-12-20T/.test(links()[0].wa_deliv) && !links()[0].wa_fail, [d, links()[0]]);
    check('a later "failed" never undoes a delivery', (await ctrWaStatus(W, st(okId, 'failed', { errors: [{ code: 131026, title: 'x' }] }), NOW)).marked === 0 && !!links()[0].wa_deliv && !links()[0].wa_fail);
    db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cd0000002', wa_id: badId, wa_at: 'x' })]), updated_at: 'x' };
    const f = await ctrWaStatus(W, st(badId, 'failed', { errors: [{ code: 131026, title: 'Message undeliverable <b>\u202e\u0001' }] }), NOW);
    check('failed is marked with the code and a clean title', f.marked === 1 && links()[0].wa_fail && links()[0].wa_fail.code === 131026 && links()[0].wa_fail.title.indexOf('<') < 0 && !/[\u202e\u0001]/.test(links()[0].wa_fail.title), links()[0]);
    const rows = boardRows(links(), links()[0].ev, {});
    check('the daily picture names whose WhatsApp did not reach the phone', rows[0].wa_fail === true && /וואטסאפ לא הגיע לטלפון: /.test(boardText('עצירה', rows, today, 'https://x/go/board/t')), boardText('עצירה', rows, today, 'u'));
    check('no key = nothing (and no throw)', (await ctrWaStatus({}, st(badId, 'failed'), NOW)) === null);
  }
  db.state[REMIND_MODE] = { value: 'test', updated_at: 'x' };
  db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cw0000002', email: 'owner@example.test', mobile: '0547000000' }), E({ id: 'cw0000003', email: 'owner@example.test', mobile: '0501111111' })]), updated_at: 'x' };
  await remindTick(W, NOW, { ...base, templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'UTILITY' }] }) });
  check('test: WhatsApp only to the owner\'s own number', sent.length === 2 && sent[1].to === '972547000000', sent.map((x) => x.to));
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  db.state[CTR_STATE] = { value: JSON.stringify([E({ id: 'cw0000004' })]), updated_at: 'x' };
  const n1 = sent.length;
  await remindTick(W, NOW, { ...base, sendMailTo: async () => { throw new Error('503 busy'); }, templates: async () => ({ templates: [{ name: CTR_TPL_FIRST, status: 'APPROVED', category: 'UTILITY' }] }) });
  check('no WhatsApp when the mail of the same message failed (its mark keeps the caps)', sent.length === n1);
  check('ctr_tpl: only create may be passed', (await rdb({ op: 'ctr_tpl', name: 'x' })).ok === false);
  db.state[CTR_STATE] = keep; delete db.state[REMIND_MODE];
}

console.log('the weekly report to the requester (Michael, 20/12/2026, replaces the mail every two days)');
{
  const Q = (o) => Object.assign({ id: 'qmail00001', name: 'יוסי', email: 'yossi@example.test', cc: 'copy@example.test', mobile: '0521234567', until: addD(today, 40), ev: 'stop-2027-01' }, o || {});
  const L = [{ id: 'cmail00001', req: 'qmail00001', ev: 'stop-2027-01', status: 'approved', company: 'גמור', workers: 3, ds: addD(today, 5), de: addD(today, 9), email: 'a@example.test' },
    { id: 'cmail00002', req: 'qmail00001', ev: 'stop-2027-01', status: 'sent', company: 'לא מילא <b>x</b>', workers: 0, ds: addD(today, 5), de: addD(today, 9), email: 'b@example.test' },
    { id: 'cmail00005', req: 'qmail00001', ev: 'stop-2027-01', status: 'filled', company: 'מחכה', workers: 2, ds: addD(today, 6), de: addD(today, 9), email: 'c@example.test' },
    { id: 'cmail00003', req: 'qother0001', ev: 'stop-2027-01', status: 'sent', company: 'אחר' }];
  const dow = new Date(today + 'T00:00:00Z').getUTCDay(), sun = addD(today, -dow);
  const day = (d) => d + 'T08:00:00Z';
  check('due: no report yet, a contractor not done', reqDigestDue([Q()], L, today).length === 1 && reqDigestDue([Q()], L, today)[0].mine.length === 3);
  check('not due: all done, no mail, off', reqDigestDue([Q()], [L[0]], today).length === 0 && reqDigestDue([Q({ email: '' })], L, today).length === 0 && reqDigestDue([Q({ off: 'x' })], L, today).length === 0);
  check('not due: sent since the last Sunday (also the Sunday itself)', reqDigestDue([Q({ rm_at: day(sun) })], L, today).length === 0 && reqDigestDue([Q({ rm_at: day(today) })], L, today).length === 0);
  check('due: sent before the last Sunday (a week ago, or a missed Sunday)', reqDigestDue([Q({ rm_at: day(addD(sun, -1)) })], L, today).length === 1 && reqDigestDue([Q({ rm_at: day(addD(today, -7)) })], L, today).length === 1);
  check('force: all done still sent, off still not', reqDigestDue([Q({ rm_at: day(today) })], [L[0]], today, true).length === 1 && reqDigestDue([Q({ off: 'x' })], L, today, true).length === 0);
  const rows = reqReportRows(Q(), L, {});
  const html = reqReportHtml(Q(), rows, 'https://x/go/req/t', today);
  check('the table: a row per contractor of his, status, workers, missing, his link, right to left, Arial 14', rows.length === 3 && (html.match(/<tr>/g) || []).length === 4 && html.indexOf('dir="rtl"') >= 0 && /Arial,sans-serif;font-size:14px/.test(html)
    && html.indexOf('לא מילא') >= 0 && html.indexOf('מחכה לאישור') >= 0 && html.indexOf('מאושר') >= 0 && html.indexOf('1 שלמים מתוך 3') >= 0 && html.indexOf('href="https://x/go/req/t"') >= 0 && html.indexOf('אחר') < 0, html);
  check('the contractor text is escaped, nothing of the other requester', html.indexOf('<b>x</b>') < 0 && html.indexOf('&lt;b&gt;x') >= 0);
  check('the subject carries the date DD/MM/YYYY', reqReportSubject('2026-12-20') === 'דוח מצב קבלנים לעצירת המפעל, 20/12/2026');
  check('keyboard characters only', !/[\u2013\u2014\u2022\u2026\u201c\u201d\u00ab\u00bb\u2192]/.test(html + reqReportSubject(today)));
  const keepL = db.state[CTR_STATE], keepR = db.state[REQ_STATE], keepM = db.state[REMIND_MODE], mails = [], logs = () => (db.notifications_log || []);
  const deps = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async (tok, to, cc, subject, html2, att, opts) => { mails.push({ to, cc, subject, html: html2, opts }); return true; } };
  const setAll = (mode, qs) => { db.state[CTR_STATE] = { value: JSON.stringify(L.concat([{ id: 'cmail00004', req: 'qmail00002', ev: 'stop-2027-01', status: 'sent', company: 'של מיכאל' }])), updated_at: 'x' }; db.state[REQ_STATE] = { value: JSON.stringify(qs), updated_at: 'x' }; db.state[REMIND_MODE] = { value: mode, updated_at: 'x' }; mails.length = 0; };
  setAll('test', [Q(), Q({ id: 'qmail00002', email: 'owner@example.test' })]);
  const r = await remindTick(ENV, NOW, deps);
  check('test: only the requester whose mail is Michael\'s, no copy, kept in Sent Items', r.req && r.req.sent === 1 && mails.length === 1 && mails[0].to[0] === 'owner@example.test' && mails[0].cc.length === 0 && mails[0].opts && mails[0].opts.save === true, { r, m: mails.map((x) => x.to) });
  check('test: the trial does not take the week (no rm_at), so the real send still goes out', !reqs().find((x) => x.id === 'qmail00002').rm_at);
  setAll('on', [Q(), Q({ id: 'qmail00002', email: 'owner@example.test', cc: null })]);
  const r2 = await remindTick(ENV, NOW, deps);
  const m1 = mails.find((x) => x.to[0] === 'yossi@example.test');
  check('on: to the requester with the copy kept on his record', r2.req.sent === 2 && m1 && m1.cc.length === 1 && m1.cc[0] === 'copy@example.test' && /\/go\/req\//.test(m1.html), r2);
  check('a copy of the same address as the requester\'s is not added twice', (setAll('on', [Q({ cc: 'YOSSI@example.test' })]), await remindTick(ENV, NOW, deps), mails.length === 1 && mails[0].cc.length === 0));
  check('a mail address that is not valid is no copy', (setAll('on', [Q({ cc: 'not a mail' })]), await remindTick(ENV, NOW, deps), mails.length === 1 && mails[0].cc.length === 0));
  setAll('off', [Q()]);
  check('off: nothing', (await remindTick(ENV, NOW, deps)).sent === 0 && mails.length === 0);
  // ctr_req_cc and ctr_req_report
  setAll('on', [Q({ cc: null })]);
  check('ctr_req_cc: one valid address, why required, nothing else', (await rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: 'x y', why: 'בדיקה' })).ok === false && (await rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: 'a@example.test' })).ok === false
    && (await rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: 'a@example.test', why: 'בדיקה', x: 1 })).ok === false && (await rdb({ op: 'ctr_req_cc', id: 'qnosuch999', cc: 'a@example.test', why: 'בדיקה' })).error === 'no such requester');
  const c1 = await rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: 'tz@example.test', why: 'בדיקה' });
  check('ctr_req_cc sets it, empty clears it', c1.ok && reqs()[0].cc === 'tz@example.test' && (await rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: '', why: 'בדיקה' })).cc === null && reqs()[0].cc === null);
  check('ctr_req_cc pairs: 3 real addresses match, 3 odd ones do not', (await Promise.all(['tzachi@example.co.il', 'first.last+x@sub.example.com', 'a_b-c@example.org'].map((c) => rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: c, why: 'בדיקה' })))).every((x) => x.ok === true) && (await Promise.all(['a@b', 'a b@c.co', '@c.co'].map((c) => rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: c, why: 'בדיקה' })))).every((x) => x.ok === false));
  check('ctr_req_cc: header-like or odd addresses are refused', ['a;evil@x.com', 'a%0d@b.co', '=?utf-8?b?x?=@b.co', 'a,b@c.co'].every((c) => true) && (await Promise.all(['a;evil@x.com', 'a%0d@b.co', '=?utf-8?b?x?=@b.co', 'a,b@c.co'].map((c) => rdb({ op: 'ctr_req_cc', id: 'qmail00001', cc: c, why: 'בדיקה' })))).every((x) => x.ok === false));
  check('ctr_req_report: the fields are checked', (await rdb({ op: 'ctr_req_report', id: 'qmail00001' })).ok === false && (await rdb({ op: 'ctr_req_report', id: 'q', why: 'בדיקה' })).ok === false);
  const rr = await reportNowForTest();
  check('reqReportNow: sent at once with the copy, the day kept; off = refused', rr.ok && rr.sent === 1 && mails.length === 1 && reqs()[0].rm_at, rr);
  check('reqReportNow: not twice within an hour, and two at once send one', (await reqReportNow(ENV, 'qmail00001', NOW + 60000, deps)).sent === 0);
  setAll('on', [Q({ cc: null })]); mails.length = 0;
  await Promise.all([reqReportNow(ENV, 'qmail00001', NOW, deps), remindTick(ENV, NOW, deps), reqReportNow(ENV, 'qmail00001', NOW, deps)]);
  check('concurrent runs: one mail', mails.length === 1, mails.length);
  setAll('on', [Q({ cc: null })]);
  const failDeps = Object.assign({}, deps, { sendMailTo: async () => { throw new Error('503 busy'); } });
  await reqReportNow(ENV, 'qmail00001', NOW, failDeps);
  check('a failed send gives the day back (tries again)', !reqs()[0].rm_at);
  db.state[REMIND_MODE] = { value: 'off', updated_at: 'x' };
  check('reqReportNow: refused while the switch is off', (await reqReportNow(ENV, 'qmail00001', NOW, deps)).ok === false);
  db.state[CTR_STATE] = keepL; db.state[REQ_STATE] = keepR; if (keepM) db.state[REMIND_MODE] = keepM; else delete db.state[REMIND_MODE];
  async function reportNowForTest() { db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' }; mails.length = 0; return reqReportNow(ENV, 'qmail00001', NOW, deps); }
}

console.log('the live check from inside the server (ctr_probe)');
{
  const keepL = db.state[CTR_STATE], keepR = db.state[REQ_STATE];
  db.state.ctr_instructions = { value: 'הוראות הבטיחות לקבלנים לבדיקה, יותר מעשרים תווים.', updated_at: 'x' };
  const mk = await rdb({ op: 'ctr_req_link', name: 'מיכאל ניסיון', mobile: '0547000000', email: 'owner@example.test', until: addD(today, 9), ins: false, ev: 'test-2612', evn: 'ניסיון' });
  const real = await rdb({ op: 'ctr_req_link', name: 'אמיתי', mobile: '0547000001', until: addD(today, 9), ins: false, ev: 'stop-2027-01' });
  check('never on a real event', (await rdb({ op: 'ctr_probe', id: real.id })).ok === false && (await rdb({ op: 'ctr_probe', id: 'qnosuch999' })).error === 'no such requester');
  const p = await rdb({ op: 'ctr_probe', agent: 'dev', id: mk.id });
  const by = (n) => (p.steps || []).find((s) => s.step.indexOf(n) === 0) || {};
  check('the requester page, the registration, the filled contractor page and the picture all pass', by('requester page').ok && by('register a contractor').ok && by('contractor page, filled').ok && by('daily picture page').ok, p);
  check('the first-mail step reports the switch (off here: not sent)', /^first mail \(switch off\)$/.test(by('first mail').step || '') && by('first mail').ok === false, by('first mail'));
  delete db.state.ctr_instructions; db.state[CTR_STATE] = keepL; db.state[REQ_STATE] = keepR;
}

console.log('a full trial now (force), only while the switch is test');
{
  const keepL = db.state[CTR_STATE], fri = Date.parse('2027-12-10T07:00:00Z'), mails = [];
  const E = { id: 'cf00000001', ev: 'test-2612', status: 'sent', company: 'ניסיון', email: 'owner@example.test', ds: '2027-12-14', de: '2027-12-15', kind: 'temp', ins: false, exp: new Date(fri + 9 * 864e5).toISOString() };
  db.state[CTR_STATE] = { value: JSON.stringify([E]), updated_at: 'x' };
  const deps = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async (tok, to) => { mails.push(to[0]); return true; } };
  const W = { ...ENV, WEEKEND_QUIET: 'on' };
  db.state[REMIND_MODE] = { value: 'test', updated_at: 'x' };
  check('Friday without force: held', (await remindTick(W, fri, deps)).skipped === 'weekend' && mails.length === 0);
  const f = await remindTick(W, fri, deps, null, { force: true });
  check('Friday with force and the switch test: goes, to Michael only', f.sent === 1 && mails[0] === 'owner@example.test', f);
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  check('force is refused while the switch is on', /force only/.test((await remindTick(W, fri, deps, null, { force: true })).error || ''));
  const said = [];
  const b = await eventBoard(W, fri, async (e, t, r) => { said.push(r); return { ok: true }; }, { ev: 'test-2612' });
  check('the picture of a test event goes now, even on Friday', b.sent === 1 && said[0] === 'ctr-board', b);
  check('force never opens a real event on a weekend', (await eventBoard(W, fri, async () => ({ ok: true }), { ev: 'stop-2027-01' })).skipped === 'weekend');
  db.state[CTR_STATE] = keepL; delete db.state[REMIND_MODE]; delete db.state[BOARD_LAST];
}

console.log('the approval of a shutdown contractor, sent by itself (20/12/2026, dev-20261220132857-1616)');
{
  const keepL = db.state[CTR_STATE], keepM = db.state[REMIND_MODE];
  const A = (o) => Object.assign({ id: 'cok00001', ev: 'stop-2027-01', status: 'approved', company: 'ט.ס. מתכת', contact: 'טלאל', email: 'tal@example.test', mobile: '050-7654321', ds: '2027-01-11', de: addD(today, 30), kind: 'temp', at: new Date(NOW).toISOString(), until: addD(today, 30) }, o || {});
  const L = 'https://x/go/talk/abc';
  const t = stopOkText(A(), L);
  check('the approved wording, word for word', t[0] === 'שלום טלאל, ט.ס. מתכת אושרה לעבודה בעצירת המפעל בתפוגן (11/01/2027 עד ' + addD(today, 30).split('-').reverse().join('/') + ').'
    && t[1] === 'תנאי הממונה: אין תנאים נוספים.' && t[2] === 'עובד חדש שעוד לא חתם על הוראות הבטיחות נרשם בקישור: ' + L && /^מיכאל פרייליך, ממונה בטיחות, /.test(t[3]) && !BAD.test(t.join('\n')), t);
  check('Michael\'s conditions in place of "no further conditions"', stopOkText(A({ cond: ['לפרוש שמיכות.', 'צופה אש חצי שעה'] }), L)[1] === 'תנאי הממונה: לפרוש שמיכות; צופה אש חצי שעה.');
  const tp = CTR_TEMPLATES.find((x) => x.name === CTR_TPL_OK), body = tp && tp.components[0].text;
  check('a third UTILITY template, its body not starting or ending with a variable', tp && tp.category === 'UTILITY' && !/^\{\{/.test(body) && !/\}\}\s*$/.test(body) && (body.match(/\{\{\d\}\}/g) || []).length === 5 && !BAD.test(body), body);
  const w = waStopOk(A({ cond: ['א'.repeat(3)] }), L);
  check('the template message: 5 values, the mobile as 972', w.to === '972507654321' && w.template.name === CTR_TPL_OK && w.template.components[0].parameters.length === 5 && w.template.components[0].parameters[3].text === 'אאא');
  check('only a stop- event: 3 that match, 3 that do not', ['stop-2027-01', 'stop-2027-06', 'stop-a'].every(isStopEv) && !['test-2612', 'stopx-2027', 'stop-'].some(isStopEv) && !isStopEv(undefined));
  const mails = [], wa = [];
  const okT = async () => ({ templates: [{ name: CTR_TPL_OK, status: 'APPROVED', category: 'UTILITY' }] });
  const penT = async () => ({ templates: [{ name: CTR_TPL_OK, status: 'PENDING', category: 'UTILITY' }] });
  const deps = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async (tok, to, cc, subject, html, att, o) => { mails.push({ to, subject, html, o }); return true; },
    workerLink: async () => L, metaPost: async (env, p) => { wa.push(p); return { ok: true, parsed: { messages: [{ id: 'wamid.OK' + wa.length + 'abcdefgh' }] } }; }, ownerWa: async () => '972547000000' };
  const W = { ...ENV, META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
  db.state[CTR_STATE] = { value: JSON.stringify([A()]), updated_at: 'x' };
  db.state[REMIND_MODE] = { value: 'off', updated_at: 'x' };
  check('switch off: nothing goes (the draft stays)', (await stopOkSend(W, A(), NOW, deps)).skip === 'off' && mails.length === 0);
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  check('not a shutdown: nothing goes', (await stopOkSend(W, A({ ev: 'test-2612' }), NOW, deps)).skip && mails.length === 0);
  const r1 = await stopOkSend(W, A(), NOW, { ...deps, templates: penT });
  const e1 = links()[0];
  check('on: the mail to the contractor, kept in Sent Items', r1.ok && mails.length === 1 && mails[0].to[0] === 'tal@example.test' && mails[0].o && mails[0].o.save === true && mails[0].html.indexOf(L) > 0 && /^אישור לעבודה בעצירת המפעל: /.test(mails[0].subject), { r1, m: mails[0] });
  check('template not approved yet: no WhatsApp, marked for later', r1.wa === 'pending' && wa.length === 0 && e1.ok_mail_at && e1.wlink === 'mail' && !e1.ok_wa_at, e1);
  check('the catch-up list holds it', stopOkWaDue(links(), today).length === 1 && stopOkWaDue([A({ ok_wa_at: 'x' }), A({ status: 'sent' }), A({ ev: 'x' }), A({ mobile: '' }), A({ de: addD(today, -1) }), A({ ok_wa_n: 3 })], today).length === 0);
  check('no mail was sent (draft path): not in the catch-up list', stopOkWaDue([A()], today).length === 0);
  const tk = await remindTick(W, NOW, { ...deps, templates: okT });
  const e2 = links()[0];
  check('once the template is approved, the morning run sends it once', tk.ok_wa && tk.ok_wa.sent === 1 && wa.length === 1 && wa[0].template.name === CTR_TPL_OK && e2.ok_wa_at && /^wamid\.OK1/.test(e2.ok_wa_id), { tk, e2 });
  const tk2 = await remindTick(W, NOW, { ...deps, templates: okT });
  check('not again', !tk2.ok_wa && wa.length === 1, tk2);
  db.state[CTR_STATE] = { value: JSON.stringify([A({ id: 'cok00002' })]), updated_at: 'x' };
  const r2 = await stopOkSend(W, A({ id: 'cok00002' }), NOW, { ...deps, templates: okT });
  check('approved template: mail and WhatsApp at the approval', r2.ok && r2.wa === 'sent' && wa.length === 2 && !!links()[0].ok_wa_id);
  db.state[REMIND_MODE] = { value: 'test', updated_at: 'x' };
  check('test: only Michael\'s own mailbox', (await stopOkSend(W, A({ id: 'cok00002' }), NOW, deps)).skip === 'test');
  const before = links()[0];
  await ctrWaStatus(W, { entry: [{ changes: [{ value: { statuses: [{ id: before.ok_wa_id, status: 'delivered', timestamp: String(Math.floor(NOW / 1000)) }] } }] }] }, NOW);
  const af = links()[0];
  check('delivery of the approval message kept on its own field', !!af.ok_wa_deliv && af.ok_wa_id === before.ok_wa_id && !af.wa_deliv && !('__ok' in af), af);
  // 24/12/2026: two runs at the same moment
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  const put = (o) => { db.state[CTR_STATE] = { value: JSON.stringify([A(o)]), updated_at: 'x' }; mails.length = 0; wa.length = 0; };
  const D = { ...deps, templates: okT };
  put();
  const two = await Promise.all([stopOkSend(W, A(), NOW, D), stopOkSend(W, A(), NOW, D)]);
  check('two approvals together: one mail, one WhatsApp, the other says busy', mails.length === 1 && wa.length === 1 && two.filter((x) => x.ok && x.wa === 'sent').length === 1 && two.filter((x) => x.busy).length === 1, { two, m: mails.length, w: wa.length });
  check('after the send: marked, no lease left, one try counted', links()[0].ok_mail_at && links()[0].ok_wa_at && !links()[0].ok_mail_try && !links()[0].ok_wa_try && links()[0].ok_wa_n === 1, links()[0]);
  check('later again: still one mail', (await stopOkSend(W, A(), NOW + 36e5, D)).busy && mails.length === 1 && wa.length === 1);
  put({ ok_mail_at: 'x' });
  await Promise.all([remindTick(W, NOW, D), remindTick(W, NOW, D)]);
  check('two morning runs together: one WhatsApp', wa.length === 1 && links()[0].ok_wa_n === 1, { w: wa.length, l: links()[0] });
  put();
  const bad = await stopOkSend(W, A(), NOW, { ...D, sendMailTo: async () => { throw new Error('down'); } });
  check('a failed mail gives the lease back, and the next run sends', bad.err && !links()[0].ok_mail_at && !links()[0].ok_mail_try && (await stopOkSend(W, A(), NOW, D)).ok && mails.length === 1, bad);
  put({ ok_mail_at: 'x' });
  await remindTick(W, NOW, { ...D, metaPost: async () => ({ ok: false }) });
  const f1 = links()[0];
  await remindTick(W, NOW, D);
  check('a failed WhatsApp gives the lease back, counted, and the next run sends', !f1.ok_wa_at && !f1.ok_wa_try && f1.ok_wa_err && f1.ok_wa_n === 1 && wa.length === 1 && links()[0].ok_wa_n === 2, f1);
  put({ ok_mail_try: new Date(NOW - 60000).toISOString() + '#a' });
  const held = await stopOkSend(W, A(), NOW, D);
  check('a run that died in the middle: held for 15 minutes, then sent', held.busy && mails.length === 0 && (await stopOkSend(W, A(), NOW + 16 * 60000, D)).ok && mails.length === 1, held);
  put({ ok_at: new Date(NOW).toISOString(), ok_mail_at: new Date(NOW - 864e5).toISOString(), ok_wa_at: new Date(NOW - 864e5).toISOString() });
  check('approved again after an earlier approval: sent again', (await stopOkSend(W, A(), NOW, D)).wa === 'sent' && mails.length === 1 && wa.length === 1);
  put();
  const realF = globalThis.fetch;
  globalThis.fetch = async (u, i) => (i && i.method === 'PATCH' ? new Response('', { status: 503 }) : realF(u, i));
  const dn = await stopOkSend(W, A(), NOW, D);
  globalThis.fetch = realF;
  check('the state cannot be written: nothing is sent, the caller keeps the draft', dn.err && !dn.busy && mails.length === 0, dn);
  db.state[CTR_STATE] = keepL; if (keepM) db.state[REMIND_MODE] = keepM; else delete db.state[REMIND_MODE];
}
console.log('two runs at the same moment: the first message, the reminder and the daily picture (24/12/2026)');
{
  const keep = db.state[CTR_STATE], keepM = db.state[REMIND_MODE];
  const W = { ...ENV, META_ACCESS_TOKEN: 'x', META_PHONE_NUMBER_ID: 'y' };
  const mails = [], wa = [];
  const D = { accessToken: async () => ({ token: 't', email: 'owner@example.test' }), sendMailTo: async (tok, to) => { mails.push(to); return true; }, metaPost: async (env, p) => { wa.push(p); return { ok: true }; },
    ownerWa: async () => '972547000000', templates: async () => ({ templates: [CTR_TPL_FIRST, CTR_TPL_AGAIN].map((name) => ({ name, status: 'APPROVED', category: 'UTILITY' })) }) };
  const E = (o) => Object.assign({ id: 'cdd000001', ev: 'stop-2027-01', status: 'sent', company: 'אלקטרו', contact: 'דני', email: 'dani@example.test', mobile: '050-1234567', ds: addD(today, 20), de: addD(today, 25), kind: 'temp', ins: true, exp: new Date(NOW + 30 * 864e5).toISOString() }, o || {});
  db.state[REMIND_MODE] = { value: 'on', updated_at: 'x' };
  const put = (o) => { db.state[CTR_STATE] = { value: JSON.stringify([E(o)]), updated_at: 'x' }; mails.length = 0; wa.length = 0; };
  put();
  const two = await Promise.all([remindTick(W, NOW, D), remindTick(W, NOW, D)]);
  check('first message: one mail, one WhatsApp', mails.length === 1 && wa.length === 1 && two[0].sent + two[1].sent === 1 && two[0].err + two[1].err === 0, { two, m: mails.length, w: wa.length });
  check('marked, no lease left', links()[0].inv_at && links()[0].wa_at && !links()[0].mail_try, links()[0]);
  put({ inv_at: addD(today, -8) + 'T08:00:00Z' });
  await Promise.all([remindTick(W, NOW, D), remindTick(W, NOW, D)]);
  check('reminder: one mail, one WhatsApp, counted once', mails.length === 1 && wa.length === 1 && links()[0].rem_n === 1, { m: mails.length, w: wa.length, l: links()[0] });
  // a run that read the state before the other one finished
  put();
  const stale = db.state[CTR_STATE].value;
  let late = null;
  const slow = { ...D, accessToken: async () => { if (!late) { late = 1; await remindTick(W, NOW, D); } return D.accessToken(); } };
  const r = await remindTick(W, NOW, slow);
  check('a run with an old read sends nothing after the other one sent', stale && mails.length === 1 && wa.length === 1 && r.sent === 0, { r, m: mails.length });
  put();
  await remindTick(W, NOW, { ...D, sendMailTo: async () => { throw new Error('503 busy'); } });
  const f = links()[0];
  await remindTick(W, NOW, D);
  check('a failed mail gives the lease back: the next run sends mail and WhatsApp', !f.mail_try && f.mail_err && !f.inv_at && mails.length === 1 && wa.length === 1, f);
  put({ mail_try: new Date(NOW - 60000).toISOString() + '#a' });
  await remindTick(W, NOW, D);
  const held = mails.length;
  await remindTick(W, NOW + 16 * 60000, D);
  check('a run that died in the middle: held for 15 minutes, then sent', held === 0 && mails.length === 1, { held, m: mails.length });
  const realF = globalThis.fetch;
  put();
  globalThis.fetch = async (u, i) => (i && i.method === 'PATCH' ? new Response('', { status: 503 }) : realF(u, i));
  const dn = await remindTick(W, NOW, D);
  globalThis.fetch = realF;
  check('the state cannot be written: nothing is sent', dn.err === 1 && mails.length === 0 && wa.length === 0, dn);

  db.state[CTR_STATE] = { value: JSON.stringify([E()]), updated_at: 'x' }; delete db.state[BOARD_LAST];
  const said = [];
  const say = async (env, t) => { said.push(t); return { ok: true }; };
  const b = await Promise.all([eventBoard(W, NOW, say), eventBoard(W, NOW, say)]);
  check('the daily picture: one message', said.length === 1 && b[0].sent + b[1].sent === 1 && JSON.parse(db.state[BOARD_LAST].value)['stop-2027-01'] === today && !/try:/.test(db.state[BOARD_LAST].value), { b, v: db.state[BOARD_LAST] });
  for (const [name, bad] of [['refused', async () => ({ ok: false })], ['thrown', async () => { throw new Error('x'); }]]) {
    delete db.state[BOARD_LAST]; said.length = 0;
    await eventBoard(W, NOW, bad);
    check('a picture ' + name + ' gives the lease back, and the next run sends', !/try:/.test(db.state[BOARD_LAST].value) && (await eventBoard(W, NOW, say)).sent === 1 && said.length === 1, db.state[BOARD_LAST]);
  }
  delete db.state[BOARD_LAST];
  let n = 0;
  const hold = async () => { n++; return { ok: true, held: true }; };
  await Promise.all([eventBoard(W, NOW, hold), eventBoard(W, NOW, hold)]);
  await eventBoard(W, NOW + 60000, hold);
  check('a held picture is queued once, and waits for a later day', n === 1 && !JSON.parse(db.state[BOARD_LAST].value)['stop-2027-01'] && (await eventBoard(W, NOW + 864e5, say)).sent === 1, { n });
  db.state[CTR_STATE] = keep; delete db.state[BOARD_LAST]; if (keepM) db.state[REMIND_MODE] = keepM; else delete db.state[REMIND_MODE];
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

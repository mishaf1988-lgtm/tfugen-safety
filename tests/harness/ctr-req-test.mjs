// The requester's link and the list of contractors (11/12/2026, the plant shutdown of January 2027; DECISIONS 11/12/2026
// "עצירת מפעל: קישור מזמין עבודה"). The plant's project manager gets a link of his own: he registers a contractor and
// gets the contractor's link, whose page opens filled with what he typed; Michael's list becomes requests at once.
// Mocked network, nothing leaves.
import { goTarget } from './_build/_golink.mjs';
import { boardRows, boardText, boardDue, eventBoard, readBoardToken, BOARD_LAST } from './_build/ctr-req.mjs';
import { onRequest, reqCheck, addCheck, batchCheck, makeReqToken, readReqToken, inviteText, waLink, mailLink, REQ_STATE, sameOpen } from './_build/ctr-req.mjs';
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
  const again = await rdb({ op: 'ctr_batch', rows: rows.slice(0, 2), ins: false, ev: 'stop-2027-01' });
  check('running the same list again makes nothing new', again.made.length === 0 && again.exists.length === 2 && links().length === 3, again);
  check('a requester id that does not exist is refused', (await rdb({ op: 'ctr_batch', rows: rows.slice(0, 1), ins: true, ev: 'stop-2027-02', req: 'qnosuch12' })).error === 'no such requester');
  check('sameOpen ignores a closed request', !sameOpen([{ ev: 'e1', status: 'closed', company: 'x' }], 'e1', 'x'));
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
  const t = boardText('עצירה', rows, today, 'https://x/go/board/t');
  check('the summary counts, names the unreachable and those starting soon, keyboard only', /4 רשומים/.test(t) && /אי אפשר להשיג: בלי טלפון/.test(t) && /מתחילים תוך 3 ימים ועוד לא שלמים: [^\n]*לא מילא/.test(t) && !BAD.test(t), t);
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

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

// WhatsApp from the assistant's number to other people (26/12/2026, dev-20261226172229-1z3o): functions/_peoplemsg.js, the
// four routine-db ops (people_msg_list / ask / do / stop) and the clock step of wa-morning. Mocked network, nothing leaves.
import { PM_KEY, PM_ASK_KEY, PM_TEMPLATES, pmState, pmCheck, pmAskText, pmRender, pmMobile, pmLink, pmStop, pmPending, pmDo, pmSend, pmWaStatus, peopleMsgStep, pmNow } from './_build/_peoplemsg.mjs';
import { onRequest, SMALL_OK_KEY } from './_build/routine-db.mjs';
import { SITE } from './_build/_site.mjs';
import { makeCtrToken } from './_build/ctr-link.mjs';
import { makeTalkToken, makePermToken } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const DO = 'בצע';
const T = Date.parse('2026-12-27T08:00:00Z'); // Sunday 10:00 Israel
const contacts = [{ name: 'יגאל', mobile: '972501234567' }, { name: 'שימי', mobile: '972521234567' }];
const st = (mode, more) => Object.assign({ mode, contacts, orders: [], sent: {} }, more || {});
const send = (o) => Object.assign({ kind: 'send', to: ['יגאל', 'שימי'], text: 'הדרכת המלגזנים השנתית 2027' }, o || {});

console.log('\n1. the checks');
check('the switch is off by default, and nothing can be asked to be sent', pmState(null).mode === 'off' && /switch is off/.test(pmCheck(send(), st('off'), T).error));
check('a broken stored value is not an empty one', pmState('{x') === null && pmState('[1]') === null);
check('mobiles: 05X, +972, spaces; landlines and foreign refused', pmMobile('050-123 4567') === '972501234567' && pmMobile('+972501234567') === '972501234567' && !pmMobile('08-6808365') && !pmMobile('+15551234567'));
check('send: only saved contacts', /not a saved contact/.test(pmCheck(send({ to: ['אבי'] }), st('on'), T).error));
check('send: no address, link or phone inside the text (3 refused), ordinary numbers pass', ['דברו איתי 0501234567', 'כנסו ל https://evil.com', 'מייל a@b.com'].every((t) => !!pmCheck(send({ text: t }), st('on'), T).error) && !pmCheck(send({ text: 'הדרכה עד 31/01/2027, 2 קבוצות' }), st('on'), T).error);
check('link: only this system over https (4 refused)', ['http://' + new URL(SITE.appUrl).host + '/x', 'https://evil.com/x', 'https://u:p@' + new URL(SITE.appUrl).host + '/x', SITE.appUrl + '.evil.com/x'].every((v) => !!pmLink(v).error) && !pmLink(SITE.appUrl + '/go/talk/abc').error);
check('what he reads is what is sent: a UTC time and an over-long link are refused', !!pmCheck(send({ text: 'הדרכה ב-28/12 10:00Z' }), st('on'), T).error && !!pmLink(SITE.appUrl + '/go/' + 'א'.repeat(60)).error);
check('a short address with a path is refused in the text', !!pmCheck(send({ text: 'ראו bit.ly/x' }), st('on'), T).error);
check('dates: future Sunday-Thursday with an hour 7-19', !pmCheck(send({ dates: ['2026-12-28', '2027-01-03'], hour: 8 }), st('on'), T).error
  && [['2026-12-27'], ['2027-01-01'], ['2027-02-30'], ['x'], []].every((dates) => !!pmCheck(send({ dates, hour: 8 }), st('on'), T).error) && !!pmCheck(send({ dates: ['2026-12-28'], hour: 6 }), st('on'), T).error);
const q = pmCheck(send({ link: SITE.appUrl + '/go/talk/abc', dates: ['2026-12-28'], hour: 8 }), st('on'), T).q;
const ask = pmAskText(q);
check('the question shows both names, numbers, the date and the exact text the person reads', /יגאל \(050-1234567\)/.test(ask) && /28\/12\/2026/.test(ask) && ask.indexOf(pmRender('יגאל', q.text, q.link)) >= 0, ask);
check('a text with "$" is shown exactly as it is sent', ['500$$', '$& x', "$' x"].every((t) => pmRender('דני', t, '').indexOf(': ' + t + '.') >= 0));
const five = [1, 2, 3, 4, 5].map((i) => ({ name: 'נמען עם שם ארוך מאוד ' + 'אבגדה'[i - 1], mobile: '97250123456' + i }));
check('a question too long to show whole is refused', /too long/.test(pmCheck(send({ to: five.map((c) => c.name), text: 'א'.repeat(200), link: SITE.appUrl + '/go/' + 'a'.repeat(260), dates: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-10', '2027-01-11', '2027-01-12'], hour: 8 }), st('on', { contacts: five }), T).error || ''));
check('a trial question says it goes to Michael only', /אליך בלבד/.test(pmAskText(Object.assign({}, q, { mode: 'test' }))));
check('the on question names the exception to the rule', /חריגה קבועה/.test(pmAskText({ kind: 'on' })));
check('templates: UTILITY, the body does not start or end with a variable', PM_TEMPLATES.every((t) => t.category === 'UTILITY' && !/^\{\{|\}\}$/.test(t.components[0].text)));
check('a contact: name and Israeli mobile, no duplicates', !pmCheck({ kind: 'contact', name: 'דני', mobile: '0531234567' }, st('off'), T).error && !!pmCheck({ kind: 'contact', name: 'יגאל', mobile: '0531234567' }, st('off'), T).error && !!pmCheck({ kind: 'contact', name: 'דני', mobile: '12' }, st('off'), T).error);
check('stop: never turns on', !!pmStop(st('off'), { mode: 'on' }).error && pmStop(st('on'), { mode: 'off' }).st.mode === 'off');

console.log('\n1b. the two wordings for links (30/12/2026)');
const ctrL = SITE.appUrl + '/go/ctr/abc-p0.tr1.abcdefghij12', signL = SITE.appUrl + '/go/talk/abc.tr1.abcdefghij12';
check('form: a partial link, a query or a second segment is refused', [SITE.appUrl + '/go/ctr/', SITE.appUrl + '/go/ctr/abc', ctrL + '?x=1', ctrL + '/x'].every((link) => !!pmCheck(send({ form: 'ctr', link }), st('on'), T).error));
check('form: no scheduled dates', !!pmCheck(send({ form: 'ctr', link: ctrL, dates: ['2026-12-28'], hour: 8 }), st('on'), T).error);
const oneTo = { to: ['יגאל'] };
const qc = pmCheck(send(Object.assign({ form: 'ctr', text: 'אלקטרו שירות', link: ctrL }, oneTo)), st('on'), T).q;
check('form ctr: kept, and the question shows the contractor wording exactly', qc && qc.form === 'ctr' && /בקשת אישור קבלן/.test(pmAskText(qc)) && pmAskText(qc).indexOf(pmRender('יגאל', 'אלקטרו שירות', ctrL, 'ctr')) >= 0, qc);
check('form: refused without its own link, unknown, or a prototype name (5 refused)', [{ form: 'ctr' }, { form: 'ctr', link: signL }, { form: 'sign', link: ctrL }, { form: 'x', link: ctrL }, { form: '__proto__', link: ctrL }].every((o) => !!pmCheck(send(o), st('on'), T).error));
check('form: not together with a signers list', !!pmCheck(send({ form: 'sign', link: signL, signers: { talk: 'a' } }), st('on'), T).error);
check('the templates question lists all four and fits in one message', (() => { const t = pmAskText({ kind: 'templates' }); return t.length <= 900 && /בקשת אישור קבלן/.test(t) && /החתימה על הדרכת/.test(t); })(), pmAskText({ kind: 'templates' }).length);
console.log('\n2. sending and the clock');
const world = (value) => {
  const w = { store: { [PM_KEY]: { value: JSON.stringify(value), updated_at: 'v1' } }, meta: [], owner: [], log: [], ver: 1 };
  globalThis.fetch = async (u, init) => {
    const url = String(u), m = (init && init.method) || 'GET';
    const json = (b, s) => new Response(JSON.stringify(b), { status: s || 200 });
    if (/server_state/.test(url)) {
      const k = decodeURIComponent((/key=eq\.([^&]+)/.exec(url) || [])[1] || '');
      if (m === 'GET') return json(w.store[k] ? [{ key: k, value: w.store[k].value, updated_at: w.store[k].updated_at }] : []);
      const b = JSON.parse(init.body), row = Array.isArray(b) ? b[0] : b;
      if (m === 'PATCH') { const at = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(url) || [])[1] || ''); if (!w.store[k] || w.store[k].updated_at !== at) return json([]); w.store[k] = { value: row.value, updated_at: 'v' + (++w.ver) }; return json([{ key: k }]); }
      if (w.store[row.key]) return json([]);
      w.store[row.key] = { value: row.value, updated_at: 'v' + (++w.ver) }; return json([{ key: row.key }], 201);
    }
    if (/notifications_log/.test(url) && m === 'POST') { w.log.push(JSON.parse(init.body)[0]); return json([], 201); }
    return json([]);
  };
  w.deps = (tplStatus) => ({ metaPost: async (env, p) => { w.meta.push(p); return { ok: true, parsed: { messages: [{ id: 'wamid.ABCDEFGHIJ' }] } }; }, templates: async () => PM_TEMPLATES.map((t) => ({ name: t.name, status: tplStatus || 'APPROVED', category: 'UTILITY' })),
    ownerWa: async () => '972509999999', sendToOwner: async (env, to, text) => { w.owner.push({ to, text }); return { ok: true }; }, ownerWindowOpen: async () => true });
  return w;
};
const env = { SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test', META_ACCESS_TOKEN: 't', META_PHONE_NUMBER_ID: '1' };
const real = { kind: 'send', to: contacts, text: 'הדרכת מלגזנים', link: SITE.appUrl + '/go/talk/abc', mode: 'on' };
let w = world(st('test'));
let r = await pmSend(env, real, T, w.deps());
check('switch test: nothing to Meta, both previews to Michael only', w.meta.length === 0 && w.owner.length === 2 && r.every((x) => x.result === 'trial') && w.owner.every((o) => o.to === '972509999999'), r);
w = world(st('on'));
r = await pmSend(env, Object.assign({}, real, { mode: 'test' }), T, w.deps());
check('an order approved as a trial stays a trial after the switch is on', w.meta.length === 0 && r.every((x) => x.result === 'trial'));
w = world(st('off'));
r = await pmSend(env, real, T, w.deps());
check('switch off: nothing at all', w.meta.length === 0 && w.owner.length === 0 && r.every((x) => x.result === 'off'));
// 27/12/2026: the server's own text to Michael holds no English status code (wa_me refuses it)
const tp = await pmDo(env, { kind: 'templates' }, T, { templates: async () => ['PENDING', 'APPROVED', 'REJECTED', 'PAUSED'].map((status) => ({ status })) });
check('templates: the statuses reach Michael in Hebrew', tp.ok && !/[A-Z]{4,}/.test(tp.text) && /\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8/.test(tp.text), tp);
w = world(st('on'));
r = await pmSend(env, real, T, w.deps('PENDING'));
check('template not approved by Meta: nothing is sent', w.meta.length === 0 && r.every((x) => x.result === 'pending'));
w = world(st('on'));
r = await pmSend(env, real, T, w.deps());
check('on: one template per person, with his name, the text and the link, and a log line with a masked number', w.meta.length === 2 && w.meta[0].to === '972501234567' && w.meta[0].type === 'template' && w.meta[0].template.components[0].parameters.map((p) => p.text).join('|') === 'יגאל|הדרכת מלגזנים|' + real.link && w.log.length === 2 && !/972501234567/.test(JSON.stringify(w.log)), w.meta);
w = world(st('on'));
r = await pmSend(env, Object.assign({}, real, { form: 'ctr', link: SITE.appUrl + '/go/ctr/abc' }), T, w.deps());
check('on with form ctr: the contractor template goes, with name, company and link', w.meta.length === 2 && w.meta[0].template.name === 'safety_people_ctr_form' && w.meta[0].template.components[0].parameters.length === 3, w.meta);
w = world(st('on', { contacts: [contacts[1]] }));
r = await pmSend(env, real, T, w.deps());
check('a removed contact gets nothing', w.meta.length === 1 && r[0].result === 'gone');
w = world(st('on', { contacts: [{ name: 'יגאל', mobile: '972500000001' }, contacts[1]] }));
r = await pmSend(env, real, T, w.deps());
check('a contact whose number changed after the approval gets nothing', r[0].result === 'gone' && w.meta.length === 1);
w = world(st('on'));
r = await pmSend(env, real, T, Object.assign(w.deps(), { metaPost: async () => { throw new Error('timeout'); } }));
check('no answer from Meta: "unknown", not "not sent"', r.every((x) => x.result === 'unknown'), r);
w = world(st('on', { sent: { '2026-12-27': 19 } }));
r = await pmSend(env, real, T, w.deps());
check('the daily cap holds', w.meta.length === 1 && r[1].result === 'cap', r);
const order = (o) => Object.assign({ n: 1, to: contacts, text: 'הדרכת מלגזנים', link: '', dates: ['2026-12-27', '2027-01-03'], hour: 9, mode: 'on', status: 'on', done: [] }, o || {});
w = world(st('on', { orders: [order()] }));
const s1 = await peopleMsgStep(env, T, w.deps());
const s2 = await peopleMsgStep(env, T + 300000, w.deps());
check('the clock: a due date is sent once, and Michael gets one report', s1.n === 1 && s2 === null && w.meta.length === 2 && w.owner.length === 1, { s1, s2, m: w.meta.length });
w = world(st('on', { orders: [order()] }));
const two = await Promise.all([peopleMsgStep(env, T, w.deps()), peopleMsgStep(env, T, w.deps())]);
check('two ticks at once: one send', w.meta.length === 2, two);
w = world(st('on', { orders: [order({ hour: 12 })] }));
check('before the hour: nothing', (await peopleMsgStep(env, T, w.deps())) === null && w.meta.length === 0);
w = world(st('on', { orders: [order({ status: 'off' })] }));
check('a cancelled order: nothing', (await peopleMsgStep(env, T, w.deps())) === null);
w = world(st('on', { orders: [order({ dates: ['2026-12-24'] })] }));
const s3 = await peopleMsgStep(env, T, w.deps());
check('a missed date: told to Michael once, never sent late', s3.missed === true && w.meta.length === 0 && /לא יצאה/.test(w.owner[0].text) && (await peopleMsgStep(env, T, w.deps())) === null);
w = world(st('off', { orders: [order()] }));
check('switch off: the clock does nothing', (await peopleMsgStep(env, T, w.deps())) === null);
w = world(st('on', { orders: [order()] }));
check('night: nothing is read or sent', (await peopleMsgStep(env, Date.parse('2026-12-27T22:00:00Z'), w.deps())) === null && w.meta.length === 0);
w = world(st('off'));
let d = await pmDo(env, { kind: 'contact', name: 'דני', mobile: '972531234567' }, T);
check('pmDo contact: saved', d.ok && pmState(w.store[PM_KEY].value).contacts.length === 3, d);
d = await pmDo(env, { kind: 'on' }, T);
check('pmDo on: the switch', d.ok && pmState(w.store[PM_KEY].value).mode === 'on');
d = await pmDo(env, Object.assign({}, real, { dates: ['2027-01-03'], hour: 8 }), T, w.deps());
check('pmDo scheduled: kept, nothing sent now', d.ok && w.meta.length === 0 && pmState(w.store[PM_KEY].value).orders[0].n === 1, d);

{
  const rows = [{ id: 'pm1', title: 'people message to יגאל', text: 'הדרכת מלגזנים', failed: null }]; const told = [];
  globalThis.fetch = async (u, i) => { if ((i && i.method) === 'PATCH') { rows[0].failed = 'x'; return new Response(null, { status: 204 }); } return new Response(JSON.stringify(/wamid=eq\.wamid\.ABCDEFGHIJ/.test(String(u)) ? rows : []), { status: 200 }); };
  const bodyOf = (status, id) => ({ entry: [{ changes: [{ value: { statuses: [{ id, status }] } }] }] });
  const dd = { ownerWa: async () => '972509999999', sendToOwner: async (e, to, t) => { told.push(t); return { ok: true }; }, ownerWindowOpen: async () => true };
  await pmWaStatus(env, bodyOf('delivered', 'wamid.ABCDEFGHIJ'), T, dd);
  await pmWaStatus(env, bodyOf('failed', 'wamid.OTHERONE1'), T, dd);
  check('delivery: a delivered one or a message that is not ours = silent', told.length === 0);
  await pmWaStatus(env, bodyOf('failed', 'wamid.ABCDEFGHIJ'), T, dd);
  await pmWaStatus(env, bodyOf('failed', 'wamid.ABCDEFGHIJ'), T, dd);
  check('delivery: a failed one is told to Michael once, with the name', told.length === 1 && /יגאל/.test(told[0]), told);
}

console.log('\n3. the ops');
const store = {}, owner = [], sent = [];
let logFail = false;
const json = (b, s) => new Response(JSON.stringify(b), { status: s || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET';
  if (/server_state/.test(url)) {
    const k = decodeURIComponent((/key=eq\.([^&]+)/.exec(url) || [])[1] || '');
    const ins = (/key=in\.\(([^)&]+)\)/.exec(url) || [])[1];
    if (m === 'GET' && ins) return json(ins.split(',').map(decodeURIComponent).filter((x) => store[x]).map((x) => ({ key: x, value: store[x].value, updated_at: store[x].updated_at })));
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: store[k].updated_at }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    if (m === 'PATCH') { const at = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(url) || [])[1] || ''); if (!store[key] || (at && store[key].updated_at !== at)) return json([]); }
    else if (store[key] && /ignore-duplicates/.test(String((init.headers || {}).Prefer || ''))) return json([]);
    store[key] = { value: row.value, updated_at: row.updated_at || NOWISO() };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  if (/notifications_log/.test(url) && m === 'GET') {
    if (logFail) return json({}, 500);
    const eqTs = decodeURIComponent((/[?&]ts=eq\.([^&]+)/.exec(url) || [])[1] || '');
    if (/event_type=eq\.owner_in/.test(url) && eqTs) return json(owner.filter((x) => x.ts === eqTs).map((x) => ({ ctx: x.ctx || null, choice: x.choice === undefined ? null : String(x.choice), channel: x.channel || 'whatsapp' })));
    if (/event_type=eq\.owner_in/.test(url)) return json(owner.slice().sort((a, b) => (a.ts < b.ts ? 1 : -1)));
    const byId = decodeURIComponent((/payload->>wamid=eq\.([^&]+)/.exec(url) || [])[1] || '');
    if (/event_type=eq\.assistant/.test(url)) { // by the message id, by the log line id (the chat page), by ref (eq / like), by time
      const q = new URL(url).searchParams, g = (k) => q.get(k) || '', ref = g('payload->>ref'), logId = g('id').replace(/^eq\./, ''), tss = q.getAll('ts');
      const r = sent.filter((x) => (!byId || x.wamid === byId) && (!logId || x.id === logId)
        && (!ref || (ref.indexOf('eq.') === 0 ? x.ref === ref.slice(3) : ref.indexOf('in.(') === 0 && ref.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).indexOf(x.ref) >= 0))
        && tss.every((t) => (t.indexOf('lt.') === 0 ? x.ts < t.slice(3) : t.indexOf('gte.') === 0 ? x.ts >= t.slice(4) : true))).sort((a, b) => (a.ts < b.ts ? 1 : -1));
      return json(byId || logId ? r : r.slice(0, Number(g('limit')) || 1));
    }
  }
  if (/toolbox_talks/.test(url)) return json(talks);
  return json([], 200);
};
let talks = [];
const ENV = { ROUTINE_KEY: 'k-123', TRUSTEE_NOTIFY_SECRET: 'test-secret', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const NOWISO = () => new Date().toISOString();
const A = 'routine-wa-assistant', ago = (ms) => new Date(Date.now() - ms).toISOString();
const state = () => pmState(store[PM_KEY] && store[PM_KEY].value);
const fresh = () => { sent.length = 0; owner.length = 0; delete store[SMALL_OK_KEY]; delete store[PM_KEY]; delete store[PM_ASK_KEY]; };
const plant = (k, agoMs, c, wamid) => { store[PM_ASK_KEY] = { value: JSON.stringify(Object.assign({ k, at: ago(agoMs) }, c)), updated_at: NOWISO() }; sent.push({ ts: ago(agoMs - 1000), ref: 'pmsg:' + k, wamid }); };
const contact = { kind: 'contact', name: 'דני', mobile: '972531234567' };
const go = () => call({ op: 'people_msg_do', agent: A, approved: DO });
let x = await call({ op: 'people_msg_ask', agent: A, kind: 'contact', name: 'דני', mobile: '053-1234567' });
check('ask: passes the checks, stops only at WhatsApp not configured, nothing kept', x.j && x.j.error === 'whatsapp not configured' && !store[PM_ASK_KEY], x);
check('ask: an unknown field or a bad value = 400', (await call({ op: 'people_msg_ask', agent: A, kind: 'contact', name: 'דני', mobile: '053-1234567', approved: DO })).s === 400 && (await call({ op: 'people_msg_ask', agent: A, kind: 'send', to: ['דני'], text: 'שלום לך' })).s === 400);
fresh(); plant('a1a1a1a1', 300000, contact, 'wamid.Q1');
x = await call({ op: 'people_msg_do', agent: A, approved: 'כן' });
check('do: no approval word = 400', x.s === 400 && /^approved:/.test(x.j.error), x);
x = await go();
check('do: Michael did not answer = nothing', x.s === 400 && !store[PM_KEY], x);
owner.push({ ts: ago(60000), text: DO, title: DO });
x = await go();
check('do: a typed approval that is not a reply to the question = nothing', x.s === 400 && !store[PM_KEY], x);
fresh(); plant('a2a2a2a2', 300000, contact, 'wamid.Q2'); sent.push({ ts: ago(900000), ref: 'del:oldold11', wamid: 'wamid.OLD' });
owner.push({ ts: ago(60000), text: DO, title: DO, choice: 1, ctx: 'wamid.OLD' });
x = await go();
check('do: a tap on another question = nothing', x.s === 400 && !store[PM_KEY], x);
fresh(); plant('a3a3a3a3', 300000, contact, 'wamid.Q3');
owner.push({ ts: ago(60000), text: DO + ' רק לדני', title: DO, ctx: 'wamid.Q3' });
x = await call({ op: 'people_msg_do', agent: A, approved: DO + ' רק לדני' });
check('do: "do it, only to X" is not an approval', x.s === 400 && !store[PM_KEY], x);
owner.length = 0; owner.push({ ts: ago(60000), text: DO, title: DO, choice: 1, ctx: 'wamid.Q3', channel: 'chat' });
x = await go();
check('do: a tap in the chat page does not approve a message to a person', x.s === 400 && !store[PM_KEY], x);
owner.length = 0; owner.push({ ts: ago(60000), text: DO, title: DO, choice: 1, ctx: 'wamid.Q3' });
x = await go();
check('do: his tap on the question saves exactly what was asked', x.j.ok && state().contacts[0].name === 'דני' && state().mode === 'off', x);
x = await go();
check('do: one approval, one action', x.s === 400 && state().contacts.length === 1, x);
for (const bad of ['del:abc', 'pmsg:abc12345']) {
  x = await call({ op: 'wa_me', agent: A, text: 'שאלה', choices: [DO, 'לא'], ref: bad });
  check('wa_me refuses a caller question with ref ' + bad.split(':')[0], x.s === 400, x);
}
x = await call({ op: 'people_msg_list', agent: A });
check('list: the switch, the names and masked numbers only', x.j.ok && x.j.mode === 'off' && /\*\*\*4567/.test(x.j.text) && !/972531234567/.test(JSON.stringify(x.j)), x);
x = await call({ op: 'people_msg_stop', agent: A, mode: 'on' });
check('stop: cannot turn on', x.s === 400 && state().mode === 'off', x);
x = await call({ op: 'people_msg_stop', agent: A, mode: 'test' });
check('stop: test needs no approval', x.j.ok && state().mode === 'test', x);
x = await call({ op: 'people_msg_stop', agent: A, name: 'דני' });
check('stop: a contact is removed', x.j.ok && state().contacts.length === 0, x);

fresh(); plant('a4a4a4a4', 300000, contact, 'wamid.Q4'); owner.push({ ts: ago(90000), text: DO, title: DO, choice: 1, ctx: 'wamid.Q4' }, { ts: ago(60000), text: DO, title: DO, choice: 1, ctx: 'wamid.Q4' });
const both = await Promise.all([go(), go()]);
check('two taps and two calls at once: one action', both.filter((r) => r.j && r.j.ok).length === 1 && state().contacts.length === 1, both.map((r) => r.j));

console.log('\n3. with a form the server writes the name from the record (30/12/2026)');
const ctrTok = await makeCtrToken(ENV, 'cmya4fgi5766a07-p0', 5, Date.now()), talkTok = await makeTalkToken(ENV, 't1');
const askF = (more) => call(Object.assign({ op: 'people_msg_ask', agent: A, kind: 'send', to: ['דני'], form: 'ctr', link: SITE.appUrl + '/go/ctr/' + ctrTok }, more || {}));
const row = (status) => { store.ctr_links = { value: JSON.stringify([{ id: 'cmya4fgi5766a07', company: 'חברה א', kind: 'perm', ins: false, status }]), updated_at: NOWISO() }; };
fresh(); store[PM_KEY] = { value: JSON.stringify(st('test', { contacts: [{ name: 'דני', mobile: '972531234567' }] })), updated_at: NOWISO() };
row('sent');
x = await askF({ text: 'חברה ב' });
check('form: a name from the caller is refused', x.s === 400 && /no text/.test(x.j.error), x);
x = await askF();
check('form: an open request passes up to the WhatsApp send', x.j && x.j.error === 'whatsapp not configured', x);
row('closed');
x = await askF();
check('form: a cancelled or filled request is refused', x.s === 400 && /already filled/.test(x.j.error), x);
talks = [{ title: 'הדרכה', s: 'פורסמה', closed_at: '2026-12-01T00:00:00Z' }];
x = await askF({ form: 'sign', link: SITE.appUrl + '/go/talk/' + talkTok });
check('form sign: a closed training is refused', x.s === 400 && /closed/.test(x.j.error), x);
talks = [{ title: 'הדרכה', s: 'פורסמה', kind: 'annual', link_v: 1, closed_at: null }];
x = await askF({ form: 'sign', link: SITE.appUrl + '/go/talk/' + talkTok });
check('form sign: an open training passes', x.j && x.j.error === 'whatsapp not configured', x);
x = await askF({ form: 'sign', link: SITE.appUrl + '/go/talk/' + ctrTok });
check('form sign: a contractor token is not a training link', x.s === 400, x);

const perm = await makePermToken(ENV, 't1', 1), oldPerm = await makePermToken(ENV, 't1', 0);
for (const [l, link] of [['/api/talk?k=', SITE.appUrl + '/api/talk?k=' + perm], ['/go/talk permanent', SITE.appUrl + '/go/talk/' + perm], ['/api/talk?k= weekly', SITE.appUrl + '/api/talk?k=' + talkTok]]) {
  x = await askF({ form: 'sign', link });
  check('form sign: the server\'s own link passes: ' + l, x.j && x.j.error === 'whatsapp not configured', x);
}
x = await askF({ form: 'sign', link: SITE.appUrl + '/go/talk/' + oldPerm });
check('form sign: a revoked link is refused', x.s === 400 && /revoked/.test(x.j.error), x);
talks = [Object.assign({}, talks[0], { s: 'טיוטה' })];
x = await askF({ form: 'sign', link: SITE.appUrl + '/go/talk/' + perm });
check('form sign: a draft is refused', x.s === 400 && /not published/.test(x.j.error), x);
row('sent');
x = await askF({ form: ['ctr'], link: SITE.appUrl + '/go/ctr/' + talkTok });
check('form: an array is not a form', x.s === 400, x);
const okLink = SITE.appUrl + '/go/ctr/x.tr1.abcdefghij12';
const nameOf = (t) => pmCheck({ kind: 'send', to: ['יגאל'], text: t, form: 'ctr', link: okLink }, st('on'), T);
check('form: a name with a web address or a phone number is refused', ['חברה evil.xyz', 'evil . com', 'evil[.]com', 'evil。com', 'חברה 050/123/4567', 'חברה (050)1234567', 'חברה 050–1234567', '*2700'].every((t) => !!nameOf(t).error));
check('form: ordinary company names pass', ['א.ב. שירותים בע"מ', 'S.A. Ltd', 'חשמל 2000', 'משה בודק מז"ח'].every((t) => !nameOf(t).error));
for (const [l, change] of [['approved', () => row('approved')], ['cancelled', () => row('closed')], ['renamed', () => { store.ctr_links = { value: JSON.stringify([{ id: 'cmya4fgi5766a07', company: 'חברה ב', kind: 'perm', status: 'sent' }]), updated_at: NOWISO() }; }]]) {
  fresh(); store[PM_KEY] = { value: JSON.stringify(st('test', { contacts: [{ name: 'דני', mobile: '972531234567' }] })), updated_at: NOWISO() }; row('sent');
  plant('b1b1b1b1', 300000, { kind: 'send', to: [{ name: 'דני', mobile: '972531234567' }], text: 'חברה א', link: SITE.appUrl + '/go/ctr/' + ctrTok, form: 'ctr', mode: 'test' }, 'wamid.F1');
  change(); owner.push({ ts: ago(60000), text: DO, title: DO, choice: 1, ctx: 'wamid.F1' });
  x = await go();
  check('form: ' + l + ' between the question and the tap = nothing is sent', x.j.ok === false && /record changed/.test(x.j.error), x);
}

console.log('\n' + 'people-msg-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

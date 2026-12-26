import { onRequest } from './_build/routine-db.mjs';
import { PM_KEY, peopleMsgStep } from './_build/_peoplemsg.mjs';
import { sgList, sgText, sgTopic, sgRules, sgEdit, sgFind, SG_TEXT_MAX } from './_build/_signers.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const talk = { id: 't1', title: 'Forklift 2027', kind: 'annual', dept: null };
const emps = [
  { id: '1', n: 'Avi A', dep: 'D1', r: 'driver', eid: '011111119' },
  { id: '2', n: 'Beni B', dep: 'D1', r: 'packer', eid: '022222226' },
  { id: '3', n: 'Gad G', dep: 'D1', r: 'driver', eid: '' },
  { id: '4', n: 'Dan D', dep: 'D2', r: 'driver', eid: '044444442' },
  { id: '5', n: 'Left L', dep: 'D1', r: 'driver', eid: '055555559', left_d: '2026-01-01' },
];
const reads = [{ emp_id: 'x:11111119:a', id_no: '11111119', emp_name: 'whatever' }];
const T = '2026-12-26';
let l = sgList(talk, emps, reads, {}, { dept: 'D1' }, T);
ok(JSON.stringify(l.names) === '["Beni B"]' && JSON.stringify(l.noId) === '["Gad G"]', 'signed by ID is out, no ID is listed apart, left worker and other department are out');
l = sgList(talk, emps, reads, {}, { dept: 'D1', role: 'driver' }, T);
ok(!l.names.includes('Beni B') && l.noId.length === 1, 'the role narrows the list');
const topic = sgTopic(talk);
ok(topic === sgTopic({ title: 'Forklift 2028' }) && topic !== sgTopic({ title: 'Heights 2027' }), 'the topic survives the next year, another subject is another topic');
let rules = sgEdit({}, topic, { skip: ['2'], by: 'manager' }, 'now');
l = sgList(talk, emps, reads, rules, { dept: 'D1' }, T);
ok(!l.names.includes('Beni B') && l.skipped[0].by === 'manager', 'not relevant is out and shown with who marked it');
rules = sgEdit(rules, topic, { add: ['2'] }, 'now');
l = sgList(talk, emps, reads, rules, { dept: 'D1', role: 'driver' }, T);
ok(l.names.includes('Beni B') && l.added[0] === 'Beni B' && !l.skipped.length, "Michael's add beats the skip and the role");
ok(sgList(Object.assign({}, talk, { dept: 'D2' }), emps, reads, rules, { dept: 'D1' }, T).names.includes('Beni B'), "the talk's own department does not filter him out");
ok(!sgList(talk, emps, reads, sgEdit(rules, topic, { reset: ['2'] }, 'now'), { dept: 'D1', role: 'driver' }, T).names.includes('Beni B'), 'reset goes back to the default');
ok(sgRules('[1]') === null && sgRules('x{') === null && typeof sgRules(null) === 'object', 'a stored value that is not an object is not an empty one');
ok(sgText(talk, { names: [], noId: [] }) === '', 'everyone signed = no message');
ok(/\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05d1\u05d3\u05d5\u05e7[^:]*: Gad/.test(sgText(talk, { names: ['Beni'], noId: ['Gad'] })), 'no ID is worded apart');
ok(sgTopic({ id: 'a', title: '2027' }) !== sgTopic({ id: 'b', title: '2027' }) && sgTopic({ id: 'a', title: '\u041f\u043e\u0436\u0430\u0440' }) !== sgTopic({ id: 'b', title: '\u0412\u044b\u0441\u043e\u0442\u0430' }), 'two subjects in other letters do not share rules');
const many = { names: Array.from({ length: 60 }, (_, i) => 'Worker Number ' + i), noId: [] };
const t = sgText(talk, many);
const shown = (t.match(/Worker Number/g) || []).length, rest = Number((t.match(/(\d+)$/) || [])[1]);
ok(t.length <= SG_TEXT_MAX && shown + rest === 60, 'long list is cut inside 200 and the count of the rest is right');
ok(!/[<>|{}]/.test(sgText({ title: 'a<b>{c}' }, { names: ['x|y'], noId: [] })), 'characters the message refuses are removed');
ok(sgFind(emps, 'Avi A').id === '1' && /too short/.test(sgFind(emps, ' a ').error) && /no worker/.test(sgFind(emps, 'zzz').error), 'a name resolves to one worker or nothing');
ok(/more than one/.test(sgFind(emps.concat([{ id: '9', n: 'Avi B' }]), 'Avi').error), 'two workers with the name: refused');
// the ops and the clock step, mocked network
const store = {}, sent = [];
let ver = 0, readFail = false;
const json = (b, st) => new Response(JSON.stringify(b), { status: st || 200 });
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET';
  if (/server_state/.test(url)) {
    const k = decodeURIComponent((/key=eq\.([^&]+)/.exec(url) || [])[1] || ''), ins = (/key=in\.\(([^)&]+)\)/.exec(url) || [])[1];
    if (m === 'GET' && ins) return json(ins.split(',').map(decodeURIComponent).filter((x) => store[x]).map((x) => ({ key: x, ...store[x] })));
    if (m === 'GET') return json(store[k] ? [{ key: k, ...store[k] }] : []);
    const b = JSON.parse(init.body), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    if (m === 'POST' && store[key]) return json([]);
    store[key] = { value: row.value, updated_at: 'v' + (++ver) };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  if (/\/rest\/v1\/toolbox_talks/.test(url)) return readFail ? json({}, 500) : json(/id=eq\.t1/.test(url) ? [talk] : []);
  if (/\/rest\/v1\/emp\b/.test(url)) return json(emps);
  if (/\/rest\/v1\/toolbox_reads/.test(url)) return json(reads);
  return json([]);
};
const ENV = { ROUTINE_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json() }; };
const A = 'routine-wa-assistant';
let x = await call({ op: 'people_msg_signers', agent: A, talk: 't1', dept: 'D1' });
ok(x.j.ok && x.j.not_signed.join() === 'Beni B' && x.j.cannot_check_no_id.join() === 'Gad G', 'signers op: the names, and no ID apart' + (x.j.ok ? '' : ' ' + JSON.stringify(x.j)));
ok(!/011111119|022222226/.test(JSON.stringify(x.j)), 'no ID numbers in the answer');
x = await call({ op: 'people_msg_edit', agent: A, talk: 't1', dept: 'D1', skip: ['Beni B'] });
ok(x.j.ok && !x.j.not_signed.length && x.j.not_relevant[0].n === 'Beni B' && /022222226/.test(JSON.stringify(x.j)) === false, 'edit: skip is saved and shown');
x = await call({ op: 'people_msg_edit', agent: A, talk: 't1', add: ['Beni B', 'nobody'] });
ok(x.s === 400 && /nothing was written/.test(x.j.error) && !/"add":\{"2"/.test(String(store.signer_rules && store.signer_rules.value)), 'one unknown name = nothing written');
x = await call({ op: 'people_msg_signers', agent: A, talk: 't1&select=*' });
ok(x.s === 400, 'a talk id with query characters is refused');
store[PM_KEY] = { value: JSON.stringify({ mode: 'test', contacts: [{ name: 'Boss', mobile: '972500000000' }], orders: [], sent: {} }), updated_at: 'v0' };
x = await call({ op: 'people_msg_ask', agent: A, kind: 'send', to: ['Boss'], talk: 't1', text: 'mine' });
ok(x.s === 400 && /no text/.test(x.j.error), 'with a talk the caller cannot write the text');
x = await call({ op: 'people_msg_ask', agent: A, kind: 'send', to: ['Boss'], talk: 't1', dept: 'D1' });
ok(x.j.error === 'whatsapp not configured', 'ask with a talk passes every check up to the send: ' + x.j.error);
store.signer_rules = { value: '{}', updated_at: 'v0' };
const order = () => ({ value: JSON.stringify({ mode: 'test', contacts: [{ name: 'Boss', mobile: '972500000000' }], sent: {}, orders: [{ n: 1, status: 'on', done: [], dates: ['2026-12-27'], hour: 8, mode: 'test', to: [{ name: 'Boss', mobile: '972500000000' }], text: 'old text', link: '', signers: { talk: 't1', dept: 'D1', role: '' } }] }), updated_at: 'v' + (++ver) });
const owner = [];
const deps = { ownerWa: async () => '972509999999', sendToOwner: async (e, to, t) => { owner.push(t); return { ok: true }; }, ownerWindowOpen: async () => true };
const T9 = Date.parse('2026-12-27T08:00:00Z');
store[PM_KEY] = order(); await peopleMsgStep(ENV, T9, deps);
ok(owner.length === 2 && /Beni B/.test(owner[0]) && !/old text/.test(owner.join()), 'a scheduled reminder carries the names of that day');
reads.push({ emp_id: '2', id_no: '022222226' }, { emp_id: '3', emp_name: 'Gad G' });
owner.length = 0; store[PM_KEY] = order(); await peopleMsgStep(ENV, T9, deps);
ok(owner.length === 1 && !/old text:/.test(owner[0]) && /\u05d0\u05d9\u05df \u05de\u05d9 \u05dc\u05d4\u05d6\u05db\u05d9\u05e8/.test(owner[0]), 'everyone signed: nothing is sent, Michael is told');
readFail = true; owner.length = 0; store[PM_KEY] = order(); await peopleMsgStep(ENV, T9, deps);
ok(owner.length === 1 && /\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9/.test(owner[0]), 'a failed read is not "everyone signed"');
readFail = false;
x = await call({ op: 'people_msg_signers', agent: A, talk: 't1', role: 'nobody-has-it' });
ok(x.s === 400 && /no worker matches/.test(x.j.error), 'a filter that matches nobody is not "all signed"');
readFail = false; reads.length = 0;
const bad = (change) => { owner.length = 0; store[PM_KEY] = order(); change(); return peopleMsgStep(ENV, T9, deps); };
const keep = emps[1].n;
await bad(() => { emps[1].n = 'evil.com/x 0501234567'; });
ok(owner.length === 1 && !/evil/.test(owner[0]), 'a name changed to an address or a phone after the approval is not sent: ' + owner[0]);
emps[1].n = keep;
await bad(() => { const v = JSON.parse(store[PM_KEY].value); v.orders[0].signers.role = 'nobody'; store[PM_KEY].value = JSON.stringify(v); });
ok(owner.length === 1 && !/\u05d7\u05ea\u05de\u05d5 \u05d0\u05d5/.test(owner[0]), 'a filter that matches nobody on the day is not "everyone signed"');
store[PM_KEY] = order(); { const v = JSON.parse(store[PM_KEY].value); v.orders[0].signers.topic = sgTopic(talk); store[PM_KEY].value = JSON.stringify(v); }
x = await call({ op: 'people_msg_edit', agent: A, talk: 't1', skip: ['Beni B'] });
ok(x.s === 400 && /scheduled reminder 1/.test(x.j.error), 'the list is not changed under an approved scheduled reminder');
for (let i = 0; i < 1000; i++) emps.push({ id: 'z' + i, n: 'Z' + i });
x = await call({ op: 'people_msg_signers', agent: A, talk: 't1' });
ok(x.s === 400 && /too many rows/.test(x.j.error), 'a full page of rows is refused, not read as partial');
console.log('signers-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

// Michael's conditions on a contractor's approval (20/12/2026, dev-20261220125621-yaxb). The real case: ט.ס. מתכת, hot work in
// the January 2027 shutdown, approved on WhatsApp "יש לפרוש שמיכות, ויש להציב צופה אש חצי שעה אחרי סיום העבודה, ומטף בקרבת מקום".
// (1) a typed "מאשר" right after the approval question does not approve, but sends the question again (one tap approves);
// (2) ctr_cond_ask: only his own words go in, the question shows them, nothing is saved before his tap;
// (3) his tap saves them on the request and approves it once; (4) every work of that contractor in the weekly list carries
// them (ctrCondFor -> the COND_MARK line: mail, PDF, "done" at closing), only while the approval is valid.
// Mocked network, nothing leaves.
import { ctrCondRefOf, ctrCondLines, ctrCondCheck, ctrCondAskText, fastCtrCond, CTR_COND_ASK_KEY, CTR_COND_ASK_MS } from './_build/_ctrok.mjs';
import { fastRoute } from './_build/wa-hook.mjs';
import { onRequest as routineDb } from './_build/routine-db.mjs';
import { ctrCondFor, condMerge, condBuild, parseSafety, buildSafety, COND_MARK, CATS } from './_build/works.mjs';
import { CTR_STATE } from './_build/_ctr.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', ROUTINE_KEY: 'k-123', WEEKEND_QUIET: 'off', META_PHONE_NUMBER_ID: '123', META_ACCESS_TOKEN: 'tok', OWNER_WA: '972500000000' };
const BAD = /[—–־«»“”‘’→←…]/;
const NOW = Date.now();
const SAID = 'יש לפרוש שמיכות, ויש להציב צופה אש חצי שעה אחרי סיום העבודה, ומטף בקרבת מקום';
const COND = ['לפרוש שמיכות', 'להציב צופה אש חצי שעה אחרי סיום העבודה', 'מטף בקרבת מקום'];

const db = { state: {}, ctr: [], logs: [], meta: [], owner: [] };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
const q = (u, k) => { const m = new RegExp('[?&]' + k + '=([^&]*)').exec(u); return m ? decodeURIComponent(m[1]) : null; };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'DELETE') { delete db.state[(q(u, 'key') || '').slice(3)]; return json([]); }
    if (m === 'GET') {
      const one = q(u, 'key'), many = q(u, 'key') === null ? /key=in\.\(([^)]*)\)/.exec(decodeURIComponent(u)) : null;
      const keys = one ? [one.slice(3)] : many ? many[1].split(',') : [];
      return json(keys.filter((k) => db.state[k]).map((k) => ({ key: k, value: db.state[k].value, updated_at: db.state[k].updated_at })));
    }
    const rows = JSON.parse(init.body);
    if (m === 'PATCH') {
      const k = q(u, 'key').slice(3), at = q(u, 'updated_at');
      if (!db.state[k] || (at && db.state[k].updated_at !== at.slice(3))) return json([]);
      db.state[k] = { value: rows.value, updated_at: rows.updated_at || new Date().toISOString() }; return json([{ key: k }]);
    }
    for (const r of (Array.isArray(rows) ? rows : [rows])) db.state[r.key] = { value: r.value, updated_at: r.updated_at || new Date().toISOString() };
    return json([{}]);
  }
  if (u.startsWith(SB + '/rest/v1/ctr')) {
    if (m === 'GET') return json(db.ctr.map((x) => ({ ...x })));
    if (m === 'PATCH') { const id = q(u, 'id').slice(3); const r = db.ctr.find((x) => x.id === id); if (r) Object.assign(r, JSON.parse(init.body)); return new Response(null, { status: 204 }); }
    for (const r of JSON.parse(init.body)) { const i = db.ctr.findIndex((x) => x.id === r.id); if (i >= 0) db.ctr[i] = r; else db.ctr.push(r); }
    return new Response(null, { status: 201 });
  }
  if (u.startsWith(SB + '/rest/v1/notifications_log')) {
    if (m === 'POST') { db.logs.push(...JSON.parse(init.body)); return json([]); }
    if (/event_type=eq\.owner_in/.test(u)) return json(db.owner);
    return json([]);
  }
  if (u.startsWith(SB + '/rest/v1/notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
  if (u.startsWith('https://graph.facebook.com/')) { db.meta.push(JSON.parse(init.body)); return json({ messages: [{ id: 'wamid.T' + db.meta.length }] }); }
  return json([]);
};
const put = (list) => { db.state[CTR_STATE] = { value: JSON.stringify(list), updated_at: '2026-12-20T00:00:00Z' }; };
const ent = (id) => JSON.parse(db.state[CTR_STATE].value).find((x) => x.id === id);
const filled = (o) => Object.assign({ id: 'cmxvu0b2j184127', kind: 'temp', ins: true, ds: '2027-01-11', de: '2027-01-31', company: 'ט.ס. מתכת', created_at: new Date(NOW - 864e5).toISOString(),
  exp: new Date(NOW + 9 * 864e5).toISOString(), status: 'filled', talk: 'ctr-cmxvu0b2j184127', at: new Date(NOW - 3600e3).toISOString(), contact: 'דני', works: ['hot'], workers: 3, files: 4 }, o || {});
const call = async (body) => { const r = await routineDb({ env: ENV, request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }); return r.json(); };

(async () => {
  console.log('1. a typed "מאשר" after the approval question');
  const prev = { ref: 'ctra:cmxvu0b2j184127', text: 'קבלן שלח את טופס האישור' };
  check('a bare "מאשר" sends the question again (ctr_reask), it does not approve', JSON.stringify(fastRoute({ text: 'מאשר' }, '', prev)) === JSON.stringify({ kind: 'ctr_reask', id: 'cmxvu0b2j184127' }));
  check('"מאשר" with his conditions goes to the assistant (ctr_cond_ask), not the fast lane', fastRoute({ text: 'מאשר. ' + SAID }, '', prev) === null);
  check('a tap still approves', fastRoute({ text: '1. בצע', choice: 1 }, 'assistant | x | ref ctra:cmxvu0b2j184127 | 2026-12-20T12:00:00Z', null).kind === 'ctr_ok');
  check('a quote of the question still approves', fastRoute({ text: 'מאשר' }, 'assistant | x | ref ctra:cmxvu0b2j184127 | 2026-12-20T12:00:00Z', null).kind === 'ctr_ok');

  console.log('\n2. the conditions: only his words');
  check('lines cleaned, ";" is not kept (the ptw.safety separator)', JSON.stringify(ctrCondLines(['א; ב ג', 'מטף בקרבת מקום']).lines) === JSON.stringify(['א, ב ג', 'מטף בקרבת מקום']));
  check('no lines / too many / too short are refused', !!ctrCondLines([]).error && !!ctrCondLines(Array(9).fill('מטף כיבוי')).error && !!ctrCondLines(['א']).error);
  const ok = ctrCondCheck(filled(), COND, [SAID], NOW);
  check('his three conditions pass', !ok.error && ok.lines.length === 3, ok);
  check('a condition he did not say is refused', /not in Michael/.test(ctrCondCheck(filled(), ['לנתק את החשמל'], [SAID], NOW).error || ''));
  check('a negated one is refused ("בלי מטף בקרבת מקום")', !!ctrCondCheck(filled(), ['מטף בקרבת מקום'], ['בלי מטף בקרבת מקום'], NOW).error);
  check('a request not filled is refused', !!ctrCondCheck(filled({ status: 'sent' }), COND, [SAID], NOW).error && !!ctrCondCheck(null, COND, [SAID], NOW).error);
  check('an approval that ended is refused', !!ctrCondCheck(filled({ status: 'approved', until: '2026-01-01' }), COND, [SAID], NOW).error);
  check('the question: company, each line, keyboard characters only', ok.text.indexOf('ט.ס. מתכת') >= 0 && COND.every((c) => ok.text.indexOf(c) >= 0) && !BAD.test(ok.text) && /31\/01\/2027/.test(ok.text), ok.text);
  check('an approved request: "add to the approval"', /^להוסיף לאישור/.test(ctrCondAskText(filled({ status: 'approved', until: '2027-01-31' }), COND, NOW)));
  check('a waiting request: the whole approval question first (workers, files)', /עובדים חתמו/.test(ok.text) && ok.at === filled().at, ok.text);
  check('the ref', ctrCondRefOf('assistant | x | ref ctrcond:abcd1234 | t', null) === 'abcd1234' && ctrCondRefOf('', { ref: 'ctrcond:abcd1234' }) === 'abcd1234' && ctrCondRefOf('', { ref: 'ctra:cabc1234' }) === null);

  console.log('\n3. ctr_cond_ask: only the question goes out');
  put([filled()]);
  db.owner = [{ ts: new Date(NOW - 600e3).toISOString(), text: SAID }];
  let r = await call({ op: 'ctr_cond_ask', agent: 'routine-wa-assistant', why: 'מיכאל אישר עם תנאים', id: 'cmxvu0b2j184127', cond: COND });
  const pend = db.state[CTR_COND_ASK_KEY] && JSON.parse(db.state[CTR_COND_ASK_KEY].value);
  check('asked: the question sent with בצע / לא', r.ok === true && !!pend && pend.rid === 'cmxvu0b2j184127', r);
  check('nothing saved on the request yet', !ent('cmxvu0b2j184127').cond && ent('cmxvu0b2j184127').status === 'filled');
  const out = db.logs.filter((l) => l.payload && /^ctrcond:/.test(l.payload.ref || '')).pop();
  check('the logged question carries ref ctrcond:<k>', !!out && out.payload.ref === 'ctrcond:' + pend.k, db.logs.map((l) => l.payload && l.payload.ref));
  r = await call({ op: 'ctr_cond_ask', agent: 'routine-wa-assistant', why: 'x', id: 'cmxvu0b2j184127', cond: ['לנתק את החשמל'] });
  check('a line he did not say: refused', r.ok === false && /not in Michael/.test(r.error), r);
  r = await call({ op: 'ctr_cond_ask', agent: 'routine-wa-assistant', why: 'x', id: 'cmxvu0b2j184127', cond: COND, until: '2030-01-01' });
  check('an unknown field: refused', r.ok === false && /field not allowed/.test(r.error), r);
  db.owner = [{ ts: new Date(NOW - 600e3).toISOString(), text: SAID, forwarded: 'true' }];
  r = await call({ op: 'ctr_cond_ask', agent: 'routine-wa-assistant', why: 'x', id: 'cmxvu0b2j184127', cond: COND });
  check('a forwarded message is not his words', r.ok === false, r);

  console.log('\n4. his tap');
  check('a tap on that very question', JSON.stringify(fastRoute({ text: '1. בצע', choice: 1 }, 'assistant | x | ref ctrcond:' + pend.k + ' | 2026-12-20T12:00:00Z', null)) === JSON.stringify({ kind: 'ctr_cond', id: pend.k, yes: true }));
  check('a typed "בצע" that only follows it does nothing', (() => { const x = fastRoute({ text: 'בצע' }, '', { ref: 'ctrcond:' + pend.k, text: 'לאשר את הקבלן' }); return !x || x.kind !== 'ctr_cond'; })());
  let o = await fastCtrCond(ENV, { id: 'zzzz9999', yes: true }, pend, NOW, {});
  check('another question\'s tap: nothing saved', /כבר לא בתוקף/.test(o.text) && !ent('cmxvu0b2j184127').cond);
  o = await fastCtrCond(ENV, { id: pend.k, yes: true }, Object.assign({}, pend, { at: new Date(NOW - CTR_COND_ASK_MS - 1000).toISOString() }), NOW, {});
  check('a stale question: nothing saved', /כבר לא בתוקף/.test(o.text) && !ent('cmxvu0b2j184127').cond);
  check('the pending keeps the send it was asked on', pend.sat === filled().at);
  put([filled({ at: new Date(NOW - 60e3).toISOString() })]);
  o = await fastCtrCond(ENV, { id: pend.k, yes: true }, pend, NOW, {});
  check('refute (security review): sent again after the question = his old tap approves nothing', /כבר לא בתוקף/.test(o.text) && ent('cmxvu0b2j184127').status === 'filled' && !ent('cmxvu0b2j184127').cond, o);
  put([filled()]);
  o = await fastCtrCond(ENV, { id: pend.k, yes: false }, pend, NOW, {});
  check('"לא": nothing saved, still waiting', /לא נשמר/.test(o.text) && !ent('cmxvu0b2j184127').cond && ent('cmxvu0b2j184127').status === 'filled');
  o = await fastCtrCond(ENV, { id: pend.k, yes: true }, pend, NOW, {});
  const e1 = ent('cmxvu0b2j184127');
  check('"בצע": the conditions saved and the request approved', JSON.stringify(e1.cond) === JSON.stringify(COND) && e1.status === 'approved' && e1.until === '2027-01-31', e1);
  check('the answer says both, keyboard only', /התנאים נשמרו/.test(o.text) && /אושר/.test(o.text) && !BAD.test(o.text), o.text);
  check('the register has the contractor', db.ctr.length === 1);
  o = await fastCtrCond(ENV, { id: pend.k, yes: true }, Object.assign({}, pend, { lines: ['מטף בקרבת מקום', 'לסגור את השטח'] }), NOW, {});
  check('more on an approved one: added once, the old stay', JSON.stringify(ent('cmxvu0b2j184127').cond) === JSON.stringify(COND.concat(['לסגור את השטח'])), ent('cmxvu0b2j184127').cond);

  console.log('\n5. into the permit of every work of the contractor');
  const links = [ent('cmxvu0b2j184127')];
  const w = { who: 'ctr', con: 'ט.ס. מתכת בע"מ', ds: '2027-01-14' };
  check('a work of the contractor in the shutdown carries them', ctrCondFor(w, links).length === 4);
  check('another contractor does not', ctrCondFor({ who: 'ctr', con: 'אלקטרו', ds: '2027-01-14' }, links).length === 0);
  check('after the approval ends, not', ctrCondFor({ who: 'ctr', con: 'ט.ס. מתכת', ds: '2027-02-02' }, links).length === 0);
  check('a request not approved, not', ctrCondFor(w, [Object.assign({}, links[0], { status: 'filled' })]).length === 0);
  check('the plant\'s own workers, not', ctrCondFor({ who: 'emp', con: '', ds: '2027-01-14' }, links).length === 0);
  check('merge keeps the work\'s own and drops a repeat', JSON.stringify(condMerge(['לנתק קיטור', 'מטף בקרבת מקום.'], ['מטף בקרבת מקום', 'צופה אש'])) === JSON.stringify(['לנתק קיטור', 'מטף בקרבת מקום.', 'צופה אש']));
  const st = parseSafety('עבודות חמות: \n' + COND_MARK + 'מטף בקרבת מקום');
  st.cond = condMerge(st.cond, ctrCondFor(w, links));
  const back = parseSafety(buildSafety(st));
  check('written as one COND_MARK line and read back whole', back.cond.length === 4 && buildSafety(st).split('\n').filter((l) => l.indexOf(COND_MARK) === 0).length === 1, back.cond);
  const HOT = CATS.find((c) => c.k === 'hot');
  const cb = condBuild({ cats: ['hot'], st: back, who: 'ctr', con: 'ט.ס. מתכת', wkr: 'א', ds: '2027-01-14' }, { cond: ['לנתק את הקיטור'] });
  check('Michael\'s condition on the work later (works_cond_ask) adds, the contractor\'s stay', !cb.error && cb.st.cond.length === 5 && cb.st.cond.indexOf('לנתק את הקיטור') >= 0, cb.error || cb.st.cond);

  console.log(`\nctr-cond-test.mjs          ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH', e && e.stack); process.exit(1); });

// New-incident alert (13/12/2026, Michael in the questionnaire: "do it: an alert for a new incident only").
// A new row in inc = one WhatsApp, once. First run marks only. Text: type, place, date DD/MM/YYYY, severity; never d, never a name.
import { incArriveNew, incArriveMark, incArriveText, incArrivalStep, INC_ARRIVE_KEY, INC_ARRIVE_KEEP } from './_build/_incarrive.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const NOW = Date.parse('2026-12-13T10:00:00Z');
const row = (id, ago, x) => Object.assign({ id, dt: '2026-12-13T06:50:00+00:00', ty: 'תאונה עם פציעה', sv: 'חמור', l: 'מחלקת אריזה', d: 'דני כהן נפצע ביד, ת"ז 123456789', created_at: new Date(NOW - ago).toISOString() }, x || {});

console.log('\n1. pure');
const a = incArriveNew(undefined, [row('a', 1000), row('b', 2000)], NOW);
check('first run (no key): marks everything, sends nothing', a.first && a.fresh.length === 0 && a.ids.length === 2);
const seen = incArriveMark(undefined, ['a', 'b']);
const b = incArriveNew(seen, [row('c', 60000), row('a', 1000), row('b', 2000)], NOW);
check('only the unseen row is fresh', !b.first && b.fresh.length === 1 && b.fresh[0].id === 'c');
const c = incArriveNew(seen, [row('old', 3 * 86400000)], NOW);
check('a row older than a day is marked seen without a message', c.fresh.length === 0 && c.ids[0] === 'old');
check('seen list is capped', JSON.parse(incArriveMark(undefined, Array.from({ length: INC_ARRIVE_KEEP + 30 }, (_, i) => 'x' + i))).ids.length === INC_ARRIVE_KEEP);
const t = incArriveText([row('c', 1)]);
check('text has type, place, DD/MM/YYYY and severity', /תאונה עם פציעה/.test(t) && /מחלקת אריזה/.test(t) && /13\/12\/2026/.test(t) && /חמור/.test(t), t);
check('text has no description and no name', !/דני|כהן|נפצע|123456789/.test(t), t);
check('several rows: first 3 and "more"', /ועוד 2/.test(incArriveText([1, 2, 3, 4, 5].map((i) => row('r' + i, i)))));
check('no rows = no text', incArriveText([]) === null);
// 15/12/2026 (retro 14/12): a key that is there but broken or wiped is not "no key"; the next accident must not be marked seen in silence
for (const [label, raw] of [['broken JSON', 'x{'], ['wiped to {}', '{}'], ['ids not a list', '{"ids":"a"}']]) {
  const k = incArriveNew(raw, [row('new', 60000), row('old', 3 * 86400000)], NOW);
  check('a key that is ' + label + ': not the first run, the row of the last day is alerted, the old one is marked silently, corrupt:true', !k.first && k.corrupt === true && k.fresh.length === 1 && k.fresh[0].id === 'new' && k.ids.length === 2, k);
}
check('no key, null, undefined or empty string = the first run (nothing sent)', [undefined, null, '', '  '].every((r) => incArriveNew(r, [row('a', 1000)], NOW).first === true));
check('a good key is not corrupt', incArriveNew(seen, [row('c', 60000)], NOW).corrupt === false);

console.log('\n2. the step, with fetch mocked');
const w = { st: new Map(), rows: [], sent: [], sendOk: true };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/inc')) return json(w.rows);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = w.st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const body = JSON.parse((init && init.body) || '[]'); const rec = Array.isArray(body) ? body[0] : body;
    if (m === 'POST') { if (w.st.has(rec.key)) return json([]); w.st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    if (m === 'PATCH') { const cur = w.st.get(key); const at = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(u) || [])[1] || ''); if (!cur || (at && at !== cur.at)) return json([]); cur.value = rec.value; cur.at = rec.updated_at; return json([rec]); }
  }
  return json([]);
};
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
const deps = { ownerWa: async () => '972500000000', ownerWindowOpen: async () => true, sendToOwner: async (e, to, text, o) => { w.sent.push({ text, o }); return w.sendOk ? { ok: true } : { ok: false, error: 'meta' }; } };
w.rows = [];
let r0 = await incArrivalStep(ENV, NOW, deps);
check('empty table on first run still creates the key (so the first incident is sent, not marked silently)', r0 && r0.sent === false && w.st.has(INC_ARRIVE_KEY) && w.sent.length === 0, r0);
w.st.delete(INC_ARRIVE_KEY);
w.rows = [row('a', 5000), row('b', 9000)];
let r = await incArrivalStep(ENV, NOW, deps);
check('first run: marked, nothing sent', r && r.sent === false && w.sent.length === 0 && w.st.has(INC_ARRIVE_KEY), r);
r = await incArrivalStep(ENV, NOW, deps);
check('nothing new = no work', r === null && w.sent.length === 0);
w.rows = [row('n1', 1000), ...w.rows];
w.sendOk = false;
r = await incArrivalStep(ENV, NOW, deps);
check('a failed send is not marked: tried again', r.sent === false && w.sent.length === 1 && !JSON.parse(w.st.get(INC_ARRIVE_KEY).value).ids.includes('n1'), r);
w.sendOk = true;
r = await incArrivalStep(ENV, NOW, deps);
check('then one message goes out, kind incident (urgent on a weekend)', r.sent === true && w.sent.length === 2 && w.sent[1].o.kind === 'incident', w.sent.map((x) => x.o));
r = await incArrivalStep(ENV, NOW, deps);
check('once per incident: the next tick sends nothing', r === null && w.sent.length === 2);
check('the message holds no description and no name', !/דני|נפצע|123456789/.test(w.sent[1].text), w.sent[1].text);

console.log('\n2b. security review 13/12/2026');
w.rows = [row('p1', 1000, { l: 'ליד https://evil.example/x \u202e מחלקה' }), ...w.rows];
const before = w.sent.length;
const [x1, x2] = await Promise.all([incArrivalStep(ENV, NOW, deps), incArrivalStep(ENV, NOW, deps)]);
check('two ticks at once send one message', w.sent.length === before + 1, [x1, x2]);
const tx = w.sent[w.sent.length - 1].text;
check('a link and hidden direction characters are cleaned out', !/https?:|evil\.example|\u202e/.test(tx) && /\[link\]/.test(tx), tx);
w.rows = [row('p2', 500), ...w.rows]; w.sendOk = false;
await incArrivalStep(ENV, NOW, deps);
check('a failed send gives the ids back (tried again)', !JSON.parse(w.st.get(INC_ARRIVE_KEY).value).ids.includes('p2'));
w.sendOk = true; await incArrivalStep(ENV, NOW, deps);
check('and then it goes out once', w.sent.filter((x) => /חמור/.test(x.text)).length >= 3 && JSON.parse(w.st.get(INC_ARRIVE_KEY).value).ids.includes('p2'));

console.log('\n2c. pairs: the cleaning regexes on 3 lines that must change and 3 that must not');
const txt = (l) => incArriveText([row('z', 1, { l })]);
const must = ['ליד http://a.co/x', 'https://b.org מחלקה', 'מחלקה\u202eאריזה'];
const mustNot = ['מחלקת אריזה', 'אזור המסוע, קומה 2', 'מחסן חומרי גלם (צפון)'];
check('3 lines with a link or a hidden direction character are cleaned', must.every((l) => txt(l) !== null && !/https?:|\u202e/.test(txt(l))), must.map(txt));
check('3 plain lines come out unchanged', mustNot.every((l) => txt(l).indexOf(l) >= 0), mustNot.map(txt));

console.log('\n3. wiring');
const wm = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
check('watch part 2 runs incArrivalStep', /inPart\(part, 2\) \? incArrivalStep\(env, now\.getTime\(\)\)/.test(wm));
check('incident is a NOW kind (weekend quiet does not hold it)', /OWNER_NOW_KINDS = \[[^\]]*'incident'/.test(fs.readFileSync(new URL('../../functions/_wa.js', import.meta.url), 'utf8')));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

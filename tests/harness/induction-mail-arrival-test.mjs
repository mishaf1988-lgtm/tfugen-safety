// Induction mail arrival check (09/12/2026, Michael in the questionnaire: "do it: an automatic check after 10 minutes").
// An induction mail got 202 from Graph and never reached the inbox. fileInduction queues each sent mail; the watch looks
// for it 10 minutes later (Graph search, or flow 13's marker file), and an unfound one raises one WhatsApp: name + link only.
import { indArriveAdd, indArriveDue, indArriveText, indArriveMarkerHit, indArrivalStep, IND_ARRIVE_KEY, IND_ARRIVE_DIR, IND_ARRIVE_MAX, IND_ARRIVE_PER_TICK } from './_build/_indarrive.mjs';
import { fileInduction } from './_build/talk.mjs';
import { watch } from './_build/wa-morning.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const SUBJ = 'טופס קליטת עובד חדש חתום: דני חדש, 09/12/2026';
const T0 = Date.parse('2026-12-09T04:48:55Z');
const ent = (id, at, extra) => Object.assign({ id, subject: SUBJ + id, at: new Date(at).toISOString(), name: 'עובד ' + id, url: 'https://od/' + id }, extra || {});

// a fake world: server_state, Graph mail search, the marker folder
const w = { st: new Map(), mailStatus: 403, mailHits: [], dirStatus: 404, markers: [], alerts: [], alertOk: true, graph: [] };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = w.st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const body = JSON.parse((init && init.body) || '[]'); const rec = Array.isArray(body) ? body[0] : body;
    if (m === 'POST') { if (w.st.has(rec.key)) return json([]); w.st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    if (m === 'PATCH') { const cur = w.st.get(key); if (!cur) return json([]); cur.value = rec.value; cur.at = rec.updated_at; return json([rec]); }
  }
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) return new Response(null, { status: 204 });
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (u.startsWith(SB + '/rest/v1/')) return json([]);
  if (u.includes('graph.microsoft.com')) {
    w.graph.push(decodeURIComponent(u));
    if (/\/me\/messages\?/.test(u)) {
      if (w.mailStatus !== 200) return json({ error: { code: 'ErrorAccessDenied' } }, w.mailStatus);
      const f = decodeURIComponent(u);
      return json({ value: w.mailHits.filter((s) => f.includes("subject eq '" + s.replace(/'/g, "''") + "'")).map(() => ({ id: 'm' })) });
    }
    const dirSeg = IND_ARRIVE_DIR.split('/').map(encodeURIComponent).join('/');
    if (u.includes(dirSeg + ':/children')) return w.dirStatus === 200 ? json({ value: w.markers.map((x) => ({ name: x.name, createdDateTime: x.at, file: {} })) }) : json({ error: 'nf' }, w.dirStatus);
    if (u.includes(dirSeg + '/') && /:\/content/.test(u)) { const nm = decodeURIComponent(u.split(dirSeg + '/')[1].split(':/content')[0]); const x = w.markers.find((y) => y.name === nm); return x && x.text !== null ? new Response(x.text, { status: 200 }) : json({}, 404); }
    if (/\/sendMail$/.test(u)) return new Response(null, { status: 202 });
    if (m === 'PUT') return json({ webUrl: 'https://od/filed', size: 10 });
    if (m === 'POST' && /\/content$/.test(u)) return json({ error: 'pdf' }, 500);
    return json({ error: 'no' }, 404);
  }
  if (u.includes('graph.facebook.com') || u.includes('notification_prefs')) return json([]);
  return json({ error: 'unexpected ' + u }, 599);
};
const deps = { accessToken: async () => ({ token: 'tok', email: 'me@x.co' }), alert: async (env, text, ref, now, opts) => { w.alerts.push({ text, ref, opts }); return w.alertOk ? { ok: true } : { ok: false }; } };
const put = (list) => w.st.set(IND_ARRIVE_KEY, { value: JSON.stringify(list), at: new Date().toISOString() });
const list = () => JSON.parse((w.st.get(IND_ARRIVE_KEY) || { value: '[]' }).value);
const reset = () => { w.st.clear(); w.mailStatus = 403; w.mailHits = []; w.dirStatus = 404; w.markers = []; w.alerts = []; w.alertOk = true; w.graph = []; };

(async () => {
  console.log('\n1. pure parts');
  let raw = indArriveAdd(null, ent('a', T0), T0);
  raw = indArriveAdd(raw, ent('a', T0 + 1000), T0 + 1000);
  check('the same form again replaces its entry', JSON.parse(raw).length === 1 && JSON.parse(raw)[0].at === new Date(T0 + 1000).toISOString());
  raw = indArriveAdd(JSON.stringify([ent('old', T0 - 2 * 86400000)]), ent('b', T0), T0);
  check('an entry older than a day is dropped on add', JSON.parse(raw).map((x) => x.id).join() === 'b');
  let big = null; for (let i = 0; i < IND_ARRIVE_MAX + 5; i++) big = indArriveAdd(big, ent('n' + i, T0 + i), T0 + i);
  check('the list holds at most ' + IND_ARRIVE_MAX + ', the newest', JSON.parse(big).length === IND_ARRIVE_MAX && JSON.parse(big)[0].id === 'n5');
  check('a broken list is read as empty', indArriveAdd('{x', ent('c', T0), T0) && JSON.parse(indArriveAdd('{x', ent('c', T0), T0)).length === 1);
  const d1 = indArriveDue(JSON.stringify([ent('young', T0 + 9 * 60000), ent('due', T0), ent('stale', T0 - 86400000)]), T0 + 10 * 60000);
  check('9 minutes old: not yet; 10: due; a day: stale', d1.due.map((x) => x.id).join() === 'due' && d1.stale.join() === 'stale');
  const many = []; for (let i = 0; i < 6; i++) many.push(ent('m' + i, T0 - i * 60000));
  // 25/12/2026: more waiting than a tick checks = the ticks take them in turn (before: the same three oldest on every tick)
  const turns = [0, 1].map((k) => indArriveDue(JSON.stringify(many), T0 + 3600000 + k * 300000).due.map((x) => x.id));
  check('at most ' + IND_ARRIVE_PER_TICK + ' a tick, and two ticks in a row cover all six', turns.every((t) => t.length === IND_ARRIVE_PER_TICK) && turns[0].concat(turns[1]).sort().join() === 'm0,m1,m2,m3,m4,m5', turns);
  check('three or fewer waiting: the oldest first, the same on every tick', [0, 1, 2].every((k) => indArriveDue(JSON.stringify(many.slice(0, 3)), T0 + 3600000 + k * 300000).due.map((x) => x.id).join() === 'm2,m1,m0'));
  const tx = indArriveText([ent('a', T0, { name: 'דני—חדש', id_no: '123456789', phone: '0501234567' })]);
  check('the text: the name and the link', tx.includes('https://od/a') && tx.includes('דני'));
  check('the text: no ID number and no phone, even when the entry holds them', !/123456789|0501234567/.test(tx));
  check('the text: keyboard characters only', !/[—–־«»“”→·…]/.test(tx));
  check('no missing mail: no text', indArriveText([]) === null);
  check('a marker matches only the exact subject', indArriveMarkerHit(' ' + SUBJ + '\n', { subject: SUBJ }) && !indArriveMarkerHit(SUBJ + ' x', { subject: SUBJ }));

  console.log('\n2. fileInduction queues the mail it sent');
  reset();
  const row = { id: 'ind-0802', emp_name: 'דני חדש', id_no: '123456789', phone: '0501234567', dept: 'ייצור' };
  const out = await fileInduction(ENV, { id: 't1', kind: 'induction', title: 'קליטה' }, row, new Uint8Array([137, 80, 78, 71]), 'he', T0, [], [], 0, 0);
  const q = list();
  check('mailed, and one entry queued', out.mailed && q.length === 1 && q[0].id === 'ind-0802', { out, q });
  check('the entry has the exact subject sent', q[0] && q[0].subject.startsWith('טופס קליטת עובד חדש חתום: דני חדש, '));
  check('the entry holds no ID number or phone', !/123456789|0501234567/.test(JSON.stringify(q)));
  check('the entry has the filed link', q[0] && q[0].url === 'https://od/filed');

  console.log('\n3. the watch step');
  reset();
  check('an empty list: nothing, no Graph call', (await indArrivalStep(ENV, T0, deps)) === null && w.graph.length === 0);
  put([ent('a', T0)]);
  check('5 minutes old: nothing yet', (await indArrivalStep(ENV, T0 + 5 * 60000, deps)) === null && w.graph.length === 0);
  // no Mail.Read and no flow yet: unknown, no alert, kept
  let r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('no Mail.Read and no marker folder: unknown, no alert, kept', r.unknown === 1 && !w.alerts.length && list().length === 1, r);
  r = await indArrivalStep(ENV, T0 + 86400000 + 1, deps);
  check('a day old with no answer: one alert that the check never ran, then dropped', r.stale === 1 && w.alerts.length === 1 && w.alerts[0].opts.key === 'induction_mail_arrival_stale_alert' && /^induction-mail-stale /.test(w.alerts[0].ref) && list().length === 0, r);
  // Mail.Read: found
  reset(); w.mailStatus = 200; w.mailHits = [SUBJ + 'a']; put([ent('a', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('found in the inbox: dropped, no alert', r.found === 1 && r.how === 'mail' && !w.alerts.length && list().length === 0, r);
  check('the search is by the exact subject and after the send', w.graph.some((g) => g.includes("subject eq '" + SUBJ + "a'") && g.includes('receivedDateTime ge 2026-12-09T04:47:55')));
  // Mail.Read: not found
  reset(); w.mailStatus = 200; put([ent('a', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('not in the inbox: one alert, kind fault through equipAlert opts, then dropped', r.missing === 1 && w.alerts.length === 1 && w.alerts[0].opts.key === 'induction_mail_arrival_alert' && list().length === 0, r);
  check('the alert has the name and the link', w.alerts[0] && w.alerts[0].text.includes('עובד a') && w.alerts[0].text.includes('https://od/a'));
  // the alert did not go out: kept for the next tick
  reset(); w.mailStatus = 200; w.alertOk = false; put([ent('a', T0)]);
  await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('an alert that did not go out (hour window, no number): the entry stays', list().length === 1);
  // a quote in the name is escaped for OData
  reset(); w.mailStatus = 200; put([ent("ג'ורג'", T0)]); w.mailHits = [SUBJ + "ג'ורג'"];
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check("a name with ' is escaped in the filter and found", r.found === 1, r);
  // flow 13 markers (no Mail.Read)
  reset(); w.dirStatus = 200; w.markers = [{ name: '2026-12-09 0449 - x.txt', at: '2026-12-09T04:49:10Z', text: SUBJ + 'a' }]; put([ent('a', T0), ent('b', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('flow marker: a found, b missing, one alert for b only', r.found === 1 && r.missing === 1 && r.how === 'flow' && w.alerts.length === 1 && w.alerts[0].text.includes('עובד b') && !w.alerts[0].text.includes('עובד a'), r);
  reset(); w.dirStatus = 200; w.markers = [{ name: 'old.txt', at: '2026-12-08T04:49:10Z', text: SUBJ + 'a' }]; put([ent('a', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('the marker list is asked newest first (markers are never removed; past 100 files)', w.graph.some((g) => g.includes('orderby=lastModifiedDateTime desc')));
  check('a marker from before the send does not count', r.missing === 1, r);
  // the list changed between the read and the write: a new entry is kept
  reset(); w.mailStatus = 200; w.mailHits = [SUBJ + 'a']; put([ent('a', T0)]);
  const f0 = globalThis.fetch; let once = true;
  globalThis.fetch = async (url, init) => { if (once && /graph.microsoft.com\/v1.0\/me\/messages/.test(String(url))) { once = false; const v = list(); v.push(ent('new', T0 + 10 * 60000)); w.st.set(IND_ARRIVE_KEY, { value: JSON.stringify(v), at: new Date(Date.now() + 5).toISOString() }); } return f0(url, init); };
  await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  globalThis.fetch = f0;
  check('a form queued during the check is not lost', list().map((x) => x.id).join() === 'new');

  // deep review 09/12/2026: 8 forms signed 15 seconds apart (a group at the end of an induction), every mail arrived,
  // one marker 5 seconds after each. The old code read only the 5 oldest markers since the oldest due form: two false alerts.
  reset(); w.dirStatus = 200;
  const grp = []; for (let i = 1; i <= 8; i++) { grp.push(ent('g' + i, T0 + i * 15000)); w.markers.push({ name: 'm' + i + '.txt', at: new Date(T0 + i * 15000 + 5000).toISOString(), text: SUBJ + 'g' + i }); }
  put(grp);
  let tot = { found: 0, missing: 0 };
  for (const mi of [12, 17, 22]) { r = await indArrivalStep(ENV, T0 + mi * 60000, deps); if (r) { tot.found += r.found; tot.missing += r.missing; } }
  check('8 forms in two minutes, all arrived: all 8 found, no alert, list empty', tot.found === 8 && tot.missing === 0 && !w.alerts.length && list().length === 0, tot);
  // 6 forms in the same minute, one mail really lost: only that one is reported
  reset(); w.dirStatus = 200;
  const six = []; for (let i = 1; i <= 6; i++) { six.push(ent('s' + i, T0 + i * 5000)); if (i !== 6) w.markers.push({ name: 's' + i + '.txt', at: new Date(T0 + i * 5000 + 3000).toISOString(), text: SUBJ + 's' + i }); }
  put(six);
  tot = { found: 0, missing: 0 };
  for (const mi of [11, 16]) { r = await indArrivalStep(ENV, T0 + mi * 60000, deps); if (r) { tot.found += r.found; tot.missing += r.missing; } }
  check('6 forms in one minute, the 6th lost: 5 found, one alert for the 6th only', tot.found === 5 && tot.missing === 1 && w.alerts.length === 1 && w.alerts[0].text.includes('עובד s6') && !w.alerts[0].text.includes('עובד s5'), tot);
  // a marker that could not be read: unknown, not missing
  reset(); w.dirStatus = 200; w.markers = [{ name: 'gone.txt', at: new Date(T0 + 5000).toISOString(), text: null }]; put([ent('a', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('a marker that did not open: unknown, no alert, kept', r.unknown === 1 && r.missing === 0 && !w.alerts.length && list().length === 1, r);
  // a full page of markers, all inside the window: the one for this form may be beyond it, so unknown
  reset(); w.dirStatus = 200; for (let i = 0; i < 100; i++) w.markers.push({ name: 'f' + i + '.txt', at: new Date(T0 + 1000 + i).toISOString(), text: 'other ' + i }); put([ent('a', T0)]);
  r = await indArrivalStep(ENV, T0 + 11 * 60000, deps);
  check('a full page inside the window and no match: unknown, no alert', r.unknown === 1 && r.missing === 0 && !w.alerts.length, r);
  check('each marker file is read at most once per tick', w.graph.filter((g) => g.includes(':/content')).length <= 30, w.graph.filter((g) => g.includes(':/content')).length);

  console.log('\n4. wired');
  const wm = fs.readFileSync('../../functions/api/wa-morning.js', 'utf8');
  check('the watch calls the step in part 2', /inPart\(part, 2\) \? inductionArrivalStep\(env, now\.getTime\(\)\)/.test(wm));
  const tk = fs.readFileSync('../../functions/api/talk.js', 'utf8');
  check('the step alerts through equipAlert (kind fault, weekend held)', /indArrivalStep\(env, nowMs, Object\.assign\(\{ alert: equipAlert \}/.test(tk));
  check('fileInduction queues only after sendMailTo returned', /out\.mailed = true;[\s\S]{0,300}indArriveQueue\(env/.test(tk));
  check('the subject queued is the subject sent', /await sendMailTo\(od\.token, to, \[\], subj, mail/.test(tk));
  const rd = fs.readFileSync('../../functions/api/routine-db.js', 'utf8');
  check('the marker folder is an automation folder (agents cannot write markers there)', rd.includes("'_\\u05d4\\u05d2\\u05e2\\u05ea \\u05de\\u05d9\\u05d9\\u05dc\\u05d9\\u05dd'"));
  reset(); put([ent('a', T0)]);
  const wr = await watch(ENV, new Date(T0 + 11 * 60000), 2).catch((e) => ({ err: String(e) }));
  check('the watch part 2 runs without throwing', wr && !wr.err, wr);

  console.log('\n9. three forms with no answer do not hold up a fourth (25/12/2026, run)');
  { reset(); w.dirStatus = 200;
    // forms 1-3 left five hours ago; a marker written after them cannot be read, so they stay unknown. Form 4 left an hour ago and its mail never came.
    const now = T0 + 5 * 3600000;
    put([ent('f1', T0), ent('f2', T0 + 60000), ent('f3', T0 + 120000), ent('f4', T0 + 4 * 3600000)]);
    w.markers = [{ name: 'locked.txt', at: new Date(T0 + 3600000).toISOString(), text: null }];
    let last = null; for (let k = 0; k < 4; k++) last = await indArrivalStep(ENV, now + k * 300000, deps);
    check('within four ticks the fourth form is checked and Michael is told its mail is missing', w.alerts.length === 1 && /f4/.test(w.alerts[0].ref) && !/f1|f2|f3/.test(w.alerts[0].ref), w.alerts.map((a) => a.ref));
    check('the three with no answer stay in the list, the fourth left it', list().map((x) => x.id).join() === 'f1,f2,f3', list().map((x) => x.id)); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

// Form 08.01, two signers at the same moment, and a note nobody handled for three days (24/12/2026).
// 1. The slower job's "is there a newer signer" check passed, the faster job filed the fuller form under the same name,
//    and the slower one then moved it to the to-delete folder and put its own, with a signer missing.
// 2. A signer's note replaced the claimed one while the WhatsApp was being sent; the message failed, and the names in it
//    were never told, because the new note already said "told up to" them.
// 3. A note unsent for three days left the query with no word to anyone.
// OneDrive in memory with file ids: a move is by id, as Graph does it.
import { fileDigital0801, digital0801MailStep, f0801Untold, f0801LateText, F0801_TRASH, F0801_SRC, F0801_MAIL_QUIET_MS, F0801_MAIL_WINDOW_MS } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', GR = 'https://graph.' + 'microsoft.com/v1.0/me/', ROOT = GR + 'drive/root:/';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 'm', WEEKEND_QUIET: 'off' };
const T = { id: 'a1', d: '2026-12-01', title: 'מלגזה', body: 'x', s: 'פורסמה', trainer_signed_at: '2026-12-01T07:00:00Z', kind: 'annual', video_url: SB + '/storage/v1/object/public/incidents-photos/talkvid-1.mp4' };
const KEY = 'talk_0801_mail_a1';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
let talk, reads, drive, st, wa, mails, ids, hook, readsFail, waFail;
const reset = () => { talk = { ...T }; reads = []; drive = new Map(); st = new Map(); wa = []; mails = []; ids = 0; hook = null; readsFail = false; waFail = false; st.set('wa_owner_in_at', { value: new Date().toISOString(), at: new Date().toISOString() }); };
const at = (p) => [...drive.entries()].find(([, f]) => f.path === p);
const nameOf = (p) => p.split('/').pop();
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (hook) { const h = hook; await h(u, m); }
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json(talk ? [talk] : []);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) return readsFail ? json({}, 500) : json(reads);
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET' && /key=like\./.test(u)) {
      const lt = Date.parse(decodeURIComponent(/updated_at=lt\.([^&]+)/.exec(u)[1])), gt = Date.parse(decodeURIComponent((/updated_at=gt\.([^&]+)/.exec(u) || [])[1] || '1970-01-01'));
      return json([...st.entries()].filter(([k, v]) => k.startsWith('talk_0801_mail_') && Date.parse(v.at) < lt && Date.parse(v.at) > gt && !/"sent"/.test(v.value)).sort((a, b) => Date.parse(a[1].at) - Date.parse(b[1].at)).slice(0, +((/limit=(\d+)/.exec(u) || [])[1] || 1000)).map(([k, v]) => ({ key: k, value: v.value, updated_at: v.at })));
    }
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const b = JSON.parse(init.body), rec = Array.isArray(b) ? b[0] : b;
    if (m === 'POST') { if (st.has(rec.key)) return json([]); st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    const cur = st.get(key), want = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (!cur || (want && cur.at !== want)) return json([]);
    cur.value = rec.value; cur.at = rec.updated_at; return json([rec]);
  }
  if (u.includes('notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
  if (u.startsWith(SB + '/rest/v1/')) return json([]);
  if (u.includes('graph.facebook.com')) { if (waFail) return json({ error: { message: 'down' } }, 500); const b = JSON.parse(init.body); wa.push(b.text ? b.text.body : init.body); return json({ messages: [{ id: 'wamid.1' }] }); }
  if (u.startsWith(GR + 'sendMail')) { mails.push(1); return new Response(null, { status: 202 }); }
  if (u.startsWith(GR + 'drive/items/') && m === 'PATCH') {
    const f = drive.get(u.split('items/')[1].split('?')[0]), b = JSON.parse(init.body); if (!f) return json({}, 404);
    f.path = F0801_TRASH + '/' + b.name + ' #' + (++ids); return json({ name: b.name });
  }
  if (u.startsWith(ROOT)) {
    const [raw, q] = decodeURIComponent(u.slice(ROOT.length)).split('?'), p = raw.replace(/:?\/content$/, '').replace(/:$/, '');
    if (m === 'PUT') {
      if (/fail/.test(q || '') && at(p)) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      let to = p; if (/rename/.test(q || '')) for (let i = 1; at(to); i++) to = p.replace(/(\.\w+)$/, ' ' + i + '$1');
      const old = at(to), id = old ? old[0] : 'f' + (++ids);
      drive.set(id, { path: to, body: new TextDecoder().decode(init.body) }); return json({ webUrl: 'https://od/' + id, name: nameOf(to), size: 1 });
    }
    if (/select=id,file/.test(q || '')) { const f = at(p); return f ? json({ id: f[0], file: {} }) : json({}, 404); }
    if (/select=id,folder/.test(q || '')) return json({ id: 'trash', folder: {} });
  }
  return json({ error: 'no' }, 404);
};
const sign = (n) => reads.push({ id: 'r-' + n, emp_name: 'signer-' + n, sig_url: null, read_at: new Date(Date.now() + reads.length).toISOString() });
const defer = () => fileDigital0801(ENV, 'a1', undefined, { defer: true });
const folder = () => [...drive.values()].filter((f) => !f.path.startsWith(F0801_SRC) && !f.path.startsWith(F0801_TRASH));
const has = (f, ...names) => !!f && names.every((n) => f.body.includes('signer-' + n));
const note = () => JSON.parse(st.get(KEY).value);
// Stops the first call that fits, runs `mid` to its end, and lets the call go on.
const during = (fits, mid) => { let on = true; hook = async (u, m) => { if (on && fits(decodeURIComponent(u), m)) { on = false; await mid(); } }; return () => { hook = null; return !on; }; };
const folderPut = (u, m) => m === 'PUT' && !u.includes(F0801_SRC);

console.log('\n1. two signers together: the filed form holds everyone');
reset(); sign('one');
let done = during(folderPut, async () => { sign('two'); await defer(); });
let a = await defer();
check('the faster signer filed while the slower one was on the way', done());
check('one form in the folder, with both signers', folder().length === 1 && has(folder()[0], 'one', 'two'), folder().map((f) => [f.path, has(f, 'two')]));
check('the slower job stopped as "newer signature", the note says 2', a.skipped === true && note().n === 2, [a, note()]);

reset(); sign('one'); await defer(); sign('two');
done = during((u, m) => m === 'PATCH' && u.includes('/items/'), async () => { sign('three'); await defer(); });
a = await defer();
check('a third signer files right between the check and the move', done());
check('the form with all three stays in the folder', folder().length === 1 && has(folder()[0], 'one', 'two', 'three'), folder().map((f) => [f.path, has(f, 'three')]));
check('the note says 3', note().n === 3, note());

reset(); sign('one'); await defer(); sign('two');
done = during((u) => /select=id,file/.test(u), async () => { readsFail = true; });
a = await defer(); done(); readsFail = false;
check('the signers cannot be read before the move: the filed form is not moved, both stay', folder().length === 2 && !!a.prevErr && a.name !== undefined && has(folder().find((f) => nameOf(f.path) === a.name), 'one', 'two'), [a, folder().map((f) => f.path)]);

reset(); sign('one'); await defer(); sign('two'); a = await defer();
check('one after the other: the fuller form takes the name, the older one is in the to-delete folder', folder().length === 1 && has(folder()[0], 'one', 'two') && !!a.prev && [...drive.values()].filter((f) => f.path.startsWith(F0801_TRASH)).length === 1, a);

console.log('\n2. a signer while the message is sent, and the message fails');
const age = (ms) => { st.get(KEY).at = new Date(Date.now() - ms).toISOString(); };
reset(); sign('one'); await defer(); age(F0801_MAIL_QUIET_MS + 60000); waFail = true;
await new Promise((r) => setTimeout(r, 5));
done = during((u) => u.includes('graph.facebook.com'), async () => { sign('two'); await defer(); });
let s = await digital0801MailStep(ENV);
check('the message failed after the second signer filed', done() && s && s.told === false && note().n === 2 && !note().sent, [s, note()]);
waFail = false; age(F0801_MAIL_QUIET_MS + 60000);
s = await digital0801MailStep(ENV);
check('the next message names both signers', s && s.told && wa.length === 1 && /signer-one, signer-two/.test(wa[0]), wa);
check('untold: only a note that took the claimed time; it goes back to the time told before', JSON.parse(f0801Untold('{"n":2,"toldAt":"B"}', '{"toldAt":"B"}', 'A')).toldAt === 'A' && !('toldAt' in JSON.parse(f0801Untold('{"n":2,"toldAt":"B"}', '{"toldAt":"B"}', undefined)))
  && f0801Untold('{"n":2,"toldAt":"C"}', '{"toldAt":"B"}', 'A') === null && f0801Untold('{x', '{"toldAt":"B"}', 'A') === null && f0801Untold(undefined, '{"toldAt":"B"}', 'A') === null);

console.log('\n3. a note nobody handled for three days');
for (const kind of ['annual', 'field']) {
  reset(); talk.kind = kind; sign('one'); await defer(); age(F0801_MAIL_WINDOW_MS + 60000);
  waFail = true; s = await digital0801MailStep(ENV);
  check(kind + ': the alert did not go out: the note stays for the next tick', s === null && !note().sent && !wa.length, [s, note()]);
  waFail = false; s = await digital0801MailStep(ENV);
  check(kind + ': one WhatsApp says it, no mail', s && s.late && wa.length === 1 && wa[0] === f0801LateText(talk, note()) && !mails.length, [s, wa]);
  check(kind + ': and only once', note().late === true && (await digital0801MailStep(ENV)) === null && wa.length === 1);
}
check('the words: the training, what did not go out, how many signed', /מלגזה/.test(wa[0]) && /המייל עם הטופס לא יצא כבר 3 ימים/.test(wa[0]) && /חתמו: 1/.test(wa[0]) && /ההודעה על מי שחתם/.test(f0801LateText(T, { n: 1 })), wa);
reset(); sign('one'); await defer(); age(F0801_MAIL_WINDOW_MS + 60000); talk.closed_at = '2026-12-24T08:00:00Z';
s = await digital0801MailStep(ENV);
check('a training already closed (its form was mailed at the close): marked done, no alert', s && s.skip === 'closed' && note().sent && !wa.length, [s, wa]);
reset(); sign('one'); await defer(); age(F0801_MAIL_QUIET_MS + 60000);
st.set('talk_0801_mail_old', { value: JSON.stringify({ id: 'old', folder: 'f', name: 'n', n: 1 }), at: new Date(Date.now() - F0801_MAIL_WINDOW_MS - 60000).toISOString() });
ENV.META_PHONE_NUMBER_ID = ''; s = await digital0801MailStep(ENV); ENV.META_PHONE_NUMBER_ID = '1';
check('an old note that cannot be told does not block a fresh one', s && s.id === 'a1', s);

console.log('\n4. twenty old notes do not hide a new one (24/12/2026)');
reset(); sign('one'); await defer(); age(F0801_MAIL_QUIET_MS + 60000);
for (let i = 0; i < 20; i++) st.set('talk_0801_mail_old' + i, { value: JSON.stringify({ id: 'old' + i, folder: 'f', name: 'n', n: 1 }), at: new Date(Date.now() - F0801_MAIL_WINDOW_MS - 60000 - i).toISOString() });
s = await digital0801MailStep(ENV);
check('the new note goes out on this tick', s && s.id === 'a1' && s.told && !!note().sent, [s, note()]);
s = await digital0801MailStep(ENV);
check('and the old ones are still handled, one a tick', s && s.late && /^old/.test(s.id), s);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

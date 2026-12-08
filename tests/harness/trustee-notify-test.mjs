// Unit test of the REAL trustee-notify function with fetch mocked: the DB
// lookups, the atomic claim, template fallback, recipients from prefs, test mode.
import { onRequest } from './_build/trustee-notify.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
function world(opts) {
  const calls = [];
  const st = { row: opts.row, nm: opts.nm, prefs: opts.prefs, signOk: opts.signOk, resendUnverified: opts.resendUnverified, claimed: false, cl: new Set(), dedicatedMissing: opts.dedicatedMissing !== false, metaFail: opts.metaFail, resendOk: opts.resendOk !== false, authOk: opts.authOk !== false, tasks: opts.tasks, tasksStatus: opts.tasksStatus };
  globalThis.fetch = async (url, init) => {
    const u = String(url); const method = (init && init.method) || 'GET'; const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ u, method, body, headers: init && init.headers, signal: init && init.signal });
    // the run is cut right after its claim (15/10/2026): nothing after it ever answers
    if (st.cutNow) return new Promise(() => {});
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith(SB + '/auth/v1/user')) return json(st.authOk ? { id: 'u1', email: 'admin@tfugen.local', is_anonymous: false } : { error: 'bad' }, st.authOk ? 200 : 401);
    if (u.startsWith(SB + '/rest/v1/trustee_reports?id=eq.') && method === 'GET') return json(st.row ? [st.row] : []);
    // the sweep's claim of a listed row: once per id, like the real notified_at=is.null guard
    if (u.startsWith(SB + '/rest/v1/trustee_reports?id=eq.') && method === 'PATCH' && opts.lost) { const id = decodeURIComponent(u.match(/id=eq\.([^&]+)/)[1]); if (st.cl.has(id)) return json([]); st.cl.add(id); return json([{ id }]); }
    if (u.startsWith(SB + '/rest/v1/trustee_reports?id=eq.') && method === 'PATCH') { if (st.claimed || !st.row || st.row.notified_at) return json([]); st.claimed = true; if (opts.cut) st.cutNow = true; return json([{ id: st.row.id }]); }
    // near_miss, added 2026-09-21. Same shape of read and claim, different
    // table and different column names -- which is the whole risk.
    if (u.startsWith(SB + '/rest/v1/near_miss?id=eq.') && method === 'GET') return json(st.nm ? [st.nm] : []);
    if (u.startsWith(SB + '/rest/v1/near_miss?id=eq.') && method === 'PATCH') { if (st.claimed || !st.nm || st.nm.notified_at) return json([]); st.claimed = true; return json([{ id: st.nm.id }]); }
    // The catalogue table. undefined = the 2026-09-19 migration has not run,
    // which is the state production is in today.
    if (u.startsWith(SB + '/rest/v1/trustee_tasks')) {
      if (st.tasksStatus) return new Response('{"message":"relation does not exist"}', { status: st.tasksStatus });
      const n = parseInt((u.match(/n=eq\.(\d+)/) || [])[1], 10);
      const t = st.tasks && st.tasks[n];
      return json(t ? [{ t }] : []);
    }
    if (u.startsWith(SB + '/rest/v1/notification_prefs')) return json(st.prefs ? [{ prefs: st.prefs }] : []);
    if (u.startsWith(SB + '/rest/v1/notifications_log')) {
      if (method === 'POST') { (st.logs = st.logs || []).push(...body); return new Response('', { status: 201 }); }
      if (opts.logReadFail) return new Response('x', { status: 503 });
      const ids = (decodeURIComponent(u).match(/payload->>id=in\.\(([^)]*)\)/) || [])[1];
      const want = ids ? ids.split(',') : [];
      return json((st.logs || []).filter((l) => l.payload && want.includes(String(l.payload.id))));
    }
    // server_state: the retry map (upgrade review 10)
    // server_state as PostgREST does it: ignore-duplicates keeps a row, and the
    // lease (stateLock) is a PATCH guarded by "free or older than the lease".
    if (u.startsWith(SB + '/rest/v1/server_state')) {
      st.state = st.state || Object.assign({}, opts.state || {});
      const prefer = String((init && init.headers && init.headers.Prefer) || '');
      if (method === 'POST') { body.forEach((r) => { if (/ignore-duplicates/.test(prefer) && r.key in st.state) return; st.state[r.key] = r.value; }); return new Response(null, { status: 201 }); }
      if (method === 'PATCH') {
        const d = decodeURIComponent(u), key = (d.match(/key=eq\.([^&]+)/) || [])[1];
        const cur = st.state[key], cut = (d.match(/value\.lt\."([^"]+)"/) || [])[1], tok = (d.match(/&value=eq\.([^&]+)/) || [])[1];
        const hit = cut !== undefined ? (cur == null || cur === '' || cur < cut) : tok !== undefined ? cur === tok : true;
        if (hit) st.state[key] = body.value;
        return /return=representation/.test(prefer) ? json(hit ? [{ key }] : []) : new Response(null, { status: 204 });
      }
      const one = (decodeURIComponent(u).match(/[?&]key=eq\.([^&]+)/) || [])[1];
      return json(Object.keys(st.state).filter((k) => !one || k === one).map((k) => ({ key: k, value: st.state[k], updated_at: 'x' })));
    }
    // the sweep's lists of rows never notified
    // ...and the rows claimed but never logged (the stale-claim pass, 15/10/2026)
    if (u.startsWith(SB + '/rest/v1/trustee_reports?ok=eq.false') && method === 'GET') return json(/notified_at=not\.is\.null/.test(u) ? (opts.stale || []) : (opts.lost || []).filter((r) => !st.cl.has(r.id)));
    if (u.startsWith(SB + '/rest/v1/near_miss?select=') && method === 'GET') return json(/notified_at=not\.is\.null/.test(u) ? (opts.staleNm || []) : (opts.lostNm || []));
    // Outlook (when the env has the OneDrive app): the token row, a refresh, Graph sendMail
    if (u.startsWith(SB + '/rest/v1/oauth_tokens')) { if (method === 'GET') return json([{ user_email: 'sviva@tapugan.co.il', refresh_token: 'rt', access_token: 'at', expires_at: opts.tokenExpired ? '2000-01-01T00:00:00Z' : new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite Mail.Send' }]); return new Response(null, { status: 201 }); }
    if (u.startsWith('https://login.microsoftonline.com/')) return json({ access_token: 'at2', refresh_token: 'rt2', expires_in: 3600 });
    if (u === 'https://graph.microsoft.com/v1.0/me/sendMail') { if (opts.outlookFail) return json({ error: { code: 'ErrorAccessDenied' } }, 403); (st.mails = st.mails || []).push(body); return new Response(null, { status: 202 }); }
    if (u.includes('graph.facebook.com')) {
      if (st.metaFail) return json({ error: { code: 190, message: 'Invalid OAuth access token' } }, 401);
      if (body.template && body.template.name === 'tfugen_safety_report' && st.dedicatedMissing) return json({ error: { code: 132001, message: 'Template name does not exist in the translation' } }, 404);
      return json({ messages: [{ id: 'wamid.1' }] });
    }
    // The bucket is private, so the email must carry a SIGNED link. st.signOk
    // false stands for a signing call that fails — the mail must then carry no
    // photo link at all rather than one that answers 400.
    if (u.startsWith(SB + '/storage/v1/object/sign/')) {
      if (st.signOk === false) return new Response('{"error":"nope"}', { status: 400 });
      return json({ signedURL: '/object/sign/incidents-photos/tru-ph-5-a-1758.jpg?token=SIGNED' });
    }
    if (u.includes('api.resend.com')) {
      // The real refusal, verbatim, from 2026-09-21: no verified domain means
      // Resend delivers only to the address the account was opened with.
      if (st.resendUnverified) return new Response(JSON.stringify({ statusCode: 403, name: 'validation_error', message: 'You can only send testing emails to your own email address (mishaf1988@gmail.com). To send emails to other recipients, please verify a domain at resend.com/domains, and change the `from` address to an email using this domain.' }), { status: 403 });
      return st.resendOk ? json({ id: 'em_1' }) : new Response('{"message":"nope"}', { status: 422 });
    }
    throw new Error('unexpected fetch ' + u);
  };
  return { calls, st };
}
// The secret is required since 02/10/2026, so the default call carries it, as the DB trigger does.
const env = { SUPABASE_SERVICE_ROLE_KEY: 'svc', META_PHONE_NUMBER_ID: 'pn', META_ACCESS_TOKEN: 'tok', RESEND_KEY: 'rk', TRUSTEE_NOTIFY_SECRET: 's0' };
const req = (body, headers) => new Request('https://tapugan-safety.pages.dev/api/trustee-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://tapugan-safety.pages.dev', 'x-notify-secret': 's0', ...(headers || {}) }, body: JSON.stringify(body) });
const fresh = () => ({ id: 'r1', u: 'דנה', t: 5, d: '2026-09-19', loc: 'מחסן · הידרנט', f: 'ללא פלומבה', ok: false, s: 'פתוח', photo_url: SB + '/storage/v1/object/public/incidents-photos/tru-ph-5-a-1758.jpg', ts: new Date().toISOString(), notified_at: null });
const prefsOn = { trustee_hazard: { whatsapp: true, whatsapp_to: '972-50-1234567', email: true, email_to: 'sviva@tapugan.co.il' } };

(async () => {
  console.log('\n1. happy path: hazard → claim → WhatsApp (fallback template) + email → log');
  { const w = world({ row: fresh(), prefs: prefsOn }); const r = await onRequest({ request: req({ id: 'r1' }), env }); const j = await r.json();
    const meta = w.calls.filter(c => c.u.includes('graph.facebook.com')); const resend = w.calls.find(c => c.u.includes('resend')); const log = w.calls.find(c => c.u.includes('notifications_log') && c.method === 'POST' && !JSON.stringify(c.body).includes('"wa_out"'));
    check('200, whatsapp sent, email sent', r.status === 200 && j.ok && j.whatsapp === 'sent' && j.email === 'sent', j);
    // The fallback template's own labels are, in order, «סוג», «מיקום»,
    // «חומרה». We used to pass location, kind, finding -- so the store room
    // appeared under «סוג» and the task name under «מיקום». Michael read one
    // on his phone on 2026-09-21 and it looked like a broken system.
    check('one message, as the assistant (20/10/2026): window closed = its template, one line: kind, keyboard location, finding, the 4 numbered options, no reporter name', meta.length === 1 && meta[0].body.to === '972501234567' && meta[0].body.template.name === 'safety_assistant_update' && /^\u05de\u05e4\u05d2\u05e2 \u05d7\u05d3\u05e9: \u05dc\u05d9\u05e7\u05d5\u05d9 \u05d1\u05e1\u05d9\u05d5\u05e8 \u05e0\u05d0\u05de\u05df: \u05e2\u05de\u05d3\u05d5\u05ea \u05db\u05d9\u05d1\u05d5\u05d9 \u05d0\u05e9; \u05de\u05d9\u05e7\u05d5\u05dd: \u05de\u05d7\u05e1\u05df, \u05d4\u05d9\u05d3\u05e8\u05e0\u05d8; \u05de\u05de\u05e6\u05d0: \u05dc\u05dc\u05d0 \u05e4\u05dc\u05d5\u05de\u05d1\u05d4\./.test(meta[0].body.template.components[0].parameters[0].text) && /1 \u05de\u05e9\u05d9\u05de\u05d4.*4 \u05dc\u05d0 \u05de\u05e4\u05d2\u05e2/.test(meta[0].body.template.components[0].parameters[0].text) && !/\u05d3\u05e0\u05d4/.test(meta[0].body.template.components[0].parameters[0].text), meta.map(m => m.body.template));
    check('email to the saved address with trustee, task, location, finding, a SIGNED photo link and the app link', resend && resend.body.to[0] === 'sviva@tapugan.co.il' && /דנה/.test(resend.body.subject) && /הידרנט/.test(resend.body.html) && /ללא פלומבה/.test(resend.body.html) && /token=SIGNED/.test(resend.body.html) && !/object\/public\//.test(resend.body.html) && /tapugan-safety\.pages\.dev/.test(resend.body.html), resend && resend.body.subject);
    check('two log rows (whatsapp, email) written by the server', log && log.body.length === 2 && log.body.map(x => x.channel).join() === 'whatsapp,email' && log.body[0].event_type === 'trustee_hazard', log && log.body);
    check('the claim is a PATCH guarded by notified_at=is.null', w.calls.some(c => c.method === 'PATCH' && /notified_at=is\.null/.test(c.u) && c.body.notified_at), w.calls.filter(c => c.method === 'PATCH').map(c => c.u)); }
  {
    // A link that answers 400 is worse than no link: it reads as a broken
    // system to the manager who clicks it. When signing fails, the mail goes
    // out with everything else and simply carries no photo.
    const w = world({ row: fresh(), prefs: { trustee_hazard: { whatsapp: false, email: true, email_to: 'sviva@tapugan.co.il' } }, signOk: false });
    await onRequest({ request: req({ id: 'r1' }), env });
    const resend = w.calls.filter((c) => c.u.includes('api.resend.com'))[0];
    check('signing fails → the mail still goes out', !!resend, w.calls.map((c) => c.u));
    check('...with no photo link at all, rather than one that answers 400', resend && !/incidents-photos/.test(resend.body.html), resend && resend.body.html.slice(0, 200));
    check('...and the finding itself is still there', resend && /ללא פלומבה/.test(resend.body.html));
  }

  console.log('\n1b. the task name comes from the catalogue the manager edits');
  {
    // Once migrations/2026-09-19_trustee_tasks.sql has run, renaming a task in
    // the app is the whole point of that table. The notification still went
    // out in the wording frozen into this file.
    const w = world({ row: fresh(), prefs: prefsOn, tasks: { 5: 'עמדות כיבוי אש ומטפים' } });
    await onRequest({ request: req({ id: 'r1' }), env });
    const meta = w.calls.filter((c) => c.u.includes('graph.facebook.com'));
    const resend = w.calls.find((c) => c.u.includes('resend'));
    const log = w.calls.find((c) => c.u.includes('notifications_log') && c.method === 'POST' && !JSON.stringify(c.body).includes('"wa_out"'));
    check('the function reads trustee_tasks for the row\u2019s number', w.calls.some((c) => /trustee_tasks\?n=eq\.5/.test(c.u)), w.calls.map((c) => c.u));
    check('WhatsApp carries the renamed task, not the frozen wording', meta.length && /עמדות כיבוי אש ומטפים/.test(meta[meta.length - 1].body.template.components[0].parameters.map((p) => p.text).join('|')), meta.map((m) => m.body.template.components[0].parameters));
    check('no [TS-] reply tag while mail-inbox is off', resend && !/\[TS-/.test(resend.body.subject), resend && resend.body.subject);
    check('...and so does the email subject', resend && /עמדות כיבוי אש ומטפים/.test(resend.body.subject + resend.body.html), resend && resend.body.subject);
    check('...and the log line, which is what the manager reads back later', log && /עמדות כיבוי אש ומטפים/.test(JSON.stringify(log.body)), log && log.body[0]);
  }
  {
    // Today, and for any row the table does not carry: the built-in map.
    const w = world({ row: fresh(), prefs: prefsOn, tasksStatus: 404 });
    const r = await onRequest({ request: req({ id: 'r1' }), env });
    const meta = w.calls.filter((c) => c.u.includes('graph.facebook.com'));
    check('the table missing does not stop the notification', r.status === 200 && meta.length > 0, r.status);
    check('...it falls back to the built-in name', /עמדות כיבוי אש/.test(meta[meta.length - 1].body.template.components[0].parameters.map((p) => p.text).join('|')), meta[meta.length - 1].body.template.components[0].parameters);
  }
  {
    const w = world({ row: Object.assign(fresh(), { t: 11 }), prefs: prefsOn, tasks: { 5: 'x' } });
    await onRequest({ request: req({ id: 'r1' }), env });
    const meta = w.calls.filter((c) => c.u.includes('graph.facebook.com'));
    check('a number nobody has named still gets a readable subject', /משימה 11/.test(meta[meta.length - 1].body.template.components[0].parameters.map((p) => p.text).join('|')), meta[meta.length - 1].body.template.components[0].parameters);
  }

  console.log('\n2. once only, and the guards');
  { const w = world({ row: Object.assign(fresh(), { notified_at: '2026-09-19T08:00:00Z' }), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('already notified → skipped, no Meta / Resend call', j.skipped === 'already notified' && !w.calls.some(c => /facebook|resend/.test(c.u)), j); }
  { const w = world({ row: fresh(), prefs: prefsOn }); w.st.claimed = true; const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('claim lost (another worker got there first) → skipped, nothing sent', j.skipped === 'already notified' && !w.calls.some(c => /facebook|resend/.test(c.u)), j); }
  { const w = world({ row: Object.assign(fresh(), { ok: true, s: 'תקין' }), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('a תקין report is never sent', j.skipped === 'not a hazard' && !w.calls.some(c => /facebook|resend/.test(c.u)), j); }
  { const w = world({ row: Object.assign(fresh(), { ts: '2026-01-01T00:00:00Z' }), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('an old row (replayed webhook) is not sent', j.skipped === 'too old', j); }
  { const w = world({ row: Object.assign(fresh(), { ts: '2026-01-01T00:00:00Z', received_at: new Date().toISOString() }), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('a report the server just received is sent even when the phone says it is old (queue of days, wrong clock: received_at)', !j.skipped && w.calls.some(c => /facebook|resend/.test(c.u)), j); }
  { const w = world({ row: Object.assign(fresh(), { received_at: '2026-01-01T00:00:00Z' }), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('...and a row the server received long ago is too old, whatever the phone says', j.skipped === 'too old', j); }
  { const w = world({ row: null, prefs: prefsOn }); const r = await onRequest({ request: req({ id: 'nope' }), env }); check('unknown id → 404', r.status === 404); }
  { const r = await onRequest({ request: req({}), env }); check('missing id → 400', r.status === 400); }
  { const r = await onRequest({ request: req({ id: 'r1;drop' }), env }); check('odd id characters → 400', r.status === 400); }
  { const w = world({ row: fresh(), prefs: null }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('no recipient saved yet → skipped and NOT claimed (so it sends once Michael sets a number)', j.skipped === 'no recipient configured' && !w.st.claimed, j); }
  { const w = world({ row: fresh(), prefs: { trustee_hazard: { whatsapp: false, whatsapp_to: '972501234567', email: false, email_to: 'a@b.c' } } }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('channels unticked in the matrix → nothing sent even with addresses', j.skipped === 'no recipient configured', j); }
  { const w = world({ row: fresh(), prefs: { trustee_hazard: { whatsapp: true, whatsapp_to: '972501234567' } }, metaFail: true }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    const log = w.calls.find(c => c.u.includes('notifications_log') && c.method === 'POST' && !JSON.stringify(c.body).includes('"wa_out"'));
    check('Meta failure is reported and logged as whatsapp_error; email not configured is not attempted', /error: Meta template 401/.test(j.whatsapp) && !j.email && log.body[0].channel === 'whatsapp_error', j); }
  { const w = world({ row: fresh(), prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'r1' }), env: { ...env, TRUSTEE_NOTIFY_SECRET: 's3' } })).json();
    check('with a secret configured, a call without the header is refused', j.error === 'forbidden'); 
    const j2 = await (await onRequest({ request: req({ id: 'r1' }, { 'x-notify-secret': 's3' }), env: { ...env, TRUSTEE_NOTIFY_SECRET: 's3' } })).json();
    check('…and accepted with it', j2.ok === true && j2.whatsapp === 'sent', j2); }
  { const w = world({ row: fresh(), prefs: prefsOn }); const noSec = { ...env }; delete noSec.TRUSTEE_NOTIFY_SECRET;
    const r = await onRequest({ request: req({ id: 'r1' }, { 'x-notify-secret': '' }), env: noSec });
    check('no secret on the deployment = forbidden (fail closed), nothing sent', r.status === 403 && !w.calls.some(c => c.u.includes('graph.facebook') || c.u.includes('resend')), w.calls.map(c => c.u)); }
  { const r = await onRequest({ request: req({ id: 'r1' }), env: { META_ACCESS_TOKEN: 'x' } }); check('missing service key → 500', r.status === 500); }
  { const w = world({ row: fresh(), prefs: prefsOn, dedicatedMissing: false, state: { wa_owner_in_at: new Date(Date.now() - 3600e3).toISOString() } }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json(); const meta = w.calls.filter(c => c.u.includes('graph.facebook.com'));
    // 20/10/2026: inside the window the four choices are a list to tap; the body keeps the numbered lines.
    const ib = meta[0] && meta[0].body.interactive, rows = ib && ib.action && ib.action.sections && ib.action.sections[0].rows;
    check('window open (Michael wrote an hour ago): a list of the four choices, the body with lines and the numbered options', j.whatsapp === 'sent' && meta.length === 1 && meta[0].body.type === 'interactive' && ib.type === 'list' && rows.length === 4 && rows[0].id === 'c1' && rows[0].title === '1. \u05de\u05e9\u05d9\u05de\u05d4 \u05dc\u05de\u05e0\u05d4\u05dc \u05d4\u05de\u05d7\u05dc\u05e7\u05d4' && rows.every((r) => r.title.length <= 24) && /\n1\. \u05de\u05e9\u05d9\u05de\u05d4 \u05dc\u05de\u05e0\u05d4\u05dc \u05d4\u05de\u05d7\u05dc\u05e7\u05d4\n2\. /.test(ib.body.text) && /\u05de\u05d9\u05e7\u05d5\u05dd: \u05de\u05d7\u05e1\u05df, \u05d4\u05d9\u05d3\u05e8\u05e0\u05d8/.test(ib.body.text), meta.map(m => m.body)); }
  console.log('\n3. test mode from the settings screen');
  { const r = await onRequest({ request: req({ test: true, whatsapp_to: '972501234567' }), env }); check('test without a session → 401', r.status === 401); }
  { const w = world({ authOk: false }); const r = await onRequest({ request: req({ test: true, whatsapp_to: '972501234567' }, { Authorization: 'Bearer bad' }), env }); check('test with a bad session → 401', r.status === 401); }
  { const w = world({}); const r = await onRequest({ request: req({ test: true, whatsapp: true, whatsapp_to: '+972 50-123 4567', email: true, email_to: 'me@tapugan.co.il' }, { Authorization: 'Bearer good' }), env }); const j = await r.json(); const meta = w.calls.filter(c => c.u.includes('graph.facebook.com')); const resend = w.calls.find(c => c.u.includes('resend'));
    check('test: uses the numbers typed on the screen (digits only), sends the sample to both channels, does not touch trustee_reports', r.status === 200 && j.test && j.whatsapp === 'sent' && j.email === 'sent' && meta[meta.length - 1].body.to === '972501234567' && /בדיקה/.test(JSON.stringify(meta[meta.length - 1].body)) && resend.body.to[0] === 'me@tapugan.co.il' && !w.calls.some(c => c.u.includes('trustee_reports')), j); }
  { const w = world({}); const r = await onRequest({ request: req({ test: true }, { Authorization: 'Bearer good' }), env }); check('test with no recipient → 400 with a clear message', r.status === 400); }
  { const w = world({}); const j = await (await onRequest({ request: req({ test: true, email: true, email_to: 'me@tapugan.co.il' }, { Authorization: 'Bearer good' }), env: { SUPABASE_SERVICE_ROLE_KEY: 'svc' } })).json();
    check('email without RESEND_KEY says exactly what is missing', /RESEND_KEY/.test(j.email), j); }
  // A near-miss can be filed by anyone, not just a trustee, and until today it
  // reached nobody until the manager next opened the app. It is the same event
  // on the floor -- something that was about to hurt somebody -- so it goes out
  // on the same channel, to the same recipient.
  console.log('\n4. near_miss: the second source');
  const nmFresh = () => ({ id: 'n1', rep: 'משה לוי', descr: 'משטח כמעט נפל מהמלגזה', area: 'רציף העמסה', sev: 'גבוהה', typ: 'ציוד הרמה', d: '2026-09-21', s: 'פתוח', photo_url: null, ts: new Date().toISOString(), notified_at: null });
  { const w = world({ nm: nmFresh(), prefs: prefsOn }); const r = await onRequest({ request: req({ id: 'n1', src: 'near_miss' }), env }); const j = await r.json();
    const meta = w.calls.filter(c => c.u.includes('graph.facebook.com')); const resend = w.calls.find(c => c.u.includes('resend')); const log = w.calls.find(c => c.u.includes('notifications_log') && c.method === 'POST' && !JSON.stringify(c.body).includes('"wa_out"'));
    check('200, both channels', r.status === 200 && j.whatsapp === 'sent' && j.email === 'sent', j);
    check('it reads near_miss, not trustee_reports', w.calls.some(c => /rest\/v1\/near_miss\?id=eq\.n1/.test(c.u)) && !w.calls.some(c => c.u.includes('trustee_reports?id=')), w.calls.map(c => c.u));
    // rep/descr/area, not u/f/loc. Getting this wrong sends a message with the
    // reporter and the hazard both blank, which still looks like it worked.
    check('the reporter, the place and the description survive the different column names',
      /משה לוי/.test(resend.body.subject) && /רציף העמסה/.test(resend.body.html) && /משטח כמעט נפל/.test(resend.body.html), resend && resend.body.subject);
    check('severity and type become the line under the name', /חומרה גבוהה, ציוד הרמה/.test(resend.body.html), resend && resend.body.html.substring(0, 400));
    check('a near-miss subject has no [TS-] reply tag (only trustee findings close by reply)', resend && !/\[TS-/.test(resend.body.subject), resend && resend.body.subject);
    check('the mail is headed as a near-miss, not as a trustee finding', /כמעט ונפגע/.test(resend.body.subject) && !/ליקוי מנאמן/.test(resend.body.subject), resend && resend.body.subject);
    // There is no approved near-miss template. Trying the trustee one first
    // would burn a call on a guaranteed refusal.
    // The dedicated template covers both sources, so a near-miss tries it too
    // and falls back the same way. The kind line carries the severity, which
    // is the one thing a near-miss has and a trustee finding does not.
    check('a near-miss: the same one assistant message, its own heading, kind with severity, location, description, the options',
      meta.length === 1 && meta[0].body.template.name === 'safety_assistant_update'
      && /^כמעט ונפגע חדש: כמעט ונפגע, חומרה גבוהה; מיקום: רציף העמסה; ממצא: משטח כמעט נפל מהמלגזה\. ענו במספר: 1 /.test(meta[0].body.template.components[0].parameters[0].text), meta.map(m => m.body.template));
    check('the log says near_miss, so the two are told apart afterwards', log && log.body[0].event_type === 'near_miss', log && log.body);
    check('the claim guards the near_miss row', w.calls.some(c => c.method === 'PATCH' && /near_miss\?id=eq\.n1&notified_at=is\.null/.test(c.u)), w.calls.filter(c => c.method === 'PATCH').map(c => c.u)); }
  { const w = world({ nm: { ...nmFresh(), notified_at: '2026-09-21T06:00:00Z' }, prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'n1', src: 'near_miss' }), env })).json();
    check('a near-miss already notified is not sent twice', j.skipped === 'already notified' && !w.calls.some(c => c.u.includes('graph.facebook.com')), j); }
  { const w = world({ nm: { ...nmFresh(), sev: '', typ: '' }, prefs: prefsOn }); const j = await (await onRequest({ request: req({ id: 'n1', src: 'near_miss' }), env })).json(); const resend = w.calls.find(c => c.u.includes('resend'));
    check('with no severity and no type it still sends, with a plain line', j.email === 'sent' && /כמעט ונפגע/.test(resend.body.html), j); }
  // retro 28/10/2026 (a): a near-miss photo is signed only under the names the app uploads it with
  { const PHB = SB + '/storage/v1/object/public/incidents-photos/';
    const signs = async (ph) => { const w = world({ nm: { ...nmFresh(), photo_url: ph }, prefs: prefsOn }); await onRequest({ request: req({ id: 'n1', src: 'near_miss' }), env }); return w.calls.filter((c) => c.u.includes('/storage/v1/object/sign/')).length; };
    const a = await signs(PHB + 'tru-ph-nm-1762000000.jpg'), b = await signs(PHB + 'nm-1762000000.jpg'), c = await signs(PHB + 'mf-tour-x.jpg'), d = await signs(PHB + 'tru-ph-5-a-1758.jpg');
    check('near_miss photo: tru-ph-nm- and nm- are signed; another file in the bucket (a tour photo, a trustee photo) is not', a === 1 && b === 1 && c === 0 && d === 0, [a, b, c, d]);
    const src = (await import('fs')).readFileSync(new URL('../../functions/api/trustee-notify.js', import.meta.url), 'utf8');
    check('a source with no prefix rule signs nothing (default closed)', /if \(!m \|\| !prefix \|\| !prefix\.test\(m\[2\]\)\) return null;/.test(src)); }
  // src reaches the query string. It is looked up as a key in a fixed map, so
  // anything else must be refused rather than concatenated into a URL.
  { const w = world({ nm: nmFresh(), prefs: prefsOn }); const r = await onRequest({ request: req({ id: 'n1', src: 'app_users' }), env });
    check('an unknown src is refused, and nothing is read', r.status === 400 && !w.calls.length, r.status); }
  { const w = world({ row: fresh(), prefs: prefsOn }); const r = await onRequest({ request: req({ id: 'r1' }), env });
    check('a request with no src still means trustee_reports, so the older DB trigger keeps working',
      r.status === 200 && w.calls.some(c => /rest\/v1\/trustee_reports\?id=eq\.r1/.test(c.u)), r.status); }

  // The log line is read by a safety manager on a phone. Handing him Resend's
  // English JSON is how a configuration step turns into "the system is broken":
  // on 2026-09-21 the only way to find out what to do was to read
  // net._http_response in the SQL editor.
  console.log('\n5. a refusal a person can act on');
  { const w = world({ row: fresh(), prefs: prefsOn, resendUnverified: true }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json(); const log = w.calls.find(c => c.u.includes('notifications_log') && c.method === 'POST' && !JSON.stringify(c.body).includes('"wa_out"'));
    check('the 403 names the address Resend WILL accept', /mishaf1988@gmail\.com/.test(j.email), j.email);
    check('...says what to do about it, in Hebrew', /דומיין מאומת/.test(j.email) && /resend\.com\/domains/.test(j.email), j.email);
    check('...and does not hand over the raw JSON', !/statusCode/.test(j.email) && !/validation_error/.test(j.email), j.email);
    check('WhatsApp still went out — one channel failing does not lose the other', j.whatsapp === 'sent', j);
    check('the failure is logged, so it is visible in the app without the SQL editor',
      log && log.body.some(x => x.channel === 'email_error'), log && log.body.map(x => x.channel)); }
  { const w = world({ row: fresh(), prefs: prefsOn, resendOk: false }); const j = await (await onRequest({ request: req({ id: 'r1' }), env })).json();
    check('any other Resend failure still reports its status and body', /Resend 422/.test(j.email), j.email); }

  // CLAUDE.md, "שפה ותקשורת": text that goes to people uses keyboard characters
  // only. These alerts are exactly that -- Michael read one on his phone on
  // 2026-09-21 and it carried an em dash and a middle dot. The check is on what
  // is DELIVERED, not on the source, and the fixture carries none of these
  // characters so anything found came from our own wording.
  console.log('\n6. keyboard characters only in what is delivered');
  {
    const BANNED = [['—', 'em dash'], ['–', 'en dash'], ['־', 'maqaf'],
      ['«', 'guillemet'], ['»', 'guillemet'], ['“', 'curly quote'], ['”', 'curly quote'],
      ['‘', 'curly quote'], ['’', 'curly quote'], ['…', 'ellipsis'], ['·', 'middle dot'],
      ['→', 'arrow'], ['×', 'multiplication sign']];
    const offenders = (s) => BANNED.filter(([ch]) => String(s).includes(ch)).map(([ch, n]) => n + ' (' + ch + ')');
    const plain = () => ({ ...fresh(), loc: 'מחסן, הידרנט', photo_url: null });
    const plainNm = () => ({ ...nmFresh(), photo_url: null });

    const w1 = world({ row: plain(), prefs: prefsOn });
    await onRequest({ request: req({ id: 'r1' }), env });
    const m1 = w1.calls.filter(c => c.u.includes('graph.facebook.com'));
    const e1 = w1.calls.find(c => c.u.includes('resend'));
    check('the trustee email subject is clean', !offenders(e1.body.subject).length, offenders(e1.body.subject).concat(e1.body.subject));
    check('...and its body, footer included', !offenders(e1.body.html).length, offenders(e1.body.html));
    check('...and the plain-text part', !offenders(e1.body.text).length, offenders(e1.body.text).concat(e1.body.text));
    check('...and the WhatsApp parameters of EVERY template tried, not only the last',
      m1.length >= 1 && !offenders(JSON.stringify(m1.map(c => c.body))).length, offenders(JSON.stringify(m1.map(c => c.body))));

    const w2 = world({ nm: plainNm(), prefs: prefsOn });
    await onRequest({ request: req({ id: 'n1', src: 'near_miss' }), env });
    const m2 = w2.calls.filter(c => c.u.includes('graph.facebook.com'));
    const e2 = w2.calls.find(c => c.u.includes('resend'));
    check('the same for a near-miss, subject and body', !offenders(e2.body.subject + e2.body.html + e2.body.text).length,
      offenders(e2.body.subject + e2.body.html + e2.body.text));
    check('...and its WhatsApp parameters, every template tried',
      m2.length >= 1 && !offenders(JSON.stringify(m2.map(c => c.body))).length, offenders(JSON.stringify(m2.map(c => c.body))));

    // The sample the "send a test" button delivers is our wording too, and it
    // is the first message anyone ever sees from this system.
    const w3 = world({});
    await onRequest({ request: req({ test: true, whatsapp: true, whatsapp_to: '972501234567', email: true, email_to: 'me@tapugan.co.il' }, { Authorization: 'Bearer good' }), env });
    const e3 = w3.calls.find(c => c.u.includes('resend'));
    check('and the test message, which is the first one anyone sees',
      !offenders(e3.body.subject + e3.body.html + e3.body.text).length, offenders(e3.body.subject + e3.body.html + e3.body.text));
  }

  console.log('\nprobe (25/09): a GET ?probe=1 says whether the shared secret is configured, nothing else');
  {
    const mk = (qs, env) => onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/trustee-notify' + qs, { method: 'GET', headers: { origin: 'https://tapugan-safety.pages.dev' } }), env });
    let r = await mk('?probe=1', { SUPABASE_SERVICE_ROLE_KEY: 'srv' });
    let j = await r.json();
    check('no secret in env -> secret_configured false', r.status === 200 && j.secret_configured === false, j);
    r = await mk('?probe=1', { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'abc' });
    j = await r.json();
    check('secret in env -> true, and the value is not echoed', r.status === 200 && j.secret_configured === true && !JSON.stringify(j).includes('abc'), j);
    r = await mk('', { SUPABASE_SERVICE_ROLE_KEY: 'srv' });
    check('a plain GET is still 405', r.status === 405, r.status);
  }
  console.log('\n9. close link (27/09): a signed "mark as handled" button, trustee findings only');
  { const envS = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec' };
    const hs = { 'x-notify-secret': 'nsec' };
    let w = world({ row: fresh(), prefs: prefsOn }); await onRequest({ request: req({ id: 'r1' }, hs), env: envS });
    let resend = w.calls.find((c) => c.u.includes('resend'));
    const m = resend && resend.body.html.match(/\/api\/close-hazard\?k=([^"]+)"/);
    // 08/12/2026 (Michael: "the same fix"): no close button; Microsoft dropped in silence every mail with a close-hazard link.
    check('trustee finding: no close-hazard link in the mail, the app button stays (08/12/2026)', !!resend && !m && !/\u05e1\u05de\u05df \u05db\u05d8\u05d5\u05e4\u05dc/.test(resend.body.html) && resend.body.html.includes('https://tapugan-safety.pages.dev'), resend && resend.body.html.slice(0, 300));
    // Since 02/10/2026 a deployment without the secret refuses the call, so no mail and no unsigned link.
    const noSec = { ...env }; delete noSec.TRUSTEE_NOTIFY_SECRET;
    w = world({ row: fresh(), prefs: prefsOn }); const r0 = await onRequest({ request: req({ id: 'r1' }), env: noSec });
    resend = w.calls.find((c) => c.u.includes('resend'));
    check('no secret configured: refused, no mail (never an unsigned link)', r0.status === 403 && !resend);
    w = world({ nm: nmFresh(), prefs: prefsOn }); await onRequest({ request: req({ id: 'n1', src: 'near_miss' }, hs), env: envS });
    resend = w.calls.find((c) => c.u.includes('resend'));
    check('near-miss: no close button', resend && !/close-hazard/.test(resend.body.html)); }

  console.log('\n10. retrying a failed alert (upgrade review 10, 29/09)');
  { const envS = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec' }, hs = { 'x-notify-secret': 'nsec' };
    const K = 'trustee_reports:r1';
    let w = world({ row: fresh(), prefs: prefsOn, metaFail: true, resendOk: false });
    await onRequest({ request: req({ id: 'r1' }, hs), env: envS });
    let m = JSON.parse((w.st.state || {}).notify_fail || '{}');
    check('every channel failed on the first try: noted for a retry (1 try), no "failed" alert yet', m[K] && m[K].tries === 1 && !m[K].gave_up && !(w.st.logs || []).some((l) => l.channel === 'notify_failed'), m);
    w = world({ row: fresh(), prefs: prefsOn });
    await onRequest({ request: req({ id: 'r1' }, hs), env: envS });
    check('sent on the first try: nothing noted', !JSON.parse((w.st.state || {}).notify_fail || '{}')[K], w.st.state);
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    const row0 = Object.assign(fresh(), { notified_at: ago(20) });
    w = world({ row: row0, prefs: prefsOn, state: { notify_fail: JSON.stringify({ [K]: { tries: 1, last: ago(5) } }) } });
    let j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('retry: not before 15 minutes have passed', j.ok && j.tried === 0 && !w.calls.some((c) => c.u.includes('graph.facebook.com')), j);
    w = world({ row: row0, prefs: prefsOn, state: { notify_fail: JSON.stringify({ [K]: { tries: 1, last: ago(16) } }) } });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    m = JSON.parse(w.st.state.notify_fail);
    check('retry after 15 minutes, delivered now: sent, taken off the list, logged as sent', j.tried === 1 && j.sent === 1 && !m[K] && (w.st.logs || []).some((l) => l.channel === 'whatsapp' && l.payload.id === 'r1'), [j, m]);
    w = world({ row: row0, prefs: prefsOn, metaFail: true, resendOk: false, state: { notify_fail: JSON.stringify({ [K]: { tries: 1, last: ago(16) } }) } });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    m = JSON.parse(w.st.state.notify_fail);
    check('retry fails again: 2 tries, still no "failed" alert', j.failed === 1 && m[K].tries === 2 && !m[K].gave_up && !(w.st.logs || []).some((l) => l.channel === 'notify_failed'), m);
    w = world({ row: row0, prefs: prefsOn, metaFail: true, resendOk: false, state: { notify_fail: JSON.stringify({ [K]: { tries: 2, last: ago(16) } }) } });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    m = JSON.parse(w.st.state.notify_fail);
    const nf = (w.st.logs || []).find((l) => l.channel === 'notify_failed');
    check('the third failure: gives up and logs "notify_failed" with the finding and the error', j.gave_up === 1 && m[K].tries === 3 && m[K].gave_up && nf && nf.payload.id === 'r1' && nf.payload.tries === 3 && /דנה/.test(nf.payload.title) && nf.payload.detail, [m, nf]);
    w = world({ row: row0, prefs: prefsOn, state: { notify_fail: JSON.stringify({ [K]: { tries: 3, gave_up: true, last: ago(60) } }) } });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('after giving up: not tried a fourth time', j.tried === 0, j);
    const lost = Object.assign(fresh(), { id: 'r7', ts: ago(10) });
    w = world({ prefs: prefsOn, lost: [lost] });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    const q = w.calls.find((c) => c.u.includes('trustee_reports?ok=eq.false'));
    check('a finding the trigger never delivered (notified_at empty, 3 min to 48 h old): claimed and sent', j.tried === 1 && j.sent === 1 && q && /notified_at=is\.null/.test(q.u) && /received_at=gte\./.test(q.u) && /received_at=lte\./.test(q.u) && w.calls.some((c) => c.method === 'PATCH' && /id=eq\.r7&notified_at=is\.null/.test(c.u)), [j, q && q.u]);
    w = world({ prefs: prefsOn });
    let res = await onRequest({ request: req({ op: 'retry' }), env: envS });
    check('retry without the secret: 403', res.status === 403);
    const envNo = { ...env }; delete envNo.TRUSTEE_NOTIFY_SECRET;
    res = await onRequest({ request: req({ op: 'retry' }), env: envNo });
    check('retry when no secret is configured on the server: 403 (never open)', res.status === 403);
    w = world({ prefs: null });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('no recipient configured: nothing tried', j.skipped === 'no recipient configured', j); }

  // 15/10/2026 (review: "no data that disappears"): the trigger hangs up at 8s,
  // so the answer goes back right after the claim and the sending runs in
  // waitUntil; a run cut even so is found by the sweep and sent again, once.
  console.log('\n11. answer at once, send in waitUntil; a run cut after the claim is sent again');
  { const envS = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec' }, hs = { 'x-notify-secret': 'nsec' };
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    let w = world({ row: fresh(), prefs: prefsOn });
    const later = [];
    let r = await onRequest({ request: req({ id: 'r1' }, hs), env: envS, waitUntil: (p) => later.push(p) });
    let j = await r.json();
    check('with waitUntil: 202 right after the claim, the sending handed to waitUntil', r.status === 202 && j.ok && j.accepted && later.length === 1 && w.st.claimed, [r.status, j, later.length]);
    await Promise.all(later);
    check('...and waitUntil sends and logs it', w.calls.some((c) => c.u.includes('graph.facebook.com')) && (w.st.logs || []).some((l) => l.channel === 'whatsapp' && l.payload.id === 'r1'), (w.st.logs || []).map((l) => l.channel));
    // the cut: the claim is written, then nothing after it answers
    w = world({ row: fresh(), prefs: prefsOn, cut: true });
    const held = [];
    r = await onRequest({ request: req({ id: 'r1' }, hs), env: envS, waitUntil: (p) => held.push(p) });
    await new Promise((res) => setTimeout(res, 20));
    check('cut after the claim: claimed, nothing sent, nothing logged, nothing noted', r.status === 202 && w.st.claimed && !w.calls.some((c) => /facebook|resend/.test(c.u)) && !(w.st.logs || []).length && !(w.st.state || {}).notify_fail, w.calls.map((c) => c.u));
    // 6 minutes later: the row has notified_at, no log line, no fail-map entry
    const claimedRow = Object.assign(fresh(), { notified_at: ago(6) });
    w = world({ prefs: prefsOn, stale: [claimedRow] });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    const q = w.calls.find((c) => /trustee_reports\?ok=eq\.false&notified_at=not\.is\.null/.test(c.u));
    check('the sweep’s third pass sends it again', j.tried === 1 && j.resent === 1 && j.sent === 1 && (w.st.logs || []).some((l) => l.channel === 'whatsapp' && l.payload.id === 'r1'), j);
    check('...it asks only for rows claimed over 5 minutes ago, within the 48 h window', q && /notified_at=lt\./.test(q.u) && /received_at=gte\./.test(q.u), q && q.u);
    check('...and does not claim it again (it is already claimed)', !w.calls.some((c) => c.method === 'PATCH' && /trustee_reports/.test(c.u)), w.calls.filter((c) => c.method === 'PATCH').map((c) => c.u));
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('the next tick finds its log line and leaves it: sent once', j.tried === 0 && w.calls.filter((c) => c.u.includes('api.resend.com')).length === 1, j);
    w = world({ prefs: prefsOn, stale: [claimedRow] });
    w.st.logs = [{ event_type: 'trustee_hazard', channel: 'email', payload: { id: 'r1' } }];
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('a claimed row with a "sent" log line is never sent again', j.tried === 0, j);
    w = world({ prefs: prefsOn, stale: [claimedRow] });
    w.st.logs = [{ event_type: 'trustee_hazard', channel: 'capped', payload: { id: 'r1', n: 16 } }];
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('...nor one the daily cap held back', j.tried === 0, j);
    w = world({ prefs: prefsOn, stale: [claimedRow], state: { notify_fail: JSON.stringify({ 'trustee_reports:r1': { tries: 1, last: ago(5) } }) } });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('...nor one on the fail map (that pass has its own 15-minute clock)', j.tried === 0, j);
    w = world({ prefs: prefsOn, stale: [claimedRow], logReadFail: true });
    j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envS })).json();
    check('the log cannot be read: nothing is resent (no guessing)', j.tried === 0 && j.log_read_failed, j);
  }

  console.log('\n12. six alerts waiting: at most 50 subrequests a run, none lost, none twice');
  { const envO = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs' }, hs = { 'x-notify-secret': 'nsec' };
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    // the heaviest path: dedicated template missing, photo signed, Outlook token
    // expired (refresh) and Outlook refusing, so Resend as well
    const six = [1, 2, 3, 4, 5, 6].map((i) => Object.assign(fresh(), { id: 'r' + i, ts: ago(10 + i) }));
    const w = world({ prefs: prefsOn, lost: six, tokenExpired: true, outlookFail: true });
    const per = [];
    for (let run = 0; run < 6; run++) {
      const n0 = w.calls.length;
      const j = await (await onRequest({ request: req({ op: 'retry' }, hs), env: envO })).json();
      per.push(w.calls.length - n0);
      if (!j.tried) break;
    }
    const sentIds = (w.st.logs || []).filter((l) => l.channel === 'email').map((l) => l.payload.id);
    check('no run makes more than 50 subrequests', per.every((n) => n <= 50), per);
    check('all six are sent within a few ticks', six.every((r) => sentIds.includes(r.id)), sentIds);
    check('...each exactly once', sentIds.length === 6 && new Set(sentIds).size === 6, sentIds);
  }
  { // a failure noted in a run is kept even when that run is cut later
    const envS = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec' }, hs = { 'x-notify-secret': 'nsec' };
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    const two = [1, 2].map((i) => Object.assign(fresh(), { id: 'q' + i, ts: ago(10 + i), photo_url: null }));
    const w = world({ prefs: prefsOn, lost: two, metaFail: true, resendOk: false });
    // the second hazard's first Meta call never answers: the run dies there
    let metaCalls = 0; const f0 = globalThis.fetch;
    globalThis.fetch = (u, i) => { if (String(u).includes('graph.facebook.com') && ++metaCalls === 2) return new Promise(() => {}); return f0(u, i); };
    onRequest({ request: req({ op: 'retry' }, hs), env: envS });
    await new Promise((res) => setTimeout(res, 50));
    globalThis.fetch = f0;
    const m = JSON.parse((w.st.state || {}).notify_fail || '{}');
    check('the fail map is written after each hazard, not only at the end of the run', m['trustee_reports:q1'] && m['trustee_reports:q1'].tries === 1, m);
  }

  console.log('\n13. two sweeps at once: one send');
  { const envS = { ...env, TRUSTEE_NOTIFY_SECRET: 'nsec' }, hs = { 'x-notify-secret': 'nsec' };
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    const row0 = Object.assign(fresh(), { notified_at: ago(20) });
    const w = world({ row: row0, prefs: prefsOn, state: { notify_fail: JSON.stringify({ 'trustee_reports:r1': { tries: 1, last: ago(16) } }) } });
    const [a, b] = await Promise.all([onRequest({ request: req({ op: 'retry' }, hs), env: envS }), onRequest({ request: req({ op: 'retry' }, hs), env: envS })]);
    const [ja, jb] = [await a.json(), await b.json()];
    const mails = w.calls.filter((c) => c.u.includes('api.resend.com')).length;
    check('the same due retry, two sweeps at once: one email, one WhatsApp', mails === 1 && (w.st.logs || []).filter((l) => l.channel === 'whatsapp' && l.event_type !== 'wa_out').length === 1, [mails, ja, jb]);
    // 08/12/2026: with one await less in the send (no close token), the first sweep can finish before the second starts;
    // the second then finds nothing due. Either way no second mail (checked above).
    check('...the second one says the lease was held, or found nothing left to send', ja.busy === true || jb.busy === true || ja.tried === 0 || jb.tried === 0, [ja, jb]);
    check('...the entry is off the fail map and the lease is free again', !JSON.parse(w.st.state.notify_fail)['trustee_reports:r1'] && !w.st.state.notify_retry_lock, w.st.state);
  }

  console.log('\n13b. every outbound call of the function has a deadline');
  { const w = world({ row: fresh(), prefs: prefsOn });
    await onRequest({ request: req({ id: 'r1' }), env });
    const own = w.calls.filter((c) => /\/rest\/v1\/(trustee_reports|near_miss|notification_prefs|notifications_log|trustee_tasks)|\/storage\/v1\/|graph\.facebook\.com|api\.resend\.com/.test(c.u));
    check('DB, photo link, Meta and Resend calls all carry an AbortSignal', own.length >= 8 && own.every((c) => c.signal && typeof c.signal.aborted === 'boolean'), own.filter((c) => !c.signal).map((c) => c.u));
  }
  console.log('\n14. the date in the mail is DD/MM/YYYY');
  { const w = world({ row: fresh(), prefs: prefsOn });
    await onRequest({ request: req({ id: 'r1' }), env });
    const resend = w.calls.find((c) => c.u.includes('api.resend.com'));
    check('2026-09-19 is shown as 19/09/2026', resend && /19\/09\/2026/.test(resend.body.html) && !/2026-09-19/.test(resend.body.html), resend && resend.body.html.match(/<strong>[^<]*<\/strong> [^<]*2026[^<]*/));
    const w2 = world({});
    await onRequest({ request: req({ test: true, email: true, email_to: 'me@tapugan.co.il' }, { Authorization: 'Bearer good' }), env });
    const e2 = w2.calls.find((c) => c.u.includes('api.resend.com'));
    check('...and in the test mail too', e2 && /\d{2}\/\d{2}\/\d{4}/.test(e2.body.html) && !/\d{4}-\d{2}-\d{2}/.test(e2.body.html), e2 && e2.body.html.slice(0, 200));
  }

  console.log('\n15. no raw Hebrew in the JS strings of the function (repo rule 1)');
  { const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../../functions/api/trustee-notify.js', import.meta.url), 'utf8');
    const bad = src.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => !/^\s*\/\//.test(l) && /[֐-׿]/.test(l.replace(/\s\/\/\s.*$/, '')));
    check('no line of code carries a raw Hebrew character (comments may)', !bad.length, bad.slice(0, 3).map(([n]) => n));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });

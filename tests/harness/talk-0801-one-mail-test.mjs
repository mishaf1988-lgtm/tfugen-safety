// One mail per digital training, not one per signer (02/12/2026, Michael on WhatsApp after the forklift training:
// two workers signed one after the other on one phone, and two mails "form 08.01" came at 12:41 and 12:42).
// After a signature the form is filed at once and a note is left in server_state; the five-minute watch
// (wa-morning -> talk.js digital0801MailStep) mails it once nobody signed for F0801_MAIL_QUIET_MS.
import { onRequest, makeTalkToken, fileDigital0801, file0801, digital0801MailStep, f0801MailPick, f0801MailWait, f0801MailKey, digital0801AlertText, f0801SettleValue, f0801QueueWrite, f0801MidWay, talkSignedText, f0801Told, talkCloseFile, F0801_MAIL_QUIET_MS, F0801_MAIL_TRIES } from './_build/talk.mjs';
import { talkCloseAskWhy } from './_build/routine-db.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const URL0 = 'https://tapugan-safety.pages.dev/api/talk';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 'm', WEEKEND_QUIET: 'off' };
const VID = SB + '/storage/v1/object/public/incidents-photos/talkvid-1.mp4';
// 24/12/2026: the ten-minute mail stays only for a field training; annual and quality mail at the close (the last section).
const T = { id: 'a1', d: '2026-12-01', title: 'נהיגה בטוחה במלגזה', body: 'x', s: 'פורסמה', trainer: 'מיכאל', trainer_qual: 'ממונה', trainer_signed_at: '2026-12-01T07:00:00Z', dur: '30', subjects: 'מלגזה', kind: 'field', dept: 'חשמל', video_url: VID };
const w = { talk: T, reads: [], st: new Map(), puts: [], mails: [], gets: [], mailFail: false, stFail: false, readsFail: false };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/toolbox_talks') && m === 'PATCH') { Object.assign(w.talk, JSON.parse(init.body)); return json([w.talk]); }
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json(w.talk ? [w.talk] : []);
  if (u.startsWith(SB + '/rest/v1/emp')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json([{ id: 'e1', n: 'אחמד כהן', dep: 'ייצור', eid: '7777777' }]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) {
    if (m === 'POST') { w.reads.push({ id: 'r' + w.reads.length, emp_name: 'עובד ' + w.reads.length, sig_url: null, read_at: new Date().toISOString() }); return new Response(null, { status: 201 }); }
    if (/select=id,emp_name/.test(u)) { if (w.readsFail) return json({ error: 'down' }, 500); const out = json(w.reads); if (w.growAfter !== undefined && --w.growAfter < 0) { w.growAfter = undefined; w.reads.push({ id: 'r' + w.reads.length, emp_name: 'עובד ' + w.reads.length, sig_url: null, read_at: new Date().toISOString() }); } return out; }
    return json([]);
  }
  if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET' && /key=like\./.test(u)) { const lt = Date.parse(decodeURIComponent(/updated_at=lt\.([^&]+)/.exec(u)[1])), gt = Date.parse(decodeURIComponent(/updated_at=gt\.([^&]+)/.exec(u)[1]));
      return json([...w.st.entries()].filter(([k, v]) => k.startsWith('talk_0801_mail_') && Date.parse(v.at) < lt && Date.parse(v.at) > gt && (!/value=not\.like/.test(u) || !/"sent"/.test(v.value))).map(([k, v]) => ({ key: k, value: v.value, updated_at: v.at }))); }
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = w.st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const body = JSON.parse((init && init.body) || '[]'); const rec = Array.isArray(body) ? body[0] : body;
    if (m === 'POST') { if (/ignore-duplicates/.test(JSON.stringify(init.headers)) && w.st.has(rec.key)) return json([]); w.st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    if (m === 'PATCH') { if (w.stFail) return json({ error: 'down' }, 500); const cur = w.st.get(key); if (!cur) return json([]); cur.value = rec.value; cur.at = rec.updated_at; return json([rec]); }
  }
  if (u.includes('graph.microsoft.com')) {
    if (/\/sendMail$/.test(u)) { if (w.mailFail) return json({ error: { message: 'down' } }, 503); w.mails.push(JSON.parse(init.body)); if (w.lateSign) { w.lateSign = false; w.reads.push({ id: 'late', emp_name: 'מאחר', sig_url: null, read_at: new Date().toISOString() }); } return new Response(null, { status: 202 }); }
    if (m === 'PUT') { w.puts.push(decodeURIComponent(u)); return json({ webUrl: 'https://od/f', size: 10 }); }
    if (m === 'POST' && /\/content$/.test(u)) return json({ error: 'pdf' }, 500);
    if (m === 'GET' && /:\/content/.test(u)) { w.gets.push(decodeURIComponent(u)); return new Response(new Uint8Array([1, 2, 3]), { status: 200 }); }
    return json({ error: 'no' }, 404);
  }
  if (u.includes('notification_prefs')) return json(w.wa ? [{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }] : []);
  if (u.startsWith(SB + '/rest/v1/notifications_log')) return m === 'GET' ? json([]) : json([], 201);
  if (u.includes('graph.facebook.com') && w.wa) { if (w.waFail) return json({ error: { message: 'down' } }, 500); w.wa.push(JSON.parse(init.body).text ? JSON.parse(init.body).text.body : init.body); return json({ messages: [{ id: 'wamid.1' }] }); }
  if (u.includes('graph.facebook.com') || u.includes('notification_prefs')) return json([]);
  return json({ error: 'unexpected ' + u }, 599);
};
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
const SIG = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
const post = async () => { const k = await makeTalkToken(ENV, 'a1'); const fd = new FormData(); for (const [a, b] of Object.entries({ k, l: 'he', emp: 'e1', oname: 'דני חדש', oid: '3333333', idep: 'אריזה', ok: '1', sig: SIG })) fd.append(a, b); return onRequest({ request: new Request(URL0, { method: 'POST', body: fd, headers: { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile' } }), env: ENV }); };
const age = (ms) => { for (const v of w.st.values()) v.at = new Date(Date.now() - ms).toISOString(); };

(async () => {
  console.log('\n1. pure parts');
  check('a sent note is passed over, the next one is picked', f0801MailPick([{ key: 'k1', value: JSON.stringify({ id: 'a', folder: 'f', name: 'n', sent: 'x' }) }, { key: 'k2', value: JSON.stringify({ id: 'b', folder: 'f', name: 'n' }) }]).key === 'k2');
  check('a broken note: nothing', f0801MailPick([{ key: 'k', value: '{x' }]) === null && f0801MailPick(null) === null);
  const now = Date.parse('2026-12-02T11:00:00Z');
  check('no newer signer: no wait', !f0801MailWait({ n: 2 }, [{ read_at: '2026-12-02T10:59:00Z' }, {}], now));
  check('a newer signer two minutes ago: wait', f0801MailWait({ n: 1 }, [{ read_at: '2026-12-02T10:40:00Z' }, { read_at: '2026-12-02T10:58:00Z' }], now));
  check('a newer signer long ago (its filing failed): no wait, the filed form goes out', !f0801MailWait({ n: 1 }, [{ read_at: '2026-12-02T09:00:00Z' }, { read_at: '2026-12-02T09:01:00Z' }], now));
  check('the key keeps only safe characters', f0801MailKey('vid-20261201-pt8t') === 'talk_0801_mail_vid-20261201-pt8t' && f0801MailKey('a,b(c)') === 'talk_0801_mail_abc');
  check('quiet time is ten minutes', F0801_MAIL_QUIET_MS === 600000);
  check('deferred mail is not an alert after a signature', digital0801AlertText(T, { url: 'https://x', mailed: false, deferred: true }) === null);
  check('queue note write failed (deferred): alert (retro 03/12/2026)', !!digital0801AlertText(T, { url: 'https://x', mailed: false, deferred: true, queueErr: 'sb 500' }));

  console.log('\n1b. annual / quality: signatures file the form and mail nothing; one mail on request or at the close (24/12/2026)');
  for (const kind of ['annual', 'quality']) {
    w.talk = { ...T, kind, dept: null }; w.st.clear(); w.reads = []; w.mails = []; w.puts = [];
    const s1 = await post(); const s2 = await post();
    check(kind + ': two signatures saved, the form filed each time', s1.status === 200 && s2.status === 200 && w.puts.filter((p) => /08\.01\.(pdf|html)/.test(p)).length >= 2, w.puts);
    check(kind + ': the note waits, inside the quiet time nothing goes', w.st.has('talk_0801_mail_a1') && (await digital0801MailStep(ENV)) === null);
    age(F0801_MAIL_QUIET_MS + 60000); w.wa = []; w.st.set('wa_owner_in_at', { value: new Date().toISOString(), at: new Date().toISOString() });
    const wa1 = await digital0801MailStep(ENV);
    check(kind + ': ten quiet minutes: one WhatsApp with both names and the total, no mail', wa1 && wa1.told && w.mails.length === 0 && w.wa.length === 1 && /סיימו עכשיו: עובד 0, עובד 1/.test(w.wa[0]) && /סך הכול עברו: 2/.test(w.wa[0]), [wa1, w.wa]);
    check(kind + ': the next tick: nothing more', (await digital0801MailStep(ENV)) === null && w.wa.length === 1);
    await new Promise((r) => setTimeout(r, 5)); await post(); age(F0801_MAIL_QUIET_MS + 60000); await digital0801MailStep(ENV);
    check(kind + ': a third worker: only the new name, total 3', w.wa.length === 2 && /סיימו עכשיו: עובד 2$/.test(w.wa[1]) && /עברו: 3/.test(w.wa[1]), w.wa);
    await new Promise((r) => setTimeout(r, 5)); await post(); age(F0801_MAIL_QUIET_MS + 60000); w.waFail = true; const wf = await digital0801MailStep(ENV); w.waFail = false;
    age(F0801_MAIL_QUIET_MS + 60000); await digital0801MailStep(ENV);
    check(kind + ': a failed WhatsApp is sent at the next try, with that name', wf && wf.told === false && w.wa.length === 3 && /עובד 3$/.test(w.wa[2]), [wf, w.wa]);
    const now1 = await fileDigital0801(ENV, 'a1');
    check(kind + ': on request: one mail with everyone (4)', now1.mailed && w.mails.length === 1 && /: 4</.test(w.mails[0].message.body.content), now1);
  }
  for (const mode of ['ok', 'mail fails, then again']) {
    w.talk = { ...T, kind: 'annual', dept: null, closed_at: null, form_at: null }; w.st.clear(); w.reads = []; w.mails = []; await post(); await post();
    w.mailFail = mode !== 'ok'; let c = await talkCloseFile(ENV, 'a1'); w.mailFail = false;
    if (mode !== 'ok') { check('close, the mail fails: closed, said so, form_at empty', c.closed_at && c.mailed === false && c.retry && w.talk.closed_at && !w.talk.form_at, c); c = await talkCloseFile(ENV, 'a1'); }
    check('close (' + mode + '): closed, one mail with everyone, form_at written', c.mailed && c.n === 2 && w.talk.closed_at && w.talk.first_closed_at && w.talk.form_at && w.mails.length === 1, [c, w.mails.length]);
    check('close again: already, no second mail', (await talkCloseFile(ENV, 'a1')).already === true && w.mails.length === 1);
  }
  { w.talk = { ...T, kind: 'annual', dept: null, closed_at: null, form_at: null }; w.st.clear(); w.reads = []; w.mails = []; await post();
    const two = await Promise.all([talkCloseFile(ENV, 'a1'), talkCloseFile(ENV, 'a1')]);
    check('two closes at once: one mail', w.mails.length === 1 && two.filter((x) => x.mailed).length === 1, two);
    w.talk.closed_at = null; w.talk.form_at = null; w.st.clear(); w.mails = []; w.lateSign = true;
    const l1 = await talkCloseFile(ENV, 'a1'); check('a signature saved while the form is mailed: retry, form_at empty', l1.retry && l1.n === 2 && l1.in_form === 1 && !w.talk.form_at, l1);
    const l2 = await talkCloseFile(ENV, 'a1'); check('the same call again: the form with both', l2.mailed && l2.n === 2 && !l2.retry && w.talk.form_at, l2); }
  w.talk = { ...T }; check('a field training is not closed this way', !!(await talkCloseFile(ENV, 'a1')).error && !w.talk.closed_at);
  { const t = 'נהיגה בטוחה במלגזה: הכללים והחוק - הדרכה שנתית לשנת 2027', o = ['עבודה בגובה'], m = (...x) => x.map((text) => ({ text }));
    check('his words that close (4)', [talkCloseAskWhy(m('תסגור את הדרכת המלגזה'), t, o), talkCloseAskWhy(m('סגור הדרכה'), t, []), talkCloseAskWhy(m('מלגזה', 'לסגור את ההדרכה'), t, o), talkCloseAskWhy(m('כן', 'סגור את המלגזה'), t, o)].every((x) => x === null));
    check('and that do not (12)', [talkCloseAskWhy(m('סגור את ההדרכה של הגובה', 'כמה חתמו על נהיגה בטוחה במלגזה'), t, o), talkCloseAskWhy(m('אני אגיד לך מתי לסגור את הדרכת המלגזה'), t, []), talkCloseAskWhy(m('השער סגור'), t, []), talkCloseAskWhy(m('סגור את המפגע'), t, []), talkCloseAskWhy(m('לסגור את המלגזה?'), t, []), talkCloseAskWhy(m('סגור את ההדרכה', 'כמה חתמו על מלגזה'), t, o), talkCloseAskWhy([], t, []), talkCloseAskWhy(m('מה עם המלגזה'), t, []), talkCloseAskWhy(m('אל תסגור את המלגזה'), t, []), talkCloseAskWhy(m('לא, חכה', 'סגור את המלגזה'), t, []), talkCloseAskWhy(m('סגור את ההדרכה'), t, o), talkCloseAskWhy([{ text: 'סגור את המלגזה', forwarded: 'true' }], t, [])].every((x) => typeof x === 'string'));
    // both columns: what must be asked back, and his plain wordings that must close (retro 24/12/2026)
    check('asked back (13)', ['ואל תסגור את המלגזה', 'שלא תסגור את המלגזה', 'אסור לסגור את המלגזה', 'אין לסגור את המלגזה', 'טרם לסגור את המלגזה', 'תשלח לי את הטופס של המלגזה בלי לסגור את ההדרכה', 'תסגור את המלגזה בשבוע הבא', 'תסגור את המלגזה מחרתיים', 'תסגור את המלגזה בסוף השבוע', 'לסגור את המלגזה רק אחרי שיוסי חותם', 'סגור את הליקוי ברמפה של המלגזה', 'סגור את התקלות במלגזה', 'סגור את המשימות של המלגזה'].filter((x) => typeof talkCloseAskWhy(m(x), t, []) !== 'string').length === 0);
    check('closes (4)', ['תסגור את הדרכת המלגזה', 'לסגור את ההדרכה של המלגזות ולשלוח את הטופס', 'תסגור את ההדרכה לשנה הבאה של המלגזה', 'בבקשה תסגור את הדרכת המלגזה עכשיו'].filter((x) => talkCloseAskWhy(m(x), t, []) !== null).length === 0, ['תסגור את הדרכת המלגזה', 'לסגור את ההדרכה של המלגזות ולשלוח את הטופס', 'תסגור את ההדרכה לשנה הבאה של המלגזה', 'בבקשה תסגור את הדרכת המלגזה עכשיו'].filter((x) => talkCloseAskWhy(m(x), t, []) !== null)); }
  check('text: 20 names are cut to 15 and "more 5"; a broken told note tells everyone', /ועוד 5/.test(talkSignedText({ title: 'x' }, Array.from({ length: 20 }, (_, i) => ({ emp_name: 'א' + i, read_at: '2026-12-24T08:00:00Z' })), null)) && Object.keys(f0801Told('{')).length === 0);
  { const V = { ...T, kind: 'annual' }, src = fs.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8');
    check('a form produced while the training is open does not stop the "still open" warning; closed, field or no video: as before', f0801MidWay(V) === true && !f0801MidWay({ ...V, closed_at: 'x' }) && !f0801MidWay({ ...V, kind: 'field' }) && !f0801MidWay({ ...V, video_url: null }));
    check('the one mail failed: an alert is worded', /08\.01/.test(digital0801AlertText(V, { url: 'https://x', mailed: false, mailErr: 'outlook 503' }) || ''));
    check('the alert runs on all three ways out: the browser form, the server form, the close', (src.match(/await f0801MailFailed\(env, t(?: \|\| talk)?, (?:out|filed)\);/g) || []).length === 3); }
  w.talk = T; w.st.clear(); w.reads = []; w.mails = []; w.puts = [];

  console.log('\n2. two workers one after the other on one phone (the forklift training, 02/12/2026)');
  const r1 = await post(); const r2 = await post();
  check('both signatures saved', r1.status === 200 && r2.status === 200, [r1.status, r2.status]);
  check('the form is filed after each signature (same folder)', w.puts.filter((p) => /08\.01\.(pdf|html)/.test(p) && /עובד חדש בתחום/.test(p)).length >= 2, w.puts);
  check('no mail at signing', w.mails.length === 0, w.mails.length);
  const note = JSON.parse(w.st.get('talk_0801_mail_a1').value);
  check('one note for the training, with both signers', note.n === 2 && note.id === 'a1' && /08\.01\./.test(note.name), note);
  check('inside the quiet time: the watch mails nothing', (await digital0801MailStep(ENV)) === null && w.mails.length === 0);
  age(F0801_MAIL_QUIET_MS + 60000);
  const g0 = w.gets.length; const s1 = await digital0801MailStep(ENV);
  check('ten quiet minutes later: one mail, "signed: 2", with the filed file attached', s1 && s1.mailed && w.mails.length === 1 && /: 2</.test(w.mails[0].message.body.content) && w.mails[0].message.attachments.length === 1 && w.gets.length === g0 + 1 && /08\.01\.html:\/content$/.test(w.gets[g0]), [s1, w.mails.length, w.gets.length, w.mails[0] && w.mails[0].message.body.content.slice(0, 300)]);
  check('the mail goes to the connected account', w.mails[0].message.toRecipients[0].emailAddress.address === 'me@x.co');
  check('the next tick: no second mail', (await digital0801MailStep(ENV)) === null && w.mails.length === 1);

  console.log('\n3. a later signer gets one more mail, with everyone');
  await post(); age(F0801_MAIL_QUIET_MS + 60000);
  await digital0801MailStep(ENV);
  check('third signer: one more mail, "signed: 3"', w.mails.length === 2 && /: 3</.test(w.mails[1].message.body.content));

  console.log('\n4. closed in the app, or mail failing');
  await post(); age(F0801_MAIL_QUIET_MS + 60000);
  w.talk = Object.assign({}, T, { closed_at: '2026-12-02T10:00:00Z' });
  const sc = await digital0801MailStep(ENV);
  check('closed in the app (the close mailed its own): no mail, the note is done', sc && sc.skip === 'closed' && w.mails.length === 2 && JSON.parse(w.st.get('talk_0801_mail_a1').value).sent);
  w.talk = T; await post(); age(F0801_MAIL_QUIET_MS + 60000); w.mailFail = true;
  let last; for (let i = 0; i < F0801_MAIL_TRIES + 1; i++) { last = await digital0801MailStep(ENV); age(F0801_MAIL_QUIET_MS + 60000); }
  const fn = JSON.parse(w.st.get('talk_0801_mail_a1').value);
  check('a failing mail is tried again ten minutes later, ' + F0801_MAIL_TRIES + ' times, then given up (no endless retries)', fn.tries === F0801_MAIL_TRIES && fn.failed && last === null, fn);
  w.mailFail = false;

  console.log('\n4b. retro 03/12/2026: a failed write or read must not end in a second mail');
  w.st.clear(); w.reads = []; w.mails = [];
  await post(); age(F0801_MAIL_QUIET_MS + 60000);
  w.readsFail = true;
  const sr = await digital0801MailStep(ENV);
  check('reading the signers failed: the watch waits, no blind mail, the note is untouched', sr && sr.wait && sr.readErr && w.mails.length === 0 && !JSON.parse(w.st.get('talk_0801_mail_a1').value).sent, sr);
  w.readsFail = false; w.stFail = true;
  const sw = await digital0801MailStep(ENV);
  check('the note write failed (the claim): no mail at all, so none can repeat', sw && sw.wait && w.mails.length === 0, sw);
  w.stFail = false;
  const sg = await digital0801MailStep(ENV);
  check('the write works again: exactly one mail', sg && sg.mailed && w.mails.length === 1, sg);
  for (let i = 0; i < 3; i++) { age(F0801_MAIL_QUIET_MS + 60000); await digital0801MailStep(ENV); }
  check('five ticks later still one mail (the note is claimed before the mail)', w.mails.length === 1, w.mails.length);
  check('a mail that fails gives the claim back (tries 1, not sent)', await (async () => { w.st.clear(); w.reads = []; w.mails = []; await post(); age(F0801_MAIL_QUIET_MS + 60000); w.mailFail = true; await digital0801MailStep(ENV); w.mailFail = false; const v = JSON.parse(w.st.get('talk_0801_mail_a1').value); return v.tries === 1 && !v.sent && !v.claim; })());

  { const talkSrc = fs.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8');
    check('the sent notes are filtered in the query', /value=not\.like\.' \+ encodeURIComponent\('\*"sent"\*'\)/.test(talkSrc));
    check('the deferred mail uses the name OneDrive gave (a rename), not the planned one', /if \(filed\.name\) out\.name = filed\.name;/.test(talkSrc)); }
  console.log('\n5. on request, and the wiring');
  const before = w.mails.length;
  await fileDigital0801(ENV, 'a1');
  check('routine-db talk_file0801 (no defer) still mails at once', w.mails.length === before + 1);
  const talk = fs.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8');
  const wm = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
  check('after a signature: filed with defer, the result still reaches the alert', /fileDigital0801\(env, talk\.id, undefined, \{ defer: true \}\)\.catch\(\(\) => null\)\.then\(\(res\) => digital0801Alert\(env, talk, res\)\)/.test(talk));
  check('the five-minute watch runs the mail step', /export async function watch[\s\S]{0,3000}digital0801MailStep\(env, now\.getTime\(\)\)/.test(wm));

  console.log('\n6. a mail at once after a signature: the watch does not mail it again (deep review 09/12/2026)');
  check('settle: a note of n or fewer signers is marked sent', JSON.parse(f0801SettleValue(JSON.stringify({ id: 'a', n: 2 }), 2, 'X')).sent === 'X' && !!f0801SettleValue(JSON.stringify({ id: 'a', n: 1 }), 2, 'X'));
  check('queue: a slower signer (n=5) does not overwrite a note of n=6 or a sent note of n=5; a new, older or unreadable note is replaced (retro 10/12/2026)', !f0801QueueWrite(JSON.stringify({ n: 6 }), 5) && !f0801QueueWrite(JSON.stringify({ n: 5, sent: 'X' }), 5) && f0801QueueWrite(JSON.stringify({ n: 4, sent: 'X' }), 5) && f0801QueueWrite(JSON.stringify({ n: 5 }), 5) && f0801QueueWrite(undefined, 5) && f0801QueueWrite('{x', 5));
  check('settle: a newer signer\'s note (more than n), a sent note, no note: left alone', f0801SettleValue(JSON.stringify({ id: 'a', n: 3 }), 2, 'X') === null && f0801SettleValue(JSON.stringify({ id: 'a', n: 1, sent: 'Y' }), 2, 'X') === null && f0801SettleValue(undefined, 2, 'X') === null && f0801SettleValue('{x', 2, 'X') === null);
  w.st.clear(); w.reads = []; w.mails = [];
  await post();
  check('signature: no mail, a note is waiting', w.mails.length === 0 && !JSON.parse(w.st.get('talk_0801_mail_a1').value).sent);
  const rd = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  check('routine-db talk_file0801 calls fileDigital0801 (no defer)', /body\.op === 'talk_file0801'[\s\S]{0,800}await fileDigital0801\(env, id\);/.test(rd));
  const now1 = await fileDigital0801(ENV, 'a1');
  check('"send me the form now": one mail at once', now1.mailed && w.mails.length === 1, now1);
  check('the note is marked sent by the mail at once', !!JSON.parse(w.st.get('talk_0801_mail_a1').value).sent);
  age(F0801_MAIL_QUIET_MS + 60000);
  check('ten quiet minutes later: the watch sends no second mail', (await digital0801MailStep(ENV)) === null && w.mails.length === 1, w.mails.length);
  await post();
  const nb = w.mails.length; age(F0801_MAIL_QUIET_MS + 60000);
  const s6 = await digital0801MailStep(ENV);
  check('a later signer after the mail at once: one more mail, with everyone', s6 && s6.mailed && s6.n === 2 && w.mails.length === nb + 1, s6);

  console.log('\n7. the siblings: the app\'s "form 08.01 with all signers" button mails at once too');
  w.st.clear(); w.reads = []; w.mails = [];
  await post();
  const fb = await file0801(ENV, T, w.reads.map((x) => Object.assign({ dept: null, id_no: null }, x)));
  check('server-built button: one mail at once, the waiting note marked sent', fb.mailed && w.mails.length === 1 && !!JSON.parse(w.st.get('talk_0801_mail_a1').value).sent, fb);
  age(F0801_MAIL_QUIET_MS + 60000);
  check('server-built button: no second mail from the watch', (await digital0801MailStep(ENV)) === null && w.mails.length === 1, w.mails.length);
  check('browser-built button (form0801Upload) settles the note after its mail', /export async function form0801Upload[\s\S]{0,2500}await fileForm0801\(env, t, hb[^\n]*\n\s*await f0801SettleSafe\(env, t, reads\.length, undefined, out\);/.test(talk));
  check('settle only after the mail went out, only a digital training', /if \(!out \|\| !out\.mailed \|\| !talk \|\| !talk\.id \|\| !isDigital\(talk\)\) return;/.test(talk));

  console.log('\n8. two signers almost together: no false alert, no older form over the newer one (deep review 16/12/2026)');
  w.st.clear(); w.reads = []; w.mails = [];
  for (let i = 0; i < 5; i++) w.reads.push({ id: 'r' + i, emp_name: 'עובד ' + i, sig_url: null, read_at: new Date().toISOString() });
  w.st.set('talk_0801_mail_a1', { value: JSON.stringify({ id: 'a1', folder: 'f', name: 'n', n: 6 }), at: new Date().toISOString() });
  const h5 = await fileDigital0801(ENV, 'a1', undefined, { defer: true });
  check('the slow signer (5) meets a note of 6: held on purpose, not a queue error', !h5.queueErr && h5.queueHeld === true, h5);
  check('the note of 6 stays', JSON.parse(w.st.get('talk_0801_mail_a1').value).n === 6);
  check('no WhatsApp alert to Michael (the mail with 6 does go out)', digital0801AlertText(T, h5) === null, digital0801AlertText(T, h5));
  w.st.set('talk_0801_mail_a1', { value: JSON.stringify({ id: 'a1', folder: 'f', name: 'n', n: 5, sent: 'X' }), at: new Date().toISOString() });
  const hs = await fileDigital0801(ENV, 'a1', undefined, { defer: true });
  check('a note of 5 already sent: held, no alert', !hs.queueErr && hs.queueHeld && digital0801AlertText(T, hs) === null, hs);
  w.st.set('talk_0801_mail_a1', { value: JSON.stringify({ id: 'a1', folder: 'f', name: 'n', n: 4 }), at: new Date().toISOString() });
  w.stFail = true;
  const hf = await fileDigital0801(ENV, 'a1', undefined, { defer: true });
  w.stFail = false;
  check('a real failed write is still a queue error, and the form is mailed at once in its place (24/12/2026)', /queue 500/.test(hf.queueErr || '') && !hf.queueHeld && hf.mailed && !hf.deferred && digital0801AlertText(T, hf) === null, hf);
  const folderPuts = () => w.puts.filter((p) => /הדרכה שנתית/.test(p)).length;
  const fp0 = folderPuts(); w.growAfter = 0;
  const hg = await fileDigital0801(ENV, 'a1', undefined, { defer: true });
  check('a signature arrives while the form is built: this (older) form is not put in the folder', hg.skipped && hg.error === 'newer signature' && folderPuts() === fp0, [hg, folderPuts(), fp0]);
  check('and no alert for it', digital0801AlertText(T, hg) === null);
  check('the newer-signature check sits right before the folder put (after the PDF)', /if \(opts && opts\.gate && await opts\.gate\(\)\) \{ out\.skipped = true; return out; \}\n\s*const folder = f0801Folder/.test(fs.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8')));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

// The waiting note of form 08.01 could not be written (24/12/2026): the form was filed, and nobody would ever mail it. Now
// it is mailed at once. Through the real way in: a worker's signature (onRequest), not a call to the inner function, so the
// wiring itself is proven. An annual / quality training has no mail before its close: there Michael gets a WhatsApp.
import { onRequest, makeTalkToken, digital0801MailStep, F0801_MAIL_QUIET_MS } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', GR = 'https://graph.' + 'microsoft.com/v1.0/me/', URL0 = 'https://tapugan-safety.pages.dev/api/talk';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 'm', WEEKEND_QUIET: 'off' };
const T = { id: 'a1', d: '2026-12-01', title: 'מלגזה', body: 'x', s: 'פורסמה', trainer: 'm', trainer_qual: 'q', trainer_signed_at: '2026-12-01T07:00:00Z', dur: '30', subjects: 'x', dept: 'חשמל', kind: 'field', video_url: SB + '/storage/v1/object/public/incidents-photos/talkvid-1.mp4' };
const KEY = 'talk_0801_mail_a1';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
let talk, reads, st, wa, mails, puts, noteDown, mailDown;
const reset = (kind) => { talk = { ...T, kind }; reads = []; st = new Map([['wa_owner_in_at', { value: new Date().toISOString(), at: new Date().toISOString() }]]); wa = []; mails = []; puts = []; noteDown = ''; mailDown = false; };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json([talk]);
  if (u.startsWith(SB + '/rest/v1/emp')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json([]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) {
    if (m === 'POST') { reads.push({ id: 'r' + reads.length, emp_name: 'עובד ' + reads.length, sig_url: null, read_at: new Date().toISOString() }); return new Response(null, { status: 201 }); }
    return json(/select=id,emp_name/.test(u) ? reads : []);
  }
  if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET' && /key=like\./.test(u)) return json([...st.entries()].filter(([k, v]) => k.startsWith('talk_0801_mail_') && Date.parse(v.at) < Date.now() - F0801_MAIL_QUIET_MS && !/"sent"/.test(v.value)).map(([k, v]) => ({ key: k, value: v.value, updated_at: v.at })));
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const b = JSON.parse(init.body), rec = Array.isArray(b) ? b[0] : b, k = rec.key || key;
    if (k === KEY && noteDown === 'refused') return json({ error: 'down' }, 500);
    st.set(k, { value: rec.value, at: rec.updated_at });
    if (k === KEY && noteDown === 'answer lost') { noteDown = ''; return json({ error: 'timeout' }, 504); } // saved, and the answer never came
    return json([rec], 201);
  }
  if (u.includes('notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
  if (u.startsWith(SB + '/rest/v1/')) return json([]);
  if (u.includes('graph.facebook.com')) { const b = JSON.parse(init.body); wa.push(b.text ? b.text.body : init.body); return json({ messages: [{ id: 'wamid.1' }] }); }
  if (u.startsWith(GR + 'sendMail')) { if (mailDown) return json({ error: {} }, 503); mails.push(JSON.parse(init.body).message); return new Response(null, { status: 202 }); }
  if (u.startsWith(GR) && m === 'PUT') { puts.push(decodeURIComponent(u)); return json({ webUrl: 'https://od/f', size: 10 }); }
  return json({ error: 'no' }, 404);
};
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
const SIG = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
const sign = async () => {
  const fd = new FormData(); for (const [a, b] of Object.entries({ k: await makeTalkToken(ENV, 'a1'), l: 'he', emp: '__other', oname: 'דני חדש', oid: '3333333', idep: 'אריזה', ok: '1', sig: SIG })) fd.append(a, b);
  return (await onRequest({ request: new Request(URL0, { method: 'POST', body: fd, headers: { 'user-agent': 'iPhone Mobile' } }), env: ENV })).status;
};
const sentAt = () => { const v = st.get(KEY); return v ? JSON.parse(v.value).sent || null : 'no note'; };
const age = () => { const v = st.get(KEY); if (v) v.at = new Date(Date.now() - F0801_MAIL_QUIET_MS - 60000).toISOString(); };

console.log('\n1. a field training: the note is not written, the form is mailed at once');
reset('field'); noteDown = 'refused';
let code = await sign();
check('the signature is saved and the form is filed', code === 200 && reads.length === 1 && puts.length >= 2, [code, puts]);
check('one mail at once, "signed: 1", with the form attached', mails.length === 1 && /: 1</.test(mails[0].body.content) && mails[0].attachments.length === 1 && /08\.01\.html$/.test(mails[0].attachments[0].name), mails.length);
check('the mail went out: no alert', wa.length === 0, wa);

console.log('\n2. the note was saved and only the answer was lost: still one mail');
reset('field'); noteDown = 'answer lost';
await sign();
check('one mail at once, and the saved note is marked sent', mails.length === 1 && sentAt() !== 'no note' && !!sentAt(), [mails.length, st.get(KEY)]);
age(); check('the watch, ten minutes later: no second mail', (await digital0801MailStep(ENV)) === null && mails.length === 1);

console.log('\n3. the mail in its place fails too: an alert');
reset('field'); noteDown = 'refused'; mailDown = true;
await sign();
check('one WhatsApp: the mail did not go out', mails.length === 0 && wa.length === 1 && /המייל לא יצא/.test(wa[0]), wa);

console.log('\n4. annual and quality: no mail before the close, an alert in words that are true');
for (const kind of ['annual', 'quality']) {
  reset(kind); noteDown = 'refused';
  await sign();
  check(kind + ': no mail, one WhatsApp: filed, the message on who signed will not come', mails.length === 0 && wa.length === 1 && /הטופס תויק, אבל ההודעה על מי שחתם לא תישלח/.test(wa[0]) && !/המייל/.test(wa[0]), [mails.length, wa]);
}

console.log('\n5. the note is written: as before');
reset('field'); await sign();
check('no mail at the signature, the note waits', mails.length === 0 && sentAt() === null && !wa.length, [mails.length, wa]);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

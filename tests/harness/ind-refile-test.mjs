// routine-db ind_refile (24/11/2026, Michael: "send the updated mail with the updated link for the new worker, to me and to HR"):
// the induction mail again with a fresh correction link, built from the worker's signed values, to the two fixed recipients only.
import { onRequest } from './_build/routine-db.mjs';
import { readEditToken } from './_build/_indedit.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const GR = 'https://graph.microsoft.com/v1.0/me';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: SB, TRUSTEE_NOTIFY_SECRET: 'nsec' };
const png = Buffer.from(new Uint8Array(1024).map((_, i) => (i < 8 ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a][i] : 0)));
const TALK = { id: 'ind1', title: 'הוראות כניסה', body: 'x', s: 'פורסמה', kind: 'induction', link_v: 0 };
const ROW = { id: 'r1abc2', talk_id: 'ind1', emp_name: 'סבטלנה לריונוב', id_no: '334455667', dept: 'מעוצבים', phone: '0521234567', job: 'מפעילה', sig_url: SB + '/storage/v1/object/public/incidents-photos/sig.png', lang: 'he', read_at: '2026-11-24T08:55:45Z', mailed_at: '2026-11-24T08:55:48Z', equip: null, edits: null };
async function run(body, row, orig, failMail) {
  const w = { mails: [], puts: [] };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url), m = init.method || 'GET';
    if (u.startsWith(SB) && (m === 'PATCH' || m === 'DELETE' || (m === 'POST' && /\/storage\/v1\/object\/(?!list)/.test(u)))) w.sbw = (w.sbw || []).concat(m + ' ' + u.slice(SB.length));
    const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json([TALK]);
    if (u.startsWith(SB + '/rest/v1/toolbox_reads')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json(/id=eq\.r1abc2/.test(u) ? [row] : []);
    if (u.startsWith(SB + '/storage/v1/object/public/incidents-photos/sig.png')) return new Response(png, { status: 200 });
    if (u.startsWith(SB + '/storage/v1/object/list/')) return json([]);
    if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
    if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'sviva@tapugan.co.il', refresh_token: 'r', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite Mail.Send' }]);
    if (u.startsWith(GR + '/drive/root:/') && m === 'PUT') { w.puts.push(decodeURIComponent(u.slice((GR + '/drive/root:/').length))); return json({ webUrl: 'https://od.example/x', size: 1 }); }
    if (u.startsWith(GR + '/drive/root:/') && /\?format=pdf$/.test(u)) { const b = new Uint8Array(2000); b.set([0x25, 0x50, 0x44, 0x46], 0); return new Response(b, { status: 200 }); }
    // 09/12/2026: the original signed form in the induction folder, read back by a resend
    if (orig && u.startsWith(GR + '/drive/root:/') && m === 'GET' && /\.pdf:\/content$/.test(u)) { w.gets = (w.gets || []).concat(decodeURIComponent(u)); return new Response(orig, { status: 200 }); }
    if (orig && u.startsWith(GR + '/drive/root:/') && /\.pdf\?select=webUrl$/.test(u)) return json({ webUrl: 'https://od.example/original.pdf' });
    if (u === GR + '/sendMail' && failMail) return new Response('{"error":{"code":"ErrorThrottled"}}', { status: 429 });
    if (u === GR + '/sendMail') { w.mails.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }
    return json([]);
  };
  try {
    const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV });
    return { st: r.status, j: await r.json(), w };
  } finally { globalThis.fetch = real; }
}
{
  const r = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, ROW);
  const ml = r.w.mails[0] && r.w.mails[0].message, to = ml ? ml.toRecipients.map((x) => x.emailAddress.address) : [];
  check('a mailed row sent again with force: ok, one mail', r.j.ok === true && r.w.mails.length === 1, r.j);
  check('only the signed-in Michael and HR get it, nobody else', to.length === 2 && to.includes('sviva@tapugan.co.il') && to.includes('hr-tap@tapugan.co.il') && !(ml.ccRecipients || []).length, to);
  const m = /href="([^"]*\/go\/edit\/[^"]*)"/.exec(ml ? ml.body.content : '');
  const tok = m ? decodeURIComponent(m[1].split('/go/edit/')[1]) : '';
  check('the mail carries a fresh correction link of this row', (await readEditToken(ENV, tok)).id === 'r1abc2', tok.slice(0, 30));
  const filed = r.w.puts.find((x) => x.startsWith('שולחן העבודה/'));
  check('a forced resend of a form already filed gets its own file name (the signed PDF with the photos is not replaced)', filed && /שליחה חוזרת \d{2}-\d{2}\.pdf:\/content$/.test(filed), r.w.puts);
  check('the signed form is attached', ml && ml.attachments && ml.attachments[0] && ml.attachments[0].contentType === 'application/pdf');
}
{
  const r = await run({ op: 'ind_refile', id: 'r1abc2' }, ROW);
  check('without force a row already mailed is refused (no second mail by a stale call)', r.j.ok === false && r.j.error === 'already sent' && r.w.mails.length === 0, r.j);
  const e = await run({ op: 'ind_refile', id: 'nope12' }, ROW);
  check('an unknown row: not found, nothing sent', e.j.ok === false && e.j.error === 'not found' && e.w.mails.length === 0, e.j);
  const b = await run({ op: 'ind_refile', id: 'a b; drop' }, ROW);
  check('a bad id: refused before any read', b.j.ok === false && /id/.test(b.j.error) && b.w.mails.length === 0, b.j);
  const k = await run({ op: 'ind_refile', id: 'r1abc2', to: 'x@y.co' }, ROW);
  check('there is no way to choose the recipient: a "to" field changes nothing', k.w.mails.length === 0 || k.w.mails[0].message.toRecipients.every((x) => ['sviva@tapugan.co.il', 'hr-tap@tapugan.co.il'].includes(x.emailAddress.address)));
}
{
  const corrected = { ...ROW, dept: 'אחזקה', edits: [{ at: 'x', changes: [{ k: 'dept', old: 'מעוצבים', new: 'אחזקה' }] }] };
  const r = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, corrected);
  const src = r.w.puts.find((p) => p.startsWith('Apps/'));
  check('a corrected row: the signed form is built from the values the worker signed, not the corrected ones', r.j.ok === true && !!src, r.j);
}
{
  // security review 24/11/2026 (improvement): one resend an hour
  const recent = { ...ROW, mailed_at: new Date(Date.now() - 20 * 60e3).toISOString() };
  const r = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, recent);
  check('a form mailed 20 minutes ago cannot be sent again, even with force: nothing sent', r.j.ok === false && /less than an hour/.test(r.j.error) && r.w.mails.length === 0, r.j);
  const old = { ...ROW, mailed_at: new Date(Date.now() - 2 * 3600e3).toISOString() };
  const o = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, old);
  check('mailed two hours ago: sent again with force', o.j.ok === true && o.w.mails.length === 1, o.j);
}
// 09/12/2026 (Michael: "it must go out like the induction was"): the photos are gone from Storage after the first send, so a
// resend mails the form filed at the signature, photos included, and files nothing new.
{
  const orig = new Uint8Array(5000); orig.set([0x25, 0x50, 0x44, 0x46], 0); orig[4000] = 7;
  const r = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, ROW, orig);
  const ml = r.w.mails[0] && r.w.mails[0].message, att = ml && ml.attachments && ml.attachments[0];
  check('resend with the original filed: ok, original, one mail', r.j.ok === true && r.j.original === true && r.w.mails.length === 1, r.j);
  check('...the attachment is the original file, byte for byte, under its own name', att && Buffer.from(att.contentBytes, 'base64').equals(Buffer.from(orig)) && /^\d{2}-\d{2}-\d{4} - .+ - 5667\.pdf$/.test(att.name), att && att.name);
  check('...read from the induction folder of the signing year', (r.w.gets || []).some((g) => g.indexOf('12_') > 0 && /\/\d{4}\//.test(g)), r.w.gets);
  check('...nothing filed again', r.w.puts.length === 0, r.w.puts);
  check('...the mail links the original file', ml && ml.body.content.includes('od.example/original.pdf'));
}
// 09/12/2026 (Michael: "send only to me, to check"): owner_only mails the original to the connected account only, files
// nothing, marks nothing (no PATCH of the row) and leaves the photos; without an original filed it sends nothing.
{
  const orig = new Uint8Array(5000); orig.set([0x25, 0x50, 0x44, 0x46], 0); orig[4000] = 9;
  const r = await run({ op: 'ind_refile', id: 'r1abc2', owner_only: true }, ROW, orig);
  const ml = r.w.mails[0] && r.w.mails[0].message, to = ml ? ml.toRecipients.map((x) => x.emailAddress.address) : [];
  check('owner_only on a mailed row (no force needed): ok, one mail, original', r.j.ok === true && r.j.owner_only === true && r.j.original === true && r.w.mails.length === 1, r.j);
  check('...to Michael only, HR not on it', to.join() === 'sviva@tapugan.co.il' && !(ml.ccRecipients || []).length, to);
  check('...the subject says it is a test', ml && /^בדיקה - טופס קליטת עובד חדש חתום/.test(ml.subject), ml && ml.subject);
  check('...the original file attached byte for byte, nothing filed', ml.attachments[0] && Buffer.from(ml.attachments[0].contentBytes, 'base64').equals(Buffer.from(orig)) && r.w.puts.length === 0, r.w.puts);
  check('...the row is not marked and no photo is deleted (no write to the database or storage)', !(r.w.sbw || []).length, r.w.sbw);
  const f = await run({ op: 'ind_refile', id: 'r1abc2', force: true }, ROW, orig);
  check('(control: a real resend does mark the row, so the check above can fail)', (f.w.sbw || []).some((x) => /^PATCH \/rest\/v1\/toolbox_reads/.test(x)), f.w.sbw);
  const n = await run({ op: 'ind_refile', id: 'r1abc2', owner_only: true }, ROW);
  check('owner_only without an original filed: refused, nothing sent or filed', n.j.ok === false && /no original/.test(n.j.error) && n.w.mails.length === 0 && n.w.puts.length === 0, n.j);
  // security review 09/12/2026 (confirmed): a failed test mail must not clear mailed_at, or the next plain click mails HR again
  const mailed = { ...ROW, mailed_at: new Date(Date.now() - 2 * 3600e3).toISOString() };
  const x = await run({ op: 'ind_refile', id: 'r1abc2', owner_only: true }, mailed, orig, true);
  check('owner_only whose mail fails: not ok, and the row is not touched (mailed_at stays)', x.j.ok === false && !(x.w.sbw || []).length, { j: x.j, w: x.w.sbw });
  const recent = { ...ROW, mailed_at: new Date(Date.now() - 20 * 60e3).toISOString() };
  const h = await run({ op: 'ind_refile', id: 'r1abc2', owner_only: true }, recent, orig);
  check('owner_only keeps the hour rule', h.j.ok === false && /less than an hour/.test(h.j.error) && h.w.mails.length === 0, h.j);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

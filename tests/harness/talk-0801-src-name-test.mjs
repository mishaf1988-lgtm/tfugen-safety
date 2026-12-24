// The temporary HTML of form 08.01 has its own name in every job (24/12/2026): two signatures of one training built the
// form at the same moment, both wrote the same temporary HTML, and the first job got the PDF of the second one's signers.
// A stateful OneDrive in memory: the PDF is made from whatever the source file holds at the moment of the conversion.
import { fileForm0801, F0801_SRC } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', G = 'https://graph.microsoft.com/v1.0/me/drive/root:/';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const drive = new Map(), mails = []; let srcPuts = [], open = null, noPdf = false;
const text = (b) => new TextDecoder().decode(b), enc = (s) => new TextEncoder().encode(s);
const pdfOf = (html) => enc('%PDF' + ' '.repeat(900) + text(html));
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (/\/sendMail$/.test(u)) { mails.push(JSON.parse(init.body).message); return new Response(null, { status: 202 }); }
  if (u.startsWith(G)) {
    const [p, q] = decodeURIComponent(u.slice(G.length)).split(':/content');
    if (m === 'PUT') {
      if (/fail/.test(q || '') && drive.has(p)) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      let at = p; if (/rename/.test(q || '')) for (let i = 1; drive.has(at); i++) at = p.replace(/(\.\w+)$/, ' ' + i + '$1');
      drive.set(at, init.body);
      if (p.startsWith(F0801_SRC)) { srcPuts.push(p); if (open) { if (srcPuts.length === 2) open.go(); await open.p; } } // both sources are written before either PDF is made
      return json({ webUrl: 'https://od/' + encodeURIComponent(at), name: at.split('/').pop(), size: 1 });
    }
    if (/format=pdf/.test(q || '')) return noPdf || !drive.has(p) ? json({}, 406) : new Response(pdfOf(drive.get(p)), { status: 200 });
  }
  return json({ error: 'no' }, 404);
};
const T = { id: 'a1', d: '2026-12-24', title: 'נהיגה בטוחה', kind: 'annual', video_url: null };
const BASE = '24-12-2026 - נהיגה בטוחה - 08.01';

console.log('\n1. two jobs of one training at the same moment');
let go; const p = new Promise((r) => { go = r; }); open = { p, go };
const [a, b] = await Promise.all([fileForm0801(ENV, T, enc('SIGNERS:dani'), 1, 0), fileForm0801(ENV, T, enc('SIGNERS:dani,rina'), 2, 0)]);
open = null;
check('both PDFs were made', a.pdf && b.pdf, [a, b]);
check('each job wrote its own temporary file', srcPuts.length === 2 && srcPuts[0] !== srcPuts[1], srcPuts);
const att = (n) => mails.filter((x) => new RegExp(': ' + n + '<').test(x.body.content)).map((x) => Buffer.from(x.attachments[0].contentBytes, 'base64').toString());
check('the mail "signed: 1" carries the form of that one signer', att(1).length === 1 && /SIGNERS:dani$/.test(att(1)[0]), att(1).map((x) => x.slice(-30)));
check('the mail "signed: 2" carries the form of both', att(2).length === 1 && /SIGNERS:dani,rina$/.test(att(2)[0]), att(2).map((x) => x.slice(-30)));

console.log('\n2. what did not change');
check('the attachment keeps the clean name', mails.length === 2 && mails.every((x) => x.attachments[0].name === BASE + '.pdf'), mails.map((x) => x.attachments[0].name));
check('the temporary file: same folder, starts with the form name, .html', srcPuts.every((x) => x.startsWith(F0801_SRC + '/' + BASE) && x.endsWith('.html')), srcPuts);
drive.clear(); noPdf = true;
const h = await fileForm0801(ENV, T, enc('SIGNERS:dani'), 1, 0);
const filed = [...drive.entries()].filter(([k]) => !k.startsWith(F0801_SRC + '/'));
check('no PDF: the HTML is filed under the clean name', !h.pdf && h.name === BASE + '.html' && filed.length === 1 && filed[0][0].endsWith('/' + BASE + '.html') && text(filed[0][1]) === 'SIGNERS:dani', [h, filed.map((x) => x[0])]);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

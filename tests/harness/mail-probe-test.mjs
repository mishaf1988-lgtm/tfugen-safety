// mail_probe shapes (08/12/2026, extended 09/12/2026): the induction mail with its correction link was swallowed like the
// close link the day before. Each shape is one diagnostic mail to the connected account; here only that every kind builds,
// carries the link it is named for, and nothing else (one link at most, no stray kind).
import { mailProbe, MAIL_PROBE_KINDS } from './_build/routine-db.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const now = new Date('2026-12-09T06:00:00Z');
const href = (k) => { const m = /href="([^"]*)"/.exec(mailProbe(k, now).html || ''); return m ? m[1] : null; };
check('eleven kinds', MAIL_PROBE_KINDS.length === 11, MAIL_PROBE_KINDS);
for (const k of MAIL_PROBE_KINDS) {
  const p = mailProbe(k, now);
  check(k + ': builds, subject names the kind', !p.error && p.subject.indexOf(' ' + k + ' ') > 0, p);
  check(k + ': one link at most', ((p.html || '').match(/href=/g) || []).length <= 1, p.html);
}
check('unknown kind refused', !!mailProbe('nope', now).error);
check('editlink is the induction correction shape', /\/api\/talk\?op=edit&amp;e=probe\.0\.A{43}$/.test(href('editlink')), href('editlink'));
check('apinotok: /api with a query, no token', /\/api\/talk\?op=edit$/.test(href('apinotok')), href('apinotok'));
check('shorttok: a short token only', /&amp;e=ab12$/.test(href('shorttok')), href('shorttok'));
check('pathtok: the token in the path, no /api, no query', /\/r\/probe\.0\.A{43}$/.test(href('pathtok')) && !/\/api\/|\?/.test(href('pathtok')), href('pathtok'));
check('hashtok: the token after #, no /api, no query', /\/#e=probe\.0\.A{43}$/.test(href('hashtok')) && !/\/api\/|\?/.test(href('hashtok')), href('hashtok'));
check('plain and image have no link', !href('plain') && !href('image'));
const pdfOf = (k) => atob((mailProbe(k, now).attachments[0] || {}).contentBytes || '');
check('pdfapi: the /api link only in the file, twice (text and clickable), none in the body', (pdfOf('pdfapi').match(/\/api\/talk\?k=probe\.0\.A{43}\)/g) || []).length === 2 && !href('pdfapi'));
check('pdfgo: the /go link only in the file, no /api', (pdfOf('pdfgo').match(/\/go\/talk\/probe\.0\.A{43}\)/g) || []).length === 2 && !/\/api\//.test(pdfOf('pdfgo')) && !href('pdfgo'));
check('the PDF is well formed: every xref offset points at its object', (() => { const t = pdfOf('pdfgo'), o = [...t.matchAll(/(\d{10}) 00000 n/g)].map((m) => +m[1]); return o.length === 6 && o.every((p, i) => t.startsWith((i + 1) + ' 0 obj', p)); })());
console.log('\nmail-probe-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

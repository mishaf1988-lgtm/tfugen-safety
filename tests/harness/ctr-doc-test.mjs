// Does the contractor's file match its field (22/12/2026, Michael: "this is a height work certificate, why does it say crane?").
// The case of the January 2027 shutdown: a height certificate in the crane inspection field, an ID card in the crane operator
// license field, a typed date that is not in the document. Workers AI is mocked; nothing leaves.
import { parseVerdict, docImage, docMerge, docCheck, docBad, docEOk, docBadLine, docMarkPatch, cleanIs, DOC_WHAT, docPrompt } from './_build/_ctrdoc.mjs';
import { ctrAskText } from './_build/_ctrok.mjs';
import { boardRows } from './_build/ctr-req.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const BAD = /[\u2014\u2013\u05be\u00ab\u00bb\u201c\u201d\u2018\u2019\u2192\u2190\u2026]/;

console.log('parseVerdict');
check('plain JSON', JSON.stringify(parseVerdict('{"match":"no","is":"\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4"}')) === JSON.stringify({ m: 'no', is: '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4' }));
check('JSON inside words', (parseVerdict('Here: {"match":"YES","is":"x"} done') || {}).m === 'yes');
check('broken JSON, the word still found', (parseVerdict('"match": "unsure", "is": "') || {}).m === 'unsure');
check('nothing usable = null', parseVerdict('I cannot see the image') === null && parseVerdict('{"match":"maybe"}') === null);
check('cleanIs: keyboard only, cut', !BAD.test(cleanIs('\u05ea\u05e2\u05d5\u05d3\u05d4 \u2014 \u201c\u05d6\u05d4\u05d5\u05ea\u201d')) && cleanIs('a'.repeat(200)).length === 60);
check('cleanIs: no tags, no link', cleanIs('<script>x</script>').indexOf('<') < 0 && !/[./]/.test(cleanIs('evil.co/x')));

console.log('docImage');
const jpg = new Uint8Array([0xFF, 0xD8, 0xFF, 1, 2, 3]);
check('photo as is', docImage(jpg, 'image/jpeg').img === jpg);
check('png as is', docImage(jpg, 'image/png').mime === 'image/png');
const pdf = new Uint8Array(5000); pdf.set([0x25, 0x50, 0x44, 0x46]); pdf[100] = 0xFF; pdf[101] = 0xD8; pdf[102] = 0xFF; pdf[4000] = 0xFF; pdf[4001] = 0xD9;
check('scanned PDF: its JPEG', (docImage(pdf, 'application/pdf') || {}).mime === 'image/jpeg');
check('text PDF (no picture) = not looked at', docImage(new Uint8Array(3000), 'application/pdf') === null);
check('other type = null', docImage(jpg, 'application/msword') === null && docImage(null, 'image/jpeg') === null);

console.log('docMerge');
check('any yes = yes', docMerge([{ doc: 'crane', v: { m: 'no', is: 'a' } }, { doc: 'crane', v: { m: 'yes', is: '' } }]).crane.m === 'yes');
check('all no = no, with what it is', JSON.stringify(docMerge([{ doc: 'crane', v: { m: 'no', is: 'a' } }, { doc: 'crane', v: { m: 'no', is: 'b' } }]).crane) === JSON.stringify({ m: 'no', is: 'a' }));
check('no and unsure = unsure', docMerge([{ doc: 'oper', v: { m: 'no', is: 'a' } }, { doc: 'oper', v: { m: 'unsure', is: '' } }]).oper.m === 'unsure');
check('a file not answered is left out; none = null', docMerge([{ doc: 'oper', v: null }]) === null);

console.log('docCheck (mocked Workers AI)');
const seen = [];
const env = { AI: { run: async (model, input) => { const t = input.messages[0].content[0].text; seen.push({ model, t }); if (model.indexOf('llama-4') < 0) throw new Error('no'); return { response: t.indexOf('crane operator license') >= 0 ? '{"match":"no","is":"\u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea"}' : t.indexOf('lifting accessories') >= 0 ? '{"match":"no","is":"\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4"}' : '{"match":"yes","is":"x"}' }; } } };
const files = [
  { doc: 'crane', bytes: jpg, type: 'image/jpeg', wi: null },
  { doc: 'oper', bytes: jpg, type: 'image/jpeg', wi: null },
  { doc: 'cnft', bytes: jpg, type: 'image/jpeg', wi: null },
  { doc: 'hgtc', bytes: jpg, type: 'image/jpeg', wi: 0 },
  { doc: 'oth', bytes: jpg, type: 'image/jpeg', wi: null },
];
const chk = await docCheck(env, files);
check('crane and oper = no, cnft = yes', chk && chk.crane.m === 'no' && chk.oper.m === 'no' && chk.cnft.m === 'yes', chk);
check('the worker\'s own certificate and "other" are not sent', seen.length === 3 && !seen.some((s) => /confined|insurance/.test(s.t) && false));
check('the prompt names the field', docPrompt('crane').indexOf('crane') > 0 && Object.keys(DOC_WHAT).indexOf('oth') < 0 && Object.keys(DOC_WHAT).indexOf('hgtc') < 0);
check('no binding = null', (await docCheck({}, files)) === null);
const slowEnv = { AI: { run: () => new Promise(() => {}) } };
const t0 = Date.now();
check('a model that never answers: cut at the time limit, null', (await docCheck(slowEnv, files.slice(0, 1), 50)) === null && Date.now() - t0 < 2000);
const failEnv = { AI: { run: async () => { throw new Error('down'); } } };
check('every model down = null, no throw', (await docCheck(failEnv, files.slice(0, 2))) === null);

console.log('the date and the line to Michael');
check('docBad', JSON.stringify(docBad(chk).sort()) === JSON.stringify(['crane', 'oper']));
check('docEOk drops the typed dates of the bad fields', JSON.stringify(docEOk({ crane: '2027-01-01', oper: '2027-09-19', cnft: '2027-09-19' }, chk)) === JSON.stringify({ cnft: '2027-09-19' }));
const line = docBadLine({ doc_chk: chk });
check('line names both fields and what they look like', line.indexOf('\u05e2\u05d2\u05d5\u05e8\u05df') > 0 && line.indexOf('\u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea') > 0 && line.indexOf('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4') > 0, line);
check('line keyboard only', !BAD.test(line));
check('nothing bad = no line', docBadLine({ doc_chk: { crane: { m: 'yes' } } }) === '' && docBadLine({}) === '');
const e = { id: 'cmxvu0b2ke7afe9', company: 'X', kind: 'temp', ds: '2027-01-11', de: '2027-01-31', works: ['hgt', 'lft'], workers: 2, files: 6, status: 'filled', doc_chk: chk, first_e: '2027-09-19', first_doc: 'y', ev: 'stop-2027-01', mobile: '0521234567' };
check('the approval question carries the warning', ctrAskText(e, Date.parse('2026-12-21T10:00:00Z')).indexOf('\u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd \u05dc\u05de\u05e9\u05d1\u05e6\u05ea') > 0);
const rows = boardRows([Object.assign({}, e, { status: 'approved' })], 'stop-2027-01', {});
check('board: approved but the two documents count as missing', rows.length === 1 && rows[0].done === false && rows[0].miss.filter((m) => m.indexOf('\u05dc\u05d0 \u05ea\u05d5\u05d0\u05dd') > 0).length === 2, rows[0] && rows[0].miss);

console.log('docMarkPatch (ctr_doc_mark)');
const live = { id: 'cmxvu0b2ke7afe9', doc_e: { crane: '2027-01-01', oper: '2027-09-19', cnft: '2027-09-19' }, first_e: '2027-01-01', first_doc: '\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9 \u05d1\u05d5\u05d3\u05e7 \u05de\u05d5\u05e1\u05de\u05da \u05dc\u05e2\u05d2\u05d5\u05e8\u05df \u05d5\u05dc\u05d0\u05d1\u05d9\u05d6\u05e8\u05d9 \u05d4\u05d4\u05e8\u05de\u05d4', until: '2027-01-01' };
const mp = docMarkPatch(live, { crane: '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d3\u05e8\u05db\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4', oper: '\u05e6\u05d9\u05dc\u05d5\u05dd \u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea' });
check('both marked, first_e from cnft now', mp.patch && JSON.stringify(mp.bad.sort()) === JSON.stringify(['crane', 'oper']) && mp.patch.first_e === '2027-09-19' && mp.patch.first_doc.indexOf('\u05d7\u05dc\u05dc') > 0, mp);
check('until (Michael\'s approval) is not in the patch', !('until' in mp.patch));
check('null clears a mark', docMarkPatch(Object.assign({}, live, mp.patch), { crane: null, oper: null }).patch.doc_chk === null);
check('a worker\'s certificate that ends first stays', docMarkPatch(Object.assign({}, live, { first_e: '2026-12-30', first_doc: '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05e9\u05dc A' }), { crane: 'zz' }).patch.first_e === '2026-12-30');
check('unknown field refused', !!docMarkPatch(live, { hgtc: 'x' }).error && !!docMarkPatch(live, { foo: 'x' }).error);
check('empty description refused', !!docMarkPatch(live, { crane: '\u2014' }).error);
check('no request / no docs refused', !!docMarkPatch(null, { crane: 'xx' }).error && !!docMarkPatch(live, {}).error && !!docMarkPatch(live, ['crane']).error);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

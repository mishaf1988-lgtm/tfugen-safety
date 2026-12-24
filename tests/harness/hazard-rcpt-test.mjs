// hazard_rcpt (30/11/2026, Michael: "בצע: נחום במקום סלבה (מומלץ)", from here, not in Chrome):
// one address swapped for another in the recipients sheet. A small workbook with a shared-string
// cell, an inline cell, a cell with two addresses, a look-alike address, a formula and a cell past
// the last column; the swap must touch only whole matches inside the range, and the check must
// refuse every request that could send the report out of the mail domain.
import { readZip, writeZip, entryText, readSheetRows, swapTextInSheet } from './_build/_xlsxpatch.mjs';
import { hazardRcptCheck } from './_build/routine-db.mjs';
import { logLine, hazardRcptPartialRow, answerRow } from './_build/_claudelog.mjs';
import { SITE } from './_build/_site.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const OLD = 'tech@plant.test', NEW = 'nh@plant.test';
const enc = new TextEncoder();
const book = async () => writeZip([
  { name: '[Content_Types].xml', text: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
  { name: 'xl/workbook.xml', text: '<workbook xmlns:r="r"><sheets><sheet name="נמענים" sheetId="1" r:id="rId1"/><sheet name="other" sheetId="2" r:id="rId2"/></sheets></workbook>' },
  { name: 'xl/_rels/workbook.xml.rels', text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>' },
  { name: 'xl/sharedStrings.xml', text: '<sst><si><t>חשמל</t></si><si><t>' + OLD + '</t></si><si><t>x' + OLD + '</t></si></sst>' },
  { name: 'xl/worksheets/sheet1.xml', text: '<worksheet><sheetData>'
    + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="3" t="s"><v>1</v></c></row>'
    + '<row r="2"><c r="A2" t="inlineStr"><is><t>a</t></is></c><c r="B2" t="inlineStr"><is><t>ops@plant.test; ' + OLD.toUpperCase() + '</t></is></c></row>'
    + '<row r="3"><c r="B3" t="s"><v>2</v></c><c r="C3" t="str"><f>B1</f><v>' + OLD + '</v></c><c r="E3" t="s"><v>1</v></c></row>'
    + '<row r="90"><c r="B90" t="s"><v>1</v></c></row>'
    + '</sheetData></worksheet>' },
  { name: 'xl/worksheets/sheet2.xml', text: '<worksheet><sheetData><row r="1"><c r="B1" t="s"><v>1</v></c></row></sheetData></worksheet>' },
  { name: 'xl/vbaProject.bin', bytes: enc.encode('MACRO-BYTES') },
]);
const SH = { sheet: 'נמענים', minRow: 1, maxRow: 80, lastCol: 3, dateCols: [] };

console.log('\nhazard_rcpt: swap in the recipients sheet');
const src = await book();
const sw = await swapTextInSheet(src, { ...SH, from: OLD, to: NEW });
check('only B1 and B2 change (look-alike B3, formula C3, E3 past the last column, row 90 past maxRow untouched)', JSON.stringify(sw.cells) === '["B1","B2"]', sw.cells);
const rows = await readSheetRows(sw.bytes, SH);
const v = (r, c) => (rows.find((x) => x.r === r) || { v: [] }).v[c];
check('B1 now holds the new address', v(1, 1) === NEW, v(1, 1));
check('B2 keeps the other address and swaps the upper-case one', v(2, 1) === 'ops@plant.test; ' + NEW, v(2, 1));
check('B3 look-alike stays', v(3, 1) === 'x' + OLD, v(3, 1));
check('A1 department name stays', v(1, 0) === 'חשמל', v(1, 0));
const ents = readZip(sw.bytes);
const s1 = await entryText(ents.find((e) => e.name === 'xl/worksheets/sheet1.xml'));
check('B1 keeps its style', /<c r="B1" s="3" t="inlineStr">/.test(s1), s1.slice(0, 300));
check('the formula cell is not rewritten', s1.indexOf('<f>B1</f>') > 0);
check('row 90 still holds the old shared string', /<c r="B90" t="s"><v>1<\/v><\/c>/.test(s1));
const s2 = await entryText(ents.find((e) => e.name === 'xl/worksheets/sheet2.xml'));
check('another sheet is not touched', /<v>1<\/v>/.test(s2));
check('the shared strings are not edited', (await entryText(ents.find((e) => e.name === 'xl/sharedStrings.xml'))).indexOf(OLD) > 0);
check('the macro part survives', (await entryText(ents.find((e) => e.name === 'xl/vbaProject.bin'))) === 'MACRO-BYTES');
const none = await swapTextInSheet(src, { ...SH, from: 'nobody@plant.test', to: NEW });
check('no match = nothing to write', none.bytes === null && none.cells.length === 0, none);
const meta = await swapTextInSheet(src, { ...SH, from: 'a.b@plant.test', to: NEW });
check('a dot in the address is not a regex wildcard', meta.cells.length === 0, meta.cells);
const xml = await swapTextInSheet(src, { ...SH, from: OLD, to: 'a<b>&"c@plant.test' });
const sx = await entryText(readZip(xml.bytes).find((e) => e.name === 'xl/worksheets/sheet1.xml'));
check('hostile text in "to" is escaped in the xml', sx.indexOf('a&lt;b&gt;&amp;&quot;c@plant.test') > 0 && sx.indexOf('a<b>') < 0);
let threw = false; try { await swapTextInSheet(src, { ...SH, sheet: 'missing', from: OLD, to: NEW }); } catch (e) { threw = /sheet not found/.test(e.message); }
check('a missing sheet throws, nothing is written', threw);

console.log('\nhazard_rcpt: the request check');
const ok = { op: 'hazard_rcpt', agent: 'main-chat', why: 'Michael: swap per his approval', from: OLD, to: NEW };
const good = hazardRcptCheck(ok, 'plant.test');
check('a valid request passes', good.from === OLD && good.to === NEW && good.dry === false, good);
const refuse = (l, b, re) => { const r = hazardRcptCheck(b, 'plant.test'); check(l, !!r.error && re.test(r.error), r); };
refuse('to outside the mail domain is refused', { ...ok, to: 'nh@evil.test' }, /same mail domain/);
refuse('a look-alike domain is refused', { ...ok, to: 'nh@plant.test.evil.test' }, /same mail domain/);
refuse('two addresses in "to" are refused', { ...ok, to: NEW + ';x@plant.test' }, /to: one mail address/);
refuse('a newline in "to" is refused', { ...ok, to: NEW + '\nbcc@plant.test' }, /to: one mail address/);
refuse('from equal to to is refused', { ...ok, to: OLD.toUpperCase() }, /same/);
refuse('an extra field is refused', { ...ok, sheet: 'other' }, /field not allowed: sheet/);
refuse('a folder or year field is refused', { ...ok, year: 2025 }, /field not allowed: year/);
refuse('no why is refused', { ...ok, why: '' }, /why required/);
refuse('a bad agent is refused', { ...ok, agent: 'Main Chat' }, /bad agent/);
refuse('dry as a string is refused', { ...ok, dry: 'yes' }, /dry/);
refuse('a non-string from is refused', { ...ok, from: ['a@plant.test'] }, /from: one mail address/);
check('dry: true passes and says so', hazardRcptCheck({ ...ok, dry: true }, 'plant.test').dry === true);
const ext = hazardRcptCheck({ ...ok, from: 'a@gmail.test', to: 'b@gmail.test' }, 'plant.test');
check('an outside address swapped for another outside one is refused (security review)', /company address/.test(ext.error || ''), ext);
check('no company domain known = refused', /company address/.test(hazardRcptCheck(ok, '').error || ''));

console.log('\nhazard_rcpt: the Claude Log');
const line = logLine(ok, '2026-11-30T12:00:00Z');
check('a real swap gets a log line with both addresses', !!line && line[3].indexOf('from: ' + OLD) >= 0 && line[3].indexOf('to: ' + NEW) >= 0, line);
check('a dry run gets no log line', logLine({ ...ok, dry: true }, '2026-11-30T12:00:00Z') === null);
check('dry on another op does not hide its log line (security review)', !!logLine({ op: 'od_mkdir', agent: 'x1', why: 'folder', parent: 'a', name: 'b', dry: true }, '2026-11-30T12:00:00Z'));
const part = hazardRcptPartialRow(line, { ok: false, files: [{ file: 'xlsm', ok: true, changed: 1, cells: ['B5'] }, { file: 'xlsx', ok: false, error: 'write 412' }] });
check('xlsm written and xlsx failed = a partial log line', !!part && /B5/.test(part[3]) && /1\/2/.test(part[4]), part);
check('nothing written = no partial line', hazardRcptPartialRow(line, { ok: false, files: [{ file: 'xlsm', ok: false }, { file: 'xlsx', ok: true, changed: 0 }] }) === null);
check('ok:true but the address was in no file (changed 0) = no log line (retro 01/12/2026)', answerRow(line, ok, { ok: true, files: [{ file: 'xlsm', ok: true, changed: 0 }, { file: 'xlsx', ok: true, changed: 0 }] }) === null);
check('a file missing this year (404, no changed field) = no log line', answerRow(line, ok, { ok: true, files: [{ file: 'xlsm', ok: true, error: 'no file this year' }, { file: 'xlsx', ok: true, changed: 0 }] }) === null);
check('one file changed, one missing = the line stays (and the partial row is not needed)', answerRow(line, ok, { ok: true, files: [{ file: 'xlsm', ok: true, changed: 2 }, { file: 'xlsx', ok: true, error: 'no file this year' }] }) === line);
check('od_mkdir on an existing folder (created:false) = no log line, a new folder keeps it', answerRow(['a', 'b', 'c', 'd', 'e'], { op: 'od_mkdir' }, { ok: true, created: false }) === null && answerRow(['a', 'b', 'c', 'd', 'e'], { op: 'od_mkdir' }, { ok: true, created: true }) !== null);
check('a real change keeps its log line', answerRow(line, ok, { ok: true, files: [{ file: 'xlsm', ok: true, changed: 1 }] }) === line);

console.log('\nhazard_rcpt: the refute run of 30/11/2026');
const MD = String(SITE.mailDomain).replace(/^@/, '');
const live = hazardRcptCheck({ ...ok, from: 'old' + SITE.mailDomain, to: 'new' + SITE.mailDomain });
check('the default domain is the mail domain, so a real swap passes (it was the login domain and refused every call)', live.to === 'new@' + MD, live);
check('the login domain is not accepted as mail', !!hazardRcptCheck({ ...ok, from: 'old@' + SITE.loginDomain, to: 'new@' + SITE.loginDomain }).error);
for (const bad of ['.@plant.test', 'a..b@plant.test', 'a.@plant.test', 'evil%x.test@plant.test']) refuse('not a mailbox: ' + bad, { ...ok, to: bad }, /to: one mail address/);
const B2 = (sst, sheet) => writeZip([
  { name: 'xl/workbook.xml', text: '<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>' },
  { name: 'xl/_rels/workbook.xml.rels', text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>' },
  { name: 'xl/sharedStrings.xml', text: '<sst>' + sst + '</sst>' },
  { name: 'xl/worksheets/sheet1.xml', text: '<worksheet><sheetData>' + sheet + '</sheetData></worksheet>' }]);
const S2 = { sheet: 'S', minRow: 1, maxRow: 80, lastCol: 3 };
const e1 = await swapTextInSheet(await B2('<si/><si><t>boss@plant.test</t></si><si><t>' + OLD + '</t></si>', '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>2</v></c></row>'), { ...S2, from: OLD, to: NEW });
check('an empty <si/> does not shift the index: B1 changes, A1 (boss) does not', JSON.stringify(e1.cells) === '["B1"]', e1.cells);
const e2 = await swapTextInSheet(await B2('', '<row r="1"><c r="A1" t="inlineStr"><is><r><t/></r><r><t>' + OLD + '</t></r></is></c></row>'), { ...S2, from: OLD, to: NEW });
const r2 = await readSheetRows(e2.bytes, S2);
check('an empty <t/> run does not pull markup into the text', r2[0].v[0] === NEW, r2[0].v[0]);
// 24/12/2026: a self-closing run or item WITH attributes swallowed everything up to the next closing tag
const e4 = await swapTextInSheet(await B2('', '<row r="1"><c r="A1" t="inlineStr"><is><r><t xml:space="preserve"/></r><r><t>' + OLD + '</t></r></is></c></row>'), { ...S2, from: OLD, to: NEW });
const r4 = e4.bytes ? await readSheetRows(e4.bytes, S2) : null;
check('an empty <t xml:space="preserve"/> run does not pull markup into the text', !!r4 && r4[0].v[0] === NEW, r4 && r4[0].v[0]);
const SST4 = '<si xml:space="preserve"/><si><r><t xml:space="preserve"/></r><r><t xml:space="preserve"> a </t></r></si><si><t>' + OLD + '</t></si>';
const B4 = await B2(SST4, '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>2</v></c></row>');
const r5 = await readSheetRows(B4, S2);
check('readSheetRows: an empty item or run with attributes keeps the index and the clean text', r5[0].v[0].trim() === 'a' && r5[0].v[1] === OLD, r5[0].v);
const e5 = await swapTextInSheet(B4, { ...S2, from: OLD, to: NEW });
check('swapTextInSheet: the same file, only B1 changes', JSON.stringify(e5.cells) === '["B1"]', e5.cells);
const e3 = await swapTextInSheet(await B2('', '<row r="1"><c r="A1" t="str"><v><![CDATA[' + OLD + ']]></v></c></row>'), { ...S2, from: OLD, to: NEW });
check('a CDATA cell is left alone, nothing written', e3.bytes === null, e3.cells);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

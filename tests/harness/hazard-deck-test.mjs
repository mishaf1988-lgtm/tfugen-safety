// The committee deck, updated in place (28/09). The fixture copies the real
// deck's structure as read with od-read on 28/09: shape names, paragraphs and
// runs (a bold 3200 number run, "dept" + " - text" item runs, the closures
// section inside HighSevPanel), and the real chart XML (stacked bar with a
// hidden "Totals" series and a fixed axis max; a literal line chart).
import { patchPara, setList, setShape, patchDeck, deckContent, FIXED_YEARS, setBars, catName, buildS6, setTrusteeShapes } from './_build/_deckpatch.mjs';
import { parseManagers } from './_build/hazard-report.mjs';
import { meetingHazards, meetingAccidents, meetingMinor, whatHappened } from './_build/_meeting.mjs';
import { readZip, writeZip, entryText } from './_build/_xlsxpatch.mjs';
import { readFileSync } from 'fs';
import { onRequest, runDeck, defaultMeeting, meetingDate, deckGaps, deckGapText, checkDeck, checkAndFixDeck, DECK_VERSION, deckDeptRows, deckShows, managerOf } from './_build/hazard-deck.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';

const R = (t, sz, b, c) => '<a:r><a:rPr lang="he-IL" sz="' + sz + '"' + (b != null ? ' b="' + b + '"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + c + '"/></a:solidFill></a:rPr><a:t>' + t + '</a:t></a:r>';
const P = (...runs) => '<a:p><a:pPr algn="r" rtl="1"/>' + runs.join('') + '<a:endParaRPr lang="he-IL"/></a:p>';
const SP = (name, ...paras) => '<p:sp><p:nvSpPr><p:cNvPr id="9" name="' + name + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square" tIns="25400" bIns="25400" rtlCol="1"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + paras.join('') + '</p:txBody></p:sp>';
const SLD = (...sps) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="a" xmlns:p="p" xmlns:r="r"><p:cSld><p:spTree>' + sps.join('') + '</p:spTree></p:cSld></p:sld>';
const slide1 = SLD(
  SP('Header', P(R('מפגעים ומוכנות חירום - 2026', 2800, 1, 'C00000'), R('   |   ישיבה שבועית · 22.09.2026', 1400, null, '595959'))),
  SP('ClosedNote', P(R('10 מפגעים נסגרו השבוע', 1500, 1, 'FFFFFF')), P(R('ייצור טוגנים, חומר גלם', 1300, 0, 'E6F4E6'))),
  SP('OpenNote', P(R('11 מפגעים פתוחים, הטיפול נמשך', 1500, 1, 'FFFFFF')), P(R('בחומרה גבוהה, בריחת קיטור בארובה בקילופים', 1300, 0, 'FBE4E4'))),
  SP('NewNote', P(R('6 מפגעים חדשים נפתחו השבוע', 1500, 1, 'FFFFFF')), P(R('ייצור טוגנים, 5 נסגרו ואחד נותר פתוח', 1300, 0, 'FFF0E6'))));
const slide2 = SLD(
  SP('Header', P(R('תאונות עבודה - מגמה חודשית 2026', 2800, 1, 'C00000'))),
  SP('NoAccBadge', P(R('סה"כ 14 תאונות עבודה ב-2026', 1500, 1, 'FFFFFF')), P(R('6 מדווחות, 8 לא מדווחות', 1400, 0, 'FFFFFF')), P(R('אחרונה: 01/09, מעוצבים, מעיכת אגודל יד ימין', 1400, 0, 'FFE0E0')), P(R('מחוץ לשטח המפעל - בדרך הביתה', 1400, 1, 'FFE0E0'))),
  SP('Y2026Brace'),
  SP('Y2026Box', P(R('סך תאונות עבודה 2026', 1500, 1, '0E2841')), P(R('14', 2000, 1, '0E2841').replace('dirty="0">', 'dirty="0"><a:highlight><a:srgbClr val="FFFF00"/></a:highlight>'))),
  SP('DaysSafeText', P(R('21', 3200, 1, 'FFFFFF')), P(R('ימים ללא תאונת עבודה', 1400, 1, 'FFFFFF'))),
  SP('NoChangeNote', P(R('ללא שינוי, ללא אירועים משבוע שעבר', 1500, 1, 'FFFFFF'))).replace('<p:spPr>', '<p:spPr><a:xfrm><a:off x="2540000" y="6197600"/><a:ext cx="7112000" cy="431800"/></a:xfrm>'));
const item = (d, t, sz) => P(R(d, sz, 1, '404040'), R(' - ' + t, sz, null, '595959'));
const slide3 = SLD(
  SP('Title', P(R('סטטוס מפגעים - ישיבה חודשית', 2800, 1, 'C00000'), R('   |   דוח חודשי - נתונים מעודכנים', 1400, null, '595959'))),
  SP('Card0', P(R('43', 3200, 1, '404040')), P(R('סה"כ מפגעים', 1400, 1, '595959'))),
  SP('Card1', P(R('26', 3200, 1, 'FFFFFF')), P(R('נסגרו', 1400, 1, 'FFFFFF'))),
  SP('Card2', P(R('17', 3200, 1, 'FFFFFF')), P(R('פתוחים - 5 בחומרה גבוהה, 12 בינונית', 1400, 1, 'FFFFFF'))),
  SP('HighSevPanel', P(R('מפגעים פתוחים בחומרה גבוהה (5)', 1600, 1, 'C00000')), item('ייצור טוגנים', 'נקודות צביטה', 1400), item('מעבדות', 'מנדף', 1400),
    P(R(' פעולות סגירה - ספטמבר 2026 (7)', 1500, 1, '196B24')), P(R('חומר גלם: 5 מפגעים נסגרו', 1400, null, '595959')), P(R('תוצג: מפגע אחד נסגר', 1400, null, '595959'))),
  SP('MedSevPanel', P(R('מפגעים פתוחים בחומרה בינונית (12)', 1600, 1, 'E97132')), item('מעצבים', 'גישה פתוחה לחדר חשמל', 1200), item('תוצג', 'שוחת ביוב', 1200), item('חומר גלם', 'רצפות', 1200)));
const slide4 = SLD(SP('Event1Card', P(R('החודש לא אירעו אירועי "כמעט ונפגע"', 1500, 1, '000000')), P(R('ספטמבר 2026 - דוח חודשי', 1300, 0, 'FFFFFF'))),
  SP('Event2Card', P(R('סקירת תחקירים - 2 אירועים ב-2026 ו-1 תחקיר פתוח מ-2025:', 1500, 1, '404040')), P(R('19.05.2026', 1400, 1, '404040'), R(' - תוצ"ג / מעוצבים: ', 1400, 0, '595959'), R('נפילת מלגזה - התחקיר בביצוע', 1400, 1, 'E97132')),
    P(R('28.05.2026', 1400, 1, '404040'), R(' - קילופים / אחזקה: ', 1400, 0, '595959'), R('שפך חומצה פרצטית', 1400, 1, 'E97132')), P(R('27.10.2025', 1400, 1, '404040'), R(' - אזור הרובוט: ', 1400, 0, '595959'), R('תחקיר פתוח שנגרר מ-2025', 1400, 1, 'E97132'))));
const lbl = '<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:showVal val="1"/></c:dLbls>';
const cats5 = '<c:cat><c:strLit><c:ptCount val="5"/><c:pt idx="0"><c:v>ייצור טוגנים</c:v></c:pt><c:pt idx="1"><c:v>מעצבים</c:v></c:pt><c:pt idx="2"><c:v>חומר גלם</c:v></c:pt><c:pt idx="3"><c:v>תוצג</c:v></c:pt><c:pt idx="4"><c:v>מעבדות</c:v></c:pt></c:strLit></c:cat>';
const vals = (a) => '<c:val><c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="5"/>' + a.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + v + '</c:v></c:pt>').join('') + '</c:numLit></c:val>';
// Totals' label as in the real deck: grey text, at the base of the hidden bar.
const lblT = '<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:spPr><a:noFill/></c:spPr><c:txPr><a:p><a:pPr><a:defRPr sz="1400" b="1"><a:solidFill><a:srgbClr val="595959"/></a:solidFill></a:defRPr></a:pPr></a:p></c:txPr><c:dLblPos val="inBase"/><c:showVal val="1"/></c:dLbls>';
const ser = (i, name, color, a) => '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/><c:tx><c:v>' + name + '</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></c:spPr><c:invertIfNegative val="1"/>' + (name === 'Totals' ? lblT : lbl) + cats5 + vals(a) + '</c:ser>';
const chart1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="c" xmlns:a="a"><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>מפגעים לפי מחלקה - סגור / פתוח / חדש השבוע</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:barDir val="col"/><c:grouping val="stacked"/>'
  + ser(0, 'סגור', '4EA72E', [5, 4, 10, 5, 3]) + ser(1, 'פתוח', 'C00000', [2, 1, 3, 1, 3]) + ser(2, 'חדש השבוע', 'ED7D31', [6, 0, 0, 0, 0]) + ser(3, 'Totals', 'FFFFFF', [13, 5, 13, 6, 6])
  + '<c:gapWidth val="50"/><c:overlap val="100"/><c:axId val="1"/><c:axId val="2"/></c:barChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/><c:max val="16.3"/><c:min val="0"/></c:scaling></c:valAx></c:plotArea><c:legend><c:legendPos val="t"/><c:legendEntry><c:idx val="3"/><c:delete val="1"/></c:legendEntry></c:legend></c:chart></c:chartSpace>';
const chart2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="c" xmlns:a="a"><c:chart><c:plotArea><c:lineChart><c:grouping val="standard"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>תאונות עבודה</c:v></c:tx>' + lbl
  + '<c:cat><c:strLit><c:ptCount val="3"/><c:pt idx="0"><c:v>2024</c:v></c:pt><c:pt idx="1"><c:v>2025</c:v></c:pt><c:pt idx="2"><c:v>ינו-26</c:v></c:pt></c:strLit></c:cat><c:val><c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="3"/><c:pt idx="0"><c:v>9</c:v></c:pt><c:pt idx="1"><c:v>13</c:v></c:pt><c:pt idx="2"><c:v>3</c:v></c:pt></c:numLit></c:val><c:smooth val="0"/></c:ser><c:marker val="1"/></c:lineChart><c:valAx><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling></c:valAx></c:plotArea></c:chart></c:chartSpace>';
const IMG = new Uint8Array(4000).map((_, i) => (i * 13) % 251);
async function deck(c1) {
  return writeZip([
    { name: '[Content_Types].xml', text: '<Types/>' },
    { name: 'ppt/presentation.xml', text: '<p:presentation/>' },
    { name: 'ppt/slides/slide1.xml', text: slide1 }, { name: 'ppt/slides/slide2.xml', text: slide2 },
    { name: 'ppt/slides/slide3.xml', text: slide3 }, { name: 'ppt/slides/slide4.xml', text: slide4 },
    { name: 'ppt/charts/chart1.xml', text: c1 || chart1 }, { name: 'ppt/charts/chart2.xml', text: chart2 },
    { name: 'ppt/media/image1.png', method: 0, crc: 0, csize: IMG.length, usize: IMG.length, raw: IMG, time: 0, date: 0x21 },
  ]);
}
const d = (x) => (x ? { date: x } : null);
const row = (n, date, dept, loc, descr, sev, due, s, closed) => [n, d(date), 1, dept, loc, descr, sev, '', '', d(due), s, d(closed), ''];
const ROWS = [
  row(1, '2026-09-14', 'ייצור טוגנים', 'קילופים', 'בריחת קיטור בחלק העליון של הארובה', 'גבוהה', '2026-09-20', 'פתוח', null),
  row(2, '2026-09-15', 'ייצור טוגנים', '', 'תעלה פתוחה', 'גבוהה', '2026-09-30', 'סגור', '2026-09-16'),
  row(3, '2026-06-01', 'מעבדות', 'מעבדת פיתוח', 'מנדף לא אפקטיבי', 'גבוהה', '2026-07-01', 'בטיפול', null),
  row(4, '2026-09-07', 'חומר גלם', '', 'רצפות', 'בינונית', '2026-10-07', 'סגור', '2026-09-18'),
  row(5, '2026-09-07', 'חומר גלם', '', 'מראה שבורה', 'בינונית', '2026-09-21', 'פתוח', null),
  row(6, '2026-09-01', 'תוצג', '', 'שוחה', 'בינונית', '2026-09-10', 'פתוח', null),
  row(7, '2026-09-01', 'מעצבים', '', 'חדר חשמל', 'בינונית', null, 'פתוח', null),
  row(8, '2026-09-01', 'מעצבים', '', 'כבלים', 'בינונית', null, 'פתוח', null),
  row(9, '2026-09-01', 'מעצבים', '', 'סולם', 'בינונית', null, 'פתוח', null),
];
const INC = [
  { id: 'a', dt: '2025-03-05T08:00:00Z', l: 'אחזקה', reported: false, r: 'מהות הפגיעה: עין' },
  { id: 'b', dt: '2026-01-21T05:00:00Z', l: 'החלפת סכינים', dept: 'ייצור טוגנים', reported: false, r: 'מהות הפגיעה: חתך' },
  { id: 'e', dt: '2026-09-01T15:40:00Z', l: 'בדרך הביתה', dept: 'מעוצבים', reported: true, r: 'מהות הפגיעה: מעיכת אגודל יד ימין. איבר: אגודל' },
];
const partText = async (bytes, n) => entryText(readZip(bytes).find((e) => e.name === n));

(async () => {
  console.log('\n1. text, run by run');
  const p2 = P(R('10 מפגעים נסגרו השבוע', 1500, 1, 'FFFFFF'));
  check('same wording, new number: only the digits change, the run and its formatting stay', patchPara(p2, '7 מפגעים נסגרו השבוע') === p2.replace('10 מפגעים', '7 מפגעים'));
  const ph = P(R('מפגעים ומוכנות חירום - 2026', 2800, 1, 'C00000'), R('   |   ישיבה שבועית · 22.09.2026', 1400, null, '595959'));
  const nh = patchPara(ph, (t) => t.replace(/\d{2}\.\d{2}\.\d{4}/, '29.09.2026'));
  check('the header date changes inside its own (small, grey) run; the bold red title is untouched', nh.includes('<a:t>   |   ישיבה שבועית · 29.09.2026</a:t>') && nh.includes('sz="1400"') && nh.includes('<a:t>מפגעים ומוכנות חירום - 2026</a:t>'), nh);
  const two = patchPara(item('ייצור טוגנים', 'x', 1400), ['מעבדות', ' - מנדף']);
  check('an item with two runs keeps both (bold department, grey text)', /b="1"[\s\S]*<a:t>מעבדות<\/a:t>[\s\S]*<a:t> - מנדף<\/a:t>/.test(two), two);
  const other = patchPara(P(R('ייצור טוגנים, חומר גלם', 1300, 0, 'E6F4E6')), 'מעבדות');
  check('different wording: the text goes into the first run, formatting kept', other.includes('<a:t>מעבדות</a:t>') && other.includes('E6F4E6'), other);
  check('text is escaped (a quote mark and < in a description)', patchPara(P(R('x', 1, 1, '0')), 'מט"ש <b>').includes('<a:t>מט"ש &lt;b&gt;</a:t>'));

  const split = patchPara(P(R('1', 1500, 1, 'FFFFFF'), R('2 מפגעים', 1500, 1, 'FFFFFF')), '5 מפגעים');
  check('a number split across two runs ("1" + "2"): written whole, never "undefined"', !/undefined/.test(split) && split.includes('<a:t>5 מפגעים</a:t>'), split);

  console.log('\n2. lists');
  const rep = [];
  const lx = setList(slide3, 'MedSevPanel', [{ match: /^מפגעים פתוחים בחומרה בינונית/, header: 'מפגעים פתוחים בחומרה בינונית (5)', items: [['א', ' - 1'], ['ב', ' - 2'], ['ג', ' - 3'], ['ד', ' - 4'], ['ה', ' - 5']], empty: 'אין' }], (n) => ['ועוד ' + n + ' מפגעים', ''], rep);
  const med = lx.substring(lx.indexOf('name="MedSevPanel"'));
  check('more items than the deck had room for (3): two, then "ועוד 3 מפגעים", cloned from the first item', (med.match(/<a:p>/g) || []).length === 4 && med.includes('<a:t>א</a:t>') && med.includes('<a:t>ב</a:t>') && med.includes('<a:t>ועוד 3 מפגעים</a:t>') && !med.includes('<a:t>ג</a:t>') && (med.match(/sz="1200"/g) || []).length >= 4, med.slice(0, 600));
  check('the header count updated', med.includes('<a:t>מפגעים פתוחים בחומרה בינונית (5)</a:t>'));
  const secs = (items) => [{ match: /^מפגעים פתוחים בחומרה בינונית/, header: 'מפגעים פתוחים בחומרה בינונית (' + items.length + ')', items, empty: 'אין' }];
  const zero = setList(slide3, 'MedSevPanel', secs([]), (n) => ['ועוד ' + n, ''], []);
  const back3 = setList(zero, 'MedSevPanel', secs([['א', ' - 1'], ['ב', ' - 2'], ['ג', ' - 3']]), (n) => ['ועוד ' + n, ''], []);
  const m3 = back3.substring(back3.indexOf('name="MedSevPanel"'));
  check('a week with no items does not shrink the list: the next week shows all 3, dept still bold', m3.includes('<a:t>א</a:t>') && m3.includes('<a:t>ב</a:t>') && m3.includes('<a:t>ג</a:t>') && !m3.includes('ועוד') && /b="1"[^>]*>[\s\S]{0,120}<a:t>ג<\/a:t>/.test(m3), m3.slice(0, 900));

  console.log('\n3. the whole deck');
  const ref = '2026-09-29';
  const m = { hazards: meetingHazards(ROWS, ref), accidents: meetingAccidents(INC, ref) };
  const src = await deck();
  const out = await patchDeck(src, deckContent(m, ROWS, ref, { s3Month: '2026-09' }));
  check('nothing reported missing', out.report.length === 0, out.report);
  const s1 = await partText(out.bytes, 'ppt/slides/slide1.xml');
  check('slide 1 header: the meeting date as DD/MM/YYYY (06/10/2026), in its own small grey run; the title as it was', s1.includes('<a:t>   |   ישיבה שבועית, 29/09/2026</a:t>') && /sz="2800"[^>]*>[\s\S]{0,120}<a:t>מפגעים ומוכנות חירום - 2026<\/a:t>/.test(s1), s1.slice(s1.indexOf('Header'), s1.indexOf('Header') + 700));
  // week 20-26.09: nothing new, nothing closed; open = 7 (all not closed)
  check('slide 1 notes from the data (week 20.09-26.09)', s1.includes('<a:t>לא נסגרו מפגעים השבוע</a:t>') && s1.includes('<a:t>7 מפגעים פתוחים</a:t>') && s1.includes('<a:t>1. מעבדות: מנדף לא אפקטיבי</a:t>') && s1.includes('<a:t>2. ייצור טוגנים: בריחת קיטור') && s1.includes('<a:t>לא נפתחו מפגעים חדשים השבוע</a:t>'), s1.slice(s1.indexOf('ClosedNote'), s1.indexOf('ClosedNote') + 900));
  const c1 = await partText(out.bytes, 'ppt/charts/chart1.xml');
  const serVals = (x, name) => { const s = x.substring(x.indexOf('<c:v>' + name + '</c:v>')); const v = s.substring(s.indexOf('<c:val>'), s.indexOf('</c:val>')); return (v.match(/<c:v>([^<]*)<\/c:v>/g) || []).map((q) => q.replace(/<\/?c:v>/g, '')).join(','); };
  // order in the chart: ייצור טוגנים, מעצבים, חומר גלם, תוצג, מעבדות
  check('chart: closed / open per department, in the chart\'s own order; above the bar the open count', serVals(c1, 'סגור') === '1,0,1,0,0' && serVals(c1, 'פתוח') === '1,3,1,1,1' && serVals(c1, 'Totals') === '1,3,1,1,1', [serVals(c1, 'סגור'), serVals(c1, 'פתוח'), serVals(c1, 'Totals')]);
  // 07/10/2026 (Michael: "16 open, but fewer red in the chart", then "remove the orange"):
  // one red for all open, no orange series, "פתוחים N" in red above each bar.
  check('the orange series is gone (07/10/2026), the other three stay', !c1.includes('<c:v>חדש השבוע</c:v>') && !c1.includes('ED7D31') && (c1.match(/<c:ser>/g) || []).length === 3, (c1.match(/<c:tx><c:v>[^<]*/g) || []));
  check('series renumbered 0-2, the hidden legend entry follows Totals (or the legend says "Totals")', /<c:ser><c:idx val="2"\/><c:order val="2"\/><c:tx><c:v>Totals</.test(c1) && c1.includes('<c:legendEntry><c:idx val="2"/><c:delete val="1"/>'), c1.match(/<c:legend>[\s\S]*?<\/c:legend>/));
  check('chart title without "new this week": "מפגעים לפי מחלקה - סגור / פתוח"', c1.includes('<a:t>מפגעים לפי מחלקה - סגור / פתוח</a:t>'), c1.match(/<c:title>[\s\S]*?<\/c:title>/));
  check('the label above each bar: "פתוחים N" in red, "הכל סגור" for none', c1.includes('formatCode="&quot;פתוחים &quot;#,##0;;&quot;הכל סגור&quot;"') && /<c:v>Totals<\/c:v>[\s\S]*?<a:srgbClr val="C00000"\/>/.test(c1) && !c1.includes('595959'), c1.slice(c1.indexOf('<c:v>Totals'), c1.indexOf('<c:v>Totals') + 500));
  check('chart axis max follows the tallest bar (3 x 1.25 = 3.8), colours and labels untouched', c1.includes('<c:max val="3.8"/>') && c1.includes('4EA72E') && c1.includes('<c:showVal val="1"/>'), c1.match(/<c:max[^>]*>/));
  check('chart labels: each department with this week\'s closed and new on lines of their own (06/10/2026)', c1.includes('<c:v>ייצור טוגנים\nנסגרו 0\nחדשים 0</c:v>') && (c1.match(/<c:v>תוצג\nנסגרו 0\nחדשים 0<\/c:v>/g) || []).length === 3, c1.slice(c1.indexOf('<c:cat>'), c1.indexOf('<c:cat>') + 400));
  // 03/11/2026 (Michael: "do it: a separate line on the accidents slide"): injuries that are not work accidents
  { const s2plain = await partText(out.bytes, 'ppt/slides/slide2.xml');
    check('no minor injuries: the "no change" note as it was', s2plain.includes('<a:t>ללא שינוי, ללא אירועים משבוע שעבר</a:t>'));
    const minor = meetingMinor([{ d: '2026-09-24', dept: 'ייצור טוגנים', name: 'X' }, { d: '2026-09-25', dept: 'ייצור' }, { d: '2026-09-10', dept: 'a' }, { d: '2026-10-05', dept: 'later' }, { d: 'bad' }], ref);
    { let thrown = null, r = null; try { r = meetingMinor([{ d: ['2026-09-24'], dept: 'x' }, { d: '2026-09-24', dept: { a: 1 } }, null, 5], ref); } catch (e) { thrown = e; }
      check('security review 03/11/2026: a date that is not text is dropped, a dept that is not text becomes empty, nothing throws', !thrown && r.week.length === 1 && r.week[0].dept === '', [String(thrown), r]); }
    check('meetingMinor: only the week before the meeting (20-26/09), a year count to the meeting day, no name kept', minor.week.length === 2 && minor.year === 3 && !('name' in minor.week[0]), minor);
    const outM = await patchDeck(src, deckContent(Object.assign({}, m, { minor }), ROWS, ref, { s3Month: '2026-09' }));
    const s2m = await partText(outM.bytes, 'ppt/slides/slide2.xml');
    { const sp = (x) => { const k = x.indexOf('NoChangeNote'); return x.substring(k, x.indexOf('</p:sp>', k)); };
      const one = await patchDeck(outM.bytes, deckContent(m, ROWS, ref, { s3Month: '2026-09' }));
      const s2one = sp(await partText(one.bytes, 'ppt/slides/slide2.xml')), s2two = sp(s2m);
      const back = await patchDeck(one.bytes, deckContent(Object.assign({}, m, { minor }), ROWS, ref, { s3Month: '2026-09' }));
      const s2back = sp(await partText(back.bytes, 'ppt/slides/slide2.xml'));
      check('a box that clips (as in the live deck): the two-line week takes the clip off', /vertOverflow="clip"/.test(s2one) && !/vertOverflow="clip"/.test(s2back) && /sz="1200"/.test(s2back), s2back.slice(0, 300));
      check('two lines fit the box: 13pt and 12pt, 85% spacing, the box clip off; the next week with none: one 15pt line, the second gone', /sz="1300"/.test(s2two) && /sz="1200"/.test(s2two) && /spcPct val="85000"/.test(s2two) && (s2one.match(/<a:p>/g) || []).length === 1 && /sz="1500"/.test(s2one) && !/sz="1[23]00"/.test(s2one) && !/85000/.test(s2one) && !/vertOverflow="clip"/.test(s2two) && /vertOverflow="clip"/.test(s2one) && !s2one.includes('פגיעות'), [s2two.slice(0, 200), s2one]); }
    check('with minor injuries: "no work accidents" and a second line with the count, dates and departments; the accident count unchanged', s2m.includes('<a:t>ללא תאונות עבודה בשבוע שעבר</a:t>') && s2m.includes('פגיעות קלות ללא היעדרות (לא תאונת עבודה): 2, 24/09 ייצור טוגנים, 25/09 ייצור') && outM.report.length === 0 && s2m.replace(/<a:t>[^<]*פגיעות[^<]*<\/a:t>/, '').replace(/ללא תאונות עבודה בשבוע שעבר/, '').length > 0 && (s2m.match(/סה"כ \d+ תאונות/) || [''])[0] === (s2plain.match(/סה"כ \d+ תאונות/) || [''])[0], [outM.report, (s2m.match(/<a:t>[^<]*<\/a:t>/g) || []).slice(-4)]); }
  // 23/11/2026 (Michael: "add the near miss to slide one or two, briefly"): the meeting week's near misses under the accidents line.
  { const sp = (x) => { const k = x.indexOf('NoChangeNote'); return x.substring(k, x.indexOf('</p:sp>', k)); };
    const NM1 = [{ id: 1, d: '2026-09-22', area: 'מעצבים', descr: 'נפילת דלת גלילה בזמן שחרור', s: 'בטיפול' }, { id: 2, d: '2026-09-10', area: 'אריזה', descr: 'ישן', s: 'בטיפול' }, { id: 3, d: '2026-09-29', area: 'יום הישיבה', descr: 'x', s: 'פתוח' }];
    const n1 = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: NM1, repMonth: '2026-09' }).s2.NoChangeNote;
    check('near miss in the meeting week: "no work accidents", then the whole sentence with date and area, then the investigation; outside the week left out; 13/12pt', n1.length === 3 && n1[0] === 'ללא תאונות עבודה בשבוע שעבר' && n1[1] === 'כמעט ונפגע 22/09, מעצבים: נפילת דלת גלילה בזמן שחרור' && n1[2] === 'התחקיר בביצוע' && n1.sz.join() === '1300,1200,1200' && n1.tight && n1.clip === false, n1);
    const minor2 = meetingMinor([{ d: '2026-09-24', dept: 'ייצור' }], ref);
    const n3 = deckContent(Object.assign({}, m, { minor: minor2 }), ROWS, ref, { s3Month: '2026-09', nearMiss: NM1.concat([{ id: 4, d: '2026-09-25', area: 'תוצג', descr: 'y', s: 'סגור' }]), repMonth: '2026-09' }).s2.NoChangeNote;
    check('with minor injuries and two near misses: three lines, the near misses as a count with dates and areas, 13/12pt', n3.length === 3 && /^פגיעות קלות/.test(n3[1]) && n3[2] === 'כמעט ונפגע: 2, 22/09 מעצבים, 25/09 תוצג' && n3.sz.join() === '1300,1200,1200', n3);
    const longD = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: [{ id: 5, d: '2026-09-23', area: 'מעצבים', descr: 'תיאור ארוך מאוד של אירוע שכמעט קרה ליד המכונה הגדולה בקו הייצור השני בזמן ניקוי - פרטים', s: 'פתוח' }], repMonth: '2026-09' }).s2.NoChangeNote;
    check('a description of one long sentence that fits is written whole, no "..."', longD[1].endsWith('- פרטים') && !longD[1].includes('...'), longD);
    const deckNm = sp(await partText((await patchDeck(src, deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: NM1, repMonth: '2026-09' }))).bytes, 'ppt/slides/slide2.xml'));
    check('...in the deck: three paragraphs, the near-miss line written, the box clip off', (deckNm.match(/<a:p>/g) || []).length === 3 && deckNm.includes('<a:t>כמעט ונפגע 22/09, מעצבים: נפילת דלת גלילה בזמן שחרור</a:t>') && !/vertOverflow="clip"/.test(deckNm), deckNm.slice(0, 400));
    const live = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: [{ id: 6, d: '2026-09-23', area: 'מעוצבים', descr: 'נפילת דלת גלילה שנתפסה ונתקעה, במהלך שחרור בכלי עבודה בידי עובד אחזקה. הדלת לא נפלה על איש.', s: 'בטיפול' }], repMonth: '2026-09' }).s2.NoChangeNote;
    check('a long free text (the live row 17/11/2026): the whole sentences, no cut', live[1] === 'כמעט ונפגע 23/09, מעוצבים: נפילת דלת גלילה שנתפסה ונתקעה, במהלך שחרור בכלי עבודה בידי עובד אחזקה. הדלת לא נפלה על איש', live);
    // 28/12/2026 (Michael: the line looked cut; say what happened and that the investigation was sent).
    const RAMP = [{ id: 7, d: '2026-09-23', area: 'תוצ"ג', descr: 'משאית התחילה לנסוע לפני סוף ההעמסה. המלגזה כמעט נפלה. סיבה: תעודת המשלוח נמסרה לנהג לפני סיום ההעמסה, ואין רמזור. המלגזן טוען שמתח את היד.', s: 'בטיפול', notes: 'תחקיר נשלח 01/01/2026 בערך | התחקיר נשלח 27/09/2026' }];
    const rc = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: RAMP, repMonth: '2026-09' });
    check('the cause on its own line, and "the investigation was sent" with its date instead of "in progress"; nothing medical', rc.s2.NoChangeNote[1].endsWith('ההעמסה. המלגזה כמעט נפלה') && rc.s2.NoChangeNote[2] === 'סיבה: תעודת המשלוח נמסרה לנהג לפני סיום ההעמסה. התחקיר נשלח 27/09/2026' && !rc.s2.NoChangeNote.join(' ').includes('מתח'), rc.s2.NoChangeNote);
    check('...slide 4 says the same, not "in progress"', JSON.stringify(rc.s4.list[0].items).includes('התחקיר נשלח 27/09/2026') && !JSON.stringify(rc.s4.list[0].items).includes('בביצוע'), rc.s4.list[0].items);
    const hurt = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: [{ id: 8, d: '2026-09-23', area: 'מעוצבים', descr: 'דלת נפלה. העובד קיבל שריטה ביד.', s: 'פתוח' }], repMonth: '2026-09' }).s2.NoChangeNote;
    check('a sentence about an injury is left out', hurt[1] === 'כמעט ונפגע 23/09, מעוצבים: דלת נפלה' && hurt.length === 2, hurt);
    const adv = deckContent(m, ROWS, ref, { s3Month: '2026-09', repMonth: '2026-09', nearMiss: [{ id: 9, d: '2026-09-23', area: 'מעוצבים', descr: 'העובד פונה לבית חולים. נפצע ביד. אושפז בבי"ח. יש דימום ונקע. משטח עץ נשבר ליד הקו.', s: 'פתוח', notes: 'אולי תחקיר נשלח 20/09/2026' }] });
    check('security review 28/12/2026: medical sentences out on slide 2 and slide 4; a broken pallet stays; free text about sending is not the mark', adv.s2.NoChangeNote.join(' ') === 'ללא תאונות עבודה בשבוע שעבר כמעט ונפגע 23/09, מעוצבים: משטח עץ נשבר ליד הקו' && adv.s4.list[0].items[0][2] === 'משטח עץ נשבר ליד הקו', [adv.s2.NoChangeNote, adv.s4.list[0].items]);
    const sly = deckContent(m, ROWS, ref, { s3Month: '2026-09', repMonth: '2026-09', nearMiss: [{ id: 11, d: '2026-09-23', area: 'פונה לבית חולים', descr: 'הוזעק מד״א. פונה לבית-חולים. הגיע אמבו\u200fלנס. ארגז נפל - התחקיר נשלח 01/01/2026. ארגז נפל.', s: 'פתוח' }] });
    check('...hidden marks, gershayim, a hyphen, the area and a "sent" claim inside the description do not get through', sly.s2.NoChangeNote[1] === 'כמעט ונפגע 23/09: ארגז נפל' && sly.s2.NoChangeNote.length === 2 && !JSON.stringify(sly.s4.list[0].items).includes('חולים'), sly.s2.NoChangeNote);
    // pairs (lesson 02/11/2026): 3 real lines the medical filter must hide and 3 it must keep; 3 marks that count and 3 that do not
    const line = (descr, notes) => deckContent(m, ROWS, ref, { s3Month: '2026-09', repMonth: '2026-09', nearMiss: [{ id: 12, d: '2026-09-23', descr, notes, s: 'פתוח' }] }).s2.NoChangeNote;
    const shown = (d) => line(d)[1] === 'כמעט ונפגע 23/09: ' + d;
    check('pairs: medical lines hidden, ordinary lines kept', ['העובד קיבל שריטה ביד', 'פונה לבית חולים', 'נחבל ברגלו'].every((d) => !shown(d)) && ['משטח עץ נשבר ליד הקו', 'פינוי פסולת נעשה מהרמפה', 'דלת נפלה ליד העמדה'].every(shown), null);
    check('retro 29/12/2026: something that broke or a forklift turning back stays on the slide, an injury does not', ['המדף נשבר ברגע שהעמיסו אותו', 'מלגזה פונה לאחור', 'וו ההרמה נשבר בעת העבודה'].every(shown) && ['העובד שבר ביד', 'נשבר ביד של העובד', 'הוא פונה למיון', 'נשבר בכתף', 'נשבר בצלע', 'נשבר ב-יד', 'הוא פונה לצד הרפואי', 'פונה לאחור על אלונקה'].every((d) => !shown(d)), null);
    const sentLine = (n) => (line('דלת נפלה', n)[2] || '').includes('התחקיר נשלח');
    check('pairs: the sent mark', ['התחקיר נשלח 27/09/2026', 'נרשם | התחקיר נשלח 27/09/2026', 'התחקיר נשלח 27/09/2026 | סודר'].every(sentLine) && ['תחקיר נשלח 27/09/2026', 'מתי התחקיר נשלח 27/09/2026?', 'התחקיר נשלח מחר'].every((n) => !sentLine(n)), null);
    const t0 = Date.now(); deckContent(m, ROWS, ref, { s3Month: '2026-09', repMonth: '2026-09', nearMiss: [{ id: 10, d: '2026-09-23', descr: '.'.repeat(100000) + 'x', s: 'פתוח' }] });
    check('...a 100,000 character description does not stall the build', Date.now() - t0 < 1000, Date.now() - t0);
    const big = sp(await partText((await patchDeck(src, rc)).bytes, 'ppt/slides/slide2.xml'));
    check('more than one line: the box is as wide as the cards and the chart (875 x 56 pt)', big.includes('cx="11112500" cy="711200"'), big.slice(0, 400));
    const none = deckContent(m, ROWS, ref, { s3Month: '2026-09', nearMiss: [NM1[1]], repMonth: '2026-09' }).s2.NoChangeNote;
    check('no near miss in the week: the one-line note as before', none.length === 1 && none[0] === 'ללא שינוי, ללא אירועים משבוע שעבר', none); }
  const again2 = await patchDeck(out.bytes, deckContent(m, ROWS, ref, { s3Month: '2026-09' }));
  check('...and the next run still finds each department by the label\'s first line', again2.report.length === 0 && again2.changed.length === 0, again2.report);
  const s2 = await partText(out.bytes, 'ppt/slides/slide2.xml');
  // 13/12/2026 (Michael: the last accident on slide 2 was cut mid-sentence): the first whole sentence of the description
  { const d1 = 'מלגזה של מחלקת תוצ"ג שנסעה עם מטען בשתי קומות, בלי ראות קדימה, מעכה את פלג הגוף התחתון של מפעיל אריזה שעבד ליד המסוע. הנהג אישר שלא ראה קדימה.';
    check('whatHappened: the first whole sentence, no cut', whatHappened({ d: d1 }) === 'מלגזה של מחלקת תוצ"ג שנסעה עם מטען בשתי קומות, בלי ראות קדימה, מעכה את פלג הגוף התחתון של מפעיל אריזה שעבד ליד המסוע', whatHappened({ d: d1 }));
    const wl = whatHappened({ d: 'מילה '.repeat(60).trim() + '. אחרי' });
    check('whatHappened: past 150 characters it is cut at a word with "..."', wl.length <= 150 && /מילה\.\.\.$/.test(wl), wl);
    check('whatHappened: a sentence about a hospital, an ambulance or MDA is not shown (empty = the injury is shown instead)', ['העובד פונה לבית חולים', 'האמבולנס פינה אותו', 'מד"א הגיעה למקום'].every((t) => whatHappened({ d: t + '.' }) === '') && whatHappened({ d: 'מלגזה פגעה בעובד.' }) === 'מלגזה פגעה בעובד', 1);
    check('whatHappened: no description = empty (the slide falls back to the injury)', whatHappened({ d: '' }) === '' && whatHappened({}) === ''); }
    { // 29/12/2026 (retro): the body said plainly passed the old filter; a blocked sentence fell back to the raw description
      const hurt = ['העובד פונה לבית החולים', 'היד נשברה', 'העובד שבר את רגלו', 'קטיעת אצבע במסוע', 'העובד איבד הכרה', 'נפל מהסולם ושבר את היד', 'המסוע תפס אותו וקטע את אצבעו', 'החגורה תפסה וחתכה את ידו', 'העובדת נפלה ושברה את הרגל', 'היד של העובד נשברה', 'רגלו של העובד נמעכה', 'הסכין חתכה לו את האצבע', 'נמחצו שתי אצבעות', 'האצבע נתפסה ונקטעה', 'נשברה הרגל של העובד', 'העובד קיבל טיפול במקום', 'ניתנה לו עזרה ראשונה', 'נזקק לניתוח', 'קיבל 3 ימי מחלה', 'חולה בסוכרת', 'העובד התמוטט', 'התקף אפילפסיה', 'נשרף ביד', 'התחשמל', 'דימם מהראש', 'נפרקה לו הכתף', 'חומר ניקוי ניתז לעיניו', 'הובהל למיון', 'נלקח לביה"ח', 'היד הימנית נשברה', 'שבר פתוח ביד', 'האגודל נקטע', 'קטיעת קצה אצבע', 'אצבעותיו נמחצו', 'הוא איבד הכרתו', 'היד\u00ad נשברה', 'האצבע שלו נקטעה'];
      const left = hurt.filter((v) => whatHappened({ d: v }) !== '');
      check('whatHappened: a hurt body part or a loss of consciousness is not shown', left.length === 0, left);
      const work = ['הנהג מיד שבר ימינה', 'העובד מיד קטע את הזרם', 'המפעיל חתך מיד את הגז', 'משטח תפוחי אדמה נשלח למיון', 'בעיה בחדר מיון תפוחי האדמה', 'נשברה רגל של משטח', 'המשאית פונתה לרחבה', 'קרע עמוק ברצועת המסוע', 'זעזוע מוחלט של המסוע', 'חוסר הכרה בנהלי הבטיחות', 'נשבר ראש הברז', 'תקלה בקו מיון תפוחי אדמה', 'המוט נשבר ליד המסוע', 'מלגזה פגעה במדף', 'קטיעת זרם בלוח החשמל'];
      const gone = work.filter((v) => whatHappened({ d: v }) !== v);
      check('whatHappened: a broken rod, a hit shelf and a power cut stay', gone.length === 0, gone);
      const last = (d, r) => meetingAccidents([{ dt: '2026-09-20T08:00:00Z', d, r, ty: '' }], '2026-09-22').lastAccident;
      check('the last accident: a medical description with no injury line shows nothing of it', last('העובד פונה באמבולנס', '').what === '');
      check('the last accident: a medical injury line is not shown either', last('היד נשברה', 'מהות הפגיעה: שבר ביד.').what === '');
      check('the last accident: a plain injury line is the fallback', last('היד נשברה', 'מהות הפגיעה: מכה יבשה.').what === 'מכה יבשה'); }
  check('slide 2: total, reported, the last accident, off site, days since, the note', s2.includes('<a:t>סה"כ 2 תאונות עבודה ב-2026</a:t>') && s2.includes('<a:t>1 מדווחות, 1 לא מדווחות</a:t>') && s2.includes('<a:t>אחרונה: 01/09/2026, מעוצבים: מעיכת אגודל יד ימין</a:t>') && s2.includes('<a:t>מחוץ לשטח המפעל: בדרך הביתה</a:t>') && s2.includes('<a:t>28</a:t>') && s2.includes('<a:t>ללא שינוי, ללא אירועים משבוע שעבר</a:t>'), s2.slice(s2.indexOf('NoAccBadge'), s2.indexOf('NoAccBadge') + 1200));
  check('the big "days" number keeps its size 3200', /sz="3200"[^>]*>[\s\S]{0,120}<a:t>28<\/a:t>/.test(s2));
  const c2 = await partText(out.bytes, 'ppt/charts/chart2.xml');
  check('line chart: only the months of 2026 (06/10/2026: a year\'s total on the same line read as a drop)', /<c:ptCount val="9"\/><c:pt idx="0"><c:v>ינו-26<\/c:v>/.test(c2) && c2.includes('<c:pt idx="8"><c:v>ספט-26</c:v>') && !c2.includes('<c:v>2024</c:v>') && /<c:pt idx="0"><c:v>1<\/c:v>/.test(c2), c2.slice(c2.indexOf('<c:cat>'), c2.indexOf('<c:cat>') + 300));
  check('the years in their own box: 2024 fixed at 9 (Michael), 2025 from inc, 2026 so far', s2.includes('<a:t>סה"כ לשנה: 2024: 9, 2025: 1</a:t>') && s2.includes('<a:t>2026 עד היום: 2</a:t>') && FIXED_YEARS[2024] === 9, s2.slice(s2.indexOf('Y2026Box'), s2.indexOf('Y2026Box') + 900));
  check('the brace and the yellow marker are gone', !s2.includes('Y2026Brace') && !s2.includes('a:highlight'));
  check('the line\'s axis leaves room for the box (max = top month + 2)', c2.includes('<c:max val="3"/>'), c2.match(/<c:max[^>]*>/));
  const s3 = await partText(out.bytes, 'ppt/slides/slide3.xml');
  check('slide 3 cards: total 9, closed 2, open 7 by severity', s3.includes('<a:t>9</a:t>') && s3.includes('<a:t>2</a:t>') && s3.includes('<a:t>פתוחים - 2 בחומרה גבוהה, 5 בינונית</a:t>'), s3.slice(s3.indexOf('Card2'), s3.indexOf('Card2') + 500));
  check('slide 3 high list: 2 open high items as "dept" + " - loc: text"; closures of September by department', s3.includes('<a:t>מפגעים פתוחים בחומרה גבוהה (2)</a:t>') && s3.includes('<a:t> - קילופים: בריחת קיטור בחלק העליון של הארובה</a:t>') && s3.includes('<a:t> פעולות סגירה - ספטמבר 2026 (2)</a:t>') && s3.includes('<a:t>ייצור טוגנים: מפגע אחד נסגר</a:t>') && s3.includes('<a:t>חומר גלם: מפגע אחד נסגר</a:t>'), s3.slice(s3.indexOf('HighSevPanel'), s3.indexOf('HighSevPanel') + 1500));
  check('slide 3 medium list: room is the deck\'s own 12, so all 5 show, the rest empty lines', s3.includes('<a:t>מפגעים פתוחים בחומרה בינונית (5)</a:t>') && !s3.includes('ועוד') && s3.includes('<a:t> - סולם</a:t>'), s3.slice(s3.indexOf('MedSevPanel'), s3.indexOf('MedSevPanel') + 800));
  const zs = readZip(src), zo = readZip(out.bytes);
  const same = (n) => { const a = zs.find((e) => e.name === n), b = zo.find((e) => e.name === n); return a && b && a.crc === b.crc && a.csize === b.csize && Buffer.from(a.raw).equals(Buffer.from(b.raw)); };
  check('slide 4 (near misses), the picture and everything else: byte for byte the same', same('ppt/slides/slide4.xml') && same('ppt/media/image1.png') && same('ppt/presentation.xml') && same('[Content_Types].xml'));
  check('only the five parts that hold data were rewritten', out.changed.sort().join() === 'ppt/charts/chart1.xml,ppt/charts/chart2.xml,ppt/slides/slide1.xml,ppt/slides/slide2.xml,ppt/slides/slide3.xml', out.changed);
  const again = await patchDeck(out.bytes, deckContent(m, ROWS, ref, { s3Month: '2026-09' }));
  check('patching again with the same data changes nothing (no rewrite loop)', again.changed.length === 0 && again.bytes === out.bytes, again.changed);
  check('keyboard characters only in what the server writes', !/[—–־«»…]/.test(s1 + s2 + s3));

  const long = [row(20, '2026-09-22', 'מעצבים', 'מחסן חומרים מסוכנים', 'מחסן החומרים עמוס - חומרים לא הוחזרו למחסן המרכזי ואינם מאוחסנים על מאצרה', 'גבוהה', null, 'פתוח', null),
    row(21, '2026-09-23', 'מעצבים', 'מסוע אריזה (חיבור שני מסועים - יציאה לרובוט)', 'נקודות צביטה חשופות בחיבור בין שני המסועים ביציאה לרובוט', 'גבוהה', null, 'פתוח', null)];
  const ref2 = '2026-09-28', m2 = { hazards: meetingHazards(long, ref2), accidents: meetingAccidents(INC, ref2) };
  const c2x = deckContent(m2, long, ref2, { s3Month: '2026-09' });
  const it = c2x.s3.high[0].items.map((x) => x.join(''));
  const full = deckContent(m2, [row(40, '2026-09-22', 'ייצור טוגנים', '', 'נקודות צביטה חשופות בחיבור בין שני המסועים ביציאה לרובוט', 'גבוהה', null, 'פתוח', null)], ref2, { s3Month: '2026-09' }).s3.high[0].items[0].join('');
  check('a line as long as the 22/09 deck\'s own (72 characters) is not shortened', full === 'ייצור טוגנים - נקודות צביטה חשופות בחיבור בין שני המסועים ביציאה לרובוט', full);
  check('descriptions: the part before " - " (never inside parentheses), cut at a word, one line with the department', it[0] === 'מעצבים - מחסן חומרים מסוכנים: מחסן החומרים עמוס' && /^מעצבים - נקודות צביטה חשופות/.test(it[1]) && !/\(/.test(it[1]) && it.every((x) => x.length <= 76), it);
  check('new this week, none closed yet: "כולם עדיין פתוחים" (not "0 נסגרו")', c2x.s1.NewNote[0] === '2 מפגעים חדשים, כולם עדיין פתוחים' && c2x.s1.NewNote[1] === 'נפתחו השבוע: מעצבים 2', c2x.s1.NewNote);
  // 30/09/2026 (Michael: slide 1 said «8 new hazards» when some were closed;
  // chose «all on one line»): what became of them is in the first line.
  const nn = (rs) => deckContent({ hazards: meetingHazards(rs, ref2), accidents: meetingAccidents(INC, ref2) }, rs, ref2, {}).s1.NewNote;
  const wk = (n, dept, s) => row(n, '2026-09-22', dept, '', 'מפגע ' + n, 'בינונית', null, s, s === 'סגור' ? '2026-09-23' : null);
  const mix = [1, 2, 3, 4, 5].map((n) => wk(n, 'מעצבים', 'סגור')).concat([6, 7, 8].map((n) => wk(n, 'חומר גלם', 'פתוח')));
  check('8 new, 5 closed: "8 מפגעים חדשים: 5 נסגרו, 3 פתוחים"', nn(mix)[0] === '8 מפגעים חדשים: 5 נסגרו, 3 פתוחים', nn(mix));
  check('...and the departments on the second line', /^נפתחו השבוע: /.test(nn(mix)[1]) && /מעצבים/.test(nn(mix)[1]) && /חומר גלם/.test(nn(mix)[1]), nn(mix));
  check('all closed: "כולם כבר נסגרו"', nn(mix.slice(0, 5))[0] === '5 מפגעים חדשים, כולם כבר נסגרו', nn(mix.slice(0, 5)));
  check('one of each: "אחד נסגר, אחד פתוח"', nn([mix[0], mix[7]])[0] === '2 מפגעים חדשים: אחד נסגר, אחד פתוח', nn([mix[0], mix[7]]));
  check('a single one: "מפגע חדש אחד, כבר נסגר" / "נפתח השבוע: מעצבים"', nn([mix[0]])[0] === 'מפגע חדש אחד, כבר נסגר' && nn([mix[0]])[1] === 'נפתח השבוע: מעצבים 1' && nn([mix[7]])[0] === 'מפגע חדש אחד, עדיין פתוח', [nn([mix[0]]), nn([mix[7]])]);
  check('the first line never says "N new" alone when some are closed', !/^\d+ מפגעים חדשים נפתחו השבוע$/.test(nn(mix)[0]));
  const wkc = [wk(1, 'תוצג', 'סגור'), wk(2, 'תוצג', 'סגור'), wk(3, 'תוצג', 'סגור'), wk(4, 'חומר גלם', 'סגור'), wk(5, 'ייצור טוגנים', 'פתוח')];
  const cw = deckContent({ hazards: meetingHazards(wkc, ref2), accidents: meetingAccidents(INC, ref2) }, wkc, ref2, {}).s1;
  check('cards say how many in each department (Michael 06/10/2026), most first', cw.ClosedNote[1] === 'תוצג 3, חומר גלם 1' && cw.NewNote[1] === 'נפתחו השבוע: תוצג 3, ייצור טוגנים 1, חומר גלם 1', [cw.ClosedNote, cw.NewNote]);
  const five = ['מעצבים', 'ייצור טוגנים', 'חומר גלם', 'תוצג', 'מעבדות'].map((dp, i) => wk(60 + i, dp, 'סגור'));
  const cf = deckContent({ hazards: meetingHazards(five, ref2), accidents: meetingAccidents(INC, ref2) }, five, ref2, {}).s1.ClosedNote[1];
  check('five departments do not fit one line: the rest is "ועוד N", within 38 characters', /, ועוד \d$/.test(cf) && cf.length <= 38, cf);
  // 06/10/2026 (Michael: "the numbers in the boxes do not match"): the open card counts what the
  // bars count; a finding with no department is named on it, not added silently.
  const withOther = [wk(70, 'מעבדות', 'פתוח'), wk(71, 'תוצג', 'פתוח'), [ 'נ-5', { date: '2026-09-25' }, '', 'ללא מחלקה', 'משרד שפכים', 'מלגזות', 'בינונית', '', '', null, 'פתוח', null, '' ]];
  const co = deckContent({ hazards: meetingHazards(withOther, ref2), accidents: meetingAccidents(INC, ref2) }, withOther, ref2, {}).s1;
  const barsOpen = Object.values(co.bars['פתוח']).reduce((a, x) => a + x, 0);
  // 13/10/2026: a finding routed to maintenance said "no department" on the card; it is named.
  const toMaint = withOther.map((r) => (r[0] === 'נ-5' ? Object.assign(r.slice(), { 3: 'אחזקה' }) : r));
  const cm = deckContent({ hazards: meetingHazards(toMaint, ref2), accidents: meetingAccidents(INC, ref2) }, toMaint, ref2, {}).s1;
  check('a finding in a department outside the five is named on the card, not "no department"', cm.OpenNote[0] === '3 מפגעים פתוחים' && cm.OpenNote[1] === '2 במחלקות בגרף, ועוד 1 (אחזקה)', cm.OpenNote);
  check('open card = the open in the bars (2), and the one with no department named', co.OpenNote[0] === '3 מפגעים פתוחים' && co.OpenNote[1] === '2 במחלקות בגרף, ועוד 1 בלי מחלקה' && barsOpen === 2, [co.OpenNote, barsOpen]);
  const noOther = deckContent({ hazards: meetingHazards(withOther.slice(0, 2), ref2), accidents: meetingAccidents(INC, ref2) }, withOther.slice(0, 2), ref2, {}).s1;
  check('nothing outside the departments: the card as before', noOther.OpenNote[0] === '2 מפגעים פתוחים' && noOther.OpenNote[1] === 'כולם במחלקות בגרף', noOther.OpenNote);
  const today = [row(80, ref2, 'מעבדות', '', 'סימון מדרגה', 'בינונית', null, 'פתוח', null)];
  const td = deckContent({ hazards: meetingHazards(today, ref2), accidents: meetingAccidents(INC, ref2) }, today, ref2, {}).s1;
  // 13/10/2026 (Michael: "the weekly meeting always deals with the previous week"): a hazard found
  // on the meeting day is open at that meeting but not new; it is new at the next one, once.
  check('a hazard found on the meeting day itself: open in the bars, not new at this meeting', td.bars['פתוח']['מעבדות'] === 1 && !/^מפגע חדש/.test(td.NewNote[0]) && td.labels['מעבדות'].endsWith('חדשים 0'), [td.bars['פתוח'], td.NewNote, td.labels['מעבדות']]);
  { const nx = '2026-10-05', tn = deckContent({ hazards: meetingHazards(today, nx), accidents: meetingAccidents(INC, nx) }, today, nx, {}).s1;
    check('... and new at the next weekly meeting (the week before it)', /^מפגע חדש אחד/.test(tn.NewNote[0]) && tn.labels['מעבדות'].endsWith('חדשים 1'), [tn.NewNote, tn.labels['מעבדות']]);
    const nn = '2026-10-12', t2 = deckContent({ hazards: meetingHazards(today, nn), accidents: meetingAccidents(INC, nn) }, today, nn, {}).s1;
    check('... and not again a week later', t2.labels['מעבדות'].endsWith('חדשים 0'), t2.labels['מעבדות']); }
  // 07/10/2026 (Michael: "2 in high severity, but it does not show what they are"): a line each.
  const on = c2x.s1.OpenNote;
  // 13/12/2026 (Michael: "3 more in high severity that you do not show", "show them all"): the red card is a panel: the total,
  // where they are, "N בחומרה גבוהה:" and a line "dept: hazard" for every one (up to 8, then "ועוד N"), 12pt, the deck's own spacing.
  check('two high-severity hazards: total, where, "2 בחומרה גבוהה:" and a line each (dept: hazard), oldest first', on.length === 5 && on[0] === '2 מפגעים פתוחים' && on[2] === '2 בחומרה גבוהה:' && on[3] === '1. מעצבים: מחסן החומרים עמוס' && on[4].startsWith('2. מעצבים: נקודות צביטה חשופות') && on.exact && on.tight === false && on.sz.join() === '2000,1400,1400,1200,1200', on);
  const cardOf = async (bytes) => { const x = await partText(bytes, 'ppt/slides/slide1.xml'); const i = x.indexOf('name="OpenNote"'); return x.substring(x.lastIndexOf('<p:sp>', i), x.indexOf('</p:sp>', i)); };
  const twoH = await patchDeck(await deck(), c2x), card2 = await cardOf(twoH.bytes);
  check('...in the deck: five lines, 20pt title, 12pt lines, no tight spacing, the hazard lines to the right', (card2.match(/<a:p>/g) || []).length === 5 && (card2.match(/sz="1200"/g) || []).length === 2 && !card2.includes('<a:spcPct val="85000"/>') && card2.includes('<a:t>1. מעצבים: מחסן החומרים עמוס</a:t>'), card2);
  const oneHigh = long.slice(0, 1), c1h = deckContent({ hazards: meetingHazards(oneHigh, ref2), accidents: meetingAccidents(INC, ref2) }, oneHigh, ref2, { s3Month: '2026-09' });
  const back = await cardOf((await patchDeck(twoH.bytes, c1h)).bytes);
  check('a week back to one: four lines, the second high gone', (back.match(/<a:p>/g) || []).length === 4 && back.includes('<a:t>1 בחומרה גבוהה:</a:t>') && !back.includes('נקודות צביטה'), back);
  const mk = (k) => Array.from({ length: k }, (_, i) => row(40 + i, '2026-09-' + String(10 + i).padStart(2, '0'), ['מעצבים', 'ייצור טוגנים', 'חומר גלם', 'תוצג', 'מעבדות'][i % 5], '', 'מפגע ' + (i + 1), 'גבוהה', null, 'פתוח', null));
  const hs = (k) => { const r = mk(k); return deckContent({ hazards: meetingHazards(r, ref2), accidents: meetingAccidents(INC, ref2) }, r, ref2, { s3Month: '2026-09' }).s1.OpenNote; };
  const h8 = hs(8), h9 = hs(9);
  check('eight high-severity hazards: every one has its line, no "ועוד"', h8.length === 3 + 8 && !h8.some((t) => /^ועוד/.test(t)) && h8[2] === '8 בחומרה גבוהה:', h8);
  check('nine: seven lines and "ועוד 2 בחומרה גבוהה"', h9.length === 3 + 8 && h9[2] === '9 בחומרה גבוהה:' && h9[10] === 'ועוד 2 בחומרה גבוהה', h9);
  // 13/12/2026 (Michael: "a running number 1, 2, 3, it is a deck for management"): the lines are numbered by their order, not by the hazard's own number
  check('the high-severity lines run 1, 2, 3 ... in order, whatever the hazards\' own numbers are', h8.slice(3).every((t, i) => t.startsWith((i + 1) + '. ')) && h9.slice(3, 10).every((t, i) => t.startsWith((i + 1) + '. ')) && h9[10] === 'ועוד 2 בחומרה גבוהה', [h8, h9]);
  // a hazard from an investigation shows its action, not the accident's description (actionOnly = tour_hazards.src)
  const inv = [row(75, '2026-12-10', 'ייצור טוגנים', '', 'מלגזה פגעה בעובד', 'גבוהה', null, 'פתוח', null)]; inv[0][8] = 'התקנת מגן פיזי ליד המסוע';
  const ci = (ao) => deckContent({ hazards: meetingHazards(inv, ref2), accidents: meetingAccidents(INC, ref2) }, inv, ref2, { s3Month: '2026-09', actionOnly: ao }).s1.OpenNote;
  check('a hazard from an investigation: the action to do is shown; a tour hazard keeps its description', ci([75])[3] === '1. ייצור טוגנים: התקנת מגן פיזי ליד המסוע' && ci([])[3] === '1. ייצור טוגנים: מלגזה פגעה בעובד', [ci([75]), ci([])]);
  const four = mk(4), c5 = hs(5);

  const manyClosed = ['מעצבים', 'ייצור טוגנים', 'חומר גלם', 'תוצג', 'מעבדות'].map((dp, i) => row(30 + i, '2026-09-01', dp, '', 'x', 'נמוכה', null, 'סגור', '2026-09-1' + i));
  const cc = deckContent({ hazards: meetingHazards(manyClosed, ref2), accidents: meetingAccidents(INC, ref2) }, manyClosed, ref2, { s3Month: '2026-09' });
  const zs3 = setList(slide3, 'HighSevPanel', cc.s3.high, (n) => ['ועוד ' + n + ' מפגעים', ''], []);
  check('closures: a line for each of the 5 departments (06/10/2026), no "ועוד"', ['מעצבים', 'ייצור טוגנים', 'חומר גלם', 'תוצג', 'מעבדות'].every((dp) => zs3.includes('<a:t>' + dp + ': מפגע אחד נסגר</a:t>')) && !zs3.includes('ועוד'), zs3.slice(zs3.indexOf('פעולות'), zs3.indexOf('פעולות') + 1500));

  // Michael 29/09: a hazard of this week closed since is green, not orange.
  const wkRows = [row(44, '2026-09-22', 'מעצבים', '', 'ג\'ריקן', 'בינונית', null, 'סגור', '2026-09-23'), row(45, '2026-09-22', 'מעצבים', '', 'קופסה', 'בינונית', null, 'פתוח', null),
    row(46, '2026-09-22', 'מעצבים', '', 'ארון', 'בינונית', null, 'סגור', '2026-09-23'), row(7, '2026-09-01', 'מעצבים', '', 'חדר חשמל', 'בינונית', null, 'פתוח', null), row(2, '2026-09-01', 'מעצבים', '', 'ישן', 'בינונית', null, 'סגור', '2026-09-10')];
  const wb = deckContent({ hazards: meetingHazards(wkRows, '2026-09-28'), accidents: meetingAccidents(INC, '2026-09-28') }, wkRows, '2026-09-28', { s3Month: '2026-09' }).s1.bars;
  check('this week\'s closed hazards are counted green (closed); red = every open one, new or old', wb['סגור']['מעצבים'] === 3 && wb['פתוח']['מעצבים'] === 2 && wb['Totals']['מעצבים'] === 2, wb);

  // slide 4 (Michael 06/10/2026: "connect it too")
  const NM = [{ id: 'a', d: '2025-10-27', area: 'אזור הרובוט', descr: 'תחקיר פתוח שנגרר מ-2025', s: 'פתוח' }, { id: 'b', d: '2026-05-19', area: 'תוצ"ג / מעוצבים', descr: 'נפילת מלגזה', s: 'בטיפול' },
    { id: 'c', d: '2026-05-28', area: 'קילופים / אחזקה', descr: 'שפך חומצה פרצטית', s: 'פתוח' }, { id: 'd', d: '2026-04-02', area: 'מעבדה', descr: 'נסגר', s: 'סגור' }, { id: 'e', d: '2026-09-15', area: 'אריזה', descr: 'מלגזה ליד עובד', s: 'סגור' }];
  const o4 = await patchDeck(src, deckContent(m, ROWS, ref, { nearMiss: NM, repMonth: '2026-09' }));
  const s4 = await partText(o4.bytes, 'ppt/slides/slide4.xml');
  check('slide 4: the month\'s near misses (one in September, closed or not) and the month', o4.report.length === 0 && s4.includes('<a:t>החודש דווח אירוע "כמעט ונפגע" אחד</a:t>') && s4.includes('<a:t>ספטמבר 2026 - דוח חודשי</a:t>'), [o4.report, s4.slice(0, 900)]);
  check('slide 4: the open investigations, oldest first, DD/MM/YYYY, "in progress" said, the closed ones left out', s4.includes('<a:t>סקירת תחקירים - 2 אירועים ב-2026 ו-1 תחקיר פתוח מ-2025:</a:t>') && s4.indexOf('<a:t>27/10/2025</a:t>') < s4.indexOf('<a:t>19/05/2026</a:t>') && s4.includes('<a:t>נפילת מלגזה - התחקיר בביצוע</a:t>') && s4.includes('<a:t> - קילופים / אחזקה: </a:t>') && !s4.includes('נסגר</a:t>') && !s4.includes('מלגזה ליד עובד'), s4.slice(s4.indexOf('Event2Card'), s4.indexOf('Event2Card') + 1500));
  const none4 = await partText((await patchDeck(src, deckContent(m, ROWS, ref, { nearMiss: [], repMonth: '2026-09' }))).bytes, 'ppt/slides/slide4.xml');
  check('slide 4 with nothing: "לא אירעו" and "אין תחקירים פתוחים"', none4.includes('<a:t>החודש לא אירעו אירועי "כמעט ונפגע"</a:t>') && none4.includes('<a:t>סקירת תחקירים: אין תחקירים פתוחים</a:t>') && !none4.includes('27.10.2025'), none4.slice(none4.indexOf('Event2Card'), none4.indexOf('Event2Card') + 900));
  check('keyboard characters only on slide 4', !/[—–־«»…·]/.test(s4));

  // slide 3 = monthly (Michael 29/09)
  const noS3 = await patchDeck(src, deckContent(m, ROWS, ref));
  const same3 = (() => { const a = readZip(src).find((e) => e.name === 'ppt/slides/slide3.xml'), b = readZip(noS3.bytes).find((e) => e.name === 'ppt/slides/slide3.xml'); return a.crc === b.crc && Buffer.from(a.raw).equals(Buffer.from(b.raw)); })();
  check('mid-month: slide 3 is left exactly as it is (slides 1-2 still updated)', same3 && noS3.changed.includes('ppt/slides/slide1.xml') && !noS3.changed.includes('ppt/slides/slide3.xml'), noS3.changed);
  const mo = [row(1, '2026-08-10', 'תוצג', '', 'נסגר באוקטובר', 'גבוהה', null, 'סגור', '2026-10-02'), row(2, '2026-08-11', 'תוצג', '', 'נסגר באוגוסט', 'בינונית', null, 'סגור', '2026-08-20'), row(3, '2026-09-05', 'תוצג', '', 'נפתח בספטמבר', 'בינונית', null, 'פתוח', null), row(4, null, 'מעבדות', '', 'ישן בלי תאריך', 'נמוכה', null, 'פתוח', null)];
  const aug = deckContent({ hazards: meetingHazards(mo, '2026-10-06'), accidents: meetingAccidents(INC, '2026-10-06') }, mo, '2026-10-06', { s3Month: '2026-08' }).s3;
  check('the month\'s report is as of its end: closed later = open then, opened after = not counted, no date = counted', aug.Card0[0] === '3' && aug.Card1[0] === '1' && aug.Card2[0] === '2' && aug.Card2[1] === 'פתוחים - 1 בחומרה גבוהה, 1 נמוכה' && aug.high[1].items.join() === 'תוצג: מפגע אחד נסגר', aug);
  check('the closures header names that month', typeof aug.high[1].header === 'function' && aug.high[1].header(' x') === ' פעולות סגירה - אוגוסט 2026 (1)', aug.high[1].header(' x'));

  console.log('\n4. the meeting date');
  check('Sunday to Wednesday: this week\'s Tuesday; Thursday on: next week\'s', defaultMeeting('2026-09-27') === '2026-09-29' && defaultMeeting('2026-09-28') === '2026-09-29' && defaultMeeting('2026-09-30') === '2026-09-29' && defaultMeeting('2026-10-01') === '2026-10-06' && defaultMeeting('2026-10-03') === '2026-10-06');
  check('a date set in the app wins while current (e.g. Wednesday), an old one does not', meetingDate('2026-09-28', '2026-09-30') === '2026-09-30' && meetingDate('2026-10-05', '2026-09-30') === '2026-10-06');

  console.log('\n5. the endpoint');
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs', TRUSTEE_NOTIFY_SECRET: 'nsec' };
  const HZ = [{ id: 'h1', n: 1, d: '2026-09-14', tour_no: 1, dept: 'ייצור טוגנים', descr: 'x', sev: 'גבוהה', s: 'פתוח' }];
  function world(o) {
    const w = { state: Object.assign({}, o.state || {}), puts: [], file: o.file, cTag: o.cTag || 'c1' };
    globalThis.fetch = async (url, init) => {
      const u = String(url), mth = (init && init.method) || 'GET';
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.startsWith(SB + '/auth/v1/user')) return json({ id: 'a', is_anonymous: true });
      if (u.startsWith(SB + '/rest/v1/tour_hazards')) return json(HZ);
      if (u.startsWith(SB + '/rest/v1/trustee_reports') || u.startsWith(SB + '/rest/v1/tasks')) return json([]);
      if (u.startsWith(SB + '/rest/v1/inc')) return json(INC);
      if (u.startsWith(SB + '/rest/v1/near_miss')) return json(o.nm || []);
      if (u.startsWith(SB + '/rest/v1/server_state')) { if (mth === 'POST') { JSON.parse(init.body).forEach((r) => { w.state[r.key] = r.value; }); return new Response(null, { status: 201 }); } return json(Object.keys(w.state).map((k) => ({ key: k, value: w.state[k] }))); }
      if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'sviva@tapugan.co.il', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite' }]);
      if (u.startsWith('https://graph.microsoft.com/') && mth === 'GET') { if (o.missing) return json({}, 404); if (/:\/content$/.test(u)) return /^Bearer \S+/.test((init.headers || {}).Authorization || '') ? new Response(w.file, { status: 200 }) : json({}, 401); return json({ cTag: w.cTag, lastModifiedDateTime: '2026-09-22T06:23:00Z', webUrl: 'https://od/deck' }); }
      if (u.startsWith('https://graph.microsoft.com/') && mth === 'PUT') {
        if (o.conflict && !/%D7%90%D7%A8%D7%9B%D7%99%D7%95%D7%9F/.test(u)) return json({ error: { code: 'resourceModified', message: 'The resource has changed since the caller last read it' } }, 409);
        if (o.locked && !/%D7%90%D7%A8%D7%9B%D7%99%D7%95%D7%9F/.test(u)) return json({ error: { code: 'resourceLocked' } }, 423);
        w.puts.push({ path: decodeURIComponent(u.split('/root:/')[1]), body: init.body }); if (!/%D7%90%D7%A8%D7%9B%D7%99%D7%95%D7%9F/.test(u)) w.file = init.body; return json({ cTag: 'c-ours-' + w.puts.length, webUrl: 'https://od/deck' });
      }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  let w = world({ file: src });
  let r = await runDeck(ENV, false);
  check('first run: the deck as it was is copied to ארכיון/מצגות, then the updated deck replaces it in folder 13', r.ok && r.pushed && w.puts.length === 2 && new RegExp('13_סיורי מפגעים/' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).substring(0, 4) + '/ארכיון/מצגות/מצגת שבועית\\.חודשית - 22-09-2026 09\\.23\\.pptx').test(w.puts[0].path) && new RegExp('13_סיורי מפגעים/' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).substring(0, 4) + '/מצגת שבועית\\.חודשית\\.pptx:/content').test(w.puts[1].path), w.puts.map((p) => p.path));
  const s1st = Object.assign({}, w.state);
  const [ilY, ilM] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').map(Number); // the month before the Israel month, as the server
  const prevM = new Date(Date.UTC(ilY, ilM - 1, 0)).toISOString().substring(0, 7);
  check('the first run of a month writes slide 3 for the month that ended, and remembers it', w.state.deck_s3_month === prevM && (await partText(w.puts[1].body, 'ppt/slides/slide3.xml')) !== slide3, w.state.deck_s3_month);
  const written = w.puts[1].body;
  // 13/10/2026: slide 3 is a month-end snapshot; its title said "up-to-date data".
  { const t3 = await partText(w.puts[1].body, 'ppt/slides/slide3.xml'); const ld = new Date(Date.UTC(+prevM.substring(0, 4), +prevM.substring(5, 7), 0)).toISOString().substring(0, 10);
    check('slide 3 title: "as of" the last day of that month, not "up-to-date data"', t3.includes('נכון ל-' + ld.substring(8, 10) + '/' + ld.substring(5, 7) + '/' + ld.substring(0, 4)) && !t3.includes('נתונים מעודכנים'), (/name="Title"[\s\S]{0,600}/.exec(t3) || [''])[0].replace(/<[^>]+>/g, '|')); }
  w = world({ file: written, state: s1st, cTag: 'c-ours-2' });
  r = await runDeck(ENV, false);
  check('nothing changed since: one metadata read, nothing written', !r.pushed && r.reason === 'unchanged' && !w.puts.length, r);
  check('every answer of a run says what slide 1 counts (15/12/2026, lesson 374): shows.closed_this_week is a list of {id, dept} and open_now a number', Array.isArray(r.shows && r.shows.closed_this_week) && typeof r.shows.open_now === 'number' && r.shows.closed_this_week.every((x) => 'id' in x && 'dept' in x), r.shows);
  { // retro 16/12/2026: shows lists only what slide 1 counts (the five departments), same as the slide's total
    const rw = (id, d, st, cl) => { const x = new Array(13).fill(''); x[0] = id; x[1] = '2026-12-01'; x[3] = d; x[10] = st; x[11] = cl; return x; };
    const hz = meetingHazards([rw(1, 'מעצבים', 'סגור', '2026-12-15'), rw(2, 'שפכים', 'סגור', '2026-12-15'), rw(3, 'שפכים', 'פתוח', '')], '2026-12-15');
    const sh = deckShows({ hazards: hz });
    check('shows with no data is null, not an empty list (retro 16/12/2026)', deckShows({}).closed_this_week === null && deckShows({}).open_now === null, deckShows({}));
    check('shows.closed_this_week equals the slide total and leaves out a department outside the five (retro 16/12/2026)', sh.closed_this_week.length === hz.total.closedThisWeek && sh.closed_this_week.length === 1 && sh.open_now === hz.total.open, sh); }
  // retro 20/10/2026: a failed run's error is cleared by the next run that finds nothing to do; a chart error is not
  w = world({ file: written, state: Object.assign({}, s1st, { deck_err: 'timeout', deck_err_kind: 'run', deck_err_at: '2026-10-20T01:00:00Z' }), cTag: 'c-ours-2' });
  r = await runDeck(ENV, false);
  check('a failed run, then a run with nothing to do: deck_err is cleared', r.reason === 'unchanged' && !w.state.deck_err, w.state);
  w = world({ file: written, state: Object.assign({}, s1st, { deck_err: 'chart error', deck_err_kind: 'chart', deck_err_at: '2026-10-20T01:00:00Z' }), cTag: 'c-ours-2' });
  r = await runDeck(ENV, false);
  check('a chart error stays through a run with nothing to do', r.reason === 'unchanged' && w.state.deck_err === 'chart error', w.state);
  w = world({ file: written, state: s1st, cTag: 'bumped-by-onedrive' });
  r = await runDeck(ENV, false);
  check('cTag bumped, the file already up to date: nothing written, cTag remembered (no loop)', !r.pushed && r.reason === 'already up to date' && !w.puts.length && w.state.deck_ctag === 'bumped-by-onedrive', r);
  w = world({ file: src, state: s1st, cTag: 'someone-saved-old' });
  r = await runDeck(ENV, false);
  check('same meeting date, the file changed: rewritten, not archived again', r.pushed && w.puts.length === 1 && !/ארכיון/.test(w.puts[0].path), w.puts.map((p) => p.path));
  // Michael 29/09: slide 3 now, for this month so far, once
  const curM = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).substring(0, 7);
  w = world({ file: written, state: s1st, cTag: 'c-ours-2' });
  r = await runDeck(ENV, true, curM);
  const s3now = r.pushed && (await partText(w.puts[w.puts.length - 1].body, 'ppt/slides/slide3.xml'));
  const moName = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'][+curM.substring(5) - 1];
  { const td = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); check('slide 3 on request: the title says today', !!s3now && s3now.includes('נכון ל-' + td.substring(8, 10) + '/' + td.substring(5, 7) + '/' + td.substring(0, 4))); }
  check('slide 3 on request: this month so far, and the month-end write is still due (deck_s3_month kept)', !!s3now && s3now.includes('פעולות סגירה - ' + moName) && !(await partText(written, 'ppt/slides/slide3.xml')).includes('פעולות סגירה - ' + moName) && w.state.deck_s3_month === s1st.deck_s3_month, [r.pushed, w.state.deck_s3_month]);
  { // 04/11/2026 (retro): nothing to change in the file after a version bump: deck_ver is still written, or the old-version gap is reported every meeting morning
    const hd = readFileSync(new URL('../../functions/api/hazard-deck.js', import.meta.url), 'utf8');
    check('the "already up to date" branch writes deck_ver too', /deck_week: date, deck_ver: String\(DECK_VERSION\), \.\.\.\(s3Month/.test(hd));
  }
  w = world({ file: src, state: Object.assign({}, s1st, { deck_ver: '9' }), cTag: 'someone-saved-old' });
  r = await runDeck(ENV, false);
  check('a new look (DECK_VERSION) on the same meeting date: the deck as it was goes to the archive first, slide 3 rewritten', r.pushed && w.puts.length === 2 && /ארכיון/.test(w.puts[0].path) && w.state.deck_ver !== '9', w.puts.map((p) => p.path));
  // 13/10/2026: a department in the chart the data does not have: written, but shown as an error.
  {
    const odd = await deck(chart1.split('<c:v>מעבדות</c:v>').join('<c:v>מחלקה שנמחקה</c:v>'));
    w = world({ file: odd });
    r = await runDeck(ENV, true);
    check('a chart department the data does not have: the deck is written and deck_err names it', r.pushed && /מחלקה שנמחקה/.test(w.state.deck_err || ''), [r.pushed, w.state.deck_err]);
    w = world({ file: src });
    r = await runDeck(ENV, true);
    check('... and a normal run clears it', r.pushed && !w.state.deck_err, w.state.deck_err);
  }
  w = world({ file: src, locked: true });
  r = await runDeck(ENV, false);
  check('open in PowerPoint (423): a clear message, retried by the next run', !r.ok && r.locked && /המצגת פתוחה/.test(r.error) && w.state.deck_err, r);
  w = world({ file: src, conflict: true });
  r = await runDeck(ENV, false);
  check('a parallel run wrote a moment ago (409): not recorded as an error, retried', !r.ok && r.retry && !w.state.deck_err, [r, w.state.deck_err]);
  w = world({ file: src, missing: true });
  r = await runDeck(ENV, false);
  check('no deck in the folder: says where it looked', !r.ok && /מצגת שבועית\.חודשית\.pptx/.test(r.error), r);
  w = world({ file: src });
  const req = (h, b) => new Request('https://tapugan-safety.pages.dev/api/hazard-deck', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h), body: JSON.stringify(b || {}) });
  let res = await onRequest({ request: req({ authorization: 'Bearer anon' }, {}), env: ENV });
  check('anonymous: refused', res.status === 401 || res.status === 403, res.status);
  res = await onRequest({ request: req({ 'x-notify-secret': 'nsec' }, {}), env: ENV });
  const j = await res.json();
  check('with the server secret: runs', j.ok && j.pushed, j);

  // 13/10/2026: PowerPoint saved the department labels as "dept\r\n..." (read from the live deck
  // with od-read). Split on '\n' alone left "dept\r", nothing matched, every bar was written 0
  // and every "Totals" label said "all closed" while 18 were open.
  {
    const vals = { 'ייצור טוגנים': 3, 'מעצבים': 0, 'חומר גלם': 5, 'תוצג': 3, 'מעבדות': 6 };
    const cr = (x) => x.replace(/<c:v>(ייצור טוגנים|מעצבים|חומר גלם|תוצג|מעבדות)<\/c:v>/g, (a, d) => '<c:v>' + d + '\r\nנסגרו 1\r\nחדשים 0</c:v>');
    const crOnly = (x) => x.replace(/<c:v>(ייצור טוגנים|מעצבים|חומר גלם|תוצג|מעבדות)<\/c:v>/g, (a, d) => '<c:v>' + d + '\r</c:v>');
    const ent = (x) => x.replace(/<c:v>(ייצור טוגנים|מעצבים|חומר גלם|תוצג|מעבדות)<\/c:v>/g, (a, d) => '<c:v>' + d + '_x000D_\nנסגרו 1</c:v>');
    for (const [label, f] of [['"dept\\r\\n..."', cr], ['"dept\\r" (what was left in the live deck)', crOnly], ['"dept_x000D_\\n..."', ent]]) {
      const rep = [];
      const out = setBars(f(chart1), { 'פתוח': vals, 'Totals': vals }, 10, rep, Object.fromEntries(Object.keys(vals).map((d) => [d, d + '\nנסגרו 2\nחדשים 1'])));
      const ser = (n) => (out.match(/<c:ser>[\s\S]*?<\/c:ser>/g) || []).find((x) => x.includes('<c:v>' + n + '</c:v>')) || '';
      const nums = (x) => [...((/<c:numLit>([\s\S]*?)<\/c:numLit>/.exec(x) || [])[1] || '').matchAll(/<c:pt idx="\d+"><c:v>([^<]*)<\/c:v>/g)].map((m) => +m[1]);
      check('chart labels saved by PowerPoint as ' + label + ': the open bars get their numbers', nums(ser('Totals')).join() === '3,0,5,3,6' && nums(ser('פתוח')).join() === '3,0,5,3,6', [nums(ser('Totals')), nums(ser('פתוח'))]);
      check('... and the department label gets its second line back', /<c:v>חומר גלם\nנסגרו 2\nחדשים 1<\/c:v>/.test(ser('Totals')), (/<c:cat>[\s\S]*?<\/c:cat>/.exec(ser('Totals')) || [''])[0].slice(0, 300));
      check('... and no "category not matched" in the report', !rep.some((x) => /not matched/.test(x)), rep);
    }
    const rep = [];
    setBars(chart1.split('<c:v>מעבדות</c:v>').join('<c:v>מעבדה ישנה</c:v>'), { 'פתוח': vals }, 10, rep);
    check('a category the data does not have is reported, not silently written 0', rep.some((x) => /not matched/.test(x) && /מעבדה ישנה/.test(x)), rep);
    check('catName: trims, and reads every kind of line break', catName('תוצג\r') === 'תוצג' && catName('תוצג_x000D_\nנסגרו') === 'תוצג' && catName('תוצג\nא') === 'תוצג' && catName(' תוצג ') === 'תוצג');
  }

  console.log('\n7. slide 5, the committee actions (29/10/2026): a copy of slide 4 added once');
  {
    const REL = '<?xml version="1.0"?><Relationships xmlns="r"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout7.xml"/></Relationships>';
    const real = async (rels4) => writeZip([
      { name: '[Content_Types].xml', text: '<Types><Override PartName="/ppt/slides/slide4.xml" ContentType="x"/></Types>' },
      { name: 'ppt/presentation.xml', text: '<p:presentation><p:sldIdLst><p:sldId id="563" r:id="rId2"/><p:sldId id="527" r:id="rId5"/></p:sldIdLst></p:presentation>' },
      { name: 'ppt/_rels/presentation.xml.rels', text: '<Relationships><Relationship Id="rId2" Type="t" Target="slides/slide1.xml"/><Relationship Id="rId10" Type="c" Target="c.xml"/></Relationships>' },
      { name: 'ppt/slides/slide1.xml', text: slide1 }, { name: 'ppt/slides/slide2.xml', text: slide2 }, { name: 'ppt/slides/slide3.xml', text: slide3 },
      { name: 'ppt/slides/slide4.xml', text: slide4.replace('<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="196B24"/></a:solidFill>').replace('<p:spTree>', '<p:spTree>' + SP('Header', P(R('תחקירי "כמעט ונפגע"', 2800, 1, 'C00000'), R('   |   דוח חודשי', 1400, null, '595959')))) }, { name: 'ppt/slides/_rels/slide4.xml.rels', text: rels4 },
      { name: 'ppt/charts/chart1.xml', text: chart1 }, { name: 'ppt/charts/chart2.xml', text: chart2 },
      { name: 'ppt/media/image1.png', method: 0, crc: 0, csize: IMG.length, usize: IMG.length, raw: IMG, time: 0, date: 0x21 },
    ]);
    const src5 = await real(REL);
    const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const com = [{ n: 62, dept: 'אחזקה', resp: 'הנדסה', action: 'לתקן מעקה', due: day(10), s: 'פתוח' },
      { n: 61, dept: 'ייצור טוגנים', resp: null, action: 'להחליף חיבור', due: day(-3), s: 'פתוח' }, { n: 63, dept: 'מעבדות', action: 'ללא יעד', due: null, s: 'פתוח' }];
    const o1 = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: com }));
    const es = readZip(o1.bytes), g = (n) => es.find((e) => e.name === n);
    check('slide 5 and its rels are new parts; the deck now lists five slides, in order', !!g('ppt/slides/slide5.xml') && !!g('ppt/slides/_rels/slide5.xml.rels') && (await entryText(g('ppt/presentation.xml'))).match(/<p:sldId /g).length === 3);
    check('presentation.xml: the new slide id is the next free one and points at a new rId (11, as rId10 was the highest)', /<p:sldId id="564" r:id="rId11"\/><\/p:sldIdLst>/.test(await entryText(g('ppt/presentation.xml'))) && /Id="rId11"[^>]*Target="slides\/slide5.xml"/.test(await entryText(g('ppt/_rels/presentation.xml.rels'))));
    check('[Content_Types].xml has the slide 5 override', /PartName="\/ppt\/slides\/slide5.xml"/.test(await entryText(g('[Content_Types].xml'))));
    const s5 = await entryText(g('ppt/slides/slide5.xml'));
    check('the copy keeps slide 4 look and picture rel, with its own shape names', /name="CommitteeCard"/.test(s5) && /name="CommitteeList"/.test(s5) && !/Event[12]Card/.test(s5) && (await entryText(g('ppt/slides/_rels/slide5.xml.rels'))) === REL);
    check('card: 3 open, 1 overdue', /3 פעולות פתוחות מתחקירים ומהוועדה/.test(s5) && /באיחור: 1 \| נכון ל-/.test(s5), s5.match(/<a:t>[^<]*<\/a:t>/g).slice(0, 5));
    check('card: red while something is overdue (the fill, not a text colour)', /name="CommitteeCard"[\s\S]*?<\/a:prstGeom><a:solidFill><a:srgbClr val="C00000"\/>/.test(s5));
    check('the slide title says what it is', /<a:t>פעולות לוועדה<\/a:t>/.test(s5), s5.match(/<a:t>[^<]*<\/a:t>/g).slice(0, 3));
    const order = [s5.indexOf('להחליף חיבור'), s5.indexOf('לתקן מעקה'), s5.indexOf('ללא יעד')];
    check('overdue first, then by due date, no due date last; "(באיחור)" on the overdue one only', order[0] > 0 && order[0] < order[1] && order[1] < order[2] && /להחליף חיבור \(באיחור\)/.test(s5) && !/לתקן מעקה \(באיחור\)/.test(s5), order);
    check('every other part is untouched (slide 3, the picture)', ['ppt/slides/slide3.xml', 'ppt/media/image1.png'].every((n) => { const x = readZip(src5).find((e) => e.name === n), y = g(n); return x.crc === y.crc && Buffer.from(x.raw).equals(Buffer.from(y.raw)); }));
    const o2 = await patchDeck(o1.bytes, deckContent(m, ROWS, ref, { committee: com }));
    const e2 = readZip(o2.bytes);
    check('a second run adds nothing: same part list, one slide 5, nothing changed', e2.length === es.length && (await entryText(e2.find((e) => e.name === 'ppt/presentation.xml'))).match(/<p:sldId /g).length === 3 && !o2.changed.length, o2.changed);
    const o3 = await patchDeck(o1.bytes, deckContent(m, ROWS, ref, { committee: [] }));
    const s5b = await entryText(readZip(o3.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'));
    check('nothing open: a green card that says so, one plain line, no stale items', /אין פעולות פתוחות מתחקירים ומהוועדה/.test(s5b) && /אין פעולות פתוחות</.test(s5b) && !/לתקן מעקה/.test(s5b) && /196B24/.test(s5b));
    const many = Array.from({ length: 14 }, (_, i) => ({ n: 70 + i, dept: 'אחזקה', action: 'פעולה ' + i, due: day(5 + i), s: 'פתוח' }));
    const o4 = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: many }));
    const s5c = await entryText(readZip(o4.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'));
    check('14 open: 8 lines and "ועוד 6 פעולות" (room 9)', (s5c.match(/פעולה \d+/g) || []).length === 8 && /ועוד 6 פעולות/.test(s5c), (s5c.match(/פעולה \d+/g) || []).length);
    const odd = await patchDeck(await real(REL.replace('</Relationships>', '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/n1.xml"/></Relationships>')), deckContent(m, ROWS, ref, { committee: com }));
    check('a slide 4 with notes is not copied: skipped and reported, nothing else broken', !readZip(odd.bytes).find((e) => e.name === 'ppt/slides/slide5.xml') && odd.report.some((x) => /committee slide not added/.test(x)), odd.report);

    // Slide 6 (29/12/2026): the trustees by department. Invented names.
    const TR = { trustees: [{ n: 'נאמן א', dep: 'ייצור ואריזה', active: true }, { n: 'נאמן ב', dep: 'מט"ש', active: true }, { n: 'לא פעיל', dep: 'מעבדה', active: false }],
      tasks: [1, 2, 3, 8].map((n) => ({ n, t: 'בדיקה ' + n, active: true })),
      reports: [{ u: 'נאמן א', t: 1, d: '2026-09-02' }, { u: 'נאמן א', t: 1, d: '2026-09-03' }, { u: 'נאמן א', t: 2, d: '2026-09-04' }, { u: 'נאמן א', t: 8, d: '2026-09-05' }, { u: 'מנהל', t: 3, d: '2026-09-06' }, { u: 'נאמן א', t: 3, d: '2026-12-01' }],
      managerOf: (dep) => managerOf({ 'ייצור טוגנים': 'מנהל י' }, dep) };
    const s6 = buildS6(TR, '2026-09-07');
    const A = s6.rows.find((r) => r.name === 'נאמן א');
    check('trustees: distinct tasks this week and month, closure (8), later reports and inactive out, manager by department', s6.total === 3 && s6.rows.length === 2 && A.week === 2 && A.month === 2 && A.mgr === 'מנהל י' && s6.rows.find((r) => r.name === 'נאמן ב').mgr === '' && s6.last === '2026-09-05' && s6.onTarget === 1, s6);
    const s6b = buildS6(TR, '2026-09-15');
    check('a week later: nothing this week, the month keeps its tasks; due by now grows by 2 a week up to the catalogue', s6b.rows.find((r) => r.name === 'נאמן א').week === 0 && s6b.rows.find((r) => r.name === 'נאמן א').month === 2 && s6.due === 2 && s6b.due === 3 && s6b.onTarget === 0, s6b);
    check('no active trustees or no tasks: no slide', buildS6({ trustees: [], tasks: TR.tasks, reports: [] }, '2026-10-06') === null && buildS6({ trustees: TR.trustees, tasks: [], reports: [] }, '2026-10-06') === null);
    const t1 = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: com, trustees: TR, addTrustees: true }));
    const te = readZip(t1.bytes), t6 = te.find((e) => e.name === 'ppt/slides/slide6.xml');
    const x6 = t6 ? await entryText(t6) : '';
    check('the trustee slide is added after the committee one, with its table, checks and no leftover cards', !!t6 && /name="TrusteeTable"/.test(x6) && /בדיקה 1 \| בדיקה 2<[\s\S]*>בדיקה 3</.test(x6) && !/Event[12]Card/.test(x6) && t1.report.includes('trustee slide added'), t1.report);
    const t2 = await patchDeck(t1.bytes, deckContent(m, ROWS, ref, { committee: com, trustees: TR, addTrustees: false }));
    check('a second run changes nothing', !t2.changed.length, t2.changed);
    const saved = setTrusteeShapes(x6.replace('<a:tblPr/>', '<a:tblPr firstRow="1"/>'), buildS6(TR, ref));
    check('PowerPoint rewriting the XML alone is not a change', saved.indexOf('<a:tblPr firstRow="1"/>') >= 0);
    const t3 = await patchDeck(src5, deckContent(m, ROWS, ref, { trustees: TR, addTrustees: false }));
    check('a deleted trustee slide is not added again', !readZip(t3.bytes).some((e) => e.name === 'ppt/slides/slide6.xml' || e.name === 'ppt/slides/slide5.xml') && t3.report.some((r) => /not added again/.test(r)), t3.report);
    const mg = parseManagers([{ v: ['1. x'] }, { v: ['חומר גלם', 'פלוני', 'a@b.co'] }, { v: ['2. y'] }, { v: ['הנדסה + מנהל אחזקה (אלמוני)', 'c@d.co'] }, { v: ['3. z'] }, { v: ['תוצג', 'לא'] }]);
    check('managers from the recipients sheet: part 1 by department, maintenance from the bracket', JSON.stringify(mg) === JSON.stringify({ 'חומר גלם': 'פלוני', 'אחזקה': 'אלמוני' }), mg);
    // Marked "not a defect" = never reported. 3 notes that drop the report, 3 that keep it.
    const noted = (note) => buildS6({ ...TR, reports: [{ u: 'נאמן א', t: 1, d: '2026-09-02', s: 'נסגר', mgr_note: note }] }, '2026-09-07').rows.find((r) => r.name === 'נאמן א');
    check('not-a-defect filter: 3 notes that drop the report', ['לא רלוונטי', '  לא רלוונטי: כפול', 'לא רלוונטי - לא ליקוי'].every((n) => { const r = noted(n); return r.week === 0 && r.month === 0 && r.last === ''; }));
    check('not-a-defect filter: 3 notes that keep it', ['', 'טופל, לא רלוונטי יותר', 'רלוונטי'].every((n) => noted(n).week === 1));
    // Text with $ must reach the slide as it is (security review of PR 3936).
    const DOL = { ...TR, tasks: [{ n: 1, t: 'a$&b', active: true }, { n: 2, t: "c$'d", active: true }, { n: 3, t: 'e$`f', active: true }] };
    const d1 = await patchDeck(src5, deckContent(m, ROWS, ref, { trustees: DOL, addTrustees: true }));
    const xd = await entryText(readZip(d1.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'));
    check('a $ pattern in a task name does not copy parts of the XML into the slide', (xd.match(/<\/p:spTree>/g) || []).length === 1 && (xd.match(/<p:sld[ >]/g) || []).length === 1 && xd.includes('a$&amp;b') && xd.includes('e$`f'), xd.length);
    // Pairs for the two new text filters: maintenance's manager in brackets, and a joined department name.
    const part2 = (a) => parseManagers([{ v: ['2. y'] }, { v: [a, 'c@d.co'] }])['אחזקה'];
    check('bracket filter: 3 rows that name a manager', part2('הנדסה + מנהל אחזקה (אלמוני)') === 'אלמוני' && part2('אחזקה ( פלוני אלמוני )') === 'פלוני אלמוני' && part2('(אלמוני) הנדסה') === 'אלמוני');
    check('bracket filter: 3 rows that do not', !part2('הנדסה + מנהל אחזקה') && !part2('הנדסה ()') && !part2('הנדסה (אלמוני'));
    const MAP = { 'אחזקה': 'א', 'מעבדות': 'ב', 'חומר גלם': 'ג' };
    check('joined departments: 3 that find a manager', managerOf(MAP, 'אחזקה וחשמל') === 'א' && managerOf(MAP, 'מעבדות ואיכות') === 'ב' && managerOf(MAP, 'חומר גלם') === 'ג');
    check('joined departments: 3 that do not', managerOf(MAP, 'ועדה') === '' && managerOf(MAP, 'שיווק ומכירות') === '' && managerOf(MAP, '') === '');
    const ctl = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: [{ n: 1, dept: 'אחזקה\u0007', resp: 'ה\u0001נדסה', action: 'לתקן\u000b מעקה\u001f', due: day(4), s: 'פתוח' }] }));
    const s5ctl = await entryText(readZip(ctl.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'));
    check('control characters in an action never reach the XML (the deck would need a "repair")', !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s5ctl) && /לתקן מעקה|לתקן/.test(s5ctl));
    const longDept = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: [{ n: 1, dept: 'ד'.repeat(300), action: 'x', due: day(4), s: 'פתוח' }] }));
    check('a very long department name is cut', !/ד{40}/.test(await entryText(readZip(longDept.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'))));
    // The slide is found by its shape, not by the file name (PowerPoint renumbers the parts when it saves).
    const renamed = readZip(o1.bytes).map((e) => (e.name === 'ppt/slides/slide5.xml' ? { ...e, name: 'ppt/slides/slide9.xml' } : e));
    const o5 = await patchDeck(await writeZip(await Promise.all(renamed.map(async (e) => (e.raw ? e : e)))), deckContent(m, ROWS, ref, { committee: com }));
    check('the committee slide is found by its shape name even as slide9.xml: no second slide added', !readZip(o5.bytes).find((e) => e.name === 'ppt/slides/slide5.xml') && o5.report.indexOf('committee slide added') < 0, o5.report);
    const gone = await patchDeck(src5, deckContent(m, ROWS, ref, { committee: com, addSlide: false }));
    check('deck_s5 set (added before) and the slide gone: it stays gone, reported, nothing written for it', !readZip(gone.bytes).find((e) => e.name === 'ppt/slides/slide5.xml') && gone.report.some((x) => /not in the deck, not added again/.test(x)), gone.report);
    check('the first add says so (the server then remembers it)', o1.report.indexOf('committee slide added') >= 0, o1.report);
    const withSec = await real(REL);
    const wz = readZip(withSec).map((e) => (e.name === 'ppt/presentation.xml' ? { ...e, text: '<p:presentation><p:sldIdLst><p:sldId id="563" r:id="rId2"/></p:sldIdLst><p:extLst><p14:sectionLst><p14:section><p14:sldIdLst><p14:sldId id="563"/></p14:sldIdLst></p14:section></p14:sectionLst></p:extLst></p:presentation>' } : e));
    const osec = await patchDeck(await writeZip(wz), deckContent(m, ROWS, ref, { committee: com }));
    check('a deck with sections: the new slide is also listed in the last section', /<p14:sldId id="563"\/><p14:sldId id="564"\/><\/p14:sldIdLst>/.test(await entryText(readZip(osec.bytes).find((e) => e.name === 'ppt/presentation.xml'))));
    const none = await patchDeck(src5, deckContent(m, ROWS, ref, {}));
    check('without committee data (a failed read) the deck is as before: no slide 5', !readZip(none.bytes).find((e) => e.name === 'ppt/slides/slide5.xml'));
  }

  console.log('\n6. the morning of the meeting: the deck against the database (03/11/2026)');
  {
    const base = { err: '', week: '2026-11-03', date: '2026-11-03', ver: String(DECK_VERSION), changed: [], report: [] };
    check('gaps: none when the file is what the database gives, the date and version current', deckGaps(base).length === 0);
    const g = deckGaps(Object.assign({}, base, { err: 'timeout', week: '2026-10-27', ver: '9', changed: ['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/charts/chart1.xml'], report: ['missing shape NewNote', 'chart category not matched: x/y', 'committee slide added'] }));
    check('gaps: the error, the old meeting date (DD/MM/YYYY), the old version, which slides and the chart, the parts not found (not the slide-5 note)', g.length === 5 && /timeout/.test(g[0]) && g[1].includes('03/11/2026') && g[3].includes('1, 2') && g[3].includes('גרף') && /: 2$/.test(g[4]), g);
    { const yes = ['missing shape NewNote', 'chart category not matched: פתוח/מחלקה שנמחקה', 'missing part ppt/slides/slide2.xml'], no = ['committee slide added', 'committee slide not in the deck, not added again', 'committee slide not added: slide5.xml is another slide'];
      check('pairs: 3 real report lines that are a missing part, 3 that are only notes about slide 5', yes.every((x) => deckGaps(Object.assign({}, base, { report: [x] })).length === 1) && no.every((x) => deckGaps(Object.assign({}, base, { report: [x] })).length === 0)); }
    const t = deckGapText('2026-11-03', g, false), tf = deckGapText('2026-11-03', g, true);
    check('the WhatsApp text: the meeting date, a line per gap, what to do; keyboard characters only', t.startsWith('מצגת הישיבה של 03/11/2026:') && t.split('\n- ').length === 6 && /PowerPoint/.test(t) && /תואמת/.test(tf) && !/[‐-―‘-‟•…«»־←-⇿]/.test(t + tf), t);
  }
  {
    const meet = meetingDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }), '');
    const okState = Object.assign({}, s1st, { deck_week: meet, deck_ver: String(DECK_VERSION), deck_err: '' });
    w = world({ file: written, state: okState, cTag: 'c-ours-2' });
    let c = await checkDeck(ENV);
    check('checkDeck: the file the last run wrote matches the database, nothing written', c.ok && !c.gaps.length && !w.puts.length, c.gaps);
    w = world({ file: src, state: okState, cTag: 'someone-saved-old' });
    c = await checkDeck(ENV);
    check('checkDeck: a file with other numbers (a person typed over them) is a gap naming its slides, and nothing is written', !c.ok && c.gaps.some((x) => /לא תואמת את המסד/.test(x) && /1/.test(x)) && !w.puts.length, c.gaps);
    w = world({ file: src, state: okState, cTag: 'someone-saved-old' });
    c = await checkAndFixDeck(ENV);
    check('checkAndFixDeck: a gap is written by one run and the second check matches (fixed)', c.ok && c.fixed && c.first.length > 0 && w.puts.length >= 1, [c.gaps, c.first, w.puts.length]);
    w = world({ file: src, state: okState, cTag: 'someone-saved-old', locked: true });
    c = await checkAndFixDeck(ENV);
    check('checkAndFixDeck: open in PowerPoint, the run cannot write: still a gap, not fixed', !c.ok && !c.fixed && c.gaps.length > 0, c);
    w = world({ file: src, state: okState, missing: true });
    c = await checkDeck(ENV);
    check('checkDeck: no deck in the folder is a gap, not a crash', !c.ok && /404/.test(c.gaps[0]), c.gaps);
  }

  // 15/12/2026: a finding on two areas whose department is maintenance (area "שפכים") counts under its first chart department in the deck.
  {
    const base = (dept, loc) => ['נ-5', '2026-09-30', 4, dept, loc, 'x', 'בינונית', 'אחזקה', '', null, 'פתוח', null, ''];
    const out = deckDeptRows([base('אחזקה', 'חומר גלם + שפכים · משרד שפכים'), base('אחזקה', 'שפכים + חומר גלם · רחבה'), base('אחזקה', 'מעצבים + חצר · y'),
      base('אחזקה', 'חצר'), base('אחזקה', 'שפכים + חצר · x'), base('ייצור טוגנים', 'אריזה')]);
    check('deck, 3 that must match: "חומר גלם + שפכים", "שפכים + חומר גלם", "מעצבים + חצר" count under the first chart department', out[0][3] === 'חומר גלם' && out[1][3] === 'חומר גלם' && out[2][3] === 'מעצבים', [out[0][3], out[1][3], out[2][3]]);
    check('deck, 3 that must not match: maintenance alone (yard), two maintenance areas, and a chart department row stay as they are', out[3][3] === 'אחזקה' && out[4][3] === 'אחזקה' && out[5][3] === 'ייצור טוגנים', [out[3][3], out[4][3], out[5][3]]);
  }

  // 15/12/2026: the live red card ended with an empty paragraph with no run; the fourth high-severity line was written into it and stayed empty.
  {
    const runP = (t) => '<a:p><a:pPr algn="r"/>' + '<a:r><a:rPr lang="he-IL" sz="1200"/><a:t>' + t + '</a:t></a:r></a:p>';
    const sh = '<p:sp><p:nvSpPr><p:cNvPr id="9" name="OpenNote"/></p:nvSpPr><p:txBody><a:bodyPr/>' + runP('a') + runP('b') + runP('c') + '<a:p><a:endParaRPr lang="he-IL" sz="1200"/></a:p></p:txBody></p:sp>';
    const L = ['1', '2', '3', '4', '5'];
    Object.assign(L, { exact: true });
    const out = setShape('<p:spTree>' + sh + '</p:spTree>', 'OpenNote', L, []);
    const texts = (out.match(/<a:p>[\s\S]*?<\/a:p>/g) || []).map((p) => (p.match(/<a:t>([^<]*)<\/a:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join(''));
    check('exact list over a shape that ends with an empty (run-less) paragraph: every line has its text, five lines', JSON.stringify(texts) === JSON.stringify(['1', '2', '3', '4', '5']), texts);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });

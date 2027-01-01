// The report to each department (stage 4, 28/09): replaces the workbook macro.
// The recipients sheet below is the real layout of "נמענים" (read with
// od-read on 28/09); the חומר גלם case is the one the macro itself showed in
// "דוח לשליחה" that day: אל gelem, Igal, vitaly, shlomi; עותק sviva, tzachi.
import { onRequest, parseRecipients, buildReport, respKey, sourceOf, respUnknown, picAttachment } from './_build/hazard-report.mjs';
import { writeZip, sheetsDigest } from './_build/_xlsxpatch.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs', TRUSTEE_NOTIFY_SECRET: 'nsec' };
const R = (r, ...v) => ({ r, v });
const RCPT_ROWS = [
  R(1, 'הגדרת נמענים למיילים'), R(3, '1. מנהלי מחלקות (נמען ראשי - אל)'), R(4, 'מחלקת סיור', 'שם מנהל', 'כתובת מייל (אל)'),
  R(5, 'מעצבים', 'רומן', 'Worker8@tapugan.co.il'), R(6, 'ייצור טוגנים', 'נועם', 'prod@tapugan.co.il'),
  R(7, 'חומר גלם', 'שימי, יגאל', 'worker9@tapugan.co.il,Worker10@tapugan.co.il'), R(8, 'תוצג', 'יגאל', 'Worker10@tapugan.co.il'), R(9, 'מעבדות', 'מורן', 'Worker11@tapugan.co.il'),
  R(14, '2. גורמי טיפול (אל - מתווסף רק אם יש משימה פתוחה שלהם)'), R(15, 'גורם אחראי', 'כתובת מייל (אל)'),
  R(16, 'אחזקה', 'worker12@tapugan.co.il'), R(17, 'חשמל', 'tech_manager@tapugan.co.il'),
  R(18, 'הנדסה + מנהל אחזקה וחשמל (שלומי זבארי)', 'worker1@tapugan.co.il', 'שלומי מקבל את המייל גם כשיש משימה פתוחה לאחזקה או לחשמל'),
  R(19, '3. נמענים קבועים (עותק - בכל מייל)'), R(20, 'תפקיד', 'כתובת מייל (עותק)'),
  R(21, 'ממונה בטיחות (אתה)', 'sviva@tapugan.co.il'), R(22, 'סמנכ"ל תפעול', 'worker2@tapugan.co.il'), R(24, 'הצהוב = למילוי. אפשר כמה כתובות מופרדות בפסיק.'),
];
const d = (x) => ({ date: x });
const ROWS = [
  [31, d('2026-08-17'), 6, 'חומר גלם', 'מתקן', 'מתקן אורגונומי', 'בינונית', 'אחזקה', 'לייצר', d('2026-08-31'), 'בטיפול', null, 'דיווח ממונה'],
  [33, d('2026-09-07'), 8, 'חומר גלם', 'רצפות', 'רצפות שבורות', 'בינונית', 'הנדסה', 'לתקן', d('2026-10-07'), 'בטיפול', null, 'דיווח ממונה'],
  [34, d('2026-09-07'), 8, 'חומר גלם', 'לוח', 'לוח חשמל', 'גבוהה', 'חשמל', 'לסגור', d('2026-09-10'), 'סגור', d('2026-09-09'), 'דיווח ממונה'],
  ['נ-1', d('2026-09-23'), 8, 'חומר גלם', 'רחבה', 'פנס', 'בינונית', 'מנהל המחלקה', 'להחליף <b> (סיור נאמן: מוסא)', d('2026-09-26'), 'פתוח', null, 'דיווח נאמן: מוסא'],
  [10, d('2026-09-22'), 10, 'מעצבים', 'כניסה', 'ג\'ריקן', 'בינונית', 'מנהל המחלקה + חשמל', '', null, 'פתוח', null, ''],
];

(async () => {
  console.log('\n1. who gets it');
  const rc = parseRecipients(RCPT_ROWS);
  check('department managers, several addresses in one cell', rc.depts['חומר גלם'].join() === 'worker9@tapugan.co.il,Worker10@tapugan.co.il' && Object.keys(rc.depts).length === 5, rc.depts);
  check('responsible parties by the start of the label (הנדסה row = שלומי)', rc.resp['אחזקה'][0] === 'worker12@tapugan.co.il' && rc.resp['חשמל'][0] === 'tech_manager@tapugan.co.il' && rc.resp['הנדסה'][0] === 'worker1@tapugan.co.il', rc.resp);
  // 01/11/2026: an investigation's "מנהל אחזקה" counts as אחזקה (the production report missed the maintenance team).
  check('respKey: "מנהל אחזקה" = אחזקה, "חשמל" = חשמל, "מנהל הייצור" = none', respKey('מנהל אחזקה') === 'אחזקה' && respKey('חשמל') === 'חשמל' && respKey('מנהל הייצור') === null);
  // 01/11/2026 (lesson 189): the daily check (routine-db op:'resp_check') flags only a wording nothing recognises.
  const RU = [{ id: 'th-1', resp: 'מנהל המחלקה', s: 'פתוח' }, { id: 'th-2', resp: 'מנהל אחזקה + בטיחות', resp2: 'חשמל', s: 'פתוח' }, { id: 'th-3', resp: 'מנהל הייצור', s: 'סגור' },
    { id: 'th-4', resp: 'צוות מכונאות', s: 'פתוח' }, { id: 'th-5', resp: 'צוות מכונאות + הנדסה', s: 'סגור' }, { id: 'th-6', resp: '', resp2: null, s: 'פתוח' }];
  const ru = respUnknown(RU, 'tour_hazards');
  check('respUnknown: the form choices, "מנהל הייצור", "מנהל אחזקה" and empty pass; "צוות מכונאות" is flagged twice, one open', ru.length === 1 && ru[0].value === 'צוות מכונאות' && ru[0].n === 2 && ru[0].open === 1 && ru[0].ids.join() === 'th-4,th-5' && ru[0].table === 'tour_hazards', ru);
  check('respUnknown: not a list = nothing, no throw', respUnknown(null).length === 0);
  // 04/11/2026 (resp_check, th-2908f79a): a department manager by first name is known wording, not flagged, and not a maintenance key.
  check('respUnknown: "נועם" (a department manager) is not flagged and routes nowhere', respUnknown([{ id: 'th-7', resp: 'נועם', s: 'פתוח' }], 'tour_hazards').length === 0 && respKey('נועם') === null);
  check('respUnknown: "ממונה בטיחות ומנהל מחלקת תוצ"ג" (th-e7be9d1e) is known wording, not flagged, routes nowhere', respUnknown([{ id: 'th-e7be9d1e', resp: 'ממונה בטיחות ומנהל מחלקת תוצ"ג', s: 'פתוח' }], 'tour_hazards').length === 0 && respKey('ממונה בטיחות ומנהל מחלקת תוצ"ג') === null);
  check('respUnknown: "מנהל שרשרת אספקה" (th-0abaac80) is known wording, not flagged, routes nowhere', respUnknown([{ id: 'th-0abaac80', resp: 'מנהל שרשרת אספקה', s: 'סגור' }], 'tour_hazards').length === 0 && respKey('מנהל שרשרת אספקה') === null);
  check('respUnknown: "מנהלי המחלקות" (th-d5169931) and "...וממונה הבטיחות" (th-07a25aa1) are known wording, not flagged, route nowhere', ['מנהלי המחלקות', 'מנהלי המחלקות וממונה הבטיחות'].every((w) => respUnknown([{ id: 'th-x', resp: w, s: 'פתוח' }], 'tour_hazards').length === 0 && respKey(w) === null));
  const inv = ROWS.map((r) => (r[7] === 'אחזקה' ? Object.assign(r.slice(), { 7: 'מנהל אחזקה' }) : r));
  check('...so a "מנהל אחזקה" hazard brings the maintenance team as before', buildReport('חומר גלם', inv, parseRecipients(RCPT_ROWS), {}).to.join() === buildReport('חומר גלם', ROWS, parseRecipients(RCPT_ROWS), {}).to.join());
  check('sourceOf: tour number, trustee, investigation, committee', sourceOf([5, '', 3]) === 'סיור 3' && sourceOf(['נ-12', '', '']) === 'דיווח נאמן' && sourceOf([61, '', ''], 'investigation') === 'תחקיר תאונה' && sourceOf([7, '', ''], 'committee') === 'ועדת בטיחות' && sourceOf([8, '', '']) === '');
  const gs = buildReport('חומר גלם', ROWS, parseRecipients(RCPT_ROWS), {});
  check('the report has a מקור column after מס"ד', /<th[^>]*>מס&quot;ד<\/th><th[^>]*>מקור<\/th>/.test(gs.html), gs.html.slice(0, 600));
  const X = { 'אחזקה': ['maint2@example.com', 'bad address', 'Worker12@tapugan.co.il'], 'לא קיים': ['x@example.com'], 'חשמל': 'not-a-list' };
  const rx = parseRecipients(RCPT_ROWS, X);
  check('rcpt_extra (server_state, 01/11/2026): added after the sheet\'s אחזקה address; a bad address, a sheet duplicate, an unknown key and a non-list are ignored', rx.resp['אחזקה'].join() === 'worker12@tapugan.co.il,maint2@example.com' && rx.resp['חשמל'].join() === 'tech_manager@tapugan.co.il' && !('לא קיים' in rx.resp), rx.resp);
  check('...and it reaches the department mail: חומר גלם with a maintenance hazard', buildReport('חומר גלם', ROWS, rx, {}).to.includes('maint2@example.com'));
  check('...no rcpt_extra = the sheet alone, as before', parseRecipients(RCPT_ROWS, null).resp['אחזקה'].join() === 'worker12@tapugan.co.il');
  check('copies: part 3; header and note rows ignored', rc.cc.join() === 'sviva@tapugan.co.il,worker2@tapugan.co.il', rc.cc);
  const texts = { open: 'שלום, להלן המפגעים.', sign: 'בברכה, ממונה בטיחות' };
  const g = buildReport('חומר גלם', ROWS, rc, texts);
  // 30/09/2026 (Michael): a maintenance hazard goes to Vitaly, Slava and Shlomi, the
  // three maintenance rows of the sheet; the macro sent it to Vitaly and Shlomi only.
  check('חומר גלם: אל = the managers, then the maintenance team (vitaly, shlomi, tech_manager = Slava)', g.to.join() === 'worker9@tapugan.co.il,Worker10@tapugan.co.il,worker12@tapugan.co.il,worker1@tapugan.co.il,tech_manager@tapugan.co.il', g.to);
  check('עותק sviva + tzachi', g.cc.join() === 'sviva@tapugan.co.il,worker2@tapugan.co.il', g.cc);
  check('a closed hazard is not in the report', g.count === 3 && !g.rows.some((r) => r.n === 34), g.rows.map((r) => r.n));
  const onlyClosedElec = buildReport('חומר גלם', ROWS.filter((r) => r[7] !== 'אחזקה'), rc, texts);
  check('...and its חשמל does not add a recipient (no open maintenance hazard there)', !onlyClosedElec.to.includes('tech_manager@tapugan.co.il'), onlyClosedElec.to);
  check('from an earlier tour: "<status> - מסיור קודם!", highlighted; latest tour not', g.rows[0].status === 'בטיפול - מסיור קודם!' && g.rows[0].old && !g.rows[1].old && g.old === 1, g.rows.map((r) => r.status));
  check('the mail: title, opening and closing lines from the sheet, dates DD/MM/YYYY, text escaped', /דוח מפגעים פתוחים לטיפול - מחלקת חומר גלם/.test(g.html) && g.html.includes('שלום, להלן המפגעים.') && !g.html.includes('בברכה, ממונה בטיחות') && g.html.includes('31/08/2026') && g.html.includes('&lt;b&gt;') && !g.html.includes('<b>'), g.html.slice(0, 200));
  check('Michael\'s signature under the report: name, title, company, phones, mail, site, the yellow line; the sheet\'s "בברכה" line not repeated', g.html.includes('מיכאל פרייליך.') && g.html.includes('מנהל איכות הסביבה ובטיחות(ממונה הבטיחות) // ') && g.html.includes('תעשיות תפוגן בע&quot;מ') && g.html.includes('0547940073') && g.html.includes('08-6808365') && g.html.includes('mailto:sviva@tapugan.co.il') && g.html.includes('https://www.tapugan.co.il') && g.html.includes('#f5c400') && (g.html.match(/בברכה/g) || []).length === 1, g.html.slice(-900));
  check('keyboard characters only in what the server writes (no long dash, no arrows)', !/[—–־←-⇿«»“”…]/.test(g.html.replace(/שלום, להלן המפגעים\.|בברכה, ממונה בטיחות/g, '')));
  const go = buildReport('חומר גלם', ROWS, rc, texts, '2026-09-28');
  check('past its target: "עבר היעד" in red under the date, counted', go.overdue === 2 && go.rows[0].overdue && !go.rows[1].overdue && (go.html.match(/עבר היעד/g) || []).length === 2, go.rows.map((r) => [r.n, r.due, r.overdue]));
  const m = buildReport('מעצבים', ROWS, rc, texts);
  check('shared "מנהל המחלקה + חשמל": חשמל and שלומי added once', m.to.join() === 'Worker8@tapugan.co.il,tech_manager@tapugan.co.il,worker1@tapugan.co.il', m.to);
  const t = buildReport('תוצג', ROWS, rc, texts);
  check('nothing open: count 0', t.count === 0 && t.to.join() === 'Worker10@tapugan.co.il', t);
  check('the same address in אל is not repeated in עותק', buildReport('חומר גלם', ROWS, { depts: { 'חומר גלם': ['sviva@tapugan.co.il'] }, resp: {}, cc: ['SVIVA@tapugan.co.il', 'x@y.co'] }, texts).cc.join() === 'x@y.co');

  // 06/10/2026 (Michael): the open date, and the severity as a traffic light.
  const gm = buildReport('חומר גלם', ROWS, parseRecipients(RCPT_ROWS), {}, '2026-10-01');
  check('a "תאריך פתיחה" column after מס"ד and מקור (01/11/2026), DD/MM/YYYY', /<th[^>]*>מס&quot;ד<\/th><th[^>]*>מקור<\/th><th[^>]*>תאריך פתיחה<\/th><th[^>]*>מיקום/.test(gm.html) && gm.html.includes('>17/08/2026</td>') && gm.rows[0].opened === '17/08/2026', gm.html.slice(gm.html.indexOf('<table'), gm.html.indexOf('<table') + 700));
  check('severity cell as a traffic light: orange for בינונית, white bold text', /background:#e8710a;color:#ffffff;font-weight:bold[^"]*">&#9679; בינונית<\/td>/.test(gm.html), gm.html.match(/<td[^>]*>[^<]*בינונית<\/td>/));
  const gh = buildReport('חומר גלם', ROWS.map((r) => (r[0] === 31 ? Object.assign(r.slice(), { 6: 'גבוהה' }) : r[0] === 33 ? Object.assign(r.slice(), { 6: 'נמוכה' }) : r)), parseRecipients(RCPT_ROWS), {}, '2026-10-01');
  check('red for גבוהה, green for נמוכה', /background:#c00000[^"]*">&#9679; גבוהה</.test(gh.html) && /background:#2e7d32[^"]*">&#9679; נמוכה</.test(gh.html));
  check('"עבר היעד" still under the target date (the column moved by one)', /31\/08\/2026<br><b style="color:#b91c1c">עבר היעד<\/b>/.test(gm.html));

  console.log('\n2. the endpoint');
  const book = await writeZip([
    { name: 'xl/workbook.xml', text: '<workbook xmlns:r="r"><sheets><sheet name="דוח לשליחה" sheetId="1" r:id="rId1"/><sheet name="נמענים" sheetId="2" r:id="rId2"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', text: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>כותרת</t></is></c><c r="L1" t="inlineStr"><is><t>פתיחה מהקובץ</t></is></c></row><row r="2"><c r="L2" t="inlineStr"><is><t>חתימה מהקובץ</t></is></c></row></sheetData></worksheet>' },
    { name: 'xl/worksheets/sheet2.xml', text: '<worksheet><sheetData>' + RCPT_ROWS.map((x) => '<row r="' + x.r + '">' + x.v.map((c, i) => '<c r="' + 'ABC'[i] + x.r + '" t="inlineStr"><is><t>' + c.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>' },
  ]);
  const HZ = [
    { id: 'h31', n: 31, d: '2026-08-17', tour_no: 6, dept: 'חומר גלם', loc: 'מתקן', descr: 'מתקן', sev: 'בינונית', resp: 'אחזקה', due: '2026-08-31', s: 'בטיפול' },
    { id: 'h33', n: 33, d: '2026-09-07', tour_no: 8, dept: 'חומר גלם', loc: 'רצפות', descr: 'רצפות', sev: 'בינונית', resp: 'הנדסה', due: '2026-10-07', s: 'בטיפול' },
  ];
  function world(o) {
    const w = { mails: [], state: {} };
    globalThis.fetch = async (url, init) => {
      const u = String(url), mth = (init && init.method) || 'GET';
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.startsWith(SB + '/auth/v1/user')) return json(o.email ? { id: 'u1', email: o.email, is_anonymous: false } : { id: 'a', is_anonymous: true });
      if (u.startsWith(SB + '/rest/v1/app_users')) return json(o.row ? [o.row] : []);
      if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'sviva@tapugan.co.il', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: o.scope || 'Files.ReadWrite Mail.Send' }]);
      if (mth === 'PATCH' && /\/rest\/v1\/(tour_hazards|trustee_reports)\?/.test(u)) { (w.patches = w.patches || []).push({ u: decodeURIComponent(u), body: JSON.parse(init.body) }); return json(o.patchMiss ? [] : [{ id: 'x' }]); }
      if (u.startsWith('https://generativelanguage.googleapis.com/')) { w.ai = (w.ai || 0) + 1; return json({ candidates: [{ content: { parts: [{ text: 'לחדש את סימון המדרגה' }] } }] }); }
      if (u.startsWith(SB + '/rest/v1/tour_hazards')) return json(o.hz || HZ);
      if (u.startsWith(SB + '/storage/v1/object/sign/')) return json(JSON.parse(init.body).paths.map((p) => ({ path: p, signedURL: '/object/sign/incidents-photos/' + p + '?token=t' })));
      if (u.startsWith(SB + '/storage/v1/render/image/')) { w.thumbs = (w.thumbs || 0) + 1; return new Response(new Uint8Array([0xFF, 0xD8, 0xFF, 0xC0, 0, 17, 8, 0, 48, 0, 64, 3, 1, 34, 0, 2, 17, 1, 3, 17, 1, 0xFF, 0xD9]), { status: 200 }); }
      if (u.startsWith(SB + '/rest/v1/trustee_reports')) return json([]);
      if (u.startsWith(SB + '/rest/v1/tasks')) return json([]);
      // stateCas (20/11/2026): one key with its version, then a PATCH that names it (or an insert when there is no row).
      // o.casRead[key] runs once after the read: another writer in between, which makes the first PATCH miss.
      const one = /select=value,updated_at&key=eq\.([^&]+)/.exec(decodeURIComponent(u));
      const curOf = (k) => (k in w.state ? w.state[k] : ((o.stateRows || []).find((r) => r.key === k) || {}).value);
      w.ver = w.ver || {}; const vAt = (k) => new Date(Date.UTC(2026, 10, 1) + (w.ver[k] || 0)).toISOString();
      if (one && mth === 'GET') { const k = one[1], v = curOf(k), out = v === undefined ? [] : [{ value: v, updated_at: vAt(k) }]; if (o.casRead && o.casRead[k]) { const f = o.casRead[k]; delete o.casRead[k]; f(w); w.ver[k] = (w.ver[k] || 0) + 1; } return json(out); }
      if (o.sheetsDown && mth === 'GET' && /server_state\?select=key,value,updated_at&key=in\.\(hazard_xlsm_sheets\)/.test(u)) { if (o.sheetsDown === 'net') throw new Error('network'); return json({ message: 'down' }, 500); }
      if (u.startsWith(SB + '/rest/v1/server_state') && mth === 'GET') return json((o.stateRows || []).concat(o.sheets ? [{ key: 'hazard_xlsm_sheets', value: o.sheets, updated_at: 'x' }] : []));
      if (u.startsWith(SB + '/rest/v1/server_state') && mth === 'PATCH') { const du = decodeURIComponent(u), k = /key=eq\.([^&]+)/.exec(du)[1], ver = (/updated_at=eq\.([^&]+)/.exec(du) || [])[1]; if (ver !== vAt(k)) return json([]); w.state[k] = JSON.parse(init.body).value; w.ver[k] = (w.ver[k] || 0) + 1; return json([{ key: k }]); }
      if (u.startsWith(SB + '/rest/v1/server_state')) { if (mth === 'POST') { JSON.parse(init.body).forEach((r) => { w.state[r.key] = r.value; }); return json(JSON.parse(init.body).map((r) => ({ key: r.key })), 201); } return new Response(null, { status: 201 }); }
      if (u.startsWith('https://graph.microsoft.com/v1.0/me/sendMail')) { w.mails.push(JSON.parse(init.body)); return new Response(null, { status: o.mailFail ? 500 : 202 }); }
      if (u.startsWith('https://graph.microsoft.com/') && mth === 'GET') { w.read = decodeURIComponent(u); return new Response(book, { status: 200 }); }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  const call = async (o, body) => {
    const w = world(o);
    const r = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/hazard-report', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }), env: ENV });
    let j = null; try { j = await r.json(); } catch (e) {}
    return { status: r.status, j, w };
  };
  let c = await call({ email: null }, { op: 'preview' });
  check('anonymous: refused', c.status === 401 || c.status === 403, c.status);
  c = await call({ email: 'qwer@tfugen.local', row: { role: 'צופה', active: true } }, { op: 'send', depts: ['חומר גלם'] });
  check('viewer: refused, nothing sent', c.status === 403 && !c.w.mails.length, c);
  c = await call({ email: 'admin@tfugen.local' }, { op: 'preview' });
  const pg = c.j && c.j.reports && c.j.reports.find((x) => x.dept === 'חומר גלם');
  check('preview: 6 departments (5 + אחזקה), recipients from the workbook, nothing sent', c.j.ok && c.j.reports.length === 6 && c.j.reports[5].dept === 'אחזקה' && pg.count === 2 && pg.to.join() === 'worker9@tapugan.co.il,Worker10@tapugan.co.il,worker12@tapugan.co.il,worker1@tapugan.co.il,tech_manager@tapugan.co.il' && !c.w.mails.length && c.j.canSend, c.j);
  check('the maintenance department with no row of its own in part 1: the maintenance team of part 2 (Vitaly, Slava, Shlomi)', c.j.reports[5].to.join() === 'worker12@tapugan.co.il,tech_manager@tapugan.co.il,worker1@tapugan.co.il', c.j.reports[5].to);
  const YEAR = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).substring(0, 4); // a file per year: the server reads this year's folder
  check('reads the folder-13 xlsm', new RegExp('13_סיורי מפגעים/' + YEAR + '/ניהול סיורי מפגעים\\.xlsm:/content').test(c.w.read || ''), c.w.read);
  c = await call({ email: 'admin@tfugen.local' }, { op: 'send', depts: ['חומר גלם', 'תוצג'] });
  const mail = c.w.mails[0] && c.w.mails[0].message;
  check('send: one mail per department asked, empty department skipped', c.j.ok && c.w.mails.length === 1 && c.j.sent[0].dept === 'חומר גלם' && c.j.skipped[0].dept === 'תוצג', c.j);
  check('the mail: אל + עותק, subject, the sheet\'s own opening and closing', mail && mail.toRecipients.length === 5 && mail.ccRecipients.map((x) => x.emailAddress.address).join() === 'sviva@tapugan.co.il,worker2@tapugan.co.il' && mail.subject === 'דוח מפגעים פתוחים לטיפול - מחלקת חומר גלם' && mail.body.content.includes('פתיחה מהקובץ') && mail.body.content.includes('חתימה מהקובץ'), mail && mail.subject);
  check('not kept in Sent Items (Michael, 14/10/2026: no outgoing copy)', c.w.mails[0] && c.w.mails[0].saveToSentItems === false, c.w.mails[0] && c.w.mails[0].saveToSentItems);
  check('the send is logged', /חומר גלם/.test(c.w.state.hazard_report_last || ''), c.w.state);
  // Upgrade review 13 (30/09/2026): a "mark as handled" link on every row of a
  // real send, signed for the row's own id (close-hazard.js).
  {
    const hrefs = [...String(mail && mail.body.content).matchAll(/href="(https:\/\/tapugan-safety\.pages\.dev\/api\/close-hazard\?k=[^"]+)"/g)].map((x) => x[1]);
    const ids = hrefs.map((h) => decodeURIComponent(h.split('k=')[1]).split('.')[0]);
    // 08/12/2026 (Michael: "one link to the app"): the per-row close links made Microsoft drop the mail in silence.
    check('send: no per-row close link (Microsoft dropped mails that had them, 08/12/2026)', hrefs.length === 0 && !String(mail && mail.body.content).includes('>סגירה<'), { hrefs: hrefs.length, ids });
    check('send: one plain link to the app instead', (String(mail && mail.body.content).match(/href="https:\/\/tapugan-safety\.pages\.dev\/"/g) || []).length === 1);
  }
  {
    const r0 = buildReport('חומר גלם', ROWS, rc, texts);
    check('preview / no links given: no link column', !r0.html.includes('סמן כטופל') && !r0.html.includes('>סגירה<'));
  }
  c = await call({ email: 'admin@tfugen.local' }, { op: 'send', depts: ['חומר גלם'], test: true });
  const tm = c.w.mails[0] && c.w.mails[0].message;
  check('test send: only to the connected account, no copies, subject "בדיקה - ", real recipients listed on top, not logged', c.j.ok && tm && tm.toRecipients.map((x) => x.emailAddress.address).join() === 'sviva@tapugan.co.il' && !tm.ccRecipients.length && tm.subject === 'בדיקה - דוח מפגעים פתוחים לטיפול - מחלקת חומר גלם' && tm.body.content.includes('worker9@tapugan.co.il, Worker10@tapugan.co.il') && !c.w.state.hazard_report_last && c.j.sent[0].test === true, tm && tm.subject);
  check('no photos: no photo column, no attachments', !/<th[^>]*>תמונה<\/th>/.test(mail.body.content) && !mail.attachments, Object.keys(mail));
  // 29/09/2026: the hazards' photos go with the report, inline.
  const PHU = SB + '/storage/v1/object/public/incidents-photos/mf-attach-area-1.jpg';
  c = await call({ email: 'admin@tfugen.local', hz: HZ.map((h, i) => (i === 0 ? Object.assign({}, h, { photo_url: PHU }) : h)) }, { op: 'send', depts: ['חומר גלם'] });
  const pm = c.w.mails[0] && c.w.mails[0].message;
  const att = (pm && pm.attachments) || [];
  const cidIn = pm && (/src="cid:([^"]+)"/.exec(pm.body.content) || [])[1];
  check('a hazard with a photo: a "תמונה" column, the picture attached inline and shown by its cid; the row without a photo has an empty cell', c.j.ok && att.length === 1 && att[0].isInline === true && att[0]['@odata.type'] === '#microsoft.graph.fileAttachment' && att[0].contentType === 'image/jpeg' && att[0].contentBytes.length > 10 && cidIn === att[0].contentId && /<th[^>]*>תמונה<\/th>/.test(pm.body.content) && c.j.sent[0].photos === 1 && c.w.thumbs === 1, [c.j, att.map((a) => a.contentId), cidIn]);
  c = await call({ email: 'admin@tfugen.local', hz: HZ.map((h) => Object.assign({}, h, { photo_url: PHU })) }, { op: 'preview' });
  check('preview: no photos fetched, no internals sent to the page', c.j.ok && !c.w.thumbs && !JSON.stringify(c.j).includes('"src"'), c.w.thumbs);
  c = await call({ email: 'admin@tfugen.local', scope: 'Files.ReadWrite' }, { op: 'send', depts: ['חומר גלם'] });
  check('no Mail.Send permission: a clear error, nothing sent', !c.j.ok && /Mail\.Send/.test(c.j.error) && !c.w.mails.length, c.j);
  c = await call({ email: 'admin@tfugen.local', mailFail: true }, { op: 'send', depts: ['חומר גלם'] });
  check('Outlook refuses: reported per department', !c.j.ok && c.j.failed.length === 1 && /outlook 500/.test(c.j.failed[0].error), c.j);

  // upgrade review 16 (29/09): a save in Excel not taken yet
  const same = await sheetsDigest(book);
  c = await call({ email: 'admin@tfugen.local', sheets: same }, { op: 'preview' });
  check('the file as the server last wrote it: not flagged', c.j.ok && c.j.unsynced === false, c.j.unsynced);
  c = await call({ email: 'admin@tfugen.local', sheets: 'digest-of-an-older-write' }, { op: 'preview' });
  check('a save in Excel since the last write: the preview says "unsynced"', c.j.ok && c.j.unsynced === true, c.j.unsynced);
  c = await call({ email: 'admin@tfugen.local', sheets: 'digest-of-an-older-write' }, { op: 'send', depts: ['חומר גלם'] });
  check('... and a send without "anyway" is refused, nothing mailed', !c.j.ok && c.j.unsynced && /לא נקלטה/.test(c.j.error) && !c.w.mails.length, c.j);
  c = await call({ email: 'admin@tfugen.local', sheets: 'digest-of-an-older-write' }, { op: 'send', depts: ['חומר גלם'], anyway: true });
  check('... with "anyway" (the manager saw the warning): sent', c.j.ok && c.w.mails.length === 1, c.j);
  // 24/12/2026: the status mail skipped the check and went out with the old rows
  for (const test of [false, true]) {
    c = await call({ email: 'admin@tfugen.local', sheets: 'digest-of-an-older-write' }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x', test });
    check('the status mail' + (test ? ' (a test)' : '') + ' without "anyway": refused too, nothing mailed, no date kept', !c.j.ok && c.j.unsynced === true && /לא נקלטה/.test(c.j.error) && !c.w.mails.length && !c.w.state.hazard_status_depts, c.j);
  }
  c = await call({ email: 'admin@tfugen.local', sheets: 'digest-of-an-older-write' }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x', anyway: true });
  check('... with "anyway": sent', c.j.ok && c.w.mails.length === 1, c.j);
  c = await call({ email: 'admin@tfugen.local', sheets: same }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x' });
  check('... the file is in sync: sent without it', c.j.ok && c.w.mails.length === 1, c.j);
  c = await call({ email: 'admin@tfugen.local' }, { op: 'preview' });
  check('no digest stored yet (never written): not flagged', c.j.ok && c.j.unsynced === false, c.j.unsynced);
  // 24/12/2026: the digest could not be read = not checked, not "in sync"
  for (const sheetsDown of ['http', 'net']) for (const op of ['send', 'statusSend']) {
    c = await call({ email: 'admin@tfugen.local', sheetsDown }, { op, depts: ['חומר גלם'], note: 'x' });
    check(op + ', the digest read failed (' + sheetsDown + '): refused, nothing mailed, and not offered as "unsynced" (no bypass on the next tap)', !c.j.ok && /לא הצלחתי לבדוק/.test(c.j.error) && !c.j.unsynced && !c.w.mails.length, c.j);
  }
  c = await call({ email: 'admin@tfugen.local', sheetsDown: 'http' }, { op: 'preview' });
  check('... the preview still opens', c.j.ok && c.j.reports.length === 6, c.j);
  c = await call({ email: 'admin@tfugen.local', sheetsDown: 'http' }, { op: 'send', depts: ['חומר גלם'], anyway: true });
  check('... "anyway" still sends', c.j.ok && c.w.mails.length === 1, c.j);

  console.log('\n3. required action: suggested, saved only when approved (06/10/2026)');
  c = await call({ email: 'admin@tfugen.local' }, { op: 'preview' });
  const r31 = c.j.reports.find((x) => x.dept === 'חומר גלם').rows.find((x) => x.n === 31);
  check('preview rows carry their id and "no action" when none was typed', r31 && r31.id === 'h:h31' && r31.noAction === true && r31.opened === '17/08/2026', r31);
  c = await call({ email: 'admin@tfugen.local', hz: HZ.map((x) => Object.assign({ action: 'לייצר' }, x)) }, { op: 'preview' });
  check('...and not when it has one', c.j.reports.find((x) => x.dept === 'חומר גלם').rows.every((x) => !x.noAction), c.j.reports.find((x) => x.dept === 'חומר גלם').rows);
  // 14/10/2026 (Michael: "the picture, if there is one, to verify the action"): a signed
  // link for a row with no action, none for a row that has one, and no thumbnail fetched.
  c = await call({ email: 'admin@tfugen.local', hz: HZ.map((h, i) => Object.assign({}, h, { photo_url: PHU }, i === 1 ? { action: 'לייצר' } : {})) }, { op: 'preview' });
  {
    const rs = c.j.reports.find((x) => x.dept === 'חומר גלם').rows;
    const a31 = rs.find((x) => x.n === 31), a33 = rs.find((x) => x.n === 33);
    check('preview: a row with no action carries a signed photo link, one with an action does not, no thumbnail fetched', a31 && /\/object\/sign\/incidents-photos\//.test(a31.photoLink || '') && a33 && a33.photoLink === null && !c.w.thumbs, { a31: a31 && a31.photoLink, a33: a33 && a33.photoLink });
  }
  const ENV2 = Object.assign({}, ENV, { GEMINI_API_KEY: 'g' });
  const call2 = async (o, body) => { const w = world(o); const r = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/hazard-report', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV2 }); return { status: r.status, j: await r.json().catch(() => null), w }; };
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'suggest', items: [{ id: 'h:h54', f: 'ליקוי סימון מדרגה', loc: 'מעבדה' }] });
  check('suggest: the assistant\'s text back, nothing saved, nothing mailed', c.j && c.j.ok && c.j.suggestions[0].id === 'h:h54' && c.j.suggestions[0].action === 'לחדש את סימון המדרגה' && !(c.w.patches || []).length && !c.w.mails.length && c.w.ai === 1, c.j);
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setAction', id: 'h:h54', action: 'לחדש את סימון המדרגה' });
  const pt = (c.w.patches || [])[0];
  check('approve a tour hazard: saved on tour_hazards, only where the action is still empty', c.j.saved && pt && /tour_hazards\?id=eq\.h54&or=\(action\.is\.null,action\.eq\.\)/.test(pt.u) && pt.body.action === 'לחדש את סימון המדרגה' && !c.w.ai, [c.j, pt]);
  check('setAction moves ts and gives the saved row back (01/01/2027)', /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(c.w.patches[0].body.ts) && c.j.row && c.j.row.id === 'x', [c.w.patches, c.j]);
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setAction', id: 't:mudmp1', action: 'להחליף את גוף התאורה' });
  check('approve a trustee finding: saved on trustee_reports (the trustees too, Michael)', c.j.saved && /trustee_reports\?id=eq\.mudmp1&/.test((c.w.patches || [])[0].u), c.w.patches);
  check('setAction, a trustee finding: its ts (the time of the report) stays', !('ts' in c.w.patches[0].body) && !('row' in c.j), c.w.patches);
  c = await call2({ email: 'admin@tfugen.local', patchMiss: true }, { op: 'setAction', id: 'h:h31', action: 'לייצר מתקן' });
  check('someone wrote an action meanwhile: not overwritten, said so', c.j && c.j.saved === false, c.j);
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setAction', id: 'x:1;drop', action: 'לייצר' });
  check('a bad id is refused, nothing written', c.status === 400 && !(c.w.patches || []).length, c.status);
  c = await call2({ email: 'qwer@tfugen.local', row: { role: 'צופה', active: true } }, { op: 'setAction', id: 'h:h54', action: 'לחדש' });
  check('viewer cannot approve', c.status === 403 && !(c.w.patches || []).length, c.status);
  // 14/10/2026 (Michael: "change the routing before sending, across the system", manager and trustees)
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setResp', id: 'h:h31', resp: 'אחזקה' });
  check('setResp, a tour hazard: tour_hazards.resp set, resp2 cleared', c.j.saved && /tour_hazards\?id=eq\.h31$/.test((c.w.patches || [])[0].u) && c.w.patches[0].body.resp === 'אחזקה' && c.w.patches[0].body.resp2 === null, c.w.patches);
  check('setResp moves ts and gives the saved row back', /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(c.w.patches[0].body.ts) && c.j.row && c.j.row.id === 'x', [c.w.patches, c.j]);
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setResp', id: 't:mudmp1', resp: 'חשמל' });
  check('setResp, a trustee finding: trustee_reports.resp, nothing else', c.j.saved && /trustee_reports\?id=eq\.mudmp1$/.test((c.w.patches || [])[0].u) && JSON.stringify(c.w.patches[0].body) === JSON.stringify({ resp: 'חשמל' }), c.w.patches);
  c = await call2({ email: 'admin@tfugen.local' }, { op: 'setResp', id: 'h:h31', resp: 'מישהו אחר' });
  check('setResp: a value not in the form\'s list is refused, nothing written', c.status === 400 && !(c.w.patches || []).length, c.status);
  c = await call2({ email: 'qwer@tfugen.local', row: { role: 'צופה', active: true } }, { op: 'setResp', id: 'h:h31', resp: 'אחזקה' });
  check('setResp: viewer refused', c.status === 403 && !(c.w.patches || []).length, c.status);

  // 14/10/2026 (Michael: "a picture of the status, and whether things were closed", to
  // each department like the report): op statusSend, his text + closed since + still open.
  const ago = (n) => new Date(Date.now() - n * 864e5).toISOString().substring(0, 10);
  const HZS = HZ.concat([
    { id: 'h40', n: 40, d: '2026-09-20', tour_no: 8, dept: 'חומר גלם', loc: 'מדרגות', descr: 'מעקה רופף', sev: 'נמוכה', resp: 'אחזקה', due: ago(5), s: 'סגור', closed_d: ago(2) },
    { id: 'h41', n: 41, d: '2026-01-05', tour_no: 1, dept: 'חומר גלם', loc: 'מחסן', descr: 'מדף ישן שנסגר מזמן', sev: 'נמוכה', resp: 'אחזקה', due: '2026-01-20', s: 'סגור', closed_d: ago(60) },
  ]);
  c = await call({ email: 'admin@tfugen.local', hz: HZS }, { op: 'statusSend', depts: ['חומר גלם', 'תוצג'], note: 'היום <b>נבדק</b>\nשורה שנייה' });
  const sm = c.w.mails[0], smm = sm && sm.message;
  check('status: one mail per department ticked, empty department skipped', c.j.ok && c.w.mails.length === 1 && c.j.sent[0].dept === 'חומר גלם' && c.j.skipped[0].dept === 'תוצג', c.j);
  check('status: the same recipients as the department report', smm && smm.toRecipients.map((x) => x.emailAddress.address).join() === 'worker9@tapugan.co.il,Worker10@tapugan.co.il,worker12@tapugan.co.il,worker1@tapugan.co.il,tech_manager@tapugan.co.il' && smm.ccRecipients.map((x) => x.emailAddress.address).join() === 'sviva@tapugan.co.il,worker2@tapugan.co.il', smm && [smm.toRecipients, smm.ccRecipients]);
  check('status: subject, his text escaped with its line break', smm && /^סטטוס מפגעים - מחלקת חומר גלם - \d\d\/\d\d\/\d{4}$/.test(smm.subject) && smm.body.content.includes('היום &lt;b&gt;נבדק&lt;/b&gt;<br>שורה שנייה'), smm && smm.subject);
  check('status: closed since a week back listed, one closed long ago not', smm && smm.body.content.includes('מעקה רופף') && !smm.body.content.includes('מדף ישן'), c.j);
  check('status: still open listed, past target marked', smm && smm.body.content.includes('רצפות') && smm.body.content.includes('עבר היעד') && c.j.sent[0].count === 2 && c.j.sent[0].closed === 1, c.j.sent);
  { // 14/10/2026 (Michael after the test mail: "missing a button to close the finding"): the report's link, per open row.
    const hrefs = [...String(smm && smm.body.content).matchAll(/href="(https:\/\/tapugan-safety\.pages\.dev\/api\/close-hazard\?k=[^"]+)"/g)].map((x) => x[1]);
    const ids = hrefs.map((h) => decodeURIComponent(h.split('k=')[1]).split('.')[0]);
    check('status: no per-row close link, one plain link to the app (08/12/2026)', hrefs.length === 0 && !String(smm.body.content).includes('>סגירה<') && (String(smm.body.content).match(/href="https:\/\/tapugan-safety\.pages\.dev\/"/g) || []).length === 1, { hrefs: hrefs.length, ids });
  }
  check('status: not kept in Sent Items, logged for the next "since"', sm && sm.saveToSentItems === false && /חומר גלם/.test(c.w.state.hazard_status_last || ''), c.w.state);
  c = await call({ email: 'admin@tfugen.local', hz: HZS }, { op: 'statusSend', depts: ['חומר גלם'], test: true, note: 'x' });
  check('status test: only to the connected account, real recipients on top, not logged', c.j.ok && c.w.mails.length === 1 && c.w.mails[0].message.toRecipients.map((x) => x.emailAddress.address).join() === 'sviva@tapugan.co.il' && !c.w.mails[0].message.ccRecipients.length && /^בדיקה - /.test(c.w.mails[0].message.subject) && c.w.mails[0].message.body.content.includes('worker9@tapugan.co.il') && !c.w.state.hazard_status_last, c.j);
  // 14/10/2026 (Michael: "when I last sent them the status", before sending): per department.
  {
    const old = { key: 'hazard_status_last', value: JSON.stringify({ at: '2026-10-01T08:00:00Z', sent: ['מעבדות'] }), updated_at: 'x' };
    const map = { key: 'hazard_status_depts', value: JSON.stringify({ 'חומר גלם': new Date(Date.now() - 1 * 864e5).toISOString() }), updated_at: 'x' };
    let p = await call({ email: 'admin@tfugen.local', stateRows: [old] }, { op: 'preview' });
    check('preview: last status per department, the first version\'s single record read too', p.j.statusLast && p.j.statusLast['מעבדות'] === '2026-10-01T08:00:00Z' && !p.j.statusLast['חומר גלם'], p.j.statusLast);
    p = await call({ email: 'admin@tfugen.local', hz: HZS, stateRows: [old, map] }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x' });
    const body = p.w.mails[0] && p.w.mails[0].message.body.content;
    check('status: "since" is the department\'s own last status (yesterday): the one closed two days ago is not in it', p.j.ok && body && !body.includes('מעקה רופף') && p.j.sent[0].since === new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }), p.j.sent);
    const saved = JSON.parse(p.w.state.hazard_status_depts || '{}');
    check('a real send: the department gets now, the others are kept', saved['חומר גלם'] === p.j.at && saved['מעבדות'] === '2026-10-01T08:00:00Z', saved);
    // 20/11/2026 (stateCas): a status sent to another department between this send's read and its write keeps its date
    p = await call({ email: 'admin@tfugen.local', hz: HZS, stateRows: [old, map], casRead: { hazard_status_depts: (w) => { const m = JSON.parse(map.value); m['אריזה'] = '2026-11-20T10:00:00.000Z'; w.state.hazard_status_depts = JSON.stringify(m); } } }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x' });
    const s2 = JSON.parse(p.w.state.hazard_status_depts || '{}');
    check('two status sends at the same moment: the other department\'s date is not lost', p.j.ok && s2['חומר גלם'] === p.j.at && s2['אריזה'] === '2026-11-20T10:00:00.000Z' && s2['מעבדות'] === '2026-10-01T08:00:00Z', s2);
    p = await call({ email: 'admin@tfugen.local', hz: HZS, stateRows: [map] }, { op: 'statusSend', depts: ['חומר גלם'], test: true, note: 'x' });
    check('a test send does not move the date', !p.w.state.hazard_status_depts && p.j.at === null, p.w.state);
  }
  // 14/10/2026 (Michael: "does the update come with a picture too?"): the open rows' photos, as in the report.
  c = await call({ email: 'admin@tfugen.local', hz: HZS.map((h) => (h.id === 'h31' ? Object.assign({}, h, { photo_url: PHU }) : h)) }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x' });
  {
    const m = c.w.mails[0], att = (m && m.message.attachments) || [];
    const cid = m && (/src="cid:([^"]+)"/.exec(m.message.body.content) || [])[1];
    check('status: an open row with a photo: the picture inline by its cid, a "תמונה" column', c.j.ok && att.length === 1 && att[0].isInline === true && cid === att[0].contentId && m.message.body.content.includes('>תמונה<') && c.j.sent[0].photos === 1, { att: att.length, cid });
  }
  c = await call({ email: 'admin@tfugen.local', hz: HZS }, { op: 'statusSend', depts: ['חומר גלם'], note: 'x' });
  check('status: no photos: no column, no attachments', c.j.ok && !(c.w.mails[0].message.attachments || []).length && !c.w.mails[0].message.body.content.includes('>תמונה<'), c.j.sent);
  c = await call({ email: 'qwer@tfugen.local', row: { role: 'צופה', active: true } }, { op: 'statusSend', depts: ['חומר גלם'] });
  check('status: viewer refused, nothing sent', c.status === 403 && !c.w.mails.length, c.status);

  // BACKLOG 14.8 (16/10/2026): a retry after a lost answer repeats the key; what was mailed under it is not mailed again.
  {
    c = await call({ email: 'admin@tfugen.local' }, { op: 'send', depts: ['חומר גלם'], key: 'k1abcdefgh' });
    const mark = c.w.state.hazard_send_key;
    check('send with a key: mailed, the department kept under the key', c.j.ok && c.w.mails.length === 1 && /"key":"k1abcdefgh"/.test(mark || '') && /חומר גלם/.test(mark || ''), mark);
    const row = { key: 'hazard_send_key', value: mark, updated_at: 'x' };
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'send', depts: ['חומר גלם'], key: 'k1abcdefgh' });
    check('the same key again: nothing mailed, answered as sent again', c.j.ok && !c.w.mails.length && c.j.sent.length === 1 && c.j.sent[0].again === true && c.j.sent[0].to.length === 5 && !c.w.state.hazard_report_last, c.j);
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'send', depts: ['חומר גלם'], key: 'k2abcdefgh' });
    check('a new key (a new press): mailed', c.j.ok && c.w.mails.length === 1 && !c.j.sent[0].again, c.j.sent);
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'send', depts: ['חומר גלם'], key: 'k1abcdefgh', test: true });
    check('the same key for a test send: a different kind, mailed', c.j.ok && c.w.mails.length === 1, c.j.sent);
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'statusSend', depts: ['חומר גלם'], key: 'k1abcdefgh', note: 'x' });
    check('the same key for a status mail: a different kind, mailed', c.j.ok && c.w.mails.length === 1, c.j.sent);
    c = await call({ email: 'admin@tfugen.local', mailFail: true }, { op: 'send', depts: ['חומר גלם'], key: 'k3abcdefgh' });
    check('a failed mail is not kept under the key (a retry sends it)', !c.j.ok && !c.w.state.hazard_send_key, c.w.state);
    c = await call({ email: 'admin@tfugen.local', hz: HZS }, { op: 'statusSend', depts: ['חומר גלם'], key: 's1abcdefgh', note: 'x' });
    const srow = { key: 'hazard_send_key', value: c.w.state.hazard_send_key, updated_at: 'x' };
    c = await call({ email: 'admin@tfugen.local', hz: HZS, stateRows: [srow] }, { op: 'statusSend', depts: ['חומר גלם'], key: 's1abcdefgh', note: 'x' });
    check('status: the same key again: nothing mailed, the last-status date not moved', c.j.ok && !c.w.mails.length && c.j.sent[0].again === true && !c.w.state.hazard_status_depts, c.j);
    // 28/12/2026: a test send (or another press) in the middle does not drop the record of the real send.
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'send', depts: ['חומר גלם'], key: 'k4abcdefgh', test: true });
    const row2 = { key: 'hazard_send_key', value: c.w.state.hazard_send_key, updated_at: 'x' };
    c = await call({ email: 'admin@tfugen.local', stateRows: [row2] }, { op: 'send', depts: ['חומר גלם'], key: 'k1abcdefgh' });
    check('after a test send, the retry of the real send still mails nothing', c.j.ok && !c.w.mails.length && c.j.sent[0].again === true, c.j);
    const old1 = { key: 'hazard_send_key', value: JSON.stringify({ kind: 'send', key: 'k5abcdefgh', sent: [{ dept: 'חומר גלם', to: ['a@b.test'] }] }), updated_at: 'x' };
    c = await call({ email: 'admin@tfugen.local', stateRows: [old1] }, { op: 'send', depts: ['חומר גלם'], key: 'k5abcdefgh' });
    check('a row in the old shape (one bare record) is still honoured', c.j.ok && !c.w.mails.length && c.j.sent[0].again === true, c.j);
    const many = { recs: Array.from({ length: 10 }, (_, i) => ({ kind: 'send', key: 'full' + i + 'abcdefg', sent: [] })) };
    c = await call({ email: 'admin@tfugen.local', stateRows: [{ key: 'hazard_send_key', value: JSON.stringify(many), updated_at: 'x' }] }, { op: 'send', depts: ['חומר גלם'], key: 'k6abcdefgh' });
    const kept = JSON.parse(c.w.state.hazard_send_key || '{}').recs || [];
    check('the row is capped at 10 records, the newest first', kept.length === 10 && kept[0].key === 'k6abcdefgh' && !kept.some((r) => r.key === 'full9abcdefg'), kept.map((r) => r.key));
    c = await call({ email: 'admin@tfugen.local', stateRows: [row] }, { op: 'send', depts: ['חומר גלם'], key: 'bad key!' });
    check('a malformed key is ignored: mailed as before', c.j.ok && c.w.mails.length === 1, c.j.sent);
    // 25/12/2026: two requests with one key at the same moment, on one state: one mail per department.
    for (const op of ['send', 'statusSend']) {
      const w = world({ email: 'admin@tfugen.local', hz: op === 'statusSend' ? HZS : undefined });
      w.state.hazard_send_busy = '{}';   // the row exists: the mock's insert has no on-conflict, its PATCH checks the version
      const mock = globalThis.fetch;   // the mock's plain state read shows only seeded rows: show what was written here too
      globalThis.fetch = async (url, init) => (/select=key,value,updated_at&key=in\.\([^)]*hazard_send_key/.test(decodeURIComponent(String(url))) && w.state.hazard_send_key
        ? new Response(JSON.stringify([{ key: 'hazard_send_key', value: w.state.hazard_send_key, updated_at: 'x' }]), { status: 200 }) : String(url).includes('/me/sendMail')
        ? new Promise((r) => setTimeout(r, 200)).then(() => mock(url, init)) : mock(url, init));   // a mail takes a moment
      const go = async () => (await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/hazard-report', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify({ op, depts: ['חומר גלם'], key: 'p1abcdefgh', note: 'x' }) }), env: ENV })).json();
      const two = await Promise.all([go(), go()]);
      check(op + ': the same key twice at once: one mail, the other told to wait', w.mails.length === 1 && two.filter((j) => j.ok).length === 1 && two.filter((j) => (j.failed || []).length === 1).length === 1, [w.mails.length, two]);
      check(op + ': the claim is given back after the send', w.state.hazard_send_busy === '{}', w.state.hazard_send_busy);
    }
    // Two departments, different times: the second press arrives while the first is still mailing department 1, and mails
    // department 2 first. Neither may drop the other's entry: 2 mails in all, not 3 (25/12/2026).
    for (const op of ['send', 'statusSend']) {
      const two = (op === 'statusSend' ? HZS : HZ).concat([{ id: 'h50', n: 50, d: '2026-09-22', tour_no: 10, dept: 'מעצבים', loc: 'כניסה', descr: 'כניסה', sev: 'בינונית', resp: 'מנהל המחלקה', due: '2026-10-07', s: 'פתוח' }]);
      const w = world({ email: 'admin@tfugen.local', hz: two });
      w.state.hazard_send_busy = '{}';
      const mock = globalThis.fetch;
      let n = 0, started;
      const first = new Promise((r) => { started = r; });
      globalThis.fetch = async (url, init) => (/select=key,value,updated_at&key=in\.\([^)]*hazard_send_key/.test(decodeURIComponent(String(url))) && w.state.hazard_send_key
        ? new Response(JSON.stringify([{ key: 'hazard_send_key', value: w.state.hazard_send_key, updated_at: 'x' }]), { status: 200 }) : String(url).includes('/me/sendMail')
        ? (n++ === 0 ? (started(), new Promise((r) => setTimeout(r, 300))) : new Promise((r) => setTimeout(r, 10))).then(() => mock(url, init)) : mock(url, init));
      const go = async () => (await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/hazard-report', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify({ op, depts: ['מעצבים', 'חומר גלם'], key: 'd1abcdefgh', note: 'x' }) }), env: ENV })).json();
      const a = go(); await first;
      const b = await go(), ra = await a;
      check(op + ': two departments, a second press while the first runs: 2 mails, not 3', w.mails.length === 2 && ra.sent.length === 2 && ra.sent.filter((x) => x.again).length === 1, [w.mails.length, ra, b]);
      const rec = (JSON.parse(w.state.hazard_send_key || '{}').recs || [])[0] || {};
      check(op + ': both departments are kept under the key', (rec.sent || []).map((x) => x.dept).sort().join() === ['חומר גלם', 'מעצבים'].sort().join(), rec);
      await go();
      check(op + ': a third press mails nothing', w.mails.length === 2, w.mails.length);
    }
  }

  // 08/12/2026: an inline photo keeps its own type; a PNG is not declared as image/jpeg.
  {
    const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 144, 0, 0, 0, 200, 8, 6]);
    const jpg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xC0, 0, 17, 8, 0, 200, 1, 144, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
    const a = picAttachment(0, png, 'cid1'), b = picAttachment(1, jpg, 'cid2');
    check('a PNG photo is attached as image/png with a .png name', a.contentType === 'image/png' && a.name === 'photo-1.png', a);
    check('a JPEG photo is attached as image/jpeg with a .jpg name', b.contentType === 'image/jpeg' && b.name === 'photo-2.jpg', b);
    check('the attachment stays inline with its content id', a.isInline === true && a.contentId === 'cid1' && b.contentId === 'cid2');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });

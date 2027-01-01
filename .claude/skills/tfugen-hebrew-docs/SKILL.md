---
name: tfugen-hebrew-docs
description: Use when building or filling a Hebrew Word, PDF or PowerPoint file for the tfugen-safety work (a controlled factory form, an accident investigation, a weekly training, a committee deck or protocol, a guide PDF) or Hebrew strings in JS that end up in one. A map of the traps already hit - RTL in OOXML (bidi with jc=right shows on the left, schema order), the logo and the header table, the form number and the page X of Y field, Hebrew in JS as unicode escapes, DD/MM/YYYY, keyboard-only characters, python-pptx Hebrew font traps - and which repo tool or skill holds the full rule for each.
---

# מסמכים בעברית: Word, PDF ומצגות

כל שורה כאן היא הפניה. הכלל המלא נמצא במקור שבסוגריים; לא לשכפל אותו לכאן.

## לפני שמתחילים: לא בונים מאפס
- **קודם טופס קיים** (DECISIONS 24/10/2026, "קודם טופס קיים"; `project-files/iso-forms-index.md`). מסמך חדש רק אם אין.
- **הטופס המבוקר של המפעל:** קובץ ה-Word המקורי עם לוגו, טבלת כותרת, מספר טופס, "עמוד X מתוך Y" ות. עדכון. לא מ-HTML ולא מאפס (`project-files/domains/expiry.md` סעיף "לפני שמכינים מסמך" 2; 01/11/2026: טופס 08.01 בלי לוגו).
- **מסמך חדש למערכת הניהול:** הלוגו והכותרת מתבנית 13.07, המספר לפי הנוהל של המסמך (26.xx, 33.xx, 08.xx), לא 13.07 (DECISIONS 24/10/2026, שתי החלטות; לקח 209 ב-`tfugen-dev/references/lessons.md`).
- **תחקיר תאונה:** מעותק של תחקיר קודם של מיכאל, לא מ-32.02 ריק; אחרת `tools/investigation-doc.py` (לקח 274, `project-files/assistant/accidents.md`).
- **הורדת הטופס:** `bash tools/od-get.sh '<נתיב בתוך ניהול בטיחות>' <קובץ>` (טוקן חד פעמי ל-10 דקות, צריך `ROUTINE_KEY`).

## הכלים, לפי סוג
| מה | הכלי | מה הוא שומר |
|---|---|---|
| מילוי טופס מבוקר (Word, וגם PDF לבדיקה) | `tools/form-fill.py --template --spec --out` | מקבל שינויים במעקב קודם (`accept_docx.py`), נכשל אם ירדו תמונות (לוגו), אם חסר מספר טופס `NN.NN` בכותרת או "עמוד", או אם יש יותר עמודים מהתבנית (`fit_one_page`) |
| פסקאות וטבלאות עבריות חדשות ב-Word | `tools/rtl_ooxml.py` (`p_xml`, `tbl_xml`) | סדר סכמה, Arial, בלי jc ימין או שמאל; עמודה ראשונה = הימנית (לקח 317) |
| מסמך חדש על תבנית 13.07 (כותרת, לוגו ועמוד X מתוך Y מהתבנית, גוף חדש) | `tools/doc-1307.py --template --spec --out` | דוחה לוגו חסר, שדה עמוד חסר ו-bidi עם jc=right; תוכן רגיש לא ב-repo הציבורי אלא ב-`doc_specs` (14/12/2026), שנכתב ונקרא בחזרה באותה ריצה; התוכן לא נשאר רק ב-scratchpad, שנמחק בסוף השיחה (14/12/2026: נבנה פעמיים) |
| הדרכה שבועית על 08.01, וכל מסמך עברי על טופס מבוקר | `tools/talk-0801.py` | דוחה תבנית בלי לוגו בכותרת (לקח 245) |
| "עמוד X מתוך Y" עם ערך ישן | `python3 -I project-files/doc-review/page_fields.py <docx> <עמודים> <פלט>` | לקח 287 |
| בדיקת ה-Word עצמו: מודגש, גודל, כיוון, טבלאות, תאריך עדכון ושם (01/01/2027) | רצה לבד בתוך `form-fill.py`, `talk-0801.py` ו-`doc-1307.py` על כל קובץ שנבנה; ביד: `python3 tools/docx-he-check.py [--base <תבנית>] [--need <טקסט>] <docx>` | **בעדכון טופס או נוהל: ב-spec `"need": ["DD/MM/YYYY", "<שם>"]`**, אחרת תאריך ושם לא נבדקים. עברית נקראת מ-`bCs` ו-`szCs`. סוג תקלה שכבר קיים בטופס המקורי הוא אזהרה (ב-08.01 האמיתי: `sz` בלי `szCs` בכל התוויות, וערך שממולא יורש את זה) |
| **כל מסמך שנוצר או תוקן, לפני שמגיע למיכאל:** עברית וסידור | סוכן `doc-checker` (מריץ `tools/doc-check.py <קובץ> --out <תיקיה>`) | Word, Excel, PowerPoint, PDF. הכלים המכניים לא תופסים שגיאות כתיב וניסוח; רק קריאה |
| בדיקה של ה-PDF הסופי, עמוד אחרי עמוד | `tools/pdf-visual-check.py <pdf>` | `page_of`, `logo_top`, `rtl`, `dir`, `font`, `date`, `punct`, `cut`, `rows` (לקח 323) |
| מצגת ופרוטוקול ועדה | skill `safety-committee-builder` (סעיפים 5-9) | |
| מדריך PDF וכרטיס | skill `tfugen-guides` (`build-pdf.js`, `KEYBOARD_ONLY`) | |

## RTL ב-Word (OOXML)
- **`<w:bidi/>` יחד עם `<w:jc w:val="right"/>` = Word מציג משמאל.** להשמיט `jc` (או `both` לגוף) (`safety-committee-builder` סעיף 9; לקחים 317, 245).
- **טופס 146.03 החי (16/12/2026, לקח 374):** התבנית בענן עם 77 עד 82 פסקאות `bidi` + `jc=right`; `fillCtrForm` מפעיל `rtlJc` (`functions/_ctrform.js`) על כל מילוי ומוריד את ה-`jc`. התבנית עצמה לא שונתה (כתיבה ב-365 מחכה ל"בצע"). בדיקת מסמך: `tools/pdf-visual-check.py` ועמודים ב-110 DPI.
- **LibreOffice ו-PDF של Graph סולחים, Word לא:** תצוגה מקדימה שנראית תקינה אינה הוכחה. להשוות למסמך עברי שנכתב ב-Word אמיתי (לקח 317).
- **סדר הילדים ב-`<w:pPr>`:** pStyle, keepNext, pageBreakBefore, numPr, pBdr, bidi, spacing, ind, contextualSpacing, jc, rPr. אלמנט שנוסף בסוף נבלע (`safety-committee-builder` סעיף 9). בטבלה `bidiVisual` ראשון ב-`tblPr` (`rtl_ooxml.py`).
- **בלי מעבר עמוד מאולץ:** עמוד יתום. במקומו spacing ו-keepNext (`safety-committee-builder` סעיף 9).
- **`form-fill.py` עצמו נפל פעם באותה מלכודת** (הוסיף bidi בלי להסיר jc); נאכף היום ב-`form-fill.lint` (לקח 245).
- **כתובת מייל או מילה באנגלית בתוך עברית** נשברת בין שורות: `dir="ltr"` עם `unicode-bidi:isolate` (`tfugen-guides` כלל 9; ב-HTML של מדריך).
- **מספר לועזי עם מקפים בתוך סוגריים בשורה עברית מתהפך** (06/12/2026, חותמת "ההרשאה נסגרה" ב-`_permit.js`): "ההרשאה נסגרה (WK-0412-1)" יצא ברינדור "(0412-1- WK". מספר כזה: בלי סוגריים, אחרי נקודתיים בסוף השורה ("מספר הרשאה: WK-0412-1"), או בשורה משלו. נראה רק ברינדור (soffice ו-pdftoppm), לא בבדיקת הטקסט.
- **תיבה ממוסגרת בראש טופס** (אותה חותמת): פסקאות רצופות עם אותו `<w:pBdr>` ו-`<w:shd>` = Word מצייר מסגרת אחת; `jc=center` עם `bidi` תקין (רק `right` מתהפך). מוכנס מיד אחרי `<w:body>` ואחרי שאר המילוי, כדי לא להזיז היסטים של פסקאות (`bannerXml`).
- **חתימה בתא שלא נקרע בין עמודים** (06/12/2026, טופס ההרשאה החדש `functions/_permitform.js`): שלוש שורות עם תא חתימה ממוזג (`vMerge`) נקרעו ברינדור, והסמן של החתימה עבר לעמוד הבא בלי השורות שלו. הפתרון: שורה אחת עם `cantSplit` שמכילה טבלה מקוננת לשורות ותא חתימה לידה; תא עם טבלה מקוננת חייב להסתיים בפסקה (`<w:p>`). הסמן בתחתית התא (רווח לפניו כ-820 twips) והחתימה נמתחת ממנו למעלה (`formSpot` ב-`_permit.js`).

## לוגו, כותרת, מספר טופס ועמודים
- **לוגו בכותרת, לא רק "יש תמונה":** לוגואים בתחתית העבירו בדיקה כשעמודת הלוגו בכותרת נעלמה (לקח 245, `pdf-visual-check.py` `logo_top`).
- **לוגו רק בכותרת העמוד הראשון** (`titlePg`, כותרת default ריקה, כמו `דף הדרכות מחודש.doc`, 29/11/2026): עמוד 2 יוצא בלי לוגו. `form-fill.py` (`first_page_logo`) מפנה את כותרת default לכותרת הראשונה. טופס חתימות ריק: `pdf-visual-check.py --blank` (שורות ריקות מותרות, `dir` כאזהרה).
- **תמונה מבחוץ לא מחליפה את הלוגו** (לקח 274). בפרוטוקול: לעדכן גם `word/header2.xml` (`safety-committee-builder` סעיף 9).
- **"עמוד X מתוך Y":** שדות `PAGE`/`NUMPAGES` שומרים ערך ישן; לקרוא את ה-PDF (`pdftotext`) מול `pdfinfo` (לקח 287). בכל עמוד, ועמוד 2 עם כותרת ולוגו (לקח 323).
- **בודק שני בשרת:** Word שהעוזר כותב עליו "נשמר" בלי לוגו נדחה, וטופס גם בלי מספר טופס או "עמוד" בכותרת (`docMarks`, `expiry.md` 2).
- **PDF שנשמר בתיקייה הוא של Microsoft:** `od_put_pdf` ל-Word ואז `od_pdf` (או `od-read` עם `"format":"pdf"`). LibreOffice רק לבדיקה (DECISIONS 24/10/2026; `form-fill.py`; `tfugen-db`). Word וגם PDF באותו שם ובאותה תיקייה.
- **EMF בתחתית:** LibreOffice משבש אותו; ה-docx שומר את המקור (`safety-committee-builder` סעיף 9).

## PowerPoint (python-pptx)
המקור: `safety-committee-builder` סעיף 6 ("חמש מלכודות").
- `font.name` כותב רק `<a:latin>`; עברית נקראת מ-`<a:cs>`. אחרי `prs.save()` פוסט-עיבוד על ה-zip: `<a:cs typeface="Arial"/>` ו-`lang="he-IL" altLang="en-US"` ב-slides, charts, theme, slideLayouts, slideMasters.
- כל פסקה `rtl=1` מיושרת לימין (סעיף 5). טבלאות: לכבות `firstRow` ו-`bandRow` ולצבוע ידנית. שורת כותרת לפחות 0.56 אינץ' (0.45 חותך עברית).
- החלפת טקסט קיים: `run.text` ולמחוק ריצות עודפות, לא `text_frame.text`; לא להעתיק `slideN.xml` ידנית.
- **טקסט מהמסד ל-XML של Office:** להסיר תווי בקרה (כמו `xmlEsc` ב-`_xlsxpatch.js`); `\u0007` מהדבקה גרם ל-PowerPoint להציע "תיקון" (לקח 280).
- בדיקה: המרה ל-PDF ול-JPG וחיתוך מוגדל לכל סוג רכיב, לא צילום שקופית בלבד (סעיף 7).

## טקסט, תאריך וקוד
- **עברית ב-JS = `\uXXXX`**, אף פעם לא תווים גולמיים (CLAUDE.md חוק 1, `.claude/rules/code.md`; נאכף ב-`raw-hebrew.py`, `code-raw-hebrew.py`). כלי העריכה יכול לשמור escape כתווים גולמיים: לבדוק (רטרו PR 3187, `rule1-hebrew-test`).
- **תאריך במסמך = DD/MM/YYYY**, לא נקודות (`pdf-visual-check.py` `date`; CLAUDE.md חוק 7). חריגים: שם קובץ שהשרת יוצר `DD-MM-YYYY`, ושמות בתיקיית התאונות `DD.MM.YYYY` כמו בטופס 250 (`.claude/rules/people-text.md`). באפליקציה: `fd(d)`.
- **רק תווי מקלדת** בכל מה שאדם קורא: בלי מקף ארוך, «», גרשיים מסולסלים, חצים, שלוש נקודות כתו אחד (`.claude/rules/people-text.md`; `KEYBOARD_ONLY`).
- **נקודתיים בצד הנכון** ברשימה עברית, וגופן Arial בלבד, לא David או Times (`pdf-visual-check.py` `punct`, `font`; לקח 323).
- **הוראת עבודה לעובדים או לקבלנים = עברית פשוטה** (11/12/2026, מיכאל: "בצע: עברית פשוטה ככלל קבוע"): פועל בשם פועל, הוראה אחת במשפט עד כ-16 מילים, בלי שם פעולה ובלי קיצורים, כל עובדה ותנאי נשארים. הצהרה משפטית וטופס מבוקר קיים לא משנים בלי "בצע". הנוסח המלא: `.claude/rules/people-text.md`; נאכף ב-`simple-hebrew-rule-test.py`.
- **בלי פרטים אישיים ב-repo:** ה-JSON של תחקיר נשמר מחוץ ל-repo (`tools/investigation-doc.py`).

## לפני שמסמך יוצא לאדם
1. ה-PDF הסופי ב-`tools/pdf-visual-check.py`, וגם מבט בעין על כל עמוד (לקח 323; לעוזר `project-files/wa-topics/docs.md` 0ב2א).
2. מסמך שזז בו משהו נבדק גם על יותר מעמוד אחד (לקח 323).
3. אחרי "נשמר": לקרוא את הקובץ שנשמר ולכתוב מה שונה (`claimGate`, `savedFresh`, `expiry.md` 4).
4. **דוגמה לאישור לפני שינוי טופס חי** (06/12/2026, ההרשאה החדשה): גוף חדש בטבלאות על ה-Word של המפעל, הכותרת המקורית מוחלפת בטבלה (לוגו `rId1` כ-`wp:inline`, שם, מספר, `PAGE`/`NUMPAGES`) והתחתית נשמרת: `tools/permit-sample.py`. חתימה בתא משלה עם סמן לבן אחד, נמצא ב-`pdftotext -bbox`; פסקה ריקה צריכה `rFonts` Arial ב-`pPr` אחרת `font` נכשל. בריצה של "פיתוח מיידי" `od_put_pdf` נחסם במסווג: הדוגמה נשלחה ב-`SendUserFile` (תצוגת LibreOffice) ולא ב-`wa_file`.

## לקחים בתחום

**374. "הטופס נראה תקין" מתמונה קטנה, ומיכאל ראה שהכיוונים שגויים (16/12/2026).**
מה קרה: טופס 146.03 נסקר ב-60 עד 90 DPI ונאמר "RTL תקין"; בפועל 77 עד 82 פסקאות בתבנית הן `<w:bidi/>` עם `<w:jc w:val="right"/>` (מוצגות משמאל), ו-`pdf-visual-check.py` נכשל על "טקסט עברי מיושר לשמאל". תבנית הבדיקה של המילוי לא הייתה עם `jc`, ולכן הבאג לא נתפס.
הכלל: סקירת מסמך עברי = `tools/pdf-visual-check.py` על ה-PDF ועמוד אחרי עמוד ב-110 DPI לפחות; תבנית בדיקה מחקה את ה-`pPr` האמיתי של הטופס החי.
נאכף: `ctr-link-test.mjs` (`rtlJc` בכל מילוי, תבנית מדומה עם `bidi` ו-`jc` ימין); השאר טקסט (אין דרך בקוד: מבט בעין על PDF חי).
חזר: 1 (לקחים 245 ו-317 על אותה מלכודת).

## מה לא נמצא ב-repo
- כלל ל-Excel עברי (כיוון גיליון RTL, כותרות) מעבר ל-`xlsx_add_rows.py` / `xlsx_update_row.py` ו"לא openpyxl" (`project-files/assistant/accidents.md`): לא נמצא ב-repo, להשלים.
- בדיקה אוטומטית ל-RTL של מצגת (מקבילה ל-`pdf-visual-check.py`): לא נמצא ב-repo, להשלים; היום בדיקת התקינות של skill ה-pptx של Anthropic ומבט בעין (`safety-committee-builder` סעיף 7).

- Removed table rows (29/12/2026, form 13.07): `track_docx.py` compares cells by position, so a removed row shows as shifted cells. Mark the row itself (`w:trPr/w:del` and `w:del` around its runs), then check that accept_docx.py gives the clean file.
- Update date of a controlled form (29/12/2026, form 13.07): it can stand twice, in the header ("ת. עדכון") and in the body approval row ("תאריך:", usually on the last page). Grep the old date in all XML parts and look at the last page before saying it is updated.

## מספור אוטומטי של Word (01/01/2027)
ברוב נהלי המפעל מספרי הסעיפים הם מספור אוטומטי: הם לא בטקסט של הפסקה ו-`python-docx` לא רואה אותם (16 מ-17 נהלים נתנו 0 סעיפים). ייצוא הטקסט של LibreOffice (`--convert-to "txt:Text (encoded):UTF8"`) שומר אותם; כך `tools/section-index.py` עובד.


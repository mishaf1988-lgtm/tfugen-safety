# כל כללי הענף: העוזר, הסוכנים והאוטומציות

נפתח 02/11/2026 (מיכאל בשאלון: "בצע: ענף חדש העוזר"). כל שורה: הכלל בקצרה, והמקור שבו הוא כתוב במלואו. התיק הקצר: `project-files/domains/assistant.md`. כלל חדש בענף נכנס גם לכאן.

## כללים מכל הקבצים
- **ישיבת הסוכנים ב-/chat קוראת בלבד** (11/12/2026, מיכאל בשאלונים): בקשה לפעולה בישיבה לא מגיעה למודל, והתשובה היא "לבצע בוואטסאפ עם בצע"; הפתיחה מ-`agent_log` ומהמסד, מוכנה ב-07:00 (`functions/_meet.js`; `project-files/routine-wa-core.md` "ישיבת הסוכנים")
- **הודעה קולית שנעצרה בזמן מתומללת שוב לפני שמבקשים מהם להקליד** (20/11/2026, מיכאל: "בצע: לחקור עכשיו"): `wa_media` עם `"voice":true`, 25 שניות (`project-files/routine-wa-core.md` 0א0ק; `functions/_voice.js` `VOICE_RETRY_MS`)
- **אזהרת "הזרימה לא עבדה" על טיוטה רק אחרי ארבע בדיקות** (20/11/2026, סקירת העוזר): Drafts, Sent Items, Deleted Items, והקובץ ב-`_אוטומציה/_טיוטות שנוצרו`. שתי אזהרות שווא ב-18-19/11/2026 (`project-files/routine-mail-triage.md` 4א) מ-13/12/2026 קודם `draft_status` (`waiting` עד 15 דקות = לא נכשלה; `late` = אין דיווח מהזרימה) (`functions/api/routine-db.js`).
- **שיחת "עבודה על העוזר" לא עונה למיכאל בוואטסאפ במקום העוזר בזמן שריצה שלו פעילה** (20/11/2026): ב-18/11/2026 08:57 נשלחה מהשיחה תשובה מלאה על דודי הקיטור, ו-33 שניות אחריה הגיעה התשובה של העוזר; מיכאל קיבל שתיים. מתקנים במחברת (`learn`) ובהוראות, והתשובה יוצאת מהעוזר. `wa_me` מהשיחה רק כשהעוזר לא ענה 10 דקות או כשמיכאל ביקש (`project-files/domains/assistant.md` לקחים)
- לפני שאלה ב-`for_michael`: `grep` ב-DECISIONS.md ו-`item_card` (המחברת) על מילת המפתח; יש תשובה = לבצע ולכתוב מה נעשה, אין = השאלה נשארת (18/11/2026, `asked-before`) (`project-files/agent-common.md`)
- **שישי ושבת: לא יוזם, רק עונה** (06/11/2026, DECISIONS "שקט בסוף שבוע"): הודעות שהמערכת שולחת למיכאל מיוזמתה נשמרות ומגיעות ברשימה בעדכון של ראשון 07:00. מיד: תשובה בתוך שעה מהודעה שלו, מפגע מנאמן, אירוע בטיחות או תאונה, תקלה שמשביתה את העוזר (`functions/_wa.js` `weekendHold`; `routine-wa-core.md` 0ב5). **גם כל לילה 22:00-07:00** (13/12/2026): אותו כלל, והרשימה מגיעה בעדכון 07:xx כ"מהלילה" (`nightIL`, `NIGHT_QUIET=off` מכבה רק אותו)
- **הודעה למיכאל שלא נמסרה בוואטסאפ הולכת למייל שלו** (07/11/2026, DECISIONS "אישור מסירה בוואטסאפ"): הראשונה מיד, כמה ברצף במייל אחד, בשישי ושבת רק דחוף; בלי שליחה חוזרת בוואטסאפ (`functions/_wa.js` `waDeliveryHandle`; `routine-wa-core.md` 0ב6)
- תשובה ב-`wa_me`: עברית, עד 400 תווים (700 לרשימה), קצר וישיר, בלי שמות עובדים ליד פרט רפואי או אישי (`project-files/routine-wa-core.md` צעד 2)
- **תור החלטות שבועי** (19/12/2026, DECISIONS "חלק ג של סקירת Fable"): בסיכום השבוע של יום חמישי, סעיף אחד עם מה שמחכה להחלטה של מיכאל (`ideas-lab.md` "ממתין להחלטה", `STATUS.md`, `for_michael` של השבוע); תשובה "<מספר> בצע" או "<מספר> לא רלוונטי" עוברת לפיתוח ב-`dev_request`, העוזר לא בונה ולא סוגר לבד (`functions/_wa.js` `WEEK_CHECK`; `wa-topics/promises.md`)
- "מחכה לך", "חסר", "פג", "בהצעה", "הגיעו היום" רק עם `checked` (נאכף בשרת, `claimGate`, `factGate`) (`project-files/routine-wa-core.md` צעד 2)
- מייל לאדם אחר: רק טיוטה, מיכאל שולח (`CLAUDE.md` חוק 9; `routine-wa-core.md`)
- סגירת ריצה: `agent_report` עם `ok` ו-`line`, לא `status`/`did` (`project-files/routine-wa-core.md` צעד 7)
- שינוי מודל של סוכן: `update_trigger` רק כשמיכאל ביקש במילים שלו, ובדיקה ב-`get_trigger` (`DECISIONS.md` 3646, 3919)
- הסוכנים המתוזמנים: סונט או Haiku לפי החלטת המודלים; העוזר על אופוס (`DECISIONS.md` 3646, 3919)
- עובד שמקבל משימת קוד מעביר אותה לשיחת הפיתוח (`project-files/agent-common.md`; `DECISIONS.md` 2744)
- בקשת פיתוח מהעוזר: `dev_request`, נסגרת ב-`dev_done` פעם אחת (סגירה שנייה לא נשלחת שוב, 02/11/2026) (`functions/api/routine-db.js`)
- ניסוי בעוזר משיחה אחרת: `office_ask` עם "קריאה בלבד, אל תכתוב ב-365 ואל תחתום" (`.claude/skills/tfugen-sessions/SKILL.md`)
- עלות ריצה: `get_session` `usage.cost_usd` (`.claude/skills/tfugen-sessions/SKILL.md`; `agent-costs.md`)
- הוראות העוזר: שינוי ב-`routine-wa-core.md` מסונכרן ל-`routine-wa-assistant.md` ולקבצי `wa-topics/` (`tests/harness/wa-core-sync-test.py`)

- זרימות Power Automate: רק טיוטות, אין שליחה; כל כתיבה של השרת ב-OneDrive נרשמת ב-Claude Log (`project-files/power-automate-mail.md`; `CLAUDE.md` חוק 9)
- כל דבר חדש מחוץ ל-repo (Routine, זרימה, תיקייה, pg_cron, connector) נרשם ב-`ACCOUNT-INVENTORY.md` (`project-files/ACCOUNT-INVENTORY.md` שורה 9)
- לפני "אי אפשר" או "צריך מנהל מערכת": כלי קיים או זרימה חדשה בשם מיכאל (`CLAUDE.md` חוק 5)

## פריטים פתוחים
- STATUS "🧠 העוזר בוואטסאפ על אופוס": בדיקת עלות ואורך תשובות 09/11/2026.
- STATUS "💸 בדיקת החיסכון": סעיף (3) ב-08/11/2026.
- **כלל סנכרון** (06/11/2026, DECISIONS): כל החלטה חדשה וכל שינוי בשרת נכנסים גם להוראות העוזר באותו PR (כללי הענף, `wa-topics`, `routine-wa-core.md`), או שורה `עוזר: <למה לא>`. נאכף ב-`lessons-gate.py`. העוזר שמגלה כלל שלא הגיע אליו: `dev_request`. (`CLAUDE.md` חוק 4)

## כל ההחלטות של הענף
`grep -P "\tassistant$" project-files/domains/decisions-map.tsv` (מספר שורה ב-DECISIONS.md וכותרת).

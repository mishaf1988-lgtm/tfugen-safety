# מטריצת חיבורים בין המערכות (25/12/2026)

מיכאל בחר בשאלון ב-25/12/2026: "בצע: חיבור מלא בין המערכות". המסמך הזה התחיל כשלב המחקר: מה מחובר היום למה, ומה הכי שווה לסגור. מאז נסגרו בקוד פערים 1 עד 6, 8 עד 14, ו-15 חלקית; 7 "לא עכשיו".

## איך נבדק

- כל תא נבדק ב-`grep` על הקוד ב-`origin/main` (קומיט `785764f0`, 25/12/2026). "כן" בא עם קובץ ושורה. "לא" = לא נמצאה קריאה לטבלה בקובץ.
- מספר השורות בכל טבלה: `pg_stat_user_tables` במסד החי, 25/12/2026 (הערכה של המסד, לא `count(*)`).
- מה שלא נבדק: הנהלים של הסוכנים המתוזמנים (`project-files/routine-*.md`). סוכן יכול לקרוא טבלה דרך `select` גם אם השרת לא שולח עליה כלום לבד. המטריצה מודדת מה קורה **לבד**, בלי שמישהו שואל.
- מספרי השורות בטבלה נכונים לקומיט `785764f0` ולא מתוחזקים; מה שנשמר נכון לאורך זמן הוא בלוק הנתונים בסעיף "הנתונים שהבדיקה קוראת" (פער 14).
- קיצורים: `rdb` = `functions/api/routine-db.js`, `wam` = `functions/api/wa-morning.js`, `wd` = `functions/api/weekly-digest.js`, `bc` = `workers/backup-cron.js`, `map` = `project-files/system-map/data.json`.

## העמודות

- **א. העוזר:** קורא (הטבלה ברשימת `TABLES`, `rdb:335-340`) וכותב (פעולה ייעודית).
- **ב. בוקר ותפוגות:** עדכון 07:00 בוואטסאפ ותזכורות יומן (`wam`), והמייל השבועי של יום ראשון (`wd`).
- **ג. מייל:** מייל או טיוטה שיוצאים מהמודול עצמו. `mail_draft` הכללי (`rdb:7745`) קיים לכל נושא ולא נספר.
- **ד. OneDrive וגיבוי:** גיבוי לילי (`bc`) וקובץ חי ב-OneDrive.
- **ה. מצגת:** מצגת הישיבה (`hazard-deck.js`, `_deckpatch.js`, `_meeting.js`).
- **ו. מפה:** צומת במפת המערכת.

## המטריצה

| מודול (טבלה, שורות) | א. עוזר קורא | א. עוזר כותב | ב. בוקר ותפוגות | ג. מייל | ד. OneDrive וגיבוי | ה. מצגת | ו. מפה |
|---|---|---|---|---|---|---|---|
| מסמכים (`docs`, 38) | כן `rdb:335` | כן `docs_add` `rdb:6726`, `expiry_set` `rdb:1575` | כן `wam:383` (7 ימים), יומן `wam:483`, שבועי `wd:57` | כן, שבועי `wd:1050` | כן `bc:37`, לוח הבקרה `xlsx-gaps.js:221` | לא | כן `map:497` |
| ציוד ותסקירים (`equip_inspections`, 95) | כן `rdb:335` | כן `equip_add` `rdb:6696`, `expiry_set` `rdb:1576`, תיקיות ציוד `equip_folders` | כן `wam:383`, סתירות `wam:388`, יומן `wam:483`, שבועי `wd:61` | כן, שבועי | כן `bc:38`, `xlsx-gaps.js:222`, תיקיות `rdb:6448` | לא | כן `map:502` |
| הדרכות (`tr`, 80) | כן `rdb:335` | כן `tr_add` `rdb:6754`, ומ-25/12/2026 עדכון תוקף ויום רענון של שורה קיימת: `expiry_set` (`EXPIRY_TABLES`, `rdb:1577`), עם "בצע" | בוקר ויומן: כן מ-25/12/2026, בשורה משלה (`moreExpiryRows` ב-`wam`; עבודה בגובה לא, היא במייל משלה). שבועי: כן `wd:58` | כן, שבועי | גיבוי כן `bc:37`. קובץ: לא | לא | כן `map:507` |
| ציוד מגן (`ppe`, 0) | כן `rdb:335` | כן `ppe_add` `rdb:6754` | בוקר: לא. שבועי: כן `wd:59` | כן, שבועי | גיבוי כן `bc:37` | לא | כן `map:517` |
| בדיקות רפואיות (`med`, 0) | רק `id` ותאריך `rdb:954` (מכוון) | לא (מכוון) | בוקר: לא (בדיקות שמיעה, `hearing_tests`: מ-25/12/2026 כמספר בלי שמות). שבועי: כן `wd:63` | כן, שבועי | גיבוי כן `bc:37` | לא | כן `map:512` |
| קבלנים (`ctr`, 17) | כן `rdb:335` | כן `ctr_add` `rdb:6754`, `expiry_set` `rdb:1579`, `ctr_*` `rdb:6913-7191` | כן `ctrMorning` `wam:998`, שבועי `wd:60` | כן `ctr-req.js:859`, `_ctrok.js:719` | כן `bc:38`, תיקיית קבלן `ctr-link.js:565`, `ctr_refile` `rdb:7019` | לא | כן `map:527` |
| סיורים (`ins`, 0) | כן `rdb:340`, עמודות `rdb:979` | לא | לא | לא | גיבוי כן `bc:37` | לא | כן `map:632` |
| משימות (`tasks`, 58) | כן `rdb:335` | כן `task_add` `rdb:6615` (מ-25/12/2026 גם על `tr`, `ctr`, `near_miss`, `auds`, `leg`, `hzm`: `TASK_SOURCES`, `rdb:1607`), `task_done` `rdb:6642`, `task_edit` `rdb:6786` | כן, באיחור `wam:412`, שבועי `wd:644` | כן, שבועי | כן `bc:39`, `xlsx-gaps.js:223`, `hazard-file.js:251` | כן `hazard-deck.js:61` | כן `map:532` |
| ליקויי סיור (`tour_hazards`, 76) | כן `rdb:336` | כן `thz_add` `rdb:6883`, `thz_photo_add` (מתמונה של מיכאל), `tour_sev_set` `rdb:8856`, `tour_text_set` `rdb:8884`, ושאלת הסגירה `tour_close_ask` | כן, באיחור `wam:411`, שבועי `wd:995` | כן `hazard-report.js:404`, `close-hazard.js:172` | כן `bc:39`, קובץ הליקויים `hazard-file.js:702` | כן `hazard-deck.js:59` | כן `map:542` |
| דיווחי נאמנים (`trustee_reports`, 24) | חלקי, בלי טקסט חופשי `rdb:958` (מכוון) | לא (מכוון, `rdb:4348`) | בוקר: כן מ-25/12/2026, הפתוחים נספרים בשורת "עבר מועד". שבועי: כן `wd:996` | כן `trustee-notify.js:629` | כן `bc:43`, `hazard-file.js:702`, `trustee-log.js:188` | כן `hazard-deck.js:60` | כן `map:547` |
| אירועים ותאונות (`inc`, 45) | כן `rdb:336` | כן `inc_add` `rdb:6815`, `inc_reported` `rdb:6856`, `inc_action_done` `rdb:8838` | כן: התראה על אירוע חדש `_incarrive.js:57` דרך `wam:706`, ומ-25/12/2026 תחקיר פתוח בשורה משלה בבוקר ובמייל השבועי (`INC_OPEN_Q`) | כן, שבועי (מ-25/12/2026) | גיבוי כן `bc:37` | כן `hazard-deck.js:62`, `_meeting.js:151` | כן `map:552` |
| כמעט תאונה (`near_miss`, 5) | כן `rdb:336` | כן `nm_add` `rdb:6754`, `nm_sent` (28/12/2026) | כן מ-25/12/2026 (`NM_OPEN_Q`): בבוקר דיווחים מ-14 הימים האחרונים, במייל השבועי כל הפתוחים | כן, למנהל `trustee-notify.js:392` | גיבוי כן `bc:38` | כן `hazard-deck.js:63`, `_deckpatch.js:285` | כן `map:557` |
| אי-התאמות (`ncr`, 0) | כן `rdb:336` | לא (מכוון) | לא | לא | גיבוי כן `bc:37` | לא | כן `map:562` |
| הדרכה שבועית (`toolbox_talks`, 43) | חלקי `rdb:965` | כן `talk_publish` `rdb:7285`, `talk_field` `rdb:7402`, ושאר `talk_*` (סגירה, תיוק 08.01, קישור חתימה, סרטון) | כן `wam:701`, שבועי `wd:319` | כן `talk.js:795` | כן `backup-od.js:91`, קבצים `talk.js:1154`. בגיבוי הלילי: לא (מכוון) | לא | כן `map:567` |
| היתרי עבודה (`ptw`, 2) | כן, בלי טלפון ושמות `rdb:971` | כן `works_permit` `rdb:5525` | כן `worksTick` `wam:696`, ומ-25/12/2026 שורה על היתר שיום הסיום שלו עבר והוא עוד פתוח (`PTW_OVERDUE_Q`). שבועי: לא | כן `works.js:1586` | גיבוי כן `bc:37` | לא | כן `map:592` |
| חומרים מסוכנים (`hzm`, 32) | כן `rdb:972`, ומ-25/12/2026 `data_gaps` מחזיר חומר בלי גיליון בטיחות (`dataGaps`, `rdb:1617`) | לא (משימה על חומר: `task_add`) | שבועי: "המרשם ריק" `wd:53`, ומ-25/12/2026 חומר בלי גיליון בטיחות (`hzmSdsLine`, `wd:997`) | כן, שבועי | גיבוי כן `bc:38` | לא | כן `map:597` |
| יומן פסולת (`wst`, 0) | כן `rdb:974` | כן `wst_add` (25/12/2026, שורה ביומן, אחרי "בצע") | לא | לא | גיבוי כן `bc:38` | לא | כן `map:607` |
| מבדקים (`auds`, 1) | כן `rdb:975` | לא | שבועי: כן, מבדק שנתי `wd:130` | כן, שבועי | גיבוי כן `bc:37` | לא | כן `map:612` |
| תרגילים (`drl`, 0) | כן `rdb:976` | כן `drl_add` (25/12/2026, תרגיל שבוצע, אחרי "בצע") | שבועי: כן `wd:129` | כן, שבועי | גיבוי כן `bc:37` | לא | כן `map:617` |
| סיכונים (`rsk`, 0) | כן `rdb:977` | לא | שבועי: כן, סקירה תקופתית (25/12/2026, `rskOf` ב-`wd`) | כן, שבועי | גיבוי כן `bc:37` | לא | כן `map:622` |
| ניטור סביבתי (`env`, 0) | כן `rdb:978` | כן `env_add` (25/12/2026, תוצאת ניטור, אחרי "בצע") | שבועי: כן `wd:132` | כן, שבועי | גיבוי כן `bc:38` | לא | כן `map:627` |
| חקיקה (`leg`, 39) | כן `rdb:335` | כן `leg_eval` (25/12/2026, אחרי "בצע") | שבועי: כן, הערכת ציות `wd:133` | כן, שבועי | גיבוי כן `bc:38` | לא | כן `map:537` |
| עובדים (`emp`, 60) | רק שמות ומחלקה `emp_names` `rdb:5321` (מכוון) | לא (מכוון) | לא כמודול. המייל השבועי קורא רק מחלקה (לספירת עובדים בהדרכה) ושמות (להתאמת הדרכות), בלי פרטים אחרים | לא | גיבוי כן `bc:37` | לא | כן, מ-25/12/2026: "עובדים (רשומות)" (`DB_EXTRA` ב-`build-map.py`), לצד "עובדים" כאנשים |

## הנתונים שהבדיקה קוראת

מ-25/12/2026 (פער 14) הבלוק הזה הוא מה ש-`tests/harness/integration-matrix-test.py` משווה לקוד בכל הרצה. הטבלה שלמעלה נשארת להסבר; הבלוק הוא ההתחייבות.

- **מה נגזר מהקוד:** `read` = הטבלה ב-`TABLES` של `rdb`. `expiry` = ב-`EXPIRY_TABLES`. `task` = ב-`TASK_SOURCES`. `morning`, `weekly`, `deck` = הקובץ קורא את הטבלה (`wam`; `wd`; שלושת קובצי המצגת), ישירות או דרך שאילתה מיוצאת כמו `INC_OPEN_Q`. `backup` = ברשימת `bc`. `map` = צומת "טבלה <שם>" ב-`map`.
- **`ops`:** הפעולות של העוזר ששייכות למודול. כל פעולה ב-`rdb` חייבת להופיע פעם אחת: תחת מודול, או ב-`other_ops` (פעולות כלליות: מייל, OneDrive, יומן, למידה, פיתוח).
- **`"via:<שם>"`:** קריאה שנעשית בתוך פונקציה מקובץ אחר (הבדיקה לא רואה לתוכה): השם חייב להופיע בקובץ.
- **`not_modules`:** טבלאות שהעוזר קורא ואין להן שורה משלהן כאן (טבלאות עזר של נאמנים והדרכות, ובדיקות שמיעה שנספרות עם הרפואיות).
- **מה הבדיקה לא רואה:** עמודות המייל ו-OneDrive (נשארות בכתב יד), וקריאה דרך פונקציה מיובאת שלא הוצהרה ב-`via`.
- **איך מעדכנים:** `python3 tests/harness/integration-matrix-test.py` אומר מה שונה; `--derive` מדפיס מה הקוד אומר עכשיו בצורת הבלוק. מעדכנים את הבלוק, ואם זה חיבור של מודול גם את התא בטבלה.

<!-- matrix-data:start -->
```json
{
 "modules": {
  "docs": {"read": true, "ops": ["docs_add", "expiry_set"], "expiry": true, "task": true, "morning": true, "weekly": true, "backup": true, "deck": false, "map": true},
  "equip_inspections": {"read": true, "ops": ["equip_add", "expiry_set", "equip_folders"], "expiry": true, "task": true, "morning": true, "weekly": true, "backup": true, "deck": false, "map": true},
  "tr": {"read": true, "ops": ["tr_add", "expiry_set"], "expiry": true, "task": true, "morning": true, "weekly": true, "backup": true, "deck": false, "map": true},
  "ppe": {"read": true, "ops": ["ppe_add"], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "med": {"read": true, "ops": [], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "ctr": {"read": true, "ops": ["ctr_add", "expiry_set", "ctr_batch", "ctr_close", "ctr_cond_ask", "ctr_instructions_ask", "ctr_doc_bad", "ctr_doc_ok", "ctr_docs_check", "ctr_extend", "ctr_link", "ctr_probe", "ctr_refile", "ctr_rem_from", "ctr_remind", "ctr_remind_ask", "ctr_req_cc", "ctr_req_link", "ctr_req_off", "ctr_req_report", "ctr_revoke", "ctr_tpl", "ctr_wa_link", "ctr_works_drop"], "expiry": true, "task": true, "morning": true, "weekly": true, "backup": true, "deck": false, "map": true},
  "ins": {"read": true, "ops": [], "expiry": false, "task": false, "morning": false, "weekly": false, "backup": true, "deck": false, "map": true},
  "tasks": {"read": true, "ops": ["task_add", "task_done", "task_edit"], "expiry": false, "task": false, "morning": true, "weekly": true, "backup": true, "deck": true, "map": true},
  "tour_hazards": {"read": true, "ops": ["thz_add", "thz_photo_add", "tour_sev_set", "tour_text_set", "tour_close_ask"], "expiry": false, "task": false, "morning": true, "weekly": true, "backup": true, "deck": true, "map": true},
  "trustee_reports": {"read": true, "ops": [], "expiry": false, "task": false, "morning": true, "weekly": true, "backup": true, "deck": true, "map": true},
  "inc": {"read": true, "ops": ["inc_add", "inc_reported", "inc_action_done"], "expiry": false, "task": true, "morning": true, "weekly": true, "backup": true, "deck": true, "map": true},
  "near_miss": {"read": true, "ops": ["nm_add", "nm_sent"], "expiry": false, "task": true, "morning": true, "weekly": true, "backup": true, "deck": true, "map": true},
  "ncr": {"read": true, "ops": [], "expiry": false, "task": false, "morning": false, "weekly": false, "backup": true, "deck": false, "map": true},
  "toolbox_talks": {"read": true, "ops": ["talk_publish", "talk_field", "talk_close", "talk_close_ask", "talk_file0801", "talk_publish_ask", "talk_sign_link", "talk_video_draft", "talk_video_wide"], "expiry": false, "task": false, "morning": "via:digital0801MailStep", "weekly": true, "backup": false, "deck": false, "map": true},
  "ptw": {"read": true, "ops": ["works_permit"], "expiry": false, "task": false, "morning": true, "weekly": false, "backup": true, "deck": false, "map": true},
  "hzm": {"read": true, "ops": [], "expiry": false, "task": true, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "wst": {"read": true, "ops": ["wst_add"], "expiry": false, "task": false, "morning": false, "weekly": false, "backup": true, "deck": false, "map": true},
  "auds": {"read": true, "ops": [], "expiry": false, "task": true, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "drl": {"read": true, "ops": ["drl_add"], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "rsk": {"read": true, "ops": [], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "env": {"read": true, "ops": ["env_add"], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "leg": {"read": true, "ops": ["leg_eval"], "expiry": false, "task": true, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true},
  "emp": {"read": false, "ops": [], "expiry": false, "task": false, "morning": false, "weekly": true, "backup": true, "deck": false, "map": true}
 },
 "not_modules": ["hearing_tests", "toolbox_reads", "trustees", "trustee_tasks", "trustee_winners", "train_plan"],
 "task_sources_other": ["committee"],
 "cell_ops_ok": ["task_add"],
 "other_ops": [
  "actlog", "agent_log_since", "agent_report", "agents_pause", "agents_resume", "allowed_card",
  "assistant_account", "budget_get", "cal_clash", "cal_invite", "cal_invite_ask", "cal_move",
  "cal_move_ask", "cal_warn", "claim", "claims", "client_errors", "coach_prep",
  "data_gaps", "deck_run", "del_ask", "dev_done", "dev_request", "doc_read",
  "draft_status", "draft_trash", "draft_trash_ask", "drill_ask", "emp_names", "fact_get",
  "fact_set", "filing_prep", "form_probe", "forms_check", "gemini_ask", "hazard_choice",
  "hazard_photo_probe", "hazard_rcpt", "inc_similar", "ind_refile", "invoice_find", "invoice_set",
  "iso_up", "item_card", "recall", "law_check", "std_check", "learn", "learn_check_ask", "learn_confirm", "learn_done",
  "learn_topic", "link_add", "mail_bundle", "mail_draft", "mail_forward", "mail_got",
  "mail_probe", "mail_request", "msg_pref_ask", "msg_pref_get", "notify_list", "notify_off",
  "notify_when", "ocr_cross", "ocr_probe", "ocr_txt", "od_archive", "od_dedupe",
  "od_expire", "od_mkdir", "od_move", "od_pdf", "od_pull", "od_put_pdf",
  "od_put_video", "od_swap", "od_trash", "office_ask", "goal_close", "goal_list", "goal_set", "goal_step", "open_add", "open_list",
  "open_load", "open_set", "open_sug_ask", "open_sug_drop", "open_sug_keep", "open_sug_pending", "open_suggest", "out_log", "partial_check",
  "pdf_read", "promise", "promise_done", "quota_set", "resp_check", "select",
  "sign_now", "sign_offer", "sign_request", "skill_read", "source_read", "staging_pw",
  "people_msg_ask", "people_msg_do", "people_msg_list", "people_msg_stop", "people_msg_signers", "people_msg_edit",
  "standing_add", "standing_ask", "standing_cancel", "standing_list", "state_get", "state_set",
  "stt", "tts_probe", "undo_ask", "wa_chat", "wa_check", "wa_file",
  "wa_me", "wa_media", "wa_phone", "wa_review", "wa_tpl", "waiting_add",
  "vendor_add", "waiting_done", "worker_done", "worker_now", "works_approve_mail", "works_cond_ask", "works_mail_ask", "works_mail_now",
  "works_try_mail"
 ],
 "gaps": {"1": "closed", "2": "closed", "3": "closed", "4": "closed", "5": "closed", "6": "closed", "7": "deferred", "8": "closed", "9": "closed", "10": "closed", "11": "closed", "12": "closed", "13": "closed", "14": "closed", "15": "partial"}
}
```
<!-- matrix-data:end -->

## מה שנראה כמו פער והוא החלטה

לא לסגור בלי החלטה חדשה של מיכאל:

- **`med` ובדיקות שמיעה: רק מזהה ותאריך לעוזר.** פרטיות רפואית (`rdb:953-955`; DECISIONS, הגירת `2026-10-27_privacy_gaps`).
- **`emp`: רק שמות.** ת"ז, טלפון ומייל של עובדים לא יוצאים לסוכנים (DECISIONS שורה 4227).
- **`ncr`: העוזר לא כותב.** הטבלה ריקה בכוונה (CLAUDE.md חוק 9; DECISIONS שורות 5227, 5775).
- **`trustee_reports`: העוזר לא כותב ולא רואה טקסט חופשי** (`rdb:956-958`, `rdb:4348`).
- **`toolbox_talks` לא בגיבוי הלילי.** אין מקום בתקציב הבקשות של הגיבוי, ולכן הגיבוי שלה ב-OneDrive (`backup-od.js:20-25`).
- **עבודה בגובה מחוץ למייל השבועי.** מיכאל, 22/11/2026: מנוהלת בנפרד, במייל משלה (`wd:64-66`).
- **מסכים מוסתרים:** תרגילים, ניטור סביבה, היתרים, ציוד מגן, קבלנים, פסולת, סקר סיכונים, NCR (DECISIONS שורה 4519, 14/11/2026). הנתונים נשמרים. פער בטבלה ריקה שווה פחות עד שמיכאל מחליט להשתמש בה.

## 15 הפערים הכי שווים, מהחשוב

גודל: ק = עד חצי יום, ב = יום, ג = כמה ימים. "בדיקה" = החבילה ב-`tests/harness` שצריך להרחיב.

| # | הפער | הערך למיכאל | גודל | קבצים | בדיקה | דורש את מיכאל |
|---|---|---|---|---|---|---|
| 1 | **נסגר בקוד 25/12/2026** (הדרכות, בדיקות שמיעה וקבלנים בשורה משלהם בעדכון 07:00; לא נבדק מול מסד חי). תוקף של הדרכות (80), בדיקות שמיעה (124) וקבלנים (17) לא נכנס לעדכון 07:00 ולתזכורות היומן. היום שם רק מסמכים וציוד (`wam:382-383`, `wam:483`); השאר רק במייל של יום ראשון | הסמכה שפגה ביום שלישי נאמרת באותו שבוע ולא ביום ראשון הבא | ק-ב | `wa-morning.js`, `wa-topics` | `wa-morning-test.mjs` | לא. לשמור: גובה בנפרד (22/11/2026), שמיעה כמספר בלי שמות |
| 2 | **נסגר 25/12/2026** (`expiry_set` מקבל `tr`, עם "בצע" ויום רענון `d`). העוזר לא יכול לעדכן תאריך תוקף של הדרכה קיימת: `tr` לא ב-`EXPIRY_TABLES` (`rdb:1574`). הוא רק מוסיף שורה חדשה, והישנה נשארת "פג" | רענון שבוצע נסגר בהודעה אחת, בלי שורה כפולה ובלי התראת שווא | ק | `routine-db.js`, `wa-topics/ops.md` | `routine-db-test.mjs` | לא (כתיבה עם "בצע" כרגיל; סקירת אבטחה) |
| 3 | **נסגר בקוד 25/12/2026** (שורה בעדכון הבוקר ובמייל השבועי; לא נבדק מול מסד חי). תחקיר תאונה שנשאר פתוח: החישוב קיים (`dataGaps`, `rdb:1595`, 3 ימים) אבל רץ רק כששואלים. לא בבוקר ולא במייל השבועי | תחקיר לא נשכח; סגירת מעגל ISO 45001 10.2 | ק | `wa-morning.js`, `weekly-digest.js` | `wa-morning-test.mjs`, `weekly-digest-test.mjs` | לא |
| 4 | **נסגר בקוד 25/12/2026** (בבוקר רק דיווחים מ-14 הימים האחרונים לפי יום האירוע, במייל השבועי כל הפתוחים; מיכאל בשאלון 25/12/2026; לא נבדק מול מסד חי). כמעט תאונה פתוחה (5 שורות) לא מופיעה בבוקר ולא במייל השבועי, רק במצגת | דיווח של עובד מקבל תשובה; מעודד דיווחים | ק | `wa-morning.js`, `weekly-digest.js` | אותן שתיים | לא |
| 5 | **נסגר בקוד 25/12/2026** (דיווחי נאמנים פתוחים נספרים בשורת "עבר מועד" של הבוקר; לא נבדק מול מסד חי). דיווחי נאמנים פתוחים לא נספרים בשורת "באיחור" של הבוקר: נספרים רק ליקויי סיור ומשימות (`wam:411-412`) | המספר בבוקר שווה למספר במצגת ובקובץ הליקויים | ק | `wa-morning.js` | `wa-morning-test.mjs` | לא |
| 6 | **נסגר 25/12/2026** בצד השרת (`TASK_SOURCES`); הקישור חזרה ב-`index.html` לא נבנה. משימה אפשר לפתוח רק על מסמך, ציוד, תאונה או החלטת ועדה (`TASK_SOURCES`, `rdb:1587`). לא על הדרכה, קבלן, כמעט תאונה, מבדק, חוק או חומר מסוכן | כל ממצא בכל מודול הופך למשימה עם אחראי ותאריך, ונכנס לבד לבוקר ולמצגת | ב | `routine-db.js`, `index.html` (קישור חזרה), `wa-topics/ops.md` | `routine-db-test.mjs` | לא |
| 7 | **לא עכשיו (מיכאל בשאלון, 25/12/2026; DECISIONS "סגירת 15 הפערים").** במצגת הישיבה אין שקף תוקף: מסמכים, תסקירים, הדרכות וקבלנים לא מגיעים למצגת בכלל | הוועדה רואה מה פג ומה עומד לפוג, בלי הכנה ידנית | ג | `_deckpatch.js`, `hazard-deck.js`, קובץ המצגת | `deck-*` ונוהל `tfugen-slides` | כן: שינוי במצגת ועיצוב |
| 8 | **נסגר 25/12/2026** (`data_gaps` והמייל השבועי). חומרים מסוכנים (32): אין בדיקה לבד. המייל השבועי בודק רק שהמרשם לא ריק (`wd:53`). חומר בלי גיליון בטיחות (`file_url` ריק) לא נאמר לאיש | מרשם חומ"ס מלא לפני מבדק; גיליון חסר נאמר לבד | ק-ב | `routine-db.js` (`dataGaps`), `weekly-digest.js` | `routine-db-test.mjs`, `weekly-digest-test.mjs` | לא |
| 9 | **נסגר בקוד 25/12/2026** (`leg_eval`: הקביעה של מיכאל על חוק אחד, אחרי "בצע", עם קובץ ראיה מ"ניהול בטיחות" ל"מציית" ול"חלקית"; הקביעה הקודמת וקובץ הראיה שהוחלף נשמרים ב-Claude Log; מיכאל בשאלון 25/12/2026: חובת הראיה והתקרה של 30 ביום נשארות; לא נבדק מול מסד חי). חקיקה (39): העוזר קורא אבל לא רושם הערכת ציות (`c`, `c_date`, `c_evidence_url`). כל הערכה נעשית ביד באפליקציה | הערכת ציות שנתית נסגרת מהוואטסאפ עם ראיה מצורפת | ב | `routine-db.js`, `wa-topics`, `assistant/` | `routine-db-test.mjs` | כן: ניסוי 45 (ראיה לכל חוק) עוד רץ, וזו החלטת מדיניות |
| 10 | **נסגר בקוד 25/12/2026** (`drl_add`, העוזר רושם אחרי "בצע"; לא נבדק מול מסד חי). תרגילי חירום (0 שורות): אין פעולת רישום לעוזר, והמסך מוסתר. המייל השבועי כבר יודע להזכיר תרגיל שנתי (`wd:129`) אבל אין לו ממה | תרגיל שבוצע נרשם בהודעה אחת, ומשם התזכורת השנתית עובדת לבד (ISO 45001 8.2) | ב | `routine-db.js`, `wa-topics` | `routine-db-test.mjs` | כן: להחזיר מסך שהוסתר ב-14/11/2026 |
| 11 | **נסגר בקוד 25/12/2026** (`wst_add`, העוזר רושם אחרי "בצע"; תיוק הקובץ ב-OneDrive לא נבנה, מחכה להחלטה איפה מתייקים; לא נבדק מול מסד חי). יומן פסולת (0 שורות): תעודת פינוי שמגיעה במייל לא נרשמת ולא מתויקת | מרשם פסולת ל-ISO 14001 מתמלא מהמיילים, עם הקובץ ב-OneDrive | ב | `routine-db.js`, נוהל תיוק המייל, `wa-topics` | `routine-db-test.mjs` | כן: מסך מוסתר, והחלטה איפה מתייקים |
| 12 | **נסגר בקוד 25/12/2026** (`env_add`, העוזר רושם אחרי "בצע"; לא נבדק מול מסד חי). ניטור סביבתי (0 שורות): דוח מעבדה (ארובות, שפכים) לא נרשם. המייל השבועי כבר מחשב מועד הבא (`wd:127`) אבל אין לו ממה | מועדי הדיגום הבאים נאמרים לבד | ב | כמו 11 | `routine-db-test.mjs` | כן: כמו 11 |
| 13 | **נסגר בקוד 25/12/2026** (שורה בבוקר על היתר שיום הסיום שלו עבר והוא עוד פתוח; לא נבדק מול מסד חי). היתרי עבודה: לא במייל השבועי, ואין שורה על היתר שתאריך הסיום שלו עבר והוא עוד פתוח. לבדוק קודם ב-`works.js` מה `worksTick` כבר אומר | היתר לא נשאר פתוח אחרי העבודה | ק | `wa-morning.js` או `works.js` | `works-*` | לא |
| 14 | **נסגר 25/12/2026** (`integration-matrix-test.py` משווה את בלוק הנתונים שבמסמך הזה לקוד, לשני הכיוונים, ו-`emp` במפת המערכת כ"עובדים (רשומות)"; המפה שפורסמה כארטיפקט מתעדכנת בפרסום הבא שלה). אין בדיקה שהמטריצה הזו נשארת נכונה, ו-`emp` לא מופיעה במפת המערכת כטבלה. חיבור חדש יכול להישכח בלי שמישהו ישים לב | חוק 4 (סנכרון מלא) נאכף לבד: טבלה חדשה בלי שורה במטריצה ובמפה = בדיקה אדומה | ב | `tests/harness/` (בדיקה חדשה), `system-map/data.json`, המסמך הזה | `system-map-test.py` | לא |
| 15 | **נסגר חלקית בקוד 25/12/2026** (במייל השבועי שורה "סקירת סיכון" 12 חודשים אחרי הסקירה האחרונה, ריקה כל עוד המרשם ריק; אחרי רישום תאונה העוזר מציע משימה לעדכון הערכת הסיכונים (מיכאל בשאלון 25/12/2026: השאלה נשארת, והקישור לסיכון לא עכשיו). **לא נבנה:** קישור מתאונה לשורה בסקר, כי אין עמודה לזה ו-`item_links` לא מקבל סוג קישור כזה: שינוי סכמה, מחכה להחלטה של מיכאל; וכתיבה של העוזר ל-`rsk`). סקר סיכונים (0 שורות): העוזר קורא בלבד, אין תזכורת סקירה (`last_review` קיים) ואין קישור מתאונה לסיכון | תאונה מעדכנת את הערכת הסיכון (ISO 45001 6.1.2) | ג | `routine-db.js`, `weekly-digest.js`, `index.html` | חדשה | כן: מסך מוסתר, ואין נתונים |

### סדר מוצע

- **גל 1, בלי מיכאל (1 עד 6, 8, 13):** רובם שורה נוספת בעדכון הבוקר ובמייל השבועי מתוך נתונים שכבר נקראים. כל אחד PR קטן עם בדיקה.
- **גל 2 (14):** הבדיקה ששומרת על המטריצה, אחרי שגל 1 שינה אותה. נסגר 25/12/2026.
- **גל 3, אחרי שאלון למיכאל (7, 9, 10, 11, 12, 15):** שקף חדש במצגת, כתיבה חדשה של העוזר, ומסכים שהוסתרו.

עוזר: אין שינוי בשרת ובהוראות העוזר במסמך הזה (מחקר בלבד). כל פער שייסגר יעדכן את `wa-topics` באותו PR.

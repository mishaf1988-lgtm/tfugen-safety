---
name: tfugen-dev
description: Use when developing features for the TFUGEN Safety Management System (tfugen-safety repo). Enforces project-specific conventions - single-file HTML app, Hebrew text as \uXXXX unicode escapes, Supabase integration with 35+ tables, empty-dates-to-null rule, and the askDel + showView + VIEW_CONFIG pattern. Trigger when editing index.html, functions/api/*.js, or adding new agents/modules/views to the safety system.
---

# TFUGEN Safety - Development Skill

## פרויקט Overview
- repo, כתובת חיה (Cloudflare Pages מ-`main`, אין Vercel) וארכיטקטורה: CLAUDE.md, השורה הראשונה וסעיף "ארכיטקטורה".

## חוקי פיתוח קריטיים (Critical Dev Rules)

### 1. Single-file HTML
- כל ה-UI וה-logic נמצא ב-`index.html` אחד
- אין build step, אין bundler
- אין קבצי סקריפט נפרדים: `index.html` לא טוען `<script src>` משלו (ncr-agent.js הישן לא קיים; נבדק 07/11/2026, `tools/stale-refs.py`)

### 2. Hebrew as Unicode Escapes
- **חובה** לכתוב עברית כ-`\uXXXX` ולא כתווים גולמיים
- דוגמה: `'\u05e7\u05e8\u05d9\u05d8\u05d9'` במקום `'קריטי'`
- המר עברית ב-JS/HTML inline strings. הערות רגילות יכולות להישאר.
- **כלי Edit עלול לפענח `\uXXXX` ל-UTF-8 גולמי** (29/11/2026, PR 3234: בלוק של 120 שורות ב-`routine-db.js` נכנס כעברית גולמית). אחרי Edit עם `\u` בקוד: `grep` על עברית בטווח שנערך; קוד ארוך עם עברית: לכתוב לקובץ ב-scratchpad (Write שומר את ה-`\u`) ולהכניס בסקריפט python.
- סקריפט המרה: `node -e "console.log([...'טקסט'].map(c=>'\\\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join(''))"`
- **אימוג'י שברירת המחדל שלו טקסט** (🗑 🖨 👁 🌡 🗣) בכפתור: תמיד עם `\ufe0f` אחריו (`'\ud83d\uddd1\ufe0f'` או `&#128465;&#65039;`). בלעדיו כרום במחשב מצייר סמל טקסט בצבע הכפתור, והטלפון אימוג'י צבעוני. נאכף ב-`emoji-presentation-test.py` (14/10/2026, BACKLOG 13.22).

### 3. Empty Dates → null
- אל תשלח מחרוזת ריקה `''` לעמודת date ב-Supabase
- תמיד: `date_field: value || null`

### 4. Pattern: askDel + showView + VIEW_CONFIG
- מחיקות: השתמש בפונקציה הגלובלית `askDel(tbl, id)`
- תצוגת רשומה: `showView(tbl, id)`; מעבר בין דפים: `goPage(name)`
- הגדרת view חדשה: הוסף entry ל-`VIEW_CONFIG` object
- אל תיצור modals/forms custom - השתמש בתבניות הקיימות

### 5. Supabase Conventions
- Base URL: `https://znhjtpcltrxxyfjczgvw.supabase.co`
- Headers: `apikey` + `Authorization: Bearer <key>`
- 35+ טבלאות; אחרי שינוי schema - לוודא שהטבלאות שנגעת בהן מחזירות `200 OK`
- Key table: `ncr` (0 שורות בכוונה, 375 ב-`backup_ops_20260918.ncr`)
- **פונקציית שרת (`functions/api/*.js`): כל `fetch` החוצה עם `signal: tmo(...)`** מ-`_shared.js` (16/10/2026, BACKLOG 14.12): `SB_TIMEOUT_MS` 10 שניות למסד, `GRAPH_TIMEOUT_MS` 20 ל-Graph, `FILE_TIMEOUT_MS` 60 לקובץ שלם. בלי זה שירות תקוע משאיר את הטלפון מסתובב. הקריאה צריכה להיות בתוך `try` שמחזיר תשובה (דף או JSON), כי מגבלה שנגמרת זורקת שגיאה. `fetch-timeout-test.mjs` נועל: קובץ שתוקן נשאר 0, ושאר הקבצים לא עולים מהמספר הרשום ב-`LEFT`.
- **מפתח השרת וכותרות המסד רק דרך `_shared.js`** (25/12/2026, המעבר למפתחות `sb_secret`): `sbKey(env)` למפתח, `sbKeyH(env, extra)` לכותרות של קריאת שרת, `sbHdr(key, extra)` למפתח שאינו מ-env (מסד הניסוי), `sbUserH(env, token)` לקריאה בשם משתמש. לא לכתוב `{ apikey: k, Authorization: 'Bearer ' + k }` ולא לקרוא `env.SUPABASE_SERVICE_ROLE_KEY` בקוד חדש: מפתח חדש נדחה כ-Bearer. `sb-key-test.mjs` סופר את השורות הישנות (`BASE`), והמספר רק יורד: PR שממיר קבצים מוריד את `BASE` (ירידה בלי עדכון היא הערה בפלט, לא כישלון, כדי ששני PR מקבילים לא יאדימו את main). `sbKey` מקבל את המשתנה החדש רק כמפתח `sb_secret` שלם, ו-`extra` לא יכול להוסיף `apikey` או `authorization`. משתנה חדש שמחזיק מפתח של החי: להוסיף ל-`PREVIEW_STRIP` ב-`_middleware.js`. סוד שנגזר ממפתח (חתימת קישור): לאמת מול החדש וגם הישן בזמן מעבר (`fileSigOk` ב-`chat.js`).
- **כתובת המסד מ-`env.SUPABASE_URL`, לא כקבוע** (BACKLOG 14.13): בתוך פונקציה `sbFrom(env)` מ-`_shared.js`; קבוע ברמת הקובץ רק כ-`let`, שמוצב מ-`sbFrom(env)` בשורה הראשונה של `onRequest`. קבוע שעוקף את ההגדרה פונה למסד החי גם מגרסת תצוגה. `sb-url-env-test.mjs` נועל.

### 6. AI Agents
- כל agent חדש צריך endpoint דרך `/api/claude`
- מודל: `gemini` (נופל ל-Llama) או `@cf/meta/llama-*` (ראה `functions/api/claude.js`)
- שמור prompts בעברית כ-`\uXXXX`
- **שער לטענה של סוכן בודק את התוצאה, לא רק את המילים** (01/11/2026): כשהשרת יכול לקרוא את הדבר עצמו (קובץ ב-OneDrive, מייל ב-Graph), הוא קורא אותו לפני שההודעה יוצאת: `savedFresh` (קובץ שנאמר עליו "נשמר" השתנה בשעה האחרונה), `replyToCheck` (`reply_to` אינו טיוטה). `docMarks` (Word שנשמר שומר את סימני הטופס המבוקר). **לפני שער כזה: להריץ אותו על הקבצים האמיתיים של המפעל** (`f/*.docx`, ומ-OneDrive ב-`tools/od-get.sh`); בפעם הראשונה הוא היה חוסם את כל הנהלים, כי לנוהל אין מספר טופס. שגיאה של Graph לא חוסמת; השער הטקסטואלי (`claimGate`) נשאר כגיבוי.

### 7. שם המפעל וכתובות בשרת = `SITE` (17/10/2026)
שם, חברה, כתובת האתר והמסד, דומיין הכניסה, מיילים ותיקיית OneDrive יושבים רק ב-`functions/_site.js` (המוצר, שלב 1). קובץ ב-`functions/api` מקבל `SITE` / `SB_LIVE` מ-`'../_shared.js'`; קובץ בשורש `functions/` מייבא `'./_site.js'`. ערך חדש של המפעל = שדה חדש ב-`SITE`, לא קבוע בקובץ. `site-config-test.mjs` נכשל על `tapugan`/`tfugen`/`תפוגן`/מזהה המסד מחוץ ל-`_site.js` ו-`_logo.js`.

## Workflow לכל משימה חדשה

1. **קרא STATUS.md** - רק הסעיף «🔔 פתוח עכשיו» (ראה CLAUDE.md, «קרא חכם»)
2. **צור branch**: `routine/TASK-NAME-YYYY-MM-DD`
3. **פתח/ערוך** את `index.html` או module רלוונטי
4. **בדוק local** - פתח index.html בדפדפן
5. **בדיקות סיום**:
   - [ ] הטבלאות שנגעת בהן מחזירות 200 OK
   - [ ] האפליקציה נטענת ללא שגיאות console
   - [ ] עברית מוצגת נכון (לא \uXXXX raw)
6. **עדכן STATUS.md** - פריט שנסגר עובר ל-`project-files/STATUS-archive.md` באותו PR
7. **tag**: `stable-YYYY-MM-DD`
8. **Push + PR**

## לפני שכותבים קוד: הסולם (31/10/2026, מ-Ponytail)
מיכאל בשאלון: "בצע: לקרוא ולקחת רק כללים (מומלץ)" (DECISIONS 31/10/2026). קודם מבינים את הבעיה וקוראים את הקוד שהשינוי נוגע בו, ואז עוצרים בשלב הראשון שעונה:
1. צריך את זה בכלל? 2. כבר קיים במאגר? (עזר ב-`tfugen-ref`, פונקציה ב-`routine-db.js`, `_shared.js`) 3. הדפדפן או Cloudflare עושים את זה לבד (למשל `<input type="date">`, `crypto.subtle`)? 4. שורה אחת? 5. רק אז: המינימום שעובד, ובדיקה אחת אם יש בו תנאי, לולאה, פענוח, כסף או אבטחה.
- **לפני העריכה: כל מקום שהשינוי צריך להגיע אליו** (מי קורא לפונקציה, בדיקות, הוראות סוכנים שמזכירות אותה). באג: `grep` לכל הקוראים ותיקון אחד בקוד המשותף, לא בכל קורא.
- **בלי שכבות "לעתיד"**: בלי עטיפה, אפשרות או פרמטר שאף אחד לא ביקש.
- **שינוי ממוקד (07/11/2026, מ-Karpathy; מיכאל בשאלון: "בצע: רק שינוי ממוקד (מומלץ)")**: כל שורה ב-diff נובעת מהבקשה. לא "משפרים" קוד, הערות או עיצוב שליד, ולא משכתבים מה שעובד. כותבים בסגנון הקיים של הקובץ. קוד מת שלא שלנו: מזכירים ב-PR, לא מוחקים. מוחקים רק מה שהשינוי שלנו ייתר (פונקציה, משתנה, import).
- **קיצור מכוון נרשם בקוד**: הערה `// shortcut: <המגבלה>, <מתי לשדרג>`, כדי שהרטרו ימצא אותו.
- **לא חותכים לעולם**: בדיקת קלט מבחוץ (דפדפן, וואטסאפ, מייל, קובץ), טיפול בשגיאה שמונע אובדן נתונים, אבטחה ונגישות.
- **ב-PR: מה לא נבדק.** שורה `מה לא נבדק:` בתיאור (נאכף ב-`lessons-gate.py` לכל שינוי ב-`functions/`) על מה שדולג או לא נבדק ועל סיכון שמיכאל צריך לדעת (מעבר ל-`רטרו:`).
- **ב-PR: העוזר למד (כלל סנכרון, 06/11/2026).** החלטה חדשה או שינוי ב-`functions/` = לעדכן באותו PR את מה שהעוזר קורא (`project-files/domains/rules/<ענף>.md`, מילים ב-`domains/index.json` ואז `tools/domains-build.py`, `wa-topics/`, `routine-wa-core.md`), או שורה `עוזר: <למה לא>`. נאכף ב-`lessons-gate.py`.
- **ב-PR של תיקון: `אחים:`** (02/11/2026, מיכאל בשאלון; נאכף ב-`lessons-gate.py` לכל כותרת Fix/תיקון): ה-`grep` של הדפוס שתוקן, וכל מקום דומה שנמצא, "תוקן" או "נשאר בכוונה" ולמה.
- **ב-PR של תיקון שנוגע בקוד: `שבירה:`** (03/11/2026, מיכאל בשאלון: "בצע: חובה בכל תיקון"; לקח 141; נאכף ב-`lessons-gate.py` `BREAK`): מסירים את התיקון בכוונה, מריצים את הבדיקה, רואים שהיא נכשלת, מחזירים, וכותבים `שבירה: <מה הוסר, איזו בדיקה נכשלה וכמה>`.
- **שינוי ברגקס או במסנן טקסט: `זוגות:`** (02/11/2026, מיכאל בשאלון; נאכף כשה-diff ב-`functions/` או `index.html` משנה רגקס): שם הבדיקה שמריצה אותו על 3 שורות אמיתיות שצריכות להתאים ו-3 שלא. **השער נדלק גם כש-regex רק נמחק או הוחלף בפונקציה קיימת** (15/11/2026: שלוש בקשות נדחו בפעם הראשונה באותו יום, כולל החלפת `/^(\d{4}...)/` ב-`hazProbeCount`), ולכן לכתוב את השורה מראש בכל PR שנוגע בשורה עם `/.../` ב-`functions/`. בלי regex חדש: `זוגות: אין regex חדש; <מה נבדק בפועל, 3 שכן ו-3 שלא>`. הסדר שהשער בודק בתיאור של PR שמשנה את `functions/`: `זוגות:`, `מה לא נבדק:`, `הפרכה:`, `סקירה:`, `עוזר:`, `רטרו:` (ואם הוא מתאר טעות: לקח או `בלי לקח: <למה>`), `skill:` (רק skill שבאמת השתנה ב-PR, אחרת `אין`). **עריכת תיאור או push לא מריצים את הבדיקות כש-PR בהתנגשות עם main** (09/12/2026, PR 3372: עריכה ראשונה הריצה, ואחרי ש-main זז השנייה, השלישית וה-push לא; `mergeable_state` היה `dirty`, ו-GitHub לא מריץ `pull_request` על PR בלי merge ref): לבדוק מקומית לפני העריכה (`git diff --name-only $(git merge-base origin/main HEAD) HEAD | PR_TITLE=... PR_BODY="$(cat body.md)" BASE=... python3 .github/scripts/lessons-gate.py`), ואם אין ריצה חדשה תוך דקה: `gh api repos/<repo>/pulls/<n> --jq .mergeable_state`; `dirty` = למזג את `origin/main` לענף ולפתור; לא הרצה חוזרת (היא רצה על התיאור הישן).

## Common Patterns

### הוספת View חדש
```js
VIEW_CONFIG['new_view'] = {
  table: 'table_name',
  title: '\u05db\u05d5\u05ea\u05e8\u05ea',  // 'כותרת'
  columns: [...],
  // ...
};
```

### קריאה ל-Supabase
```js
fetch(SBU+'/rest/v1/TABLE?select=*&limit=500',{  // _SB/_SK = כינויים של SBU/SBK
  headers:{apikey:SBK, Authorization:'Bearer '+SBK}
})
.then(r=>r.json())
```

### קריאה ל-Claude API
```js
fetch('/api/claude', {
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body: JSON.stringify({prompt: '...', model:'gemini'})  // נופל ל-Llama לבד; בפועל gemini או @cf/meta/llama-*
})
```

### שאלה עם כפתורים למיכאל מזרימה שאינה העוזר (16/11/2026, `functions/_ctrok.js` `ctrSay`)
- השליחה דרך `sendToOwner` עם `kind` שמופיע ב-`OWNER_KINDS` (`_wa.js`), ושורה ב-`KNOWN_SITES` של `weekend-owner-test.mjs`. בלי זה הבדיקה אדומה.
- הלחיצה מוצאת את הבקשה רק אם נרשמה שורת `assistant` ב-`notifications_log` עם `payload.ref` ו-`wamid` (`sendToOwner` לבד רושם `wa_out` בלי ref), ובנוסף `noteLastOut` עם אותו ref.
- ref לכל בקשה (`<kind>:<id>`) ומצב הבקשה בשורה שלה, לא מפתח `askPending` יחיד, כשכמה בקשות יכולות לחכות יחד. תשובה להודעה אחרת לא נופלת להודעה האחרונה (כמו `delRefOf`).
- חלון סגור = תבנית בלי כפתורים: להוסיף לטקסט "לענות על ההודעה הזו: בצע או לא".
- טיוטת מייל מהשרת: `mail_draft` דרך `routineDb` פנימי עם `agent` שאינו `routine-wa-assistant` (השערים של העוזר לא חלים), ובלי המילים של `ATTACH_SAID_RE` בגוף.

### כתיבה קטנה במסד מהעוזר (11/12/2026, `ctr_add`, `nm_add`, `ppe_add`, `tr_add`, `task_edit` ב-`routine-db.js`)
- **שער "בצע" שמצטט הודעה וצורך אותה:** `approved` = ההודעה של מיכאל בדיוק, השרת מוצא אותה ב-`owner_in` (`smallApproval`: לא קולית, לא מועברת, לא קובץ, לא "לא, בצע"), וצורך אותה פעם אחת (`small_ok_used`, `stateCas`) ממש לפני הכתיבה, אחרי כל הבדיקות. בדיקת "יש בצע בשעתיים האחרונות" לבדה (כמו ב-`mail_draft`) פותחת כל כתיבה: סוכן הסקירה הוכיח שבצע אחד כתב שלוש שורות. כתיבה חדשה של העוזר במסד: אותו דפוס, ואל תוסיף ל-`equip_add` או ל-`docs_add` בלי החלטה נפרדת.
- **שער "בצע" לפעולה שאינה שורה במסד (25/12/2026, `ctr_remind`, `works_mail_now`; לקח 413):** אותו שער (`smallApprovedErr`, `smallOwnerOk`, `smallOwnerUse`) חל על כל קורא, בלי תנאי על `body.agent` (השם הוא מה שהקורא כותב). פעולה ששולחת מייל קבוע: הניצול נמסר לפונקציה השולחת (`deps.gate` ב-`worksMailNow`) ורץ אחרי הבדיקות שלה, והיא חריג שנבדק בנפרד בבדיקת לקח 169 (`FIXED_MAIL`); לעדכן גם את `MAIL_KNOWN` ו-`MAIL_OPS` ב-`allowed-card-test.mjs`. שאלה ששייכת לפעולה אחת (ref כמו `standing:`): להוסיף את התחילית ל-`SMALL_REF_OWNED`, והפעולה מעבירה אותה כארגומנט רביעי ל-`smallOwnerOk`. בבדיקה: כתובת מייל לדוגמה נבנית עם `String.fromCharCode(64)` (hook הפרטיות חוסם פקודה עם כתובת מלאה). **אחרי סקירת האבטחה:** פעולה ששולחת לאנשים או משנה מתג לא נשענת על "בצע" כללי: השרת שולח את השאלה בעצמו (`*_ask`, ref משלה ב-`SMALL_REF_OWNED`) והשער מקבל רק "בצע" על ההודעה הזו (`need` ב-`smallOwnerOk`). קישור חתום שמבצע פעולה לא חוזר לסוכן (`hideLinks` על כל תשובה, לא לפי פעולה). כשל אחרי שהשליחה נמסרה ל-Outlook שאינו 4xx = "ייתכן שיצא", לא משחררים את התביעה. **סבב שני:** ref ששמור לשרת נחסם גם ב-`wa_me` מאותה רשימה (אחרת הסוכן שולח שאלה משלו עם ה-ref); לשאלה יש תוקף (שעתיים, והאחרונה מסוגה); "בצע" מוקלד בלי ctx לא נחשב; טקסט שנמסר לסוכן לא דרך `routine-db` (`fireText`, `chatFireText`) עובר אותה הסתרה; ביטוי רגולרי על תשובה שלמה נבדק בזמן על 1MB; נעילה אחרי "ייתכן שיצא" צריכה דרך שחרור באישור מיכאל.
- **שם הטבלה מהבקשה (25/12/2026, לקח 401):** שער לפי טבלה (`expiry_set` ל-`tr`) קורא את הרשימה דרך פונקציה שבודקת מחרוזת ו-`hasOwnProperty` (`expiryTable`), לא `LIST[body.table]`: מערך (`["tr"]`) מוצא את ההגדרה ועוקף את ההשוואה לשם. בבדיקת השער ה-mock של `owner_in` מסנן לפי `ts=gte` ו-`channel=in` כמו המסד, אחרת "בצע ישן" ו"ערוץ אחר" לא נבדקים באמת.
- ב-Claude Log נרשמות גם כתיבות מסד בלבד (`LOG_OPS`, וב-`claude-log-test.mjs` הרשימה `DB_ONLY` פטורה מזיהוי כתיבת Graph). **פעולה חדשה במטפל הזה (25/12/2026, לקח 405; `drl_add`, `wst_add`, `env_add`):** באותו קומיט ל-`LOG_OPS`, `SMALL_DB_OPS`, `ANSWER_OPS`, `LOG_FIX_OP` ול-`DB_ONLY`, ושם הפעולה מילולית בתנאי (`body.op === '<op>'`, הבדיקה מחפשת את המחרוזת). תקרה יומית: מבט בלי כתיבה לפני צריכת ה"בצע", והמונה עולה אחריה ב-`stateCas` עם בדיקת התקרה שוב; מונה שלא נשמר = לא כותבים. `SMALL_BAD` דוחה גם סימן וריאציה של אימוג'י (U+FE0F).
- **פעולה קטנה שמעדכנת שורה קיימת (25/12/2026, `leg_eval`):** בלוק משלה `if (body.op === '<op>') {` **אחרי** הבלוק של `task_edit`, לא לפניו: הקטע שבין ההערה של חמש הפעולות ל-`task_edit` נבדק כ"POST אחד, בלי PATCH" (`routine-db-test.mjs`), וקוד שנכנס לשם מפיל בדיקה של פעולה אחרת. ה-PATCH עם `asRead` על כל שדה שנכתב; קריאת השורה שנכשלה (לא 200, או לא מערך) עונה `read <status>` ולא "אין שורה"; כשלטבלה אין עמודת הערות, הערכים הקודמים חוזרים בתשובה (`was`) ונכתבים ל-Claude Log ב-`answerRow` (קישור נכתב כנתיב, לא ככתובת); "אותו ערך" = `changed:false` לפני ניצול ה"בצע", ובלי שורה ביומן. התקרה היומית המשותפת: `regCapLook` לפני הניצול ו-`regCapTake` אחריו. ולעדכן את מניין ה-PATCH לפי פעולה (`patches.length`, `own`) באותה בדיקה. בבדיקה ישירה של פונקציית הבדיקה: שדה שלא נשלח = להשמיט או `null`, כי `undefined` מפורש נדחה כ"fields are text". **מהסקירה (25/12/2026):** ערך שכבר על השורה מתקבל כתחליף לקלט רק אם המצב הקודם של השורה מצדיק אותו (ראיה של "אינו מציית" אינה ראיה ל"מציית"), והתשובה אומרת שהוא נשאר ולא נבדק; בדיקת קובץ מבחוץ מבדילה 404 ("אין") מכל כשל אחר ("לא נבדק", האישור לא נוצל); `fetch` של הכתיבה עם `.catch`, וכשהוא נפל קוראים את השורה שוב לפני שעונים; ולתקרה יומית בדיקת מרוץ (מקום אחד, כמה אישורים שונים, השהיה בין המבט ללקיחה), כי בדיקות טוריות לא תופסות מחיקה של הבדיקה החוזרת.
- **כלי Write/Edit/heredoc מפענחים רצפי `\u` בקלט** (גם בקבצי python ל-patch, ב-11/12/2026 פעמיים): בסקריפט לכתיבת קוד עם `\u` להשתמש בסימון ביניים (`@@u`) שמומר ל-`chr(92)+'u'` בזמן ההרצה, ובבדיקה ליצור תווים נסתרים עם `String.fromCharCode`.

### מילוי טופס Word מבוקר עם חתימות (16/11/2026, `functions/_ctrform.js`)
- חתימה = תמונה בתוך התא (`sigRun`, חלק `word/media/*.png` חדש ב-`writeZip` עם `bytes`), לא חיפוש מיקום ב-PDF: Word מסדר אותה בעצמו. הפסקה שמקבלת תמונה: `lineRule="atLeast"` (`growLine`, לקח 312).
- תאריך בתוך טופס Word בעברית: DD/MM/YYYY כמו בכל מקום (16/12/2026), כל תאריך בתוך `ltrDay` (תחום שמאל-לימין `\u202a...\u202c`); ב-16/11/2026 Word הפך `17/11/2026 עד 19/11/2026` ל-`2026/11/17` ולכן היו נקודות, ו-LibreOffice לא הראה את ההיפוך. הבדיקה השבועית `_formprobe` קוראת את ה-PDF של Microsoft ומתריעה על היפוך. טבלה שעלולה לעבור עמוד: `w:tblHeader` על שורת הכותרת (`repeatHead`); כותרת סעיף ממוספרת: `keepHeads`.
- לפני העלאה: רינדור מקומי `soffice --headless --convert-to pdf` ו-`pdftoppm`, ולהסתכל. תבנית אמיתית: `bash tools/od-get.sh '<נתיב>' <קובץ>` (קריאה בלבד).
- `Write` כותב `\uXXXX` כתווים גולמיים: אחרי כל `Write` של קובץ שרת, `python3 tools/esc-hebrew.py`, ותו מיוחד (`￾`) שאינו עברית לבדוק ב-`grep -cP "[^\x00-\x7F]"`. **`esc-hebrew.py` ממיר רק עברית**: מקף ארוך (`\u2013`, `\u2014`) ותווי כיוון (`\u200e`-`\u202e`) במחלקת regex נשארים גולמיים אחרי ה-`Write`; להחזיר אותם ל-`\uXXXX` ביד ולבדוק שוב ב-`grep -nP "[^\x00-\x7F]"` (14/12/2026, `_open.js`).
- דף לאדם מבחוץ: בדיקת Playwright בגודל טלפון (`devices['iPhone 13']`), עם גלילה אל הקנבס (scroll into view) לפני ציור על קנבס (בלי זה העכבר מצייר מחוץ למסך ונראה כמו באג בדף).

### בדיקה לקוד שכותב ל-`server_state` (21/11/2026, מיכאל בשאלון: "בצע: הדמיית מסד משותפת לבדיקות")
- ההדמיה: `tests/harness/lib/state-mock.mjs` (`stateMock()`; `stateMock(() => state)` כשהבדיקה מחליפה את המפה בעצמה). עונה כמו PostgREST: `key=eq`/`key=in`, `merge-duplicates`/`ignore-duplicates`, ו-`PATCH` מותנה ב-`updated_at` (כך `stateCas` עובד מולה). לא לכתוב העתק בקובץ הבדיקה.
- כותב שני בין הקריאה לכתיבה: `db.casRead[key] = (d) => d.set(key, ...)`. כל מעבר ל-`stateCas` מקבל בדיקה כזו, ושבירה מכוונת (קריאה ואז כתיבה שלמה) שמפילה אותה.
- דוגמה שעובדת: `state-mock-test.mjs`, `wa-morning-test.mjs`. בדיקות ישנות עם העתק משלהן (push, guess-lock, hazard-file, hazard-report) עוברות להדמיה כשנוגעים בהן.

## Verification Checklist (לפני PR)
- [ ] `git diff` - שינויים קטנים וממוקדים בלבד
- [ ] אין עברית raw ב-strings של JS
- [ ] תאריכים ריקים = null
- [ ] אין console.error ב-DevTools
- [ ] STATUS.md עודכן
- [ ] tag נוצר

- [ ] קובץ `project-files/routine-*.md` חדש: לרשום ב-`wa-worker-map-test.py` וב-`ACCOUNT-INVENTORY.md` ולהריץ את שתי הבדיקות לפני הדחיפה (לקח 186). עריכת קובץ ב-`functions/` עם עברית: להריץ `rule1-hebrew-test.js` (לקח 185).
- [ ] קובץ ב-`functions/` שנערך בסקריפט: לאמת בהרצת הבדיקה שלו (`bash tests/harness/run.sh <שם>`), לא ב-`node --check`. ב-03/10/2026 `node --check` עבר על `talk.js` עם שגיאת תחביר (מודול ESM בקובץ `.js`), ורק `talk-test.mjs` תפס אותה.
- [ ] העלאה ל-Storage עם `x-upsert: false` כדי לזהות כפילות: שם קיים חוזר כ-409, ובגרסאות ישנות של Supabase כ-400 עם `"statusCode":"409"` / `Duplicate` בגוף. לבדוק את שניהם (`isDuplicate` ב-`talk.js`), וקובץ שנשאר בלי שורה (insert שנכשל) לדרוס פעם אחת עם `x-upsert: true`, אחרת העובד נתקע על "כבר חתמת" בלי חתימה (03/10/2026).
- [ ] דיבאג של בדיקת `.mjs`: `_build` נמחק בסוף `run.sh`, ו-`run.sh <שם>` מציג רק שורות `✗`. להדפיס ערך ביניים עם `console.log('  ✗ DBG ' + ...)` ולהסיר. בדיקה שמחפשת פרמטר ב-HTML (`t=1`): לחפש עם `&amp;` לפניו; `/t=1/` תפס `height=180` (05/10/2026).
- [ ] נתוני דמה בבדיקות כמו בשטח: תיאור NCR של משפט, הדרכה שפורסמה עם מדריך. ב-05/10/2026 שומר חדש (תיאור קצר מ-8 תווים, מדריך חובה לפרסום) שבר 5 בדיקות ישנות שהשתמשו ב"תיאור" / "שמן" ובהדרכה בלי מדריך; זה נמצא רק ב-`run.sh` המלא. שומר חדש: `grep` בבדיקות על הפונקציה, ולתקן את הנתונים, לא את הציפייה.
- [ ] טקסט שעובדים קוראים בשפה אחרת (`LANGS` ב-`talk.js`): כל מפתח בכל שפה, כולל הודעות שגיאה. נבדק ב-`talk-test.mjs` ("every language has every word").

## במחשב של מיכאל (Windows, 05/10/2026)
- `python3` שם הוא ה-stub של Microsoft Store (מדפיס "Python", exit 49), ו-Claude Code מתייחס ל-exit שאינו 0 או 2 כשגיאה שלא חוסמת. כלומר **כל hook של ה-repo כבוי בשקט** עד שיש `python3` אמיתי ב-PATH (`python3 --version` מחזיר מספר גרסה). **תוקן 05/10/2026** (מיכאל אישר): `python.exe` הועתק ל-`python3.exe` בתיקיית Python 3.12, שקודמת ל-stub ב-PATH. בדיקה מהירה בתחילת שיחה במחשב: `python3 --version`; אם חזר ה-stub (התקנה מחדש של Python), להעתיק שוב.
- אין `node` ואין `jq`: ב-`tests/harness/` רצות רק בדיקות ה-Python; `ci-wait-test.py` צריך `jq` (ה-`gh` המזויף שלו קורא לו). ה-JS רץ ב-CI. `run.sh` מלא במחשב: `PYTHONUTF8=1 PYTHONIOENCODING=utf-8 bash tests/harness/run.sh`, אחרת כ-15 בדיקות Python שמדפיסות ✓ נופלות על cp1255 (07/10/2026); הסינון לבדיקות Python: `grep -E "^\S+-test\.py " | grep -v " 0 failed"`.
- `gh` מחובר מ-07/10/2026 (`mishaf1988-lgtm`, keyring), כולל ל-michael-skills הפרטי: `bash .claude/hooks/ci-wait.sh main mishaf1988-lgtm/michael-skills` עבד חי. `merge-gate.py` קורא רק `GITHUB_TOKEN`/`GH_TOKEN` מהסביבה, לא את ה-keyring. `git push` עובד דרך Git Credential Manager. נתיב Windows ב-`git show origin/main:<path>` צריך `MSYS_NO_PATHCONV=1`.

## Anti-patterns (אל תעשה)
- **להגדיל מספר קבצים או קריאות בבקשה אחת בשרת בלי לספור קריאות** (16/11/2026, אישור גובה לכל עובד: 45 קבצים, וסקירת האבטחה תפסה): בחשבון החינמי של Cloudflare ריצה עוצרת ב-50 קריאות (`fetch`, כל `putFile` וקריאה ל-Graph). לספור את הקריאות הקבועות של המסלול ועוד אחת לכל פריט, ולהשאיר עד כ-45 (`subBudget` ב-`hazard-file.js`, `CTR_MAX_FILES` ב-`ctr-link.js`).
- **צבע hex בתוך הגדרת CSS** (12/10/2026, עיצוב מחדש שלב 1): `color:`, `background:`, `border:` וכו' רק דרך `var(--c-*)` מה-`:root`. בתוך מחרוזת JS עם גיבוי: `var(--c-red-650,#cc1f1f)`, כי חלון הדפסה לא רואה את `:root`. canvas, `fillStyle` ו-html2canvas `backgroundColor` לא מקבלים משתנה. נאכף: `color-tokens-test.py`.
- **לשנות `workers/*.js` ולחשוב שזה עלה** (12/10/2026): `tapugan-backup-cron` לא נפרס מ-`main`; מיכאל מדביק ומפרסם בלוח הבקרה של Cloudflare. שינוי שם = צעד ידני שלו, ולכן שווה רק כשהערך מצדיק אותו. רק `functions/` ו-`index.html` עולים לבד.
- **מקום חדש בשרת ששולח מייל או מוחק ב-OneDrive, בלי `graph-writes-test.py`** (14/10/2026, #1502: מייל הסטטוס הוסיף `sendMailTo` שני ב-`hazard-report.js`, ו-CI נפל על זה). כל קריאה חדשה ל-`sendMail`/`sendMailTo` או מחיקה ב-Graph תחת `functions/` מעלה את המספר ב-`APPROVED_SEND`/`APPROVED_DELETE` באותו PR, עם התאריך והאישור של מיכאל בהערה. בלי אישור שלו על השליחה: לא מוסיפים. נאכף: `push-gate.py` מריץ את הבדיקה לפני כל push כשקובץ ב-`functions/` השתנה.
- **עוד לוח חתימה באצבע שנכתב מאפס** (14/10/2026, מיכאל: "בצע את שתי ההצעות"): יש שלושה היום, ושלושתם חוזרים על אותו קוד (`fit`, `pt`, pointerdown/move/up, `touch-action:none`): דף העובד `sigScript` ודף המדריך `trScript` ב-`talk.js`, וחתימת המדריך בטופס ההדרכה `_tbtSigInit` ב-`index.html`. לוח חדש בדף שרת משתמש בתבנית של `sigScript`; באפליקציה: להכליל את `_tbtSigInit` לפונקציה שמקבלת id (ולא להעתיק אותה), ולהעלות דרך `_fileUpload` עם קידומת `sig-<id>-<מי>`. התמונה מהאפליקציה נשמרת כ-JPEG (`_fileUpload` דוחס), ולכן מי שמציג אותה מזהה את הסוג מהבייטים (`storageB64` ב-`talk.js`), לא מניח PNG.
- **סגירה של הדרכה שנתית או איכות = `closed_at`, טופס מתויק = `form_at`** (14/10/2026): עד אותו יום "סגור חתימות" רק העלה `link_v`; מאז op `close`/`reopen` כותב `closed_at`, ו-`isClosed` ב-`talk.js` חוסם דף, חתימה, הקראה וקישור. בדיקה חדשה של "פתוחה" בצד שרת עוברת דרך `isClosed`, לא דרך `link_v` או `s`. מצב "גמור" (יש ראיה) הוא `toolbox_talks.form_at` (נכתב אחרי תיוק 08.01). התראה או דוח על "הדרכות פתוחות" נשען עליו, לא על `link_v` ולא על `s`. כפתור שמוסיפים לחלון שהשרת כתב (תצוגה מקדימה) נוסף בצד האפליקציה עם `@media print` שמסתיר אותו, כדי לא לשנות את ה-HTML שמתויק כ-PDF (`_tbtPvPrint`).
- **סוג הדרכה חדש = לעבור על כל מי שקורא את `toolbox_talks`** (14/10/2026): שנתית ואיכות נוספו בלי מחלקה, ו-`latestTalk` במייל השבועי, שסינן רק קליטה, היה בוחר אותן כ"הדרכה השבועית". מסננים לפי רשימה (`PERM_KINDS` / `TYPED_KINDS` מ-`talk.js`), לא לפי `kind !== 'induction'`, ו-`grep -rn "toolbox_talks" functions/` לפני שמוסיפים סוג.
- **מייל למנהלי מחלקות = `readRecipients(token)` מ-`hazard-report.js`** (14/10/2026): גיליון "נמענים" בחוברת הסיורים הוא המקור היחיד לכתובות המנהלים (חלק 1 אל, חלק 3 עותק). לא לבנות רשימה שנייה. מחלקת עובד (`emp.dep`) עוברת דרך `TBT_DEPTS` ואז `TBT_REPORT` (ב-`talk.js`) למחלקת הדוח. קובץ ב-`functions/api` שמייבא קובץ אח חדש: להוסיף את כלל ה-`sed` שלו בשורה 50 של `tests/harness/run.sh`, אחרת הבדיקות לא נבנות.
- **`sbSync` שולח בתור, לא הכל בבת אחת** (15/10/2026): עד `_SB_POOL` בקשות, `_SB_FIRST` קודם. בדיקה שמחליפה את `sbGet` ב-stub צריכה להשאיר אותו עד שהתור נגמר (המתנה קצרה), אחרת הטבלאות המאוחרות הולכות ל-`sbGet` האמיתי ונראות "לא נשאלו". טבלה חדשה שמסך הבית צריך: להוסיף ל-`_SB_FIRST`.
- **סקריפט מ-CDN בלי `integrity` או בלי גרסה מדויקת** (13/10/2026, BACKLOG 13.13): כל `src` ל-jsdelivr/cdnjs/unpkg מקבל גרסה מלאה (`@4.2.4`, לא `@4`), `integrity='sha384-...'` ו-`crossOrigin='anonymous'` צמודים ל-`src`. ה-hash: `curl -sSfL <url> | openssl dgst -sha384 -binary | openssl base64 -A`. בדיקה שמחליפה את הקובץ בתחליף (`r.fulfill` ל-supabase-js) חייבת להוריד את ה-`integrity` מהתגית, אחרת הדפדפן חוסם את התחליף. חריגים: Turnstile (Cloudflare מעדכן את הקובץ במקום) ו-worker של pdf.js. נאכף: `sri-test.py` (בודק גם מול הקובץ האמיתי כשיש רשת).
- **מספר נייד או כתובת מייל של אדם בקובץ md** (13/10/2026, BACKLOG 13.17): ה-repo ציבורי. לכתוב של מי ("הנייד של מיכאל", "חדווה ממחלקת הרכש") או את הדומיין, את הערך המלא רק במקום שמשתמש בו. תיבת תפקיד חדשה שמותר לכתוב: להוסיף ל-`ALLOWED`. נאכף: `pii-md-test.py`.
- ❌ הוספת build step / webpack / vite
- ❌ framework חדש (React/Vue/etc)
- ❌ עברית raw ב-`index.html` JS strings
- ❌ יצירת קובץ HTML נוסף - הכל ב-`index.html`
- ❌ שליחת `''` לעמודת date
- ❌ duplicate code - השתמש ב-askDel/showView הקיימים

## הלקחים של התחום: `references/lessons.md`

הלקחים של תחום הפיתוח (כ-5,400 מילים) עברו לקובץ נפרד ב-27/10/2026 (מיכאל בשאלון: "בצע: לפצל את שני הגדולים"; המדריך של Anthropic לבניית skills). אותו מבנה ומספור כמו ב-`tfugen-lessons`, ו-`lessons-format-test.py` ו-`lessons-gate.py` קוראים גם אותו. **לפני שינוי באזור:** `grep -n -i "<מילת מפתח>" .claude/skills/tfugen-dev/references/lessons.md`. לקח חדש בתחום הפיתוח נכתב שם, לא כאן.

## המתנות בבדיקות playwright (21/11/2026, `forms-review-test.js`)
- לא `waitForTimeout` אחרי פעולה: מחכים למצב. אחרי `page.goBack()`: מונה `popstate` בשלב ה-capture (`addEventListener('popstate', fn, true)`, כי המאזין של האפליקציה עוצר את האירוע) ו-`_mhSkip === 0`.
- סימן ההמתנה חייב להיות משהו שלא נכון לפני הפעולה: "הטקסט החדש מופיע" התקיים מוקדם מדי, "הטקסט הישן נעלם" לא.
- כדי לכפות מצב ביניים לא משתמשים בטיימר שני: עוטפים את הקריאה של האפליקציה עצמה (`history.back = function(){ delete history.back; history.back(); ... }`).
- בדיקת יציבות לפני מיזוג: עותק זמני של הבדיקה עם `Emulation.setCPUThrottlingRate` 12 (`ctx.newCDPSession(page)`), כמה הרצות במקביל, גם על הגרסה הישנה להשוואה.

## פעולה, טבלה או חיבור חדש = שורה בבלוק של המטריצה (25/12/2026, `integration-matrix-test.py`)
- כל `body.op === '<op>'` חדש ב-`routine-db.js` נרשם בבלוק ה-JSON שב-`project-files/integration-matrix-2026-12.md`: ב-`ops` של המודול שלו, או ב-`other_ops`. כך גם טבלה חדשה ב-`TABLES`, `EXPIRY_TABLES` או `TASK_SOURCES`, וקריאה חדשה לטבלה ב-`wa-morning.js`, ב-`weekly-digest.js` או בקובצי המצגת.
- `python3 tests/harness/integration-matrix-test.py` אומר מה שונה; `--derive` מדפיס מה הקוד אומר עכשיו. קריאה דרך פונקציה מקובץ אחר: `"via:<שם הפונקציה>"`.
- חיבור של מודול (לא פעולה כללית): לעדכן גם את התא בטבלה שבאותו מסמך, ואם הטבלה חדשה גם `DB_LABELS` או `DB_EXTRA` ב-`build-map.py`.

## מפתח חדש ב-server_state (21/11/2026, `state-keys-test.py`)
- כל מפתח שקוד השרת כותב חייב להיות ב-`STATE_READ` (`routine-db.js`, הסוכנים קוראים אותו ב-`state_get`) או ב-`STATE_PRIVATE` בראש `tests/harness/state-keys-test.py`. מפתח שאינו באף אחת מכשיל את הבדיקה: ההחלטה "האם העוזר צריך לקרוא אותו" נעשית כשכותבים אותו, לא כשמגלים שחסר (`inv_month`, 15/11/2026).
- מפתח שנבנה בזמן ריצה (`name + '_lock'`, משתנה): להצהיר ב-`DYNAMIC` באותה בדיקה מה הוא יכול להיות.
- לראות מה הסורק מוצא: `python3 tests/harness/state-keys-test.py --list` (R קריא, P פרטי, ? לא מסווג).

## קובץ בדיקה או נכס מהמפעל (25/12/2026, המאגר ציבורי)
- מסמך, תמונה או סרטון מהמפעל לא נכנסים למאגר, גם לא ל-`tests/fixtures/`. בונים קובץ דמה באותו מבנה שהבדיקה צריכה (נוהל: לוגו בכותרת ובלי מספר טופס; הרשאה: אותן תוויות, לוגו של מציין מקום, בלי שמות).
- **ערך בנתוני בדיקה (25/12/2026):** כתובת מייל, ת"ז, ח.פ. או טלפון בקובץ ב-`tests/` הם תמיד בדויים: `worker1@<הדומיין>`, `example.co.il`, טלפון של אפסים (קידומת ואחריה שבעה אפסים), ת"ז `011111119` (ספרת ביקורת תקינה, מתחילה ב-0) ו-`011111120` (לא תקינה), ח.פ. `519999999`. `pii-tests-test.py` נכשל על חזרה של ערך שהוחלף (רשימת hash). ערך שהקוד עצמו מחזיק (החתימה ב-`SITE`) נבדק מול `SITE`, לא מוקלד שוב.
- לפני `git add` של docx, pptx, תמונה או וידאו: לפתוח את הקובץ ולבדוק גם את הלוגו, הכותרת התחתונה, `docProps/` (מחבר, חברה) ומעקב שינויים.
- תמונה כללית למצגת: `project-files/decks/img/placeholder.py`. קובץ שהבונה צריך ואיננו במאגר: הבונה בודק `existsSync` ובונה מציין מקום (`project-files/training-deck/build2.js`).

## שורה חדשה ארוכה ב-`index.html` (28/11/2026, `code-size-ratchet-test.py`)
תוספת למחרוזת בתוך שורה קיימת (למשל משפט לפרומפט של AI בתווי `\uXXXX`) יכולה להעביר שורה מעל 500 תווים, והמגבלה סופרת כמה שורות כאלה יש (תקרה 380). לפני דחיפה: `python3 tests/harness/code-size-ratchet-test.py`. עבר את התקרה: לפצל את המחרוזת לשורות עם `'+` בסוף ובתחילת השורה הבאה, בנקודת `\uXXXX` שלמה (PR 3200 נכשל ב-CI על זה).

## בדיקת היצוא חוסמת push בגלל PIL (01/12/2026, `export-platform-test.py`)
`push-gate` נכשל עם `cannot import name '_imaging' from 'PIL'` ואחריו `FileNotFoundError .../CLAUDE.md`: ספריית התמונות של המערכת בקונטיינר שבורה, לא הקוד. `python3 -m pip install -q --ignore-installed pillow` (דווקא `python3 -m pip`: `pip` לבד מתקין לגרסת python אחרת), ואז שוב הבדיקה.

## עריכת הדף /chat (11/12/2026, ישיבת הסוכנים)
- הדף הוא מחרוזת JSON אחת בשורה 8 של `functions/chat.js` (`CHAT_PAGE`). לערוך בסקריפט python: `json.loads` של השורה, `replace` עם `assert count==1`, ו-`json.dumps(v, ensure_ascii=True)`. הסבב הזה מחזיר בדיוק את השורה המקורית (נבדק), כך שה-diff קטן והעברית נשארת `\uXXXX`.
- בתוכן CSS אסור `פ` (ב-CSS זה לא escape): לכתוב עברית רגילה בתוך הסקריפט, וה-`json.dumps` מקודד אותה.
- `window.tapSay` (קול ההדרכה) סוגר את ה-AudioContext שהוא מקבל. רצף של כמה הקראות בלי לחיצה בין אחת לשנייה (iPhone מנגן רק מלחיצה): AudioContext אחד שנפתח בלחיצה, ועטיפה שה-`close` שלה לא עושה כלום (`mAc` בדף).
- בדיקה: מיקרופון מזויף ב-`addInitScript` (`getUserMedia` ו-`MediaRecorder` שמחזירים webm קטן), ו-`tapSay` מזויף שקורא ל-`onEnd` (`meet-test.mjs`).

## פקודה חדשה במילה אחת לעוזר בוואטסאפ (11/12/2026, "ישיבה")
תשובה קבועה בלי מודל = רשימה סגורה (`FAST_*` ב-`wa-hook.js`) שנבדקת ב-`fastRoute` אחרי `FAST_BRIEF`, ו-`else if` ב-`runFast` לפני ה-`else` של הסיכום. כשל בקריאה = תשובה חלקית ולא שתיקה. בדיקה ב-`wa-fast-test.mjs`: מילים שעוברות ומשפטים דומים שחייבים להגיע לעוזר. קישור עמוק ל-/chat: `#<לשונית>` ב-`start()` של `functions/chat.js`. ושורה ב-`decisions-map.tsv` + `tools/domains-build.py` אחרי כל החלטה, אחרת ה-push נחסם.

## עמודה שמיכאל ממלא בקובץ שהשרת מחליף כל לילה (25/12/2026, גיליון "לפי ספק" ב-`xlsx-gaps.js`)
קובץ שנבנה מחדש כל לילה מוחק כל מה שנכתב בו ביד. עמודה שאדם אמור למלא: לקרוא קודם את הקובץ שבמקום (`readSheetRows` מ-`_xlsxpatch.js`, לפי שם הגיליון) ולהחזיר את מה שנכתב, לפי מפתח יציב של השורה (לא מספר שורה: הוא ממיין ומסנן). קובץ שאין (404) או גיליון שאינו ברשימת `sheetNames` = אין מה לשמור; קובץ שקיים ואי אפשר להוריד **או לפתוח** (סיסמה, הורדה קטועה, 200 ריק, פריסה מעל התקרה `maxText`) = לא מחליפים באותו לילה, והסיבה נשמרת ב-state. **לא `catch` ריק סביב הקריאה** (לקח 403): רק "הגיליון לא ברשימה" הוא דילוג, כל שגיאה אחרת עוצרת את ההחלפה. ספר שנפתח ועדיין לא מחזיר את מה שנכתב, שלושה שומרים: גיליון שהריצה הקודמת כתבה (`years` ב-state) ואינו בספר = שונה שם; יש שורות ואין שורת כותרות בעמודות שהשרת כתב = עמודה זזה; והמונה `cats` היה מעל 0 ועכשיו 0. בכל אחד לא מחליפים, והמצב הקודם עובר הלאה ב-state גם בלילה שנכשל. בלי ספר בכלל (404) אין מה לאבד וכותבים. קוראים מ**שורה 1** ומזהים את שורת הכותרות לפי הטקסט שלה, כי מיון ב-Excel מזיז שורות; והסינון של גיליון עם שורת כותרת עליונה יושב על שורת שמות העמודות (`head: 2` ב-`buildXlsxBook`), לא על שורה 1. מה שנקרא חוזר כשורה קצרה אחת בלי סימן נוסחה בתחילתה (`budgetCat`), ו-`budget_get` לא מחזיר את העמודה (סוכן עדיין יכול לקרוא את הגיליון ב-`od-read`, כמו כל גיליון בתיקייה). בדיקה: סיבוב מלא על ספר שנבנה ב-`buildXlsxBook`, ספרים שבורים (לא zip, קטוע, ריק), וספירת הבקשות מחדש. ובדיקה עם שנים: לגזור אותן מהשעון של הריצה, אחרת היא נשברת בינואר.

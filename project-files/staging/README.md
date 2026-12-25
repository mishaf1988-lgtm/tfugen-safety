# סביבת הניסוי: מסד Supabase נפרד (16/10/2026)

מיכאל בשאלון 16/10/2026: "בצע: מסד ניסוי חינמי נפרד (מומלץ)".

- **הפרויקט:** `tfugen-staging`, מזהה `ldzbjbsumzqjyvtpiwqo`, eu-west-1, תוכנית Free, באותו ארגון של החי. נתוני דוגמה בלבד, אף פעם לא נתונים אמיתיים.
- **`schema.sql`:** המבנה של המסד החי בלי נתונים. נשלף מהחי ב-16/10/2026: טבלאות, אילוצים, אינדקסים, פונקציות, טריגרים, RLS ו-policies, שני מאגרי הקבצים והרשאות. **12 פונקציות שפונות לשרת** (`*_tick`, `*_notify`, `hazard_file_ping`, `trustee_reports_log`) הוחלפו בפונקציות ריקות, כדי שהניסוי לא ישלח מייל ולא יקרא לאפליקציה החיה. בלי `cron` ובלי `pgrst_watch`.
- **איך הוא נטען** (בלי להעתיק 136KB דרך השיחה): הקובץ ב-branch, `net.http_get` מהמסד של הניסוי ל-raw של GitHub, בדיקת MD5, ו-`public.tmp_staging_apply(id, md5)` מריץ אותו (`execute` עם `search_path = public, extensions`). הכל בטרנזקציה אחת: כישלון לא משאיר חצי סכמה.
- **אומת 16/10/2026 מול החי:** 56 טבלאות, 686 עמודות (MD5 של שם:סוג זהה), 395 policies (MD5 של כל הטקסט זהה), 35 טריגרים, 133 אינדקסים, RLS על 55 טבלאות, 2 buckets. פונקציות 34 מול 35: +`tmp_staging_apply`, בלי `tmp_cap_60_200` ו-`pgrst_watch`.
- **לרענן אחרי migration בחי:** להריץ שוב את השאילתה שבנתה את `schema.sql` (בהיסטוריה של PR זה), או את אותה migration גם על `ldzbjbsumzqjyvtpiwqo`. `mcpres.py` מוציא את הטקסט מתשובה של `execute_sql` שנשמרה לקובץ.

**הבא:** נתוני דוגמה ומשתמש ניסוי; גרסאות התצוגה של Cloudflare (`*.tapugan-safety.pages.dev`) עובדות מול הניסוי ולא מול החי; בדיקות Playwright מהענן מולן לפני כל מיזוג.

## האפליקציה (16/10/2026)
- `index.html`: `_STAGING` לפי ה-hostname. `<hash>.tapugan-safety.pages.dev` (גרסת תצוגה) = הניסוי, עם הכותרת "ניסוי - ". `tapugan-safety.pages.dev`, file:// ו-localhost = החי, כמו קודם. בדיקה: `tests/harness/staging-host-test.js` (גם כתובות מתחזות).
- פונקציות השרת בגרסת תצוגה עובדות לפי משתני ה-Preview ב-Cloudflare: `SUPABASE_URL` ו-`SUPABASE_SERVICE_ROLE_KEY`. ההגדרה בתור הכרום, C15. פונקציה שכתובת החי קבועה בה בלי `env` תקבל 401 עם המפתח של הניסוי, כלומר תיכשל ולא תכתוב לחי.
- **בדיקות בדפדפן מהענן:** חסימת המדינות (`_middleware.js`) קוראת את `ALLOWED_COUNTRIES`. ב-Preview בלבד הוא `IL,US` (C15), כי הענן של Claude יוצא מארה"ב (`loc=US`, 16/10/2026) ובגרסת תצוגה אין נתונים אמיתיים. זה הפתרון לפריט "בדיקות אתר מהענן" ב-STATUS, בלי לפתוח את האתר החי.

## נתוני דוגמה ומשתמש ניסוי (16/10/2026)
- `seed.sql`, הורץ ב-`tfugen-staging` בלבד. שמות מומצאים עם "(דוגמה)": 2 מיקומים, 2 עובדים, NCR, מפגע סיור, מסמך, ציוד, נאמן.
- משתמש `claude-test` (`claude-test@tfugen.local`), תפקיד אדמין. **אין סיסמה ידועה:** ריצת בדיקות מגדירה סיסמה חדשה ואקראית (`routine-db.sh` op `staging_pw` עם `pw`, מ-18/11/2026; משיחה רגילה אפשר גם `execute_sql` על `ldzbjbsumzqjyvtpiwqo`), ובסוף מחליפה אותה שוב (`staging_pw` בלי `pw`).
- **אומת 16/10/2026:** כניסה ב-`/auth/v1/token` עברה; האדמין קורא `ncr` ו-`emp`; בלי התחברות `ncr` מחזיר `[]` (RLS).

## הבדיקה מקצה לקצה: `tests/staging/e2e.js` (16/10/2026)
מי מריץ: Claude, מהענן, לפני מיזוג של שינוי במסך (מיכאל, 16/10/2026: "מי עושה את הבדיקות שם?").
1. `routine-db.sh` op `staging_pw` עם `pw` אקראי (או `execute_sql` על `ldzbjbsumzqjyvtpiwqo` משיחה רגילה): סיסמה אקראית חדשה ל-`claude-test@tfugen.local`.
2. `STAGING_PW=<הסיסמה> node tests/staging/e2e.js`. השרת המקומי מגיש את ה-repo, ו-Chromium מפנה את `e2e.tapugan-safety.pages.dev` אליו, כך שהדף בוחר את מסד הניסוי כמו גרסת תצוגה אמיתית. אין צורך ב-C15 ובחסימת המדינות: הדף מקומי, ורק Supabase של הניסוי מרוחק.
3. שוב סיסמה אקראית, ולמחוק את קובץ הסיסמה מהסקראץ'.
**הדפדפן בשעון ישראל (`timezoneId`, 17/10/2026):** טופס האירוע ממיר שעה לפי אזור הזמן של המכשיר, ובשעון UTC של הענן השעה נשמרה מוזזת; בדיקה חדשה בטופס עם שעה: אותו `timezoneId`. **17/10/2026: 13/13**, עם סעיף 4: הוספה, עדכון ומחיקה של שורת `docs` דרך `sbIns`/`sbUpd`/`sbDel`, נקראים בחזרה מהשרת, ותור השליחה ריק. שורות `e2e-` שנשארו מריצה קודמת נמחקות בתחילת הריצה. **ריצה ראשונה 16/10/2026: 9/9.** הדף בחר את הניסוי, הכניסה עברה, NCR, עובדים ומפגעי סיור מהניסוי הגיעו ל-`DB`, ואף בקשה לא הלכה לחי. בדיקה שמרחיבה את התסריט (טופס, שמירה, מחיקה) נכתבת באותו קובץ; כתיבה מותרת, זה מסד ניסוי.

## פונקציות השרת בגרסת תצוגה (16/10/2026, אחרי C15)
מיכאל לא מצא בטלפון את הבחירה Preview ב-Cloudflare, ולכן הוסיף שני משתנים חדשים לטבלה המשותפת: `STAGING_SUPABASE_URL` ו-`STAGING_SUPABASE_SERVICE_ROLE_KEY` (16/10/2026, "בוצע"). האתר החי לא קורא אותם.

`STAGING_SUPABASE_SECRET_KEY` (25/12/2026, רשות; עוד לא הוגדר): המפתח הסודי החדש (`sb_secret`) של מסד הניסוי. בגרסת תצוגה `SUPABASE_SECRET_KEY` של החי תמיד מרוקן, והמשתנה הזה, אם הוגדר, נכנס במקומו; בלעדיו גרסת התצוגה ממשיכה עם `STAGING_SUPABASE_SERVICE_ROLE_KEY`. יידרש בשלב 4 של המעבר למפתחות החדשים (STATUS).
- `functions/_middleware.js`, `previewEnv`: בכתובת `*.tapugan-safety.pages.dev` (ולא בכתובת החי עצמה) `env.SUPABASE_URL` ו-`SUPABASE_SERVICE_ROLE_KEY` מוחלפים בשל הניסוי, לפני שפונקציה כלשהי רצה. 13 סודות שיוצאים החוצה (`PREVIEW_STRIP`: WhatsApp, Resend, Vitre, OneDrive, GitHub, ROUTINE_KEY, TRUSTEE_NOTIFY_SECRET) מתרוקנים.
- גרסת תצוגה שאי אפשר להפוך לבטוחה (חסר משתנה, הכתובת היא של החי, או `env` שאי אפשר לשנות) עונה 503 על `/api/*`. היא לא מגיעה למסד החי.
- בגרסת תצוגה מוגדרת מותר גם US, כדי ש-Claude יוכל לבדוק אותה מהענן. כתובת החי לא משתנה.
- בדיקה: `tests/harness/preview-staging-test.mjs`, 15 בדיקות, שבירה מכוונת של ה-503 נתפסה.
- `ALLOWED_COUNTRIES` ב-Preview כבר לא נחוץ (C15 בגרסה הראשונה).

## מול גרסת תצוגה אמיתית (18/10/2026)

אחרי C15 (הסוד `STAGING_SUPABASE_SERVICE_ROLE_KEY` ב-Preview): `PREVIEW_URL=https://<hash>.tapugan-safety.pages.dev STAGING_PW=... node tests/staging/e2e.js`. את הכתובת האחרונה מקבלים מ-Cloudflare (`deployments?env=preview`). גרסה שנבנתה לפני שסוד נוסף לא מכירה אותו: לבנות מחדש (`deployments/<id>/retry`). סעיף 6b בודק את `/app.js?p=t1|t2` ואת `/api/codes` (קריאה בלבד).

# Hooks - חוקים שנאכפים בקוד ולא בטקסט

חוק ב-`CLAUDE.md` הוא המלצה: המודל יכול לפספס אותו, והוא נעלם אחרי compaction.
חוק ב-hook רץ על **כל** קריאה לכלי. הקבצים פה מחליפים אזהרות
שחזרו ב-`CLAUDE.md` ובכל שיחה.

| קובץ | אירוע | מה עושה |
|---|---|---|
| `guard-sql.py` | PreToolUse על Bash + כל כלי `execute_sql` / `apply_migration` (`mcp__.*__`, כי ה-connector מגיע עם קידומת UUID; 05/10/2026) | **חוסם** `DELETE FROM` / `TRUNCATE` / `DROP TABLE` על `ncr`, `ncr_ai`, `trustee_reports`. **שואל** (01/10/2026, כי `execute_sql` מותר בלי אישור) על מחיקה, `DROP`, `ALTER ... DROP` ושינוי RLS בכל טבלה; מ-12/10/2026 (BACKLOG 13.15) גם `UPDATE` בלי `WHERE`, `GRANT` ל-`anon`/`public`, `DISABLE TRIGGER`, ו-`SECURITY DEFINER` בלי `set search_path`. `GRANT` ל-`authenticated` ו-definer עם `search_path` עוברים, כי הם בכל migration ושאלה שאיש לא עונה עליה תוקעת את `apply_migration`. `guard-sql-test.py` |
| `guard-365.py` | PreToolUse על כל כלי של חיבור Microsoft 365 (`mcp__.*365.*` וגם שמות `outlook_` / `sharepoint_` / `onedrive_` / `teams_` עם קידומת UUID) | מיכאל, 05/10/2026 (שאלון): **חוסם** שליחה, תשובה, העברה, מחיקה, הזזה, שינוי שם, שיתוף, וכל כתיבה ל-Teams וליומן. **חוסם** כתיבת קובץ מחוץ ל"ניהול בטיחות", הגדרות תיבה וכללי הפניה. העברה: רק לתיקיית "למחיקה" (שואל), אחרת חוסם. **שואל** על טיוטת מייל וקובץ בתיקיית הבטיחות (התשובה: "בצע" של מיכאל). גם על Bash ועל PowerShell (07/10/2026: `Move-Item` / `Remove-Item` עברו שם בלי בדיקה): `rm`/`mv`/`Remove-Item`/`Rename-Item` על נתיב OneDrive, ו-curl או `Invoke-RestMethod` כותב ל-Graph, נחסמים. חריג (m365-guard (4)): ב"סקילים להעלאה" העברה בין התיקייה ותת-התיקיות שלה (נתיב מלא, אותו שם קובץ, בלי `-Force`) והוספת שורות ל-`יומן.txt` עוברות; מחיקה, שינוי שם, דריסה והוצאה מהתיקייה נחסמות. קריאה וחיפוש עוברים. שם לא מוכר: שואל. אותם כללים לצ'אט ול-Cowork: `michael-assistant/references/m365.md`. `guard-365-test.py`; השרת: `graph-writes-test.py` (רשימת מקומות השליחה והמחיקה שאושרו) מ-17/10/2026: מחיקה או העברה נחסמת רק כשהפקודה עצמה (או pipeline שלה) מזכירה את התיקייה, או אחרי cd או משתנה שמצביעים עליה. מילה בשורה אחרת של אותה פקודה כבר לא חוסמת (שלוש חסימות שווא באותו יום). גוף heredoc שמוזן לתוכנית (python3, node, cat) לא נבדק; שמוזן ל-shell (bash, sh, pwsh, `| sh`) נבדק. |
| `guard-destructive.py` | PreToolUse על כלי `mcp__` שמוחקים, משהים או בונים מחדש תשתית: Cloudflare (D1, KV, R2, Hyperdrive: כל כתיבה), Supabase (`delete_branch`, `pause_project`, `restore_project`, `reset_branch`, `rebase_branch`, `merge_branch`, `create_project`, `deploy_edge_function`, `create_edge_function_secret`), GitHub `delete_file` | מיכאל, 29/10/2026 (שאלון, אחרי בדיקת ההרשאות): **חוסם** לפי מילים בשם הכלי, כי הקידומת משתנה. לא חוסם `delete_trigger` ו-`archive_session` (חלק מהעברת בדיקה בין שיחות), ולא `execute_sql` (שומר עליו `guard-sql.py`). בדיקה: `tests/harness/guard-destructive-test.py` |
| `lean-harness.py` | PreToolUse על Bash | `bash tests/harness/run.sh` ירוק מחזיר שורה אחת במקום 90. אדום מחזיר את הלוג המלא. הלוג נשמר בדיסק בכל מקרה |
| `merge-gate.py` | PreToolUse על `mcp__github__merge_pull_request`, ומ-28/12/2026 גם על `Bash` (מיזוג ב-`gh api -X PUT .../pulls/<n>/merge`; פקודה אחת לכל PR, בלי משתנה) | **חוסם** מיזוג עד שבדיקת `tests` של GitHub (`.github/workflows/tests.yml`) ירוקה על ה-commit האחרון של ה-PR. קורא את ה-API של GitHub; אם אי אפשר לקרוא, חוסם (01/10/2026, המלצה 28). מ-07/10/2026 שם הבדיקה לפי ה-repo (`michael-skills` = `checks`, אחר = `tests`), ו-`GITHUB_TOKEN`/`GH_TOKEN` נשלח אם קיים; repo פרטי בלי טוקן נחסם עם הודעה שצריך טוקן. `merge-gate-repo-test.py` |
| `ci-watch.py` | PostToolUse על `Bash` (`git push`) ועל `mcp__github__create_pull_request` | **מזכיר** את הפקודה להרצה ברקע: `bash .claude/hooks/ci-wait.sh <branch>` (REST; `gh pr checks` עובר דרך GraphQL, שחסום בסשן ועדיין מחזיר 0). היא חוזרת כשהבדיקות נגמרות, ואז ממזגים או מתקנים בלי לחכות לאירוע מ-GitHub (01/10/2026, לקח 25). `ci-watch-test.py` |
| `fresh-main.py` | PreToolUse על Edit/Write | **חוסם** עריכה של קובץ שהשתנה ב-`origin/main` מאז העותק המקומי (fetch לכל היותר פעם בדקה), ואומר מה להריץ. קובץ שלא השתנה ב-main: מותר גם כש-main התקדם. בלי רשת: מותר. עריכה דרך Bash לא עוברת דרכו (01/10/2026, BACKLOG 31). בדיקה: `tests/harness/fresh-main-test.py` |
| `hebrew-reply.py` | Stop | **חוסם** סיום תור כשהתשובה למיכאל באנגלית (מעל 40 אותיות לטיניות ופחות מ-25% עברית, אחרי הסרת קוד, נתיבים וקישורים), ומבקש לכתוב אותה מחדש בעברית. לא חוסם פעמיים ברצף. לקח 13 חזר (01/10/2026). בדיקה: `tests/harness/hebrew-reply-test.py` |
| `paste-guard.py` | Stop | **חוסם** תשובה שיש בה בלוק "להדבקה" לקו העסק (העסק / safety-platform / הצ'אט השני) עם שם מחלקה או אזור מ-`SITE.depts`/`SITE.areaDept` (בלי מילים כלליות כמו אחזקה), מזהה מסד, דומיין המייל או שם המשפחה. השם תפוגן מותר. לקח 112, 17/10/2026. `paste-guard-test.py` |
| `questionnaire-gate.py` | Stop | **חוסם** סיום תור כש-PR מוזג בתור ואין `AskUserQuestion` אחרי המיזוג האחרון (סוף משימה בלי שאלון), או כשהטקסט האחרון נגמר בסימן שאלה בלי שאלון אחריו. שורה `בלי שאלון: <למה>` משחררת. אף פעם לא פעמיים ברצף. מיכאל, 15/10/2026, לקח 101. בדיקה: `questionnaire-gate-test.py` |
| `push-gate.py` | PreToolUse (Bash) | לפני `git push`: אם קובץ הלקחים השתנה מול `origin/main`, מריץ את `lessons-format-test.py`, ואם קובץ ב-`functions/` השתנה, את `graph-writes-test.py` (14/10/2026, #1502); אדום = **חוסם** עם השורות האחרונות (לקח 41, 02/10/2026: הקובץ יצא 170 בייט מעל התקרה ו-CI היה אדום סבב). `push-gate-test.py` מ-17/10/2026 גם `hook-utf8-test.py` כש-hook השתנה, ו-`settings-test.py` כש-`settings.json` השתנה (לקח 2, #1652 נפל ב-CI על UTF-8). |
| `ask-form.py` | Stop | **חוסם** פעם אחת כששורה כלשהי בטקסט האחרון נגמרת בסימן שאלה ולא היה שאלון בתור (`questionnaire-gate.py` בודק רק את השורה האחרונה). קוד, טבלה וציטוט לא נחשבים; `בלי שאלון: <למה>` משחרר. לקח 64, מיכאל 07/10/2026, הותקן 25/12/2026. `ask-form-test.py` |
| `hebrew-after-fail.py` | PostToolUse, PostToolUseFailure | **מזכיר** אחרי כלי שנכשל שההודעה הבאה בעברית (לקח 13, מיכאל 07/10/2026, הותקן 25/12/2026). `hebrew-after-fail-test.py` |
| `supervisor.py` | Stop | **המפקח** (מיכאל, 01/10/2026: "מפקח שאם אתה עוצר הוא אומר לך להמשיך ללמוד ולעבוד"). **חוסם** סיום תור כשיש שינויים בלי commit, commits שלא ב-`origin/main`, או מיזוג בלי שנפתחה שיחה הבאה (אז: לקח? הפריט הבא או handoff). מותר לעצור כשהתשובה נגמרת בשאלה למיכאל, או כש-`ci-wait.sh` רץ ברקע. לא חוסם פעמיים ברצף. מ-02/10/2026 גם: מיזוג בלי סעיף "הצעות לשדרוג" נחסם, ומ-05/10/2026 רק מיזוג **מאז התשובה האחרונה עם הסעיף** (לא כל תשובה אחרי מיזוג ישן). מ-09/10/2026: branch שמוזג ב-squash (כל קובץ שהשתנה בו זהה ב-`origin/main`) לא נחשב "לא ב-main". בדיקה: `tests/harness/supervisor-test.py` ומ-12/10/2026: סיכום אחרי מיזוג בלי "🌐 לכרום" כשיש משימות פתוחות ב-`chrome-queue.md`. | **מ-13/10/2026 (לקח 85):** חוסם גם שורת "🌐 לכרום" שמזכירה משימה שכבר מסומנת `[x]` ב-`chrome-queue.md` (`chrome_stale`). **מ-16/10/2026:** חוסם כשהתחלת שיחה או הפעלה מחדש ביקשה לפתוח את משרד הסוכנים ולא בא אחריה `Artifact` `open` של הכתובת (`office_pending`), גם בשאלה וגם כש-ci-wait רץ (מיכאל: "לא תמיד מציג את המשרד"). מ-17/10/2026 (STATUS 99): תשובה שאומרת "הוספתי/עדכנתי/נרשם" ליד STATUS, DECISIONS, BACKLOG, CLAUDE.md, ideas-lab או skill, כשהקובץ לא השתנה מקומית או ב-main ב-12 שעות = עצירה. מ-25/12/2026: בשיחה בלי כלי Artifact (`CLAUDE_CODE_DISABLE_ARTIFACT`) קישור למשרד בתשובה מספיק.
| `pr-gate.py` | PreToolUse על `mcp__.*__create_pull_request` | **חוסם** פתיחת PR כשבתיאור אין `רטרו:` / `skill:`, כש-skill אומר שנלמד משהו בלי קובץ skill ששונה, או Fix בלי לקח. מריץ את `check()` של `.github/scripts/lessons-gate.py` על `git diff origin/main...HEAD`, כדי לתפוס לפני ה-CI ולא אחריו (05/10/2026). `pr-gate-test.py` |
| `session-start.py` | SessionStart | **מדפיס** לשיחה חדשה: skills לטעון, ה-handoff, הפריטים הפתוחים ב-STATUS, עד 3 פריטים פתוחים שהבדיקה שלהם עודכנה אחרי התאריך האחרון בשורה ("אולי כבר בוצעו", לקח 15, 14/10/2026; "נבדק DD/MM/YYYY" בשורה משתיק), השורה האחרונה ב-METRICS (05/10/2026). `session-start-test.py` גם משימות הכרום הפתוחות (`chrome-queue.md`, 12/10/2026). בענן גם **מעתיק** את ה-hooks ל-`~/.claude/settings.json`, כל פקודה עם בדיקת `$CLAUDE_PROJECT_DIR`: ב-repo לא רצה (אין כפילות), ובתיקייה אחרת רצה עם נתיב מלא (14/10/2026, לקח 57). מעותק זמני (worktree או `/tmp`) לא מתקין ולא נוגע בהגדרות (28/12/2026, לקח 423). מ-17/10/2026 (STATUS 100): גם הפריטים התפוסים (`claim.sh --list`). |
| `hebrew-midturn.py` | PostToolUse על כל כלי | **מזכיר** (פעם אחת להודעה) כשהודעת הביניים האחרונה באנגלית, באותו מדד של `hebrew-reply.py`. ה-Stop hook תופס רק בסוף התור (לקח 13, 05/10/2026). `hebrew-midturn-test.py` |
| `questionnaire-hebrew.py` | PreToolUse על AskUserQuestion | **חוסם** שאלון באנגלית (השאלה, הכותרת, האפשרויות וההסברים, באותו מדד של `hebrew-reply.py`), בכל פעם עד שנכתב בעברית. מיכאל דחה שאלון באנגלית (לקח 13, 20/10/2026). `questionnaire-hebrew-test.py` |
| בודק כללים (prompt, בתוך `settings.json`) | Stop | מודל קטן קורא את התשובה האחרונה (`last_assistant_message`) מול 8 כללים: שאלה בטקסט במקום שאלון, בקשת אישור למה שעושים לבד, בקשה ממיכאל לבדוק מה שאפשר לבדוק לבד, "בוצע" בלי איך נבדק, תאריך לא DD/MM/YYYY, מקף ארוך, תשובה ארוכה או טכנית מדי, סטייה ממה שסוכם בלי סיבה (7-8 מ-27/10/2026, שוב 8 מ-8 בבדיקה). הפרה = התשובה חוזרת לתיקון, פעם אחת. נבדק על 8 תשובות לדוגמה, 8 נכונות. מיכאל: "לא רק שפה, עבודה על פי הכללים וההוראות" (27/10/2026). `settings-test.py` |
| `desc-hebrew.py` | PreToolUse על Bash ו-Agent | **חוסם** פעולה שהתיאור שלה (השורה שמיכאל רואה) באנגלית: לפחות 3 אותיות עבריות, ועברית לפחות שליש מהלטינית, בלי לספור שמות (נתיב, ענף, קובץ, מה שבגרשיים הפוכים). מיכאל: "מה עם כל האנגלית?" (לקח 13, 27/10/2026). `desc-hebrew-test.py` |
| `hebrew-prompt.py` | UserPromptSubmit | **מזכיר** בתחילת כל תור, בעברית: כל טקסט למיכאל בעברית, גם הודעת המתנה וגם אחרי פלט כלי באנגלית. hook לא יכול לעצור טקסט לפני שהוא מוצג, אז התזכורת באה לפני הכתיבה (לקח 13, 10/10/2026). גם ההודעה של `ci-watch.py` עברה לעברית. `hebrew-prompt-test.py` |
| `push-recheck.py` | PostToolUse על Bash (`git push`) | **מזהיר** אם `lessons-format-test.py` אדום אחרי ה-push: `push-gate.py` רץ לפני הפקודה ולא רואה commit שנעשה באותה פקודה (05/10/2026). `push-recheck-test.py` |
| `ci-wait.sh` | (כלי, לא hook) | מחכה לבדיקת `tests` על ה-head של branch (ב-`michael-skills`: `checks`, לפי הארגומנט השני, 07/10/2026). רק הריצה האחרונה של ה-sha קובעת, ו-cancelled לא נספרת (05/10/2026). `tests` של ריצה שעבודה שלה בוטלה נשאר "failure" ולא "cancelled": מזוהה לפי `check_suite` ומדולג, וכל עוד יש עבודה רצה ממשיכים לחכות (#1200). `ci-wait-test.py` (צריך `jq`) |
| ארבעה כללי בדיקות (17/11/2026) | `lessons-gate.py`, `pr-gate.py`, `ci-wait.sh`, `push-gate.py` | (2) PR שמשנה קוד וגם בדיקה שכבר הייתה ב-`tests/harness/` נחסם בלי `בדיקה שונתה: <שם הבדיקה ולמה>`. (1) PR שמשנה `index.html` נחסם בלי `צילום: <מסך>, .shots/<שם>.png`; `pr-gate.py` בודק שהקובץ הוא צילום ברוחב טלפון של ה-`index.html` הזה (`tools/pr-shot.js` כותב לצידו את טביעת הקובץ). (4) `ci-wait.sh` סופר ראשי ענף אדומים ברצף; בשלישי יוצא 3 ("עוצרים, שאלון למיכאל"), ו-`push-gate.py` חוסם push לענף עד `ci-wait.sh --continue <branch> "<מה ענה>"`. (3) אותו commit אדום ואז ירוק = "בדיקה לא יציבה", לרשום ב-`flaky.md`. |
| `rerun-guard.py` | PreToolUse על `mcp__.*__actions_run_trigger` | **חוסם** הרצה חוזרת של ה-CI (`rerun_*`) עד שהבדיקה שנכשלה נרשמה ב-`tests/harness/flaky.md` בענף (מיכאל, 17/11/2026, ארבעה כללי בדיקות: לא מריצים שוב עד ירוק). `rerun-guard-test.py`. |
| `checkout-guard.py` | PreToolUse על Bash | **חוסם** `git checkout`/`git restore` של קובץ (או `.`) שיש בו שינויים שלא נשמרו מול HEAD, ומפנה ל-`cp` לגיבוי ולחזרה. החלפת branch, `-b`/`-B` ו-`restore --staged` עוברים. לקח 26 חזר פעמיים ב-08/10/2026, ושוב ב-12/10/2026 (הפניית פלט כמו `2>/dev/null` נקראה כשם branch; מאז מסוננת). `checkout-guard-test.py` |
| `denial-log.py` | PermissionDenied (כל כלי) | **רושם, לא חוסם**: כל חסימה של מסווג ההרשאות במצב auto = שורה ב-`agent_log` (`permission-denials`): כלי, כלל, מילה ראשונה של הפקודה. בלי ROUTINE_KEY: ל-stderr בלבד. ideas-lab 18, מיכאל 03/11/2026. `denial-log-test.py` |
| `pkill-guard.py` | PreToolUse על Bash | **חוסם** `pkill -f` (תופס את ה-shell שמריץ אותו, exit 144) ו-`pgrep -f` בתוך לולאת `while`/`until` (הלולאה מוצאת את עצמה ולא נגמרת). עוברים: תבנית עם סוגריים (`pkill -f '[r]un.sh'`), kill לפי PID, ו-pkill/pgrep בלי `-f`. לקח 39 חזר פעמיים (05/10, 10/10/2026), BACKLOG 13.19. `pkill-guard-test.py` |
| `cowork-gate.py` | PreToolUse על ArtifactData | **חוסם** משימת Cowork (`cowork_tasks`: set, פתיחה מחדש, או כתיבת `approved_by_michael`) בלי המילה "בצע" באישור. Cowork עוצר על משימה כזו, וב-18/10/2026 תיקייה ושלושה אישורי גובה חיכו שעה. דיווח חזרה (filed_checked, report, done) עובר. `cowork-gate-test.py` |
| `artifact-fresh.py` | PreToolUse על Artifact | **חוסם** פרסום של קובץ שה-repo עוקב אחריו כשבעותק המקומי חסר שינוי שכבר מוזג ל-main (הענף נפתח לפני המיזוג). ב-29/10/2026 המפה פורסמה מענף ישן והפס לא הופיע (לקח 194). קובץ מה-scratchpad עובר. `artifact-fresh-test.py` |
| `trigger-prompt-gate.py` | PreToolUse על send_message | **חוסם** בקשה משיחה אחרת להריץ `update_trigger` (לקח 140, חזר 21/10/2026): את ה-prompt של Routine מיכאל משנה בדף ה-Routine, עם הטקסט המלא בתיבת קוד אחת, ואז `get_trigger`. `trigger-prompt-gate-test.py` |
| `live-check.py` | PreToolUse על `AskUserQuestion` | **חוסם פעם אחת** שאלון שאומר שמשהו "הקיים/הקיימת" או "כבר קיים/עובד/רץ/מחובר", עם הוראה לבדוק מול המערכת החיה (מסד, הרשאות הטוקן, Graph, `get_trigger`). אותה שאלה בפעם השנייה עוברת. לקח 61 חזר 4 פעמים (08/10/2026: "סריקת המייל הקיימת", מושבתת מ-27/09). מ-16/10/2026 (לקח 15): גם שאלון עם מזהה נדיר (snake_case, עד 6 מופעים) שכבר מופיע ב-`DECISIONS.md` או ב-`STATUS-archive.md` נעצר פעם אחת, עם המקום. מ-17/10/2026 (לקח 10): גם שאלון שחולק 3 מילות תוכן ומעלה עם כותרת החלטה ב-`DECISIONS.md` (נמדד על שישה שאלונים של אותו יום: החוזר נתפס, החמישה האחרים עברו). מ-27/10/2026: גם אפשרות "בצע" שחולקת 4 מילות תוכן ושני שלישים ממילותיה עם פריט סגור ב-`STATUS-archive.md` (נמדד על 80 אפשרויות: ההצעה שכבר נבנתה נתפסה, 79 עברו; חיפוש באותן מילים בקוד עצמו נמדד ונפסל, 19 מתוך 80 נעצרו). `live-check-test.py` |
| `doc-decision-check.py` | PreToolUse על `Bash` | **חוסם פעם אחת** פקודה שיוצרת מסמך (העלאה ל-OneDrive, או בנייה בספריות Word, Excel ו-PowerPoint של פייתון עם שמירה), ומציג את ההחלטות ב-DECISIONS.md על אופן הפקת מסמכי המפעל (תבנית 13.07: לוגו, טבלת כותרת, מספר, "עמוד X מתוך Y"). אותה פקודה שוב עוברת. נולד מלקח 209 (31/10/2026: טיוטה בלי לוגו וכותרת). בדיקה: `tests/harness/doc-decision-check-test.py`. |
| `raw-hebrew.py` | PostToolUse על Edit/Write | **מזהיר** (לא חוסם) כשעריכה של `index.html` הוסיפה שורות עברית גולמית בתוך `<script>` לעומת HEAD |
| `code-raw-hebrew.py` | PostToolUse על Bash/Edit/Write | **מזהיר** כששורת קוד שנוספה ב-`functions/**/*.js` (מול HEAD) מכילה עברית גולמית או תו כיוון נסתר, ונותן את התיקון: `python3 tools/esc-hebrew.py` (רק השורות שנוספו, לא הערות). 15/11/2026: סקריפט Python הכניס עברית לקוד שרת שלוש פעמים ביום אחד |

**במחשב של מיכאל (05/10/2026):** `python3` הוא ה-stub של Microsoft Store (exit 49 = שגיאה לא חוסמת), ולכן ה-hooks לא רצו שם. תוקן באותו יום: `python3.exe` (העתק של `python.exe`) בתיקיית Python 3.12. לבדוק `python3 --version`.

## חיווט ב-`.claude/settings.json`

קטע מייצג; החיווט המלא (כולל Stop, SessionStart וה-hooks של 05/10/2026) ב-`.claude/settings.json`, ו-`settings-test.py` בודק אותו.

```json
"hooks": {
  "PreToolUse": [
    { "matcher": "Bash|mcp__.*__execute_sql|mcp__.*__apply_migration",
      "hooks": [ { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/guard-sql.py" } ] },
    { "matcher": "Bash",
      "hooks": [ { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/lean-harness.py" } ] },
    { "matcher": "Edit|Write|MultiEdit",
      "hooks": [ { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/fresh-main.py" } ] },
    { "matcher": "mcp__github__merge_pull_request",
      "hooks": [ { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/merge-gate.py" } ] }
  ],
  "PostToolUse": [
    { "matcher": "Edit|Write|MultiEdit",
      "hooks": [ { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/raw-hebrew.py" } ] }
  ]
}
```

## בדיקה ידנית

```bash
echo '{"tool_input":{"query":"TRUNCATE ncr"}}'            | python3 .claude/hooks/guard-sql.py     # deny
echo '{"tool_input":{"query":"select count(*) from ncr"}}' | python3 .claude/hooks/guard-sql.py     # {}
echo '{"tool_input":{"command":"bash tests/harness/run.sh"}}' | python3 .claude/hooks/lean-harness.py  # rewrite
```

בדיקה של ה-hook עצמו: מוסיפים שורת `var x='שלום';` ל-`index.html`, מריצים את
`raw-hebrew.py` עם הנתיב, ומקבלים אזהרה עם `+1`. `git checkout index.html` מחזיר.

## hook חדש על פקודת Bash

לנתח את הפקודה כמילים של shell (`shlex` עם `punctuation_chars`), לא regex על הטקסט הגולמי.
ב-15/10/2026 `pkill-guard.py` בגרסה הראשונה חסם את ה-commit שלו עצמו: הודעת ה-commit
הכילה את המילים שהוא מחפש. טקסט במירכאות (הודעת commit, `echo`) וגוף של heredoc (קובץ
או סקריפט שנכתב) הם נתונים, לא פקודה; `$(...)` בתוך מירכאות כפולות כן פקודה.
בבדיקה: מקרה של הודעת commit ושל heredoc שמכילים את התבנית, ושבירה מכוונת לכל אחד.

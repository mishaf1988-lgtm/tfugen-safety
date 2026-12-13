# Routine חודשי: בדיקת ההוראות (`/doctor prompt-audit`)

**הטריגר הפעיל:** `trig_01MeyHEamNcr4VV2kK8p9bqs` (נוצר 12/12/2026), ב-`ACCOUNT-INVENTORY.md`, שורת "בדיקת ההוראות החודשית". מיכאל בשאלון 12/12/2026: "בצע: בדיקת הוראות חודשית" (DECISIONS 12/12/2026 "פחות סבבים", סעיף 4). הרקע: `project-files/research/harness-audit-2026-12-12.md`.

## מה עושים
---
0. ידע משותף: הרץ `python3 tools/common-read.py פתיחה "ידע משותף"` (רק שני הסעיפים האלה מ-project-files/agent-common.md; לא לקרוא את הקובץ כולו). בסוף הריצה: סעיף "סגירה" (שורת למידה אחת; שם הסוכן: routine-prompt-audit).
עברית בלבד, בלי מקף ארוך, תאריכים DD/MM/YYYY. ריצה חדשה: מתחילים מההתחלה.
1. בתיקיית `tfugen-safety` (אם אין: `git clone https://github.com/mishaf1988-lgtm/tfugen-safety`). `git fetch origin main && git checkout -B routine/prompt-audit-YYYY-MM-DD origin/main`.
2. בדיקה שאפשר לשמור: `git push --dry-run origin HEAD:refs/heads/routine/prompt-audit-YYYY-MM-DD`. נכשל = בסוף, במקום PR, `bash project-files/routine-db.sh '{"op":"agent_report","agent":"routine-prompt-audit","ok":false,"line":"<5 הממצאים העיקריים בשורה>","learned":"push blocked"}'`.
3. ההרצה (קריאה בלבד, לא משנה קבצים):
   `timeout 900 claude -p "/doctor prompt-audit" --setting-sources local --permission-mode plan --tools "Read,Grep,Glob" > /tmp/prompt-audit.txt 2>&1`
   אחרי זה `git status --short` חייב להיות ריק. לא ריק = לא ממשיכים, ו-`agent_report` עם `ok:false` ומה השתנה.
4. הדוח: `project-files/research/prompt-audit-YYYY-MM-DD.md`, בעברית פשוטה, עד 60 שורות:
   - טבלה: ממצא, איפה (קובץ ושורה), סוג (עובדה ישנה, הדגשה, טקס בדיקה, סתירה), ביטחון.
   - מול הדוח הקודם ב-`project-files/research/` (אם יש): מה חדש, מה נפתר, מה חוזר.
   - ממצא שכבר הוכרע: `grep -n -i "<מילה>" DECISIONS.md`, ולסמן "הוכרע" עם התאריך.
   - לא מציעים לגעת בשומרים של חוק 9 (`guard-*.py`, `merge-gate.py`, `push-gate.py`): הם קוד, לא הוראה.
5. לא מתקנים כלום. ההחלטות של מיכאל. ממצא חדש עם ביטחון גבוה: רעיון אחד ב-`project-files/ideas-lab.md` בסעיף "ממתין להחלטה", עם הפניה לדוח.
6. PR עם הדוח (והרעיון, אם יש), השורות שהשער דורש (`רטרו:`, `skill: אין`, `עוזר: לא רלוונטי, דוח בלבד`, `בלי לקח: דוח בלבד`), ומיזוג כשירוק.
7. `bash project-files/routine-db.sh '{"op":"agent_report","agent":"routine-prompt-audit","ok":true,"line":"<מספר הממצאים, 3 החשובים, קישור ל-PR>"}'`.
---

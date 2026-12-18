# סקילים שעושים משהו מחוץ למאגר, והאם לסמן disable-model-invocation, 18/12/2026

קריאה בלבד. שום סקיל לא סומן. מיכאל בשאלון: "בצע: לזהות skills עם תוצאה בחוץ".

הדף (code.claude.com/docs/en/best-practices): לסקיל עם תוצאה שאי אפשר להחזיר מוסיפים `disable-model-invocation: true`, ואז Claude לא מפעיל אותו לבד, רק מי שמקליד את הפקודה.

## איך נבדק
- חיפוש בכל `SKILL.md` ב-`.claude/skills` (24 סקילים, ועוד `update-skill` בתוך `token-meter`) ובפקודה `.claude/commands/ship.md` אחרי פעולות חיצוניות: מיזוג, `create_session`, `archive_session`, טריגרים, `execute_sql`, `apply_migration`, פעולות OneDrive (`od_put`, `od_move`, `od_trash`), מייל, פרסום Artifact, העלאה.
- מול ה-hooks ב-`.claude/settings.json` ומה שהשרת `routine-db` מרשה.
- אף סקיל היום לא מסומן `disable-model-invocation`.

## הרשימה
| סקיל | מה הוא עושה בחוץ | מה כבר עוצר | לסמן? |
|---|---|---|---|
| `tfugen-sessions` | פתיחת שיחה, ארכוב, יצירה ומחיקה של טריגר | `trigger-prompt-gate.py` (send_message), `supervisor.py`; ארכוב ומחיקת טריגר **לא נחסמים בכוונה** (`guard-destructive.py`, שורות 18-19) | לא: נטען לבד בתחילת כל שיחה ולפני handoff (`session-start.py`) |
| `tfugen-db` | SQL, migration, פעולות OneDrive דרך `routine-db.sh` | `guard-sql.py` (מחיקה והרסני), השרת מרשה רק פעולות ברשימה, OneDrive בלי דריסה | לא: חייב להיטען לפני כל SQL או טענה על נתונים |
| `ship` (פקודה) ו-`tfugen-orchestrate` | מיזוג PR ל-`main` | כלל GitHub `protect-main`: בדיקת `tests` חובה, בלי עקיפה; `merge-gate.py` (רק בכלי ה-MCP, לא ב-`gh api`) | לא: חוק 8, מיזוג לבד כשירוק |
| `safety-committee-builder` | שמירת מצגת ופרוטוקול בתיקייה | שאלון "בצע" לפני שמירה (בתוך הסקיל, סעיף 8), `guard-365.py` | לא: השמירה כבר מחכה לאישור |
| `tfugen-hebrew-docs` | `od_put_pdf` לתיקייה | השרת: בלי דריסה, רק בתיקיית הבטיחות או קובץ חדש בשולחן העבודה (חוק 9) | לא |
| `tfugen-phone-steps`, `tfugen-cloud-connect` | דף Artifact (פרטי), מפתח לשירות (מיכאל ממלא בטופס) | Artifact פרטי כברירת מחדל; את המפתח רק מיכאל מזין | לא |
| `token-meter:update-skill` | העלאת סקיל לחשבון claude.ai, לכל הממשקים | אין hook. מיכאל אישר מראש (04/10/2026, "כן תמיד העלה ועדכן") | **אפשר לשקול** (ראו למטה) |

## המלצה
- **לסמן רק את `update-skill`, ורק אם מיכאל רוצה.** זו הפעולה היחידה שמשנה משהו מחוץ למאגר בלי שער בקוד. המחיר: Claude לא יפעיל אותו לבד כשמיכאל כותב "עדכן סקיל"; צריך להקליד `/update-skill`. זה סותר את מה שמיכאל ביקש ב-04/10/2026 (לא לשאול לפני כל העלאה), ולכן זו החלטה שלו.
- **לא לסמן את השאר.** הם נטענים לבד לפי חוקים 5 ו-8 (לעבוד בלי לחכות, למזג כשירוק), ויש להם כבר שער בקוד, בשרת או ב-GitHub.

## ממצא בצד
- `merge-gate.py` תופס רק את כלי ה-MCP `mcp__github__merge_pull_request`. מיזוג דרך `gh api ... /merge` (כמו שנעשה היום) לא עובר בו. הכלל ב-GitHub עדיין חוסם מיזוג בלי `tests` ירוק, ולכן אין פרצה בפועל; רק השער המקומי לא רואה את הדרך הזו.

## מה לא נבדק
- סקילים ותוספים שבחשבון claude.ai ולא במאגר (`michael-skills`).
- קבצי ה-`references/` של הסקילים: רק `SKILL.md`.
- אם `update-skill` בכלל נטען בשיחות הענן (בהפעלה של השיחה היה סימון שתיקייה אחת תחת `.claude/skills` לא נטענה, בלי שם).

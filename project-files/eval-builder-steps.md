# Eval Builder: הרצה במחשב של מיכאל (16/12/2026)

מה זה: הפקודה `/eval-builder` ב-Claude Code (בטא ציבורית, מתועד ב-code.claude.com/docs/en/eval-builder). היא מוצאת ב-git של המאגר באגים שנוצרו ב-PR ותוקנו אחר כך, מריצה עליהם את `/code-review` כמו שהיה בזמן המיזוג, מראה אילו באגים הסקירה לא תפסה, ועוזרת לכתוב כללים ל-`REVIEW.md` בשורש המאגר.

## למה לא בענן
העותק בענן שטוח (53 קומיטים) ואין בו ההיסטוריה הנדרשת. בסביבה גם מוגדר כיבוי של טלמטריה, והפקודה לא עובדת איתו. היא גם דורשת מנוי Claude ולא מפתח API.

## צעדים (מחשב של מיכאל)
1. Claude Code בגרסה 2.1.346 ומעלה (`claude --version`).
2. `git clone https://github.com/mishaf1988-lgtm/tfugen-safety` (שכפול מלא, בלי `--depth`).
3. לוודא ש-`ANTHROPIC_API_KEY` לא מוגדר (`unset ANTHROPIC_API_KEY`) ושאין `DISABLE_TELEMETRY` או `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`.
4. `cd tfugen-safety`, להפעיל `claude`, לבחור מודל Opus 5.5 או Sonnet (לא Opus 5), ולהקליד `/eval-builder`.
5. הפקודה מציעה עד שלושה PR שהכניסו באג, ומחכה לאישור. עונים על הרשימה, ומאשרים את מספר הסקירות ותקרת העלות לפני כל ריצה. כל ריצה עולה בשימוש (שלוש סקירות לכל PR).
6. אחרי ריצה: לבדוק אילו באגים הוחמצו, להוסיף כלל ל-`REVIEW.md`, ולהריץ שוב.
7. מצפים להגיע לעשרים PR של באגים לפחות (שליש יוחזק כבדיקה סופית).

## אחרי הריצה (Claude בענן)
לייבא את `REVIEW.md` ואת `.claude/code-review/eval/` ל-PR, לבדוק את הכללים מול הלקחים הקיימים (`tfugen-lessons`, `project-files/security-review.md`) כדי שלא יסתרו, ולחבר את הכללים לסקירת הקוד העמוקה השבועית (`project-files/routine-deep-review.md`).

## מה לא ידוע
הדף לא אומר אם משהו נשלח לשירות חיצוני, וגם לא כמה זמן הריצה לוקחת.

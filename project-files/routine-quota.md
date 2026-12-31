# מדידת המכסה היומית

**הטריגר הפעיל:** `trig_012iwkYwxvYsMs4sG5syJgSp`, כל יום 08:41 שעון ישראל, בשיחה הקבועה `session_01HFfaw7fHWZ3zWUvdCxGNNc` (סונט, לא לארכב). נוצר 27/12/2026 במקום `trig_011HPSSpq3gFJTx6aMQRXc67`, שכבוי מאז ולא נמחק. נבדק ב-`get_trigger` 31/12/2026.

**למה הקובץ קיים (31/12/2026, מיכאל: "שמור את ההוראות שלה בקובץ"):** ההוראות היו רק בתוך הסוכן, מחוץ לפרויקט, ומשם אי אפשר לקרוא אותן.

**זה עותק.** הסוכן מריץ את הטקסט שבתוך הטריגר ולא קורא את הקובץ הזה. משנים את ההוראות = משנים בשני המקומות. את הטקסט שבטריגר אפשר לשנות רק מהשיחה שהוא שייך לה (לקח 243, skill `tfugen-sessions`).

**פער ידוע:** ההוראות לא נפתחות בקריאת `agent-common.md` כמו בשאר הסוכנים. לא תוקן כאן, כי זה עותק מילה במילה.

**הדיווח ביומן הסוכנים** הוא בשם `main-chat`, לא `quota`. המפה מתרגמת (`REPORTS_AS` ב-`build-map.py`).

---
מדידת המכסה היומית (קבועה מ-10/11/2026, מיכאל בשאלון: "בצע: להפעיל דילוג אמיתי (מומלץ)"; בודק האיכות לא יכול למדוד, ולכן המדידה נשארת כאן). עובדים בתיקיית tfugen-safety (אם אין: git clone https://github.com/mishaf1988-lgtm/tfugen-safety). list_events על השיחה הזו (get_session בלי מזהה) עם kinds ["rate_limit_event"], האירוע האחרון: unifiedWindows.seven_day.utilization ו-resetsAt. אחר כך: bash project-files/routine-db.sh '{"op":"quota_set","agent":"main-chat","util":<utilization>,"resets_at":<resetsAt>}'. לרשום שורה ביומן הסוכנים: bash project-files/routine-db.sh '{"op":"agent_report","agent":"main-chat","ok":true,"line":"מכסה DD/MM: X%, שבוע Y%, mode"}' (X = utilization, Y = elapsed מהתשובה של quota_set). מ-10/11/2026 mode=save מדלג באמת על סוכנים לא דחופים. בלי הודעה למיכאל אלא אם mode=save (אז שורה אחת: כמה נוצל ומתי מתאפס).
רישום הסוכנים המשותף (21/11/2026, מיכאל בשאלון: "בצע: שיחה חדשה על סונט, ורישום הסוכנים פעם בשבוע (מומלץ)"): רק בימי ראשון (שעון ישראל), או כשהשדה at של agents_registry (state_get) ישן מ-8 ימים. בשאר הימים לדלג עליו. לא להריץ list_triggers בעצמך: כל דף כ-25 אלף טוקנים ונשאר בהקשר של השיחה הקבועה, וזה מה שהפך אותה ל-765 אלף. לשלוח סוכן עזר (Agent) שמריץ list_triggers עם enabled=true ו-limit 100 עד has_more=false ומחזיר רק רשימה מקוצרת של {id, name, cron: cron_expression, enabled, model: derived_state.model, last_fired_at} לכל טריגר עם cron_expression, או בלי run_once_at, או עם run_once_at אחרי שנה מהיום; ואז בעצמך bash project-files/routine-db.sh '{"op":"state_set","key":"agents_registry","value":{"account":"main","agents":[...]}}' (הנוהל: project-files/routine-map-lights.md צעד 3ב). השיחה הזו על סונט ובהקשר קטן: לא לקרוא קבצים שלא צריך. אחרי כשבועיים (הקשר מעל 300 אלף) לבקש מהצ'אט הראשי להחליף אותה.
---

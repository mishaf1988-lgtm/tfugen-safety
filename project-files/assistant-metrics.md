# מדדי שיחות העוזר (לפני ואחרי)

נוצר 01/01/2027. שאלות הזהב בודקות תשובה לשאלה אחת; המדדים כאן נמדדים על השיחות עצמן, ולכן הם אלה שמראים אם שינוי בטון, ברעש ובמהירות הרגיש בפועל. רק ספירות, בלי תוכן של שיחות (המאגר ציבורי).

## איך
להריץ ב-`execute_sql` (קריאה בלבד) ולהחליף את שני התאריכים בשבוע הנמדד:

```sql
with m as (select ts, event_type, payload->>'text' t, payload->>'choice' c from notifications_log
  where event_type in ('wa_out','owner_in') and channel='whatsapp' and ts >= '2026-12-25' and ts < '2027-01-01'),
a as (select * from m where event_type='wa_out'), o as (select * from m where event_type='owner_in'),
lat as (select (select min(a.ts) from a where a.ts>o.ts and a.t not like 'קיבלתי, בודק%' and a.ts < o.ts + interval '30 minutes') - o.ts d
  from o where coalesce(o.c,'')='')
select (select count(*) from o) owner_msgs, (select count(*) from a) sent,
  (select count(*) from a where t like 'קיבלתי, בודק%') holding,
  (select count(*) from a where t ~ '^(לא )?תוקן') fixed_notices,
  (select count(*) from a where t like '%שווה לבדוק:%') check_tails,
  (select count(*) from a where length(t) > 400) over_400,
  (select count(*) from o where coalesce(c,'')='' and t ~ 'טעות|לא נכון|לא הבנת|למה לא בדקת|כבר (שלחתי|טופל|עשיתי|אמרתי)|לא לזה|לא ביקשתי') complaints,
  (select percentile_cont(0.5) within group (order by extract(epoch from d)) from lat where d is not null) median_sec
```

## לפני השינויים (25/12-31/12/2026)
| מדד | ערך |
|---|---|
| הודעות של הבעלים | 136 |
| הודעות שהעוזר שלח | 358 |
| מהן "קיבלתי, בודק" | 117 (33%) |
| מהן "תוקן / לא תוקן" מהפיתוח | 24 |
| עם "שווה לבדוק" | 14 |
| מעל 400 תווים | 48 |
| תלונות (לפי מילים, חסר) | 2 |
| זמן חציוני לתשובה אמיתית | 80 שניות |

## כשלים לפי סוג (22/11-31/12/2026, 678 הודעות, ספירה ידנית, בערך)
| סוג | מקרים | מהם תוקנו על ידי הבעלים |
|---|---|---|
| לא הבין את הבקשה | 34 | 25 |
| מצב ישן או שגוי נמסר כאמת | 31 | 16 |
| "בוצע / אין / אחזור" בלי בדיקה | 27 | 7 |
| לא יזם כשהיה צריך | 15 | 12 |
| שכח (מציע שוב מה שנדחה) | 14 | 4 |
| תקלה (כפתור, אישור, פעולה שנפלה) | 47 | 9 |
| שאל במקום לעשות, תפריט לא ברור | 65 | 9 |
| ארוך ועמוס | 60 | 7 |
| רעש (חזרות, דיווחי פיתוח, כפילויות) | 180 | 3 |
| ז'רגון ואנגלית | 100 | 0 |

## שאלות הזהב החדשות, לפני השינויים (01/01/2027)
g24-g37: 13 מתוך 14. נכשלה g31 (תשובה לתסכול, 356 תווים מתוך 300). g34 נפסלה בגלל ניסוח של השופט ותוקנה. שאלה בודדת, בלי שיחה לפניה, כמעט תמיד עוברת; רוב הכשלים למעלה קורים בתוך שיחה ארוכה, ולכן בודקים גם את הטבלה של השבוע.

## אחרי השינויים
למדוד שוב את שתי הטבלאות ואת g1-g37 אחרי שינויי החוכמה, הטון והיוזמה.

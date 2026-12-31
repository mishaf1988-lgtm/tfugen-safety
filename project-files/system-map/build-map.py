#!/usr/bin/env python3
"""The 3D map of Michael's system (27/10/2026, Michael: "a 3D model of my work and the agents", interview: two levels,
built from ACCOUNT-INVENTORY so it does not go stale). Zones and core parts are fixed here; the scheduled agents and the
Power Automate flows are read from project-files/ACCOUNT-INVENTORY.md, the server's actions from routine-db.js.
Writes data.json and system-map.html (the template with the data inside). Test: tests/harness/system-map-test.py.
Run: python3 project-files/system-map/build-map.py   then publish system-map.html to the same Artifact."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))

def _code_root(root):
    # 25/12/2026 (INTERNAL_DIR): when this file is read from the documents' folder outside the repo, the code is not beside it
    if os.path.isdir(os.path.join(root, "functions")):
        return root
    import subprocess
    top = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip()
    return top or os.getcwd()


CODE = _code_root(ROOT)

ZONES = [
    ("michael", "מיכאל", "person", "ממונה הבטיחות. נותן משימות בוואטסאפ, בצ'אט ובמשרד, מאשר ב\"בצע\", ושולח בעצמו כל מייל."),
    ("whatsapp", "וואטסאפ", "channel", "המספר של העוזר (08-6808365) ב-Meta. כל הודעה של מיכאל נכנסת דרכו, וכל תשובה יוצאת דרכו."),
    ("assistant", "העוזר", "agent", "הסוכן שעונה למיכאל: קורא מייל, תיקיות ומסד, מתייק, מכין טיוטות, ומעביר משימות."),
    ("routines", "סוכנים מתוזמנים", "agent", "Routines שרצים לבד לפי שעון: תיוק, תוקף, מחקר, דוחות ובקרה."),
    ("dev", "פיתוח", "agent", "שיחות הפיתוח, המפתח התורן, GitHub והבדיקות. כל קוד עובר בדיקות ומתמזג ל-main."),
    ("server", "השרת", "system", "Cloudflare Pages Functions: הדלת היחידה של הסוכנים למסד, ל-OneDrive ולוואטסאפ, עם כללים בקוד."),
    ("db", "המסד", "data", "Supabase: ציוד, מסמכים, NCR, הדרכות, נאמנים, ומצב הסוכנים."),
    ("m365", "Microsoft 365", "data", "המייל, היומן ותיקיית \"ניהול בטיחות\" ב-OneDrive, וזרימות Power Automate."),
    ("app", "האפליקציה", "system", "tapugan-safety.pages.dev: המסכים של מיכאל, הקיוסק לנאמנים, ההדרכה והצ'אט."),
    ("people", "עובדים ומנהלים", "person", "נאמני בטיחות, עובדים בהדרכה ובקליטה, מנהלי מחלקות, משאבי אנוש ורכש."),
    ("vendors", "ספקים ובודקים", "person", "בודקים מוסמכים, ספקים וקבלנים: תסקירים, הצעות מחיר וחשבוניות במייל."),
]
EDGES = [  # from, to, short label, what goes through it (27/10/2026, Michael: "do it: clickable lines")
    ("michael", "whatsapp", "הודעות ו\"בצע\"", "מיכאל כותב לעוזר, עונה על כפתורים, ומקבל תשובות ועדכון בוקר."),
    ("whatsapp", "server", "webhook", "כל הודעה נכנסת נבדקת בשרת (חתימת Meta והמספר של מיכאל) לפני שהיא מעירה את העוזר."),
    ("server", "assistant", "מפעיל", "השרת פותח לעוזר ריצה חדשה לכל הודעה, בדיקה חוזרת שתזמן, או משימה מהמשרד."),
    ("assistant", "server", "פעולות", "העוזר כותב רק דרך routine-db: עדכון תוקף, תיוק, טיוטות, הודעה למיכאל. מה שאין לו פעולה, אין לו."),
    ("routines", "server", "פעולות", "הסוכנים המתוזמנים עובדים דרך אותן פעולות, עם אותם כללים, ומדווחים ליומן הסוכנים."),
    ("server", "db", "קריאה וכתיבה", "רק השרת מחזיק את מפתח המסד. כל כתיבה בודקת שדות, ולא מוחקת שורות."),
    ("server", "m365", "קבצים ומייל", "השרת קורא ומעביר קבצים ב-OneDrive (רק בתוך ניהול בטיחות), ומשאיר טיוטות לזרימות של Power Automate. כל כתיבה כזו נרשמת בגיליון Claude Log שבקובץ המפגעים, בסבב הבא של הקובץ."),
    ("assistant", "m365", "קריאה", "העוזר קורא מייל, יומן ותיקיות דרך מחבר Microsoft 365, בלי לכתוב בו."),
    ("vendors", "m365", "מיילים", "תסקירים, הצעות מחיר וחשבוניות מגיעים במייל, ונשמרים לתיקיית הנכנס."),
    ("assistant", "dev", "בקשת פיתוח", "כשחסר לעוזר כלי, הוא מבקש מהמפתח התורן. מה שיש לו כלי, הוא עושה בעצמו."),
    ("dev", "server", "פריסה מ-main", "כל שינוי עובר בדיקות ב-GitHub ומתמזג ל-main, ו-Cloudflare מפרסם אותו לבד."),
    ("michael", "dev", "שאלונים", "החלטות של מיכאל נשאלות בשאלון בשיחת הפיתוח, ונרשמות ב-DECISIONS."),
    ("app", "db", "נתונים", "המסכים קוראים וכותבים למסד לפי הרשאות המשתמש."),
    ("people", "app", "קיוסק והדרכה", "נאמנים מדווחים מפגעים, ועובדים קוראים וחותמים על הדרכות בטלפון."),
    ("michael", "app", "מסכים", "תפוגות, ציוד, NCR, סיורים והדרכות, במחשב ובטלפון."),
    ("m365", "michael", "טיוטות לשליחה", "כל מייל לאדם אחר יוצא רק ממיכאל: הסוכנים משאירים טיוטה ב-Drafts."),
    # 27/10/2026 (Michael: "do you see missing connections on the map?", and "do it: add the 5 lines")
    ("server", "whatsapp", "הודעות יוצאות", "תשובות העוזר, עדכון הבוקר ורשימת מחר יוצאים מהשרת למספר של העוזר, ומשם למיכאל."),
    ("app", "server", "צ'אט ו-AI", "הצ'אט באפליקציה, ניתוחי AI במסכים ודיווחי הקיוסק עוברים בשרת, שמחזיק את המפתחות."),
    ("routines", "m365", "קריאת מייל ותיקיות", "תיוק המיילים, בדיקת התוקף ורכז המסמכים קוראים מייל ותיקיות דרך מחבר Microsoft 365."),
    ("dev", "db", "מיגרציות", "שיחת הפיתוח מריצה מיגרציות ישירות במסד (Supabase MCP), ומאמתת לפני שמסמנת בוצע."),
    ("server", "people", "מיילים וקישורים", "מייל שבועי למנהלי המחלקות, קישורי הדרכה לעובדים, וקישור רשימת העבודות לשישי לאחזקה (רביעי 18:00, אחרי אישור מיכאל) יוצאים מהשרת."),
]
FIXED = {
    "michael": [("וואטסאפ", "הערוץ העיקרי מול העוזר"), ("Claude Duet", "עוזר יזום של Anthropic באפליקציה נפרדת (מ-13/12/2026): קורא את המסד ואת 365 בלבד, לא מחליף סוכן"), ("צ'אט באפליקציה", "/chat, אותו עוזר"), ("צפייה חיה ב-/chat", "לשונית צפייה (20/12/2026): תמונה כל 2-3 שניות מהדפדפן של העוזר בענן, רק אחרי כניסה עם קוד, כפתור עצור, נמחקת בסיום ולכל היותר אחרי 15 דקות; עמוד עם שדה סיסמה לא מצולם"), ("לשונית היום ב-/chat", "מחכה לי (עם בצע), הסוכנים עכשיו, הבא; רשומה משותפת `waiting`"), ("ישיבת סוכנים ב-/chat", "לשונית ישיבה: משבצת לכל סוכן, פתיחה בקול מהנתונים (מוכנה ב-07:00), שאלה בקול ותשובה בקול; קריאה בלבד; שיחה חיה כמו זום (Gemini Live, אסימון זמני, עד 10 דקות, `meet_live`)"), ("משרד הסוכנים", "ארטיפקט: שולחן לכל סוכן"),
                ("שאלונים", "החלטות בשיחות הפרויקט ובשיחת הפיתוח"), ("Outlook", "שולח בעצמו את הטיוטות")],
    "whatsapp": [("המספר של העוזר", "08-6808365, Cloud API"), ("תבנית עדכון", "safety_assistant_update"), ("עדכון בוקר", "יוצא מהשרת כל בוקר א'-ה'; בראשון גם מה שנשמר בשישי-שבת, ובכל בוקר מה שנשמר בלילה (22:00-07:00); עד 3 פריטי \"מחכה לאחר\" שהשתתקו 7 ימים")],
    "assistant": [("מחברת הלמידה", "תיקונים והעדפות של מיכאל; כל שורה [אמר] או [הוסק] ונושא, והוסק לא פועל עד אישור; פעם בשבוע השרת שואל \"הבנתי נכון?\", והמאמן בודק 10 כללים מול המקור שלהם (חלימה)"), ("מפתח סעיפים", "נוהל או תקן: מספר סעיף, כותרת ועמוד; העוזר קורא את הסעיף מהקובץ החי ומצטט"), ("פקודות במילה אחת", "סכם, תחקיר, שיחה, מה ישבר, נגד, החלט, שאלות, עדיפות, נוהל, הדרכה, השווה: מילה בתחילת ההודעה וחומר אחריה"), ("תשובה קולית", "הודעה קולית ממיכאל = התשובה גם בקול, בקול של ההדרכה (Gemini), אחרי הטקסט"), ("פרוטוקול מהקלטה", "הקלטת ישיבה בתיקייה: תמלול, טיוטת פרוטוקול, ומשימות אחרי \"בצע\""), ("הסתרת פרטים", "עותק של Excel או Word עם \"עובד N\" במקום שמות; המפתח לא יוצא מהתיקייה"), ("הבטחות ומעקב", "בדיקה חוזרת בשעה שקבע"), ("Teams והתנגשויות ביומן", "קריאה בלבד: מה מחכה למיכאל ב-Teams, והשרת משווה שעות ביומן (cal_clash)"), ("פתוחים עם מצב", "שתי רשימות: מחכה לי ומחכה לאחר, עם בעבודה ונסגר; נסגר רק כשנראה במקור; סריקת המיילים והפרוטוקול מציעים, ומיכאל בוחר במספרים; \"עוד לא עד תאריך\" (לא בפריט בטיחות), ושורת עומס בסיכום חמישי"), ("מייל ממי שמחכים לו", "קובץ חדש ממייל (זרימה 1) כשמשהו מחכה לאחר (קישור קבלן, מחכה לאחר, הצעת מחיר): השרת מעיר את העוזר מיד לבדוק ולעדכן; בלי שליחה ובלי לעקוף בצע; לא בלילה ובסוף שבוע (21/12/2026)"), ("מה חסר לקבלן", "ctr_docs_check (25/12/2026), קריאה בלבד: בקשת הקבלן מול טבלת המסמכים של מיכאל, המרשם, העובדים בגובה ותיקיית הקבלן; תקין, חסר, פג או לא תואם, ועד 5 שאלות לקבלן; השאלות למיכאל, לקבלן רק טיוטה שהוא שולח"), ("תוקף חוק ותקן רשמי", "law_check מול מאגר הכנסת (חוקים ופקודות, לא תקנות) ו-std_check מול רשימת התקנים הרשמיים של משרד הכלכלה (31/12/2026); קריאה בלבד"), ("פירוק היתר לתנאים", "העוזר קורא היתר, מחזיר רשימת תנאים עם עמוד ומועד, ורק אחרי בצע פותח משימה לכל תנאי (31/12/2026)"), ("דף קבלן", "מחכה ממנו, מחכה לו ומה סוכם, מכרטיס הפריט ובדיקת המסמכים (31/12/2026)"), ("רשימת מחר", "א'-ד' ב-15:00; ביום חמישי סיכום שבוע במקומה; שורת אזהרה רק כשלקבלן או לציוד שביומן של מחר אין אישור בתוקף (cal_warn)"), ("הגדרות ההודעות היזומות", "מיכאל כותב לעוזר \"בלי רשימת מחר השבוע\" או \"תפוגות רק פעם בשבוע\", ולוחץ \"בצע\" על ההגדרה המדויקת; השרת מכבד אותה בעדכון הבוקר, ברשימת מחר, בסיכום השבוע, בתפוגות ובתזכורות. דחוף ובטיחות יוצאים תמיד. \"הגדרות הודעות\" מציג את המצב"), ("הוראות קבע", "מיכאל קובע בוואטסאפ בדיקה שחוזרת (\"כל יום ראשון ב-08:00 מצב ההיתרים\"); השרת מנסח את השאלה ורק \"בצע\" שלו שומר; עד 10 פעילות, שקט כשאין מה לדווח, ביטול במילה; ההוראה רק קוראת ומדווחת למיכאל (standing_ask, standing_add, standing_list, standing_cancel)"), ("וואטסאפ לאנשים", "מהמספר של העוזר, לפי בקשה או לפי לוז; נמען ונוסח מאושרים ב\"בצע\" על השאלה המדויקת, המתג כבוי כברירת מחדל, תבנית מאושרת ב-Meta בלבד (people_msg_ask, people_msg_do, people_msg_list, people_msg_stop)"), ("תור החלטות שבועי", "בסיכום השבוע של יום חמישי: מה שמחכה להחלטה של מיכאל (רעיונות, STATUS, הערות סוכנים); \"<מספר> בצע\" עובר לפיתוח (19/12/2026)")],
    "dev": [("הפרויקט תפוגן", "מ-28/12/2026: המקום שבו מיכאל עובד. שיחת ניהול אחת, ולכל משימה שיחה משלה; התזכורות שלו רצות משם"), ("הצ'אט הראשי", "השיחה הקודמת של מיכאל, פתוחה עד סוף המעבר לפרויקט"), ("GitHub", "mishaf1988-lgtm/tfugen-safety"), ("בדיקות", "harness ב-8 קבוצות לכל PR; מ-17/11/2026 ארבעה כללים: בדיקה ששונתה עם הקוד מוצהרת, צילום מסך בטלפון לשינוי באפליקציה, עצירה אחרי 3 כשלונות, רשימת בדיקות לא יציבות"),
            ("hooks", "שומרים על החוקים בכל פעולה"), ("skills", "הידע של הפרויקט")],
    "server": [("wa-hook", "מקבל הודעות וואטסאפ (הודעה קולית מתומללת כשהיא מגיעה), ואישורי מסירה: הודעה למיכאל שלא נמסרה הולכת למייל שלו; תשובה של מיכאל לשאלה של הפיתוח חוזרת לבד לפיתוח המיידי"), ("wa-morning", "שעון כל 5 דקות: עדכון בוקר, הבטחות, הוראות קבע, סריקות, בדיקת המצגת בבוקר הישיבה, סיכום חשבוניות ודוח מה באמת בשימוש ביום העבודה הראשון בחודש. אירוע חדש ב-inc = וואטסאפ אחד מיד (גם בשישי-שבת, בלי תיאור ובלי שמות). בקשת טיוטה שזרימה 3 לא דיווחה עליה 15 דקות = וואטסאפ אחד, ועוד אחד כשחזרה (לא בלילה ובשישי-שבת). שישי-שבת: הודעות יזומות נשמרות לראשון"), ("od-read", "קריאת קבצים מ-OneDrive"),
               ("OCR", "קריאת סריקות ותמלול הודעות קוליות, חינמי (Workers AI)"), ("claude.js", "ה-AI באפליקציה"),
               ("registry", "קבלן מול פנקס הקבלנים הרשומים ומרשם האסבסט (data.gov.il), בכרטיס הקבלן; בדיקה שבועית שהאתר עונה, תקלה במייל השבועי"),
               ("works", "רשימת העבודות לשישי: קישור לאחזקה, היתרים לאישור, אישורים מצורפים, סגירה מהטלפון; הרשאה חתומה (PDF) לכל עבודה שאושרה, מתויקת בתיקייה 18 ונשלחת במייל; מייל ברביעי (גם מכפתור באפליקציה, רק מיכאל), תזכורות בחמישי ובראשון"),
               ("ctr-link", "קישור לקבלן: פרטים, מסמכים לפי העבודות ותיאור העבודה, הוראות 146.03 בדף ושורה לכל עובד עם חתימה באצבע באותו טלפון; טופס 146.03 ממולא וחתום (Word ו-PDF) לתיקיית הקבלן ולמייל של מיכאל, וכל עובד נרשם כחותם על ההוראות; אחרי השליחה מיכאל מאשר בוואטסאפ (בצע/לא), הקבלן נכנס למרשם הקבלנים לשנה או עד סוף העבודה, ו-30 יום לפני סוף השנה מגיע קישור חדש"),
               ("ctr-req", "עצירת מפעל (11/12/2026): קישור קבוע למזמין עבודה (מנהל פרויקט) שרושם קבלן ומקבל קישור לקבלן ממולא, עם כפתור שליחה בוואטסאפ ובמייל מהטלפון שלו; רואה את הקבלנים שלו ומה כל אחד השלים. העוזר יוצר קישור מזמין (ctr_req_link), קישורים מרשימה של מיכאל (ctr_batch) וסוגר קישור (ctr_req_off); כל בוקר אחרי העדכון מיכאל מקבל תמונת מצב של האירוע וקישור לדף מלא (מי הזמין, מה חסר, מי חתם, מה בתוקף); בתאריכי העצירה היתר עבודה (works) לא מאושר לקבלן לא מאושר או לעובד שלא חתם. מ-20/12/2026 נשמר גם מצב המסירה של הוואטסאפ לכל קבלן, ותמונת המצב אומרת אצל מי ההודעה לא הגיעה לטלפון. מ-20/12/2026 המזמין מקבל כל ראשון בבוקר דוח שבועי (טבלה, שורה לכל קבלן: סטטוס, עובדים שחתמו, מה חסר, קישור לדף המלא) מהתיבה של מיכאל, בלי טיוטה, עם העתק לכתובת ששמורה אצלו (ctr_req_cc), במקום המייל כל יומיים; דוח ראשון מיד ב-ctr_req_report. מ-22/12/2026 העוזר יכול להשהות את התזכורות לקבלן אחד עד תאריך (ctr_rem_from), למשל עד שבועיים לפני העבודה"),
               ("maint-hook", "חיבור למוקד האחזקה של המפעל: ליקוי פתוח שהאחראי עליו אחזקה או חשמל נפתח שם לבד כקריאה, מיד כשהוא נרשם; קריאה שנסגרה במוקד נרשמת בהערות הליקוי ומיכאל מקבל הודעה, והליקוי נשאר פתוח עד שהוא בודק בשטח; כבוי עד שמגיעים המפתחות ממהנדס המפעל"),
               ("gemini_ask", "Gemini קורא, מסכם ומתרגם נהלים ותקנות במקום Claude, כדי לחסוך טוקנים (23/11/2026): רק מנהלים, תקנות, תקנים והדרכות עד שמיכאל מאשר שהמפתח בחיוב; השרת לא שולח ת.ז., טלפון, מייל, מילה רפואית או שם עובד; עד 50 קריאות ביממה; כל סיכום חוזר עם ציטוטים שהשרת בדק מול המקור; כישלון = חוזרים ל-Claude"),
               ("tapugan-clock", "השומר החיצוני (14/12/2026): Worker נפרד ב-Cloudflare, כל 5 דקות בודק את האתר, את המסד ואת השומר הפנימי (watch-health); הודעה בוואטסאפ בנפילה ובחזרה, טקסט ואז תבנית (Meta חוסם תבנית לפעמים, 131049), עד אחת מכל סוג בשעה, זיכרון ב-KV; ושואל את delivery-health: 2 הודעות או יותר שלא נמסרו ולא כוסו = מייל למיכאל דרך Outlook, פעם בשעה"),
               ("site-up", "בדיקה מבחוץ ב-GitHub כל 15 דקות: האתר לא עונה = מייל מ-GitHub למיכאל, והודעה בוואטסאפ")],
    "db": [],
    "m365": [("Outlook", "מייל נכנס ויוצא, טיוטות בלבד"), ("OneDrive", "ניהול בטיחות: תסקירים, נהלים, טפסים, ו-00_חשבוניות (ספר החשבוניות וקובץ לכל חשבונית לפי חודש)"), ("יומן", "קריאה; הזזה וזימון אחרי \"בצע\"")],
    "app": [("תפוגות וציוד", "מה פג ומה קרוב"), ("NCR", "אי-התאמות ופעולות מתקנות"), ("קיוסק נאמנים", "דיווח מפגעים בלי כניסה"),
            ("הדרכה שבועית", "קריאה וחתימה בטלפון"), ("דף חתימות למנהל", "קישור למנהל מחלקה: מי לא חתם, חתימה בטלפון וסימון לא רלוונטי"), ("טופס קליטה", "08.02.01 והצהרת ציוד; קליטה עם ציוד שלא יצאה תקינה = וואטסאפ למיכאל; במייל הקליטה קישור לתיקון פרטים, ציוד ומסמכים (עם קוד משאבי אנוש)")],
    "people": [("נאמני בטיחות", "מדווחים מפגעים"), ("עובדים", "הדרכה וקליטה"), ("מנהלי מחלקות", "מייל שבועי"), ("רכש והנה\"ח", "הזמנות וחשבוניות")],
    "vendors": [("בודקים מוסמכים", "תסקירי ציוד"), ("ספקים", "הצעות מחיר וחשבוניות"), ("קבלנים", "הרשאות עבודה")],
}
DB_LABELS = {"docs": "מסמכים ותוקף", "equip_inspections": "ציוד ותסקירים", "tr": "הדרכות", "ppe": "ציוד מגן", "ctr": "קבלנים", "tasks": "משימות",
             "leg": "חקיקה", "ncr": "אי-התאמות", "trustee_reports": "דיווחי נאמנים", "toolbox_talks": "הדרכות שבועיות", "server_state": "מצב הסוכנים",
             "tour_hazards": "ליקויי סיור", "near_miss": "כמעט תאונה", "inc": "אירועים",
             "med": "בדיקות רפואיות", "hearing_tests": "בדיקות שמיעה", "toolbox_reads": "קריאות הדרכה", "ptw": "היתרי עבודה", "hzm": "חומרים מסוכנים", "train_plan": "תכנית הדרכות שנתית", "wst": "יומן פסולת", "auds": "מבדקים", "drl": "תרגילים", "rsk": "סיכונים", "env": "ניטור סביבתי", "ins": "סיורים"}
# 28/10/2026 (Michael in the questionnaire: "do it: 5 families and a weekly clock"): the agents in five families, so the ring
# of 30 labels reads. Keyed by the doc's stem (routine-<stem>.md); anything not listed falls back by zone.
FAMILY = {
    "mail-filing": "תיוק ותוקף", "validity": "תיוק ותוקף", "od-scan": "תיוק ותוקף", "coa": "תיוק ותוקף",
    "supplier-followup": "תיוק ותוקף", "quotes": "תיוק ותוקף", "mail-triage": "תיוק ותוקף",
    "researcher": "למידה ומחקר", "radar-learn": "למידה ומחקר", "inventor": "למידה ומחקר", "retro": "למידה ומחקר",
    "preferences": "למידה ומחקר", "anthropic-news": "למידה ומחקר", "chat-quality": "למידה ומחקר", "stop-goal": "למידה ומחקר", "nevo-versions": "למידה ומחקר", "radar": "למידה ומחקר",
    "compliance": "דוחות ותוכן", "factory-trends": "דוחות ותוכן", "inspector": "דוחות ותוכן", "talk-field": "דוחות ותוכן",
    "talk-publish": "דוחות ותוכן", "additions-log": "דוחות ותוכן", "marketing": "דוחות ותוכן",
    "office": "תקשורת ומשרד", "chat-relay": "תקשורת ומשרד", "cowork-queue": "תקשורת ומשרד", "cowork-check": "תקשורת ומשרד",
    "rotation": "תקשורת ומשרד", "wa-assistant": "תקשורת ומשרד", "worker-now": "תקשורת ומשרד",
    "quality": "בקרה ופיתוח", "staging-e2e": "בקרה ופיתוח", "dev-runner": "בקרה ופיתוח", "dev-fire": "בקרה ופיתוח", "map-lights": "בקרה ופיתוח", "main-chat": "בקרה ופיתוח",
}
# 25/12/2026 (integration matrix, gap 14): tables that are not in TABLES of routine-db.js on purpose and still belong on the
# map. emp: the agents get names and department only (emp_names); IDs, phones and mails never leave the server.
DB_EXTRA = [("emp", "עובדים (רשומות)", "טבלה emp: רשומות העובדים. לסוכנים רק שם ומחלקה (emp_names); ת\"ז, טלפון ומייל לא יוצאים מהשרת")]
M365_TOOLS = ["outlook_email_search", "read_resource", "sharepoint_search", "sharepoint_folder_search", "outlook_calendar_search"]


def card_text(data):
    """card.md: '## <zone>' then '- <part>: <what>' per part. Generated, never edited by hand."""
    zones = {z["id"]: z["name"] for z in data["zones"]}
    out = ["# מה קיים במערכת (נוצר מ-build-map.py, לא לערוך ביד)", ""]
    for zid in [z["id"] for z in data["zones"]]:
        parts = [n for n in data["nodes"] if n["zone"] == zid]
        if not parts:
            continue
        out.append("## " + zones[zid])
        for n in parts:
            w = re.sub(r"\s+", " ", str(n.get("what") or "")).strip()
            out.append("- " + n["name"] + (": " + w[:160] if w else ""))
        out.append("")
    return "\n".join(out)


def card_short(text, limit=1600):
    """The first-screen form: '<zone>: part, part, ...' per zone, cut to limit characters."""
    lines, zone, names = [], None, []
    for l in text.split("\n"):
        if l.startswith("## "):
            if zone:
                lines.append(zone + ": " + ", ".join(names))
            zone, names = l[3:], []
        elif l.startswith("- ") and zone:
            names.append(l[2:].split(":")[0])
    if zone:
        lines.append(zone + ": " + ", ".join(names))
    t = "\n".join(lines)
    return t if len(t) <= limit else t[:limit - 3] + "..."

# 31/12/2026: an agent whose log name is not its file's name; without this its light reads "no report" while it reports daily.
REPORTS_AS = {"quota": "main-chat"}


def doc_key(doc, name):
    """The name an agent reports under in agent_log, normalised: routine-mail-filing.md -> mail-filing, retro-prompt.md -> retro.
    The page normalises the log's names the same way (key() in template.html)."""
    m = re.search(r"([\w-]+)\.md", doc)
    if m:
        k = re.sub(r"^routine-", "", re.sub(r"-prompt$", "", m.group(1)))
        return REPORTS_AS.get(k, k)
    if "cowork-queue" in doc:
        return "cowork-queue"
    return "radar" if "רדאר" in name else ""


def doc_facts(doc, ops):
    """What the agent's own instructions file says it does: the server's operations it names, whether it reads Microsoft 365,
    and whether it writes the agent log (agent-common.md "סגירה"; a few say on purpose that they do not)."""
    m = re.search(r"((?:marketing/)?[\w-]+\.md)", doc)
    path = m and os.path.join(ROOT, "project-files", m.group(1))
    if not path or not os.path.exists(path) or "safety-platform" in doc:
        return {"ops": [], "m365": False, "reports": None}
    t = open(path, encoding="utf-8").read()
    silent = bool(re.search(r"לא כותב בלוג|ולא כותב בו", t))
    return {"ops": [o for o in ops if re.search(r"(?<![a-z_])" + o + r"(?![a-z_])", t)],
            "m365": any(x in t for x in M365_TOOLS), "reports": (not silent) and ("agent-common" in t or "agent_report" in t)}


def short(name):
    n = re.split(r"\(|:(?!\d)", name)[0].strip()
    return (n[:44] + "...") if len(n) > 47 else n


def routines(ops=None):
    ops = ops if ops is not None else server_ops()
    out = []
    for line in open(os.path.join(ROOT, "project-files", "ACCOUNT-INVENTORY.md"), encoding="utf-8"):
        if not line.startswith("| `trig_"):
            continue
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        tid, name, when, doc = c[0].strip("`"), c[1], c[2], c[3]
        if name.startswith("כבוי") or "חד-פעמי" in name:
            continue
        # the worker on demand does the assistant's tasks (reads mail and folders), so it sits with the assistant (27/10/2026)
        zone = "assistant" if re.search(r"wa-assistant|worker-now", doc) else "dev" if "dev-" in doc else "routines"
        key = doc_key(doc, name)
        when = re.sub(r"`", "", when)
        n = {"id": tid, "zone": zone, "name": short(name), "what": name[:200] if short(name) != name else "",
             "when": re.split(r" \(", when)[0][:60], "when_full": when[:200], "doc": re.sub(r"`", "", doc)[:80],
             "key": key, "family": FAMILY.get(key, "בקרה ופיתוח" if zone == "dev" else "תקשורת ומשרד" if zone == "assistant" else "תקשורת ומשרד")}
        n.update(doc_facts(doc, ops))
        out.append(n)
    return out


def flows():
    out, on = [], False
    for line in open(os.path.join(ROOT, "project-files", "ACCOUNT-INVENTORY.md"), encoding="utf-8"):
        if line.startswith("### Power Automate"):
            on = True
            continue
        if on and line.startswith("#"):
            break
        if on and line.startswith("| ") and not line.startswith("| זרימה") and not line.startswith("|---"):
            c = [x.strip() for x in line.strip().strip("|").split("|")]
            out.append({"zone": "m365", "name": "זרימה: " + short(c[0]), "what": c[2][:200], "when": c[1][:120]})
    return out


def server_ops():
    src = open(os.path.join(CODE, "functions", "api", "routine-db.js"), encoding="utf-8").read()
    return sorted(set(re.findall(r"body\.op === '([a-z_]+)'", src)))


def tables():
    src = open(os.path.join(CODE, "functions", "api", "routine-db.js"), encoding="utf-8").read()
    m = re.search(r"export const TABLES = \[([^\]]*)\]", src)
    return re.findall(r"'([a-z_]+)'", m.group(1)) if m else []


def build():
    nodes = [{"zone": z, "name": n, "what": w} for z, items in FIXED.items() for n, w in items]
    ops = server_ops()
    nodes.append({"zone": "server", "name": "routine-db", "what": str(len(ops)) + " פעולות שהסוכנים מותרים בהן: " + ", ".join(ops)})
    for t in tables():
        nodes.append({"zone": "db", "name": DB_LABELS.get(t, t), "what": "טבלה " + t})
    nodes += [{"zone": "db", "name": n, "what": w} for t, n, w in DB_EXTRA if t not in tables()]
    nodes += routines(ops) + flows()
    return {"zones": [{"id": i, "name": n, "kind": k, "what": w} for i, n, k, w in ZONES],
            "edges": [{"from": a, "to": b, "label": l, "what": w} for a, b, l, w in EDGES], "nodes": nodes,
            "families": ["תיוק ותוקף", "למידה ומחקר", "דוחות ותוכן", "תקשורת ומשרד", "בקרה ופיתוח"]}


if __name__ == "__main__":
    data = build()
    js = json.dumps(data, ensure_ascii=False, indent=1)
    open(os.path.join(HERE, "data.json"), "w", encoding="utf-8").write(js + "\n")
    tpl = open(os.path.join(HERE, "template.html"), encoding="utf-8").read()
    open(os.path.join(HERE, "system-map.html"), "w", encoding="utf-8").write(tpl.replace("/*DATA*/null", json.dumps(data, ensure_ascii=False)))
    # 31/10/2026 (Michael: "how do I make you not forget data? find an efficient way", then "do it" on all three): a card
    # of everything that exists, one line per part, for session-start.py (short form, first thing in every conversation),
    # for live-check.py (a "do it" option that matches a part) and for the WhatsApp assistant (routine-wa-assistant.md 0b4).
    open(os.path.join(HERE, "card.md"), "w", encoding="utf-8").write(card_text(data))
    print("zones %d, parts %d (%d agents), flows %d" % (len(data["zones"]), len(data["nodes"]), sum(1 for n in data["nodes"] if "id" in n), sum(1 for n in data["nodes"] if n["name"].startswith("זרימה"))))

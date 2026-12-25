# Confined space entry training deck for maintenance, wastewater-plant workers and contractors (19/11/2026, Michael's
# questionnaire: light look, field Hebrew, ~15 slides, lessons from our own events, quiz, six rules, interesting to
# teach: opening story, discussion questions, one exercise, real pictures). Roles only, no names or phone numbers.
# 19/11/2026 Michael in the questionnaire: at our factory only certified contractors enter pits and tanks; factory workers do not.
# Usage: python3 confined_deck.py <out.pptx> <logo.jpg>
# Sources read on 19/11/2026:
#   - Nevo 74793 (פקודת הבטיחות בעבודה [נוסח חדש], תש"ל-1970) via routine-db source_read, full text (cut=False):
#     sections 88, 89, 90, 91, 92, 93, 94, 99 read word by word. The ordinance gives NO gas numbers (no oxygen
#     percentage, no ppm); the only numbers in the chapter are the manhole sizes of section 90.
#   - OneDrive 18_עבודות בסיכון גבוה/01_הרשאת עבודה והרשאת בטיחות/תבניות לעובדי אחזקה/
#       "2026-06-24 - הרשאת בטיחות - תבנית לעובדי אחזקה.docx" (the block "עבודות בחלל מוקף" and the note on
#       non-routine work) and "2026-06-24 - הרשאת עבודה - תבנית לעובדי אחזקה.docx" (drain/flush before opening a
#       tank, LOTO of every energy source and zero-energy check, locks removed only when everyone is away).
#   - The app's work permit: functions/api/works.js GAS_LIMITS (o2 19.5-23.5, lel <10, h2s <10, co <25) and
#     DECISIONS.md 05/11/2026 (gas test, attendant and rescue-plan line required before approval; thresholds chosen by
#     Michael: "נבחר: מומלץ"), DECISIONS 16/11/2026 documents per work (contractor: confined space training).
#   - OneDrive 12_תאונות ואירועים/תאונות עבודה/2026/<event folder 29.10.2026>: the investigation PDF (form 32.02,
#     29/10/2026) and the photo "סיור 29.10 תמונה 3 - מיכל פתוח.jpg". The event is NOT a confined space entry and the
#     balance tank is in fries production (under the surge tank), not at the wastewater plant: it is used as the
#     isolation lesson (flow restarted from the control room while the worker was still there).
#   - OneDrive 07_איכות סביבה/שפכים ומים/"2024-11 - סקר שפכים - טלטק (18 עמ).pdf": grease trap pit 43.5 m3
#     (underground, fryer wastewater), sand pit 3.5x2 m and about 2.7 m deep, two collection pits, equalisation tank
#     150 m3, flocculation tank 9 m3 with a mixer.
#   - OneDrive 15_תיק ניהול הבטיחות ונהלים/תיק מפעל/"תיק מפעל - 31.03.2026.pdf": 4 frying-oil tanks of 20 m3 each,
#     heavy fuel oil tank 54 m3, diesel tanks, steam boilers.
#   - Factory DB (routine-db select): inc acc26-25 (hot oil, verbal confirmation only), acc24-5 (fell into a pit);
#     tour_hazards th-32 (sewer manhole covered with an iron panel), th-3 (open trench under the fryer),
#     tasks inv-a261029-proc (balance tank cleaning procedure, still open). No near_miss row on tanks, pits or gases.
# Left out on purpose: silos and the fryer itself as confined spaces (no factory document says anyone enters them),
#   the share of rescuers among the dead and "21% oxygen in air" (no source read), how often to re-test during the
#   work (no factory rule), the emergency phone numbers, and the external "חלל מוקף" deck in the training archive
#   (generic, not ours). The "what to watch for" column on slide 6 is general professional knowledge, not a factory
#   risk survey. The factory has no written confined space procedure and no list of its confined spaces: Michael decides.
# Pictures: project-files/decks/img/confined/ (credits.json). Four from Openverse (CC BY 2.0), one general picture made in code
#   (img/placeholder.py; since 25/12/2026 no factory photo is kept in the public repo).
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deck_lib import *

out, logo = sys.argv[1], sys.argv[2]
IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img', 'confined')
D = Deck(logo, 'כניסה למקום מוקף  |  תעשיות תפוגן  |  19/11/2026')
LAW = 'פקודת הבטיחות בעבודה (נוסח נבו)'
PS = 'הרשאת בטיחות לעובדי אחזקה, 24/06/2026'
PW = 'הרשאת עבודה לעובדי אחזקה, 24/06/2026'
APP = 'היתרי העבודה באפליקציה (החלטה 05/11/2026)'
WW = 'סקר שפכים 11/2024'
PF = 'תיק מפעל 31/03/2026'
DB = 'אירועים וסיורי מפגעים, מערכת הבטיחות'


def photo(s, f, x, y, w, h, credit):
    D.rect(s, x, y, w, h, fill='F7F9FA', line=BAND)
    D.pic(s, os.path.join(IMG, f), x + 0.06, y + 0.06, w - 0.12, h - 0.45)
    D.text(s, x, y + h - 0.37, w, 0.33, credit, size=9.5, color=GREY, align='c', anchor='m')


def ask(s, y, t, h=0.6):
    D.box(s, 0.6, y, W - 1.2, h, 'שאלה לדיון: ' + t, size=16.5, bold=True, fill=AMBER)


# 1 ---------------------------------------------------------------------------------------------------------------
D.cover('מקום מוקף: לא נכנסים בלי היתר',
        'מכלים, בורות ושוחות: איך נכנסים, ואיך יוצאים בחיים',
        ['הדרכה לעובדי האחזקה, למפעילי מתקן השפכים ולקבלנים',
         'תעשיות תפוגן בע"מ  |  מחלקת בטיחות ואיכות הסביבה  |  19/11/2026'])

# 2 ---------------------------------------------------------------------------------------------------------------
s = D.slide('מה נלמד היום')
parts = [('1', 'סיפור מהמפעל שלנו', 'מה קרה ב-29/10/2026, ומה זה מלמד על מיכל סגור'),
         ('2', 'מה זה מקום מוקף', 'איפה יש כאלה אצלנו, ולמה מתים שם'),
         ('3', 'לפני שנכנסים', 'היתר, ניתוק ונעילה, בדיקת גזים ואוורור'),
         ('4', 'בזמן העבודה ובחירום', 'השומר בפתח, וחילוץ בלי להיכנס'),
         ('5', 'מה קרה אצלנו', 'לקחים מהאירועים במפעל, תרגיל ובדיקת הבנה')]
for i, (n, t, d) in enumerate(parts):
    y = 1.5 + i * 1.07
    D.box(s, 11.6, y, 1.1, 0.93, n, size=34, bold=True, color='FFFFFF', fill=BLUE, align='c')
    D.box(s, 0.7, y, 10.75, 0.93, [(t, {'bold': True, 'size': 21, 'color': NAVY}), (d, {'size': 15})], fill=CARD, gap=2)

# 3 ---------------------------------------------------------------------------------------------------------------
s = D.slide('סיפור מהמפעל: 29/10/2026, 08:30', source='תחקיר תאונה, 29/10/2026',
            kicker='ייצור טוגנים, ליד מיכל האיזון')
D.steps(s, 4.6, 1.5, 8.15, [
    'עובד הולך לנקות צ\'יפס ליד מיכל האיזון, מתחת למיכל הגירה.',
    'הוא מבקש מחדר הבקרה לעצור את זרם המים. עוצרים.',
    'אחרי זמן מפעילים שוב. חשבו שהעובד כבר לא שם.',
    'הזרם מפיל את העובד. הוא נפגע ביד.',
], h=0.78, gap=0.13, size=16.5)
D.box(s, 4.6, 5.2, 8.15, 1.6, [
    ('שאלה לחדר', {'bold': True, 'size': 18, 'color': 'FFFFFF'}),
    ('מה היה חסר כאן? ומה היה קורה אם העובד היה בתוך מיכל סגור?', {'size': 17, 'color': 'FFFFFF'})], fill=RED)
photo(s, 'tank-placeholder.jpg', 0.6, 1.5, 3.75, 5.3, 'איור כללי: מיכל פתוח')

# 4 ---------------------------------------------------------------------------------------------------------------
D.section('1', 'המקום והסכנה', 'מה זה מקום מוקף, איפה הוא אצלנו, ולמה מתים שם')

# 5 ---------------------------------------------------------------------------------------------------------------
s = D.slide('מה זה מקום מוקף', source=LAW + ', סעיפים 88, 89, 90',
            kicker='בטופסי ההרשאה שלנו זה נקרא "חלל מוקף". זה אותו דבר')
D.box(s, 4.75, 1.5, 8.0, 1.35, [
    ('כך כתוב בחוק', {'bold': True, 'size': 17, 'color': 'FFFFFF'}),
    ('"חדר, תא, מכל, בור, מעבר לאדים, צינור או חלל מוקף כיוצא באלה"', {'size': 17, 'color': 'FFFFFF'})],
    fill=DBLUE)
D.box(s, 4.75, 2.98, 8.0, 0.8, 'החוק חל כשבפנים עלולים להיות אדים מסוכנים, שאדם לא יעמוד בהם.',
      size=16.5, fill=CARD)
signs = [('פתח צר', 'קשה להיכנס.\nקשה יותר לצאת.'),
         ('אוויר עומד', 'אין אוורור טבעי.\nגז נשאר בפנים.'),
         ('לא מקום עבודה', 'נכנסים רק לניקוי,\nלבדיקה או לתיקון.')]
for i, (t, d) in enumerate(signs):
    x = 4.75 + (2 - i) * 2.7
    D.box(s, x, 3.95, 2.6, 0.62, t, size=18, bold=True, color='FFFFFF', fill=IDX, align='c')
    D.box(s, x, 4.63, 2.6, 1.15, d.split('\n'), size=15.5, fill=CARD)
D.box(s, 4.75, 5.95, 8.0, 0.85, 'פתח אדם לפי החוק: לפחות 46 על 41 ס"מ, או עגול בקוטר 46 ס"מ.',
      size=16, bold=True, color=NAVY, fill=CARD, line=LINE)
photo(s, 'manhole.jpg', 0.6, 1.5, 3.95, 3.3, 'תמונה להמחשה: pasa47, CC BY 2.0')
D.box(s, 0.6, 4.95, 3.95, 1.85, [
    ('שלושה סימנים', {'bold': True, 'size': 17, 'color': NAVY}),
    ('פתח צר, אוויר עומד, ולא נבנה כדי לעבוד בו. ראית שלושה? עוצרים ושואלים.', {'size': 15})], fill=CARD)

# 6 ---------------------------------------------------------------------------------------------------------------
s = D.slide('איפה זה אצלנו', source=WW + '; ' + PF + '; פקודת הבטיחות, סעיף 94')
D.table(s, 4.45, 1.5, 8.3, [
    ['המקום', 'מה ידוע עליו', 'ממה נזהרים'],
    ['בור מפריד שומן', 'תת קרקעי, 43.5 מ"ק. שפכי המטגנות', 'חוסר חמצן, גז רעיל'],
    ['בור שיקוע חול', '3.5 על 2 מטר, עומק כ-2.7 מטר', 'נפילה, חוסר חמצן'],
    ['בורות אגירה ושוחות', 'קו השפכים המרכזי', 'גז רעיל, נפילה'],
    ['מיכל ויסות ומיכל הפתתה', '150 מ"ק ו-9 מ"ק. בהפתתה יש מערבל', 'חוסר חמצן, מערבל'],
    ['מיכלי שמן טיגון', '4 מיכלים, 20 מ"ק כל אחד', 'חוסר חמצן, החלקה'],
    ['מיכלי מזוט וסולר', 'מיכל המזוט: 54 מ"ק', 'אדים דליקים'],
    ['דוד קיטור בבדיקה פנימית', 'תא האש ומעבר הגזים', 'חום. רק אחרי שהתקרר'],
], [2.75, 3.35, 2.2], size=13.5, row_h=0.6)
photo(s, 'tank.jpg', 0.6, 1.5, 3.65, 2.55, 'תמונה להמחשה: KOMUnews, CC BY 2.0')
D.box(s, 0.6, 4.2, 3.65, 1.25, [
    ('לא בטוח אם זה מקום מוקף?', {'bold': True, 'size': 16, 'color': 'FFFFFF'}),
    ('שואלים את מנהל הבטיחות לפני שנכנסים.', {'size': 15, 'color': 'FFFFFF'})], fill=DBLUE)
D.box(s, 0.6, 5.6, 3.65, 1.2, [
    ('שאלה לדיון', {'bold': True, 'size': 16}),
    ('איפה עוד במחלקה שלך יש מקום כזה?', {'size': 15})], fill=AMBER)

# 7 ---------------------------------------------------------------------------------------------------------------
s = D.slide('למה מתים במקום מוקף', source=LAW + ', סעיף 89')
risks = [('אין חמצן', 'שפכים, בוצה ושמן "אוכלים" את החמצן.\nאין ריח ואין אזהרה.\nפשוט מתעלפים.'),
         ('גז רעיל', 'בוצה שנרקבת פולטת גז בריח של ביצה סרוחה.\nכשיש ממנו הרבה, כבר לא מריחים.'),
         ('גז דליק', 'אדי דלק במיכל מזוט או סולר.\nניצוץ אחד מספיק.')]
for i, (t, d) in enumerate(risks):
    x = 0.6 + (2 - i) * 4.1
    D.box(s, x, 1.5, 3.9, 0.72, t, size=21, bold=True, color='FFFFFF', fill=RED, align='c')
    D.box(s, x, 2.3, 3.9, 1.95, d.split('\n'), size=16.5, fill=CARD)
D.box(s, 0.6, 4.45, W - 1.2, 1.55, [
    ('ומי נפגע שני? החבר שקפץ פנימה להציל', {'bold': True, 'size': 20, 'color': 'FFFFFF'}),
    ('מה שהפיל את הראשון יפיל גם אותו. לכן לא נכנסים אחרי חבר.', {'size': 17, 'color': 'FFFFFF'})], fill=RED)
ask(s, 6.2, 'למה האף שלנו הוא לא גלאי גזים?')

# 8 ---------------------------------------------------------------------------------------------------------------
D.section('2', 'נכנסים בטוח, יוצאים בטוח', 'היתר, ניתוק ונעילה, בדיקת גזים, שומר בפתח וחילוץ')

# 9 ---------------------------------------------------------------------------------------------------------------
s = D.slide('בלי היתר אין כניסה', source=PS + '; ' + APP)
D.text(s, 4.75, 1.45, 8.0, 0.4, 'מה חייב להיות לפני הכניסה, לפי טופס ההרשאה:', size=16, bold=True, color=INK)
need = ['אחראי אחד שמונה לעבודה.',
        'הערכת סיכונים עם כל מי שנוגע בדבר.',
        'הדרכה לכל מי שנכנס ולשומר.',
        'היתר עבודה חתום לפני שמתחילים.',
        'כלים שמתאימים לסביבה נפיצה.',
        'ציוד מגן אישי.',
        'עזרה ראשונה וציוד חילוץ במקום.']
D.steps(s, 4.75, 1.9, 8.0, need, h=0.58, gap=0.115, size=15.5)
D.box(s, 0.6, 1.5, 3.95, 3.45, [
    ('בהיתר באפליקציה', {'bold': True, 'size': 18, 'color': 'FFFFFF'}),
    ('• בלי בדיקת גזים רשומה, אין אישור.', {'size': 15, 'color': 'FFFFFF'}),
    ('• רשום מי השומר בחוץ.', {'size': 15, 'color': 'FFFFFF'}),
    ('• רשומה תכנית חילוץ.', {'size': 15, 'color': 'FFFFFF'}),
    ('• קבלן מצרף אישור הדרכת מקום מוקף.', {'size': 15, 'color': 'FFFFFF'})], fill=DBLUE)
D.box(s, 0.6, 5.1, 3.95, 1.7, [
    ('אצלנו נכנס רק קבלן מוסמך', {'bold': True, 'size': 16.5, 'color': 'FFFFFF'}),
    ('עובדי המפעל לא נכנסים לבורות ולמיכלים. רק קבלן עם הציוד שלו ועם היתר.', {'size': 15, 'color': 'FFFFFF'})], fill=RED)

# 10 --------------------------------------------------------------------------------------------------------------
s = D.slide('מנתקים ונועלים כל מה שנכנס למיכל', source=PW + '; תחקירים 26/07/2026 ו-29/10/2026')
D.steps(s, 4.75, 1.45, 8.0, [
    'מודיעים למנהל המשמרת ולחדר הבקרה: נכנסים למיכל.',
    'עוצרים משאבות ומערבל במפסק הרגיל.',
    'סוגרים כל קו שנכנס: מים, שפכים, קיטור, כימיקלים.',
    'נועלים במנעול ותולים תג. המפתח אצל מי שנעל.',
    'מנקזים, שוטפים ומשחררים לחץ.',
    'בודקים בעיניים: הברז סגור, המערבל לא זז.',
    'מסירים מנעול רק כשכולם בחוץ והכלים יצאו.',
], h=0.64, gap=0.1, size=15.5)
D.box(s, 0.6, 1.45, 3.95, 3.5, [
    ('אישור בטלפון הוא לא ניתוק', {'bold': True, 'size': 18, 'color': 'FFFFFF'}),
    ('פעמיים השנה סמכנו על מילה מחדר הבקרה.', {'size': 15.5, 'color': 'FFFFFF'}),
    ('פעמיים נפגע עובד.', {'size': 15.5, 'color': 'FFFFFF', 'bold': True}),
    ('מי שבפנים מחזיק את המפתח. בלי המפתח שלו, אף אחד לא מפעיל.', {'size': 15, 'color': 'FFFFFF'})], fill=RED)
D.box(s, 0.6, 5.1, 3.95, 1.7, [
    ('שאלה לדיון', {'bold': True, 'size': 16}),
    ('כמה קווים נכנסים למיכל שאתה מנקה? איפה סוגרים כל אחד?', {'size': 15})], fill=AMBER)

# 11 --------------------------------------------------------------------------------------------------------------
s = D.slide('בדיקת גזים ואוורור', source=APP + '; פקודת הבטיחות, סעיף 91(2)')
D.table(s, 4.75, 1.5, 8.0, [
    ['מה מודדים', 'מתי מותר להיכנס'],
    ['חמצן', 'בין 19.5% ל-23.5%'],
    ['גז דליק (LEL)', 'פחות מ-10% מהגבול התחתון'],
    ['מימן גופרתי (H2S)', 'פחות מ-10 ppm'],
    ['פחמן חד-חמצני (CO)', 'פחות מ-25 ppm'],
], [3.6, 4.4], size=16, row_h=0.56)
cards = [('לפני', 'מודדים מבחוץ:\nלמעלה, באמצע ולמטה.'),
         ('רושמים', 'ערכים, שעה ושם הבודק.\nבלי זה אין אישור.'),
         ('בזמן העבודה', 'הגלאי דולק בפנים.\nצפצף? יוצאים מיד.'),
         ('אוורור', 'מאווררים לפני,\nוכל זמן העבודה.')]
for i, (t, d) in enumerate(cards):
    x = 4.75 + (3 - i) * 2.02
    D.box(s, x, 4.5, 1.94, 0.6, t, size=16, bold=True, color='FFFFFF', fill=IDX, align='c')
    D.box(s, x, 5.16, 1.94, 1.64, d.split('\n'), size=14, fill=CARD)
photo(s, 'gas-test.jpg', 0.6, 1.5, 3.95, 3.35, 'תמונה להמחשה: OregonDOT, CC BY 2.0')
D.box(s, 0.6, 5.0, 3.95, 1.8, [
    ('ערך אחד מחוץ לטווח', {'bold': True, 'size': 18, 'color': 'FFFFFF'}),
    ('לא נכנסים. מאווררים, ומודדים שוב.', {'size': 16, 'color': 'FFFFFF'})], fill=RED)

# 12 --------------------------------------------------------------------------------------------------------------
s = D.slide('השומר בפתח', source=LAW + ', סעיף 91(2); ' + APP)
att = [('נשאר בפתח', 'כל הזמן. לא הולך להביא כלי, ולא עוסק בדבר אחר.'),
       ('שומר קשר', 'רואה או שומע את מי שבפנים, כל הזמן.'),
       ('מחזיק את החבל', 'עד שבדיקה מראה שאין גז: הנכנס חגור, וקצה החבל ביד של השומר.'),
       ('סופר', 'יודע מי נכנס ומי יצא.'),
       ('מזעיק', 'משהו לא בסדר? קורא לעזרה, ומושך בחבל.')]
for i, (t, d) in enumerate(att):
    y = 1.5 + i * 0.9
    D.box(s, 10.2, y, 2.55, 0.78, t, size=17, bold=True, color='FFFFFF', fill=IDX, align='c')
    D.box(s, 4.75, y, 5.35, 0.78, d, size=15, fill=CARD)
D.box(s, 4.75, 6.02, 8.0, 0.78, 'והשומר לא נכנס. אף פעם.', size=20, bold=True, color='FFFFFF', fill=RED)
photo(s, 'tripod.jpg', 0.6, 1.5, 3.95, 5.3, 'תמונה להמחשה: Georgia National Guard, CC BY 2.0')

# 13 --------------------------------------------------------------------------------------------------------------
s = D.slide('תרגיל בזוגות: מה עושים קודם?', kicker='2 דקות בזוגות, ואז עוברים על זה יחד')
D.box(s, 0.6, 1.5, W - 1.2, 1.15, [
    ('אתה השומר בפתח של בור. החבר שבפנים הפסיק לענות.', {'bold': True, 'size': 21, 'color': 'FFFFFF'}),
    ('לפניכם חמש פעולות. סדרו אותן לפי הסדר. אחת מהן אסורה: איזו?', {'size': 16.5, 'color': 'FFFFFF'})], fill=DBLUE)
acts = [('א', 'מפעיל מאוורר ומכניס אוויר נקי'),
        ('ב', 'נכנס מהר להוציא אותו'),
        ('ג', 'מזעיק עזרה ומודיע למנהל המשמרת'),
        ('ד', 'מושך אותו החוצה בחבל'),
        ('ה', 'מחכה לצוות שאומן, עם מכשירי נשימה')]
for i, (n, t) in enumerate(acts):
    y = 2.85 + i * 0.8
    D.box(s, 11.95, y, 0.8, 0.68, n, size=22, bold=True, color='FFFFFF', fill=BLUE, align='c')
    D.box(s, 0.6, y, 11.2, 0.68, t, size=17.5, fill=CARD)

# 14 --------------------------------------------------------------------------------------------------------------
s = D.slide('חילוץ בלי להיכנס', source=LAW + ', סעיפים 91(1), 92')
D.steps(s, 4.75, 1.5, 8.0, [
    'לא נכנסים. גם אם זה החבר הכי טוב שלך.',
    'מזעיקים עזרה, ומודיעים למנהל המשמרת.',
    'מושכים בחבל מבחוץ. בשביל זה הוא חגור.',
    'מכניסים אוויר נקי במאוורר.',
    'נכנס רק מי שאומן, עם מכשיר נשימה, ועם שומר בפתח.',
], h=0.74, gap=0.12, size=16)
ask(s, 6.2, 'איפה הציוד הזה אצלנו, ומי אומן להשתמש בו?')
s2 = s
D.box(s2, 0.6, 1.5, 3.95, 4.5, [
    ('מה החוק דורש שיהיה מוכן', {'bold': True, 'size': 17, 'color': 'FFFFFF'}),
    ('• מכשיר נשימה ומכשיר הנשמה.', {'size': 15, 'color': 'FFFFFF'}),
    ('• חבלים וחגורות.', {'size': 15, 'color': 'FFFFFF'}),
    ('• הכול בגישה נוחה, ונבדק מדי פעם.', {'size': 15, 'color': 'FFFFFF'}),
    ('• מספיק עובדים שהודרכו ואומנו.', {'size': 15, 'color': 'FFFFFF'}),
    ('אין ציוד? אין כניסה.', {'size': 16, 'color': 'FFFFFF', 'bold': True})], fill=DBLUE)

# 15 --------------------------------------------------------------------------------------------------------------
s = D.slide('מה קרה אצלנו, ומה למדנו', source='תחקיר 29/10/2026; ' + DB)
ev = [('29/10/2026, טוגנים', 'ניקוי ליד מיכל האיזון. הזרם הופעל שוב כשהעובד עוד שם. נפגע ביד.',
       'מפעילים רק אחרי אישור מהעובד בשטח.'),
      ('26/07/2026, אחזקה', 'קו שמן חם נפתח לפי אישור בעל פה מחדר הבקרה. כוויה ביד.',
       'בודקים בעיניים: ברז סגור, קו מנוקז.'),
      ('25/07/2024, אחזקה', 'עובד החליק ונפל לבור. שבר בקרסול.',
       'בור פתוח: מגדרים ומסמנים.'),
      ('01/09/2026, סיור', 'שוחת ביוב כוסתה בפאנל ברזל במקום מכסה תקני.',
       'רק מכסה תקני. הוחלף.'),
      ('08/06/2026, סיור', 'תעלה נשארה פתוחה מתחת למטגנת.',
       'סוגרים תעלה מיד בסוף הניקיון.')]
for i, (h, d, l) in enumerate(ev):
    y = 1.45 + i * 1.08
    D.box(s, 10.05, y, 2.7, 0.96, h, size=14.5, bold=True, color='FFFFFF', fill=IDX, align='c')
    D.box(s, 3.85, y, 6.1, 0.96, d, size=14, fill=CARD)
    D.box(s, 0.6, y, 3.15, 0.96, l, size=14, bold=True, color='FFFFFF', fill=GREEN)

# 16 --------------------------------------------------------------------------------------------------------------
s = D.slide('בדיקת הבנה: חמש שאלות')
qs = [('הגלאי מראה חמצן 19%. נכנסים?', 'לא. רק בין 19.5% ל-23.5%. מאווררים ומודדים שוב'),
      ('חדר הבקרה אמר בטלפון שהמשאבה כבויה. מספיק?', 'לא. נועלים, תולים תג, ובודקים בעיניים'),
      ('אתה השומר. מבקשים ממך להביא כלי מהמחסן.', 'לא עוזבים את הפתח. מישהו אחר יביא'),
      ('החבר בפנים התעלף. מה עושים קודם?', 'לא נכנסים. מזעיקים, ומושכים בחבל מבחוץ'),
      ('אין שום ריח בבור. אפשר בלי גלאי?', 'לא. לחוסר חמצן אין ריח. רק גלאי יודע')]
for i, (q, a) in enumerate(qs):
    y = 1.5 + i * 1.07
    D.box(s, 12.0, y, 0.75, 0.93, str(i + 1), size=22, bold=True, color='FFFFFF', fill=BLUE, align='c')
    D.box(s, 5.35, y, 6.5, 0.93, q, size=15.5, bold=True, color=NAVY, fill=CARD)
    D.box(s, 0.6, y, 4.6, 0.93, a, size=14, color='FFFFFF', fill=GREEN)

# 17 --------------------------------------------------------------------------------------------------------------
s = D.slide('שישה כללים לקחת מכאן')
rules = ['בלי היתר לא נכנסים.',
         'מנתקים, נועלים, ובודקים בעיניים.',
         'מודדים גזים לפני, ובזמן העבודה.',
         'מאווררים כל הזמן.',
         'שומר בפתח, וחבל ביד.',
         'לא נכנסים אחרי חבר. מזעיקים ומושכים.']
for i, t in enumerate(rules):
    x = 6.85 if i % 2 == 0 else 0.6
    y = 1.6 + (i // 2) * 1.6
    D.box(s, x + 5.1, y, 0.8, 1.4, str(i + 1), size=28, bold=True, color='FFFFFF', fill=BLUE, align='c')
    D.box(s, x, y, 5.0, 1.4, t, size=18, bold=True, color=NAVY, fill=CARD)
D.text(s, 0.6, 6.45, W - 1.2, 0.45, 'שאלות? מנהל הבטיחות ואיכות הסביבה, או מנהל האחזקה.', size=16, color=GREY, align='c')

D.save(out)
print('saved', out, 'slides', D.n)

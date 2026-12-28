#!/usr/bin/env python3
"""live-check.py (lesson 61, 08/10/2026): a questionnaire that says something
"existing" or "already works" is denied once, then passes; any other passes."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import own_tree; own_tree()  # noqa: E401,E402  this test builds its own tree (INTERNAL_DIR, 28/12/2026)
import json, tempfile
from _common import run, check, done
st = tempfile.mkdtemp()
root = tempfile.mkdtemp()
import os
os.makedirs(os.path.join(root, "project-files"))
open(os.path.join(root, "DECISIONS.md"), "w", encoding="utf-8").write("## x\n**מה:** `received_at` ב-`trustee_reports`.\n" + "trustee_reports\n" * 10
    + "## 17/10/2026 - הקוד והסוכנים של מיכאל; ה-repo נשאר ציבורי, הסוכנים עוברים לפרטי\n"
    + "## 2026-09-25 - פיילוט כניסה ב-Face ID / טביעת אצבע (passkeys של Supabase), קודם על הטלפון של מיכאל\n"
    + "## 15/10/2026: החוקר מחפש שיטות עבודה מבחוץ, והסוכנים נותנים משוב על הידע המשותף (מיכאל: שהחוקר יפתח שיטה וילמד את כל העובדים וישדרג את היכולות שלהם)\n")
env = {"LIVE_CHECK_STATE": st, "LIVE_CHECK_ROOT": root}
def ask(q, opts=(), sid="s"):
    return run("live-check.py", {"tool_name": "AskUserQuestion", "session_id": sid, "tool_input": {"questions": [{"question": q, "options": [{"label": l, "description": dsc} for l, dsc in opts]}]}}, env)
o = ask("הסריקה הקיימת של המייל תזהה תשובות. מאשר?")
check("'הקיימת' in the question: denied, with the lesson and the word", '"deny"' in o and "61" in o and "הקיימת" in o, o)
check("the same question again: passes (one pause, no loop)", ask("הסריקה הקיימת של המייל תזהה תשובות. מאשר?") == "")
check("'הקיים' (final mem) in an option description: denied", '"deny"' in ask("מה לעשות?", [("בצע: לחבר", "דרך החיבור הקיים ל-OneDrive")]))
check("'כבר עובד' in a label: denied", '"deny"' in ask("איך?", [("השרת כבר עובד עם זה", "x")]))
check("'כבר קיים': denied", '"deny"' in ask("השדה כבר קיים במסך?"))
check("no claim: passes", ask("לאילו פריטים להוסיף קישור?", [("פג וגם עד 30 יום", "כמו הטבלה")]) == "")
check("'קיימת' without ה (a new thing that will exist) passes", ask("תהיה טבלה קיימת אחרי זה?") == "")
check("another tool: nothing", run("live-check.py", {"tool_name": "Bash", "tool_input": {"command": "echo הקיים"}}, env) == "")
check("bad input: nothing, no crash", run("live-check.py", {}, env) == "")
# lesson 15 (16/10/2026): asked to approve received_at, built the day before.
o = ask("להוסיף שעת קבלה בשרת (received_at)?", [("בצע", "עמודה חדשה")])
check("a rare identifier already in DECISIONS: denied, naming where", '"deny"' in o and "received_at: DECISIONS.md:2" in o and "15" in o, o)
check("...and asked again it passes", ask("להוסיף שעת קבלה בשרת (received_at)?", [("בצע", "עמודה חדשה")]) == "")
check("a common identifier (11 hits) does not stop the question", ask("לשנות את trustee_reports?") == "")
check("an identifier not in any decision passes", ask("להוסיף new_column?") == "")
# lesson 10 (17/10/2026): the same subject asked again in plain Hebrew, no identifier.
REPO = "ה-repo של תפוגן (tfugen-safety) ציבורי, כלומר כל אחד יכול לראות ולהעתיק את הקוד של המוצר. לבדוק את המעבר לפרטי?"
o = ask(REPO, [("בצע: לבדוק מה נשבר (מומלץ)", "x"), ("להשאיר ציבורי", "y")])
check("a decision heading sharing 3+ words: denied, naming the line", '"deny"' in o and "DECISIONS.md:13" in o and "10" in o, o)
check("...and asked again it passes", ask(REPO, [("בצע: לבדוק מה נשבר (מומלץ)", "x"), ("להשאיר ציבורי", "y")]) == "")
check("two shared words are not enough", ask("לפרסם את הקוד?", [("ציבורי", "")]) == "")
check("an unrelated question of the same day passes", ask("בערך כמה כסף אתה חושב להשקיע בשיווק בהתחלה?", [("עד 2,000", "")]) == "")
# 17/10/2026: a questionnaire about test runs matched the passkeys heading on Supabase, phone, sign-in.
TESTS = "מה כבר בדקת או ביצעת?"
TOPTS = [("C17: כניסה אנונימית בניסוי", "מתג אחד ב-Supabase של פרויקט הניסוי"), ("#1595/#1596 בטלפון", "בדיקות בטלפון אמיתי"), ("לעצור כאן (מומלץ)", "ה-handoff מעודכן")]
check("tools and everyday words do not match a decision (passkeys heading)", ask(TESTS, TOPTS, sid="t2") == "")
# 18/10/2026: a question about making the workers faster shared 3 everyday words with a long heading.
EFF = "איזו שיטה לבנות כדי להפוך את העבודה עם העובדים מהירה וזולה יותר?"
check("3 shared words out of a long heading are not a repeat", ask(EFF, [("בצע: שיחה חדשה שבועית לכל עובד (מומלץ)", "")], sid="t3") == "")
# 22/10/2026: the retry reworded an option and was stopped again. The pause is per question, not per option text.
o = ask(REPO, [("בצע: לבדוק (מומלץ)", "x")], sid="t4")
check("a retry with a reworded option still passes", '"deny"' in o and ask(REPO, [("בצע: לבדוק מה נשבר (מומלץ)", "z")], sid="t4") == "", o)
import sys, importlib
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".claude", "hooks"))
LC = importlib.import_module("live-check")
check("a stop word with a prefix letter stays a stop word ('מומלץ' is not 'ומלץ')", LC.words("מומלץ בדיקות") == set(), LC.words("מומלץ בדיקות"))
check("reading, mail, the assistant: everyday words, not a subject", LC.words("קריאה בלבד במייל של העוזר") == set(), LC.words("קריאה בלבד במייל של העוזר"))
# 27/10/2026: an upgrade offered with "בצע" was already built and closed (the responsible person in the morning brief).
open(os.path.join(root, "project-files", "STATUS-archive.md"), "w", encoding="utf-8").write("# ארכיון\n\n"
    + "- [x] **🧭 עמודת \"אחראי\" (תחום) לציוד (20/10/2026).** מוצג במייל השבועי. **עדכון 21/10/2026:** גם בעדכון הבוקר בוואטסאפ, בתוך הסוגריים של הפריט: \"אחראי התשתיות\" (`areaRole`).\n")
o = ask("מה לבנות הלאה?", [("בצע: אחראי בעדכון הבוקר", "שם האחראי ליד משימת ציוד בוואטסאפ"), ("לא עכשיו", "")], sid="arch")
check("a 'בצע' option matching a closed archive item: denied, naming the line", '"deny"' in o and "STATUS-archive.md:3" in o and "אחראי" in o, o)
check("...and asked again it passes", ask("מה לבנות הלאה?", [("בצע: אחראי בעדכון הבוקר", "שם האחראי ליד משימת ציוד בוואטסאפ"), ("לא עכשיו", "")], sid="arch") == "")
check("the same words without 'בצע' do not trigger it", ask("מה בדקת?", [("אחראי בעדכון הבוקר", "שם האחראי ליד משימת ציוד בוואטסאפ")], sid="arch2") == "")
check("a 'בצע' option sharing fewer than 4 words passes", ask("מה לבנות?", [("בצע: אחראי חדש לתחום הקירור", "")], sid="arch3") == "")
check("a 'בצע' option where the 4 shared words are under two thirds of its words passes",
      ask("מה לבנות?", [("בצע: אחראי בעדכון הבוקר", "שם האחראי ליד ציוד בוואטסאפ, טבלה נפרדת למנהלים, דוחות חודשיים, גרפים צבעוניים")], sid="arch4") == "")
# 28/10/2026 (Michael: "do it: tighten"): stopped on words in an option's description, not the question.
open(os.path.join(root, "DECISIONS.md"), "w", encoding="utf-8").write("# החלטות\n\n## 2026-09-19 — תמונות אופליין: IndexedDB, וסימון `pending:` במקום חסימת הדיווח\n")
o = ask("מה לפתוח לעוזר בנתוני הנאמנים לוועדה?", [("בצע: שם, מחלקה, משימה ותאריך", "ומי דיווח על איזו משימה ומתי. בלי תמונות. רק מקום וזמן"), ("לא לשנות", "")], sid="desc1")
check("words only in an option description do not match a decision heading", o == "", o)
o = ask("לשמור תמונות אופליין במקום חסימת הדיווח?", [("בצע", ""), ("לא", "")], sid="desc2")
check("...the same words in the question itself still do", '"deny"' in o and "DECISIONS.md:3" in o, o)
# 24/11/2026: a code name only in an option's description (context) is not what is asked; in the question it still counts.
open(os.path.join(root, "DECISIONS.md"), "a", encoding="utf-8").write("\n## 2026-11-20 - שעת קבלה בשרת: `received_at`\n")
o = ask("מה לעשות עם הצעה אחרת?", [("בצע: להמשיך", "הערה על received_at שנבנה אתמול"), ("לא", "")], sid="idd")
check("a rare identifier only in an option description does not stop the question (24/11/2026)", o == "", o)
o = ask("מה לעשות עם received_at?", [("בצע: להמשיך", ""), ("לא", "")], sid="idq")
check("...the same identifier in the question itself still stops it", '"deny"' in o and "received_at" in o, o)
os.makedirs(os.path.join(root, "project-files", "system-map"), exist_ok=True)
open(os.path.join(root, "project-files", "system-map", "card.md"), "w", encoding="utf-8").write("# x\n\n## \u05e4\u05d9\u05ea\u05d5\u05d7\n- \u05e4\u05d9\u05ea\u05d5\u05d7 \u05de\u05d9\u05d9\u05d3\u05d9: \u05e4\u05d9\u05ea\u05d5\u05d7 \u05de\u05d9\u05d9\u05d3\u05d9 \u05dc\u05d1\u05e7\u05e9\u05d4 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8\n")
o = ask("\u05de\u05d4 \u05dc\u05e2\u05e9\u05d5\u05ea \u05e2\u05dd \u05ea\u05e7\u05dc\u05d5\u05ea?", [("\u05d1\u05e6\u05e2: \u05e4\u05d9\u05ea\u05d5\u05d7 \u05de\u05d9\u05d9\u05d3\u05d9 \u05dc\u05d1\u05e7\u05e9\u05d4", "\u05d1\u05e7\u05e9\u05d4 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8"), ("\u05dc\u05d0", "")], sid="map1")
check("a 'do it' that looks like a part on the system map: denied once, naming card.md (31/10/2026)", '"deny"' in o and "card.md:4" in o, o)
# 28/11/2026 (Michael: "live-check יבדוק נושא"): the words of a heading spread over two questions of one questionnaire are not a repeat
open(os.path.join(root, "DECISIONS.md"), "w", encoding="utf-8").write("# החלטות\n\n## 22/11/2026: טפסי קליטה ממשאבי אנוש: מתייקים את כולם, תיקייה לכל עובד\n")
def ask2(qs, sid):
    return run("live-check.py", {"tool_name": "AskUserQuestion", "session_id": sid, "tool_input": {"questions": [{"question": q, "options": [{"label": l, "description": ""} for l in opts]} for q, opts in qs]}}, env)
o = ask2([("מה עושים עם שלוש ההצעות שמחכות?", ["בצע: תיקייה אחת לכל ההצעות"]), ("מה כבר נבדק בטלפון?", ["תיקון בקליטה לעובד חדש"])], "topic1")
check("heading words spread over two different questions: passes (28/11/2026)", o == "", o)
o = ask2([("לתייק את טפסי הקליטה של עובד חדש בתיקייה לכל עובד?", ["בצע", "לא"])], "topic2")
check("...the same words inside one question still stop it", '"deny"' in o and "DECISIONS.md:3" in o, o)
# 28/12/2026: in a project session the question is a card (mcp__hearthbot__request_decision)
def card(q, opts, sid, name="mcp__hearthbot__request_decision", **kw):
    return run("live-check.py", {"tool_name": name, "session_id": sid, "tool_input": dict({"question": q, "options": [{"label": l, "consequence": c} for l, c in opts], "recommended": 0, "update_type": "needs_you"}, **kw)}, env)
o = card("הסריקה הקיימת של המייל תזהה תשובות. מאשר?", [("בצע", "x"), ("לא", "y")], "card1")
check("card: 'הקיימת' in the question: denied", '"deny"' in o and "61" in o, o)
check("...the same card again: passes", card("הסריקה הקיימת של המייל תזהה תשובות. מאשר?", [("בצע", "x"), ("לא", "y")], "card1") == "")
check("card: the claim only in a consequence: denied", '"deny"' in card("מה לעשות?", [("בצע: לחבר", "דרך החיבור הקיים ל-OneDrive"), ("לא", "")], "card2"))
check("card: the claim only in the reason: denied", '"deny"' in card("מה לעשות?", [("בצע: לחבר", "חיבור"), ("לא", "")], "card3", reason="זה כבר עובד בשרת"))
o = card("לתייק את טפסי הקליטה של עובד חדש בתיקייה לכל עובד?", [("בצע", ""), ("לא", "")], "card4")
check("card: a subject already in DECISIONS: denied, naming the line", '"deny"' in o and "DECISIONS.md:3" in o, o)
check("card: a plain new question passes", card("באיזה צבע לצבוע?", [("כחול", "כמו הקיר"), ("ירוק", "כמו הדלת")], "card5") == "")
check("card: another tool of the project is not checked", card("הסריקה הקיימת?", [("א", ""), ("ב", "")], "card6", name="mcp__hearthbot__post_message") == "")
S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".claude", "settings.json"), encoding="utf-8"))
wired = [g.get("matcher", "").split("|") for g in S["hooks"]["PreToolUse"] if {"live-check.py", "questionnaire-hebrew.py"} <= {h.get("command", "").rsplit("/", 1)[-1] for h in g["hooks"]}]
check("settings.json: both checks are wired to the two ways of asking, by full name", wired == [["AskUserQuestion", "mcp__hearthbot__request_decision"]], wired)
done()

#!/usr/bin/env python3
"""post-check.py (28/12/2026): in a project session the reply rules run before post_message sends, not on Stop (lesson 425)."""
import json, os, re, sys, tempfile, time
from _common import check, done, hook, run
st = tempfile.mkdtemp()
ENV = {"POST_CHECK_STATE": st}
POST = "mcp__hearthbot__post_message"


def post(text, sid="s", name=POST):
    return run("post-check.py", {"hook_event_name": "PreToolUse", "tool_name": name, "session_id": sid, "tool_input": {"text": text, "update_type": "result"}}, ENV)


def used(name, inp, sid="s", ev="PostToolUse"):
    return run("post-check.py", {"hook_event_name": ev, "tool_name": name, "session_id": sid, "tool_input": inp}, ENV)


deny = lambda o: '"deny"' in o
print("\nlanguage, dash, date")
ENG = "The fix was merged and all of the checks are green, nothing is waiting for you."
check("an English message: denied, with lesson 13", deny(post(ENG)) and "13" in post(ENG), post(ENG))
check("...and again: no free pass", deny(post(ENG)))
check("edit_message in English: denied too", deny(post(ENG, name="mcp__hearthbot__edit_message")))
check("a message to the coordinator is not Michael's: not checked", post(ENG, name="mcp__hearthbot__message_coordinator") == "")
check("a real Hebrew result with a link and names: passes", post("**שלושה מארבעת הסעיפים תוקנו ומוזגו ב-[PR 3917](https://github.com/mishaf1988-lgtm/tfugen-safety/pull/3917).** השומרים על מיזוג ועל Microsoft 365 לא השתנו.\n\n1. **שיחה ארוכה (תוקן):** לא נפתח צ'אט חדש.\n2. **שאלות אליך:** בעברית.") == "")
check("English output inside a code block: passes", post("זה הפלט של הבדיקה:\n```\n" + ENG + "\n```") == "")
check("a code block longer than the cut: still passes", post("זה הפלט של הבדיקה:\n```\n" + (ENG + "\n") * 400 + "```") == "")
check("a long dash: denied", deny(post("התיקון נכנס \u2014 אפשר להמשיך.")))
check("a date as YYYY-MM-DD: denied", deny(post("הבדיקה נקבעה ל-2027-01-04.")) and "DD/MM/YYYY" in post("הבדיקה נקבעה ל-2027-01-04."))
check("DD/MM/YYYY: passes", post("הבדיקה נקבעה ל-04/01/2027.") == "")
# lesson 450: a relative time word without a date
for t in ("יש על זה בדיקה מחר ב-12:00.", "ללחוץ בצע תוך שעתיים.", "ומאתמול אין תשובה מהקבלן.", "זה ייסגר בעוד 3 שעות."):
    check("relative time, denied: " + t, deny(post(t)) and "450" in post(t), post(t))
for t in ("הבדיקה מחר, 01/01/2027, ב-12:00.", "ללחוץ בצע תוך שעתיים, עד 17:45.", "רשימת מחר נשלחה אליך.", 'נאמר לך "מחר" מהודעה ישנה.', "למחרת נשלח שוב."):
    check("relative time, passes: " + t, post(t) == "", post(t))

print("\na list of open items (lesson 423)")
LIST = "מה מחכה לך, מהדחוף לפחות דחוף:\n1. דוח ועדה 8.\n2. מנוף לתאריך 12/01/2027."
o = post(LIST, "a")
check("no source read in the session: denied, with lesson 423", deny(o) and "423" in o, o)
check("...the next try passes (one stop, no loop)", post(LIST, "a") == "")
check("...and a later list is stopped again", deny(post(LIST, "a")))
SRC = [("mcp__Supabase__execute_sql", {"query": "select 1"}), ("mcp__Microsoft_365__outlook_email_search", {"query": "x"}),
       ("mcp__Microsoft_365__sharepoint_search", {"query": "x"}), ("Bash", {"command": "bash tools/routine-db.sh '{\"op\":\"select\"}'"})]
for i, (n, inp) in enumerate(SRC):
    used(n, inp, "b%d" % i)
    check("after " + n + ": passes", post(LIST, "b%d" % i) == "")
used("Bash", {"command": "grep -n x STATUS.md"}, "c")
check("reading STATUS.md is not a source: denied", deny(post(LIST, "c")))
used("Bash", {"command": "grep -n op tools/routine-db.sh"}, "c2")
check("reading the script of the database is not a query: denied", deny(post(LIST, "c2")))
used("mcp__Supabase__execute_sql", {"query": "select 1"}, "d", ev="PostToolUseFailure")
check("a query that failed is not a source: denied", deny(post(LIST, "d")))
check("another session's source does not count: denied", deny(post(LIST, "e")))
used("mcp__Supabase__execute_sql", {"query": "select 1"}, "f")
old = time.time() - 31 * 60
os.utime(os.path.join(st, "post-check-source-f"), (old, old))
check("a source read 31 minutes ago: denied", deny(post(LIST, "f")))
check("the words in one sentence, no list: passes", post("אין כרגע שום דבר שמחכה לך.", "g") == "")
DONE = "**ההחלטות נרשמו.**\n\n- משימת פיתוח עוברת דרך הדוור.\n- הסוכנים ממשיכים במקומם.\n\n"
for t in ("לא מחכה לך כאן כלום.", "אין כרגע דבר שמחכה לך.", "אין שום דבר שמחכה לך.", "**לא מחכה לך כלום.**"):
    check("a list of what was done, and '" + t + "': passes", post(DONE + t, "g") == "", post(DONE + t, "g"))
for i, t in enumerate(("מה שלא בוצע ומחכה לך:", "אין אישור, ולכן מחכה לך:", "לא מחכה לך כלום בקוד. מה כן מחכה לך:",
                       "אין דבר שמחכה לך חוץ מאלה:", "לא בדקתי מה שמחכה לך:", "לא בדקתי דבר שמחכה לך.",
                       "לא מחכה לך רק דוח אחד אלא שניים:", "אישורים שפג תוקף שלהם:")):
    check("'" + t + "' over a list: still denied", deny(post(t + "\n- דוח\n- מנוף", "n%d" % i)))
check("a list with no open items: passes", post("מה תוקן:\n1. שאלון.\n2. מיזוג.", "g") == "")

print("\nthe checks of a reply that ran only on Stop (30/12/2026)")
NEG = "השרת לא עובד כרגע."
o = post(NEG, "k1")
check("a negative claim with no look: denied once", deny(o) and "לא עובד" in o, o)
check("...sent again: passes", post(NEG, "k1") == "")
used("Read", {"file_path": "x"}, "k2")
check("after a look: passes", post(NEG, "k2") == "", post(NEG, "k2"))
used("Read", {"file_path": "x"}, "k3")
old = time.time() - 11 * 60
os.utime(os.path.join(st, "post-check-look-k3"), (old, old))
check("a look 11 minutes ago: denied", deny(post(NEG, "k3")))
check("a failed test reported is not a claim about live state", post("הבדיקה נכשלה פעם אחת ותוקנה.", "k4") == "")
Q = "התיקון מוזג.\nרוצה שאמשיך גם לשלב הבא?"
o = post(Q, "q")
check("a question in the text: denied, sent to a card", deny(o) and "request_decision" in o, o)
check("...sent again: passes", post(Q, "q") == "")
check("a line that says why there is no card: passes", post(Q + "\nבלי שאלון: ביקש טקסט", "q2") == "")
for i, t in enumerate(("תבדוק בבקשה שהקובץ הגיע.", "אשמח שתבדוק את המסד.", "תוכל לאמת את התאריך.")):
    o = post(t, "c%d" % i)
    check("asking him to check: denied once (" + t + ")", deny(o) and "לבדוק" in o and post(t, "c%d" % i) == "", o)
check("saying I will check is fine", post("אבדוק את זה ואעדכן.", "c9") == "")
both = "השרת לא עובד. רוצה שאבדוק?"
o = post(both, "b")
check("two breaches: one stop that names both, then passes", "לא עובד" in o and "request_decision" in o and post(both, "b") == "", o)
post(NEG, "m")
check("a different breach after a stop is still stopped", deny(post(Q, "m")))
check("a language breach is never let through by the mark", deny(post(ENG, "m")))

print("\nreading a site: the browser of his computer first (31/12/2026)")
for i, x in enumerate(["לא קראתי פורומים כי החיפוש כבוי.", "אי אפשר לקרוא את האתר הזה מכאן.", "האתר חסום מהענן.", "החיפוש ברשת כבוי כרגע."]):
    o = post(x, "w%d" % i)
    check("denied once, sent to the browser: " + x, deny(o) and "connect_device" in o and post(x, "w%d" % i) == "", o)
for i, x in enumerate(["האתר חסום מהענן, אפשר לקרוא אותו בדפדפן שבמחשב שלך אם תאשר חיבור.", "קראתי את האתר ומצאתי את הנוסח.", "האתר נפתח והנוסח נקרא."]):
    check("passes: " + x, post(x, "y%d" % i) == "", post(x, "y%d" % i))

print("\na screen on the phone (31/12/2026)")
CARD = "mcp__hearthbot__request_decision"


def card(q, sid, opts=("כן", "לא"), **kw):
    return run("post-check.py", {"hook_event_name": "PreToolUse", "tool_name": CARD, "session_id": sid,
                                 "tool_input": dict(question=q, options=[{"label": o, "consequence": ""} for o in opts], **kw)}, ENV)


MENU = "התפריט נראה כמו שרצית?"
o = card(MENU, "s1")
check("the card of that day: denied, with the way to check", deny(o) and "Playwright" in o, o)
check("...sent again: passes (only he has a real phone)", card(MENU, "s1") == "")
check("...and the next card is stopped again", deny(card(MENU, "s1")))
for i, t in enumerate(("תפתח בטלפון ותאשר שהכפתור במקום?", "ראית בנייד את המסך החדש?", "איך זה נראה אצלך?", "המסך נראה טוב?")):
    check("card, denied: " + t, deny(card(t, "s2%d" % i)))
check("the ask only in an option: denied", deny(card("מה הלאה?", "s3", opts=("תפתח בטלפון", "לא"))))
check("checked in a browser at phone size: passes", card(MENU, "s4", context="נבדק בדפדפן בגודל טלפון, הצילום מצורף.") == "")
check("'not checked' is not a check: denied", deny(card(MENU, "s5", context="לא נבדק בדפדפן בגודל טלפון.")))
for i, t in enumerate(("לשלוח את ההודעה לטלפון של הקבלן?", "נראה לך שכדאי לחכות?", "איזה ספק לבחור?")):
    check("card, passes: " + t, card(t, "s6%d" % i) == "", card(t, "s6%d" % i))
MSG = "התיקון מוזג. תפתח בטלפון ותראה את התפריט."
o = post(MSG, "s7")
check("a message that asks him to look on the phone: denied once", deny(o) and "Playwright" in o and post(MSG, "s7") == "", o)
check("...with the browser check written: passes", post("בדקתי בדפדפן בגודל טלפון והתפריט תקין. " + MSG, "s8") == "")
check("a report that a screen looks fine, no question: passes", post("המסך נראה תקין אחרי התיקון.", "s9") == "")

print("\nodd input")
for bad in ({}, {"tool_name": "mcp__hearthbot__request_decision", "tool_input": {"options": 5}}, {"tool_name": POST}, {"tool_name": POST, "tool_input": "x"}, {"tool_name": POST, "tool_input": {"text": None}}, {"tool_name": POST, "tool_input": {"text": ["a"]}}):
    check("no crash, nothing printed: %r" % (bad,), run("post-check.py", bad, ENV) == "")
check("a session id with a path in it stays in the state folder", deny(post(LIST, "../../x")) and os.path.exists(os.path.join(st, "post-check-asked-x")), os.listdir(st))
victim = os.path.join(st, "victim"); open(victim, "w").write("keep")
os.symlink(victim, os.path.join(st, "post-check-source-ln"))
used("mcp__Supabase__execute_sql", {"query": "select 1"}, "ln")
check("a planted link is not followed", open(victim).read() == "keep")
t = time.time(); post("x" * 200000, "h"); t = time.time() - t
check("one 200,000 letter word: under 3 seconds", t < 3, t)

print("\nwired")
S = json.load(open(os.path.join(os.path.dirname(hook("post-check.py")), "..", "settings.json"), encoding="utf-8"))["hooks"]
def matchers(ev): return [g["matcher"] for g in S[ev] if any("post-check.py" in h.get("command", "") for h in g["hooks"])]
check("PreToolUse on the two message tools and the question card, by full name", matchers("PreToolUse") == [POST + "|mcp__hearthbot__edit_message|mcp__hearthbot__request_decision"], matchers("PreToolUse"))
sys.path.insert(0, os.path.dirname(hook("post-check.py")))
import importlib
src = importlib.import_module("second-brain").SOURCE_TOOLS
m = matchers("PostToolUse")
check("PostToolUse on Bash and on every source tool of second-brain.py", len(m) == 1 and all(re.fullmatch(m[0], n) for n in ["Bash"] + ["mcp__X__" + s for s in src]), (m, src))
done()

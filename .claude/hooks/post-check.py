#!/usr/bin/env python3
"""The checks of a reply, in a project session (28/12/2026, Michael on the card: "do it: build").

In a project session Michael reads only what is sent with mcp__hearthbot__post_message, and the Stop hooks get no
transcript there (lesson 425), so hebrew-reply.py and the open-list rule of second-brain.py never ran. Here the same
rules run before the message is sent:
  1. A message in English, a long dash, or a date that is not DD/MM/YYYY: denied until it is written again.
  2. A list of what is open, expired or urgent, when no live source (database, mail, OneDrive, calendar) was read in this
     session in the last WINDOW seconds (lesson 423): denied once, then the next message passes, as on Stop.
  3. (30/12/2026) "does not work / cannot" with no look in the last 10 minutes, a proposal for what the system map already
     has, a question in the text and not on a card, and asking Michael to check: each denied once, then passes.
There is no transcript to look back in, so the same file also runs on PostToolUse of the source tools and notes the time.
PostToolUse comes only after a call that worked: a refused or failed query is not a look.
A time window and not "this turn": a background notice opens a new prompt in the middle of a task.

Test:  python3 tests/harness/post-check-test.py
"""
import importlib.util, json, os, re, sys, tempfile, time
sys.stdin.reconfigure(encoding="utf-8")   # Claude Code sends UTF-8; Windows reads cp1255
sys.stdout.reconfigure(encoding="utf-8")  # the reason is Hebrew

HERE = os.path.dirname(os.path.abspath(__file__))
POSTS = ("mcp__hearthbot__post_message", "mcp__hearthbot__edit_message")
WINDOW = 30 * 60
MAX_TEXT = 20000
LONG_WORD = re.compile(r"\S{400,}")  # a link or encoded data; the regexes of strip() are slow on it
CODE = re.compile(r"```.*?```", re.S)
RUNS_DB = re.compile(r"\b(?:bash|sh)\s+\S*routine-db\.sh")  # run, not grepped


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), os.path.join(HERE, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def state(data, kind):
    sess = "".join(ch for ch in str(data.get("session_id") or "") if ch.isalnum() or ch in "-_")[:80] or "none"
    return os.path.join(os.environ.get("POST_CHECK_STATE") or tempfile.gettempdir(), "post-check-" + kind + "-" + sess)


def recent(path, window=WINDOW):
    try:
        return 0 <= time.time() - os.path.getmtime(path) <= window
    except OSError:
        return False


def touch(path):
    try:
        os.close(os.open(path, os.O_WRONLY | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0), 0o600))  # never through a planted link
        os.utime(path)
        return True
    except OSError:
        return False


def reason(data, text):
    """'' when the message may go out, else why not."""
    hr = load("hebrew-reply")
    ok, heb, lat = hr.verdict(text)
    if not ok:
        return ("post-check (לקח 13): ההודעה למיכאל באנגלית (%d אותיות לטיניות, %d עבריות). לכתוב אותה בעברית ולשלוח שוב. "
                "פלט או קוד באנגלית: בתוך בלוק קוד." % (lat, heb))
    why = hr.format_issue(text)
    if why:
        return "post-check: " + why
    found = once_rules(data, text)
    if found:
        mark = state(data, "asked")
        keys = ",".join(k for k, _ in found)
        if recent(mark):
            try:
                with open(mark, encoding="utf-8") as f:
                    told = f.read().split(",")
                os.remove(mark)  # stopped once already; the next message is checked again
            except OSError:
                told = []
            if all(k in told for k, _ in found):
                return ""
        if touch(mark):
            try:
                with open(mark, "w", encoding="utf-8") as f:
                    f.write(keys)
            except OSError:
                pass
            return "\n".join(w for _, w in found)
    return ""


# 30/12/2026 (Michael: "bring the checks back too"): the Stop checks of a reply never ran in a project (lesson 425).
CHECK_ME = re.compile("(?<![\u05d0-\u05ea])(?:ש?תבדוק|תוכל לבדוק|אנא בדוק|בדוק בבקשה|תאמת|תוכל לאמת|תסתכל|תוכל להסתכל)(?![\u05d0-\u05ea])")
# 31/12/2026: one chat read forums through the browser of Michael's computer, another told him it could not because
# search was off. "cannot read a site" with no word about the browser is stopped once.
_P = "(?<![\u05d0-\u05ea])[\u05d5\u05d4\u05db\u05dc\u05d1\u05de\u05e9\u05d3]{0,3}"
_SITE = _P + "(?:\u05d0\u05ea\u05e8(?:\u05d9\u05dd)?|\u05e4\u05d5\u05e8\u05d5\u05dd|\u05e4\u05d5\u05e8\u05d5\u05de\u05d9\u05dd)(?![\u05d0-\u05ea])"
_NO = "(?:\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8|\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df|\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9|\u05d0\u05d9\u05df \u05dc\u05d9 \u05d2\u05d9\u05e9\u05d4|\u05dc\u05d0 \u05e7\u05e8\u05d0\u05ea\u05d9)"
NO_SITE = re.compile(_NO + "[^.!?\n]{0,60}?" + _SITE + "|" + _SITE + "[^.!?\n]{0,30}?(?:\u05d7\u05e1\u05d5\u05de?\u05d9?\u05dd?|\u05dc\u05d0 \u05e0\u05d8\u05e2\u05df)(?![\u05d0-\u05ea])"
                     "|\u05d4\u05d7\u05d9\u05e4\u05d5\u05e9(?: \u05d1\u05e8\u05e9\u05ea)? (?:\u05db\u05d1\u05d5\u05d9|\u05d7\u05e1\u05d5\u05dd|\u05dc\u05d0 \u05d6\u05de\u05d9\u05df)")
BROWSER = "\u05d3\u05e4\u05d3\u05e4\u05df"  # the message already speaks of the browser
LOOKED = 10 * 60  # a look this long ago still backs a claim; there is no "this turn" without a transcript


def once_rules(data, text):
    """[(key, why)] of the rules that stop a message once; sent again as it is, it passes."""
    sb, out = load("second-brain"), []
    m = sb.open_list(text)
    if m and not recent(state(data, "source")):
        out.append(("list", "post-check (לקח 423): רשימה של מה שפתוח, פג או דחוף ('" + m + "'), ובחצי השעה האחרונה לא נקרא בשיחה אף מקור חי. "
                    "STATUS, handoff, משימה פתוחה וסטטוס משיחה אחרת הם לא הוכחה. לבדוק כל סעיף במסד, במייל וב-OneDrive, להוריד מה "
                    "שבוצע, ולכתוב אצל מי כל סעיף שנשאר. אין גישה למקור: לכתוב בהודעה מה לא נבדק, ולשלוח שוב."))
    m = sb.live_claim(text)
    if m and not recent(state(data, "look"), LOOKED):
        out.append(("claim", "post-check: ההודעה אומרת '" + m.group(0) + "' ובעשר הדקות האחרונות לא נבדק כלום (מסד, לוגים, קבצים, קוד). "
                    "לבדוק עכשיו ולכתוב איך נבדק, או לכתוב מתי ובמה נבדק."))
    hits = sb.map_like(text, sb.card_parts(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or ".")) if sb.PROP.search(text) else []
    if hits and not recent(state(data, "card")):
        out.append(("exists", "post-check: ההצעה דומה למה שכבר קיים במערכת (" + "; ".join(hits) + "). לקרוא את השורות ב-"
                    "project-files/system-map/card.md ולבדוק אם זה כבר עושה את מה שמוצע."))
    q = load("ask-form").questions(text)
    if q and "בלי שאלון:" not in text:
        out.append(("question", "post-check (לקח 64): שאלה בטקסט (\"" + q[0] + "\"). שאלה למיכאל = כרטיס (request_decision), "
                    "2 עד 4 אפשרויות, המומלצת ראשונה. אם ביקש תשובה בטקסט: לשלוח שוב כמו שזה."))
    m = NO_SITE.search(text)
    if m and BROWSER not in text:
        out.append(("browser", "post-check: ההודעה אומרת '" + m.group(0) + "'. לפני זה מציעים למיכאל חיבור לדפדפן המובנה במחשב שלו "
                    "(connect_device, קריאה בלבד, בלי לעקוף חסימה). אין מחשב מחובר או שגם שם לא נפתח: לכתוב את זה במפורש ולשלוח שוב."))
    m = CHECK_ME.search(text)
    if m:
        out.append(("ask_check", "post-check: ההודעה מבקשת ממיכאל לבדוק ('" + m.group(0) + "'). מה שאפשר לבדוק מכאן בודקים לבד; "
                    "ממנו רק טלפון אמיתי, מקום פיזי או המייל שלו. זה אחד מאלה: לשלוח שוב כמו שזה."))
    return out


def main():
    try:
        data = json.load(sys.stdin)
        name, inp = str(data.get("tool_name") or ""), data.get("tool_input")
        inp = inp if isinstance(inp, dict) else {}
    except Exception:
        return
    if data.get("hook_event_name") == "PostToolUse":
        sb, raw = load("second-brain"), json.dumps(inp, ensure_ascii=False)
        if sb.looked([(name, raw)]):
            touch(state(data, "look"))
        if "card.md" in raw:
            touch(state(data, "card"))
        if name == "Bash" and not RUNS_DB.search(str(inp.get("command") or "")):
            return
        if sb.sourced([(name, raw)]):
            touch(state(data, "source"))
        return
    if name not in POSTS:
        return
    # code goes out before the cut: a block cut in the middle would be read as English
    why = reason(data, LONG_WORD.sub(" ", CODE.sub(" ", str(inp.get("text") or "")))[:MAX_TEXT])
    if why:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                                 "permissionDecisionReason": why}}, ensure_ascii=False))


if __name__ == "__main__":
    main()

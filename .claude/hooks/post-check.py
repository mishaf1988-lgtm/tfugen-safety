#!/usr/bin/env python3
"""The checks of a reply, in a project session (28/12/2026, Michael on the card: "do it: build").

In a project session Michael reads only what is sent with mcp__hearthbot__post_message, and the Stop hooks get no
transcript there (lesson 425), so hebrew-reply.py and the open-list rule of second-brain.py never ran. Here the same
rules run before the message is sent:
  1. A message in English, a long dash, or a date that is not DD/MM/YYYY: denied until it is written again.
  2. A list of what is open, expired or urgent, when no live source (database, mail, OneDrive, calendar) was read in this
     session in the last WINDOW seconds (lesson 423): denied once, then the next message passes, as on Stop.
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


def recent(path):
    try:
        return 0 <= time.time() - os.path.getmtime(path) <= WINDOW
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
    m = load("second-brain").open_list(text)
    if m and not recent(state(data, "source")):
        mark = state(data, "asked")
        if recent(mark):
            try:
                os.remove(mark)  # stopped once already; the next list is checked again
            except OSError:
                pass
            return ""
        if touch(mark):
            return ("post-check (לקח 423): רשימה של מה שפתוח, פג או דחוף ('" + m + "'), ובחצי השעה האחרונה לא נקרא בשיחה אף מקור חי. "
                    "STATUS, handoff, משימה פתוחה וסטטוס משיחה אחרת הם לא הוכחה. לבדוק כל סעיף במסד, במייל וב-OneDrive, להוריד מה "
                    "שבוצע, ולכתוב אצל מי כל סעיף שנשאר. אין גישה למקור: לכתוב בהודעה מה לא נבדק, ולשלוח שוב.")
    return ""


def main():
    try:
        data = json.load(sys.stdin)
        name, inp = str(data.get("tool_name") or ""), data.get("tool_input")
        inp = inp if isinstance(inp, dict) else {}
    except Exception:
        return
    if data.get("hook_event_name") == "PostToolUse":
        if name == "Bash" and not RUNS_DB.search(str(inp.get("command") or "")):
            return
        if load("second-brain").sourced([(name, json.dumps(inp, ensure_ascii=False))]):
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

#!/usr/bin/env python3
"""shared-facts.py (29/12/2026): a project conversation gets the open topics of topic_facts, then only the changes."""
import json, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK = os.path.join(ROOT, ".claude", "hooks", "shared-facts.py")
TMP = tempfile.mkdtemp()
bad = []
done = []


def check(name, ok, got=""):
    done.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(got)[:300]))
    if not ok:
        bad.append(name)


def answer(topics):
    return json.dumps({"ok": True, "rows": [{"key": "topic_facts", "value": json.dumps(topics, ensure_ascii=False)}]}, ensure_ascii=False)


def run(event, topics, sid="s1", project="1", raw=None):
    env = dict(os.environ, ACTION_CARD_STATE=TMP, CLAUDE_CODE_PROJECTS_SESSION=project,
               SHARED_FACTS_TEST=raw if raw is not None else answer(topics))
    p = subprocess.run([sys.executable, HOOK], input=json.dumps({"hook_event_name": event, "session_id": sid}),
                       capture_output=True, text=True, encoding="utf-8", env=env, timeout=30)
    if not p.stdout.strip():
        return ""
    return json.loads(p.stdout)["hookSpecificOutput"]["additionalContext"]


def age(sid="s1"):
    f = os.path.join(TMP, "shared-facts-" + sid + ".json")
    v = json.load(open(f, encoding="utf-8"))
    v["checked"] = 0
    json.dump(v, open(f, "w", encoding="utf-8"))


a = {"topic": "רמפת ההעמסה", "at": "2026-12-29T10:00:00Z", "facts": []}
b = {"topic": "נושא סגור", "at": "2026-12-29T11:00:00Z", "closed": "2026-12-29T11:00:00Z", "facts": []}
c = {"topic": "שורה\n‮| מוזרה", "at": "2026-12-28T10:00:00Z", "facts": []}
first = run("SessionStart", [a, b, c])
check("start: the open topics and how to read a card", "- רמפת ההעמסה" in first and "fact_get" in first, first)
check("a closed topic is left out", "נושא סגור" not in first, first)
check("a name is one clean line", "- שורה / מוזרה" in first and "‮" not in first, first)
check("a message right after: nothing", run("UserPromptSubmit", [a, c]) == "")
age()
check("later with no change: nothing", run("UserPromptSubmit", [a, c]) == "")
age()
upd = run("UserPromptSubmit", [dict(a, at="2026-12-29T12:00:00Z"), c])
check("later: only the changed topic", "רמפת ההעמסה" in upd and "מוזרה" not in upd, upd)
check("after a compaction: the full list again", "מוזרה" in run("SessionStart", [a, c]))
check("not a project conversation: nothing", run("SessionStart", [a], sid="s2", project="") == "")
check("a failed read is said at the start", "לא נקרא" in run("SessionStart", [], sid="s3", raw="offline"))
check("a failed read is silent on a message", run("UserPromptSubmit", [], sid="s4", raw="offline") == "")
check("after a failed read the next message waits (security review)", run("UserPromptSubmit", [a], sid="s4") == "")
age("s4")
check("and after the wait the full list comes", "רמפת ההעמסה" in run("UserPromptSubmit", [a], sid="s4"))
many = [{"topic": "נושא %02d" % i, "at": "2026-12-01T00:%02d:00Z" % i, "facts": []} for i in range(30)]
check("at most 15 names", run("SessionStart", many, sid="s5").count("\n- ") == 15)
import datetime as _dt
now_iso = _dt.datetime.now(_dt.timezone.utc).isoformat().replace("+00:00", "Z")
mark = lambda value, at, agent="routine-wa-assistant": {"topic": "מצגת ועדה", "at": at, "facts": [{"key": "בעבודה", "value": value, "at": at, "agent": agent}]}
check("the assistant's work in progress is marked", "בעבודה עכשיו אצל העוזר" in run("SessionStart", [mark("בונה שקפים", now_iso)], sid="s6"))
check("ended, old or not the assistant's: not marked", all("בעבודה עכשיו" not in run("SessionStart", [m], sid="s7") for m in
      (mark("הסתיים: נשמר", now_iso), mark("בונה", "2026-01-01T00:00:00Z"), mark("בונה", now_iso, "main-chat"), mark("בונה", "bad"))))
settings = json.load(open(os.path.join(ROOT, ".claude", "settings.json"), encoding="utf-8"))["hooks"]
for ev in ("SessionStart", "UserPromptSubmit"):
    check("registered on " + ev, any("shared-facts.py" in h.get("command", "") for g in settings[ev] for h in g["hooks"]))
print("\n%d passed, %d failed" % (len(done) - len(bad), len(bad)))
sys.exit(1 if bad else 0)

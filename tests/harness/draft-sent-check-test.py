#!/usr/bin/env python3
"""draft-sent-check.py: no draft of something already sent. Invented names and mails only."""
import datetime, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK = os.path.join(ROOT, ".claude", "hooks", "draft-sent-check.py")
TMP = tempfile.mkdtemp()
NOW = datetime.datetime.now(datetime.timezone.utc)
FAILS, N = [], 0
TO = "someone@example.com"
with open(os.path.join(ROOT, "functions", "_site.js"), encoding="utf-8") as f:
    ME = re.search(r"MANAGER_EMAIL = '([^']+)'", f.read()).group(1)
AFTER = (datetime.date.today() - datetime.timedelta(days=7)).isoformat()  # local day, as the hook counts it


def check(name, ok, extra=""):
    global N
    N += 1
    if not ok:
        FAILS.append(name)
        print("FAIL", name, extra)


def hook(sess, event, tool, ti, resp=None, cwd=None):
    d = {"session_id": sess, "hook_event_name": event, "tool_name": tool, "tool_input": ti, "cwd": cwd or TMP}
    if resp is not None:
        d["tool_response"] = resp
    env = dict(os.environ, DRAFT_SENT_STATE=TMP)
    r = subprocess.run([sys.executable, HOOK], input=json.dumps(d), capture_output=True, text=True, encoding="utf-8", env=env)
    check("exit 0 " + sess, r.returncode == 0 and "draft-sent-check:" not in r.stderr, r.stderr)
    return json.loads(r.stdout)["hookSpecificOutput"]["permissionDecisionReason"] if r.stdout.strip() else ""


def mail(subject, days=0.1, draft=False, sender=ME, mid="AAsent1"):
    return {"uri": "mail:///x", "id": mid, "subject": subject, "sender": sender, "isDraft": draft, "senderName": "michael",
            "sentDateTime": (NOW - datetime.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%S.000Z"), "summary": "the earlier words"}


def search(sess, mails, extra=None, **ti):
    ti = dict({"recipient": TO, "afterDateTime": AFTER, "limit": 25}, **ti)
    blocks = [{"type": "text", "text": json.dumps(m)} for m in mails + ([extra] if extra else [])]
    hook(sess, "PostToolUse", "mcp__Microsoft_365__outlook_email_search", ti, blocks)


def draft(sess, subject="RE: waste forms 2026", agent="project-x", checked="", to=TO, cmd=None, cwd=None):
    b = {"op": "mail_draft", "agent": agent, "to": to, "subject": subject, "body": "it's \"here\"", "why": "test run", "checked": checked}
    if cmd is None:
        quoted = "'" + json.dumps(b).replace("'", "'\\''") + "'"
        cmd = "cd /x && bash tools/routine-db.sh " + quoted
    return hook(sess, "PreToolUse", "Bash", {"command": cmd}, cwd=cwd)


r = draft("s1")
check("no search: denied, with the search to run", 'recipient="%s"' % TO in r and AFTER in r, r)

search("s2", [])
check("searched, nothing sent: passes", draft("s2") == "")

search("s3", [mail("RE: waste forms 2026")])
r = draft("s3")
check("sent on the same topic: denied with its words and id", "the earlier words" in r and "AAsent1" in r, r)
mark = r.split('"after sent ')[1][:11]
check("the follow-up that names the sent mail passes", draft("s3", checked="Sent Items after sent %s: new date" % mark) == "")
check("a made-up time does not pass", draft("s3", checked="after sent 01/01 00:00") != "")

search("s4", [mail("a different matter altogether")])
check("sent on another topic: passes", draft("s4") == "")

search("s5", [mail("waste forms 2026", draft=True), mail("waste forms 2026", sender="other@example.com"), mail("waste forms 2026", days=20)])
check("a draft, their mail and an old mail do not stop", draft("s5") == "")

search("s6", [mail("Re: Fwd: waste forms 2026", sender="/O=EXCHANGELABS/CN=X")])
check("RE/FW prefixes and an Exchange sender are matched", draft("s6", subject="waste forms 2026") != "")

search("s7", [], query="forms")
check("a search with a text filter does not count", draft("s7") != "")
search("s8", [], afterDateTime=NOW.date().isoformat())
check("a search of today only does not count", draft("s8") != "")
search("s9", [], folderName="Inbox")
check("a search of the Inbox does not count", draft("s9") != "")
search("s10", [], extra={"nextOffset": 25})
r = draft("s10")
check("more pages left: denied", "offset" in r, r)
search("s10", [mail("RE: waste forms 2026")], offset=25)
check("after the last page the sent mail is found", "AAsent1" in draft("s10"))

search("s14", [dict(mail("waste forms 2026", sender="/O=EXCHANGELABS/CN=Y"), senderName="Another Person")])
check("a colleague with an Exchange address is not Michael", draft("s14", subject="waste forms 2026") == "")
check("no mail connector, said in the request: passes", draft("s11", checked="no mail connector") == "")
check("a call quoted inside a heredoc is not a call", draft("s11", cmd="cat > t.sh <<'EOF'\nbash tools/routine-db.sh '{\"op\":\"mail_draft\",\"to\":\"a@b.co\"}'\nEOF") == "")
check("a routine agent passes", draft("s11", agent="routine-coa") == "")
check("a draft to Michael himself passes", draft("s11", to=ME) == "")
check("grep of the script is not a call", draft("s11", cmd="grep -n mail_draft tools/routine-db.sh") == "")
check("another op passes", draft("s11", cmd="bash tools/routine-db.sh '{\"op\":\"state_get\",\"keys\":[\"a\"]}'") == "")
r = draft("s11", cmd="B='{\"op\":\"mail_draft\"}'; bash tools/routine-db.sh \"$B\"")
check("a body in a variable is not readable: denied", "@<" in r, r)

with open(os.path.join(TMP, "d.json"), "w", encoding="utf-8") as f:
    json.dump({"op": "mail_draft", "agent": "project-x", "to": TO, "subject": "x", "body": "y"}, f)
check("a body from a file is read", "recipient=" in draft("s12", cmd="bash tools/routine-db.sh @d.json"))
for name, c in [("cat substitution", 'bash tools/routine-db.sh "$(cat d.json)"'),
                ("cat into a variable", 'B="$(cat d.json)"; bash tools/routine-db.sh "$B"'),
                ("redirect substitution", 'bash tools/routine-db.sh "$(< d.json)"'),
                ("timeout prefix", 'timeout 60 bash tools/routine-db.sh @d.json'),
                ("if prefix", 'if bash tools/routine-db.sh @d.json; then echo; fi')]:
    check("a body through %s is read" % name, "recipient=" in draft("s12", cmd=c))
os.mkdir(os.path.join(TMP, "sub"))
os.rename(os.path.join(TMP, "d.json"), os.path.join(TMP, "sub", "e.json"))
check("a file relative to cd is read", "recipient=" in draft("s13", cmd="cd sub && bash ../tools/routine-db.sh @e.json"))
heredoc = "cat > new.json <<'EOF'\n{\"op\":\"mail_draft\",\"to\":\"a@b.co\"}\nEOF\nbash tools/routine-db.sh @new.json"
check("a file written by the same command is denied", "@<" in draft("s15", cmd=heredoc))
check("and so when an older file has the name", "@<" in draft("s15", cmd=heredoc.replace("new.json", "sub/e.json")))
check("stdin from a heredoc is denied", "@<" in draft("s15", cmd="bash tools/routine-db.sh - <<'EOF'\n{\"op\":\"mail_draft\"}\nEOF"))
check("another op from a file not yet written passes", draft("s15", cmd="cat > o.json <<'EOF'\n{\"op\":\"state_get\"}\nEOF\nbash tools/routine-db.sh @o.json") == "")
r = hook("s13", "PreToolUse", "mcp__abc__routine_db", {"body": json.dumps({"op": "mail_draft", "agent": "main-chat", "to": TO, "subject": "x"})})
check("the connector tool is checked too", "recipient=" in r, r)

s = json.load(open(os.path.join(ROOT, ".claude", "settings.json"), encoding="utf-8"))
for event, tool in (("PreToolUse", "routine_db"), ("PostToolUse", "outlook_email_search")):
    m = [e["matcher"] for e in s["hooks"][event] if any("draft-sent-check.py" in h.get("command", "") for h in e["hooks"])]
    check("registered " + event, len(m) == 1 and tool in m[0], m)

print("%d passed, %d failed" % (N - len(FAILS), len(FAILS)))
sys.exit(1 if FAILS else 0)

# Release on merge (.claude/hooks/claim-release-on-merge.py, 20/11/2026): which of this session's claims a merge ends.
import importlib.util, json, os, sys
from datetime import datetime
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
spec = importlib.util.spec_from_file_location("cr", os.path.join(ROOT, ".claude", "hooks", "claim-release-on-merge.py"))
cr = importlib.util.module_from_spec(spec); spec.loader.exec_module(cr)
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail) if detail is not None else ""))

T = lambda s: datetime.fromisoformat(s + "+00:00")
ME, OTHER, BR = "session_me12345", "session_other99", "routine/folder-audit-22-open-2026-11-20"
fork, first = T("2026-11-20T13:08:00"), T("2026-11-20T13:25:00")
claims = {
    "status-md": {"session": ME, "at": "2026-11-20T13:30:00Z", "note": BR},
    "folder-audit-22-open": {"session": ME, "at": "2026-11-20T13:10:44Z", "note": "x"},
    "claim-auto-release": {"session": ME, "at": "2026-11-20T13:37:45Z", "note": "the next task"},
    "older": {"session": ME, "at": "2026-11-20T11:00:00Z", "note": "an earlier task"},
    "deck-videos": {"session": OTHER, "at": "2026-11-20T13:10:00Z", "note": "another session"},
}
got = cr.to_release(claims, ME, BR, fork, first)
check("the queue held for this branch is released", "status-md" in got, got)
check("the item claimed while this branch was open is released", "folder-audit-22-open" in got, got)
check("a claim taken after the branch's first commit (the next task) is kept", "claim-auto-release" not in got, got)
check("a claim from long before the branch is kept", "older" not in got, got)
check("another session's claim is never touched", "deck-videos" not in got, got)
other_q = dict(claims); other_q["status-md"] = {"session": ME, "at": "2026-11-20T13:30:00Z", "note": "routine/another-branch"}
check("the queue held for another branch of this session is kept", "status-md" not in cr.to_release(other_q, ME, BR, fork, first))
check("on main nothing is released", cr.to_release(claims, ME, "main", fork, first) == [])
check("no session id: nothing is released", cr.to_release(claims, "", BR, fork, first) == [])
check("no own commit yet: only the queue is released", cr.to_release(claims, ME, BR, fork, None) == ["status-md"])
check("a merged answer is recognised", cr.merged({"tool_response": {"merged": True, "sha": "x"}}) and cr.merged({"tool_response": '{"sha":"x","merged":true}'}))
check("a failed merge is not", not cr.merged({"tool_response": {"merged": False}}) and not cr.merged({"tool_response": "error"}))
# 28/12/2026: sessions merge with gh api in Bash. The command is a hint, GitHub's answer decides.
from datetime import timedelta
B = lambda c, r="": {"tool_name": "Bash", "tool_input": {"command": c}, "tool_response": {"stdout": r}}
PUT7 = "gh api -X PUT repos/o/r/pulls/7/merge -f merge_method=squash"
check("bash: a merge command names its PR", cr.shell_merge(B(PUT7)) == ("o/r", "7"), cr.shell_merge(B(PUT7)))
check("bash: no merge path, an auto-merge path or two PRs: nothing", [cr.shell_merge(B(c)) for c in ("git status", "gh api repos/o/r/pulls/7", "gh api -X PUT repos/o/r/pulls/7/ccr/auto_merge", PUT7 + "; " + PUT7.replace("/7/", "/8/"))] == [None] * 4)
check("bash: the merge path without PUT (a check whether it merged, an echo): nothing", [cr.shell_merge(B(c)) for c in ("gh api repos/o/r/pulls/7/merge", "echo repos/o/r/pulls/7/merge")] == [None] * 2)
check("another tool with such text: nothing", cr.shell_merge(dict(B(PUT7), tool_name="Write")) is None)
now, SHA = T("2026-12-28T20:00:00"), "a19c2cf"
pr = {"merged": True, "merged_at": "2026-12-28T19:59:30Z", "head": {"ref": BR, "sha": SHA}, "base": {"ref": "main"}}
check("merged just now, from this branch, to main", cr.just_merged(pr, BR, SHA, now))
for name, ch in {"not merged": {"merged": False}, "merged as text": {"merged": "true"}, "no merge time": {"merged_at": None}, "merged an hour ago": {"merged_at": "2026-12-28T19:00:00Z"},
                 "another branch": {"head": {"ref": "x", "sha": SHA}}, "a new commit on the same branch name": {"head": {"ref": BR, "sha": "old"}}, "not to main": {"base": {"ref": "dev"}}}.items():
    check("not released: " + name, not cr.just_merged(dict(pr, **ch), BR, SHA, now))
check("not released: GitHub gave no answer", not cr.just_merged({}, BR, SHA, now))


def run_main(payload, answer, repo="o/r"):
    """main() with git, gh and claim.sh replaced: the items released, and which PRs were read."""
    released, read = [], []
    class P:  # a finished process
        def __init__(s, out): s.stdout, s.returncode = out, 0
    def fake(a, **k):
        if a[-1] == "--list": return P(json.dumps({"claims": {"status-md": {"session": ME, "at": "2026-11-20T13:30:00Z", "note": BR}}}))
        released.append(a[2]); return P('{"ok":true,"released":true}')
    keep = (cr.git, cr.read_pr, cr.this_repo, cr.subprocess.run, sys.stdin, os.environ.get("CLAUDE_CODE_REMOTE_SESSION_ID"))
    cr.git = lambda a: BR if "--abbrev-ref" in a else SHA if a == ["rev-parse", "HEAD"] else ""
    cr.read_pr = lambda r, n: read.append((r, n)) or answer
    cr.this_repo = lambda: repo
    cr.subprocess.run = fake; sys.stdin = io.StringIO(json.dumps(payload)); os.environ["CLAUDE_CODE_REMOTE_SESSION_ID"] = ME
    try:
        with contextlib.redirect_stdout(io.StringIO()): cr.main()
    finally:
        cr.git, cr.read_pr, cr.this_repo, cr.subprocess.run, sys.stdin = keep[:5]
        os.environ.pop("CLAUDE_CODE_REMOTE_SESSION_ID") if keep[5] is None else os.environ.__setitem__("CLAUDE_CODE_REMOTE_SESSION_ID", keep[5])
    return released, read
import io, contextlib
fresh = dict(pr, merged_at=(datetime.now(now.tzinfo) - timedelta(seconds=5)).isoformat())
check("bash merge, output filtered: GitHub is asked and the queue is released", run_main(B(PUT7, "true"), fresh) == (["status-md"], [("o/r", "7")]), run_main(B(PUT7, "true"), fresh))
check("bash: output says merged, GitHub does not: nothing is released", run_main(B(PUT7, '{"merged":true}'), dict(fresh, merged=False))[0] == [])
check("bash: a merge in another repo: nothing, and GitHub is not asked", run_main(B(PUT7), fresh, "o/other") == ([], []))
check("bash: a plain command printing merged:true: nothing, and GitHub is not asked", run_main(B("cat x.json", '{"merged":true}'), fresh) == ([], []))
check("the MCP merge tool still releases", run_main({"tool_name": "mcp__github__merge_pull_request", "tool_response": {"merged": True}}, {}) == (["status-md"], []))
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    if hasattr(cr, "say"): cr.say("claim-release: released after the merge: x")
try: out = json.loads(buf.getvalue())
except Exception: out = {}
check("the message reaches the session (additionalContext JSON, not a plain print that stays in the transcript)",
      out.get("hookSpecificOutput", {}).get("hookEventName") == "PostToolUse" and "released after the merge" in out.get("hookSpecificOutput", {}).get("additionalContext", ""), buf.getvalue())
src = open(os.path.join(ROOT, ".claude", "hooks", "claim-release-on-merge.py"), encoding="utf-8").read()
check("no plain print of a claim-release message is left in the hook", 'print("claim-release' not in src)
s = json.load(open(os.path.join(ROOT, ".claude", "settings.json"), encoding="utf-8"))
hooked = any(set(h.get("matcher", "").split("|")) == {"Bash", "mcp__github__merge_pull_request"} and any("claim-release-on-merge.py" in x.get("command", "") for x in h.get("hooks", []))
             for h in s.get("hooks", {}).get("PostToolUse", []))
check("settings.json runs the hook after every merge, by the tool and by Bash", hooked)
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

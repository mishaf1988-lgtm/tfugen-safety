#!/usr/bin/env python3
"""cost-meter.py (09/12/2026, from Freehand): a line to Claude every 20 tool steps, tokens not dollars, nothing to
Michael, reads only what was added, never breaks a tool."""
import json, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK = os.path.join(ROOT, ".claude/hooks/cost-meter.py")
passed = failed = 0


def check(label, ok, info=None):
    global passed, failed
    if ok:
        passed += 1; print("  ✓ " + label)
    else:
        failed += 1; print("  ✗ " + label + ("  -> " + str(info)[:300] if info is not None else ""))


sd = tempfile.mkdtemp()
tp = os.path.join(sd, "t.jsonl")


def msg(i, tools, ctx=1000, out=50):
    return json.dumps({"type": "assistant", "message": {"id": "m" + str(i), "role": "assistant",
        "content": [{"type": "tool_use", "name": "Bash", "input": {}}] * tools,
        "usage": {"input_tokens": 10, "cache_read_input_tokens": ctx, "cache_creation_input_tokens": 0, "output_tokens": out}}}) + "\n"


def run(sess="s1", path=None):
    r = subprocess.run([sys.executable, HOOK], input=json.dumps({"session_id": sess, "transcript_path": path or tp, "tool_name": "Bash"}),
                       capture_output=True, text=True, env=dict(os.environ, ACTION_CARD_STATE=sd), timeout=20)
    return r.returncode, ((json.loads(r.stdout).get("hookSpecificOutput") or {}).get("additionalContext", "") if r.stdout.strip() else "")


open(tp, "w").write("".join(msg(i, 1) for i in range(19)))
rc, out = run()
check("19 steps: nothing", rc == 0 and out == "", out)
open(tp, "a").write(msg(19, 1, ctx=150000) + msg(19, 0, ctx=150000))  # the same message id twice (a streamed message): its usage once
rc, out = run()
check("step 20: one line with steps, tokens and the current context", "20 צעדים" in out and "150K" in out, out)
check("...tokens, not dollars", "$" not in out and "דולר" not in out, out)
st = json.load(open(os.path.join(sd, "cost-meter-s1.json")))
check("...a repeated message id is counted once", st["in"] == 19 * 1010 + 150010, st.get("in"))
rc, out = run()
check("no new steps: nothing again", out == "", out)
open(tp, "a").write("".join(msg(100 + i, 1) for i in range(19)))
check("39 steps: nothing", run()[1] == "")
open(tp, "a").write(msg(200, 1))
check("40 steps: the next line", "40 צעדים" in run()[1])
open(tp, "a").write('{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use"')  # half a line
rc, out = run()
check("a line still being written is not read yet, and nothing breaks", rc == 0 and json.load(open(os.path.join(sd, "cost-meter-s1.json")))["steps"] == 40)
check("no transcript: nothing, exit 0", run("s2", os.path.join(sd, "none.jsonl")) == (0, ""))
r = subprocess.run([sys.executable, HOOK], input="not json", capture_output=True, text=True, timeout=20)
check("bad input: exit 0, no output", r.returncode == 0 and r.stdout == "")
s = json.load(open(os.path.join(ROOT, ".claude/settings.json"), encoding="utf-8"))
check("settings: runs after every tool", any("cost-meter.py" in x.get("command", "") and e.get("matcher") == "*" for e in s["hooks"]["PostToolUse"] for x in e["hooks"]))
print("\ncost-meter-test: %d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

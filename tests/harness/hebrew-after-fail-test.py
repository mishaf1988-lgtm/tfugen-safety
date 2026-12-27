#!/usr/bin/env python3
"""hebrew-after-fail.py: a failed tool adds the Hebrew reminder; a green one says nothing."""
from _common import run, check, done
R = lambda **k: run("hebrew-after-fail.py", dict({"hook_event_name": "PostToolUse", "tool_name": "Bash"}, **k))
check("PostToolUseFailure: reminder, same event name", "לקח 13" in run("hebrew-after-fail.py", {"hook_event_name": "PostToolUseFailure", "tool_name": "Bash", "error": "x"}) and '"PostToolUseFailure"' in run("hebrew-after-fail.py", {"hook_event_name": "PostToolUseFailure"}))
check("a Python traceback in stdout: reminder", "לקח 13" in R(tool_response={"stdout": "Traceback (most recent call last):\n  File x\nAssertionError", "stderr": ""}))
check("a red test summary (24 passed, 1 failed): reminder", "לקח 13" in R(tool_response={"stdout": "eqi-test.js  22 passed, 1 failed"}))
check("a red test mark: reminder", "לקח 13" in R(tool_response={"stdout": "  ✗ editing keeps the status"}))
check("Exit code 1: reminder", "לקח 13" in R(tool_response="Exit code 1\nerror"))
check("is_error on the response: reminder", "לקח 13" in R(tool_response={"is_error": True, "content": "x"}))
check("green (24 passed, 0 failed): nothing", R(tool_response={"stdout": "24 passed, 0 failed\nALL GREEN"}) == "{}")
check("an ordinary result: nothing", R(tool_response={"stdout": "M index.html"}) == "{}")
code = {"stdout": "ok(x, '3 failed') // \u2717"}
check("reading a file that mentions a failure: nothing", R(tool_input={"command": "cd /r && cat a.js; grep -n x b.js | head"}, tool_response=code) == "{}")
check("a test run piped to tail: still a reminder", "לקח 13" in R(tool_input={"command": "cd /r && bash run.sh | tail"}, tool_response={"stdout": "1 failed"}))
check("an agent report that mentions a failure: nothing", R(tool_name="Agent", tool_response={"content": "3 failed"}) == "{}")
for c in ('grep -n "a|b" f.js', "cat f 2>&1 | head -3", "git log --oneline | head"):
    check("only reads (%s): nothing" % c, R(tool_input={"command": c}, tool_response=code) == "{}")
for c in ("git merge x 2>&1 | tail", "git push | tail -3", "echo $(node t.js)"):
    check("runs something (%s): reminder" % c, "לקח 13" in R(tool_input={"command": c}, tool_response=code))
check("bad input: nothing, no crash", run("hebrew-after-fail.py", {}) == "{}")
done()

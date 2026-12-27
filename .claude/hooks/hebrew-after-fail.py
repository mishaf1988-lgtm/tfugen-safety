#!/usr/bin/env python3
"""PostToolUse / PostToolUseFailure: after a tool that failed, remind that the
next message to Michael is in Hebrew (lesson 13: 36 recurrences by 07/10/2026,
most of them a short English line written right after a failed script or test;
hebrew-midturn.py warns only after the English line is out).

A failure is: the PostToolUseFailure event, or a tool response that reads like
one (Traceback, AssertionError, "Exit code N", "N failed", a red test mark).
The exact shape of a failed tool's hook input is checked live after install
(INSTALL.md, step 4).

Test:  python3 tests/harness/hebrew-after-fail-test.py
"""
import json, re, shlex, sys
sys.stdout.reconfigure(encoding="utf-8")  # Windows writes cp1255 (lesson 57)
sys.stdin.reconfigure(encoding="utf-8")

FAIL = re.compile(r"Traceback \(most recent call last\)|AssertionError|\bExit code [1-9]|\b[1-9]\d* failed\b|✗|FAILURES ABOVE|InputValidationError|<tool_use_error>")


# Only a command that runs something can fail quietly inside its output. Reading
# files (and other tools' results) quotes these words from code and reports.
READERS = {"cd", "cat", "sed", "grep", "head", "tail", "ls", "wc", "find", "echo", "awk", "cut", "sort", "uniq"}
GIT_READS = {"log", "show", "diff", "status", "grep"}
SEPARATORS = {";", ";;", "&", "&&", "|", "||", "|&"}


def only_reads(d):
    if d.get("tool_name") != "Bash":
        return True
    cmd = str((d.get("tool_input") or {}).get("command") or "")
    if "$(" in cmd or "`" in cmd or "-exec" in cmd:
        return False
    try:  # shlex keeps "a|b" inside quotes as one word, and 2>&1 is not a separator
        lex = shlex.shlex(cmd.replace("\n", " ; "), posix=True, punctuation_chars=True)
        lex.whitespace_split = True
        tokens = list(lex)
    except ValueError:
        return False
    segments = [[]]
    for t in tokens:
        if t in SEPARATORS:
            segments.append([])
        else:
            segments[-1].append(t)
    segments = [s for s in segments if s]
    return bool(segments) and all(s[0] in READERS or (s[0] == "git" and len(s) > 1 and s[1] in GIT_READS) for s in segments)


def failed(d):
    if d.get("hook_event_name") == "PostToolUseFailure":
        return True
    r = d.get("tool_response")
    if isinstance(r, dict) and (r.get("is_error") or r.get("isError")):
        return True
    if only_reads(d):
        return False
    try:
        s = r if isinstance(r, str) else json.dumps(r, ensure_ascii=False)
    except Exception:
        return False
    return bool(FAIL.search(s or ""))


def main():
    try:
        d = json.load(sys.stdin)
    except Exception:
        print("{}"); return
    if not failed(d):
        print("{}"); return
    ev = d.get("hook_event_name") or "PostToolUse"
    print(json.dumps({"hookSpecificOutput": {"hookEventName": ev, "additionalContext":
        "hebrew-after-fail (לקח 13): הכלי נכשל. ההודעה הבאה למיכאל, גם שורה אחת של \"מתקן\", בעברית."}}, ensure_ascii=False))


if __name__ == "__main__":
    main()

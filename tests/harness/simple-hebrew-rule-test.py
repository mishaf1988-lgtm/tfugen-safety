#!/usr/bin/env python3
# Rule of 11/12/2026 (Michael: "simple Hebrew as a standing rule"): every new work instruction for workers or
# contractors is written in simple technical Hebrew. The rule must exist in every file that the assistant, the
# training agents and Claude read, or it is forgotten. This test fails when one of them loses it.
import os, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
passed = failed = 0
def check(label, cond):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label)
def read(rel): return open(doc_path(rel), encoding="utf-8").read()

FILES = [".claude/rules/people-text.md", "project-files/wa-topics/docs.md",
         "project-files/routine-wa-assistant.md", "project-files/agent-common.md"]
MUST = ["פועל בשם פועל", "אסור ל...", "16 מילים", "יש להקפיד על", "שם פעולה", "קיצורים",
        "מוסיפים עובדה שלא הייתה במקור", "הצהרות והתחייבויות משפטיות", "טופס מבוקר קיים"]
for f in FILES:
    t = read(f)
    for m in MUST: check(f + ": " + m, m in t)
check("the core points to docs.md 0ב2ב", "0ב2ב" in read("project-files/routine-wa-core.md"))
check("the decision is in DECISIONS.md", "עברית פשוטה ככלל קבוע" in read("DECISIONS.md"))
if os.environ.get("BREAK"):  # deliberate break: the check must fail on text without the rule
    check("BREAK: a file without the rule must fail", "פועל בשם פועל" in "")
print("%d passed, %d failed" % (passed, failed)); sys.exit(1 if failed else 0)

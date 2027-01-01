#!/usr/bin/env python3
# 01/01/2027 (Michael: "he should be independent and lead me"; 29/12/2026 on drafts: "you should not stop on this"):
# the assistant does drafts, checks, follow-ups and filing of known forms without asking, and still waits for his tap
# on sending, database writes, calendar, deleting, money and mail-wake runs.
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import doc_path  # noqa: E402
sys.stdout.reconfigure(encoding="utf-8")
passed = failed = 0
def check(label, cond):
    global passed, failed
    if cond: passed += 1; print("  \u2713 " + label)
    else: failed += 1; print("  \u2717 " + label)
def read(rel): return open(doc_path(rel), encoding="utf-8").read()
core = read("project-files/routine-wa-core.md")
rule = next((l for l in core.split("\n") if l.startswith("0-\u05e2\u05d5\u05e9\u05d4.")), "")
check("the core has the do-and-report rule", bool(rule))
check("it covers drafts, search, follow-up and filing", all(w in rule for w in ["\u05d8\u05d9\u05d5\u05d8\u05ea \u05de\u05d9\u05d9\u05dc", "\u05d7\u05d9\u05e4\u05d5\u05e9", "`promise`", "\u05ea\u05d9\u05d5\u05e7"]))
check("approval stays for send, database, calendar, delete, money, mail-wake", all(w in rule for w in ["\u05e9\u05dc\u05d9\u05d7\u05d4", "\u05de\u05e1\u05d3", "\u05d9\u05d5\u05de\u05df", "\u05de\u05d7\u05d9\u05e7\u05d4", "\u05db\u05e1\u05e3", "mailwake.md"]))
check("a forward still needs approval (no replaces in mail_forward)", "`mail_forward`" in rule.split("\u05e0\u05e9\u05d0\u05e8")[-1])
check("the method no longer holds a draft for approval", "(\u05d8\u05d9\u05d5\u05d8\u05d4, \u05e8\u05e9\u05d5\u05de\u05d4" not in read("project-files/wa-topics/method.md"))
check("mail wake still needs approval for a draft", "\u05d0\u05d5 \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05d0\u05d3\u05dd \u05d1\u05dc\u05d9 \"\u05d1\u05e6\u05e2\"" in read("project-files/wa-topics/mailwake.md"))
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

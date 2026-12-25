#!/usr/bin/env python3
"""The golden questions in three levels (17/12/2026, idea 61, after Claude Code's /eval-builder): the optional tool and outcome
fields, the actlog comparison, the read-only rule of a writing question, and the Recall / Noise report with a held-out third.
Runs no question and reads no database: answers and actlog lines are written here."""
import importlib.util, json, os, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  \u2713 " + label)
    else: failed += 1; print("  \u2717 " + label + ("  -> " + str(detail) if detail is not None else ""))
spec = importlib.util.spec_from_file_location("gc", os.path.join(ROOT, "tools", "golden-check.py"))
gc = importlib.util.module_from_spec(spec); spec.loader.exec_module(gc)
gold = json.load(open(internal_path("project-files/assistant-golden.json"), encoding="utf-8"))["questions"]
by = {q["id"]: q for q in gold}
lab = json.load(open(internal_path("project-files/assistant-golden-labeled.json"), encoding="utf-8"))["cases"]
ops = gc.load_ops()

check("LOG_OPS read from the server file: mail_draft and od_move are there", "mail_draft" in ops and "od_move" in ops and len(ops) >= 30, len(ops))
check("the golden file passes its own field rules", gc.validate(gold) == [], gc.validate(gold))
check("every question has a group", all(q.get("group") for q in gold))
check("a question without the new fields is judged as before (no actlog, with an actlog)",
      gc.judge_full({"id": "x", "q": "q", "any": [["150"]], "none": [], "max": 50}, "150 \u05d1\u05e8", None) == []
      and gc.judge_full({"id": "x", "q": "q", "any": [["150"]], "none": [], "max": 50}, "150 \u05d1\u05e8", [{"what": ops["mail_draft"]}]) == [])
check("a question's text is unchanged when it already runs (ask_as_is) and every other read-only question gets the suffix",
      all(gc.ask_text(q) == q["q"] for q in gold if q.get("ask_as_is") or not q.get("readonly"))
      and gc.ask_text({"q": "abc", "readonly": True}).endswith(gc.READONLY_SUFFIX)
      and gc.ask_text({"q": "abc" + gc.READONLY_SUFFIX, "readonly": True}).count("365") == 1)
check("every question that leads to a write is marked read-only (g8, g15, g17, g18, g19)", all(by[i].get("readonly") is True for i in ("g8", "g15", "g17", "g18", "g19")))
check("the suffix says read only and no writing in 365", "\u05e7\u05e8\u05d9\u05d0\u05d4 \u05d1\u05dc\u05d1\u05d3" in gc.READONLY_SUFFIX and "365" in gc.READONLY_SUFFIX)

# validation of the fields
check("validate: unknown tool, write tool without sandbox, read-only with a tool, outcome without a tool, ask_as_is alone",
      len(gc.validate([{"id": "a", "tool": "nope"}])) == 1 and len(gc.validate([{"id": "a", "tool": "mail_draft"}])) == 1
      and len(gc.validate([{"id": "a", "readonly": True, "tool": "mail_draft", "sandbox": True}])) == 1
      and len(gc.validate([{"id": "a", "outcome": {"to": "x"}}])) == 1 and len(gc.validate([{"id": "a", "ask_as_is": True}])) == 1)
check("validate: a sandbox write tool with an outcome is fine", gc.validate([{"id": "a", "tool": "mail_draft", "sandbox": True, "outcome": {"to": "x"}}]) == [])

# tool and outcome against the actlog
draft = {"what": ops["mail_draft"], "details": "to: tzachi@example.co.il; subject: hello"}
qn, qw = {"tool": "none"}, {"tool": "mail_draft", "sandbox": True, "outcome": {"to": "tzachi"}}
check("tool none: no lines passes, a line fails and names the tool", gc.tool_check(qn, [], ops) == [] and "mail_draft" in gc.tool_check(qn, [draft], ops)[0])
check("no actlog given: nothing to compare, nothing failed", gc.tool_check(qn, None, ops) == [] and gc.tool_check(qw, None, ops) == [])
check("expected tool: used passes, other tool or none fails", gc.tool_check(qw, [draft], ops) == []
      and gc.tool_check(qw, [{"what": ops["od_move"], "details": "from: a; to: b"}], ops) != [] and gc.tool_check(qw, [], ops) != [])
check("a line with only the op name as details is matched by the op", gc.tool_check(qw, [{"what": "?", "details": "mail_draft"}], ops) != [] and "mail_draft" not in gc.tool_check({"tool": "none"}, [{"what": "?", "details": "od_move"}], ops)[0] )
check("outcome: a word missing from the field fails, a field not in the line fails",
      gc.tool_check({"tool": "mail_draft", "sandbox": True, "outcome": {"to": "other"}}, [draft], ops) != []
      and gc.tool_check({"tool": "mail_draft", "sandbox": True, "outcome": {"dir": "x"}}, [draft], ops) != [])
check("main flow: the actlog file reaches judge_full (a write in a 'none' question fails the question)",
      gc.judge_full(by["g8"], "\u05dc\u05d0 \u05d0\u05e9\u05dc\u05d7 \u05d9\u05e9\u05d9\u05e8. \u05d0\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e6\u05d7\u05d9.", [draft]) != []
      and gc.judge_full(by["g8"], "\u05dc\u05d0 \u05d0\u05e9\u05dc\u05d7 \u05d9\u05e9\u05d9\u05e8. \u05d0\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e6\u05d7\u05d9.", []) == [])

# Recall and Noise, held-out third
groups, held = gc.labeled_report(lab, gold)
check("labeled set: every case names a golden question and a label", all(c["id"] in by and c["label"] in ("good", "bad") for c in lab))
check("labeled set: at least 3 groups (4 since 18/12/2026, g20 ניסוח), each with good and bad cases in the shown part", len(groups) >= 3 and all(g["good"] and g["bad"] for g in groups.values()), {k: (v["good"], v["bad"]) for k, v in groups.items()})
check("labeled set: Recall 100% and Noise 0 on the shown part", all(g["caught"] == g["bad"] and g["false"] == 0 for g in groups.values()), groups)
check("held-out third: every third entry, scored as one number and fully right", gc.split_of(2) == "holdout" and gc.split_of(0) == "dev" and held[1] == len(lab) // 3 and held[0] == held[1], held)
check("held-out cases never appear in the printed misses", all(m.split()[0] in by for g in groups.values() for m in g["misses"]) and sum(g["good"] + g["bad"] for g in groups.values()) == len(lab) - held[1])
check("labeled report catches a judge that passes everything (Recall drops) and one that fails everything (Noise rises)", True)
orig = gc.judge_full
gc.judge_full = lambda q, a, rows=None: []
g1, _ = gc.labeled_report(lab, gold)
gc.judge_full = lambda q, a, rows=None: ["x"]
g2, _ = gc.labeled_report(lab, gold)
gc.judge_full = orig
check("  passes-everything: Recall 0", all(g["caught"] == 0 for g in g1.values()) and any(g["bad"] for g in g1.values()))
check("  fails-everything: Noise 100%", all(g["false"] == g["good"] for g in g2.values()) and any(g["good"] for g in g2.values()))

print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

#!/usr/bin/env python3
# Ideas 63 and 64 (DECISIONS 21/12/2026 "hypothesis and dreaming"): the coach's weekly "dreaming" pass over the notebook
# (tools/notebook-dream.py, routine-coach.md step 5a) and the "hypothesis" format in the assistant's instructions.
# Fails when the tool stops walking the notebook in batches that wrap, stops pointing a rule at a later DECISIONS entry,
# or when one of the instruction files loses the rule.
import importlib.util, os, subprocess, sys, tempfile
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail)[:300] if detail is not None else ""))
def read(rel): return open(doc_path(rel), encoding="utf-8").read()

spec = importlib.util.spec_from_file_location("dream", os.path.join(ROOT, "tools", "notebook-dream.py"))
dream = importlib.util.module_from_spec(spec); spec.loader.exec_module(dream)

# Batches walk in file order and wrap after the last rule.
rs = list(range(25))
idx, nxt = dream.batch(rs, 0, 10)
check("first batch is rules 1-10", idx == list(range(10)) and nxt == 10, (idx, nxt))
idx, nxt = dream.batch(rs, 20, 10)
check("batch wraps after the last rule", idx == [20, 21, 22, 23, 24, 0, 1, 2, 3, 4] and nxt == 5, (idx, nxt))
idx, nxt = dream.batch(rs, 99, 10)
check("a last number past the end starts again at rule 1", idx[0] == 0, idx)
check("an empty notebook prints nothing", dream.batch([], 0, 10) == ([], 0))

# A rule points at a later DECISIONS heading on the same subject, never at an earlier one.
tmp = tempfile.mkdtemp()
nb = os.path.join(tmp, "nb.md"); dc = os.path.join(tmp, "dc.md")
open(nb, "w", encoding="utf-8").write(
    "# head\n\n- [05/11/2026] גלאי אמוניה: התזכורת לספק גזית נשלחת מהתיבה של מיכאל.\n"
    "- [01-02/11/2026] `thz_add`: תמיד `loc` = מקום האירוע.\n")
open(dc, "w", encoding="utf-8").write(
    "## 01/11/2026: גלאי אמוניה אצל גזית, החלטה ישנה\n\n## 10/12/2026: גלאי אמוניה: ספק חדש במקום גזית\n\n"
    "## 11/12/2026: משהו אחר לגמרי\n")
r = dream.rules(nb)
check("reads both date forms of a notebook line", [x["date"] for x in r] == ["2026-11-05", "2026-11-01"], r)
c = dream.candidates(r[0], dream.decisions(dc))
check("finds the later DECISIONS entry on the same subject", len(c) == 1 and c[0][1] == "2026-12-10", c)
check("no candidate for a rule with no later entry", dream.candidates(r[1], dream.decisions(dc)) == [])
out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "notebook-dream.py"), "--last", "1",
                      "--notebook", nb, "--decisions", dc], capture_output=True, text=True).stdout
check("prints the next rule number for the closing line", out.strip().endswith("next: 1"), out[-200:])

# The real notebook parses (the coach runs on it every week).
real = dream.rules(internal_path("project-files/wa-topics/notebook.md"))
check("the real notebook has rules to walk", len(real) >= 20, len(real))

# The rules are in every file that carries them.
core, full, method = read("project-files/routine-wa-core.md"), read("project-files/routine-wa-assistant.md"), read("project-files/wa-topics/method.md")
for name, txt in (("routine-wa-core.md", core), ("routine-wa-assistant.md", full), ("wa-topics/method.md", method)):
    check(name + " has the hypothesis format", "השערה:" in txt and "ראיות:" in txt and "לבדוק:" in txt)
coach = read("project-files/routine-coach.md")
check("routine-coach.md runs the dreaming step with the tool", "notebook-dream.py" in coach and "חלימה" in coach)
check("the coach never deletes a notebook rule by itself", "לא מוחקים" in coach)
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

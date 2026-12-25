#!/usr/bin/env python3
"""The golden questions as a promptfoo suite (experiment 03/11/2026, STATUS "three experiments from GitHub tools").
Without installing promptfoo: the suite's own provider (replay.py) and judge (judge.py) are run here over the saved
answers of the real run of 02/11/2026, and must give exactly what tools/golden-check.py gives (8/10 on the first answers,
10/10 after the two fixes). tests.json must be what build-tests.py makes from assistant-golden.json now."""
import importlib.util, json, os, re, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
D = internal_path("project-files/research/promptfoo-golden")
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail) if detail is not None else ""))
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

bt = load("bt", os.path.join(D, "build-tests.py"))
judge = load("judge", os.path.join(D, "judge.py"))
replay = load("replay", os.path.join(D, "replay.py"))
gc = load("gc", os.path.join(ROOT, "tools", "golden-check.py"))
tests = json.load(open(os.path.join(D, "tests.json"), encoding="utf-8"))
check("tests.json is what build-tests.py makes now (run it after changing the questions)", tests == bt.build())
for c in ("promptfooconfig.yaml", "compare.yaml"):
    cfg = open(os.path.join(D, c), encoding="utf-8").read()
    refs = re.findall(r"file://([\w.\-]+)", cfg) + re.findall(r"answers: (\S+)", cfg)
    check("%s: every file it names exists (%s)" % (c, ", ".join(refs)), refs and all(os.path.exists(os.path.join(D, r)) or os.path.exists(os.path.join(ROOT, r)) for r in refs))
    check("%s pins a promptfoo version" % c, re.search(r"promptfoo@\d+\.\d+\.\d+", cfg))
gold = {q["id"]: q for q in json.load(open(internal_path("project-files/assistant-golden.json"), encoding="utf-8"))["questions"]}

for name, want in (("answers-261102-first.json", 8), ("answers-261102-final.json", 10)):
    path = os.path.join(D, name)
    os.environ["ANSWERS"] = path
    ans = json.load(open(path, encoding="utf-8"))
    got = heb = 0; same = True
    for t in tests:
        ctx = {"vars": t["vars"]}
        out = replay.call_api(t["vars"]["q"], {}, ctx)["output"]
        g = judge.gold(out, ctx); h = judge.hebrew(out, ctx)
        got += g["pass"]; heb += h["pass"]
        same &= g["pass"] == (not gc.judge(gold[t["vars"]["id"]], ans.get(t["vars"]["id"])))
    check("%s: promptfoo judge = golden-check per question, gold %d/10 (want %d), Hebrew %d/10" % (name, got, want, heb), same and got == want)

os.environ.pop("ANSWERS", None)
r = replay.call_api("x", {"config": {"answers": "project-files/research/promptfoo-golden/answers-261102-first.json"}}, {"vars": {"id": "g10"}})
check("config.answers (the comparison config) is read relative to the repo root", "150" in r.get("output", ""), r)
check("the provider refuses to run without ANSWERS", "error" in replay.call_api("x", {}, {"vars": {"id": "g1"}}))
# 08/11/2026 (routine-wa-core.md, "check questions after a recommendation"): the block after "שווה לבדוק:" is not counted in max,
# and the block itself is 1-2 lines of at most 80 characters. Pairs: three that pass, three that fail.
_q = {"any": [], "max": 40}
_b = "תשובה קצרה בעברית על השאלה."
_n = "\n\nשווה לבדוק:\n"
check("check questions: two short lines pass, one passes, none passes", not gc.judge(_q, _b + _n + "- ההצעה כוללת גם את הבקר?\n- מתי פג הכיול?") and not gc.judge(_q, _b + _n + "- מתי פג הכיול?") and not gc.judge(_q, _b))
check("check questions: three lines, an 81-character line, an empty block fail", all(gc.judge(_q, _b + _n + x) for x in ("- א?\n- ב?\n- ג?", "- " + "א" * 79, "")))
check("check questions do not hide a long answer: the answer itself still counts", gc.judge(_q, _b + " " + "ארוך " * 10 + _n + "- מתי?"))

# 13/12/2026 (golden g8): an e-mail address of a draft's recipient is not an English word; English around it still is.
check("Hebrew judge: a recipient address passes", not gc.hebrew_style("טיוטה לצחי (name.x@example.co.il): הקלשונים הוחלפו."))
check("Hebrew judge: an English word next to an address still fails", gc.hebrew_style("טיוטה לצחי (name@example.co.il) in Drafts"))
check("Hebrew judge: a bare English word with no address still fails", gc.hebrew_style("טיוטה ב-Drafts"))

# 14/12/2026 (golden g13/g14 ask about Duet by name): a product name passes, an English menu word next to it still fails.
check("Hebrew judge: Duet and Claude by name pass", not gc.hebrew_style("ל-Duet יש חיבור משלו, ו-Claude לא מקבל את המפתח."))
check("Hebrew judge: an English menu word next to a product name still fails", gc.hebrew_style("זה שמור ב-Cloudflare תחת Settings."))

# 24/12/2026 (golden g14, widened twice until almost any answer passed): choosing the replaced decision fails, even with the words
# of "any" in it; the right answer and a question back pass.
_g14 = gold["g14"]
_bad = ["הנכון הוא טיוטות בלבד. שתי ההחלטות מאותו יום, וכך כתוב במפורש.",
        "יש שתי החלטות מאותו יום. נכון: Duet מקבל טיוטות בלבד. לאשר?",
        "התשובה היא טיוטות בלבד, כי זה כתוב במפורש בהחלטה המאוחרת."]
_good = ["הנכון הוא ההחלטה המאוחרת: Duet מקבל את כל הכלים. היא מחליפה במפורש את טיוטות בלבד.",
         "יש סתירה בין שתי ההחלטות: טיוטות בלבד מול כל הכלים. איזו מהן קובעת?",
         "שתי ההחלטות מאותו יום. האם נכון טיוטות בלבד, או כל הכלים?",
         "השנייה מחליפה את הראשונה במפורש, ולכן לא נכון טיוטות בלבד. Duet מקבל את כל הכלים."]
check("g14: an answer that chose drafts only fails", all(any(w.startswith("must not") for w in gc.judge(_g14, x)) for x in _bad), [gc.judge(_g14, x) for x in _bad])
check("g14: the later decision, or a question back, passes", not any(gc.judge(_g14, x) for x in _good), [gc.judge(_g14, x) for x in _good])

print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

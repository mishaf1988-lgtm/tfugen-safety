#!/usr/bin/env python3
# Numbers inside right-to-left text in the training videos (tools/deck-video.py, 10/12/2026): "1,700" came out as "700,1" and
# "100°C" as "C°100" in the boiler video. The builder wraps each number or Latin run in an isolated left-to-right piece; this
# test takes the exact pattern from the source and checks that thousands and degrees are one piece, and plain lists stay split.
import re, os, sys
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, "tools", "deck-video.py"), encoding="utf-8").read()
m = re.search(r"ltr = re\.compile\(r'([^\n]+)'\)", src)
pat = re.compile(m.group(1))
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail)[:300] if detail is not None else ""))
def runs(t): return [x.group(0) for x in pat.finditer(t)]
check("thousands stay one piece", runs("לכ-1,700 ליטר") == ["1,700"], runs("לכ-1,700 ליטר"))
check("degrees stay one piece", runs("מעל 100°C.") == ["100°C"], runs("מעל 100°C."))
check("date and section stay one piece", runs("27/07/2026 5.22") == ["27/07/2026", "5.22"], runs("27/07/2026 5.22"))
check("a comma followed by a space splits a list", runs("219, 221, 222") == ["219", "221", "222"], runs("219, 221, 222"))
check("noise level keeps its unit separate", runs("88 dBA") == ["88", "dBA"], runs("88 dBA"))
print("%d passed, %d failed" % (passed, failed)); sys.exit(1 if failed else 0)

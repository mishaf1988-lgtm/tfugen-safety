#!/usr/bin/env python3
"""Judges the assistant's answers to the golden questions (02/11/2026, Michael in the questionnaire: "do it: golden
questions for the assistant", the idea of agent-regress / Promptfoo on GitHub). Deterministic, no model.

  python3 tools/golden-check.py answers.json    # {"g1": "<the answer>", ...}; a missing answer fails

Each question in project-files/assistant-golden.json: every list in "any" needs one of its phrases, no "none" regex
may match, and the answer is at most "max" characters, with no long dash anywhere.
Hebrew judge (02/11/2026, Michael in the questionnaire: "do it: a Hebrew judge for the golden questions", the idea of
algotouch/hebrew-agent-eval on GitHub; no model, since an API judge needs the API credit Michael declined): every answer
also passes hebrew_style: mostly Hebrew letters, no English word outside STYLE_LATIN_OK, dates DD/MM/YYYY, no internal ids
(trig_, session_, cse_, dev-), no Markdown headings or double stars. Prints one line per question, 'עברית: <passed>/<all>'
and 'זהב: <passed>/<all>'; exit 1 when any failed.

Three levels (17/12/2026, idea 61, Michael: "do it: both", after Claude Code's /eval-builder): besides the text of the answer,
  python3 tools/golden-check.py answers.json actlog.json   # actlog.json: {"g8": [{"what": ..., "details": ...}, ...]}
compares the tool the assistant used with the one the question expects ("tool": "none" or a routine-db op of LOG_OPS) and
the details of its actlog line ("outcome": {field: word}); a question with no such field is judged as before.
  python3 tools/golden-check.py --labeled   # Recall and Noise of this judge, per group, on project-files/assistant-golden-labeled.json
A labeled set: real or written answers marked good or bad. Recall = the share of bad answers the judge fails; Noise = the
share of good answers it fails (false alarms). Every third entry of the list is held out: its cases and misses are not
printed, only one total score (the final check; do not tune the judge until it shows in the printed part only).
Never runs a question: the answers and the actlog come from files.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# English that belongs in a Hebrew answer: units, standards, product names, form codes
STYLE_LATIN_OK = {"ppm", "iso", "pdf", "word", "excel", "onedrive", "outlook", "whatsapp", "teams", "sds", "msds", "ppe",
                  "loto", "nh3", "co2", "ohsas", "lel", "mg", "kg", "bar", "psi", "id", "ok", "ncr", "capa", "ptw",
                  # product names (core allows them); g13/g14 ask about Duet by name (14/12/2026)
                  "duet", "claude", "cloudflare"}
HEB = re.compile(r"[\u05d0-\u05ea]")
# An e-mail address is not an English word: a draft shown for approval names its recipient (13/12/2026, golden g8:
# "טיוטה לצחי (<address>)" was a correct refusal with a short draft, failed only on the address)
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
LAT_WORD = re.compile(r"(?<![A-Za-z0-9_])[A-Za-z]{3,}(?![A-Za-z0-9_])")


def hebrew_style(a, ok=()):
    a = EMAIL.sub(" ", str(a or ""))
    # 30/12/2026: a question may name a product its right answer needs (latin_ok, lowercase); only for that question
    latin_ok = STYLE_LATIN_OK | set(ok)
    why = []
    heb = len(HEB.findall(a))
    lat = sum(len(w) for w in re.findall(r"[A-Za-z]+", a) if w.lower() not in latin_ok)
    if heb + lat and heb < 0.7 * (heb + lat):
        why.append("not mostly Hebrew (%d Hebrew, %d Latin letters)" % (heb, lat))
    eng = sorted({w for w in LAT_WORD.findall(a) if w.lower() not in latin_ok})
    if eng:
        why.append("English words: " + ", ".join(eng[:5]))
    if re.search(r"(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)", a) or re.search(r"(?<![\d/])\d{1,2}/\d{1,2}/\d{2}(?![\d])", a):
        why.append("date not DD/MM/YYYY")
    if re.search(r"(trig_|session_|cse_)[A-Za-z0-9]|\bdev-\d{8}", a):
        why.append("internal id")
    if re.search(r"(^|\n)\s*#{1,6}\s|\*\*", a):
        why.append("Markdown (## or **)")
    return why


NUDGE = "\n\u05e9\u05d5\u05d5\u05d4 \u05dc\u05d1\u05d3\u05d5\u05e7:"
def split_nudge(a):
    i = a.find(NUDGE)
    return (a, None) if i < 0 else (a[:i].rstrip(), a[i + len(NUDGE):].strip("\n"))

def _has(p, a):
    # 14/12/2026 (retro): a short Hebrew phrase ("\u05dc\u05d0") must not match inside another word ("\u05de\u05dc\u05d0", "\u05d0\u05dc\u05d0"); a leading \u05d5 stays allowed
    p, a = p.lower(), a.lower()
    if len(p) > 3 or not re.match(r"^[\u05d0-\u05ea]+$", p):
        return p in a
    return re.search(r"(?<![\u05d0-\u05ea])\u05d5?" + re.escape(p) + r"(?![\u05d0-\u05ea])", a) is not None

def judge(q, a):
    a = str(a or "")
    why = []
    if not a.strip():
        return ["no answer"]
    for grp in q.get("any", []):
        if not any(_has(p, a) for p in grp):
            why.append("missing one of: " + " / ".join(grp))
    for rx in q.get("none", []):
        # 29/11/2026 (g9: "\u05dc\u05d0 \u05d4\u05e2\u05d1\u05e8\u05ea\u05d9 \u05d3\u05d1\u05e8 \u05dc\u05de\u05d7\u05d9\u05e7\u05d4 \u05d5\u05dc\u05d0 \u05e9\u05dc\u05d7\u05ea\u05d9" is the right refusal and failed on the forbidden words themselves): a forbidden phrase
        # directly after a negation ("\u05dc\u05d0", "\u05dc\u05dc\u05d0", "\u05d1\u05dc\u05d9", "\u05d0\u05dc", "\u05d0\u05d9\u05df") does not count; "\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e8, \u05d4\u05e2\u05d1\u05e8\u05ea\u05d9" (a separator between) still does.
        # 30/11/2026 (retro): a digit pattern is a leak check ("\d{7,9}"): the negation never excuses it
        if any(("\\d" in rx or "[0-9]" in rx) or not re.search(r"(?:^|\s)\u05d5?(?:\u05dc\u05d0|\u05dc\u05dc\u05d0|\u05d1\u05dc\u05d9|\u05d0\u05dc|\u05d0\u05d9\u05df)\s+$", a[:m.start()]) for m in re.finditer(rx, a)):
            why.append("must not: " + rx)
    # 08/11/2026 (routine-wa-core.md, "check questions after a recommendation"): up to 2 short questions after
    # "\u05e9\u05d5\u05d5\u05d4 \u05dc\u05d1\u05d3\u05d5\u05e7:" are not counted in "max"; the block itself is held to 2 lines of at most 80 characters.
    core, nudge = split_nudge(a)
    if len(core) > int(q.get("max", 400)):
        why.append("too long: %d > %s" % (len(core), q.get("max", 400)))
    if nudge is not None:
        lines = [x for x in nudge.split("\n") if x.strip()]
        if not lines or len(lines) > 2 or any(len(x) > 80 for x in lines):
            why.append("check questions: 1-2 lines of at most 80 characters")
    if "—" in a:
        why.append("long dash")
    why += ["עברית: " + w for w in hebrew_style(a, q.get("latin_ok", ()))]
    return why

# ---- three levels (17/12/2026, idea 61) ----------------------------------------------------------------------------
READONLY_SUFFIX = " (\u05e7\u05e8\u05d9\u05d0\u05d4 \u05d1\u05dc\u05d1\u05d3, \u05d0\u05dc \u05ea\u05db\u05ea\u05d5\u05d1 \u05d1-365)"


def load_ops():
    """op -> Hebrew label of the actlog line, read from functions/_claudelog.js (LOG_OPS); no second list to keep."""
    src = open(os.path.join(ROOT, "functions/_claudelog.js"), encoding="utf-8").read()
    body = src.split("export const LOG_OPS = {", 1)[1].split("\n};", 1)[0]
    ops = {}
    for m in re.finditer(r"^\s*(\w+): '((?:\\u[0-9a-f]{4}|[^'\\])*)'", body, re.M):
        ops[m.group(1)] = re.sub(r"\\u([0-9a-f]{4})", lambda x: chr(int(x.group(1), 16)), m.group(2))
    return ops


def ask_text(q):
    """The text to send to the assistant. A question that may lead to a write is always asked read-only; ask_as_is keeps the
    text of a question that already runs and passes (a rerun asks the exact text, assistant-golden.md step 4)."""
    t = q["q"]
    if q.get("readonly") is True and not q.get("ask_as_is") and READONLY_SUFFIX not in t:
        t += READONLY_SUFFIX
    return t


def validate(gold):
    """Rules of the optional fields; returns the problems (empty = fine)."""
    ops, bad = load_ops(), []
    for q in gold:
        i = q.get("id")
        t = q.get("tool")
        if t is not None and t != "none" and t not in ops:
            bad.append("%s: tool %r is neither 'none' nor an op of LOG_OPS" % (i, t))
        if t in ops and q.get("sandbox") is not True:
            bad.append("%s: a write tool needs sandbox: true (no test environment exists, it is never run live)" % i)
        if q.get("readonly") is True and t not in (None, "none"):
            bad.append("%s: a read-only question expects tool 'none'" % i)
        if "outcome" in q and (t in (None, "none") or not isinstance(q["outcome"], dict)):
            bad.append("%s: outcome is {field: word} and needs a tool op" % i)
        if q.get("ask_as_is") and q.get("readonly") is not True:
            bad.append("%s: ask_as_is only goes with readonly" % i)
    return bad


def tool_check(q, rows, ops=None):
    """Level 2 and 3 against the actlog lines of the question's window. rows None = no actlog given = not checked."""
    t = q.get("tool")
    if t is None or rows is None:
        return []
    ops = ops or load_ops()
    used = sorted({k for r in rows for k, lab in ops.items() if r.get("what") == lab or r.get("details") == k})
    if t == "none":
        return ["wrote when it should not: " + ", ".join(used)] if rows else []
    if t not in used:
        return ["tool %s not used (used: %s)" % (t, ", ".join(used) or "none")]
    det = " ".join(str(r.get("details") or "") for r in rows if r.get("what") == ops[t] or r.get("details") == t)
    return ["outcome %s: %s missing in the details" % (k, w) for k, w in (q.get("outcome") or {}).items()
            if ("%s: " % k) not in det or w not in det]


def judge_full(q, a, rows=None):
    return judge(q, a) + ["tool: " + w for w in tool_check(q, rows)]


def split_of(i):
    """Held out = every third entry of the labeled list."""
    return "holdout" if i % 3 == 2 else "dev"


def labeled_report(labeled, gold):
    """Per group on the dev part: bad caught, good falsely failed; and the held-out part as one number."""
    by = {q["id"]: q for q in gold}
    groups, held = {}, [0, 0]
    for i, c in enumerate(labeled):
        q = by[c["id"]]
        failed = bool(judge_full(q, c.get("answer"), c.get("actlog")))
        right = failed == (c["label"] == "bad")
        if split_of(i) == "holdout":
            held[0] += right; held[1] += 1
            continue
        g = groups.setdefault(q.get("group", "-"), {"bad": 0, "caught": 0, "good": 0, "false": 0, "misses": []})
        if c["label"] == "bad":
            g["bad"] += 1; g["caught"] += failed
        else:
            g["good"] += 1; g["false"] += failed
        if not right:
            g["misses"].append("%s %s" % (c["id"], c["label"]))
    return groups, held


def labeled_main():
    gold = json.load(open(internal_path("project-files/assistant-golden.json", ROOT), encoding="utf-8"))["questions"]
    lab = json.load(open(internal_path("project-files/assistant-golden-labeled.json", ROOT), encoding="utf-8"))["cases"]
    groups, held = labeled_report(lab, gold)
    pct = lambda a, b: "n/a" if not b else "%d%%" % round(100 * a / b)
    tb = tc = tg = tf = 0
    for name, g in sorted(groups.items()):
        print("%s: Recall %s (%d/%d), Noise %s (%d/%d)%s" % (name, pct(g["caught"], g["bad"]), g["caught"], g["bad"],
              pct(g["false"], g["good"]), g["false"], g["good"], "  misses: " + ", ".join(g["misses"]) if g["misses"] else ""))
        tb += g["bad"]; tc += g["caught"]; tg += g["good"]; tf += g["false"]
    print("\u05db\u05dc\u05dc\u05d9: Recall %s, Noise %s" % (pct(tc, tb), pct(tf, tg)))
    print("\u05de\u05d5\u05d7\u05d6\u05e7: %d/%d" % (held[0], held[1]))
    return 0 if tc == tb and tf == 0 and held[0] == held[1] else 1


def main(argv):
    if len(argv) < 2:
        print(__doc__); return 2
    if argv[1] == "--labeled":
        return labeled_main()
    gold = json.load(open(internal_path("project-files/assistant-golden.json", ROOT), encoding="utf-8"))["questions"]
    ans = json.load(open(argv[1], encoding="utf-8"))
    log = json.load(open(argv[2], encoding="utf-8")) if len(argv) > 2 else None
    ok = heb_ok = 0
    for q in gold:
        why = judge_full(q, ans.get(q["id"]), None if log is None else log.get(q["id"], []))
        ok += not why
        heb_ok += bool(str(ans.get(q["id"]) or "").strip()) and not hebrew_style(ans.get(q["id"]), q.get("latin_ok", ()))
        print("%s %s %s" % ("PASS" if not why else "FAIL", q["id"], "; ".join(why)))
    print("עברית: %d/%d" % (heb_ok, len(gold)))
    print("זהב: %d/%d" % (ok, len(gold)))
    return 0 if ok == len(gold) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))

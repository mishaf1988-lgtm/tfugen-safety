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
"""
import json, os, re, sys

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


def hebrew_style(a):
    a = EMAIL.sub(" ", str(a or ""))
    why = []
    heb = len(HEB.findall(a))
    lat = sum(len(w) for w in re.findall(r"[A-Za-z]+", a) if w.lower() not in STYLE_LATIN_OK)
    if heb + lat and heb < 0.7 * (heb + lat):
        why.append("not mostly Hebrew (%d Hebrew, %d Latin letters)" % (heb, lat))
    eng = sorted({w for w in LAT_WORD.findall(a) if w.lower() not in STYLE_LATIN_OK})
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
    why += ["עברית: " + w for w in hebrew_style(a)]
    return why


def main(argv):
    if len(argv) < 2:
        print(__doc__); return 2
    gold = json.load(open(os.path.join(ROOT, "project-files/assistant-golden.json"), encoding="utf-8"))["questions"]
    ans = json.load(open(argv[1], encoding="utf-8"))
    ok = heb_ok = 0
    for q in gold:
        why = judge(q, ans.get(q["id"]))
        ok += not why
        heb_ok += bool(str(ans.get(q["id"]) or "").strip()) and not hebrew_style(ans.get(q["id"]))
        print("%s %s %s" % ("PASS" if not why else "FAIL", q["id"], "; ".join(why)))
    print("עברית: %d/%d" % (heb_ok, len(gold)))
    print("זהב: %d/%d" % (ok, len(gold)))
    return 0 if ok == len(gold) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))

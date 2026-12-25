#!/usr/bin/env python3
# The WhatsApp assistant runs on the short core (project-files/routine-wa-core.md, split 30/10/2026 for speed and cost)
# plus project-files/wa-topics/*.md. The full procedure (routine-wa-assistant.md) kept getting rules the core lacked
# (od_swap and flow 10, the tools rule 0ב4, the work-branch line, "saved", docMarks). This test fails when the full
# procedure names a routine-db op or a server gate that neither the core nor any topic file mentions, unless it is listed
# in FULL_ONLY with the reason the assistant does not need it on an ordinary WhatsApp message.
import glob, os, re, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail)[:300] if detail is not None else ""))
def read(rel): return open(doc_path(rel), encoding="utf-8").read()

FULL_SECTION = "## רק בנוהל המלא"
# Names the full procedure mentions that the assistant does not use on a WhatsApp message. Each needs a reason.
# Do not add a name here to hide a real gap: add the rule to the core or to a wa-topics file instead.
FULL_ONLY = {
}

full = read("project-files/routine-wa-assistant.md")
core = read("project-files/routine-wa-core.md")
topics = {doc_rel(p): open(p, encoding="utf-8").read() for p in sorted(glob.glob(internal_path("project-files/wa-topics/*.md")))}
covered = core + "\n" + "\n".join(topics.values())

# The routine-db ops, from the server itself.
rdb = read("functions/api/routine-db.js")
ops = set(re.findall(r"\bop === '([A-Za-z0-9_-]+)'", rdb))
# Server functions (gates such as claimGate, refusesWithoutFlow, savedFresh): camelCase names declared in functions/.
src = ""
for p in glob.glob(os.path.join(ROOT, "functions/**/*.js"), recursive=True):
    src += open(p, encoding="utf-8").read() + "\n"
funcs = set(re.findall(r"\bfunction\s+([a-z][a-z0-9]*[A-Z][A-Za-z0-9]*)", src))
funcs |= set(re.findall(r"\b(?:const|let)\s+([a-z][a-z0-9]*[A-Z][A-Za-z0-9]*)\s*=\s*(?:async\s*)?(?:\(|function|[a-z_]+\s*=>)", src))
check("found the routine-db ops in the server (sanity)", len(ops) >= 40, len(ops))
check("found the server functions (sanity)", len(funcs) >= 40, len(funcs))

names = set()
for span in re.findall(r"`([^`\n]+)`", full):
    names.update(n for n in re.findall(r'"op"\s*:\s*"([\w-]+)"', span) if n in ops)
    if re.fullmatch(r"[A-Za-z_][\w-]*", span) and (span in ops or span in funcs): names.add(span)
check("the full procedure names ops and gates (sanity)", len(names) >= 30, sorted(names))

def mentioned(name, text): return re.search(r"(?<![\w-])" + re.escape(name) + r"(?![\w-])", text) is not None
for n in sorted(names):
    if n in FULL_ONLY: continue
    where = [f for f, t in topics.items() if mentioned(n, t)] + (["core"] if mentioned(n, core) else [])
    check("`" + n + "` is in the core or a wa-topics file", bool(where), "add a short line with a pointer, or FULL_ONLY with a reason")
for n, why in FULL_ONLY.items():
    check("FULL_ONLY `" + n + "` has a reason", bool(why.strip()))
    check("FULL_ONLY `" + n + "` is still in the full procedure", mentioned(n, full), "remove it from FULL_ONLY")
    check("FULL_ONLY `" + n + "` is really missing from the core and topics", not mentioned(n, covered), "remove it from FULL_ONLY")

# Rules that must be in the core itself (they apply to every message).
check("the core has the work-branch rule (domains/)", "domains/" in core)
check("the core has the tools rule (refusesWithoutFlow)", "refusesWithoutFlow" in core)
check("the core has the section " + FULL_SECTION, FULL_SECTION in core)
# 24/12/2026 (retro 23/12/2026): out_log holds no drafts, so the parallel-answers rule must send the assistant to drafts_made
def _par(t):
    m = re.search(r"\*\*תשובות מקבילות\*\*[^\n]*?לא שנייה", t)
    return m.group(0) if m else ""
check("parallel answers: before mail_draft, drafts_made is read (core and full)", all(re.search(r"לפני `mail_draft`[^;]*`state_get` על `drafts_made`", _par(t)) for t in (core, full)))
sec = core.split(FULL_SECTION, 1)[1] if FULL_SECTION in core else ""
check("the section lists at least one rule with where to read it", re.search(r"^- .*routine-wa-assistant|^- .*סעיף", sec, re.M) is not None or "routine-wa-assistant.md" in sec)
check("the core points to the one-final-PDF rule (0ב1א1, 12/12/2026)", "0ב1א1" in core and "od_trash" in core)
# Every topic file the core routes to exists.
for rel in sorted(set(re.findall(r"project-files/wa-topics/[\w-]+\.md", core))):
    check("the core points to an existing " + rel, os.path.exists(os.path.join(ROOT, rel)))
# The rule numbers the core points to in the topic files exist there.
docs = topics.get(os.path.join("project-files", "wa-topics", "docs.md"), "")
for num in ["0ב.", "0ב1.", "0ב1א1.", "0ב2.", "0ב3.", "0ב5."]:
    check("wa-topics/docs.md has rule " + num, re.search(r"^" + re.escape(num) + r" ", docs, re.M) is not None)
for rel, t in [("project-files/routine-wa-core.md", core)] + list(topics.items()):
    check(rel + ": no long dash", "\u2014" not in t)

# 19/11/2026 (Michael: "development happens immediately and not by waiting, so you do not get this wrong again"): the
# runner is off since 01/11/2026; no instruction may promise its "next wake" again
_full = open(internal_path("project-files/routine-wa-assistant.md"), encoding="utf-8").read()
for rel, t in [("project-files/routine-wa-core.md", core), ("project-files/routine-wa-assistant.md", _full)] + list(topics.items()):
    check(rel + ": no 'next wake of the runner' promise", "\u05d1\u05d4\u05e9\u05db\u05de\u05d4 \u05d4\u05d1\u05d0\u05d4" not in t and "\u05d1\u05d4\u05e9\u05db\u05de\u05d4 \u05e9\u05dc \u05d4\u05de\u05e4\u05ea\u05d7" not in t)

# 20/11/2026: rules folded from the notebook went only into the full procedure, which the assistant does not read. The
# topic file wa-topics/notebook.md is built from those sections (tools/notebook-build.py) and the core greps it before wa_me.
import subprocess
nb = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "notebook-build.py"), "--check"], capture_output=True, text=True)
check("wa-topics/notebook.md is built from the notebook sections of the full procedure", nb.returncode == 0, nb.stdout.strip())
check("the core greps wa-topics/notebook.md", "project-files/wa-topics/notebook.md" in core)
nbt = topics.get(os.path.join("project-files", "wa-topics", "notebook.md"), "")
check("notebook.md has the rules of 17-20/11/2026", "[17-20/11/2026]" in nbt)

# 24/11/2026: the short path covers button clicks and "what else is open" (Michael: "extend to clicks"). The core is what the
# assistant reads, the full procedure is its copy: the two 0-short paragraphs must be the same text.
def short_para(t):
    return next((l for l in t.split("\n") if l.startswith("0-קצר. **מסלול קצר")), "")
check("the core's 0-short paragraph covers button clicks and 'what else is open'",
      "הרחבה ללחיצות כפתור" in short_para(core) and "מה עוד פתוח" in short_para(core) and "`learn`" in short_para(core) and "`promise`" in short_para(core))
check("the full procedure's 0-short paragraph is the same as the core's", short_para(full) == short_para(core) and short_para(core) != "")

# 24/11/2026 (Michael: "do it: one opening command"): both files open with the same 0-boot paragraph, which runs
# tools/wa-boot.py instead of cat on the core and the topic files.
def boot_para(t):
    return next((l for l in t.split("\n") if l.startswith("0-פתיחה. ")), "")
check("the core's 0-boot paragraph runs tools/wa-boot.py, pages in parallel and --topics-only, and forbids cat",
      all(x in boot_para(core) for x in ("python3 tools/wa-boot.py --page 1", "--page 4", "--topics-only", "--section", "לא `cat`")))
check("the full procedure's 0-boot paragraph is the same as the core's", boot_para(full) == boot_para(core) and boot_para(core) != "")
check("the 0-boot paragraph comes right after step 0 in both files (step 0 stays first: routine-common-test)",
      all(t.split("\n---\n", 1)[1].split("\n")[1].startswith("0-פתיחה. ") for t in (core, full) if "\n---\n" in t))

print("\n%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

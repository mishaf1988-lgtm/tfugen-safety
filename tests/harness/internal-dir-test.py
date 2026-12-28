"""INTERNAL_DIR helpers (16/12/2026, private-repo-plan.md step 4, phase A): the same answer in Python, Bash and JS,
and the default is the repo root, so nothing changes while INTERNAL_DIR is not set."""
import os, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
sys.stdout.reconfigure(encoding="utf-8")
import _internal as I

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SH = os.path.join(ROOT, "tools", "_internal.sh")  # 28/12/2026: moved from project-files, the code stays in this repo
res = {"p": 0, "f": 0}


def check(label, ok, detail=None):
    res["p" if ok else "f"] += 1
    print(("  ✓ " if ok else "  ✗ ") + label + ("" if ok else "  -> " + str(detail)))


def sh(root, env):
    e = {k: v for k, v in os.environ.items() if k != "INTERNAL_DIR"}; e.update(env)
    return subprocess.run(["bash", "-c", 'source "%s"; internal_dir "%s"' % (SH, root)],
                          capture_output=True, text=True, env=e).stdout.strip()


def js(root, env):
    e = {k: v for k, v in os.environ.items() if k != "INTERNAL_DIR"}; e.update(env)
    code = 'import("%s/tests/harness/lib/internal.mjs").then(m=>console.log(m.internalDir(%r)))' % (ROOT, root)
    return subprocess.run(["node", "-e", code], capture_output=True, text=True, env=e).stdout.strip()


with tempfile.TemporaryDirectory() as root, tempfile.TemporaryDirectory() as other:
    check("default: the repo root (today's behaviour)", I.internal_dir(root, {}) == root and I.internal_path("STATUS.md", root, {}) == os.path.join(root, "STATUS.md"))
    os.mkdir(os.path.join(root, ".internal"))
    check(".internal/ in the repo root is used when it exists", I.internal_dir(root, {}) == os.path.join(root, ".internal"))
    check("INTERNAL_DIR (absolute) wins over .internal/", I.internal_dir(root, {"INTERNAL_DIR": other}) == other)
    check("INTERNAL_DIR (relative) is read from the repo root", I.internal_dir(root, {"INTERNAL_DIR": "docs"}) == os.path.join(root, "docs"))
    check("an empty or blank INTERNAL_DIR is ignored", I.internal_dir(root, {"INTERNAL_DIR": "  "}) == os.path.join(root, ".internal"))
    check("a nested path keeps its parts", I.internal_path("project-files/domains/index.json", root, {"INTERNAL_DIR": other}) == os.path.join(other, "project-files", "domains", "index.json"))
    for env, want in [({}, os.path.join(root, ".internal")), ({"INTERNAL_DIR": other}, other), ({"INTERNAL_DIR": "docs"}, os.path.join(root, "docs"))]:
        check("bash and js agree with python for %r" % (env,), sh(root, env) == want and js(root, env) == want, (sh(root, env), js(root, env), want))
    check("bash and js: blank INTERNAL_DIR is ignored like python", sh(root, {"INTERNAL_DIR": "  "}) == os.path.join(root, ".internal") and js(root, {"INTERNAL_DIR": "  "}) == os.path.join(root, ".internal"), (sh(root, {"INTERNAL_DIR": "  "}), js(root, {"INTERNAL_DIR": "  "})))
    # 25/12/2026: a path with ".." or an absolute path is refused, the same in the three helpers
    def py_bad(rel):
        try: I.internal_path(rel, root, {"INTERNAL_DIR": other}); return False
        except ValueError: return True
    def sh_path(rel, env):
        e = {k: v for k, v in os.environ.items() if k != "INTERNAL_DIR"}; e.update(env)
        r = subprocess.run(["bash", "-c", 'source "%s"; internal_path "$1" "$2"' % SH, "x", rel, root], capture_output=True, text=True, env=e)
        return r.returncode, r.stdout.strip()
    def js_path(rel, env):
        e = {k: v for k, v in os.environ.items() if k != "INTERNAL_DIR"}; e.update(env)
        code = 'import("%s/tests/harness/lib/internal.mjs").then(m=>{try{console.log("OK "+m.internalPath(%r,%r))}catch(x){console.log("REFUSED")}})' % (ROOT, rel, root)
        return subprocess.run(["node", "-e", code], capture_output=True, text=True, env=e).stdout.strip()
    for bad in ["../x.md", "project-files/../../etc/passwd", "a/..", "/etc/passwd", "", "..", "C:/x", "\\\\srv\\x", "a\\..\\b"]:
        check("refused in python, bash and js: %r" % bad, py_bad(bad) and sh_path(bad, {"INTERNAL_DIR": other})[0] != 0 and sh_path(bad, {"INTERNAL_DIR": other})[1] == "" and js_path(bad, {"INTERNAL_DIR": other}) == "REFUSED",
              (py_bad(bad), sh_path(bad, {"INTERNAL_DIR": other}), js_path(bad, {"INTERNAL_DIR": other})))
    for good in ["STATUS.md", "project-files/domains/index.json", "project-files/a..b/x.md"]:
        want = os.path.join(other, *good.split("/"))
        check("a document path, the same in python, bash and js: %r" % good, I.internal_path(good, root, {"INTERNAL_DIR": other}) == want and sh_path(good, {"INTERNAL_DIR": other}) == (0, want) and js_path(good, {"INTERNAL_DIR": other}) == "OK " + want,
              (sh_path(good, {"INTERNAL_DIR": other}), js_path(good, {"INTERNAL_DIR": other})))
    check("bash internal_path follows the three states too", sh_path("STATUS.md", {}) == (0, os.path.join(root, ".internal", "STATUS.md")))
    cli = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "_internal.py"), "STATUS.md"], capture_output=True, text=True, env=dict(os.environ, INTERNAL_DIR=other)).stdout.strip()
    check("the command line of _internal.py prints the same path (for shell callers)", cli == os.path.join(other, "STATUS.md"), cli)
    os.rmdir(os.path.join(root, ".internal"))
    check("bash and js: no variable and no .internal/ = the repo root", sh(root, {}) == root and js(root, {}) == root, (sh(root, {}), js(root, {})))
# 25/12/2026, phase B (tools): no tool builds a document path by itself any more. A new one that does is caught here.
import glob, re
BUILDS = re.compile(r"""(?:(?<!['"]\.)join\([^()\n]*|[A-Za-z_]+\s*\+\s*)['"]/?(?:project-files|STATUS\.md|DECISIONS\.md)""")
bad = []
# 28/12/2026: the hooks and the CI scripts too (their fallback line without the helper is not a document path)
for f in sorted(glob.glob(os.path.join(ROOT, "tools", "**", "*"), recursive=True) + glob.glob(os.path.join(ROOT, ".claude", "hooks", "*")) + glob.glob(os.path.join(ROOT, ".github", "scripts", "*"))):
    if not f.endswith((".py", ".sh", ".mjs", ".js")) or os.path.basename(f) == "_internal.py":
        continue
    for n, line in enumerate(open(f, encoding="utf-8", errors="ignore"), 1):
        code = line.split("#")[0] if f.endswith((".py", ".sh")) else line.split("//")[0]
        if BUILDS.search(code) or re.search(r"__file__.*,\s*['\"]project-files['\"]", code) or "/project-files/" in code and ("$here" in code or "$root" in code):
            bad.append("%s:%d" % (os.path.relpath(f, ROOT), n))
check("no tool, hook or CI script builds a path to STATUS.md, DECISIONS.md or project-files by itself", not bad, bad)
# 25/12/2026, phase B (tests): a test reads the real documents through the helper too (lib/docs.py, lib/internal.mjs).
LATER = ()  # 25/12/2026: the four suites that waited (routine-db, wa-morning, weekly-digest, works) moved over too
REAL = re.compile(r"""(?:join\((?:ROOT|repo_root\(\)|__dirname|[^()\n]*__file__\)\))[^()\n]*|new URL\()['"](?:\.\./)*/?(?:project-files|STATUS\.md|DECISIONS\.md)""")
bad = []
for f in sorted(glob.glob(os.path.join(ROOT, "tests", "harness", "*"))):
    if not f.endswith((".py", ".mjs", ".js")) or os.path.basename(f) in LATER + ("internal-dir-test.py",):
        continue
    for n, line in enumerate(open(f, encoding="utf-8", errors="ignore"), 1):
        if REAL.search(line):
            bad.append("%s:%d" % (os.path.basename(f), n))
check("no test builds a path to the real STATUS.md, DECISIONS.md or project-files by itself", not bad, bad)
# 28/12/2026: the four scripts live in tools/ and run without the documents; the old path is one line that calls them.
for name in ("claim.sh", "routine-db.sh", "live-check.sh", "_internal.sh"):
    check("tools/%s is here" % name, os.path.exists(os.path.join(ROOT, "tools", name)))
e = {k: v for k, v in os.environ.items() if k != "ROUTINE_KEY"}
for script in ("tools/routine-db.sh", "project-files/routine-db.sh"):
    if os.path.exists(os.path.join(ROOT, script)):
        p = subprocess.run(["bash", os.path.join(ROOT, script), "{}"], capture_output=True, text=True, env=e, cwd="/")
        check("%s without a key: exit 3" % script, p.returncode == 3, (p.returncode, p.stderr))
hook = os.path.join(ROOT, ".claude", "hooks", "domain-load.py")
with tempfile.TemporaryDirectory() as docs, tempfile.TemporaryDirectory() as empty:
    os.makedirs(os.path.join(docs, "project-files", "domains"))
    open(os.path.join(docs, "project-files", "domains", "index.json"), "w", encoding="utf-8").write('{"x": {"name": "בדיקה", "file": "project-files/domains/x.md", "words": ["מילתבדיקה"]}}')
    open(os.path.join(docs, "project-files", "domains", "x.md"), "w", encoding="utf-8").write("# ענף\nשורהמהפרטי\n")
    out = subprocess.run([sys.executable, hook], input='{"prompt": "מילתבדיקה"}', capture_output=True, text=True, encoding="utf-8",
                         env=dict(os.environ, INTERNAL_DIR=docs, CLAUDE_PROJECT_DIR=empty)).stdout
    check("a hook reads the documents from INTERNAL_DIR when the repo has none", "\\u05e9\\u05d5\\u05e8\\u05d4\\u05de\\u05d4\\u05e4\\u05e8\\u05d8\\u05d9" in out or "שורהמהפרטי" in out, out[:300])
callers = subprocess.run(["grep", "-rlE", "from _internal import|_internal\\.py|lib/internal\\.mjs", "tools"], cwd=ROOT, capture_output=True, text=True).stdout.split()
callers = [c for c in callers if "__pycache__" not in c and not c.endswith("_internal.py")]
check("the tools that read documents call the helper (21 files on 28/12/2026: seven only ran a script that now sits in tools/)", len(callers) >= 21, len(callers))
print("\n%d passed, %d failed" % (res["p"], res["f"]))
sys.exit(1 if res["f"] else 0)

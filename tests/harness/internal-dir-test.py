"""INTERNAL_DIR helpers (16/12/2026, private-repo-plan.md step 4, phase A): the same answer in Python, Bash and JS,
and the default is the repo root, so nothing changes until a caller is moved over."""
import os, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
sys.stdout.reconfigure(encoding="utf-8")
import _internal as I

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
res = {"p": 0, "f": 0}


def check(label, ok, detail=None):
    res["p" if ok else "f"] += 1
    print(("  ✓ " if ok else "  ✗ ") + label + ("" if ok else "  -> " + str(detail)))


def sh(root, env):
    e = {k: v for k, v in os.environ.items() if k != "INTERNAL_DIR"}; e.update(env)
    return subprocess.run(["bash", "-c", 'source "%s/project-files/_internal.sh"; internal_dir "%s"' % (ROOT, root)],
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
        r = subprocess.run(["bash", "-c", 'source "%s/project-files/_internal.sh"; internal_path "$1" "$2"' % ROOT, "x", rel, root], capture_output=True, text=True, env=e)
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
check("nobody calls the helpers yet (phase A changes no behaviour)", subprocess.run(
    ["grep", "-rlE", "_internal import|_internal\\.sh|lib/internal\\.mjs", "tools", "tests", ".claude", ".github", "functions", "--include=*.py", "--include=*.mjs", "--include=*.sh", "--include=*.yml", "--include=*.js"],
    cwd=ROOT, capture_output=True, text=True).stdout.split() in ([], ["tests/harness/internal-dir-test.py"]))
print("\n%d passed, %d failed" % (res["p"], res["f"]))
sys.exit(1 if res["f"] else 0)

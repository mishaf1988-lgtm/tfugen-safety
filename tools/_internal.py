"""Where the internal documents live (STATUS.md, DECISIONS.md, project-files/...), one place for every Python caller.

16/12/2026, private-repo-plan.md step 4, phase A: the helper only; the default is the repo root, so nothing changes today.
Order: the INTERNAL_DIR environment variable, then a `.internal/` folder in the repo root, then the repo root itself
(what every caller does now). A later PR moves the callers over, group by group, with CI green in between.
Test: python3 tests/harness/internal-dir-test.py
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def internal_dir(root=None, env=None):
    root = root or ROOT
    e = os.environ if env is None else env
    d = (e.get("INTERNAL_DIR") or "").strip()
    if d:
        return d if os.path.isabs(d) else os.path.join(root, d)
    dot = os.path.join(root, ".internal")
    return dot if os.path.isdir(dot) else root


def internal_path(rel, root=None, env=None):
    # 25/12/2026: the name of a document only, never a way out of the documents' folder
    rel = str(rel)
    parts = rel.replace("\\", "/").split("/")
    if not rel.strip() or os.path.isabs(rel) or rel.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", rel) or ".." in parts:
        raise ValueError("internal_path: a relative path inside the documents' folder is needed, got %r" % rel)
    return os.path.join(internal_dir(root, env), *rel.split("/"))


if __name__ == "__main__":  # for shell callers: python3 tools/_internal.py [<rel>] prints the folder or the path
    import sys
    print(internal_path(sys.argv[1]) if len(sys.argv) > 1 else internal_dir())

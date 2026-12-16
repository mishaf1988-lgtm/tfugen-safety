"""Where the internal documents live (STATUS.md, DECISIONS.md, project-files/...), one place for every Python caller.

16/12/2026, private-repo-plan.md step 4, phase A: the helper only. No caller uses it yet, so nothing changes today.
Order: the INTERNAL_DIR environment variable, then a `.internal/` folder in the repo root, then the repo root itself
(what every caller does now). A later PR moves the callers over, group by group, with CI green in between.
Test: python3 tests/harness/internal-dir-test.py
"""
import os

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
    return os.path.join(internal_dir(root, env), *str(rel).split("/"))

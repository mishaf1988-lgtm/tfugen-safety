"""Where a test reads the internal documents from (STATUS.md, DECISIONS.md, project-files/...): tools/_internal.py.
25/12/2026, private-repo-plan.md step 4, phase B (tests). Without INTERNAL_DIR every path is the one it was before.
doc_path(rel): a repo-relative name; a document comes from the documents' folder, anything else from the repo.
doc_rel(path): the way back, the repo-relative name of a file wherever it was read from.
A test that builds its own fake tree and runs a tool inside it calls own_tree() first, so the tool reads the tree."""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from _internal import internal_dir, internal_path  # noqa: E402


def is_doc(rel):
    r = str(rel).replace(os.sep, "/")
    return r in ("STATUS.md", "DECISIONS.md", "project-files") or r.startswith("project-files/")


def doc_path(*parts):
    rel = "/".join(str(p).replace(os.sep, "/").strip("/") for p in parts)
    return internal_path(rel) if is_doc(rel) else os.path.join(ROOT, *rel.split("/"))


def doc_rel(path):
    p, d = os.path.abspath(path), os.path.abspath(internal_dir())
    if p.startswith(d + os.sep) and is_doc(os.path.relpath(p, d)):
        return os.path.relpath(p, d)
    return os.path.relpath(p, ROOT)


def own_tree():
    os.environ.pop("INTERNAL_DIR", None)

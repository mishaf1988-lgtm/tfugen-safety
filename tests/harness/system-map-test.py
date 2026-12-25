#!/usr/bin/env python3
"""The system map (project-files/system-map, 27/10/2026, Michael: a 3D model of his work and the agents). Failure reason 2
of the interview: the map goes stale as agents are added. Every active Routine in ACCOUNT-INVENTORY.md is on the map,
and the committed data.json / system-map.html are what build-map.py makes from the repo now."""
import importlib.util, json, os, re, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
D = internal_path("project-files/system-map")
spec = importlib.util.spec_from_file_location("bm", os.path.join(D, "build-map.py")); bm = importlib.util.module_from_spec(spec); spec.loader.exec_module(bm)
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail) if detail is not None else ""))

data = bm.build()
inv = open(internal_path("project-files/ACCOUNT-INVENTORY.md"), encoding="utf-8").read()
active = [m.group(1) for m in re.finditer(r"^\| `(trig_[A-Za-z0-9]+)` \| (?!כבוי)([^|]*)\|", inv, re.M) if "חד-פעמי" not in m.group(2)]
on_map = {n.get("id") for n in data["nodes"]}
missing = [t for t in active if t not in on_map]
check("every active Routine in ACCOUNT-INVENTORY.md is on the map (%d)" % len(active), active and not missing, missing)
check("disabled Routines are not on the map", not any(n.get("id") and n["name"].startswith("כבוי") for n in data["nodes"]))
zones = {z["id"] for z in data["zones"]}
check("every part and every line belongs to a zone that exists", all(n["zone"] in zones for n in data["nodes"]) and all(e["from"] in zones and e["to"] in zones for e in data["edges"]))
check("every zone has at least one part (two levels)", all(any(n["zone"] == z for n in data["nodes"]) for z in zones), [z for z in zones if not any(n["zone"] == z for n in data["nodes"])])
committed = json.load(open(os.path.join(D, "data.json"), encoding="utf-8"))
check("data.json is up to date (run project-files/system-map/build-map.py and republish)", committed == data)
html = open(os.path.join(D, "system-map.html"), encoding="utf-8").read()
import importlib.util as _u
_s = _u.spec_from_file_location("bm", os.path.join(D, "build-map.py")); _m = _u.module_from_spec(_s); _s.loader.exec_module(_m)
check("card.md is up to date: what exists, for session-start, live-check and the assistant (31/10/2026)", open(os.path.join(D, "card.md"), encoding="utf-8").read() == _m.card_text(data))
check("system-map.html carries the same data", json.dumps(data, ensure_ascii=False) in html and "/*DATA*/null" not in html)
check("the page loads three.js pinned to one version", re.search(r"three@\d+\.\d+\.\d+/build/three\.module\.js", html) is not None)
check("every line says what goes through it (clickable lines, 27/10/2026)", all(len(e.get("what", "")) > 10 for e in data["edges"]), [e["label"] for e in data["edges"] if len(e.get("what", "")) <= 10])
# 27/10/2026 (Michael: "do you see missing connections?", then "approved" for a check): a zone with no line, or an agent
# whose procedure reads Microsoft 365 or works through the server with no line from its zone there, is a missing connection
lines = {(e["from"], e["to"]) for e in data["edges"]}
check("every zone has at least one line", all(any(z in (e["from"], e["to"]) for e in data["edges"]) for z in zones), [z for z in zones if not any(z in (e["from"], e["to"]) for e in data["edges"])])
TOUCH = {"m365": r"outlook_|sharepoint_|Microsoft 365|read_resource", "server": r"routine-db"}
gaps = []
for n in data["nodes"]:
    for f in re.findall(r"[\w./-]+\.md", n.get("doc", "")) if n.get("id") else []:
        p = next((x for x in (os.path.join(ROOT, f), os.path.join(internal_path("project-files"), os.path.basename(f))) if os.path.exists(x)), None)
        text = open(p, encoding="utf-8").read() if p else ""
        gaps += ["%s: %s -> %s" % (n["name"], n["zone"], z) for z, rx in TOUCH.items() if re.search(rx, text) and (n["zone"], z) not in lines]
check("every agent that reads Microsoft 365 or uses the server has a line there from its zone (add it to EDGES)", not gaps, gaps)
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

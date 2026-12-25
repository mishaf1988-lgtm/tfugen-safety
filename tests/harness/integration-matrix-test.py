#!/usr/bin/env python3
"""The integration matrix (project-files/integration-matrix-2026-12.md, gap 14, 25/12/2026) stays true. The document holds
a JSON block between the matrix-data markers: per module (a table of the app) what the code does with it, and every op of
routine-db.js either under a module or in other_ops. This test derives the same facts from the code and compares, both ways:
a table added to EXPIRY_TABLES / TASK_SOURCES / TABLES, a new op, a new read in the 07:00 update, the weekly mail or the
meeting deck, a table added to the nightly backup or to the system map, without the block = red; and a claim in the block the
code no longer keeps = red. `--derive` prints what the code says now, in the block's form (ops are kept as written).
What it cannot see: a read made inside a function imported from another file (declare it as "via:<name>": the name must be
in the file), and the mail and OneDrive columns of the table, which stay hand-written."""
import json, os, re, sys
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
DOC = os.path.join(ROOT, "project-files", "integration-matrix-2026-12.md")
rd = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail) if detail not in (None, [], {}) else ""))

# the columns read by scanning files: key in the block -> (files, mode). "query" = only '<table>?...' counts (the deck
# files hold 'ctr' as a text alignment value); "any" = also a quoted table name ('docs' in a list of tables).
SCAN = {
    "morning": (["functions/api/wa-morning.js"], "any"),
    "weekly": (["functions/api/weekly-digest.js"], "any"),
    "deck": (["functions/api/hazard-deck.js", "functions/_deckpatch.js", "functions/_meeting.js"], "query"),
}
FLAGS = ["read", "expiry", "task", "morning", "weekly", "backup", "deck", "map"]


def block(doc):
    m = re.search(r"<!-- matrix-data:start -->\s*```json\n(.*?)\n```\s*<!-- matrix-data:end -->", doc, re.S)
    return json.loads(m.group(1)) if m else None


def keys_of(src, name):
    """The keys of `export const NAME = { ... };` (one line or several)."""
    m = re.search(r"export const " + name + r" = \{(.*?)\n?\};", src, re.S)
    if not m:
        return None
    body = re.sub(r"//[^\n]*", "", m.group(1))
    body = re.sub(r"\{[^{}]*\}", "0", body)          # nested objects: their keys are not tables
    return re.findall(r"(?:^|[,{\s])([a-z_]+)\s*:", body)


def list_of(src, rx):
    m = re.search(rx, src, re.S)
    return re.findall(r"'([a-z_0-9]+)'", re.sub(r"//[^\n]*", "", m.group(1))) if m else None


def query_consts(tables):
    """Exported query strings anywhere in functions/: NAME -> table (export const INC_OPEN_Q = 'inc?select=...')."""
    out = {}
    for d, _, fs in os.walk(os.path.join(ROOT, "functions")):
        for f in fs:
            if f.endswith(".js"):
                for n, t in re.findall(r"export const ([A-Z][A-Z0-9_]*) = '([a-z_]+)\?", open(os.path.join(d, f), encoding="utf-8").read()):
                    if t in tables:
                        out[n] = t
    return out


def reads(text, t, mode, consts):
    if re.search(r"['`/]" + t + r"\?", text):
        return True
    if mode == "any" and re.search(r"['\"]" + t + r"['\"]", text):
        return True
    return any(tt == t and re.search(r"(?<![A-Za-z0-9_])" + n + r"(?![A-Za-z0-9_])", text) for n, tt in consts.items())


def derive(mods):
    rdb = rd("functions", "api", "routine-db.js")
    tables = list_of(rdb, r"export const TABLES = \[(.*?)\];")
    expiry = keys_of(rdb, "EXPIRY_TABLES")
    tasks = keys_of(rdb, "TASK_SOURCES")
    backup = list_of(rd("workers", "backup-cron.js"), r"\nconst TABLES = \[(.*?)\];")
    ops = sorted(set(re.findall(r"body\.op === '([a-z_0-9]+)'", rdb)))
    on_map = set(re.findall(r"טבלה ([a-z_]+)", " ".join(str(n.get("what") or "") for n in json.loads(rd("project-files", "system-map", "data.json"))["nodes"] if n.get("zone") == "db")))
    consts = query_consts(mods)
    texts = {k: "\n".join(rd(*f.split("/")) for f in files) for k, (files, _) in SCAN.items()}
    facts = {}
    for t in mods:
        f = {"read": t in (tables or []), "expiry": t in (expiry or []), "task": t in (tasks or []), "backup": t in (backup or []), "map": t in on_map}
        for k, (_, mode) in SCAN.items():
            f[k] = reads(texts[k], t, mode, consts)
        facts[t] = f
    return {"facts": facts, "tables": tables, "expiry": expiry, "tasks": tasks, "backup": backup, "ops": ops, "texts": texts}


def compare(data, d):
    """The differences between the block and the code, as a list of lines. Empty = the matrix is true."""
    out, mods = [], data["modules"]
    for t, m in mods.items():
        for k in FLAGS:
            want, got = m.get(k), d["facts"][t][k]
            if isinstance(want, str) and want.startswith("via:") and k in SCAN:
                if not re.search(r"(?<![A-Za-z0-9_])" + re.escape(want[4:]) + r"(?![A-Za-z0-9_])", d["texts"][k]):
                    out.append("%s.%s says %s, and the name is not in %s" % (t, k, want, ", ".join(SCAN[k][0])))
            elif want is not True and want is not False:
                out.append("%s.%s must be true, false or \"via:<name>\" (only for %s)" % (t, k, ", ".join(SCAN)))
            elif want != got:
                out.append("%s.%s: the matrix says %s, the code says %s" % (t, k, json.dumps(want), json.dumps(got)))
    known = set(mods) | set(data.get("not_modules", []))
    out += ["table %s is in TABLES of routine-db.js and not in the matrix (a module row, or not_modules)" % t for t in (d["tables"] or []) if t not in known]
    out += ["%s is in EXPIRY_TABLES and is not a module of the matrix" % t for t in (d["expiry"] or []) if t not in mods]
    out += ["%s is in TASK_SOURCES and is not a module of the matrix (or task_sources_other)" % t for t in (d["tasks"] or []) if t not in mods and t not in data.get("task_sources_other", [])]
    placed = {}
    for t, m in mods.items():
        for o in m.get("ops", []):
            placed.setdefault(o, []).append(t)
    for o in data.get("other_ops", []):
        placed.setdefault(o, []).append("other_ops")
    code = set(d["ops"])
    out += ["op %s is in routine-db.js and not in the matrix: add it to a module's ops, or to other_ops" % o for o in d["ops"] if o not in placed]
    out += ["op %s is in the matrix (%s) and not in routine-db.js" % (o, ", ".join(w)) for o, w in sorted(placed.items()) if o not in code]
    out += ["op %s is both under a module and in other_ops" % o for o, w in sorted(placed.items()) if "other_ops" in w and len(w) > 1]
    for t, m in mods.items():
        if m.get("expiry") is True and "expiry_set" not in m.get("ops", []):
            out.append("%s is in EXPIRY_TABLES, so expiry_set belongs in its ops" % t)
        if m.get("expiry") is not True and "expiry_set" in m.get("ops", []):
            out.append("%s lists expiry_set and is not in EXPIRY_TABLES" % t)
    return out


def table_rows(doc, head):
    """Rows of the markdown table under the heading `head`: list of cell lists."""
    part = doc.split(head, 1)[1] if head in doc else ""
    rows = []
    for l in part.split("\n")[1:]:
        if l.startswith("## ") or l.startswith("### "):
            break
        if l.startswith("|") and not l.startswith("|---"):
            rows.append([c.strip() for c in l.strip().strip("|").split("|")])
    return rows[1:]


doc = rd("project-files", "integration-matrix-2026-12.md")
data = block(doc)
check("the matrix holds a JSON block between the matrix-data markers", isinstance(data, dict) and isinstance(data.get("modules"), dict) and len(data["modules"]) > 10)
if not isinstance(data, dict) or not isinstance(data.get("modules"), dict):
    print("%d passed, %d failed" % (passed, failed)); sys.exit(1)
d = derive(list(data["modules"]))
if "--derive" in sys.argv:
    print(json.dumps({t: dict(d["facts"][t], ops=data["modules"][t].get("ops", [])) for t in data["modules"]}, ensure_ascii=False, indent=1))
    sys.exit(0)
check("the lists were found in the code (TABLES, EXPIRY_TABLES, TASK_SOURCES, the backup list, the ops)", all([d["tables"], d["expiry"], d["tasks"], d["backup"]]) and len(d["ops"]) > 100, [k for k in ("tables", "expiry", "tasks", "backup") if not d[k]])
diff = compare(data, d)
check("the matrix says what the code does: every module, every flag, every op (%d modules, %d ops)" % (len(data["modules"]), len(d["ops"])), not diff, diff)

# the hand-written table next to the block: the same modules, and the cells a reader trusts most agree with the block
rows = table_rows(doc, "## המטריצה")
names = [m.group(1) for m in (re.search(r"\(`([a-z_]+)`", r[0]) for r in rows) if m]
check("the table has one row per module of the block, and no other", sorted(names) == sorted(data["modules"]) and len(names) == len(rows), sorted(set(names) ^ set(data["modules"])))
bad = []
for r in rows:
    m = re.search(r"\(`([a-z_]+)`", r[0]); t = m and m.group(1)
    if t not in data["modules"] or len(r) < 8:
        continue
    mod = data["modules"][t]
    if r[2].startswith("לא") != (not mod.get("ops")):
        bad.append(t + ": the cell \"עוזר כותב\" and ops of the block disagree")
    cell_ops = [o for o in re.findall(r"`([a-z_0-9]+)`", r[2]) if o in d["ops"]]
    bad += ["%s: the cell names %s, which is not in its ops" % (t, o) for o in cell_ops if o not in mod.get("ops", []) and o not in data.get("cell_ops_ok", [])]
    bad += ["%s: %s is in its ops and not in the cell \"עוזר כותב\"" % (t, o) for o in mod.get("ops", []) if o not in cell_ops and not re.search(r"`" + re.escape(o.split("_")[0]) + r"_\*`", r[2])]
    if r[7].startswith("כן") != (mod.get("map") is True):
        bad.append(t + ": the cell \"מפה\" and map of the block disagree")
check("the cells \"עוזר כותב\" and \"מפה\" of the table agree with the block", not bad, bad)

# the gaps table: a gap the block calls closed says so in its row, and the other way round
gaps = data.get("gaps", {})
grows = {r[0]: r[1] for r in table_rows(doc, "## 15 הפערים") if r and r[0].isdigit()}
WORD = {"closed": r"^\*\*נסגר (בקוד )?\d", "partial": r"^\*\*נסגר חלקית", "deferred": r"^\*\*לא עכשיו", "open": r"^(?!\*\*(נסגר|לא עכשיו))"}
gbad = ["gap %s: the block says %s, the row starts with: %s" % (n, s, grows.get(n, "")[:40]) for n, s in gaps.items() if s not in WORD or not re.search(WORD[s], grows.get(n, ""))]
check("the gaps table and the block agree on every gap (%d)" % len(grows), len(grows) == 15 and sorted(gaps, key=int) == sorted(grows, key=int) and not gbad, gbad or sorted(set(gaps) ^ set(grows)))

# the comparison itself is tested on copies with one thing changed: each must be reported (and the untouched copy must not)
def mut(fn):
    c = json.loads(json.dumps(data)); fn(c); return compare(c, d)
def code(**kw):
    c = dict(d); c.update(kw); return compare(data, c)
any_no_exp = next(t for t, m in data["modules"].items() if m.get("expiry") is False)
any_no_task = next(t for t, m in data["modules"].items() if m.get("task") is False)
check("a table added to EXPIRY_TABLES in the code, not in the matrix, is reported", any(any_no_exp + ".expiry" in x for x in code(facts=dict(d["facts"], **{any_no_exp: dict(d["facts"][any_no_exp], expiry=True)}))))
check("a table added to TASK_SOURCES in the code, not in the matrix, is reported", any(any_no_task + ".task" in x for x in code(facts=dict(d["facts"], **{any_no_task: dict(d["facts"][any_no_task], task=True)}))))
check("a new op in the code, not in the matrix, is reported", any("op zz_add is in routine-db.js" in x for x in code(ops=d["ops"] + ["zz_add"])))
check("a new table in TABLES, not in the matrix, is reported", any("table zz_new" in x for x in code(tables=d["tables"] + ["zz_new"])))
check("a new key of EXPIRY_TABLES that is not a module is reported", any("zz_new is in EXPIRY_TABLES" in x for x in code(expiry=d["expiry"] + ["zz_new"])))
check("an op the matrix names and the code does not have is reported", any("op zz_gone is in the matrix" in x for x in mut(lambda c: c["other_ops"].append("zz_gone"))))
check("a claim the code does not keep is reported (a module said to be in the 07:00 update)", any(".morning" in x for x in mut(lambda c: c["modules"].__setitem__("wst", dict(c["modules"]["wst"], morning=True)))))
check("a via name that is not in the file is reported", any("via:zzNoSuchStep" in x for x in mut(lambda c: c["modules"].__setitem__("wst", dict(c["modules"]["wst"], morning="via:zzNoSuchStep")))))
check("a module dropped from the matrix is reported (its table is still in TABLES)", any("table docs is in TABLES" in x for x in (lambda c: compare(c, derive(list(c["modules"]))))({**data, "modules": {k: v for k, v in data["modules"].items() if k != "docs"}})))
check("the scan tells a query from a word: 'ctr' as a text alignment is not a read of the deck", reads("algn: 'ctr'", "ctr", "query", {}) is False and reads("readAll(env, 'ctr?select=id')", "ctr", "query", {}) is True and reads("q('tr', 'n,e')", "tr", "any", {}) is True and reads("x.str('a')", "tr", "any", {}) is False and reads("sb(env, INC_OPEN_Q)", "inc", "query", {"INC_OPEN_Q": "inc"}) is True and reads("sb(env, XINC_OPEN_Q)", "inc", "query", {"INC_OPEN_Q": "inc"}) is False)
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)

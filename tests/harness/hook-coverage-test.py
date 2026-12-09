# .github/scripts/hook-coverage.py: which SQL tool names guard-sql.py misses.
import importlib.util, os, sys
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.github', 'scripts', 'hook-coverage.py')
spec = importlib.util.spec_from_file_location('hc', P); hc = importlib.util.module_from_spec(spec); spec.loader.exec_module(hc)
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print('  ✓ ' + label)
    else: failed += 1; print('  ✗ ' + label + ('  -> ' + str(detail) if detail is not None else ''))
S = lambda m: {"hooks": {"PreToolUse": [{"matcher": m, "hooks": [{"command": "python3 x/guard-sql.py"}]}]}}
old = 'Bash|mcp__Supabase__execute_sql|mcp__Supabase__apply_migration'
new = 'Bash|mcp__.*__execute_sql|mcp__.*__apply_migration'
check('the old matcher misses the UUID names', len(hc.uncovered(S(old))) == 2, hc.uncovered(S(old)))
check('the proposed matcher covers all', hc.uncovered(S(new)) == [], hc.uncovered(S(new)))
check('no guard-sql hook at all: every name missing', len(hc.uncovered({"hooks": {}})) == 4)
check('another hook with a wide matcher does not count', len(hc.uncovered({"hooks": {"PreToolUse": [{"matcher": new, "hooks": [{"command": "other.py"}]}]}})) == 4)
# 09/12/2026 (from Freehand): the required guards stay in settings.json with matchers that still catch
import json as _j, os as _o
_real = _j.load(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)), "..", "..", ".claude", "settings.json"), encoding="utf-8"))
check('required guards: the real settings have all of them', hc.missing_required(_real) == [], hc.missing_required(_real))
_drop = _j.loads(_j.dumps(_real)); _drop["hooks"]["PreToolUse"] = [h for h in _drop["hooks"]["PreToolUse"] if not any("guard-365.py" in (x.get("command") or "") for x in h.get("hooks", []))]
check('...guard-365 taken out: caught', any(x.startswith("guard-365.py") for x in hc.missing_required(_drop)), hc.missing_required(_drop))
_narrow = _j.loads(_j.dumps(_real))
for h in _narrow["hooks"]["PreToolUse"]:
    if any("guard-sql.py" in (x.get("command") or "") for x in h.get("hooks", [])): h["matcher"] = "mcp__Supabase__apply_migration"
check('...guard-sql matcher narrowed so it misses execute_sql and Bash: caught', len([x for x in hc.missing_required(_narrow) if x.startswith("guard-sql.py")]) == 2, hc.missing_required(_narrow))
print('%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)

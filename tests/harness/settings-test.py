#!/usr/bin/env python3
"""settings.proposed.json: guard-sql covers every SQL tool name (the same check
as .github/scripts/hook-coverage.py), every hook it names exists, and nothing
in the current settings.json was dropped."""
import importlib.util, json, os
from _common import HERE, check, done, repo_root
R = repo_root()
P = os.path.join(HERE, "..", "settings.proposed.json")
if not os.path.exists(P):
    P = os.path.join(R, ".claude", "settings.json")     # after install
new = json.load(open(P, encoding="utf-8"))
old = json.load(open(os.path.join(R, ".claude", "settings.json"), encoding="utf-8"))
spec = importlib.util.spec_from_file_location("hc", os.path.join(R, ".github", "scripts", "hook-coverage.py"))
hc = importlib.util.module_from_spec(spec); spec.loader.exec_module(hc)
check("guard-sql covers every SQL name, UUID prefix included", hc.uncovered(new) == [], hc.uncovered(new))
check("guard-sql still covers Bash", hc.uncovered(new, names=["Bash"]) == [])
cmds = lambda s: {h["command"].split("/.claude/hooks/")[-1] for ev in s["hooks"].values() for e in ev for h in e["hooks"] if "command" in h}
missing = [c for c in cmds(new) if not any(os.path.exists(os.path.join(d, c)) for d in (os.path.join(HERE, "..", "hooks"), os.path.join(R, ".claude", "hooks")))]
check("every hook in the settings exists", not missing, missing)
check("no current hook dropped", cmds(old) <= cmds(new), cmds(old) - cmds(new))
check("permissions unchanged", new.get("permissions") == old.get("permissions"))
check("pr-gate, push-recheck, hebrew-midturn, session-start wired", {"pr-gate.py", "push-recheck.py", "hebrew-midturn.py", "session-start.py", "questionnaire-hebrew.py", "ask-form.py", "hebrew-after-fail.py"} <= cmds(new))
# The rules checker on Stop (27/10/2026, Michael: "not only language, working by the rules"): a prompt hook
# that never loops (stop_hook_active) and names all eight rules (7-8 from 27/10/2026: too long or technical,
# a change from what was agreed with no reason; tested on 8 sample replies, 8 right); session-start.py must skip it (no "command").
rc = [h for g in old["hooks"].get("Stop", []) for h in g["hooks"] if h.get("type") == "prompt"]
# 07/11/2026 (Michael: "why do you answer me several times here"): the same reply reached him five times, the
# checker asked again after every rewrite. The stop_hook_active gate comes first, before the rules and the JSON.
check("rules checker: the once-only gate (stop_hook_active) comes before the rules and before the input JSON",
      len(rc) == 1 and rc[0]["prompt"].find("stop_hook_active") < rc[0]["prompt"].find("\n1. ") < rc[0]["prompt"].find("$ARGUMENTS"), rc)
# 12/12/2026 (Michael in the questionnaire: "do it: the answer checker trimmed"): five rules. A question as text
# (questionnaire-gate.py), the long dash and the date format (hebrew-reply.py) moved to code hooks.
check("rules checker on Stop: one prompt hook, reads last_assistant_message, never loops, five rules (12/12/2026)",
      len(rc) == 1 and all(w in rc[0]["prompt"] for w in ("$ARGUMENTS", "stop_hook_active", "last_assistant_message", "\n5. ")) and "\n6. " not in rc[0]["prompt"], rc)
hooks_stop = [h.get("command", "") for g in old["hooks"].get("Stop", []) for h in g["hooks"]]
check("...the rules it dropped are still enforced in code: questionnaire-gate.py and hebrew-reply.py on Stop",
      any("questionnaire-gate.py" in c for c in hooks_stop) and any("hebrew-reply.py" in c for c in hooks_stop), hooks_stop)
# 01/01/2027 (Michael on the card: "do it: the three small ones"): a guard that crashes, is missing or hangs must
# block (Claude Code 2.1.295+). So a broken guard file stops every session: each one must compile here and
# answer a harmless call with exit 0, or CI refuses the merge.
import subprocess, sys
GUARDS = ("guard-sql.py", "guard-365.py", "guard-destructive.py", "merge-gate.py")
pre = {h["command"].split("/.claude/hooks/")[-1].strip('"'): h for e in old["hooks"]["PreToolUse"] for h in e["hooks"] if "command" in h}
check("the four guards block when they fail (onFailure)", all(pre.get(g, {}).get("onFailure") == "block" for g in GUARDS), {g: pre.get(g, {}).get("onFailure") for g in GUARDS})
for g in GUARDS:
    r = subprocess.run([sys.executable, os.path.join(R, ".claude", "hooks", g)], input=json.dumps({"tool_name": "Bash", "tool_input": {"command": "ls"}, "cwd": R, "hook_event_name": "PreToolUse"}), capture_output=True, text=True, timeout=60)
    check(g + " answers a harmless call with exit 0", r.returncode == 0, (r.returncode, r.stderr[-300:]))
done()

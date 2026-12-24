#!/usr/bin/env python3
"""PreToolUse (Bash): before `git push`, the file checks that CI would run on the
changed files run here first (lesson 41, 02/10/2026: the lessons file went out
170 bytes over its cap and CI went red for a round).

Checks (RULES): tests/harness/lessons-format-test.py when
.claude/skills/tfugen-lessons/SKILL.md differs from origin/main; and, from
14/10/2026 (Michael: "בצע את שתי ההצעות"), tests/harness/graph-writes-test.py
when a file under functions/ changed (PR #1502 went red in CI on a new mail
call site that this static test, under a second, would have caught); from 17/10/2026
hook-utf8-test.py for a changed hook and settings-test.py for settings.json (lesson 2); from 21/10/2026
rule1-hebrew-test.js (node) for a changed functions/*.js (CLAUDE.md rule 1, #1826); from 07/11/2026
domains-test.py for a changed DECISIONS.md (a decision without its decisions-map.tsv line, #2617). Red =
deny, with the test's last lines as the reason. Anything else passes.

Tests set PUSH_GATE_CHANGED (comma list of changed files) and PUSH_GATE_TEST
(a script to run instead of the real one).

Test:  python3 tests/harness/push-gate-test.py
"""
import json, os, re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")  # Windows writes cp1255; Claude Code reads UTF-8 (05/10/2026)
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)

LESSONS = ".claude/skills/tfugen-lessons/SKILL.md"
TEST = "tests/harness/lessons-format-test.py"
# (does a changed file need it, the test, the lesson it came from)
# the tracking files every PR appends to at the same place (the same list as in tools/status-queue.py)
QUEUED = ("STATUS.md", "DECISIONS.md", "project-files/domains/decisions-map.tsv")
RULES = [
    (lambda f: f == LESSONS, TEST, "\u05dc\u05e7\u05d7 41: \u05e7\u05d5\u05d1\u05e5 \u05d4\u05dc\u05e7\u05d7\u05d9\u05dd \u05d4\u05e9\u05ea\u05e0\u05d4"),
    (lambda f: f.startswith("functions/"), "tests/harness/graph-writes-test.py", "14/10/2026: \u05e7\u05d5\u05d3 \u05e9\u05e8\u05ea \u05d4\u05e9\u05ea\u05e0\u05d4"),
    # 17/10/2026, lesson 2 recurred: a new hook without stdout UTF-8 passed its own test here and
    # went red in CI on hook-utf8-test.py (#1652). Under a second each, so every hook change runs them.
    (lambda f: f.startswith(".claude/hooks/") and f.endswith(".py"), "tests/harness/hook-utf8-test.py", "17/10/2026: hook \u05d4\u05e9\u05ea\u05e0\u05d4 (\u05dc\u05e7\u05d7 2)"),
    (lambda f: f == ".claude/settings.json", "tests/harness/settings-test.py", "17/10/2026: settings.json \u05d4\u05e9\u05ea\u05e0\u05d4"),
    # 21/10/2026 (Michael: "בצע"): a raw-Hebrew string written into functions/ by a Python script passed
    # raw-hebrew.py (Edit/Write on index.html only) and went red in CI on rule1-hebrew-test.js (#1826).
    (lambda f: f.startswith("functions/") and f.endswith(".js"), "tests/harness/rule1-hebrew-test.js", "21/10/2026: \u05e2\u05d1\u05e8\u05d9\u05ea \u05d2\u05d5\u05dc\u05de\u05d9\u05ea \u05d1\u05e7\u05d5\u05d3 \u05e9\u05e8\u05ea (\u05d7\u05d5\u05e7 1)"),
    # 07/11/2026 (Michael: "\u05e9\u05d3\u05e8\u05d2"): a new decision without its decisions-map.tsv line went red in CI on
    # domains-test.py (#2617). Under a second, so every DECISIONS.md change runs it before the push.
    # 12/11/2026 (Michael in the questionnaire: "\u05d1\u05e6\u05e2: \u05ea\u05d5\u05e8 \u05dc\u05e7\u05d5\u05d1\u05e5 \u05d4\u05de\u05e2\u05e7\u05d1"): PRs that each add a line to STATUS.md conflicted on GitHub
    # (3 times on 11/11/2026). The queue: main's STATUS.md merged in first, and one branch at a time (tools/status-queue.py).
    (lambda f: f in QUEUED, "tools/status-queue.py", "12/11/2026: \u05ea\u05d5\u05e8 \u05dc\u05e7\u05d1\u05e6\u05d9 \u05d4\u05de\u05e2\u05e7\u05d1"),
    # 15/11/2026 (Michael: "\u05de\u05d0\u05e9\u05e8" on the upgrade ideas): an example in server code named a factory
    # department and went red in CI on export-platform-test.py (#2804) after minutes of waiting. About 6 seconds here.
    (lambda f: f.startswith("functions/") or f.startswith("tools/platform/") or f == "tools/export-platform.mjs", "tests/harness/export-platform-test.py", "15/11/2026: \u05e9\u05dd \u05e9\u05dc \u05d4\u05de\u05e4\u05e2\u05dc \u05d1\u05e7\u05d5\u05d3 (\u05d4\u05d9\u05d9\u05e6\u05d5\u05d0)"),
    # 03/12/2026 (#3297): a wa-topics/ file changed and functions/_domains.js (its hash) was not rebuilt; red in CI.
    (lambda f: f in ("DECISIONS.md", "project-files/domains/decisions-map.tsv", "project-files/domains/index.json",
                     "project-files/routine-wa-core.md", "project-files/routine-wa-assistant.md")
     or (f.startswith("project-files/wa-topics/") and f.endswith(".md")), "tests/harness/domains-test.py", "07/11/2026: \u05d4\u05d7\u05dc\u05d8\u05d4 \u05d7\u05d3\u05e9\u05d4 \u05d1\u05dc\u05d9 \u05e9\u05d5\u05e8\u05d4 \u05d1\u05de\u05e4\u05ea \u05d4\u05d4\u05d7\u05dc\u05d8\u05d5\u05ea"),
    # 23/12/2026 (7-devflow proposal 2; three of these went red in CI the same day): static checks, seconds each.
    (lambda f: f.startswith("functions/"), "tests/harness/state-keys-test.py", "23/12/2026: server_state"),
    (lambda f: f.startswith(("functions/", "project-files/system-map/", "project-files/routine-"))
     or f in ("project-files/ACCOUNT-INVENTORY.md", "project-files/power-automate-mail.md"), "tests/harness/system-map-test.py", "23/12/2026: system map (build-map.py)"),
    (lambda f: f == "project-files/routine-wa-core.md", "tests/harness/wa-core-cap-test.py", "23/12/2026: core cap"),
    (lambda f: f.startswith("project-files/routine-wa-"), "tests/harness/wa-core-sync-test.py", "23/12/2026: core sync"),
]


# 31/10/2026 (Michael: "\u05de\u05d0\u05e9\u05e8", after a draft skill waiting for his approval went to a public branch for a few
# seconds): this repo is public, so a push publishes. A draft for Michael (a business folder, a drafts folder, a SKILL.md
# outside .claude/skills/ and project-files/claude-ai-skill/) stays in the scratchpad until he says "\u05d1\u05e6\u05e2".
DRAFT = re.compile(r"(^|/)(business|drafts?|\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea?)/", re.I)


def draft_files(files):
    return [f for f in files if DRAFT.search(f) or (f.endswith("/SKILL.md") and not f.startswith((".claude/skills/", "project-files/claude-ai-skill/")))]


def changed(cwd):
    env = os.environ.get("PUSH_GATE_CHANGED")
    if env is not None:
        return [x for x in env.split(",") if x]
    try:
        p = subprocess.run(["git", "diff", "--name-only", "origin/main...HEAD"], cwd=cwd, capture_output=True, text=True, timeout=20)
        files = p.stdout.split()
        p = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no"], cwd=cwd, capture_output=True, text=True, timeout=20)
        files += [l[3:] for l in p.stdout.splitlines() if len(l) > 3]
        return files
    except Exception:
        return []


def ci_fails(cwd, cmd):
    """How many CI rounds in a row went red on the branch being pushed (the file ci-wait.sh keeps). 0 when unknown."""
    env = os.environ.get("PUSH_GATE_CI_FAILS")
    if env is not None:
        return int(env or 0)
    try:
        args = re.findall(r"push\b([^;&|\n]*)", cmd)[-1].split()
        names = [a for a in args[args.index("origin") + 1:] if not a.startswith("-") and not re.match(r"\d?>", a)] if "origin" in args else []
        br = re.sub(r"^\+?HEAD:", "", names[0]) if names else subprocess.run(["git", "branch", "--show-current"], cwd=cwd, capture_output=True, text=True, timeout=10).stdout.strip()
        if not br or br == "main":
            return 0
        p = subprocess.run(["bash", os.path.join(os.path.dirname(os.path.abspath(__file__)), "ci-wait.sh"), "--count", br], capture_output=True, text=True, timeout=10)
        return int(p.stdout.strip() or 0)
    except Exception:
        return 0


def push_branch(cwd, cmd):
    """The branch the push names (git push -u origin <b>), else the checkout's; '' when unknown."""
    try:
        args = re.findall(r"push\b([^;&|\n]*)", cmd)[-1].split()
        names = [a for a in args[args.index("origin") + 1:] if not a.startswith("-") and not re.match(r"\d?>", a)] if "origin" in args else []
        return re.sub(r"^\+?HEAD:", "", names[0]) if names else subprocess.run(["git", "branch", "--show-current"], cwd=cwd, capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""


def merged_name(cwd, cmd):
    """28/11/2026 (Michael: "\u05d1\u05e6\u05e2"; it recurred twice that day: #3198 and #3197 left branches named routine/hooks-... and
    routine/leftwaits-... on origin, and the next task with the same name was refused as non-fast-forward, once with a stale
    claim of the tracking files on top): a push to a branch name that origin already has with commits this branch lacks
    (git would refuse it as non-fast-forward) is, nearly always, a new task on the name of a branch that was squash-merged:
    its old tip is not an ancestor of main, so \"merged\" cannot be read from the history. Returns that branch name, else ''.
    A forced push, a fast-forward of the same task, a name origin does not have, or an unreachable origin pass."""
    env = os.environ.get("PUSH_GATE_MERGED_NAME")
    if env is not None:
        return env
    if re.search(r"(^|\s)(-f|--force\S*|\+\S+)(\s|$)", re.findall(r"push\b([^;&|\n]*)", cmd)[-1] if re.findall(r"push\b([^;&|\n]*)", cmd) else ""):
        return ""
    br = push_branch(cwd, cmd)
    if not br or br in ("main", "HEAD"):
        return ""
    try:
        if subprocess.run(["git", "fetch", "-q", "origin", br], cwd=cwd, capture_output=True, text=True, timeout=30).returncode != 0:
            return ""  # the branch is not on origin (the normal first push), or origin is not reachable
        tip = subprocess.run(["git", "rev-parse", "FETCH_HEAD"], cwd=cwd, capture_output=True, text=True, timeout=10).stdout.strip()
        if not tip:
            return ""
        anc = lambda a, b: subprocess.run(["git", "merge-base", "--is-ancestor", a, b], cwd=cwd, capture_output=True, timeout=10).returncode == 0
        if anc(tip, "HEAD"):
            return ""  # a normal fast-forward of the same task
        return br  # origin has commits this branch lacks: git would refuse it as non-fast-forward (a squash merge leaves the old tip out of main, so "merged" cannot be read from the history)
    except Exception:
        return ""


def no_heredoc(cmd):
    """The command without heredoc bodies (05/10/2026: a test file written in a
    heredoc contained "git push" and the hook fired on a command that pushed nothing)."""
    out, lines, i = [], cmd.split("\n"), 0
    while i < len(lines):
        out.append(lines[i])
        tags = re.findall(r"(?<!<)<<(?!<)-?\s*['\"]?([A-Za-z_]\w*)['\"]?", lines[i])
        i += 1
        for t in tags:
            while i < len(lines) and lines[i].strip("\t ") != t:
                i += 1
            i += 1
    return "\n".join(out)


# git's own options may come before the subcommand: git -C <dir> push, git -c k=v push, git --no-pager push
# (retro 18/10/2026, STATUS 112 a: "git -C <dir> push" skipped every check).
_V = r"(?:\"[^\"]*\"|'[^']*'|\S+)"  # an option value, quoted or not
# security review 04/11/2026: also -P / -p, --git-dir X, quoted values and /usr/bin/git
GIT = r"(?:\S*/)?git(?:\s+(?:-[Cc]\s+" + _V + r"|-[A-Za-z]\b|--(?:git-dir|work-tree|namespace|exec-path|super-prefix|config-env)(?:=" + _V + r"|\s+" + _V + r")|--[\w-]+(?:=" + _V + r")?))*\s+"


REST_PR = re.compile(r"\bgh\s+api\b[^\n;|&]*?\brepos/[^\s/]+/tfugen-safety/pulls(?:/\d+)?(?=[\s\"']|$)((?:\"(?:\\.|[^\"\\])*\"|'[^']*'|[^\n;|&\"'])*)")


def rest_pr(cmd, d):
    """23/12/2026 (7-devflow proposal 1): pr-gate.py ran only on the MCP create_pull_request, and PRs are opened with
    gh api since 19/12/2026. The body comes from a file (-F body=@file); returns pr-gate's deny JSON, or None."""
    m = REST_PR.search(cmd.replace("\\\n", " "))
    b = m and re.search(r"-F\s+body=@([^\s\"']+)", m.group(1))
    if not b:
        return None
    rest = m.group(1)
    arg = lambda k: next((x for x in re.search(r"-[fF]\s+" + k + r"=(?:'([^']*)'|\"([^\"]*)\"|(\S+))|$", rest).groups(default="") if x), "")
    try:
        here = os.environ.get("CLAUDE_PROJECT_DIR") or d.get("cwd") or "."
        body = open(os.path.join(here, b.group(1)), encoding="utf-8").read()
        inp = {"title": arg("title"), "body": body, "head": arg("head")}
        p = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "pr-gate.py")],
                           input=json.dumps({"tool_name": "create_pull_request", "tool_input": inp, "cwd": here}),
                           cwd=here, capture_output=True, text=True, encoding="utf-8", timeout=100)
        out = p.stdout.strip()
        return out if '"deny"' in out else None
    except Exception:
        return None        # no file yet or the gate broke: CI still checks


def main():
    try:
        d = json.load(sys.stdin)
    except Exception:
        print("{}"); return
    cmd = no_heredoc((d.get("tool_input") or {}).get("command", "") or "")
    if d.get("tool_name", "Bash") != "Bash":
        print("{}"); return
    # 18/10/2026 (Michael: "מאשר"): a compound command whose branch step was refused by another hook
    # never switched branch, and its commit landed on the local main (lesson 110). A commit on main
    # in this repo is refused, unless the same command first makes or switches to a branch.
    m = re.search(r"(^|[;&|\s])" + GIT + r"commit\b", cmd)
    pre = cmd[:m.start() + 1] if m else ""
    # -B / -C always succeed; -b / -c fail when the branch exists, so the commit must be chained with && (retro 19/10/2026)
    branched = re.search(GIT + r"(checkout\s+(-q\s+)?-B|switch\s+(-q\s+)?-C)\s", pre) or \
        re.search(GIT + r"(checkout\s+(-q\s+)?-b|switch\s+(-q\s+)?-c)\s[^;\n|]*&&[^;\n]*$", pre)
    if m and not branched:
        br = os.environ.get("PUSH_GATE_BRANCH")
        if br is None:
            here = os.environ.get("CLAUDE_PROJECT_DIR") or d.get("cwd") or "."
            try:
                url = subprocess.run(["git", "remote", "get-url", "origin"], cwd=here, capture_output=True, text=True, timeout=10).stdout
                br = subprocess.run(["git", "branch", "--show-current"], cwd=here, capture_output=True, text=True, timeout=10).stdout.strip() if "tfugen-safety" in url else ""
            except Exception:
                br = ""
        if br == "main":
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                "permissionDecisionReason": "push-gate (\u05dc\u05e7\u05d7 110): commit \u05e2\u05dc main. \u05e7\u05d5\u05d3\u05dd branch: git checkout -B routine/<name>-<date> origin/main"}}, ensure_ascii=False))
            return
    deny = rest_pr(cmd, d)
    if deny:
        print(deny); return
    if not re.search(r"(^|[;&|\s])" + GIT + r"push\b", cmd):
        print("{}"); return
    # The repo root, not the shell's cwd (the first live run came from tests/harness
    # and looked for tests/harness/tests/harness/...).
    cwd = os.environ.get("CLAUDE_PROJECT_DIR") or d.get("cwd") or "."
    try:
        top = subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=cwd, capture_output=True, text=True, timeout=10).stdout.strip()
        if top:
            cwd = top
    except Exception:
        pass
    # 17/11/2026 (Michael in the questionnaire, four test rules, rule 4): after three red CI rounds in a row on a branch
    # (counted by ci-wait.sh) nothing more is pushed to it until Michael answered the questionnaire.
    n = ci_fails(cwd, cmd)
    if n >= 3:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
            "permissionDecisionReason": "push-gate (17/11/2026): %d \u05db\u05e9\u05dc\u05d5\u05e0\u05d5\u05ea CI \u05d1\u05e8\u05e6\u05e3 \u05e2\u05dc \u05d4\u05e2\u05e0\u05e3. \u05e2\u05d5\u05e6\u05e8\u05d9\u05dd: \u05e9\u05d0\u05dc\u05d5\u05df \u05dc\u05de\u05d9\u05db\u05d0\u05dc, \u05d5\u05d0\u05d7\u05e8\u05d9 \u05d4\u05ea\u05e9\u05d5\u05d1\u05d4: bash .claude/hooks/ci-wait.sh --continue <branch> \"<\u05de\u05d4 \u05e2\u05e0\u05d4>\"" % n}}, ensure_ascii=False))
        return
    mn = merged_name(cwd, cmd)
    if mn:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
            "permissionDecisionReason": "push-gate (28/11/2026): \u05d1\u05e2\u05e0\u05e3 " + mn + " \u05e9\u05d1-origin \u05d9\u05e9 \u05e9\u05d9\u05e0\u05d5\u05d9\u05d9\u05dd \u05e9\u05d0\u05d9\u05df \u05d1\u05e2\u05e0\u05e3 \u05e9\u05dc\u05da (\u05db\u05de\u05e2\u05d8 \u05ea\u05de\u05d9\u05d3: \u05de\u05e9\u05d9\u05de\u05d4 \u05e7\u05d5\u05d3\u05de\u05ea \u05e9\u05db\u05d1\u05e8 \u05de\u05d5\u05d6\u05d2\u05d4 \u05d1\u05e9\u05dd \u05d4\u05d6\u05d4). \u05d3\u05d7\u05d9\u05e4\u05d4 \u05ea\u05d9\u05db\u05e9\u05dc \u05db-non-fast-forward. \u05dc\u05d4\u05d7\u05dc\u05d9\u05e3 \u05e9\u05dd: git branch -m " + mn + "2 (\u05d0\u05d5 \u05e9\u05dd \u05d0\u05d7\u05e8 \u05d5\u05d9\u05d9\u05d7\u05d5\u05d3\u05d9) \u05d5\u05dc\u05d3\u05d7\u05d5\u05e3 \u05e9\u05d5\u05d1. \u05d0\u05dd \u05ea\u05e4\u05d9\u05e1\u05ea \u05e7\u05d1\u05e6\u05d9 \u05d4\u05de\u05e2\u05e7\u05d1 \u05e0\u05e9\u05d0\u05e8\u05d4 \u05e2\u05dc \u05d4\u05e9\u05dd \u05d4\u05d9\u05e9\u05df: bash project-files/claim.sh status-md --release. \u05d0\u05dd \u05d6\u05d5 \u05d1\u05d0\u05de\u05ea \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05dc \u05d0\u05d5\u05ea\u05d4 \u05de\u05e9\u05d9\u05de\u05d4 (rebase), \u05dc\u05d3\u05d7\u05d5\u05e3 \u05e2\u05dd --force-with-lease."}}, ensure_ascii=False))
        return
    files = changed(cwd)
    dr = draft_files(files)
    if dr:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
            "permissionDecisionReason": "push-gate (31/10/2026): \u05d4\u05de\u05d0\u05d2\u05e8 \u05e6\u05d9\u05d1\u05d5\u05e8\u05d9, \u05d5-push \u05d4\u05d5\u05d0 \u05e4\u05e8\u05e1\u05d5\u05dd. \u05d8\u05d9\u05d5\u05d8\u05d4 \u05e9\u05de\u05d7\u05db\u05d4 \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05e0\u05e9\u05d0\u05e8\u05ea \u05d1-scratchpad \u05e2\u05d3 \u05d1\u05e6\u05e2: " + ", ".join(dr[:5])}}, ensure_ascii=False))
        return
    for need, rel, why in RULES:
        if not any(need(f) for f in files):
            continue
        test = os.environ.get("PUSH_GATE_TEST") or os.path.join(cwd, rel)
        try:
            p = subprocess.run((["node"] if test.endswith((".js", ".mjs")) else [sys.executable]) + [test], cwd=cwd, capture_output=True, text=True, encoding="utf-8", timeout=120,
                               env=dict(os.environ, PYTHONIOENCODING="utf-8"))  # Windows pipe = cp1255: the test crashed on its check mark
        except Exception:
            continue
        if p.returncode == 0:
            continue
        tail = "\n".join((p.stdout + p.stderr).strip().splitlines()[-4:])
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason":
                "push-gate (" + why + "): " + os.path.basename(rel) + " \u05d0\u05d3\u05d5\u05dd. \u05dc\u05ea\u05e7\u05df \u05dc\u05e4\u05e0\u05d9 push:\n" + tail}}, ensure_ascii=False))
        return
    print("{}")


if __name__ == "__main__":
    main()

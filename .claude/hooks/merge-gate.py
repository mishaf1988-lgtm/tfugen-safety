#!/usr/bin/env python3
"""PreToolUse gate on mcp__github__merge_pull_request (upgrade review 28,
Michael 01/10/2026): no merge to main until the "tests" check of the PR's
head commit is green in GitHub (.github/workflows/tests.yml). Until 01/10 the
harness ran only when Claude remembered (#994 went in red).

The check name depends on the repo (07/10/2026): the account skills moved to the
private repo michael-skills, whose CI check is "checks" (.github/workflows/checks.yml
there). An unknown repo gets "tests". GITHUB_TOKEN or GH_TOKEN in the environment
is sent as Authorization, so a private repo can be read; without one the public
API answers 404 for a private repo and the merge waits (fails closed), with a
message that a token is needed. Any read failure keeps the merge waiting.

Since 28/12/2026 (Michael in the questionnaire: "connect it") also on Bash: sessions merge with
`gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge` (or ccr/auto_merge), which passed with no check at all.
On Bash a green check is a pass, never "allow": "allow" would approve the rest of the command too.

Test:  echo '{"tool_name":"mcp__github__merge_pull_request","tool_input":{"owner":"mishaf1988-lgtm","repo":"tfugen-safety","pullNumber":1005}}' | python3 .claude/hooks/merge-gate.py
"""
import json, os, re, sys, urllib.error, urllib.request
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)

CHECKS = {"tfugen-safety": "tests", "michael-skills": "checks"}
TOKEN = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""


def out(decision, reason):
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": decision,
        "permissionDecisionReason": reason}}))
    sys.exit(0)


def get(url):
    h = {"Accept": "application/vnd.github+json", "User-Agent": "tapugan-merge-gate"}
    if TOKEN:
        h["Authorization"] = "Bearer " + TOKEN
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


# The path is searched in the whole command, not per statement: a ";" inside a commit message would split it.
MERGE_ANY = re.compile(r"/(?:merge|auto_merge)(?![\w-])", re.I)
MERGE_PATH = re.compile(r"repos/([\w.-]+)/([\w.-]+)/pulls/(\d+)/(?:merge|ccr/auto_merge)(?![\w-])", re.I)
PUT = re.compile(r"(?:(?<!\S)-[A-Za-z]*X|--method|--request)[\s=]*[\"']?PUT\b", re.I)
# gh / curl where a command starts, not inside a quoted text or a file name (security review 28/12/2026).
AT = r"(?:^|[;&|(`\n{!]|-c\s+[\"']|\b(?:then|do|else|sudo|env|time|command|exec|xargs)\s|\btimeout\s+\S+\s)\s*(?:[A-Za-z_]\w*=\S*\s+)*"
CLIENT = re.compile(AT + r"(?:\S*/)?(?:gh|curl)\s", re.I)
_FL = r"(?:\s+-\S+(?:\s+[^\s-]\S*)?)*"
GH_PR_MERGE = re.compile(AT + r"(?:\S*/)?gh" + _FL + r"\s+pr" + _FL + r"\s+merge\b", re.I)
HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_]\w*)\1")
SHELL_EXE = re.compile(r"(?:^|[\s;&|(])(?:\S*/)?(?:bash|sh|zsh|dash|ksh|source|eval)(?:\s|$)")


def drop_text(cmd):
    """Without the bodies of heredocs that no shell reads (a file being written, a program's source)."""
    res, lines, i = [], cmd.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        res.append(line)
        i += 1
        m = HEREDOC.search(line)
        if m and not SHELL_EXE.search(line):
            while i < len(lines) and lines[i].lstrip("\t") != m.group(2):
                i += 1
            i += 1
    return "\n".join(res)


def shell_merge(cmd):
    """None = not a merge; else [(owner, repo, number)], or [] when a merge path is not written literally."""
    cmd = drop_text(cmd.replace("\\\n", " "))
    if GH_PR_MERGE.search(cmd):
        return []
    if not (MERGE_ANY.search(cmd) and PUT.search(cmd) and CLIENT.search(cmd)):
        return None
    if re.search(r"\bgit\b[^;&|\n]*\bpush\b", cmd):  # the push would move the head after its checks were read
        return []
    found = MERGE_PATH.findall(cmd)
    return found if len(found) == len(MERGE_ANY.findall(cmd)) else []


d = json.load(sys.stdin)
ti = d.get("tool_input", {}) or {}
BASH = d.get("tool_name") == "Bash"
if BASH:
    prs = shell_merge(str(ti.get("command", "")))
    if prs is None:
        print("{}")
        sys.exit(0)
    if len(set(prs)) != 1:
        out("deny", "merge-gate: write one merge per command, literally: gh api -X PUT repos/<owner>/<repo>/pulls/<number>/merge "
            "(no variable, no loop, no gh pr merge, and git push in its own command before it), so the checks of that PR can be read first.")
    owner, repo, num = prs[0]
    ti = {}
elif str(d.get("tool_name", "")).endswith("merge_pull_request"):
    owner, repo, num = ti.get("owner"), ti.get("repo"), ti.get("pullNumber")
else:
    print("{}")
    sys.exit(0)
if not (owner and repo and num):
    out("deny", "merge-gate: owner/repo/pullNumber missing")
CHECK = CHECKS.get(str(repo), "tests")
api = "https://api.github.com/repos/%s/%s" % (owner, repo)
try:
    pr = get("%s/pulls/%s" % (api, int(num)))
    sha = pr["head"]["sha"]
    want = str(ti.get("expectedHeadSha") or "")
    if want and not sha.startswith(want):  # a short sha is fine
        out("deny", "merge-gate: the PR head moved (%s), check again" % sha[:7])
    runs = get("%s/commits/%s/check-runs?check_name=%s&per_page=20" % (api, sha, CHECK)).get("check_runs", [])
except SystemExit:
    raise
except urllib.error.HTTPError as e:
    if e.code == 404 and not TOKEN:  # a private repo looks like 404 without a token
        out("deny", "merge-gate: %s/%s is not readable without a token (private repo?). Set GITHUB_TOKEN or GH_TOKEN and try again." % (owner, repo))
    out("deny", "merge-gate: could not read the checks from GitHub (%s). Try again in a minute." % str(e)[:120])
except Exception as e:  # fail closed
    out("deny", "merge-gate: could not read the checks from GitHub (%s). Try again in a minute." % str(e)[:120])
if not runs:
    out("deny", "merge-gate: no '%s' check on %s yet. Wait for the GitHub workflow to start and finish (2-3 min)." % (CHECK, sha[:7]))
runs.sort(key=lambda r: r.get("started_at") or "", reverse=True)
r = runs[0]
if r.get("status") != "completed":
    out("deny", "merge-gate: '%s' is still %s on %s. Wait until it finishes." % (CHECK, r.get("status"), sha[:7]))
if r.get("conclusion") != "success":
    out("deny", "merge-gate: '%s' is %s on %s: fix it, do not merge. %s" % (CHECK, r.get("conclusion"), sha[:7], r.get("html_url", "")))
if BASH:
    print("{}")
    sys.exit(0)
out("allow", "merge-gate: '%s' green on %s" % (CHECK, sha[:7]))

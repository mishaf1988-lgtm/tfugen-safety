#!/usr/bin/env python3
"""Stop hook: the supervisor (Michael, 01/10/2026: "a supervisor that, when you
stop, tells you to keep learning and working"). Lessons 24 and 25 were text:
Claude stopped with a PR not merged, or waited for Michael with work left.

Before a turn ends it checks, locally and without network:
  1. tracked files changed and not committed  -> block
  2. the branch has commits not in origin/main -> block (PR, ci-wait, merge), once per branch
     state (sha + count) and not while a PR of the branch is open (19/12/2026)
  3. a PR was merged since the last reply that had a "הצעות לשדרוג" section,
     and this reply has none -> block (Michael, 02/10/2026). Only merges
     after that reply count (05/10/2026: one merge early in a long session
     made every later short reply carry the section again)
  4. a PR was merged in this turn (since the last real user message) and no
     next session was opened
     (create_session) -> block (lesson? then handoff, or the next item),
     unless the handoff in the repo root says "אין קוד" (CLAUDE.md, #1099:
     no code item without Michael = the session stays open for his answer).
     Only this turn's merges count (29/10/2026, dev-20261029051858-6k6a: the
     dev-runner session is woken by a Routine, and one old merge blocked
     every later wake that merged nothing).
     Not in a project session (28/12/2026): its manager opens the sessions
  5. a PR was merged since the last reply, project-files/chrome-queue.md has
     open tasks, and the reply has no "לכרום" line -> block (Michael, 12/10/2026)
  6. session-start.py asked to open the agents' office (🏢) at the start of the
     conversation and no Artifact "open" of that url came after it -> block
     (once opened, a resume does not ask again: 12/12/2026), even on a question or with
     ci-wait running (Michael, 16/10/2026: "לא תמיד מציג את המשרד": the
     session was resumed twice, the hook asked again, and it was not opened).
     No Artifact tool in the session: a link to the office in a reply is enough (25/12/2026)
  7. the reply says it added to / updated / recorded in STATUS, DECISIONS,
     BACKLOG, CLAUDE.md, ideas-lab or a tfugen-* skill, and that file changed
     neither locally nor on origin/main in the last 12 hours -> block
     (STATUS 99, Michael 12/10/2026: "מאשר"; lesson 42, lesson 19 recurred)
A merge is merge_pull_request, or since 28/12/2026 `gh api -X PUT .../pulls/<n>/merge` in Bash
that GitHub answered with merged: true (gh_merged).
It lets the stop through when the reply ends on a question to Michael (an
approval he must give), when ci-wait.sh is running in the background (its
end wakes the session), and never blocks twice in a row (stop_hook_active).

Test:  python3 tests/harness/supervisor-test.py
"""
import importlib.util, json, os, re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")  # Windows writes cp1255; Claude Code reads UTF-8 (05/10/2026)
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)
try:  # the internal documents: INTERNAL_DIR, or the repo root (28/12/2026, private-repo-plan.md step 4)
    sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
    from _internal import internal_path
except ImportError:
    def internal_path(rel, root=None): return os.path.join(root or ".", *rel.split("/"))

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from _project import in_project  # noqa: E402

PROPOSALS = "הצעות לשדרוג"
CHROME = "לכרום"


def chrome_open(cwd):
    try:
        t = open(internal_path("project-files/chrome-queue.md", cwd), encoding="utf-8").read()
    except Exception:
        return []
    return [l for l in t.splitlines() if re.match(r"- \[ \] \*\*C\d+", l)]


def chrome_done(cwd):
    """C-numbers already marked [x] in chrome-queue.md."""
    try:
        t = open(internal_path("project-files/chrome-queue.md", cwd), encoding="utf-8").read()
    except Exception:
        return set()
    return set(re.findall(r"^- \[x\] \*\*(C\d+)\b", t, re.M))


def chrome_stale(cwd, text):
    """13/10/2026 (Michael: "I think Chrome is already closed"): a "לכרום" line that still
    names tasks another session closed. Three summaries in a row listed C1-C3 from memory."""
    done = chrome_done(cwd)
    named = set()
    for line in text.splitlines():
        if CHROME in line:
            named |= set(re.findall(r"\bC\d+\b", line))
    return sorted(named & done, key=lambda c: int(c[1:]))


def git(cwd, *args):
    p = subprocess.run(["git"] + list(args), cwd=cwd, capture_output=True, text=True, timeout=20)
    return p.returncode, p.stdout.strip()


def _shell_merge():
    """shell_merge() of claim-release-on-merge.py: the PR a Bash command merges, or None."""
    try:
        spec = importlib.util.spec_from_file_location("claim_release", os.path.join(os.path.dirname(os.path.abspath(__file__)), "claim-release-on-merge.py"))
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m.shell_merge
    except Exception:
        return lambda payload: None


GH_MERGE = "gh:merge_pull_request"  # the name a merge in Bash gets in the tool sets below
# GitHub's answer to the merge, whole or through --jq (.merged / .message)
MERGED_OUT = re.compile(r'"merged"\s*:\s*true|Pull Request successfully merged|^\s*true\s*$', re.M)


def gh_merged(result):
    """True when the result of a merge command says that GitHub merged. A refused or red one does not count."""
    c = result.get("content")
    if isinstance(c, list):
        c = "\n".join(str(x.get("text") or "") for x in c if isinstance(x, dict))
    return not result.get("is_error") and bool(MERGED_OUT.search(str(c or "")))


def transcript(path):
    """(text of the assistant's last turn, tool names used in the whole session,
    tool names used since the last assistant text with the proposals section,
    tool names used since the last real user message)."""
    texts, tools, recent, turn = [], set(), set(), set()
    shell_merge, asked = _shell_merge(), set()  # asked = ids of Bash calls that ask GitHub to merge
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                msg = json.loads(line).get("message") or {}
            except Exception:
                continue
            content = msg.get("content")
            if msg.get("role") == "user":
                if isinstance(content, list) and all(isinstance(c, dict) and c.get("type") == "tool_result" for c in content):
                    if any(c.get("tool_use_id") in asked and gh_merged(c) for c in content):
                        for s in (tools, recent, turn):
                            s.add(GH_MERGE)
                    continue
                texts, turn = [], set()
            elif msg.get("role") == "assistant" and isinstance(content, list):
                for c in content:
                    if not isinstance(c, dict):
                        continue
                    if c.get("type") == "text":
                        texts.append(c.get("text", ""))
                        if PROPOSALS in c.get("text", ""):
                            recent = set()
                    elif c.get("type") == "tool_use":
                        tools.add(c.get("name", ""))
                        recent.add(c.get("name", ""))
                        turn.add(c.get("name", ""))
                        if isinstance(c.get("input"), dict) and shell_merge({"tool_name": c.get("name"), "tool_input": c.get("input")}):
                            asked.add(c.get("id"))
    return "\n".join(texts), tools, recent, turn


OFFICE_MARK = "🏢 משרד הסוכנים"
NO_ARTIFACT = "No such tool available: Artifact"


def artifact_off():
    """A cloud session has no Artifact tool and Claude Code sets this variable there (25/12/2026)."""
    return os.environ.get("CLAUDE_CODE_DISABLE_ARTIFACT", "").lower() in ("1", "true", "yes")


def office_pending(path):
    """The office url a SessionStart asked to open, when no Artifact open of it
    followed; else None. Once it was opened in this conversation, later
    SessionStarts do not ask again (12/12/2026, Michael in the questionnaire: "the
    office opens only at the start of a conversation"; 10 of 20 Stop blocks in the
    main chat on 11-12/12/2026 were this check after a resume). session-start.py
    also prints the office line only on a startup, not on a resume or compaction.
    Without the Artifact tool (artifact_off, or a call that came back "No such tool")
    a link to the office in any reply counts as opened (25/12/2026: the check came
    back after every reply of a cloud session, with nothing Claude could do)."""
    no_tool = artifact_off()
    pending = None
    opened = False  # 12/12/2026: once opened in this conversation, a later SessionStart (resume) does not ask again
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                row = json.loads(line)
            except Exception:
                continue
            att = row.get("attachment") or {}
            if att.get("hookEvent") == "SessionStart" and OFFICE_MARK in str(att.get("content", "")):
                m = re.search(r"https://claude\.ai/artifact/([A-Za-z0-9]+)", str(att.get("content", "")))
                if not opened:
                    pending = m.group(0) if m else pending
                continue
            msg = row.get("message") or {}
            if not no_tool and msg.get("role") == "user" and isinstance(msg.get("content"), list):
                no_tool = any(isinstance(c, dict) and c.get("type") == "tool_result" and NO_ARTIFACT in str(c.get("content", ""))
                              and len(str(c.get("content", ""))) < 300 for c in msg["content"])
            if pending and msg.get("role") == "assistant" and isinstance(msg.get("content"), list):
                for c in msg["content"]:
                    if pending and no_tool and isinstance(c, dict) and c.get("type") == "text" \
                            and re.search(re.escape(pending) + r"(?![A-Za-z0-9])", c.get("text", "")):
                        pending = None
                        opened = True
                        continue
                    if not pending:
                        break
                    inp =c.get("input") if isinstance(c, dict) and c.get("type") == "tool_use" and c.get("name") == "Artifact" else None
                    if isinstance(inp, dict) and inp.get("action") == "open" and pending.rsplit("/", 1)[-1] in str(inp.get("url", "")):
                        pending = None
                        opened = True
    return pending


def ci_wait_running():
    if os.environ.get("SUPERVISOR_CI_WAIT") in ("0", "1"):   # tests
        return os.environ["SUPERVISOR_CI_WAIT"] == "1"
    p = subprocess.run(["pgrep", "-f", "ci-wait.sh"], capture_output=True, text=True)
    return p.returncode == 0


def no_code_handoff(cwd):
    """The root handoff (only one, handoff-root-test.py) says there is no code item."""
    try:
        names = [n for n in os.listdir(cwd) if n.startswith("handoff-") and n.endswith(".md")]
        return any(re.search("אין (פריט )?קוד", open(os.path.join(cwd, n), encoding="utf-8").read()) for n in names)
    except Exception:
        return False


def chain_limit_handoff(cwd):
    """The root handoff says this session is generation 7 or later and Michael opens the next one
    by hand: create_session is refused there (lineage limit 8, CLAUDE.md), so asking for it loops
    forever (13/10/2026, four blocks in a row in a generation-8 session, lesson 87)."""
    try:
        names = [n for n in os.listdir(cwd) if n.startswith("handoff-") and n.endswith(".md")]
        for n in names:
            t = open(os.path.join(cwd, n), encoding="utf-8").read()
            m = re.search(r"דור (\d+)", t)
            if m and int(m.group(1)) >= 7 and "ביד" in t:
                return True
    except Exception:
        pass
    return False


def squashed_into_main(cwd):
    """A squash merge leaves the branch commits "ahead" by hash, though main has
    their content (09/10/2026, a false block after #1257). True when every file
    the branch changed since the merge base is identical in origin/main."""
    rc, base = git(cwd, "merge-base", "origin/main", "HEAD")
    if rc or not base:
        return False
    rc, files = git(cwd, "diff", "--name-only", base, "HEAD")
    if rc or not files:
        return False
    p = subprocess.run(["git", "diff", "--quiet", "origin/main", "HEAD", "--"] + files.splitlines(), cwd=cwd, timeout=20)
    return p.returncode == 0


# "I added / updated / it was recorded" next to a shared file (STATUS 99).
CLAIM_VERB = re.compile(r"(הוספתי|עדכנתי|רשמתי|נרשם|נרשמה|נרשמו|נוסף|נוספה|נוספו|עודכן|עודכנה|עודכנו)")
CLAIM_FILES = [("STATUS-archive", "project-files/STATUS-archive.md"), ("STATUS", "STATUS.md"),
               ("DECISIONS", "DECISIONS.md"), ("BACKLOG", "project-files/BACKLOG.md"),
               ("CLAUDE.md", "CLAUDE.md"), ("ideas-lab", "project-files/ideas-lab.md")]


def claimed_files(text):
    """The repo files the reply says it wrote to, as paths."""
    out = set()
    for line in text.splitlines():
        if not CLAIM_VERB.search(line):
            continue
        rest = line
        for name, path in CLAIM_FILES:
            if re.search(r"(?<!\w)" + re.escape(name) + r"(?![\w-])", rest):
                out.add(path)
                rest = rest.replace(name, " ")
        for sk in re.findall(r"\btfugen-[a-z]+\b", rest):
            out.add(".claude/skills/%s/SKILL.md" % sk)
    return out


def unchanged_claims(cwd, text):
    """Claimed files that changed neither in the work tree nor on origin/main in 12 hours."""
    claimed = claimed_files(text)
    if not claimed:
        return []
    rc1, local = git(cwd, "diff", "--name-only", "HEAD")
    rc2, recent = git(cwd, "log", "origin/main", "--since=12 hours ago", "--name-only", "--format=")
    rc3, branch = git(cwd, "diff", "--name-only", "origin/main...HEAD")
    if rc2:
        return []  # no origin/main to compare with: say nothing
    changed = set((local + "\n" + recent + "\n" + branch).split())
    if os.path.realpath(os.path.dirname(internal_path("STATUS.md", cwd))) != os.path.realpath(cwd):
        # the documents live in another folder (INTERNAL_DIR): this checkout's git says nothing about them
        claimed = {f for f in claimed if not (f in ("STATUS.md", "DECISIONS.md") or f.startswith("project-files/"))}
    return sorted(f for f in claimed if f not in changed and os.path.exists(os.path.join(cwd, f)))


def ahead_seen(cwd, key, remember):
    """True when the "commits not in main" block already fired for this exact branch state
    (branch, head sha, commit count) in this checkout. 19/12/2026 (Michael: "approved"): 8 of 11
    Stop blocks in one session were the same message while the state had not moved (waiting
    for CI, PR open). Only the real hook remembers (remember=True); the file lives in the
    git dir, so it is never committed."""
    try:
        rc, path = git(cwd, "rev-parse", "--git-path", "supervisor-seen")
        if rc or not path:
            return False
        path = path if os.path.isabs(path) else os.path.join(cwd, path)
        seen = set(open(path, encoding="utf-8").read().split("\n")) if os.path.exists(path) else set()
        if key in seen:
            return True
        if remember:
            with open(path, "a", encoding="utf-8") as f:
                f.write(key + "\n")
    except Exception:
        pass
    return False


def open_pr(cwd, branch):
    """True when a pull request from this branch is open on GitHub (REST only, 8 seconds, any
    failure = False so the old block stays). SUPERVISOR_OPEN_PR=0/1 is for tests."""
    if os.environ.get("SUPERVISOR_OPEN_PR") in ("0", "1"):
        return os.environ["SUPERVISOR_OPEN_PR"] == "1"
    try:
        rc, url = git(cwd, "remote", "get-url", "origin")
        m = re.search(r"([^/:]+)/([^/]+?)(?:\.git)?$", url)
        if rc or not m:
            return False
        p = subprocess.run(["gh", "api", "-X", "GET", "repos/%s/%s/pulls" % (m.group(1), m.group(2)),
                            "-f", "head=%s:%s" % (m.group(1), branch), "-f", "state=open", "--jq", "length"],
                           cwd=cwd, capture_output=True, text=True, timeout=8)
        return p.returncode == 0 and p.stdout.strip() not in ("", "0")
    except Exception:
        return False


def verdict(cwd, text, tools, waiting, recent=None, turn=None, remember=False):
    if text.rstrip()[-400:].count("?"):
        return None
    if waiting:
        return None
    rc, dirty = git(cwd, "status", "--porcelain", "--untracked-files=no")
    if rc == 0 and dirty:
        return "המפקח: יש שינויים שלא נכנסו ל-commit:\n" + dirty[:400] + "\nלסיים: בדיקות, commit, PR, מיזוג. או להסביר למיכאל למה עוצרים."
    # 22/11/2026: right after a squash merge the local origin/main was stale, so the branch still looked unmerged
    # (a false block twice in one day). Refresh it before comparing; a failed fetch changes nothing.
    try:
        subprocess.run(["git", "fetch", "-q", "origin", "main"], cwd=cwd, capture_output=True, timeout=20)
    except Exception:
        pass
    rc, ahead = git(cwd, "rev-list", "--count", "origin/main..HEAD")
    if rc == 0 and ahead not in ("", "0") and not squashed_into_main(cwd):
        # 19/12/2026: one block per branch state, and none while a PR of the branch is open
        # (the PR is already waiting for CI; ci-wait or the next push moves it on).
        _, br = git(cwd, "rev-parse", "--abbrev-ref", "HEAD")
        _, sha = git(cwd, "rev-parse", "HEAD")
        if ahead_seen(cwd, "%s:%s:%s" % (br, sha, ahead), remember) or (br and br != "HEAD" and open_pr(cwd, br)):
            return None
        return ("המפקח: %s commits על ה-branch עוד לא ב-main (Cloudflare מפרסם רק את main). "
                "לפתוח PR אם אין, להריץ ברקע bash .claude/hooks/ci-wait.sh <branch> ולמזג כשירוק (לקח 25)." % ahead)
    ghost = unchanged_claims(cwd, text)
    if ghost:
        return ("המפקח: כתבת שהוספת או עדכנת את %s, והקובץ לא השתנה (לא מקומית ולא ב-main ב-12 השעות האחרונות). "
                "לכתוב את זה עכשיו, או לתקן את התשובה (STATUS 99, לקח 19)." % ", ".join(ghost))
    merged = any(t.endswith("merge_pull_request") for t in (tools if turn is None else turn))
    merged_since = any(t.endswith("merge_pull_request") for t in (tools if recent is None else recent))
    # Michael, 02/10/2026 ("remember we said you must recommend new skills or
    # upgrades"): a task summary after a merge carries the proposals section.
    # The rule was text in tfugen-screen-review and was forgotten the same day.
    if merged_since and PROPOSALS not in text:
        return ("המפקח: מוזג, ובסיכום אין סעיף \"💡 הצעות לשדרוג\" (tfugen-screen-review; מיכאל 02/10/2026). "
                "להוסיף: skill לעדכן או ליצור, בדיקה או hook שיתפסו טעות שחזרה, ומה מהם נעשה לבד.")
    # Michael, 12/10/2026: "remind me to ask Chrome". A task summary after a merge
    # names the open tasks in project-files/chrome-queue.md.
    stale = chrome_stale(cwd, text)
    if stale:
        return ("המפקח: בשורת \"🌐 לכרום\" מופיעות משימות שכבר סגורות ב-project-files/chrome-queue.md: %s. "
                "לקרוא את הקובץ מחדש (git fetch) ולכתוב רק את מה שפתוח (לקח 85)." % ", ".join(stale))
    chrome = chrome_open(cwd)
    if merged_since and chrome and CHROME not in text:
        return ("המפקח: יש %d משימות פתוחות לכרום (project-files/chrome-queue.md), ובסיכום אין שורה \"🌐 לכרום\" "
                "(מיכאל 12/10/2026: \"לתזכר אותי לבקש מהכרום\"). להוסיף: מה מחכה, ושהטקסט להדבקה בקובץ." % len(chrome))
    # Michael, 20/10/2026: "write me what to pass to Chrome, in a box, always". A "לכרום" line
    # that names an open task carries its paste text as a code block in the reply itself.
    if CHROME in text and chrome and "```" not in text:
        return ("המפקח: יש שורת \"🌐 לכרום\" בלי תיבה עם הטקסט להדבקה (מיכאל 20/10/2026: \"רשום לי מה להעביר לכרום בתיבה תמיד\"). "
                "להדביק בתשובה את הטקסט של המשימה מ-project-files/chrome-queue.md בבלוק קוד.")
    if merged and not in_project() and not any(t.endswith("create_session") for t in tools) and not no_code_handoff(cwd) and not chain_limit_handoff(cwd):
        return ("המפקח: מוזג, ולא נפתחה שיחה הבאה. לפני שעוצרים: היה לקח? (tfugen-lessons). "
                "אחר כך הפריט הבא שאפשר לעשות בקוד מ-STATUS/BACKLOG (לקח 24), "
                "או handoff + create_session + archive_session (CLAUDE.md, שיחה ארוכה).")
    return None


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        sys.exit(0)
    if data.get("stop_hook_active"):
        sys.exit(0)
    cwd = data.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or "."
    try:
        office = office_pending(data["transcript_path"])
        if office:
            print(json.dumps({"decision": "block", "reason": "המפקח: השיחה התחילה או הופעלה מחדש, והמשרד לא נפתח (מיכאל 16/10/2026: \"לא תמיד מציג את המשרד\"). "
                              + ("אין כאן כלי Artifact: לכתוב בתשובה קישור למשרד, " + office + ", ואז לסיים." if artifact_off() else
                                 "לקרוא ל-Artifact עם action \"open\" ו-url " + office + ", ואז לסיים.")}, ensure_ascii=False))
            sys.exit(0)
        text, tools, recent, turn = transcript(data["transcript_path"])
        reason = verdict(cwd, text, tools, ci_wait_running(), recent, turn, remember=True)
    except Exception:
        sys.exit(0)
    if reason:
        print(json.dumps({"decision": "block", "reason": reason}, ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()

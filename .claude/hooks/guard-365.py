#!/usr/bin/env python3
"""PreToolUse guard for the Microsoft 365 connector (Michael, 05/10/2026, questionnaire):
mail = drafts only, never send; delete = never, not even with approval; files =
written only inside the safety folder; Teams and calendar = read only; every
allowed write needs the word "בצע" from Michael for that exact action.

A rule in a hook runs on every call. The skill (michael-assistant, references/m365.md)
carries the same rules for chat and Cowork, where there are no hooks.

The connector's tool names change between sessions (a UUID prefix, a renamed
server), so the decision is by words in the tool name, not by an exact list:
  deny  : delete / remove / send / reply / forward / move / rename / share /
          any write to Teams, chat or calendar
  ask   : a draft, or a file written inside the safety folder (Michael's "בצע"
          is the answer to the prompt)
  deny  : a file write whose path is outside the safety folder
  pass  : read, search, list, get, find
  ask   : anything else (fail safe)

Shell tools: Bash, and PowerShell on Windows (Move-Item / Remove-Item passed unchecked there,
07/10/2026). Same `command` field, same rules. The one exception (m365-guard (4), Michael
07/10/2026): inside `שולחן העבודה\סקילים להעלאה` a move between the folder and its subfolders,
with literal paths and the file name kept, and appending lines to `יומן.txt`. Delete, rename,
overwrite and a move out of the folder stay denied there too.

The one delete (Michael, 30/10/2026, questionnaire: "do it: add an exception, delete a draft I made myself"):
outlook_delete_draft, only for a draft Claude itself created in this machine's ledger (a PostToolUse on
outlook_create_draft writes its id; reply drafts are denied before they are made, "reply" is a NEVER word). It
moves the draft to Deleted Items (recoverable). Michael's own drafts, any other id and every other delete stay
denied. The ledger file is closed to Write, Edit and shell commands (a prompt-injected "add this id" line).
Since 07/11/2026 every ledger line also names the transcript of the session that made the draft, and a delete
needs that transcript to hold the create_draft call and its answer with the id (in_transcript).

Writes through the server (29/12/2026, Michael on a card: "do it: stop in conversations"; filing and scan reading pass
since 30/12/2026, see FILING): routine-db ops that write
OneDrive or the calendar, or mail somebody (SERVER_365), ask in a project session, where Michael answers the prompt. A mail
draft and the removal of the draft it replaced pass (SERVER_DRAFTS, his message of the same day). A scheduled agent and the WhatsApp
assistant run outside the project, with nobody to answer, and are not touched. This reads the text of the command: it
stops a write made by habit, not one that is hidden on purpose (lesson 278).

Test:  echo '{"tool_name":"mcp__Microsoft_365__outlook_send_mail","tool_input":{}}' | python3 .claude/hooks/guard-365.py
"""
import json, os, re, sys, unicodedata
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from _project import in_project
except ImportError:
    def in_project(): return os.environ.get("CLAUDE_CODE_PROJECTS_SESSION", "").lower() in ("1", "true", "yes")
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)
sys.stdout.reconfigure(encoding="utf-8")

LEDGER = os.environ.get("GUARD365_LEDGER") or os.path.join(os.path.expanduser("~"), ".claude", "drafts-made-by-claude.json")
# The tool answers "Draft created ...\nid: <id>\nwebLink: ..." and never echoes the subject or body before the id,
# so the id is read only from that fixed shape at the start of the answer (a line "id:" inside a mail cannot get in).
DRAFT_ID = re.compile(r"\ADraft created[^\n]*\n\s*id:\s*([A-Za-z0-9+/=_-]{20,})\s*\n\s*webLink:")
LEDGER_NAME = "drafts-made-by-claude"
FILE_TOOLS = ("Write", "Edit", "MultiEdit", "NotebookEdit")
SAFETY_FOLDER = "ניהול בטיחות"  # the one OneDrive folder Claude may write in
M365 = re.compile(r"365|outlook|sharepoint|onedrive|teams|graph|mail|calendar|drive", re.I)
READ = re.compile(r"(^|_)(read|search|list|get|find|lookup|me)(_|$)", re.I)
# Whole words between underscores: "share" must not match sharepoint_folder_search.
NEVER = re.compile(r"(^|_)(delete|remove|trash|purge|destroy|send|reply|forward|rename|share|permission|invite|cancel|settings?|rules?)(_|$)", re.I)
# A move is the one way to "delete": into a folder named "למחיקה" that Michael empties himself.
# The one real delete (25/10/2026, Michael in the questionnaire: "do it: to the recycle bin") is on the server,
# not a 365 tool: routine-db op od_dedupe, a duplicate the server itself made, same hash as the file kept. This hook
# keeps denying every delete through a 365 tool or the synced folder.
# The same verbs inside a name with no case or underscore to split on (SENDMAIL, listandsendmail; review 04/11/2026)
NEVER_IN = re.compile(r"delete|remove|trash|purge|destroy|send(?!er)|reply|forward", re.I)
MOVE = re.compile(r"(^|_)(move|copy)(_|$)", re.I)
TRASH_FOLDER = "\u05dc\u05de\u05d7\u05d9\u05e7\u05d4"  # "למחיקה"
# The OneDrive folder synced to Michael's computer is the same data: a shell delete or move there
# reaches the cloud through sync, and a curl to Graph is the connector without the connector.
# A command word followed by its arguments: "rm/mv" inside a commit message is prose, not a
# delete (the hook blocked its own commit, 05/10/2026). A heredoc that quotes a delete still
# trips it: write such text with Edit/Write, not through Bash.
# The verb may also end a pipeline ("... | Remove-Item"), and .NET calls delete without a verb.
SHELL_DEL = re.compile(r"(^|[\s;&|({])(rm|rmdir|del|erase|rd|mv|move|mi|Remove-Item|Move-Item|ri|rni|ren|Rename-Item|git\s+clean)(?=\s+\S|\s*($|[;|)}]))"
                       r"|(\[(System\.)?IO\.(File|Directory)\]::(Delete|Move|Replace))"
                       # retro 18/10/2026 (STATUS 112 b): deletes and emptying without rm
                       r"|(^|[\s;&|({])(find\b[^;&|\n]*\s-delete\b|truncate\s|shred\s|unlink\s|cp\b[^;&|\n]*/dev/null\b"
                       r"|rsync\b[^;&|\n]*--(delete|remove-source-files)\b|dd\b[^;&|\n]*\bof=)"
                       # an overwriting redirect whose target is in the synced folder (": > x", "cat /dev/null > x")
                       r"|((?<![>\d&])>(?![>&])\s*[\"']?[^\s;&|]*(OneDrive|\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4|\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea))", re.I)
SHELLS = ("Bash", "PowerShell")
# An MCP server with an id instead of a name (mcp__x__deleteMessage) is treated as 365 when the tool is about
# messages; the known other servers in this repo are not (claude-code-remote has send_message).
OTHER_MCP = re.compile(r"^mcp__(github|supabase|claude-code-remote|claude_docs|cloudflare|perplexity)", re.I)
# Messages between the threads of the Claude Code project itself (Michael, 28/12/2026): "message" in the name made
# them look like mail and each one asked. Full names only: any other tool of that server, or the same tool under
# another server name, is still checked.
# message_coordinator (28/12/2026): its schema has no recipient at all (text, message ids, update type), so it can
# only reach the project's own coordinator.
# edit_message (29/12/2026, Michael: yes): only message_id and text, no recipient; it edits only Claude's own message in
# the project, and post-check.py reads the new text as it reads a new message.
PROJECT_INTERNAL = {"mcp__hearthbot__post_message", "mcp__hearthbot__message_thread", "mcp__hearthbot__message_coordinator",
                    "mcp__hearthbot__edit_message"}
MAILISH = re.compile(r"message|mail|inbox|folder|file|item|drive", re.I)
ONEDRIVE_PATH = re.compile(r"OneDrive|\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4|\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea|tapugancoil-my\.sharepoint", re.I)
# curl, and PowerShell's Invoke-RestMethod / Invoke-WebRequest (-Method Post, -Body).
_GW = r"(-X\s*(POST|DELETE|PATCH|PUT)|--request\s*(POST|DELETE|PATCH|PUT)|-d\s|--data|-Method\s+['\"]?(POST|DELETE|PATCH|PUT)|-Body\b)"
GRAPH_WRITE = re.compile(r"graph\.microsoft\.com.*?(" + _GW + r"|sendMail)|" + _GW + r".*?graph\.microsoft\.com", re.I | re.S)
# m365-guard (4): the skill upload folder. A source must be inside it, a destination inside or the folder itself.
UPLOAD_DIR = r"\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4[\\/]+\u05e1\u05e7\u05d9\u05dc\u05d9\u05dd \u05dc\u05d4\u05e2\u05dc\u05d0\u05d4"
IN_UPLOAD = re.compile(UPLOAD_DIR + r"[\\/]+[^\\/]")
AT_UPLOAD = re.compile(UPLOAD_DIR + r"([\\/]|$)")
SHELL_MOVE = re.compile(r"^(mv|move|mi|Move-Item)$", re.I)
UPLOAD_LOG = "\u05d9\u05d5\u05de\u05df.txt"  # "יומן.txt": lines are only added at its end
# On a segment that names the log: anything but an append ("Add-Content", ">>", "Out-File -Append").
LOG_OVERWRITE = re.compile(r"(^|[\s;&|({])(Set-Content|sc|Clear-Content|clc)\b|(?<![>\d&])>(?![>&])|\bOut-File\b(?!.*-Append)", re.I)
SEGMENTS = re.compile(r"\|\||&&|[;|\n]")
STATEMENTS = re.compile(r"\|\||&&|[;\n]")
PEOPLE_WRITE = re.compile(r"(teams|chat|channel|calendar|event|meeting)", re.I)
WRITE = re.compile(r"create|update|write|upload|put|post|patch|copy|draft|edit|set|add|append|replace", re.I)
FILEISH = re.compile(r"file|folder|drive|sharepoint|onedrive|upload|item", re.I)


def ledger():
    """Entries {"id", "t"}: the draft id and the transcript of the session that created it. A bare id (the shape
    before 07/11/2026) is not proof any more and is dropped."""
    try:
        with open(LEDGER, encoding="utf-8") as f:
            v = json.load(f)
        return [x for x in v if isinstance(x, dict) and isinstance(x.get("id"), str)] if isinstance(v, list) else []
    except (OSError, ValueError):
        return []


def remember(draft_id, transcript):
    rows = [x for x in ledger() if x["id"] != draft_id]
    rows.append({"id": draft_id, "t": str(transcript or "")})
    os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
    with open(LEDGER, "w", encoding="utf-8") as f:
        json.dump(rows[-200:], f)


def after_create(name, resp, transcript=""):
    """PostToolUse on a draft Claude just created: keep its id, so only it can be deleted."""
    if name.split("__")[-1] != "outlook_create_draft":
        return
    for t in strings(resp, []):
        m = DRAFT_ID.match(t)
        if m:
            remember(m.group(1), transcript)
            return


TRANSCRIPTS = os.environ.get("GUARD365_TRANSCRIPTS") or os.path.join(os.path.expanduser("~"), ".claude", "projects")


def under_transcripts(path):
    root = os.path.realpath(TRANSCRIPTS)
    real = os.path.realpath(str(path))
    return real.startswith(root + os.sep)


def in_transcript(draft_id, path):
    """Second proof (retro 01/11/2026 (e), 07/11/2026, Michael in the questionnaire: "בצע: רעיונות הרטרו"): the ledger
    is closed to Write/Edit and to shell lines that name it, but a name built in Python ("drafts-" + "made") got past
    that. So a delete also needs the session transcript Claude Code itself writes: a tool_use of outlook_create_draft
    whose own tool_result answers "Draft created ... id: <this id>". A hand-written ledger line has no such pair."""
    # Only a transcript Claude Code itself keeps (security review 07/11/2026: a JSONL written anywhere else could carry a
    # forged create_draft pair). Write/Edit into that folder are denied in decide().
    if not path or not path.endswith(".jsonl") or not under_transcripts(path) or not os.path.isfile(path):
        return False
    # A draft made by a subagent is in <session>/subagents/*.jsonl next to the main transcript (07/11/2026).
    side = os.path.join(path[:-len(".jsonl")], "subagents")
    files = [path] + ([os.path.join(side, x) for x in sorted(os.listdir(side)) if x.endswith(".jsonl")] if os.path.isdir(side) else [])
    for one in files:
        if _pair_in(draft_id, one):
            return True
    return False


def _pair_in(draft_id, path):
    made, results = set(), []
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                msg = row.get("message") if isinstance(row, dict) else None
                content = msg.get("content") if isinstance(msg, dict) else None
                if not isinstance(content, list):
                    continue
                for c in content:
                    if not isinstance(c, dict):
                        continue
                    if c.get("type") == "tool_use" and str(c.get("name", "")).split("__")[-1] == "outlook_create_draft":
                        made.add(c.get("id"))
                    elif c.get("type") == "tool_result" and row.get("type") == "user":
                        results.append((c.get("tool_use_id"), c.get("content")))
    except OSError:
        return False
    for tid, body in results:
        if tid in made:
            for t in strings(body, []):
                m = DRAFT_ID.match(t)
                if m and m.group(1) == draft_id:
                    return True
    return False


def out(decision, reason):
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": decision,
        "permissionDecisionReason": "guard-365: " + reason}}))


def _base(p):
    return re.split(r"[\\/]+", p.rstrip("\\/"))[-1]


def upload_move_ok(args):
    """A move that stays inside the upload folder and keeps the file name (m365-guard (4))."""
    toks = [t.strip("\"'") for t in re.findall(r'"[^"]*"|\'[^\']*\'|\S+', args)]
    srcs, dst, pos, i = [], None, [], 0
    while i < len(toks):
        t = toks[i].lower()
        if t in ("-destination", "-dest"):
            dst = toks[i + 1] if i + 1 < len(toks) else None; i += 2; continue
        if t in ("-path", "-literalpath", "-lp"):
            if i + 1 < len(toks): srcs.append(toks[i + 1])
            i += 2; continue
        if t.startswith("-"):
            if t in ("-force", "-f", "--force"):
                return False  # overwrites a file that is already there
            i += 1; continue
        pos.append(toks[i]); i += 1
    if dst is None and pos:
        dst = pos.pop()
    srcs += pos
    if not srcs or not dst or any(".." in p for p in srcs + [dst]):
        return False
    if not AT_UPLOAD.search(dst) or not all(IN_UPLOAD.search(p) for p in srcs):
        return False  # literal paths only: a variable could point anywhere
    if re.search(r"[\\/]$", dst):
        return True
    b = _base(dst)
    # Same name = a move; a name with no dot = a subfolder; anything else = a rename.
    return all(_base(p) == b for p in srcs) or "." not in b


# Where the command stands inside the synced folder (cd there, or a variable that holds it), every
# later delete counts; otherwise only a delete whose own segment names the folder (17/10/2026: a
# Python "del L[i]" and a "git mv" of a repo file were denied because a heredoc line elsewhere in
# the same command mentioned OneDrive).
ENTERS = re.compile(r"^\s*(cd|pushd|Set-Location|sl|chdir)\b|^\s*(export\s+|\$)?[A-Za-z_][A-Za-z0-9_]*\s*=", re.I)
# The body of a heredoc fed to python3 / node / cat is that program's text, not shell: its "x = '_onedrive'"
# is not a cd into the folder and its "rm" line is not a delete (17/10/2026, STATUS: python3 - <<'EOF'
# that edited backup-od.js was denied twice). A body fed to a shell (bash, sh, pwsh, eval) still counts.
HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")
SHELL_EXE = re.compile(r"^\s*(\S*/)?(bash|sh|zsh|dash|ksh|pwsh|powershell|source|eval|\.)(\s|$)", re.I)


def drop_heredocs(cmd):
    out, lines, i = [], cmd.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        out.append(line)
        i += 1
        m = HEREDOC.search(line)
        if not m:
            continue
        stmt = STATEMENTS.split(line[:m.start()])[-1]
        stmt = stmt.split("|")[-1]  # "cat <<EOF | bash": the last program reads it
        if SHELL_EXE.search(stmt) or SHELL_EXE.search(line[m.end():].split("|")[-1]):
            continue
        while i < len(lines) and lines[i].lstrip("\t") != m.group(2):
            i += 1
        i += 1  # the closing line
    return "\n".join(out)


def shell_onedrive(cmd):
    """Why a shell command that names the synced OneDrive folder is denied, or None."""
    cmd = drop_heredocs(cmd)
    stmts = STATEMENTS.split(cmd)  # a pipeline is one statement: "Get-ChildItem <OneDrive> | Remove-Item"
    inside = any(ENTERS.search(x) and ONEDRIVE_PATH.search(x) for x in stmts)
    segs = [seg for st in stmts if inside or ONEDRIVE_PATH.search(st) for seg in SEGMENTS.split(st)]
    for seg in segs:
        if UPLOAD_LOG in seg and LOG_OVERWRITE.search(seg):
            return ("a shell write that overwrites or empties '%s'. m365-guard (4), Michael 07/10/2026: lines are only "
                    "added at its end (Add-Content, >>, Out-File -Append)." % UPLOAD_LOG)
        m = SHELL_DEL.search(seg)
        if not m:
            continue
        verb = m.group(2) or ""
        if SHELL_MOVE.match(verb) and upload_move_ok(seg[m.end(2):]):
            continue
        return ("a shell delete, move or rename inside the synced OneDrive folder. It reaches the cloud "
                "through sync. Michael (05/10/2026): never delete in 365; a file to remove goes to a 'למחיקה' folder, by him. "
                "The one exception (m365-guard (4), 07/10/2026): a move between 'סקילים להעלאה' and its subfolders, "
                "with literal paths, the file name kept and no -Force.")
    return None

# The routine-db ops that write the calendar or OneDrive, or mail somebody (functions/api/routine-db.js). A new op
# of the Claude Log (LOG_OPS) must be sorted here or in DB_ONLY of guard-365-test.py, or that test fails.
SERVER_365 = set("""
mail_request mail_probe cal_move cal_invite
od_put_pdf od_put_video od_pdf od_pull od_mkdir od_move od_archive od_expire od_swap od_trash od_dedupe iso_up
ctr_refile ctr_batch deck_run hazard_rcpt form_probe ocr_txt ocr_cross
sign_now ind_refile talk_close talk_file0801 ctr_extend ctr_req_report ctr_probe
works_try_mail works_mail_now works_approve_mail works_permit
""".split())
# Not stopped (29/12/2026, Michael: a draft that is made and not sent needs no approval, and the old one it replaced goes):
# these only make a draft in his Outlook, or move to Deleted Items a draft this server made (draftTrashCheck). He sends.
SERVER_DRAFTS = {"mail_draft", "mail_forward", "mail_bundle", "draft_trash"}
# Filing known documents and reading scans do not ask (30/12/2026, Michael, after the question "also scan reading?": yes;
# DECISIONS 30/12/2026, replaces that part of 29/12). Only the exact shape filing_call reads: one server call, its whole body
# in sight. Anything else (a loop, two calls, a variable, a file written in the same command) asks as before.
# The hook cannot tell whether a document is a familiar one: that judgement is the session's.
# od_put_pdf / od_mkdir (his card the same day): a new file or folder inside the safety folder only (never dest=desktop);
# the server never replaces a name and refuses the flow folders.
FILING = {"mail_request", "od_move", "od_expire", "od_archive", "ocr_txt", "od_put_pdf", "od_mkdir"}
INBOX = "_\u05e0\u05db\u05e0\u05e1 \u05de\u05d4\u05de\u05d9\u05d9\u05dc"  # OD_INBOX of routine-db.js
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILING_CMD = re.compile(
    r"\A[ \t]*(?:cd[ \t]+(?P<cd>[\w./~][\w./~-]*)[ \t]*&&[ \t]*)?bash[ \t]+(?P<sh>[\w./~-]*routine-db\.sh)[ \t]+"
    r"(?P<arg>@[\w./-]+\.json|'[^']*')(?:[ \t]+2>&1)?"
    r"(?:[ \t]*\|[ \t]*(?:cut[ \t]+-c[ \t]?[\d-]+|(?:head|tail)(?:[ \t]+-[cn]?[ \t]?\d+)?))*[ \t\n]*\Z")


def plain_path(*paths):
    """No hidden direction marks and no dot at a segment's end: such a name could pass for a flow folder (review 30/12/2026)."""
    return all(not x.endswith(".") and not any(unicodedata.category(c) == "Cf" for c in x) for p in paths for x in p.split("/"))


def filing_body(d):
    """True for a body that only files: from the mail inbox folder into the safety folder, an old version aside, or a scan read."""
    if not isinstance(d, dict) or not isinstance(d.get("op"), str) or d["op"] not in FILING:
        return False
    op = d["op"]
    text = lambda k: isinstance(d.get(k), str) and bool(d[k].strip())
    if op == "mail_request":
        return text("message_id")
    if op == "od_put_pdf":
        return "dest" not in d and text("dir") and text("name") and text("b64") and plain_path(d["dir"], d["name"])
    if op == "od_mkdir":
        return text("parent") and text("name") and plain_path(d["parent"], d["name"])
    if op == "ocr_txt":
        return isinstance(d.get("paths"), list)
    if op in ("od_expire", "od_archive"):
        return text("path") and text("replaced_by")
    # od_move: only out of the inbox, never back into it: "not filed" inside it is emptied after 30 days, and a move
    # between two folders that already exist (from_dir) is not the filing of a new document.
    return ("from_dir" not in d and text("from") and "/" not in d["from"] and text("name") and text("to_dir")
            and INBOX not in [x.strip() for x in d["to_dir"].split("/")])


def filing_call(cmd, cwd=""):
    m = FILING_CMD.match(cmd)
    if not m:
        return False
    base = os.path.join(cwd or os.getcwd(), os.path.expanduser(m.group("cd") or "."))
    script = os.path.realpath(os.path.join(base, os.path.expanduser(m.group("sh"))))
    if script not in {os.path.realpath(os.path.join(REPO, d, "routine-db.sh")) for d in ("tools", "project-files")}:
        return False  # another script of the same name
    arg = m.group("arg")
    body = read_text(arg[1:], base) if arg.startswith("@") else arg[1:-1]
    try:
        return filing_body(json.loads(body or ""))
    except (ValueError, RecursionError):
        return False


# Repo scripts that send such an op themselves
SERVER_365_TOOLS = ("deck-video-run.py", "ocr-second.py", "runops.py", "runops2.py")
OP_KEY = re.compile(r"""(?<![\w-])\\{0,3}["']?op\\{0,3}["']?\s{0,9}:\s{0,9}\\{0,3}["']?([^\s"'\\,}]*)""")
RDB = re.compile(r"routine-db\.sh|/api/routine-db\b", re.I)
# A command that only reads or prints; "$(" or a backtick inside it can still run something.
ONLY_READS = {"grep", "egrep", "fgrep", "rg", "find", "cat", "head", "tail", "less", "sed", "awk", "ls", "wc", "diff", "stat", "file",
              "git", "gh", "echo", "printf", "chmod", "test", "[", "[[", "cp", "touch", "md5sum", "sha1sum", "sha256sum", "shellcheck", "bat", "sort",
              "cut", "nl", "cmp", "uniq", "tr", "basename", "dirname", "realpath", "readlink", "xxd", "od", "tac"}
LEAD = re.compile(r"^\s*(?:(?:do|then|else|elif|if|while|until|time|nohup|env|command|exec|sudo|!|\{|\(|timeout(?:\s+-\S+(?:\s+\d\S*)?)*\s+\d\S*|[A-Za-z_]\w*=(?:\"[^\"]*\"|'[^']*'|[^\s\"']*))\s+|\()*")
ASSIGN = re.compile(r"^\s*(?:export\s+|local\s+)?([A-Za-z_]\w*)=(.*)$", re.S)
SCRIPT_RUNNER = re.compile(r"^(?:\S*/)?(python[\d.]*|node|bash|sh|zsh|source|\.)$", re.I)
CALLS = re.compile(r"subprocess|os\.system|popen|child_process|exec|spawn|urllib|requests|http\.client|fetch|curl", re.I)
PY_CALLS = {"subprocess", "system", "popen", "urllib", "requests", "httpx", "http", "aiohttp", "urlopen", "create_subprocess_exec",
            "create_subprocess_shell"}
BODY_MAX = 40 * 1024 * 1024


def unescape(t):
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), t)


def ops_in(text):
    """(write ops named in a text, True when it names an op at all, True when an op is not a plain word, e.g. "$OP")"""
    vals = OP_KEY.findall(unescape(text))
    return ({v for v in vals if v in SERVER_365}, bool(vals), any(not re.fullmatch(r"\w+", v) for v in vals))


def draft_hides(text, calls, named=None):
    """A draft op is named, and there are more calls to the server than ops: one of the calls sends a body that was not
    read. The draft passes, so it must not answer for that call (security review 29/12/2026)."""
    vals = OP_KEY.findall(unescape(text))
    return any(d in text for d in SERVER_DRAFTS) and calls > (len(vals) if named is None else named)


def read_text(path, cwd):
    p = os.path.join(cwd or os.getcwd(), os.path.expanduser(path.strip("\"'")))
    try:
        if not os.path.isfile(p):  # a pipe or a device would hang the hook
            return None
        with open(p, encoding="utf-8", errors="replace") as f:
            return f.read(BODY_MAX)
    except (OSError, ValueError):
        return None


def body_ops(text):
    """The op of a request body kept in a file: the real field when it is JSON, so a note that quotes an op does not count."""
    try:
        d = json.loads(text)
        if isinstance(d, dict):
            op = str(d.get("op") or "")
            return ({op} & SERVER_365, bool(op), False)
    except (ValueError, RecursionError):
        pass
    return ops_in(text)


def drop_comments(cmd):
    """Shell comments out: an apostrophe in "# don't" would open a quote and hide what comes after it."""
    out, i, n, q = [], 0, len(cmd), ""
    while i < n:
        c = cmd[i]
        if c == "\\" and q != "'" and i + 1 < n:
            out.append(cmd[i:i + 2]); i += 2; continue
        if c in "\"'" and (not q or q == c):
            q = "" if q else c
        elif c == "#" and not q and (i == 0 or cmd[i - 1] in " \t\n;&|("):
            while i < n and cmd[i] != "\n": i += 1
            continue
        out.append(c); i += 1
    return "".join(out)


def split_shell(cmd):
    """Statements, each a list of pipeline parts. Quotes are kept whole: a commit message or a JSON body is not cut."""
    out, parts, cur, q, i, n = [], [], [], "", 0, len(cmd)
    def part():
        parts.append("".join(cur)); cur.clear()
    def stmt():
        part()
        if any(x.strip() for x in parts):
            out.append(list(parts))
        parts.clear()
    while i < n:
        c = cmd[i]
        if c == "\\" and q != "'" and i + 1 < n:
            cur.append(cmd[i:i + 2]); i += 2; continue
        if q:
            cur.append(c)
            if c == q:
                q = ""
        elif c in "\"'":
            q = c; cur.append(c)
        elif c in ";\n" or cmd[i:i + 2] in ("&&", "||") or (c == "&" and cmd[i - 1:i] not in (">", "<") and cmd[i + 1:i + 2] != ">"):
            stmt()
            i += 2 if cmd[i:i + 2] in ("&&", "||") else 1
            continue
        elif c == "|":
            part()
        else:
            cur.append(c)
        i += 1
    stmt()
    return out


def pull_subshells(cmd):
    """(the command with every $( ) and backtick pair taken out, the commands that were inside them)"""
    out, inner, i, n, q = [], [], 0, len(cmd), ""
    while i < n:
        c = cmd[i]
        if c == "\\" and q != "'" and i + 1 < n:
            out.append(cmd[i:i + 2]); i += 2; continue
        if c in "\"'" and (not q or q == c):
            q = "" if q else c
        end = -1
        if q != "'" and cmd[i:i + 2] == "$(":
            depth, j, q2 = 1, i + 2, ""
            while j < n and depth:
                d = cmd[j]
                if d == "\\" and q2 != "'": j += 1
                elif q2: q2 = "" if d == q2 else q2
                elif d in "\"'": q2 = d
                elif d == "(": depth += 1
                elif d == ")": depth -= 1
                j += 1
            inner.append(cmd[i + 2:j - 1 if not depth else j]); end = j
        elif q != "'" and c == "`" and cmd.find("`", i + 1) > 0:
            end = cmd.find("`", i + 1) + 1
            inner.append(cmd[i + 1:end - 1])
        if end > 0:
            out.append("$_"); i = end; continue
        out.append(c); i += 1
    return "".join(out), inner


def heredocs(cmd):
    """[(the line that opens it, its body)]"""
    found, lines, i = [], cmd.split("\n"), 0
    while i < len(lines):
        m = HEREDOC.search(lines[i])
        i += 1
        if not m:
            continue
        a = i
        while i < len(lines) and lines[i].lstrip("\t") != m.group(2):
            i += 1
        found.append((lines[a - 1], "\n".join(lines[a:i])))
        i += 1
    return found


def words(part):
    out, cur, q, i, n = [], [], "", 0, len(part)  # one pass: a regular expression was quadratic on a long line of \\"
    while i < n:
        c = part[i]
        if c == "\\" and q != "'" and i + 1 < n:
            cur.append(part[i:i + 2]); i += 2; continue
        if q:
            cur.append(c)
            if c == q: q = ""
        elif c in "\"'":
            q = c; cur.append(c)
        elif c.isspace():
            if cur: out.append("".join(cur)); cur = []
        else:
            cur.append(c)
        i += 1
    if cur: out.append("".join(cur))
    return [t.strip("\"'") for t in out]


def program_ops(text):
    """The write ops a program sends. Python is read as code, so a script that only writes such text into a file (a test
    of this hook, a document) does not count; another language, or a text that is not Python, is read by words."""
    if not RDB.search(text):
        return set()
    quoted = lambda t: {v for v in re.findall(r"[\"'](\w+)[\"']", t) if v in SERVER_365}
    try:
        import ast
        tree = ast.parse(text)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        if not CALLS.search(text):
            return set()
        return quoted(text) | ops_in(text)[0] or (set() if ops_in(text)[1] and not draft_hides(text, len(RDB.findall(text))) else {"?"})
    names, consts = set(), []
    for x in ast.walk(tree):
        if isinstance(x, ast.Name): names.add(x.id)
        elif isinstance(x, ast.Attribute): names.add(x.attr)
        elif isinstance(x, (ast.Import, ast.ImportFrom)):
            names |= {str(a.name).split(".")[0] for a in x.names} | {str(getattr(x, "module", "") or "").split(".")[0]}
        elif isinstance(x, ast.Constant) and isinstance(x.value, str): consts.append(x.value)
    if not names & PY_CALLS or not any(RDB.search(c) and len(c) < 300 and "\n" not in c for c in consts):
        return set()
    found = {c for c in consts if c in SERVER_365}
    for c in consts:
        if len(c) < 5000 and "\n" not in c.strip():
            found |= ops_in(c)[0]
    if found:
        return found
    # it calls the server and the op is nowhere in it: the body comes from a file or an argument
    named = consts.count("op") + sum(len(OP_KEY.findall(c)) for c in consts) + sum(isinstance(k, ast.keyword) and k.arg == "op" for k in ast.walk(tree))
    return set() if named and not draft_hides(text, sum(bool(RDB.search(c)) for c in consts), named) else {"?"}


# routine-db.sh "$(cat FILE)": the body is one file that is already on the disk, so it is read like @FILE (29/12/2026: a mail
# draft kept in a file asked Michael each time, against his rule that a draft does not ask). Marked before the $( ) are taken out.
CAT_BODY = re.compile(r"""(routine-db\.sh["']?[ \t]+)"\$\([ \t]*(?:cat[ \t]+|<[ \t]*)"?([\w./~${][\w./~${}-]*)"?[ \t]*\)"(?=[ \t]*(?:$|[\n;|&)]|\d?>))""")
CAT_MARK = re.compile("\x01([^\x01]*)\x01")
# Commands that cannot change a file unless a redirect says so. Anything else that runs first may have rewritten the body.
QUIET = {"cat", "head", "tail", "grep", "ls", "wc", "echo", "printf", "cut", "sleep", "date", "cd", "mkdir", "true", "set", "do", "done", "for", "test", "["}
SAFE_REDIRECT = re.compile(r"\d?>>?\s*/dev/null|\d?>&\d")
REPEATS = re.compile(r"(^|[\s;&|({])(for|while|until|function|trap|eval|alias)\s|\(\)\s*\{|(?<![&>])&(?![&>\d])")


# Shell text that this file may read differently from bash (second security review 29/12/2026): a heredoc, a backslash, $' ',
# another HOME, a group or a subshell. One of these before the call = the body is not certain, and the old path answers.
HARD = re.compile(r"<<|\\|\$'|`|\bHOME=|\x01")


def plain(cmd):
    """True when what stands up to the last "$(cat FILE)" call (all of it, with a loop or the background) is simple shell."""
    ends = [m.end() for m in CAT_BODY.finditer(cmd)]
    text = cmd if REPEATS.search(cmd) else cmd[:ends[-1]] if ends else ""
    bare = re.sub(r"'[^']*'|\"[^\"]*\"", "", CAT_BODY.sub("", text))
    return bool(text) and not HARD.search(text) and not re.search(r"[(){}]", re.sub(r"\$\{\w+\}", "", bare))


def direct(w):
    return bool(RDB.search(w[0]) or (w[0] == "bash" and RDB.search(" ".join(w[1:2]))))


def quiet(part):
    w = words(part[LEAD.match(part).end():])
    known = not w or (w[0] in QUIET and not (w[0] == "printf" and "-v" in " ".join(w[1:2]))) or direct(w)
    return bool(known) and ">" not in SAFE_REDIRECT.sub("", part)


def cat_ops(path, stmts, at, nth, shell, variables, cwd):
    """The write ops of a body that comes from "$(cat FILE)", or None when it is not certain what is in it: the file is not
    there, it is not a JSON object with an op, or something that runs before the call could have changed it."""
    again = bool(REPEATS.search(shell))  # a loop or the background: what is written later may still run before a call
    for i, st in enumerate(stmts if again else stmts[:at + 1]):
        for j, part in enumerate(st):
            if i == at and j == nth and not again:
                break  # the body is read before the rest of this line runs
            if "$_" in part or not quiet(part):
                return None
    if not path.startswith("/"):  # relative: only when the folder is certain, "cd X" as the first command or none
        cds = [(i, len(x)) for i, x in enumerate(stmts) for p in x if re.search(r"(^|[\s({])cd(\s|$)", p)]
        if any(len(words(stmts[0][0])) != 2 or ".." in stmts[0][0] for _ in cds) or again or "(" in shell or "||" in shell or cds not in ([], [(0, 1)]) or (cds and not stmts[0][0].lstrip().startswith("cd")):
            return None
    paths = [path]
    for v in set(re.findall(r"\$\{?(\w+)", path)):
        sets = re.findall(r"(?<!\w)%s\+?=|\bfor\s+%s\s+in\b" % (v, v), shell)
        vals = variables.get(v, "").strip().strip("\"'").split()
        if len(sets) != 1 or not vals or not all(re.fullmatch(r"[\w./-]+", x) for x in vals) or (len(vals) > 1 and "for" not in sets[0]):
            return None
        paths = [re.sub(r"\$(?:\{%s\}|%s(?!\w))" % (v, v), lambda m: x, p) for p in paths for x in vals]
        if len(paths) > 50:
            return None
    found, later = set(), shell[shell.rfind("\x01") + 1:]
    for p in paths:
        if os.path.basename(p) in later:  # "CALL | cp other.json FILE": both sides of a pipe start together
            return None
        try:
            d = json.loads(read_text(p, cwd) or "")
        except (ValueError, RecursionError):
            return None
        op = d.get("op") if isinstance(d, dict) else None
        if not isinstance(op, str) or not re.fullmatch(r"\w+", op):
            return None
        found |= {op} & SERVER_365
    return found


def server_write(cmd, cwd="", depth=0, docs=None):
    """The routine-db ops that write to Microsoft 365 in a shell command, "?" when the op cannot be read, or None."""
    found, unclear = set(), False
    simple = depth == 0 and plain(cmd)
    cmd = cmd.replace("\\\n", " ")
    docs = (docs or []) + heredocs(cmd)  # a heredoc inside $( ) belongs to the program in there
    whole = ops_in(cmd)
    shell = drop_comments(drop_heredocs(cmd)).replace("\x01", " ")
    if simple and len(CAT_BODY.findall(shell)) <= 50:  # inside $( ), bash -c or a script, what ran before is not seen
        shell = CAT_BODY.sub(lambda m: m.group(1) + "\x01" + m.group(2) + "\x01", shell)
    shell, inner = pull_subshells(shell)
    inner = [CAT_MARK.sub(r'"$(cat \1)"', x) for x in inner]
    variables = {}  # name -> its text, as written in this command
    runs = [x for st in split_shell(shell) for x in st if RDB.search(x) and (words(x[LEAD.match(x).end():]) or ["grep"])[0] not in ONLY_READS]
    hides = draft_hides(cmd, len(runs) + sum(len(RDB.findall(x)) for x in inner))
    if depth < 3:
        for x in inner:
            got = server_write(x, cwd, depth + 1, docs) or []
            # the body of such a call may stand in the command around it
            found |= ({o for o in got if o != "?"} | whole[0]) if got else set()
            unclear = unclear or (got == ["?"] and (whole[2] or not whole[1] or hides))
    stmts = split_shell(shell)
    for at, st in enumerate(stmts):
        line = CAT_MARK.sub('"$_"', "|".join(st))
        for nth, part in enumerate(st):
            cat = CAT_MARK.search(part)
            if cat:
                w = words(part[LEAD.match(part).end():])
                got = cat_ops(cat.group(1), stmts, at, nth, shell, variables, cwd) if w and direct(w) else None
                if got is not None:
                    found |= got; continue
                part = CAT_MARK.sub('"$_"', part)  # not certain: an unread $( ), as before
            lead = LEAD.match(part).end()
            m, w = ASSIGN.match(part), words(part[lead:])
            if m and (not w or ASSIGN.match(part[lead:])):
                variables[m.group(1)] = m.group(2); continue
            if not w:
                continue
            if w[0] == "cd" and len(w) > 1:
                cwd = os.path.join(cwd or os.getcwd(), os.path.expanduser(w[1])); continue
            used = [variables[v] for v in re.findall(r"\$\{?([A-Za-z_]\w*)", part) if v in variables]
            loop = re.match(r"\s*for\s+(\w+)\s+in\s+(.*)$", part, re.S)
            if loop:
                variables[loop.group(1)] = loop.group(2); continue
            expand = lambda t: re.sub(r"\$\{?([A-Za-z_]\w*)\}?", lambda m: variables.get(m.group(1), m.group(0)).strip("\"'") if len(variables.get(m.group(1), "")) < 300 else m.group(0), t)
            w = words(expand(part[lead:])) or w
            runner = SCRIPT_RUNNER.match(w[0])
            shell_runner = bool(runner and SHELL_EXE.match(w[0] + " "))
            code = next((w[i + 1] for i in range(1, len(w) - 1) if w[i] in ("-c", "-e", "-lc", "--eval")), None) if runner else None
            if code is not None:  # a program inside the line
                if not shell_runner:
                    found |= program_ops(code) | (whole[0] if RDB.search(code) and CALLS.search(code) else set())
                elif depth < 3:
                    got = server_write(code, cwd, depth + 1) or []
                    found |= set(got) - {"?"}
                    unclear = unclear or got == ["?"]
                continue
            # 1. the script or the address, run here
            if RDB.search(expand(part)) or any(RDB.search(v) for v in used):
                if w[0] in ONLY_READS or (runner and len(w) > 1 and w[1] == "-n") or w[1:3] == ["-m", "py_compile"]:
                    continue
                if w[0] == "curl" and not re.search(r"\s(-\w*[dXFT]|--data\S*|--json|--request|--form|--upload-file|--config|-K)", part):
                    continue  # a GET
                files = re.findall(r"@([^\s\"']+)", part) + re.findall(r"(?<!<)<\s*[\"']?([^\s<(\"']+)", part)
                for x in st:
                    y = words(x)
                    files += y[1:] if y and y[0] == "cat" else []
                raw = [x[1:-1] for x in re.findall(r"'\{[^']*\}'", line)]  # a literal body: its real op, not one quoted in a note
                got = ([body_ops(x) for x in raw] if raw and not used else [ops_in(line)]) + [ops_in(v) for v in used]
                got += [body_ops(t) for t in (read_text(f, cwd) for f in files) if t is not None]
                # the body, or its file, is written elsewhere in this command
                again = any(cmd.count(os.path.basename(f)) > 1 for f in files)
                here = (docs and re.search(r"\s-(\s|$)|/dev/stdin|<<", part)) or used or again or re.search(r"\$(_|[1-9@*])", part)
                if again:
                    for x in re.findall(r"\b(?:cp|mv)\s+(?:-\w+\s+)*([^\s;&|]+)", shell):
                        t = read_text(x, cwd)
                        got.append(body_ops(t) if t else (set(), False, False))
                if again:  # sed 's/select/mail_draft/' f.json, or a program that writes the file
                    found |= set(re.findall(r"\w+", cmd)) & SERVER_365
                if here and hides and not any(x[1] for x in got):
                    unclear = True
                if here:
                    got.append(whole)
                for x in got:
                    found |= x[0]
                unclear = unclear or any(x[2] for x in got) or not any(x[1] for x in got)
                continue
            # 2. a program: from a heredoc, or a script file (also one written in this command)
            if w[1:3] == ["-m", "py_compile"]:
                continue
            path = w[0] if re.search(r"/[^/]*\.(py|sh|js|mjs|cjs)$", w[0]) else ""
            if runner:
                path = next((t for t in w[1:] if re.search(r"\.(py|sh|js|mjs|cjs)$", t)), "")
                if not path and not shell_runner:
                    found |= {o for head, body in docs if part.strip()[:60] in head for o in program_ops(body)}
            if not path or "tests/harness/" in path:
                continue
            base = os.path.basename(path)
            if base in SERVER_365_TOOLS:
                found.add(base); continue
            made = [body for head, body in docs if re.search(r"(?:>|\btee\s+(?:-a\s+)?)\s*[\"']?\S*" + re.escape(base), expand(head))]
            text = made[-1] if made else read_text(path, cwd)
            if not text or len(text) > 400000 or not RDB.search(text):
                continue
            if base.endswith(".sh"):  # only what it names, or gets here: claim.sh and the like build their body in a variable
                found |= (set(server_write(text, cwd, depth + 1) or []) - {"?"} if depth < 2 else set()) | ops_in(part)[0]
            else:  # the repo's own scripts are known by name (SERVER_365_TOOLS), so an unread op there is not a question
                own = not made and re.search(r"(^|/)(tools|\.github/scripts|\.claude/hooks)/", path)
                found |= program_ops(text) - ({"?"} if own else set())
    unclear = unclear or "?" in found
    return sorted(found - {"?"}) or (["?"] if unclear else None)


def ask_server(ops):
    what = "\u05e4\u05e2\u05d5\u05dc\u05d4 \u05e9\u05dc\u05d0 \u05d6\u05d5\u05d4\u05ea\u05d4" if ops == ["?"] else ", ".join(ops)
    return ("ask", "כתיבה ל-OneDrive או ליומן, או שליחת מייל, דרך השרת (%s). מחכה לאישור של מיכאל (החלטה מ-29/12/2026)." % what)


def strings(v, acc):
    if isinstance(v, dict):
        for x in v.values(): strings(x, acc)
    elif isinstance(v, list):
        for x in v: strings(x, acc)
    elif isinstance(v, str):
        acc.append(v)
    return acc


def decide(name, ti, cwd=""):
    if name in FILE_TOOLS:
        target = " ".join(str(ti.get(k, "")) for k in ("file_path", "path", "notebook_path"))
        # only the .jsonl transcripts: the same folder holds Claude's memory files, which stay writable
        if any(under_transcripts(str(ti.get(k))) and str(ti.get(k)).lower().endswith(".jsonl")
               for k in ("file_path", "path", "notebook_path") if ti.get(k)):
            return ("deny", "Claude Code's own session transcripts are proof for the drafts ledger (07/11/2026); "
                    "they are written only by Claude Code.")
        if LEDGER_NAME in target:
            return ("deny", "the ledger of drafts Claude made is written only by the hook itself (a delete is allowed for "
                    "an id in it, so a hand-written id would be a way around Michael's rule 05/10/2026).")
        return None
    if name in SHELLS:
        cmd = str(ti.get("command", ""))
        if LEDGER_NAME in cmd or re.search(r"drafts-?made", cmd):
            return ("deny", "the ledger of drafts Claude made is written only by the hook itself (see Michael 05/10/2026 and 30/10/2026).")
        if re.search(r"\.claude[/\\]+projects", cmd) or (os.environ.get("GUARD365_TRANSCRIPTS") and os.environ["GUARD365_TRANSCRIPTS"] in cmd):
            return ("deny", "a shell command that names Claude Code's transcripts folder: the transcripts are proof for the drafts "
                    "ledger (retro 08/11/2026), so a shell could forge a pair. Read them with the Read or Grep tool.")
        if GRAPH_WRITE.search(cmd):
            return ("deny", "a direct Graph write (curl / Invoke-RestMethod to graph.microsoft.com with POST/DELETE/PATCH/PUT). "
                    "Michael (05/10/2026): Microsoft 365 is written only through the connector, under its rules.")
        if ONEDRIVE_PATH.search(cmd):
            why = shell_onedrive(cmd)
            if why:
                return ("deny", why)
        if in_project():
            ops = server_write(cmd, cwd)
            if ops and not filing_call(cmd, cwd):
                return ask_server(ops)
        return None
    short = name.split("__")[-1] if "__" in name else name
    # camelCase names (outlook_sendMail, deleteMessage) are read as snake_case, or "sendMail" matched no verb
    # and only asked (retro 18/10/2026, STATUS 112 b).
    short = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", short).lower()
    if name in PROJECT_INTERNAL:
        return None
    if in_project() and re.search(r"(^|_)routine_db$", short):  # the same server through an MCP connector
        ops, any_op, dyn = ops_in(json.dumps(ti, ensure_ascii=False).replace('\\"', '"'))
        # duet-mcp.js runs only arguments.body: fields beside it would be read here and never run (security review 30/12/2026)
        if (ops or dyn or not any_op) and not (set(ti) == {"body"} and filing_body(ti["body"])):
            return ask_server(sorted(ops) or ["?"])
    if OTHER_MCP.search(name):  # the matcher is mcp__.* since 04/11/2026; Cloudflare's hyperdrive_* is not a drive
        return None
    if not M365.search(name) and not (name.startswith("mcp__") and not OTHER_MCP.search(name) and MAILISH.search(short)):
        return None
    if READ.search(short) and not WRITE.search(short) and not NEVER.search(short) and not NEVER_IN.search(short.replace("_", "")):
        return None
    if MOVE.search(short):
        if any(TRASH_FOLDER in s for s in strings(ti, [])):
            return ("ask", "'%s' moves something into the 'למחיקה' folder. Allowed only with Michael's word 'בצע' "
                    "for this exact item, after it was shown to him." % short)
        return ("deny", "'%s' moves or copies something in Microsoft 365. Michael (05/10/2026): the only move allowed is "
                "into a 'למחיקה' folder (with his 'בצע'); everything else stays where it is." % short)
    if short == "outlook_delete_draft":
        mid = str(ti.get("messageId", ""))
        row = next((x for x in ledger() if x["id"] == mid), None) if mid else None
        if row and in_transcript(mid, row.get("t")):
            return ("allow", "a draft Claude created itself (Michael, 30/10/2026): moved to Deleted Items, recoverable.")
        return ("deny", "'%s' is allowed only for a draft Claude itself created (this machine's ledger). "
                "Michael's own drafts are never deleted (05/10/2026)." % short)
    if NEVER.search(short) or NEVER_IN.search(short.replace("_", "")):
        return ("deny", "'%s' deletes, sends or moves something in Microsoft 365. Michael (05/10/2026): "
                "never through Claude, not even with approval. A mail is a draft that he sends from Outlook; "
                "a file to remove goes to a 'למחיקה' folder that he empties." % short)
    if PEOPLE_WRITE.search(short) and WRITE.search(short):
        return ("deny", "'%s' writes to Teams or the calendar. Michael (05/10/2026): read only there." % short)
    if WRITE.search(short):
        if FILEISH.search(short) and "draft" not in short.lower():
            vals = strings(ti, [])
            pathy = [s for s in vals if "/" in s or "\\" in s]
            if pathy and not any(SAFETY_FOLDER in s for s in vals):
                return ("deny", "'%s' writes a file outside the safety folder ('%s'). Michael (05/10/2026): "
                        "files are written only there." % (short, SAFETY_FOLDER))
        return ("ask", "'%s' writes to Microsoft 365. Allowed only with Michael's word 'בצע' for this exact "
                "action, after it was shown to him (what, where, to whom). Then log it in the Claude Log sheet." % short)
    return ("ask", "'%s' is not a known read tool of Microsoft 365. Michael's 'בצע' is needed." % short)


if __name__ == "__main__":
    d = json.load(sys.stdin)
    if d.get("hook_event_name") == "PostToolUse":
        after_create(str(d.get("tool_name", "")), d.get("tool_response"), d.get("transcript_path"))
        print("{}")
        sys.exit(0)
    r = decide(str(d.get("tool_name", "")), d.get("tool_input", {}) or {}, str(d.get("cwd") or ""))
    if r:
        out(*r)
    else:
        print("{}")

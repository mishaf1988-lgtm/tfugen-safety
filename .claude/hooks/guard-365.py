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

Writes through the server (29/12/2026, Michael on a card: "do it: stop in conversations"): routine-db ops that write mail
or OneDrive (SERVER_365) ask in a project session, where Michael answers the prompt. A scheduled agent and the WhatsApp
assistant run outside the project, with nobody to answer, and are not touched. This reads the text of the command: it
stops a write made by habit, not one that is hidden on purpose (lesson 278).

Test:  echo '{"tool_name":"mcp__Microsoft_365__outlook_send_mail","tool_input":{}}' | python3 .claude/hooks/guard-365.py
"""
import json, os, re, sys
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from _project import in_project
except ImportError:
    def in_project(): return os.environ.get("CLAUDE_CODE_PROJECTS_SESSION", "").lower() in ("1", "true", "yes")
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)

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
PROJECT_INTERNAL = {"mcp__hearthbot__post_message", "mcp__hearthbot__message_thread", "mcp__hearthbot__message_coordinator"}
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

# The routine-db ops that write mail, the calendar or OneDrive, or mail somebody (functions/api/routine-db.js). A new op
# of the Claude Log (LOG_OPS) must be sorted here or in DB_ONLY of guard-365-test.py, or that test fails.
SERVER_365 = set("""
mail_draft mail_forward mail_bundle mail_request mail_probe draft_trash cal_move cal_invite
od_put_pdf od_put_video od_pdf od_pull od_mkdir od_move od_archive od_expire od_swap od_trash od_dedupe iso_up
ctr_refile deck_run hazard_rcpt form_probe ocr_txt ocr_cross
sign_now ind_refile talk_close talk_file0801 ctr_extend ctr_req_report ctr_probe
works_try_mail works_mail_now works_approve_mail works_permit
""".split())
# Repo scripts that send such an op themselves
SERVER_365_TOOLS = ("deck-video-run.py", "ocr-second.py", "runops.py", "runops2.py")
OP_KEY = re.compile(r"""(?<![\w-])\\*["']?op\\*["']?\s*:\s*\\*["']?([^\s"'\\,}]*)""")
RDB = re.compile(r"routine-db\.sh|/api/routine-db\b", re.I)
# A statement that only reads or prints; "$(" or a backtick inside it can still run something.
ONLY_READS = re.compile(r"^\s*(grep|egrep|fgrep|rg|cat|head|tail|less|sed|awk|ls|wc|diff|stat|file|git|gh|echo|printf|chmod|test|\[)\b", re.I)
RUNS_FILE = re.compile(r"(?:^|[\s;&|(])(?:python3?|node|bash|sh|zsh|source|\.)\s+(?:-[A-Za-z]+\s+)*[\"']?([^\s\"';|&<>()]+\.(?:py|sh|js|mjs|cjs))|(?:^|[\n;&|(])\s*(\.{0,2}/[^\s\"';|&<>()]+\.(?:py|sh|js|mjs))")
RUNS_TEXT = re.compile(r"\b(python3?|node|perl|ruby|xargs)\b", re.I)
CALLS = re.compile(r"subprocess|os\.system|popen|child_process|exec|spawn|urllib|requests|http|fetch|curl", re.I)


def unescape(t):
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), t)


def ops_in(text):
    """(write ops named in a text, True when it names an op at all, True when an op is not a plain word, e.g. "$OP")"""
    vals = OP_KEY.findall(unescape(text))
    return ({v for v in vals if v in SERVER_365}, bool(vals), any(not re.fullmatch(r"\w+", v) for v in vals))


def read_text(path, cwd):
    p = os.path.join(cwd or os.getcwd(), os.path.expanduser(path.strip("\"'")))
    try:
        with open(p, encoding="utf-8", errors="replace") as f:
            return f.read()
    except (OSError, ValueError):
        return None


def body_ops(text):
    """The op of a request body kept in a file: the real field when it is JSON, so a note that quotes an op does not count."""
    try:
        d = json.loads(text)
        if isinstance(d, dict):
            op = str(d.get("op") or "")
            return ({op} & SERVER_365, bool(op), False)
    except ValueError:
        pass
    return ops_in(text)


def server_write(cmd, cwd=""):
    """The routine-db ops that write to Microsoft 365 in a shell command, "?" when the op cannot be read, or None."""
    found, unclear = set(), False
    shell = drop_heredocs(cmd.replace("\\\n", " "))
    named, any_op, dynamic = ops_in(cmd)
    # 1. the script or the address itself, run from the shell
    for st in STATEMENTS.split(shell):
        if not RDB.search(st):
            continue
        parts = [x for x in st.split("|") if RDB.search(x)]
        if all(ONLY_READS.search(x) and "$(" not in x and "`" not in x for x in parts):
            continue
        files = re.findall(r"@([^\s\"']+)", st)
        got = [body_ops(t) for t in (read_text(f, cwd) for f in files) if t is not None]
        for w, _, dyn in got:
            found |= w
            unclear = unclear or dyn
        found |= named
        if dynamic or not (any_op or any(g[1] for g in got)):
            unclear = True
    # 2. a program written in the command (python3 - <<EOF, node -e) that calls it
    if RDB.search(cmd) and RUNS_TEXT.search(shell) and CALLS.search(cmd):
        found |= named
    # 3. a script file that calls it: the repo's own list, or one that names a write op
    for m in RUNS_FILE.finditer(shell):
        path = m.group(1) or m.group(2)
        base = os.path.basename(path)
        if base in SERVER_365_TOOLS:
            found.add(base)
        elif base != "routine-db.sh" and "tests/harness/" not in path:
            t = read_text(path, cwd)
            if t and len(t) < 400000 and RDB.search(t):
                found |= ops_in(t)[0]
    return sorted(found) or (["?"] if unclear else None)


def ask_server(ops):
    what = "\u05e4\u05e2\u05d5\u05dc\u05d4 \u05e9\u05dc\u05d0 \u05d6\u05d5\u05d4\u05ea\u05d4" if ops == ["?"] else ", ".join(ops)
    return ("ask", "כתיבה למייל, ליומן או ל-OneDrive דרך השרת (%s). מחכה לאישור של מיכאל (החלטה מ-29/12/2026)." % what)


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
            if ops:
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
        if ops or dyn or not any_op:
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

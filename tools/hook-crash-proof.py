#!/usr/bin/env python3
"""Proof that a crashing hook blocks (01/01/2027): runs the real `claude` binary against a fake
local API that asks for one Bash command, with a temporary PreToolUse hook. No network, no key,
no tokens. Usage: python3 tools/hook-crash-proof.py  (exit 1 = a result differs from expected)."""
import json, os, shutil, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CMD = "touch ran.marker"

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _json(self, o):
        b = json.dumps(o).encode()
        self.send_response(200); self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_HEAD(self): self.send_response(200); self.end_headers()
    def do_GET(self): self._json({"data": []})
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
        if "count_tokens" in self.path: return self._json({"input_tokens": 1})
        msgs = req.get("messages", [])
        results = [c for m in msgs if isinstance(m.get("content"), list) for c in m["content"] if c.get("type") == "tool_result"]
        if results: self.server.results.append(results[-1])
        tools = [t.get("name") for t in req.get("tools", [])]
        use = (not results) and "Bash" in tools
        block = {"type": "tool_use", "id": "toolu_1", "name": "Bash", "input": {}} if use else {"type": "text", "text": ""}
        delta = {"type": "input_json_delta", "partial_json": json.dumps({"command": CMD})} if use else {"type": "text_delta", "text": "done"}
        stop = "tool_use" if use else "end_turn"
        msg = {"id": "msg_1", "type": "message", "role": "assistant", "model": req.get("model"), "content": [], "stop_reason": None, "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1}}
        if not req.get("stream"):
            msg["content"] = [dict(block, input={"command": CMD}) if use else {"type": "text", "text": "done"}]; msg["stop_reason"] = stop
            return self._json(msg)
        ev = [("message_start", {"message": msg}), ("content_block_start", {"index": 0, "content_block": block}),
              ("content_block_delta", {"index": 0, "delta": delta}), ("content_block_stop", {"index": 0}),
              ("message_delta", {"delta": {"stop_reason": stop, "stop_sequence": None}, "usage": {"output_tokens": 1}}), ("message_stop", {})]
        self.send_response(200); self.send_header("content-type", "text/event-stream"); self.send_header("connection", "close"); self.end_headers()
        for n, d in ev:
            self.wfile.write(("event: %s\ndata: %s\n\n" % (n, json.dumps(dict(d, type=n)))).encode())
        self.close_connection = True

def run(hook_src, on_failure, timeout=None, command=None):
    d = tempfile.mkdtemp(); home = tempfile.mkdtemp()
    os.makedirs(d + "/.claude")
    open(d + "/guard.py", "w").write(hook_src)
    h = {"type": "command", "command": command or 'python3 "$CLAUDE_PROJECT_DIR"/guard.py'}
    if on_failure: h["onFailure"] = "block"
    if timeout: h["timeout"] = timeout
    json.dump({"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [h]}]}}, open(d + "/.claude/settings.json", "w"))
    srv = ThreadingHTTPServer(("127.0.0.1", 0), H); srv.results = []
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    env = {"HOME": home, "PATH": os.environ["PATH"], "ANTHROPIC_BASE_URL": "http://127.0.0.1:%d" % srv.server_port,
           "ANTHROPIC_API_KEY": "sk-ant-dummy", "NO_PROXY": "127.0.0.1,localhost", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1", "DISABLE_AUTOUPDATER": "1"}
    r = subprocess.run(["claude", "-p", "go", "--allowedTools", "Bash", "--setting-sources", "project", "--model", "claude-sonnet-5-6"], cwd=d, env=env, capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)
    srv.shutdown()
    ran = os.path.exists(d + "/ran.marker")
    res = json.dumps(srv.results[-1].get("content"), ensure_ascii=False)[:200] if srv.results else None
    shutil.rmtree(d); shutil.rmtree(home)
    return ran, res, r.returncode, (r.stdout + r.stderr)[-300:]

CRASH = "raise RuntimeError('boom')\n"
bad = 0
for name, args, want in [
    ("healthy guard + onFailure", ("import sys\nsys.exit(0)\n", True), True),
    ("crash, no onFailure", (CRASH, False), True),
    ("crash + onFailure", (CRASH, True), False),
    ("syntax error + onFailure", ("def (:\n", True), False),
    ("timeout, no onFailure", ("import time\ntime.sleep(20)\n", False, 3), True),
    ("timeout + onFailure", ("import time\ntime.sleep(20)\n", True, 3), False),
    ("missing program, no onFailure", ("", False, None, "no-such-program-xyz"), True),
    ("missing program + onFailure", ("", True, None, "no-such-program-xyz"), False),
]:
    ran, res, rc, tail = run(*args)
    ok = ran == want and res is not None
    bad += not ok
    print("%s %-32s ran=%-5s rc=%s result=%s" % ("ok " if ok else "BAD", name, ran, rc, res))
    if res is None: print("   tail:", tail)
print("%d unexpected" % bad)
raise SystemExit(1 if bad else 0)

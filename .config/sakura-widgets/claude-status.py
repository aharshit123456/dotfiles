#!/usr/bin/python3 -I
"""Claude Code hook -> per-session status file for the Sakura 'claude' desktop widget.

Wired in ~/.claude/settings.json for SessionStart, UserPromptSubmit, PreToolUse,
Notification, Stop, SubagentStop and SessionEnd. Reads the hook payload on stdin and
writes ~/.cache/sakura-widgets/claude/<session_id>.json. Never prints, never fails:
a broken widget must not slow down or block Claude.
"""
import json
import os
import sys
import time

DIR = os.path.expanduser("~/.cache/sakura-widgets/claude")


def short(s, n=70):
    s = " ".join(str(s or "").split())
    return s if len(s) <= n else s[: n - 1] + "…"


def action_for(tool, inp):
    """A one-line description of what the agent is doing right now."""
    inp = inp if isinstance(inp, dict) else {}
    base = lambda p: os.path.basename(str(p or "").rstrip("/"))
    if tool == "Bash":
        return "$ " + short(inp.get("description") or inp.get("command"), 60)
    if tool in ("Read", "Edit", "Write", "MultiEdit", "NotebookEdit"):
        return f"{tool.lower()} {base(inp.get('file_path') or inp.get('notebook_path'))}"
    if tool in ("Grep", "Glob"):
        return f"search {short(inp.get('pattern'), 50)}"
    if tool in ("Agent", "Task"):
        return "agent: " + short(inp.get("description") or inp.get("subagent_type"), 55)
    if tool == "WebSearch":
        return "web: " + short(inp.get("query"), 55)
    if tool == "WebFetch":
        u = str(inp.get("url") or "")
        return "fetch " + (u.split("/")[2] if u.count("/") >= 2 else short(u, 50))
    if tool in ("TodoWrite", "TaskCreate", "TaskUpdate"):
        return "planning"
    if tool == "Skill":
        return "skill " + short(inp.get("skill"), 50)
    if tool.startswith("mcp__"):
        parts = tool.split("__")
        return f"{parts[1].replace('claude_ai_', '')}: {parts[-1]}" if len(parts) > 2 else tool
    return tool


def main():
    try:
        ev = json.load(sys.stdin)
    except Exception:
        return
    sid = ev.get("session_id")
    if not sid:
        return
    os.makedirs(DIR, exist_ok=True)
    path = os.path.join(DIR, f"{sid}.json")
    name = ev.get("hook_event_name", "")

    if name == "SessionEnd":
        try:
            os.remove(path)
        except OSError:
            pass
        return

    try:
        with open(path) as f:
            st = json.load(f)
    except Exception:
        st = {}
    now = time.time()
    cwd = ev.get("cwd") or st.get("cwd") or ""
    st.update(session=sid, cwd=cwd, project=os.path.basename(cwd.rstrip("/")) or "~", updated=now)
    st.setdefault("started", now)
    st.setdefault("tools", 0)
    st.setdefault("agents", 0)

    if name == "SessionStart":
        st.update(state="idle", action="ready")
    elif name == "UserPromptSubmit":
        st.update(state="working", prompt=short(ev.get("prompt"), 90), action="thinking",
                  turn_started=now, tools=0)
    elif name == "PreToolUse":
        tool = ev.get("tool_name", "")
        inp = ev.get("tool_input") or {}
        st.update(state="working", action=action_for(tool, inp), tools=st["tools"] + 1)
        st.setdefault("turn_started", now)
        if tool in ("Agent", "Task"):
            st["agents"] = st["agents"] + 1
        if tool == "TodoWrite" and isinstance(inp.get("todos"), list):
            todos = inp["todos"]
            done = sum(1 for t in todos if t.get("status") == "completed")
            cur = next((t for t in todos if t.get("status") == "in_progress"), None)
            st["todo"] = {"done": done, "total": len(todos),
                          "current": short((cur or {}).get("activeForm") or (cur or {}).get("content"), 60)}
    elif name == "SubagentStop":
        st["agents"] = max(0, st["agents"] - 1)
    elif name == "Notification":
        msg = ev.get("message") or ""
        # "waiting for your input" after a finished turn is not a request for attention.
        if "waiting for your input" not in msg.lower():
            st.update(state="needs-you", action=short(msg, 70))
    elif name == "Stop":
        st.update(state="done", action="finished", agents=0, finished=now)

    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(st, f)
    os.replace(tmp, path)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass

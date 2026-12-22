#!/usr/bin/python3 -I
"""Print the live Claude Code sessions (written by claude-status.py) as JSON for the widget.

Drops sessions untouched for 12 h (crashed / closed terminal without SessionEnd) and marks
a 'working' session with no event for 10 min as 'stalled' (hidden after 1 h).
Finished sessions leave the widget 3 h after they finish, and sessions that were opened but
never given a prompt aren't shown; either comes back as soon as it gets a new prompt.
Session ids listed in ~/.config/sakura-widgets/claude-hide.txt (one per line) are never shown.
"""
import glob
import json
import os
import time

DONE_LINGER = 3 * 3600  # a finished session stays visible for 3 h
DIR = os.path.expanduser("~/.cache/sakura-widgets/claude")
HIDE = os.path.expanduser("~/.config/sakura-widgets/claude-hide.txt")
try:
    with open(HIDE) as f:
        hidden = {l.strip() for l in f if l.strip() and not l.startswith("#")}
except OSError:
    hidden = set()
now = time.time()
out = []
for p in glob.glob(os.path.join(DIR, "*.json")):
    try:
        with open(p) as f:
            st = json.load(f)
    except Exception:
        continue
    if st.get("session") in hidden:
        continue
    age = now - st.get("updated", 0)
    if age > 12 * 3600:
        try:
            os.remove(p)
        except OSError:
            pass
        continue
    if st.get("state") == "working" and age > 600:
        if age > 3600:  # no sign of life for an hour: the session is gone
            continue
        st["state"] = "stalled"
    if st.get("state") == "idle" or (st.get("state") == "done" and age > DONE_LINGER):
        continue
    st["age"] = int(age)
    st["elapsed"] = int((st.get("finished") if st.get("state") == "done" else now) - st.get("turn_started", now))
    out.append(st)
rank = {"needs-you": 0, "working": 1, "stalled": 2, "done": 3, "idle": 4}
out.sort(key=lambda s: (rank.get(s.get("state"), 5), -s.get("updated", 0)))
print(json.dumps(out))

#!/usr/bin/env python3
"""Sticky notes on the desktop (data + logic for the Sakura 'notes' widget).

From a terminal (`note`) or Raycast ("Sticky Note"):
  note buy milk                  new note with one task
  note "milk; eggs; bread"       new note with three tasks
  note "groceries: milk; eggs"   same, with a title
  note                           print the notes
  note undo                      bring back the last thing removed
The widget calls (text always as base64, never raw in the shell):
  new                            empty note (reuses one that is still empty)
  add <note> <b64 text>          add task(s) to a note
  tick <note> <task>             next state: added -> working on it -> done -> added
  edit <note> <task|title> <b64> change the text (empty text removes the task)
  fc <note>                      mark a note as FamCare work (or not); only those sync to Notion
  drop <note> [task]             remove a task, or the whole note
  color <note>                   next colour
  move <note> <x> <y>            remember where it was dragged
Every widget command prints the new state. Data: ~/.local/share/sakura-widgets/notes.json (private, not in dotfiles).
"""
import base64
import copy
import fcntl
import json
import os
import re
import sys
import uuid
from datetime import date

FILE = os.path.expanduser("~/.local/share/sakura-widgets/notes.json")
COLORS = 5                       # keep in sync with the widget's palette
COLS = [572, 734, 896]           # free strip between the left and right widget columns (1440x900 desktop)
TOP, ROW, ROWS = 52, 178, 3
UNDO_KEEP = 10


def load():
    try:
        with open(FILE) as f:
            d = json.load(f)
    except FileNotFoundError:    # any other problem must surface: saving over an unreadable file would lose notes
        d = {}
    return {"notes": d.get("notes", []), "undo": d.get("undo", [])}


def save(d):
    tmp = FILE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
    os.replace(tmp, FILE)


def uid():
    return uuid.uuid4().hex[:8]


def tasks(text):
    parts = (" ".join(p.split())[:200] for p in re.split(r"[;\n]", text))
    return [{"id": uid(), "text": p, "done": False, "doing": False} for p in parts if p]


def free_spot(notes):
    """First slot in the free strip with no note near it; piles up with an offset once all are taken."""
    for r in range(ROWS):
        for x in COLS:
            y = TOP + r * ROW
            if not any(abs(n["x"] - x) < 120 and abs(n["y"] - y) < 120 for n in notes):
                return x, y
    k = len(notes) % 8
    return COLS[0] + 22 * k, TOP + 22 * k


def new_note(d, title="", items=()):
    x, y = free_spot(d["notes"])
    last = d["notes"][-1]["color"] if d["notes"] else -1
    n = {"id": uid(), "title": title, "items": list(items), "color": (last + 1) % COLORS, "x": x, "y": y}
    d["notes"].append(n)
    return n


def quick(d, text):
    title = ""
    m = re.match(r"\s*([^:;\n]{1,40}):\s+(.+)$", text, re.S)
    if m and re.search(r"[;\n]", m.group(2)):   # only a list gets a title; "call mom: ask about x" stays one task
        title, text = " ".join(m.group(1).split()), m.group(2)
    items = tasks(text)
    if items:
        new_note(d, title, items)
    return items


def remember(d):
    d["undo"] = (d["undo"] + [copy.deepcopy(d["notes"])])[-UNDO_KEEP:]


def undo(d):
    """Put back notes/tasks that were removed, without touching anything added or changed since."""
    if not d["undo"]:
        return False
    before = d["undo"].pop()
    now = {n["id"]: n for n in d["notes"]}
    for n in before:
        if n["id"] not in now:
            d["notes"].append(n)
            continue
        have = {i["id"] for i in now[n["id"]]["items"]}
        for k, i in enumerate(n["items"]):
            if i["id"] not in have:
                now[n["id"]]["items"].insert(k, i)
    return True


def command(d, a):
    cmd, args = a[0], a[1:]
    if cmd == "new":
        if not any(not n["items"] and not n["title"] for n in d["notes"]):
            new_note(d)
        return
    if cmd == "undo":
        undo(d)
        return
    n = next((x for x in d["notes"] if args and x["id"] == args[0]), None)
    if not n:
        return
    item = next((i for i in n["items"] if len(args) > 1 and i["id"] == args[1]), None)
    if cmd == "add":
        n["items"] += tasks(unb64(args[1]))
    elif cmd == "tick" and item:
        # added -> working on it -> done -> added
        if item["done"]:
            item["done"] = False
        elif item.get("doing"):
            item["doing"], item["done"] = False, True
            item["done_on"] = date.today().isoformat()      # lets the Notion sync skip old finished tasks
        else:
            item["doing"] = True
    elif cmd == "fc":
        n["fc"] = not n.get("fc")
    elif cmd == "edit":
        text = " ".join(unb64(args[2]).split())[:200]
        if args[1] == "title":
            n["title"] = text[:40]
        elif item and text:
            item["text"] = text
        elif item:
            remember(d)
            n["items"].remove(item)
    elif cmd == "drop":
        if len(args) > 1:
            if item:
                remember(d)
                n["items"].remove(item)
        else:
            if n["items"] or n["title"]:
                remember(d)
            d["notes"].remove(n)
    elif cmd == "color":
        n["color"] = (n["color"] + 1) % COLORS
    elif cmd == "move":
        n["x"], n["y"] = max(-100, min(6000, round(float(args[1])))), max(0, min(4000, round(float(args[2]))))


def unb64(s):
    return base64.b64decode(s).decode("utf-8")


def main(a):
    os.makedirs(os.path.dirname(FILE), exist_ok=True)
    with open(FILE + ".lock", "w") as lock:      # quick clicks run several of these at once
        fcntl.flock(lock, fcntl.LOCK_EX)
        d = load()
        if a and a[0] == "--widget":
            if len(a) > 1:
                command(d, a[1:])
                save(d)
            print(json.dumps({"notes": d["notes"], "undo": len(d["undo"])}))
            return
        text = " ".join(a).strip()
        if text == "undo":
            print("brought back" if undo(d) else "nothing to undo")
            save(d)
        elif text:
            got = quick(d, text)
            save(d)
            print(f"📌 {len(got)} task{'s' if len(got) != 1 else ''} on a new note" if got else "nothing to add")
        else:
            for n in d["notes"]:
                print(f"📌 {n['title'] or 'note'}")
                for i in n["items"]:
                    print(f"   {'✓' if i['done'] else '◐' if i.get('doing') else '○'} {i['text']}")
            if not d["notes"]:
                print('no notes. Try: note "groceries: milk; eggs"')


if __name__ == "__main__":
    main(sys.argv[1:])

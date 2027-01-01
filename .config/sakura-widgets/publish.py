"""Publishes reading progress for the portfolio's /reading page (used by shelf.py).

Books being read or finished go out (title, author, kind, progress), and watched videos with their
after-thoughts, and the book notes and excerpts switched to public. No queued or paused book unless it has a public note, no habits,
no sticky notes. A shelf entry with "private": true is skipped.
Does nothing until "reading_gist" (a gist id) is set in config.json.
"""
import json, os, subprocess, sys

HOME = os.path.expanduser("~")
CFG = os.path.join(HOME, ".config/sakura-widgets/config.json")
SENT = os.path.join(HOME, ".cache/sakura-widgets/reading-published.json")
GH, ME = "/opt/homebrew/bin/gh", "aharshit123456"


def read(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return default


def payload(items, watched=()):
    def public(i):
        title, _, author = i["title"].partition(" — ")
        notes = [{k: n.get(k, "") for k in ("type", "text", "page", "date")} for n in i.get("notes", []) if n.get("public") is True]
        return {"title": title, "author": author or None, "kind": i.get("kind", "book"), **({"notes": notes} if notes else {})}
    shown = [i for i in items if not i.get("private")]
    notebook = [public(i) for i in items if i.get("status") in ("queued", "paused") and not i.get("private")
                and any(n.get("public") is True for n in i.get("notes", []))]
    covers = read(os.path.join(HOME, ".local/share/sakura-widgets/covers.json"), {})
    # the whole bookshelf (/reading/bookshelf): every title, queue included; still only public notes
    shelf = [{**public(i), "status": i.get("status"), "at": i.get("chapter", 0), "total": i.get("total"), "unit": i.get("unit", "ch"),
              "cover": 0 if i.get("order", 0) < 0 else covers.get(i.get("title"), 0), "black": i.get("order", 0) < 0}
             for i in sorted(items, key=lambda i: (i.get("order", 10**6), -i.get("score", 0))) if not i.get("private")]
    return {"shelf": shelf,
            "notebook": notebook,
            "reading": [{**public(i), "at": i.get("chapter", 0), "total": i.get("total"), "unit": i.get("unit", "ch")}
                        for i in shown if i.get("status") == "reading"],
            "finished": [public(i) for i in shown if i.get("status") == "done"], "watched": list(watched)}


def publish(items, watched=()):
    """Upload in the background when what is public has changed."""
    if not read(CFG, {}).get("reading_gist"):
        return
    data = payload(items, watched)
    if data == read(SENT, None):
        return
    subprocess.Popen(["/opt/homebrew/bin/python3", "-I", os.path.realpath(__file__)], stdin=subprocess.PIPE, text=True,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True).communicate(json.dumps(data))


def upload(data):
    gist = read(CFG, {}).get("reading_gist")
    token = subprocess.run([GH, "auth", "token", "--user", ME], capture_output=True, text=True, timeout=10).stdout.strip()
    body = json.dumps({"files": {"reading.json": {"content": json.dumps(data, ensure_ascii=False, indent=1)}}})
    subprocess.run([GH, "api", "-X", "PATCH", f"gists/{gist}", "--input", "-"], input=body, text=True, check=True,
                   env={**os.environ, "GH_TOKEN": token}, capture_output=True, timeout=30)
    os.makedirs(os.path.dirname(SENT), exist_ok=True)
    with open(SENT, "w") as f:
        json.dump(data, f)


if __name__ == "__main__":
    upload(json.load(sys.stdin))

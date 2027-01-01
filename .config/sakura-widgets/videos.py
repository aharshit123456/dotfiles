"""Two videos a day for the 'today' tab (used by shelf.py): one from the book list, one from a mind elsewhere.

  list   ~/.local/share/sakura-widgets/video-list.json   videos standing in for books cut from the reading queue
  state  ~/.local/share/sakura-widgets/videos.json       today's picks and the watch log with after-thoughts
The second pick rotates through fields and people (MINDS) and is a YouTube search result, fetched once a day in
the background. When the list runs out it searches for a talk on the next queued book instead.
"""
import json, os, re, subprocess, sys, time, urllib.parse, urllib.request
from datetime import date

HOME = os.path.expanduser("~")
LIST = os.path.join(HOME, ".local/share/sakura-widgets/video-list.json")
STATE = os.path.join(HOME, ".local/share/sakura-widgets/videos.json")
MINDS = [("physics", "Richard Feynman"), ("literature", "Jorge Luis Borges"), ("film", "Satyajit Ray"),
         ("mathematics", "Maryam Mirzakhani"), ("music", "Ravi Shankar"), ("psychology", "Daniel Kahneman"),
         ("architecture", "Zaha Hadid"), ("economics", "Amartya Sen"), ("biology", "Jane Goodall"),
         ("animation", "Hayao Miyazaki"), ("writing", "Ursula K. Le Guin"), ("computing", "Richard Hamming"),
         ("art", "John Berger"), ("neuroscience", "Oliver Sacks"), ("cinema", "Akira Kurosawa"),
         ("literature", "Chinua Achebe"), ("astronomy", "Carl Sagan"), ("linguistics", "Noam Chomsky"),
         ("design", "Charles Eames"), ("music", "Leonard Bernstein"), ("ecology", "Wangari Maathai"),
         ("poetry", "Octavio Paz"), ("cinema", "Abbas Kiarostami"), ("semiotics", "Umberto Eco"),
         ("essays", "James Baldwin"), ("computer science", "Donald Knuth"), ("architecture", "Tadao Ando"),
         ("history", "Romila Thapar"), ("chemistry", "Dorothy Hodgkin"), ("philosophy", "Alan Watts")]


def read(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:     # anything else must surface: saving over an unreadable log would lose notes
        return default


def load():
    return {"date": None, "picks": [], "log": [], "mind": 0, "skipped": [], "started": 0, **read(STATE, {})}


def save(d):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    with open(STATE + ".tmp", "w") as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
    os.replace(STATE + ".tmp", STATE)


def walk(node):
    if isinstance(node, dict):
        if "videoRenderer" in node:
            yield node["videoRenderer"]
        for v in node.values():
            yield from walk(v)
    elif isinstance(node, list):
        for v in node:
            yield from walk(v)


def search(query):
    """YouTube results between 4 and 80 minutes long."""
    url = "https://www.youtube.com/results?" + urllib.parse.urlencode({"search_query": query, "hl": "en"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en"})
    page = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "ignore")
    data = json.loads(re.search(r"var ytInitialData = (\{.*?\});</script>", page, re.S).group(1))
    out = []
    for v in walk(data):
        length = v.get("lengthText", {}).get("simpleText", "")
        if not length or not re.fullmatch(r"[\w-]{11}", v.get("videoId", "")):
            continue
        secs = sum(int(x) * 60 ** i for i, x in enumerate(reversed(length.split(":"))))
        if 240 <= secs <= 4800:
            out.append({"id": v["videoId"], "title": v["title"]["runs"][0]["text"][:140],
                        "channel": v["ownerText"]["runs"][0]["text"][:60], "len": length,
                        "url": "https://www.youtube.com/watch?v=" + v["videoId"]})
    return out


def used(d):
    return {v["id"] for v in d["log"]} | set(d["skipped"]) | {v["id"] for v in d["picks"]}


def from_list(d):
    taken = used(d)
    for book, v in read(LIST, {}).items():
        if v["id"] not in taken:
            return {"id": v["id"], "title": v["title"], "channel": v["channel"], "len": v["len"], "url": v["url"],
                    "slot": "list", "field": book.split(" — ")[0]}


def from_queue(d, queue):
    for book in queue[:10]:
        for v in search(f"{book.replace(' — ', ' ')} lecture explained"):
            if v["id"] not in used(d):
                return {**v, "slot": "list", "field": book.split(" — ")[0]}


def from_minds(d):
    for step in range(len(MINDS)):
        field, who = MINDS[(d["mind"] + step) % len(MINDS)]
        surname = who.split()[-1].lower()
        for v in search(f"{who} interview OR lecture"):
            if v["id"] not in used(d) and surname in (v["title"] + " " + v["channel"]).lower():
                d["mind"] += step + 1
                return {**v, "slot": "mind", "field": f"{field} · {who}"}


def fill(queue):
    """Top up today's picks, one per slot. Runs in the background because it searches the web."""
    d = load()
    have = {v["slot"] for v in d["picks"]}
    found = []
    for slot, get in (("list", lambda: from_list(d) or from_queue(d, queue)), ("mind", lambda: from_minds(d))):
        if slot not in have:
            try:
                v = get()
                if v:
                    d["picks"].append(v)
                    found.append(v)
            except Exception:
                pass                 # offline: the next refresh tries again after a while
    fresh = load()                   # a note or a tick may have been saved while searching
    fresh["picks"] += [v for v in found if v["slot"] not in {p["slot"] for p in fresh["picks"]}]
    fresh["mind"], fresh["started"] = d["mind"], time.time() if len(fresh["picks"]) < 2 else 0
    save(fresh)


def today(script):
    d = load()
    day = date.today().isoformat()
    if d["date"] != day:
        d.update(date=day, picks=[], started=0)     # yesterday's unwatched picks can come round again
        save(d)
    if len(d["picks"]) < 2 and time.time() - d["started"] > 600:
        d["started"] = time.time()
        save(d)
        subprocess.Popen(["/opt/homebrew/bin/python3", "-I", script, "videos-fill"], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    seen = {v["id"]: v for v in d["log"]}
    return {"picks": [{**v, "watched": v["id"] in seen, "note": seen.get(v["id"], {}).get("note", "")} for v in d["picks"]],
            "total": len(d["log"])}


def command(cmd, args):
    d = load()
    v = next((p for p in d["picks"] if args and p["id"] == args[0]), None)
    if not v:
        return
    entry = next((e for e in d["log"] if e["id"] == v["id"]), None)
    if cmd == "video-watched":
        if entry and not entry.get("note"):
            d["log"].remove(entry)          # un-tick; an entry with a note stays
        elif not entry:
            d["log"].append({**v, "date": date.today().isoformat(), "note": ""})
    elif cmd == "video-note" and entry:
        entry["note"] = " ".join(args[1].split())[:600]
    elif cmd == "video-skip" and not entry:
        d["skipped"].append(v["id"])
        d["picks"].remove(v)
        d["started"] = 0
    elif cmd == "video-open" and re.fullmatch(r"https://www\.youtube\.com/watch\?v=[\w-]{11}", v["url"]):
        subprocess.run(["/usr/bin/open", v["url"]])
    save(d)


def public():
    keys = ("title", "channel", "url", "field", "date", "note")
    return [{k: v.get(k, "") for k in keys} for v in reversed(load()["log"])]

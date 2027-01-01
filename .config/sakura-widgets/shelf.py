"""Backend for the Sakura 'reading · today' widget: reading shelf + daily habits.

  shelf     ~/.config/sakura-widgets/manga.json      [{id, title, kind, unit, chapter, total, status, cover, url}]
  habits    ~/.config/sakura-widgets/habits.json     [{id, label, target}]   (target = times per day)
  history   ~/.local/share/sakura-widgets/habits-log.json   {"2026-12-10": {"gym": 1, "protein": 2}}

Commands (text arguments are base64 so nothing typed in the widget reaches the shell as-is):
  state                          everything the widget shows
  search <b64 query> <page>      manga / light novels (AniList) + books (Open Library), 8 + 8 per page
  add <b64 json>                 put a search result on the shelf
  set <id> chapter|total <n>     update progress (reaching the total marks it read)
  set <id> status reading|paused|done
  remove <id>
  bulk <b64 text>                queue a pasted list, one book per line
  start <id>                     move a queued book to reading
  refill-skip                    dismiss the "what next?" card
  video-watched|video-skip|video-open <id>, video-note <id> <b64 text>   today's two videos
  note-add <id> <b64 json>       a note or excerpt on a book {type, text, page, public}
  note-public|note-del <id> <note>   put it on the site or take it off / delete it
  recommend                      look for new book sets (background); rec-queue <n> / rec-open <n>
  habit-set <id> <count>         today's count for a habit (0..target)
  habit-add <b64 json>           {label, target, remind: ["HH:MM", ...]}
  habit-update <id> <b64 json>   same fields, any subset
  habit-remove <id>
  habit-tick <id>                log one more serving today (the popup's Done button)
  snooze <id> <minutes>          remind again later (the popup's Snooze button)
  log-sync                       tick habits from the Daily Log phone app now ("remind" also does this every 10 min)
  remind                         send due reminders (run every 5 min by launchd: com.sakura.habit-reminders)
Every command except search and remind prints the new state.

Reminders: habit "remind" times, one per daily serving. The k-th time fires only while fewer than k are
done (so protein at 14:00 stays quiet if you've already logged two). A missed time (laptop asleep) still
fires within 2 h. At "habit_summary_at" (config.json, default 21:30) one note lists what's left today.
"""
import base64, json, os, subprocess, sys, time, urllib.parse, urllib.request, uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))  # -I drops the script's folder
import books
import publish
import videos

HOME = os.path.expanduser("~")
SHELF = os.path.join(HOME, ".config/sakura-widgets/manga.json")
HABITS = os.path.join(HOME, ".config/sakura-widgets/habits.json")
LOG = os.path.join(HOME, ".local/share/sakura-widgets/habits-log.json")
SENT = os.path.join(HOME, ".local/share/sakura-widgets/reminders-sent.json")
NOTES = os.path.join(HOME, ".local/share/sakura-widgets/book-notes.json")  # not in dotfiles: may be private
CFG = os.path.join(HOME, ".config/sakura-widgets/config.json")
NOTIFIER = "/opt/homebrew/bin/terminal-notifier"  # fallback when the popup isn't built
POPUP = os.path.join(HOME, ".local/bin/sakura-popup")  # build: see ~/.config/sakura-widgets/popup/sakura-popup.swift
DAILY_LOG = os.path.join(HOME, "Desktop/personal/diet/daily-log")  # the phone app's project; its CLI holds the sign-in
FROM_LOG = os.path.join(HOME, ".local/share/sakura-widgets/daily-log.json")  # today's numbers and what they already ticked
LATE_OK = 2 * 3600  # a missed reminder still fires up to this long after its time
UA = {"User-Agent": "sakura-desktop-widget", "Content-Type": "application/json", "Accept": "application/json"}
DEFAULT_HABITS = [{"id": "gym", "label": "gym", "target": 1, "remind": ["07:00"]},
                  {"id": "office", "label": "office", "target": 1, "remind": ["09:30"]},
                  {"id": "skipping", "label": "skipping", "target": 1, "remind": ["18:30"]},
                  {"id": "protein", "label": "protein", "target": 3, "remind": ["09:00", "14:00", "20:00"]}]
STATUS_ORDER = {"reading": 0, "paused": 1, "done": 2, "queued": 3}


def load(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return default


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def unb64(s):
    return base64.b64decode(s).decode("utf-8")


# ---------- shelf ----------
def shelf():
    items, changed = load(SHELF, []), False
    for i in items:
        if not i.get("id"):
            i["id"], changed = uuid.uuid4().hex[:8], True
        i.setdefault("kind", "manga"); i.setdefault("unit", "ch"); i.setdefault("chapter", 0)
        i.setdefault("total", None); i.setdefault("status", "reading")
    if changed:
        save(SHELF, items)
    return items


def sorted_shelf():
    return sorted(shelf(), key=lambda i: (STATUS_ORDER.get(i["status"], 3), -i.get("updated", 0)))


def set_field(iid, field, value):
    items = shelf()
    for i in items:
        if i["id"] != iid:
            continue
        before = i["status"]
        if field in ("chapter", "total"):
            n = None if value in ("", "null", "none") else max(0, int(float(value)))
            if field == "total" and n == 0:
                n = None
            i[field] = n if field == "total" else (n or 0)
            if i["total"] and i["chapter"] >= i["total"]:
                i["chapter"], i["status"] = i["total"], "done"
            elif i["status"] == "done" and (not i["total"] or i["chapter"] < i["total"]):
                i["status"] = "reading"
        elif field == "status" and value in STATUS_ORDER:
            i["status"] = value
            if value == "done" and i["total"]:
                i["chapter"] = i["total"]
        i["updated"] = int(time.time())
        if i["status"] == "done" and before != "done":
            for other in items:
                other.pop("refill", None)
            i["refill"] = True          # ask what takes its place
        elif i["status"] != "done":
            i.pop("refill", None)
    save(SHELF, items)


def queued(items):
    """Queued books in reading-roadmap order; books without a place follow, best rated first."""
    return sorted((i for i in items if i["status"] == "queued"), key=lambda i: (i.get("order", 10**6), -i.get("score", 0)))


def bulk(text):
    items = shelf()
    have = {books.norm(i["title"]) for i in items}
    new = [b for b in books.parse_list(text) if books.norm(b["title"]) not in have]
    for b, sc in zip(new, books.scores([b["title"] for b in new])):
        items.append({"id": uuid.uuid4().hex[:8], "title": b["title"], "kind": "book", "unit": "p", "chapter": 0,
                      "total": b["total"], "status": "queued", "score": sc, "updated": int(time.time())})
    save(SHELF, items)


def start_book(iid):
    items = shelf()
    if not any(i["id"] == iid and i["status"] == "queued" for i in items):
        return
    for i in items:
        i.pop("refill", None)
        if i["id"] == iid:
            i["status"], i["updated"] = "reading", int(time.time())
    save(SHELF, items)


def refill_skip():
    items = shelf()
    for i in items:
        i.pop("refill", None)
    save(SHELF, items)


def add(entry):
    items = shelf()
    key = entry.get("source_id")
    if key and any(i.get("source_id") == key for i in items):
        return
    items.append({"id": uuid.uuid4().hex[:8], "title": entry["title"][:120], "kind": entry.get("kind", "manga"),
                  "unit": entry.get("unit", "ch"), "chapter": 0, "total": entry.get("total"), "status": "reading",
                  "cover": entry.get("cover"), "url": entry.get("url"), "source_id": key, "updated": int(time.time())})
    save(SHELF, items)


# ---------- notes and excerpts ----------
def book_notes():
    try:
        with open(NOTES) as f:
            return json.load(f)
    except FileNotFoundError:    # anything else must surface: saving over an unreadable file would lose notes
        return {}


def note_command(cmd, iid, arg):
    notes = book_notes()
    mine = notes.setdefault(iid, [])
    if cmd == "note-add":
        spec = json.loads(unb64(arg))
        text = str(spec.get("text", "")).strip()[:3000]
        if not text or not any(i["id"] == iid for i in shelf()):
            return
        mine.append({"id": uuid.uuid4().hex[:8], "type": "excerpt" if spec.get("type") == "excerpt" else "note", "text": text,
                     "page": str(spec.get("page", "")).strip()[:8], "public": spec.get("public") is True,
                     "date": date.today().isoformat()})
    elif cmd == "note-public":
        for n in mine:
            if n["id"] == arg:
                n["public"] = not n["public"]
    elif cmd == "note-del":
        notes[iid] = [n for n in mine if n["id"] != arg]
    save(NOTES, notes)


def with_notes(items):
    notes = book_notes()
    return [{**i, "notes": notes.get(i["id"], [])} for i in items]


# ---------- search ----------
ANILIST_Q = """query($q:String,$p:Int){Page(page:$p,perPage:8){pageInfo{hasNextPage}
 media(search:$q,type:MANGA,sort:[SEARCH_MATCH,POPULARITY_DESC],isAdult:false){
  id format chapters volumes status title{english romaji} startDate{year} coverImage{medium} siteUrl
  staff(perPage:1,sort:RELEVANCE){nodes{name{full}}}}}}"""


def anilist(q, page):
    body = json.dumps({"query": ANILIST_Q, "variables": {"q": q, "p": page}}).encode()
    d = json.load(urllib.request.urlopen(urllib.request.Request("https://graphql.anilist.co", body, UA), timeout=10))["data"]["Page"]
    out = []
    for m in d["media"]:
        novel = m["format"] == "NOVEL"
        author = (m["staff"]["nodes"] or [{}])[0].get("name", {}).get("full")
        out.append({"source_id": f"anilist:{m['id']}", "title": m["title"]["english"] or m["title"]["romaji"],
                    "kind": "light novel" if novel else "manga", "unit": "vol" if novel else "ch",
                    "total": (m["volumes"] if novel else m["chapters"]) or None, "ongoing": m["status"] == "RELEASING",
                    "year": (m["startDate"] or {}).get("year"), "author": author,
                    "cover": (m["coverImage"] or {}).get("medium"), "url": m["siteUrl"]})
    return out, d["pageInfo"]["hasNextPage"]


def english(doc):
    """Open Library files a work under its original title (Идиот); use the English edition's if there is one."""
    ed = ((doc.get("editions") or {}).get("docs") or [{}])[0]
    return ed["title"] if "eng" in (ed.get("language") or []) and ed.get("title") else doc["title"]


def openlibrary(q, page):
    url = "https://openlibrary.org/search.json?" + urllib.parse.urlencode(
        {"q": q, "page": page, "limit": 8, "lang": "en", "fields": "key,title,author_name,first_publish_year,number_of_pages_median,cover_i,editions,editions.title,editions.language"})
    d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=10))
    out = [{"source_id": f"openlibrary:{b['key']}", "title": english(b), "kind": "book", "unit": "p",
            "total": b.get("number_of_pages_median"), "year": b.get("first_publish_year"),
            "author": (b.get("author_name") or [None])[0],
            "cover": f"https://covers.openlibrary.org/b/id/{b['cover_i']}-S.jpg" if b.get("cover_i") else None,
            "url": f"https://openlibrary.org{b['key']}"} for b in d.get("docs", [])]
    return out, d.get("numFound", 0) > page * 8


def search(q, page):
    def safe(f):
        try:
            return f(q, page)
        except Exception:
            return [], False
    with ThreadPoolExecutor(2) as ex:
        (a, am), (b, bm) = ex.map(safe, [anilist, openlibrary])
    have = {i.get("source_id") for i in shelf()}
    items = []
    for n in range(max(len(a), len(b))):
        items += [x for x in (a[n:n + 1] + b[n:n + 1])]
    ql = q.lower()
    rel = lambda i: 3 if i["title"].lower() == ql else 2 if i["title"].lower().startswith(ql) else 1 if ql in i["title"].lower() else 0
    items.sort(key=rel, reverse=True)  # stable: keeps each source's own ranking within a tier
    for i in items:
        i["on_shelf"] = i["source_id"] in have
    return {"items": items, "more": am or bm, "page": page}


# ---------- habits ----------
def habits():
    h = load(HABITS, None)
    if h is None:
        save(HABITS, DEFAULT_HABITS)
        h = DEFAULT_HABITS
    return h


def clean_times(ts, target):
    out = []
    for t in ts or []:
        try:
            out.append(datetime.strptime(str(t).strip(), "%H:%M").strftime("%H:%M"))
        except ValueError:
            pass
    return sorted(set(out))[:target]


WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def clean_days(v):
    """Weekdays a habit is on, as 0=Mon … 6=Sun; empty/missing = every day."""
    out = set()
    for d in v or []:
        if isinstance(d, int) and 0 <= d <= 6:
            out.add(d)
        elif isinstance(d, str) and d[:3].lower() in WEEKDAYS:
            out.add(WEEKDAYS.index(d[:3].lower()))
    return sorted(out) if out and len(out) < 7 else []


def habits_today():
    log, today, now = load(LOG, {}), date.today(), datetime.now().strftime("%H:%M")
    out = []
    for h in habits():
        days = clean_days(h.get("days"))
        is_on = lambda d: not days or d.weekday() in days
        done = lambda d: log.get(d.isoformat(), {}).get(h["id"], 0) >= h["target"]
        count = log.get(today.isoformat(), {}).get(h["id"], 0)
        # streak: off days (e.g. office on Sunday) neither count nor break it
        d, streak, guard = today, 0, 0
        if not (is_on(d) and done(d)):
            d -= timedelta(days=1)
        while guard < 3650:
            guard += 1
            if not is_on(d):
                d -= timedelta(days=1)
                continue
            if not done(d):
                break
            streak, d = streak + 1, d - timedelta(days=1)
        # week strip: True done, False missed, None = off day
        week = [None if not is_on(today - timedelta(days=k)) else done(today - timedelta(days=k)) for k in range(6, -1, -1)]
        off = not is_on(today)
        times = [] if off else (h.get("remind") or [])
        # slot k is satisfied once more than k servings are logged
        due = [t for k, t in enumerate(times) if t <= now and count <= k]
        nxt = next((t for k, t in enumerate(times) if t > now and count <= k), None)
        out.append({**h, "days": days, "off": off, "remind": h.get("remind") or [], "count": count, "streak": streak,
                    "week": week, "due": due[-1] if due else None, "next": nxt})
    return out


def habit_set(hid, count):
    h = next((x for x in habits() if x["id"] == hid), None)
    if not h:
        return
    log = load(LOG, {})
    log.setdefault(date.today().isoformat(), {})[hid] = max(0, min(h["target"], int(count)))
    save(LOG, log)


def habit_add(spec):
    h = habits()
    label = " ".join(str(spec.get("label", "")).split())[:40]
    if not label:
        return
    hid = "".join(c for c in label.lower() if c.isalnum())[:20] or uuid.uuid4().hex[:6]
    while any(x["id"] == hid for x in h):
        hid += "_"
    target = max(1, min(12, int(spec.get("target", 1))))
    h.append({"id": hid, "label": label, "target": target, "remind": clean_times(spec.get("remind"), target),
              "days": clean_days(spec.get("days"))})
    save(HABITS, h)


def habit_update(hid, spec):
    h = habits()
    for x in h:
        if x["id"] != hid:
            continue
        if str(spec.get("label", "")).strip():
            x["label"] = " ".join(str(spec["label"]).split())[:40]
        if "target" in spec:
            x["target"] = max(1, min(12, int(spec["target"])))
        if "remind" in spec or "target" in spec:
            x["remind"] = clean_times(spec.get("remind", x.get("remind")), x["target"])
        if "days" in spec:
            x["days"] = clean_days(spec["days"])
    save(HABITS, h)


def habit_remove(hid):
    """Take a habit off the list. Its past ticks stay in the history file."""
    save(HABITS, [h for h in habits() if h["id"] != hid])


def accent():
    try:
        return json.load(open(os.path.join(HOME, ".cache/sakura-widgets/wall-theme.json"))).get("accent") or "#ff8fc7"
    except Exception:
        return "#ff8fc7"


def show(title, items):
    """One popup card for everything due right now; falls back to plain notifications."""
    if os.path.exists(POPUP):
        payload = base64.b64encode(json.dumps({"title": title, "accent": accent(), "items": items}).encode()).decode()
        subprocess.Popen([POPUP, payload], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        return
    for it in items:
        try:
            subprocess.run([NOTIFIER, "-title", it["label"], "-message", it["body"], "-sound", "Glass",
                            "-group", f"sakura-habit-{it['id']}"], timeout=10, capture_output=True)
        except Exception:
            pass


def ordinal(n):
    return {1: "1st", 2: "2nd", 3: "3rd"}.get(n, f"{n}th")


def habit_tick(hid):
    h = next((x for x in habits_today() if x["id"] == hid), None)
    if h:
        habit_set(hid, h["count"] + 1)


def snooze(hid, minutes):
    sent = load(SENT, {})
    sent.setdefault("snooze", {})[hid] = int(time.time()) + 60 * max(1, min(240, int(minutes)))
    save(SENT, sent)


def apply_log(desk):
    """Tick what the Daily Log app can prove. Only a rise in the log adds ticks, so an untick made by hand stays."""
    old = load(FROM_LOG, {})
    before = old.get("habits", {}) if old.get("date") == desk["date"] else {}
    if desk["date"] == date.today().isoformat():
        counts = load(LOG, {}).get(desk["date"], {})
        for hid, n in desk["habits"].items():
            if n > before.get(hid, 0) and n > counts.get(hid, 0):
                habit_set(hid, n)
    desk["habits"] = {k: max(n, before.get(k, 0)) for k, n in desk["habits"].items()}
    save(FROM_LOG, {**desk, "at": int(time.time())})


def log_sync(every=600):
    """Ask the Daily Log account what is done today, at most every 10 minutes. Offline or signed out: change nothing."""
    if time.time() - load(FROM_LOG, {}).get("at", 0) < every:
        return
    try:
        r = subprocess.run(["/opt/homebrew/bin/node", "--no-warnings", "--env-file=.env.local", "sync/cli.ts", "desk"],
                           cwd=DAILY_LOG, capture_output=True, text=True, timeout=25)
        desk = json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.SubprocessError):
        desk = None
    if desk:
        apply_log(desk)


def log_today():
    d = load(FROM_LOG, {})
    return {k: d.get(k) for k in ("protein_g", "protein_target", "kcal")} if d.get("date") == date.today().isoformat() else None


def remind(dry=False):
    now, today = datetime.now(), date.today().isoformat()
    raw = load(SENT, {})
    sent = {today: raw.get(today, []), "snooze": raw.get("snooze", {})}  # forget older days
    hs = habits_today()
    due = []
    for h in hs:
        if h["count"] >= h["target"] or h["off"]:
            sent["snooze"].pop(h["id"], None)
            continue
        snoozed = sent["snooze"].get(h["id"])
        if snoozed:
            if time.time() >= snoozed:
                sent["snooze"].pop(h["id"])
                due.append(h)
            continue
        for k, t in enumerate([] if h["off"] else h["remind"]):
            at = datetime.combine(date.today(), datetime.strptime(t, "%H:%M").time())
            key = f"{h['id']}@{t}"
            if at <= now < at + timedelta(seconds=LATE_OK) and key not in sent[today] and h["count"] <= k:
                sent[today].append(key)
                if h not in due:
                    due.append(h)
    items = [{"id": h["id"], "label": h["label"], "count": h["count"], "target": h["target"],
              "body": (f"time for your {ordinal(h['count'] + 1)} one · {h['count']} of {h['target']} done" if h["target"] > 1 else "it's time")}
             for h in due]
    title = "reminder"
    try:
        at = datetime.combine(date.today(), datetime.strptime(load(CFG, {}).get("habit_summary_at", "21:30"), "%H:%M").time())
    except Exception:
        at = None
    if at and at <= now < at + timedelta(seconds=LATE_OK) and "summary" not in sent[today]:
        sent[today].append("summary")
        have = {i["id"] for i in items}
        left = [h for h in hs if h["count"] < h["target"] and not h["off"] and h["id"] not in have]
        items += [{"id": h["id"], "label": h["label"], "count": h["count"], "target": h["target"],
                   "body": f"{h['count']} of {h['target']} today" if h["target"] > 1 else "not done yet today"} for h in left]
        if items:
            title = "still on today's list"
    for i in items:
        print(f"{i['label']}: {i['body']}")
    if items and not dry:
        show(title, items)
    if not dry:
        save(SENT, sent)


def state():
    items = sorted_shelf()
    have = {books.base(i["title"]) for i in items}
    recs = books.load()
    return {"shelf": with_notes(i for i in items if i["status"] != "queued"), "queue": with_notes(queued(items)),
            "refill": next((i["title"] for i in items if i.get("refill")), None),
            "recs": {"busy": books.busy(recs), "at": recs.get("at", 0), "error": recs.get("error"),
                     "items": [{**r, "fresh": sum(books.base(b) not in have for b in r["books"])} for r in recs.get("items", [])]},
            "watch": videos.today(os.path.realpath(__file__)),
            "habits": habits_today(), "log": log_today(), "date": date.today().isoformat()}


def main(a):
    cmd = a[0] if a else "state"
    if cmd == "remind":
        if "--dry-run" not in a:
            log_sync()
        remind(dry="--dry-run" in a)
        return
    if cmd == "search":
        print(json.dumps(search(unb64(a[1]).strip(), int(a[2]) if len(a) > 2 else 1)))
        return
    if cmd == "videos-fill":
        videos.fill([i["title"] for i in queued(shelf())])
        return
    if cmd.startswith("note-"):
        note_command(cmd, a[1], a[2])
    elif cmd.startswith("video-"):
        videos.command(cmd, [a[1]] + ([unb64(a[2])] if len(a) > 2 else []))
    elif cmd == "recommend-run":
        books.run([i["title"] for i in shelf()])
        return
    elif cmd == "bulk":
        bulk(unb64(a[1]))
    elif cmd == "start":
        start_book(a[1])
    elif cmd == "refill-skip":
        refill_skip()
    elif cmd == "recommend":
        books.start(os.path.realpath(__file__))
    elif cmd in ("rec-queue", "rec-open"):
        found = books.load().get("items", [])
        n = int(a[1])
        if 0 <= n < len(found):
            if cmd == "rec-queue":
                bulk("\n".join(found[n]["books"]))
            elif books.valid(found[n]):
                subprocess.run(["/usr/bin/open", found[n]["url"]])
    elif cmd == "add":
        add(json.loads(unb64(a[1])))
    elif cmd == "set":
        set_field(a[1], a[2], a[3])
    elif cmd == "remove":
        save(SHELF, [i for i in shelf() if i["id"] != a[1]])
    elif cmd == "habit-set":
        habit_set(a[1], a[2])
    elif cmd == "habit-add":
        habit_add(json.loads(unb64(a[1])))
    elif cmd == "habit-update":
        habit_update(a[1], json.loads(unb64(a[2])))
    elif cmd == "habit-tick":
        habit_tick(a[1])
    elif cmd == "snooze":
        snooze(a[1], a[2])
    elif cmd == "log-sync":
        log_sync(every=0)
    elif cmd == "habit-remove":
        habit_remove(a[1])
    publish.publish(with_notes(shelf()), videos.public())
    print(json.dumps(state(), ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1:])

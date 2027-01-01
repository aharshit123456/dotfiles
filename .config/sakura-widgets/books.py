"""Bulk add, "what to read next" ranking and new-book recommendations for the reading shelf (used by shelf.py).

Recommendations: Blinkit and Zepto refuse plain scripts, so a headless `claude -p` with web search as its
only tool looks for book sets in the order Blinkit, Zepto, Amazon. Runs only when asked (uses Claude plan
usage), takes a few minutes, cached in ~/.local/share/sakura-widgets/recs.json.
"""
import json, os, re, subprocess, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HOME = os.path.expanduser("~")
RECS = os.path.join(HOME, ".local/share/sakura-widgets/recs.json")
STORES = {"blinkit": "blinkit.com", "zepto": "zepto.com", "amazon": "amazon.in", "flipkart": "flipkart.com"}  # priority order
PAGES = re.compile(r"\s*[-–—(,]*\s*(\d{2,4})\s*(?:pages?|pp)\)?\s*$", re.I)


def norm(title):
    return re.sub(r"[^\w]+", "", title.lower())


def base(title):
    """Title without the ' — Author' part, for matching against store listings."""
    return norm(title.split(" — ")[0])


def parse_list(text):
    """One book per line (or ';'). Accepts pasted bullet lists such as '• Antigone – 76 pages'."""
    out, seen = [], set()
    for line in re.split(r"[\n;•]", text):
        line = re.sub(r"^\s*(?:[*·▪‣-]|\d{1,3}[.)])\s+", "", line).strip()
        m = PAGES.search(line)
        total = int(m.group(1)) if m else None
        title = " ".join((line[:m.start()] if m else line).split()).strip(" -–—")[:120]
        if title and norm(title) not in seen:
            seen.add(norm(title))
            out.append({"title": title, "total": total})
    return out[:500]


def score(title):
    """Open Library rating, pulled towards 3.8 when few people voted. 0 if unknown."""
    url = "https://openlibrary.org/search.json?" + urllib.parse.urlencode(
        {**dict(zip(("title", "author"), title.split(" — ", 1))), "limit": 1, "fields": "ratings_average,ratings_count"})
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "sakura-desktop-widget"})
        d = json.load(urllib.request.urlopen(req, timeout=8))["docs"][0]
        n, avg = d.get("ratings_count") or 0, d.get("ratings_average") or 0
        return round((avg * n + 3.8 * 20) / (n + 20), 3) if n else 0
    except Exception:
        return 0


def scores(titles):
    with ThreadPoolExecutor(5) as ex:
        return list(ex.map(score, titles))


def load():
    try:
        with open(RECS) as f:
            return json.load(f)
    except Exception:
        return {"items": [], "at": 0}


def store(data):
    os.makedirs(os.path.dirname(RECS), exist_ok=True)
    with open(RECS + ".tmp", "w") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(RECS + ".tmp", RECS)


def busy(d):
    return time.time() - d.get("started", 0) < 560


def valid(item):
    try:
        key = str(item["store"]).lower()
        u = urllib.parse.urlparse(str(item["url"]))
        host = (u.hostname or "").removeprefix("www.")
        books = [" ".join(str(b).split())[:120] for b in item.get("books") or [] if str(b).strip()]
        if u.scheme != "https" or host != STORES[key] or len(books) < 2 or not re.search(r"\d", str(item.get("price") or "")):
            return None
        return {"store": key, "name": str(item["name"])[:120], "url": str(item["url"]),
                "price": "₹" + re.sub(r"(?i)rs\.?|inr|₹|\s", "", str(item["price"]))[:14], "books": books[:40]}
    except Exception:
        return None


def start(script):
    """Kick off the search in the background so the widget does not wait on it."""
    d = load()
    if busy(d):
        return
    store({**d, "started": time.time(), "error": None})
    subprocess.Popen(["/opt/homebrew/bin/python3", "-I", script, "recommend-run"], stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


def run(owned):
    prompt = (
        "Find book combos and box sets (2 or more books) that can be bought in India right now, with their prices. Search blinkit.com first, then "
        "zeptonow.com / zepto.com, then amazon.in, then flipkart.com. Only combos with a price shown. Run many searches. "
        f"The reader likes philosophy, literature and classics. Already owned, do not suggest sets made of these: {'; '.join(owned)[:16000]}. "
        'Reply with ONLY a JSON array of 20 to 35 objects {"store":"blinkit"|"zepto"|"amazon"|"flipkart","name","url","price",'
        '"books":[titles]}, best first within each store. Only include listings whose URL appeared in search results; '
        "price in rupees.")
    env = {k: v for k, v in os.environ.items() if k != "CLAUDECODE"}
    env["PATH"] = "/opt/homebrew/bin:" + env.get("PATH", "/usr/bin:/bin")
    old = load()
    try:
        cwd = os.path.join(HOME, ".cache/sakura-widgets/recs")
        os.makedirs(cwd, exist_ok=True)
        out = subprocess.run(["/opt/homebrew/bin/claude", "-p", prompt, "--model", "sonnet", "--tools", "WebSearch",
                              "--allowedTools", "WebSearch", "--strict-mcp-config", "--setting-sources", "",
                              "--no-session-persistence"], cwd=cwd, env=env, capture_output=True, text=True, timeout=480)
        raw = out.stdout[out.stdout.index("["):out.stdout.rindex("]") + 1]
        items = [v for v in map(valid, json.loads(raw)) if v]
        if not items:
            raise ValueError("no listings")
        items = list({i["url"]: i for i in [*filter(None, map(valid, old.get("items", []))), *items]}.values())
        items.sort(key=lambda i: list(STORES).index(i["store"]))
        items = items[:60]
        store({"items": items, "at": int(time.time()), "started": 0, "error": None})
    except Exception as e:
        store({**old, "started": 0, "error": f"search failed ({type(e).__name__}), try again"})

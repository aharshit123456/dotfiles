"""Three-tab feed for the Sakura 'feed' widget: AI papers, programming news, daily news.

  papers  Hugging Face Daily Papers (via papers.py, cached 1 h)
  tech    Hacker News front page + Lobsters hottest, interleaved
  news    India (The Hindu, Indian Express) + world (BBC, Al Jazeera), interleaved, newest first

Each tab is fetched at most every 15 min and falls back to its last good result when offline.
config.json: "feed_count": 20 (items per tab)
"""
import email.utils, json, os, subprocess, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

HOME = os.path.expanduser("~")
CFG = os.path.join(HOME, ".config/sakura-widgets/config.json")
CACHE_DIR = os.path.join(HOME, ".cache/sakura-widgets")
PAPERS = os.path.join(HOME, ".config/sakura-widgets/papers.py")
TTL = 15 * 60
UA = {"User-Agent": "sakura-desktop-widget"}

NEWS = [  # (region, source, rss)
    ("in", "The Hindu", "https://www.thehindu.com/news/national/feeder/default.rss"),
    ("in", "Indian Express", "https://indianexpress.com/section/india/feed/"),
    ("world", "BBC", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("world", "Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
]


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=12).read()


def domain(url):
    d = urllib.parse.urlparse(url or "").netloc
    return d[4:] if d.startswith("www.") else d


def interleave(*lists):
    out = []
    for i in range(max(map(len, lists), default=0)):
        out += [l[i] for l in lists if i < len(l)]
    return out


def tech(n):
    hn, lo = [], []
    try:
        hits = json.loads(get("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40"))["hits"]
        hits.sort(key=lambda h: -(h.get("points") or 0))
        for h in hits:
            item = f"https://news.ycombinator.com/item?id={h['objectID']}"
            hn.append({"title": h["title"], "url": h.get("url") or item, "score": h.get("points") or 0,
                       "badge": "HN", "sub": " · ".join(x for x in [domain(h.get("url")), f"{h.get('num_comments') or 0} comments"] if x)})
    except Exception:
        pass
    try:
        for s in json.loads(get("https://lobste.rs/hottest.json")):
            lo.append({"title": s["title"], "url": s.get("url") or s["short_id_url"], "score": s.get("score", 0),
                       "badge": "LOB", "sub": " · ".join(x for x in [", ".join(s.get("tags", [])[:3]), f"{s.get('comment_count', 0)} comments"] if x)})
    except Exception:
        pass
    if not hn and not lo:
        raise RuntimeError("tech feeds unreachable")
    return dedupe(interleave(hn, lo))[:n]


def rss(region, source, url):
    items = []
    for it in ET.fromstring(get(url)).iter("item"):
        title, link = (it.findtext("title") or "").strip(), (it.findtext("link") or "").strip()
        if not title or not link:
            continue
        try:
            ts = email.utils.parsedate_to_datetime(it.findtext("pubDate")).timestamp()
        except Exception:
            ts = 0
        items.append({"title": title, "url": link, "badge": "IN" if region == "in" else "WORLD",
                      "source": source, "ts": ts, "region": region})
    return items


def news(n):
    with ThreadPoolExecutor(len(NEWS)) as ex:
        res = list(ex.map(lambda f: _safe(rss, *f), NEWS))
    india = sorted([i for r in res[:2] for i in r], key=lambda i: -i["ts"])
    world = sorted([i for r in res[2:] for i in r], key=lambda i: -i["ts"])
    if not india and not world:
        raise RuntimeError("news feeds unreachable")
    return dedupe(interleave(india, world))[:n]


def dedupe(items):
    """Drop repeats of the same story (same link, or same title ignoring punctuation)."""
    seen, out = set(), []
    for i in items:
        keys = {"".join(c for c in i["title"].lower() if c.isalnum())[:50], i["url"].split("?")[0].rstrip("/")}
        if not keys & seen:
            seen |= keys; out.append(i)
    return out


def _safe(f, *a):
    try:
        return f(*a)
    except Exception:
        return []


def cached(name, fetch, n):
    path = os.path.join(CACHE_DIR, f"feed-{name}.json")
    try:
        c = json.load(open(path))
        if time.time() - c["fetched"] < TTL and c.get("n") == n:
            return c
    except Exception:
        c = None
    try:
        c = {"items": fetch(n), "fetched": int(time.time()), "n": n, "stale": False}
        json.dump(c, open(path, "w"))
    except Exception:
        if c is None:
            try:
                c = json.load(open(path))
            except Exception:
                c = {"items": []}
        c["stale"] = True
    return c


def papers():
    try:
        d = json.loads(subprocess.run([sys.executable, "-I", PAPERS], capture_output=True, text=True, timeout=30).stdout)
    except Exception:
        return {"items": [], "stale": True}
    return {"stale": d.get("stale", False), "items": [
        {"title": p["title"], "url": p["url"], "score": p["upvotes"], "badge": "",
         "sub": " · ".join(x for x in [p.get("org") or p.get("authors"), f"{p['comments']} comments" if p.get("comments") else ""] if x)}
        for p in d.get("items", [])]}


def main():
    os.makedirs(CACHE_DIR, exist_ok=True)
    try:
        n = int(json.load(open(CFG)).get("feed_count", 20))
    except Exception:
        n = 20
    with ThreadPoolExecutor(3) as ex:
        p, t, w = ex.submit(papers), ex.submit(cached, "tech", tech, n), ex.submit(cached, "news", news, n)
        tabs = [dict(id="papers", label="papers", source="hugging face", **p.result()),
                dict(id="tech", label="tech", source="hn · lobsters", **t.result()),
                dict(id="news", label="news", source="india · world", **w.result())]
    print(json.dumps({"tabs": tabs}))


if __name__ == "__main__":
    main()

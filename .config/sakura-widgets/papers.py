"""Trending AI/ML papers for the Sakura 'papers' widget (Hugging Face Daily Papers, ranked by upvotes).
config.json:  "papers_count": 5, "papers_days": 3, "papers_keywords": ["agent", "speech"]  (keywords optional)
The window counts back from the newest published batch, so quiet weekends don't empty it.
Hits the API at most once an hour; falls back to the last good result offline."""
import json, os, time, urllib.request
from datetime import datetime, timedelta, timezone

HOME = os.path.expanduser("~")
CFG = os.path.join(HOME, ".config/sakura-widgets/config.json")
CACHE = os.path.join(HOME, ".cache/sakura-widgets/papers.json")


def main():
    cfg = {}
    try: cfg = json.load(open(CFG))
    except Exception: pass
    count, days = int(cfg.get("papers_count", 5)), int(cfg.get("papers_days", 3))
    kws = [k.lower() for k in cfg.get("papers_keywords", [])]
    try:
        c = json.load(open(CACHE))
        if time.time() - c.get("fetched", 0) < 3600 and c.get("key") == [count, days, kws]:
            print(json.dumps(c)); return
    except Exception:
        pass
    try:
        req = urllib.request.Request("https://huggingface.co/api/daily_papers?limit=100",
                                     headers={"User-Agent": "sakura-desktop-widget"})
        data = json.load(urllib.request.urlopen(req, timeout=15))
        newest = max((datetime.fromisoformat(d["publishedAt"].replace("Z", "+00:00")) for d in data),
                     default=datetime.now(timezone.utc))
        # HF skips weekends/holidays: count the window back from the newest batch, not from now
        cutoff = min(datetime.now(timezone.utc), newest) - timedelta(days=days)
        items = []
        for d in data:
            p = d["paper"]
            when = datetime.fromisoformat(d["publishedAt"].replace("Z", "+00:00"))
            text = (d["title"] + " " + d.get("summary", "")).lower()
            if when < cutoff or (kws and not any(k in text for k in kws)):
                continue
            org = (d.get("organization") or p.get("organization") or {}).get("fullname") or ""
            authors = [a.get("name", "") for a in p.get("authors", [])]
            items.append({"id": p["id"], "title": d["title"], "upvotes": p.get("upvotes", 0),
                          "comments": d.get("numComments", 0), "org": org,
                          "authors": authors[0] + (" et al." if len(authors) > 1 else "") if authors else "",
                          "url": f"https://huggingface.co/papers/{p['id']}"})
        items.sort(key=lambda i: -i["upvotes"])
        out = {"items": items[:count], "fetched": int(time.time()), "key": [count, days, kws], "stale": False}
        json.dump(out, open(CACHE, "w"))
    except Exception as e:
        try:
            out = json.load(open(CACHE)); out["stale"] = True
        except Exception:
            out = {"items": [], "error": str(e)[:100], "stale": True}
    print(json.dumps(out))


if __name__ == "__main__":
    main()

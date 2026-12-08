"""Anime airing countdown for the Übersicht 'Sakura' widget.
With "anilist_user" set in config.json: your Watching list (only shows with a next episode).
Without it: the most popular shows airing this season. Falls back to the last good result offline."""
import json, os, sys, time, urllib.request

HOME = os.path.expanduser("~")
CFG = os.path.join(HOME, ".config/sakura-widgets/config.json")
CACHE = os.path.join(HOME, ".cache/sakura-widgets/anime.json")

FIELDS = "id title { romaji english } coverImage { medium color } siteUrl nextAiringEpisode { episode airingAt } episodes"
Q_USER = """query($u:String){ MediaListCollection(userName:$u, type:ANIME, status_in:[CURRENT,PLANNING,REPEATING]) {
  lists { entries { progress status media { %s } } } } }""" % FIELDS
Q_TOP = """query{ Page(perPage:20){ media(status:RELEASING, type:ANIME, sort:[POPULARITY_DESC], format_in:[TV,ONA]) { %s } } }""" % FIELDS


def gql(query, variables=None):
    req = urllib.request.Request("https://graphql.anilist.co",
        data=json.dumps({"query": query, "variables": variables or {}}).encode(),
        headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "sakura-desktop-widget"})
    with urllib.request.urlopen(req, timeout=12) as r:
        return json.load(r)["data"]


def item(m, progress=None, status=None):
    n = m.get("nextAiringEpisode") or {}
    return {"title": m["title"].get("english") or m["title"]["romaji"], "cover": m["coverImage"]["medium"],
            "color": m["coverImage"].get("color"), "url": m["siteUrl"], "ep": n.get("episode"),
            "airingAt": n.get("airingAt"), "episodes": m.get("episodes"), "progress": progress, "status": status}


def main():
    cfg = {}
    try: cfg = json.load(open(CFG))
    except Exception: pass
    user = (cfg.get("anilist_user") or "").strip()
    limit = int(cfg.get("anime_count", 5))
    # The widget refreshes every minute for the countdown; only hit AniList every 10 minutes.
    try:
        c = json.load(open(CACHE))
        if time.time() - c.get("fetched", 0) < 600 and c.get("user", "") == user and not c.get("stale"):
            print(json.dumps(c)); return
    except Exception:
        pass
    try:
        if user:
            data = gql(Q_USER, {"u": user})
            items = [item(e["media"], e["progress"], e["status"])
                     for l in data["MediaListCollection"]["lists"] for e in l["entries"]]
            # watching first, then planned
            items.sort(key=lambda i: (i["status"] != "CURRENT", i["airingAt"] or 1e18))
        else:
            items = [item(m) for m in gql(Q_TOP)["Page"]["media"]]
            items.sort(key=lambda i: i["airingAt"] or 1e18)
        items = [i for i in items if i["airingAt"]][:limit]
        out = {"mode": "user" if user else "season", "user": user, "items": items, "fetched": int(time.time()), "stale": False}
        json.dump(out, open(CACHE, "w"))
    except Exception as e:
        try:
            out = json.load(open(CACHE)); out["stale"] = True
        except Exception:
            out = {"mode": "error", "items": [], "error": str(e)[:120], "stale": True}
    print(json.dumps(out))


if __name__ == "__main__":
    main()

"""Synced lyrics for whatever Spotify is playing, for the Übersicht 'lyrics' widget.

Prints JSON: {"state", "id", "pos", "lines": [[seconds, text], ...], "approx"}  or {} when nothing is playing.
Synced (timestamped) lyrics when LRCLIB has them; otherwise plain lyrics spread over the song ("approx").
Lyrics come from LRCLIB (lrclib.net, free/open, no key); only the track title, artist, album and
length are sent. Each song is cached in ~/.cache/sakura-widgets/lyrics/ so it's fetched once.
Never launches Spotify.
"""
import json, os, re, subprocess, time, urllib.parse, urllib.request

CACHE = os.path.expanduser("~/.cache/sakura-widgets/lyrics")
UA = {"User-Agent": "sakura-desktop-widget (personal)"}
SP = '''if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    return (player state as string) & tab & id of current track & tab & name of current track & tab & artist of current track & tab & album of current track & tab & duration of current track & tab & player position
  end tell
end if'''


def spotify():
    out = subprocess.run(["osascript", "-e", SP], capture_output=True, text=True, timeout=5).stdout.rstrip("\n")
    f = out.split("\t")
    if len(f) < 7:
        return None
    state, tid, name, artist, album, dur, pos = f[:7]
    return {"state": state, "id": tid, "name": name, "artist": artist, "album": album,
            "dur": float(dur) / 1000, "pos": float(pos.replace(",", "."))}


def parse(lrc):
    lines = []
    for raw in lrc.splitlines():
        stamps = re.findall(r"\[(\d+):(\d+(?:\.\d+)?)\]", raw)
        text = re.sub(r"\[[^\]]*\]", "", raw).strip()
        for m, s in stamps:
            lines.append([round(int(m) * 60 + float(s), 2), text])
    return sorted(lines)


def spread(plain, dur):
    """No timestamps: spread the lines evenly over the song (skipping a short intro/outro)."""
    rows = [l.strip() for l in plain.splitlines()]
    rows = [r for r in rows if r and not re.fullmatch(r"\[.*\]|\(.*\)", r)]
    if not rows:
        return []
    a, b = dur * 0.08, dur * 0.94
    step = (b - a) / len(rows)
    return [[round(a + k * step, 2), r] for k, r in enumerate(rows)]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=8) as r:
        return json.load(r)


def fetch(t):
    base = "https://lrclib.net/api/"
    q = {"track_name": t["name"], "artist_name": t["artist"], "album_name": t["album"], "duration": round(t["dur"])}
    plain = ""
    try:
        d = get(base + "get?" + urllib.parse.urlencode(q))
        if d.get("syncedLyrics"):
            return parse(d["syncedLyrics"]), bool(d.get("instrumental")), False
        if d.get("instrumental"):
            return [], True, False
        plain = d.get("plainLyrics") or ""
    except Exception:
        pass
    # fuzzy fallback: search, keep synced results, closest length wins
    title = re.sub(r"\s*[\(\[-].*(remaster|version|edit|mix|from).*$", "", t["name"], flags=re.I)
    artist = re.split(r",|&| feat\.| x ", t["artist"])[0].strip()
    try:
        res = get(base + "search?" + urllib.parse.urlencode({"track_name": title, "artist_name": artist}))
    except Exception:
        return (spread(plain, t["dur"]), False, True) if plain else (None, False, False)
    synced = [d for d in res if d.get("syncedLyrics")]
    synced.sort(key=lambda d: abs((d.get("duration") or 0) - t["dur"]) if d.get("duration") else 99)
    if synced and (not synced[0].get("duration") or abs(synced[0]["duration"] - t["dur"]) <= 6):
        return parse(synced[0]["syncedLyrics"]), False, False
    if not plain:
        close = [d for d in res if d.get("plainLyrics") and abs((d.get("duration") or 0) - t["dur"]) <= 6]
        plain = close[0]["plainLyrics"] if close else ""
    return (spread(plain, t["dur"]), False, True) if plain else ([], False, False)


def main():
    try:
        t = spotify()
    except Exception:
        t = None
    if not t:
        print("{}"); return
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9]", "_", t["id"]) + ".json")
    entry = None
    if os.path.exists(path):
        entry = json.load(open(path))
        if not entry["lines"] and time.time() - entry.get("at", 0) > 86400:   # retry misses after a day
            entry = None
    if entry is None:
        lines, instrumental, approx = fetch(t)
        if lines is None:                      # offline: don't cache, try again next refresh
            lines, instrumental = [], False
        else:
            entry = {"lines": lines, "instrumental": instrumental, "approx": approx, "at": time.time()}
            json.dump(entry, open(path, "w"), ensure_ascii=False)
        entry = entry or {"lines": lines, "instrumental": instrumental, "approx": approx}
    print(json.dumps({"state": t["state"], "id": t["id"], "pos": t["pos"], "dur": t["dur"],
                      "lines": entry["lines"], "instrumental": entry.get("instrumental", False),
                      "approx": entry.get("approx", False)}, ensure_ascii=False))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Anime auto-status for Discord (Vesktop).

Every 15 s: asks macOS what is playing (via fastfetch), and if the title looks like an anime
episode ("... Episode 10 ...", "[Group] Show - 10 (1080p)"), shows
    Watching <Show>  ·  Episode 10 [/ 12]  ·  poster from AniList
on your Discord profile. Paused for > 10 min, or nothing playing: status cleared.
The site name is never shown. Nothing is sent anywhere except the show title to AniList (for the poster).

Setup: put the Application ID of a Discord app in ~/.config/sakura-widgets/anime-rpc.id
Runs as the launchd agent com.sakura.anime-rpc. Pause it:  touch ~/.cache/sakura-widgets/anime-rpc.off
"""
import json, os, re, socket, struct, subprocess, sys, time, urllib.request, uuid

HOME = os.path.expanduser("~")
ID_FILE = f"{HOME}/.config/sakura-widgets/anime-rpc.id"
CACHE = f"{HOME}/.cache/sakura-widgets"
POSTERS = f"{CACHE}/anime-rpc-anilist.json"
OFF = f"{CACHE}/anime-rpc.off"
POLL, PAUSE_CLEAR = 10, 600

EP_PATTERNS = [
    re.compile(r"^(?P<title>.+?)\s*(?:[-–|:]\s*)?(?:episode|ep\.?|e)\s*(?P<ep>\d{1,4})\b", re.I),
    re.compile(r"^(?:\[[^\]]*\]\s*)?(?P<title>.+?)\s+-\s+(?P<ep>\d{1,4})(?:v\d)?\s*(?:[\[(]|$)"),  # [Group] Show - 10 (1080p)
]
# Streaming-site titles with no episode in them ("Watch Overgeared Anime Online | Anikoto"); the episode then
# has to come from the tab's address (…/ep-11), otherwise nothing is shown.
SITE_TITLE = re.compile(r"^watch\s+(?P<title>.+?)\s+(?:anime\s+)?(?:online|free|(?:eng(?:lish)?\s+)?(?:sub|dub)\b)", re.I)
JUNK = re.compile(r"\b(watch|anime|online|free|sub(bed)?|dub(bed)?|english|eng|hd|full|stream(ing)?|in|for)\b", re.I)


def now_playing():
    try:
        out = subprocess.run(["/opt/homebrew/bin/fastfetch", "--structure", "Media", "--format", "json"],
                             capture_output=True, text=True, timeout=10).stdout
        r = json.loads(out)[0].get("result") or {}
        song = r.get("song") or {}
        player = (r.get("player") or {}).get("id") or ""
        return song.get("name") or "", song.get("status") or "", song.get("length") or 0, song.get("position") or 0, player
    except Exception:
        return "", "", 0, 0, ""


CHROMIUM = {"com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac", "company.thebrowser.Browser"}
NEVER = {"com.apple.Safari"}  # Safari can't say which windows are private, so never show Safari media


def private_tab_titles(bundle_id):
    """Titles of tabs in incognito/private windows, or None if we can't tell (then we stay quiet)."""
    script = (f'if application id "{bundle_id}" is running then\n'
              f'  tell application id "{bundle_id}" to get title of every tab of (every window whose mode is "incognito")\n'
              'end if')
    try:
        r = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=5)
        if r.returncode != 0:
            return None
        return [t.strip().lower() for t in r.stdout.split(",") if t.strip()]
    except Exception:
        return None


URL_EP = re.compile(r"(?:^|[/_?&#.-])(?:ep|episode|e)[-_=/]?(\d{1,4})(?=$|[/?&#._-])", re.I)


def tab_url(player, name):
    """Address of the (normal-window) tab whose title matches what's playing; '' if none."""
    if player not in CHROMIUM:
        return ""
    t = name.replace("\\", "\\\\").replace('"', '\\"')
    script = (f'if application id "{player}" is running then\n'
              f'  tell application id "{player}"\n'
              f'    repeat with w in (every window whose mode is not "incognito")\n'
              f'      repeat with tb in (tabs of w)\n'
              f'        if title of tb is "{t}" then return URL of tb\n'
              f'      end repeat\n'
              f'    end repeat\n'
              f'  end tell\n'
              'end if')
    try:
        return subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:
        return ""


def episode_from_url(url):
    """Sites often leave a stale episode in the page title; the address is more reliable (…/ep-2)."""
    from urllib.parse import urlsplit
    u = urlsplit(url)
    m = URL_EP.findall(u.path + "?" + u.query + "#" + u.fragment)
    return int(m[-1]) if m else None


def is_private(player, name, title):
    if player in NEVER:
        return True
    if player in CHROMIUM:
        tabs = private_tab_titles(player)
        if tabs is None:
            return True                      # couldn't check -> treat as private
        n, t = name.lower(), (title or "").lower()
        return any(n[:40] in tab or (t and t in tab) for tab in tabs)
    return False                             # IINA, VLC, mpv, ...


def parse(name):
    name = re.sub(r"\s+-\s+[^-]+$", "", name) if re.search(r"episode|\bep\b", name, re.I) else name  # drop "- Site"
    name = re.sub(r"\.(mkv|mp4|avi|webm)$", "", name, flags=re.I)
    for pat in EP_PATTERNS:
        m = pat.search(name)
        if m:
            title = JUNK.sub(" ", m.group("title"))
            title = re.sub(r"\s{2,}", " ", title).strip(" -–|:")
            if len(title) >= 2:
                return title, int(m.group("ep"))
    m = SITE_TITLE.search(name)
    if m:
        title = re.sub(r"\s{2,}", " ", JUNK.sub(" ", m.group("title"))).strip(" -–|:")
        if len(title) >= 2:
            return title, None                 # caller must find the episode in the URL
    return None, None


def anilist(title):
    cache = json.load(open(POSTERS)) if os.path.exists(POSTERS) else {}
    if title in cache:
        return cache[title]
    q = ("query($s:String){Media(search:$s,type:ANIME){title{english romaji} episodes siteUrl "
         "coverImage{large}}}")
    info = {}
    try:
        req = urllib.request.Request("https://graphql.anilist.co", method="POST",
                                     data=json.dumps({"query": q, "variables": {"s": title}}).encode(),
                                     headers={"Content-Type": "application/json", "Accept": "application/json",
                                              "User-Agent": "sakura-anime-rpc/1.0"})
        m = json.load(urllib.request.urlopen(req, timeout=8))["data"]["Media"]
        info = {"name": m["title"]["english"] or m["title"]["romaji"], "episodes": m["episodes"],
                "poster": m["coverImage"]["large"], "url": m["siteUrl"]}
    except Exception:
        pass
    if info:                                   # never cache a failed lookup
        cache[title] = info
        os.makedirs(CACHE, exist_ok=True)
        json.dump(cache, open(POSTERS, "w"))
    return info


class RPC:
    def __init__(self, client_id):
        self.client_id, self.sock = client_id, None

    def _send(self, op, payload):
        data = json.dumps(payload).encode()
        self.sock.sendall(struct.pack("<II", op, len(data)) + data)
        hdr = self.sock.recv(8)
        if len(hdr) == 8:
            _, n = struct.unpack("<II", hdr)
            self.sock.recv(n)

    def connect(self):
        tmp = os.environ.get("TMPDIR") or "/tmp"
        for i in range(10):
            path = os.path.join(tmp, f"discord-ipc-{i}")
            if os.path.exists(path):
                s = socket.socket(socket.AF_UNIX)
                s.settimeout(5)
                try:
                    s.connect(path)
                    self.sock = s
                    self._send(0, {"v": 1, "client_id": self.client_id})
                    return True
                except OSError:
                    s.close()
        self.sock = None
        return False

    def activity(self, act):
        if not self.sock and not self.connect():
            return
        try:
            self._send(1, {"cmd": "SET_ACTIVITY", "args": {"pid": os.getpid(), "activity": act},
                           "nonce": str(uuid.uuid4())})
        except OSError:
            self.sock = None


WIDGET = f"{CACHE}/now-watching.json"


def write_widget(state):
    """Same privacy rules as Discord: the desktop widget only ever sees what Discord would."""
    os.makedirs(CACHE, exist_ok=True)
    tmp = WIDGET + ".tmp"
    json.dump(state, open(tmp, "w"))
    os.replace(tmp, WIDGET)


def main():
    if not os.path.exists(ID_FILE):
        sys.exit(f"Put your Discord Application ID in {ID_FILE}")
    rpc = RPC(open(ID_FILE).read().strip())
    shown, paused_since = None, None
    while True:
        name, status, length, pos, player = ("", "", 0, 0, "") if os.path.exists(OFF) else now_playing()
        title, ep = parse(name) if name else (None, None)
        if title and is_private(player, name, title):
            title = None
        if title:
            ep = episode_from_url(tab_url(player, name)) or ep
            if ep is None:                     # site-style title and no episode in the address: not an episode
                title = None
        act, widget = None, {}
        if title:
            paused_since = (paused_since or time.time()) if status == "Paused" else None
            if not (paused_since and time.time() - paused_since > PAUSE_CLEAR):
                info = anilist(title)
                show = info.get("name") or title
                total = info.get("episodes")
                act = {"type": 3, "details": show[:120],
                       "state": f"Episode {ep}" + (f" of {total}" if total else "") + (" · paused" if status == "Paused" else ""),
                       "assets": {"large_image": info["poster"], "large_text": show[:120]} if info.get("poster") else {},
                       "instance": False}
                if status != "Paused" and length and pos:
                    start = int(time.time() - pos / 1000)
                    act["timestamps"] = {"start": start, "end": start + int(length / 1000)}
                if info.get("url"):
                    act["buttons"] = [{"label": "AniList", "url": info["url"]}]
                widget = {"at": int(time.time() * 1000), "state": "paused" if status == "Paused" else "playing",
                          "show": show, "ep": ep, "total": total, "poster": info.get("poster") or "",
                          "pos": pos / 1000 if pos else 0, "len": length / 1000 if length else 0}
        write_widget(widget)
        key = json.dumps(act, sort_keys=True, default=str) if act else None
        key_cmp = re.sub(r'"timestamps": \{[^}]*\}', "", key) if key else None
        if key_cmp != shown:
            rpc.activity(act)  # None clears the status
            shown = key_cmp
        time.sleep(POLL)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        n = now_playing()
        t, e = parse(n[0]) if n[0] else (None, None)
        priv = is_private(n[4], n[0], t) if t else None
        if t and not priv:
            url_ep = episode_from_url(tab_url(n[4], n[0]))
            e = url_ep or e
        print({"playing": n[0], "player": n[4], "status": n[1], "parsed_title": t, "episode": e,
               "private_skip": priv, "anilist": anilist(t) if t and not priv else None})
    else:
        main()

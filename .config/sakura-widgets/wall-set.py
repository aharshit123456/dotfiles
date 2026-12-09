#!/usr/bin/env python3
"""Set one wallpaper on EVERY Space and display, then reload macOS's WallpaperAgent.

The NSWorkspace / System Events APIs only change the Space of whichever app calls them
(e.g. a full-screen terminal's own Space), so we edit the wallpaper store directly.

  wall-set.py set /path/to/image      -> apply everywhere
  wall-set.py get                     -> print the image on the normal desktop Space
"""
import datetime, os, pathlib, plistlib, shutil, subprocess, sys, urllib.parse

STORE = pathlib.Path.home() / "Library/Application Support/com.apple.wallpaper/Store/Index.plist"


def desktops(d):
    """Yield every 'Desktop' dict in the store."""
    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k == "Desktop" and isinstance(v, dict) and "Content" in v:
                    yield v
                else:
                    yield from walk(v)
    yield from walk(d)


def url_of(desk):
    for c in desk.get("Content", {}).get("Choices", []):
        cfg = c.get("Configuration") or b""
        if cfg[:6] == b"bplist":
            u = plistlib.loads(cfg).get("url", {}).get("relative", "")
            if u.startswith("file://"):
                return urllib.parse.unquote(urllib.parse.urlparse(u).path)
    return ""


def get():
    d = plistlib.load(open(STORE, "rb"))
    spaces = d.get("Spaces", {})
    main = spaces.get("") or {}           # '' = the ordinary desktop Space
    for desk in desktops(main):
        p = url_of(desk)
        if p:
            return p
    for desk in desktops(d.get("SystemDefault", {})):
        return url_of(desk)
    return ""


def set_all(img):
    img = os.path.abspath(img)
    cfg = plistlib.dumps({"type": "imageFile", "url": {"relative": pathlib.Path(img).as_uri()}},
                         fmt=plistlib.FMT_BINARY)
    backup = STORE.with_suffix(".plist.sakura-backup")
    if not backup.exists():
        shutil.copy2(STORE, backup)
    d = plistlib.load(open(STORE, "rb"))
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    n = 0
    for desk in desktops(d):
        desk["Content"]["Choices"] = [{"Provider": "com.apple.wallpaper.choice.image", "Files": [], "Configuration": cfg}]
        desk["Content"]["Shuffle"] = "$null"
        desk["LastSet"] = desk["LastUse"] = now
        n += 1
    tmp = STORE.with_suffix(".plist.tmp")
    with open(tmp, "wb") as f:
        plistlib.dump(d, f, fmt=plistlib.FMT_BINARY)
    os.replace(tmp, STORE)
    subprocess.run(["killall", "WallpaperAgent"], capture_output=True)   # launchd restarts it and it re-reads the store
    return n


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "get":
        print(get())
    elif len(sys.argv) == 3 and sys.argv[1] == "set":
        print(f"set on {set_all(sys.argv[2])} desktops")
    else:
        sys.exit(__doc__)

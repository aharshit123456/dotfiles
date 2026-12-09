#!/bin/zsh
# Next episode to air from the anime widget's cache (~/.cache/sakura-widgets/anime.json).
res=$(/usr/bin/python3 -I - <<'PY'
import json, os, time
try:
    items = json.load(open(os.path.expanduser("~/.cache/sakura-widgets/anime.json")))["items"]
except Exception:
    items = []
now = time.time()
up = sorted((i for i in items if i.get("airingAt") and i["airingAt"] > now), key=lambda i: i["airingAt"])
if up:
    i = up[0]; s = int(i["airingAt"] - now)
    d, h, m = s // 86400, s % 86400 // 3600, s % 3600 // 60
    eta = f"{d}d {h}h" if d else f"{h}h {m}m" if h else f"{m}m"
    import re
    title = re.sub(r"\s*Season\s+(\d+)", r" S\1", i["title"])            # "Season 2" -> "S2"
    title = title if len(title) <= 26 else title[:25].rstrip() + "…"
    print(f'{i["url"]}\t{eta} · {title} ep {i["ep"]}')
PY
)
url=${res%%$'\t'*}; label=${res#*$'\t'}
if [ "$1" = open ] || [ "$SENDER" = mouse.clicked ]; then [ -n "$url" ] && open "$url"; exit 0; fi
if [ -z "$res" ]; then sketchybar --set anime drawing=off; else sketchybar --set anime drawing=on label="$label"; fi

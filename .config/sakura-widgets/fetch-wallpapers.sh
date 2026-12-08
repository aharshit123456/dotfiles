#!/bin/zsh
# Download the wallpapers listed in wallhaven.txt into ~/Pictures/zed-anime/wallhaven (skips existing).
D=$HOME/Pictures/zed-anime/wallhaven; mkdir -p $D
grep -v '^#' ${0:A:h}/wallhaven.txt | while read name id; do
  [ -z "$id" ] && continue
  ls $D/$name-$id.* >/dev/null 2>&1 && continue
  url=$(curl -s "https://wallhaven.cc/api/v1/w/$id" | /usr/bin/python3 -c "import json,sys;print(json.load(sys.stdin)['data']['path'])")
  curl -s -o "$D/$name-$id.${url##*.}" "$url" && echo "got $name"
  sleep 1
done

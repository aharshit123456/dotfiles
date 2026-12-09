#!/bin/zsh
# @raycast.schemaVersion 1
# @raycast.title Search AniList
# @raycast.mode silent
# @raycast.packageName Sakura
# @raycast.icon 📺
# @raycast.argument1 { "type": "text", "placeholder": "anime or manga" }
open "https://anilist.co/search/anime?search=$(/usr/bin/python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1")"

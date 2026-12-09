#!/bin/zsh
# @raycast.schemaVersion 1
# @raycast.title Search Manga (MangaDex)
# @raycast.mode silent
# @raycast.packageName Sakura
# @raycast.icon 📖
# @raycast.argument1 { "type": "text", "placeholder": "manga title" }
open "https://mangadex.org/search?q=$(/usr/bin/python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1")"

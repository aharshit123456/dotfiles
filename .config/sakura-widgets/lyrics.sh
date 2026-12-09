#!/bin/zsh -f
# Lyrics widget backend: prints the cached lyrics JSON for the current Spotify track (no Python, ~0 CPU);
# on a cache miss (new song) runs lyrics.py once to fetch + cache it.
NOW=$HOME/.cache/sakura-widgets/spotify-now.txt
[ -f $NOW ] || { echo '{}'; exit 0; }
id=$(cut -f3 $NOW)
[[ -z "$id" || "$id" == off ]] && { echo '{}'; exit 0; }
f=$HOME/.cache/sakura-widgets/lyrics/${id//[^A-Za-z0-9]/_}.json
# cached hit: non-empty lyrics, or a miss newer than a day
if [ -s $f ] && { ! grep -q '"lines": \[\]' $f || [ -n "$(find $f -mtime -1)" ]; }; then cat $f; exit 0; fi
/opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/lyrics.py

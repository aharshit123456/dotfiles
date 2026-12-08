#!/bin/zsh
# Switch desktop wallpaper.  wall 3   -> 3rd image in ~/Pictures/zed-anime/wallhaven
#                            wall ~/path/to/image.png
#                            wall next / wall random / wall tick [minutes]
#                            wall      -> list the choices
D=$HOME/Pictures/zed-anime/wallhaven
files=("${(@f)$(ls -1 $D | sort)}")
if [ -z "$1" ]; then i=1; for f in $files; do echo "$i. $f"; i=$((i+1)); done; exit 0; fi
STATE=$HOME/.cache/sakura-widgets/wall-index
if [ "$1" = tick ]; then          # rotator: advance only if the last change is older than $2 minutes (default 30)
  mins=${2:-30}; last=$(stat -f %m $STATE 2>/dev/null || echo 0)
  (( $(date +%s) - last < mins * 60 )) && exit 0
  set -- next
fi
if [ "$1" = next ]; then          # cycle in order, remembering where we were
  i=$(( ($(cat $STATE 2>/dev/null || echo 0) % ${#files}) + 1 )); echo $i > $STATE; set -- $i
elif [ "$1" = random ]; then
  i=$(( RANDOM % ${#files} + 1 )); echo $i > $STATE; set -- $i
fi
if [[ "$1" == <-> ]]; then img="$D/${files[$1]}"; echo $1 > $STATE; else img="${1:a}"; fi
[ -f "$img" ] || { echo "no such image: $img"; exit 1; }
osascript -e "tell application \"System Events\" to tell every desktop to set picture to POSIX file \"$img\"" && echo "wallpaper -> $img"
# re-tune widget backdrops + Zed transparency/accent for this image
/opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/theme-sync.py "$img" >/dev/null 2>&1

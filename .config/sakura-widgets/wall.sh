#!/bin/zsh
# Switch desktop wallpaper.  wall 3                 -> 3rd image in the pool
#                            wall ~/path/to/image.png
#                            wall next | random | tick [minutes]
#                            wall private on|off|status   -> include ~/Pictures/zed-anime/private in the pool
#                            wall sync              -> re-tune widgets/Zed if the wallpaper changed (rotator runs this)
#                            wall now               -> print the current wallpaper path
#                            wall                   -> list the pool
# Pool = ~/Pictures/zed-anime/wallhaven (+ ~/Pictures/zed-anime/private when private is on).
SFW=$HOME/Pictures/zed-anime/wallhaven
PRIV=$HOME/Pictures/zed-anime/private
C=$HOME/.cache/sakura-widgets
STATE=$C/wall-index
FLAG=$C/private-on
mkdir -p $C

FAM=$HOME/Pictures/zed-anime/famcare
FAMFLAG=$C/famcare-on            # FamCare mode: only FamCare wallpapers, teal accent, no characters
FAMRESTORE=$C/famcare-restore    # what to put back when FamCare mode ends

pool() {
  if [ -f $FAMFLAG ]; then ls -1d $FAM/*(N.) | sort; return; fi
  ls -1d $SFW/*(N.) | sort
  [ -f $FLAG ] && ls -1d $PRIV/*(N.) | sort
}
files=("${(@f)$(pool)}")

# Writes the wallpaper into every Space + display (macOS APIs only change the caller's own Space,
# e.g. a full-screen terminal), then reloads WallpaperAgent. See wall-set.py.
set_wall() {
  /usr/bin/python3 -I $HOME/.config/sakura-widgets/wall-set.py set "$1" >/dev/null && echo "wallpaper -> ${1:t}"
  # re-tune widget backdrops + Zed transparency/accent for this image
  /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/theme-sync.py "$1" >/dev/null 2>&1
}

# What the normal desktop Space is showing (whoever changed it: this script, macOS auto-rotate, Settings)
current_wall() { /usr/bin/python3 -I $HOME/.config/sakura-widgets/wall-set.py get 2>/dev/null; }

# Lock screen safety (called by the spotify-listen helper on screensaver start / lock / unlock):
# the lock screen shows the desktop wallpaper, so a private image is swapped for a safe one while
# locked and put back on unlock. Rotation + sync pause while locked (flag ignored after 12 h if stale).
LOCKED=$C/locked; LOCKFROM=$C/locked-from
if [ "$1" = lock ]; then
  touch $LOCKED
  cur=$(current_wall)
  if [[ "$cur" == $PRIV/* ]] && [ ! -f $LOCKFROM ]; then
    echo "$cur" > $LOCKFROM
    safe=("${(@f)$(ls -1d $SFW/*(N.) | sort)}")
    /usr/bin/python3 -I $HOME/.config/sakura-widgets/wall-set.py set "${safe[$(( RANDOM % ${#safe} + 1 ))]}" >/dev/null
    echo "$(date +%H:%M:%S) lock: hid ${cur:t}" >> $C/tick.log
  fi
  exit 0
fi
if [ "$1" = unlock ]; then
  rm -f $LOCKED
  if [ -f $LOCKFROM ]; then
    prev=$(cat $LOCKFROM); rm -f $LOCKFROM
    if [ -f "$prev" ] && [ -f $FLAG ]; then
      /usr/bin/python3 -I $HOME/.config/sakura-widgets/wall-set.py set "$prev" >/dev/null
      echo "$(date +%H:%M:%S) unlock: restored ${prev:t}" >> $C/tick.log
    else   # private got switched off meanwhile: keep the safe one, re-tune widgets/Zed to it
      /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/theme-sync.py "$(current_wall)" >/dev/null 2>&1
    fi
  fi
  exit 0
fi
if [[ "$1" == (tick|sync) ]] && [ -n "$(find $LOCKED -mmin -720 2>/dev/null)" ]; then exit 0; fi

if [ "$1" = famcare ]; then
  mode=$2; [ "$mode" = toggle ] && { [ -f $FAMFLAG ] && mode=off || mode=on; }
  case "$mode" in
    on)
      [ -f $FAMFLAG ] && { echo "FamCare mode: already ON"; exit 0; }
      ls $FAM/*(N.) >/dev/null 2>&1 || { echo "no images in $FAM"; exit 1; }
      # remember the current look: wallpaper, private on/off, rotation position
      { current_wall; [ -f $FLAG ] && echo private-on || echo private-off; cat $STATE 2>/dev/null || echo 0; } > $FAMRESTORE
      rm -f $FLAG; touch $FAMFLAG
      echo "#03C4C9" > $C/accent-override        # FamCare aqua teal for widgets, Zed, prompt
      files=("${(@f)$(pool)}"); echo 1 > $STATE
      set_wall "${files[1]}"; echo "FamCare mode: ON";;
    off)
      [ -f $FAMFLAG ] || { echo "FamCare mode: already OFF"; exit 0; }
      rm -f $FAMFLAG $C/accent-override
      prev=""; if [ -f $FAMRESTORE ]; then
        r=("${(@f)$(cat $FAMRESTORE)}"); prev=${r[1]}
        [ "${r[2]}" = private-on ] && touch $FLAG
        echo ${r[3]:-0} > $STATE; rm -f $FAMRESTORE
      fi
      files=("${(@f)$(pool)}")
      [ -n "$prev" ] && [ -f "$prev" ] && set_wall "$prev" || set_wall "${files[1]}"
      echo "FamCare mode: OFF";;
    *) [ -f $FAMFLAG ] && echo "FamCare mode: ON" || echo "FamCare mode: OFF";;
  esac
  exit 0
fi

if [ "$1" = private ]; then
  case "$2" in
    on)  touch $FLAG; echo "private wallpapers: ON (in rotation)";;
    off) rm -f $FLAG; echo "private wallpapers: OFF"
         # if a private image is showing right now, swap to a safe one immediately
         cur=$(/usr/bin/python3 -c "import json;print(json.load(open('$C/wall-theme.json'))['image'])" 2>/dev/null)
         if [[ "$cur" == $PRIV/* ]]; then echo 0 > $STATE; files=("${(@f)$(pool)}"); set_wall "${files[1]}"; echo 1 > $STATE; fi;;
    *)   [ -f $FLAG ] && echo "private wallpapers: ON" || echo "private wallpapers: OFF";;
  esac
  exit 0
fi

if [ "$1" = sync ]; then          # re-tune widgets + Zed if the wallpaper changed behind our back
  # the rotator calls this every minute; only actually look every 5 minutes (it costs ~0.5 s of CPU)
  [ "$2" != now ] && [ -n "$(find $C/sync-stamp -mmin -5 2>/dev/null)" ] && exit 0
  touch $C/sync-stamp
  cur=$(current_wall); synced=$(/usr/bin/python3 -c "import json;print(json.load(open('$C/wall-theme.json'))['image'])" 2>/dev/null)
  if [ -n "$cur" ] && [ -f "$cur" ] && [ "$cur" != "$synced" ]; then
    echo "$(date +%H:%M:%S) sync -> ${cur:t}" >> $C/tick.log
    /opt/homebrew/bin/python3 -I $HOME/.config/sakura-widgets/theme-sync.py "$cur" >/dev/null 2>&1
  fi
  exit 0
fi
if [ "$1" = now ]; then current_wall; exit 0; fi

if [ -z "$1" ]; then i=1; for f in $files; do echo "$i. ${f:t}"; i=$((i+1)); done; exit 0; fi

if [ "$1" = tick ]; then          # rotator: advance only if the last change is older than $2 minutes (default 30)
  mins=${2:-30}; last=$(stat -f %m $STATE 2>/dev/null || echo 0)
  { echo "$(date +%H:%M:%S) tick (last change $(( ($(date +%s) - last) / 60 )) min ago)"; tail -n 30 $C/tick.log 2>/dev/null; } > $C/tick.tmp; mv $C/tick.tmp $C/tick.log
  (( $(date +%s) - last < mins * 60 )) && exit 0
  set -- next
fi
if [ "$1" = next ]; then          # cycle in order, remembering where we were
  i=$(( ($(cat $STATE 2>/dev/null || echo 0) % ${#files}) + 1 )); set -- $i
elif [ "$1" = random ]; then
  set -- $(( RANDOM % ${#files} + 1 ))
fi
if [[ "$1" == <-> ]]; then img="${files[$1]}"; echo $1 > $STATE; else img="${1:a}"; fi
[ -f "$img" ] || { echo "no such image: $img"; exit 1; }
set_wall "$img"

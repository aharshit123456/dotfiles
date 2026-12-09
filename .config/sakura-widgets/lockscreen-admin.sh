#!/bin/zsh
# Lock screen message + account picture. Needs admin, so run it through the password dialog:
#   osascript -e 'do shell script "/bin/zsh ~/.config/sakura-widgets/lockscreen-admin.sh <user> <avatar.jpg> \"<message>\"" with administrator privileges'
# Empty message ("") removes the lock screen text.
set -e
U=$1; IMG=$2; MSG=$3

if [ -n "$MSG" ]; then defaults write /Library/Preferences/com.apple.loginwindow LoginwindowText "$MSG"
else defaults delete /Library/Preferences/com.apple.loginwindow LoginwindowText 2>/dev/null || true; fi

if [ -n "$IMG" ] && [ -f "$IMG" ]; then
  mkdir -p "/Library/User Pictures/Sakura"
  cp "$IMG" "/Library/User Pictures/Sakura/"
  dscl . -create /Users/$U Picture "/Library/User Pictures/Sakura/${IMG:t}"
  # the embedded JPEGPhoto is what the lock/login screens actually show
  T=$(mktemp)
  printf '0x0A 0x5C 0x3A 0x2C dsRecTypeStandard:Users 2 dsAttrTypeStandard:RecordName externalbinary:dsAttrTypeStandard:JPEGPhoto\n%s:%s\n' "$U" "$IMG" > $T
  dscl . -delete /Users/$U JPEGPhoto 2>/dev/null || true
  dsimport $T /Local/Default M >/dev/null
  rm -f $T
fi
echo done

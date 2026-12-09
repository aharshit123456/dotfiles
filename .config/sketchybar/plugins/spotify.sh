#!/bin/zsh
NAME=${NAME:-spotify}
# Never launches Spotify: only reads it if it's already running.
out=$(osascript -e 'if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    return (player state as string) & "|" & name of current track & " — " & artist of current track
  end tell
end if' 2>/dev/null)
if [ -z "$out" ]; then sketchybar --set "$NAME" drawing=off; exit 0; fi
state=${out%%|*}; text=${out#*|}
source "$HOME/.config/sketchybar/colors.sh"
if [ "$state" = playing ]; then
  sketchybar --set "$NAME" drawing=on icon=󰓇 icon.color=$ACCENT label="$text" label.color=$TEXT
else
  sketchybar --set "$NAME" drawing=on icon=󰏤 icon.color=$DIM label="$text" label.color=$DIM
fi

#!/bin/zsh
source "$HOME/.config/sketchybar/colors.sh"
sketchybar --bar color=$BAR_COLOR border_color=$BORDER \
           --set logo icon.color=$ACCENT --set clock icon.color=$ACCENT --set system icon.color=$ACCENT \
           --set anime icon.color=$ACCENT
NAME=spotify "$HOME/.config/sketchybar/plugins/spotify.sh" 2>/dev/null

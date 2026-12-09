#!/bin/zsh
# Sakura palette for SketchyBar. ACCENT follows the wallpaper (wall-theme.json from theme-sync.py).
hex=$(plutil -extract accent raw -o - "$HOME/.cache/sakura-widgets/wall-theme.json" 2>/dev/null)
[[ "$hex" == \#?????? ]] || hex="#ff8fc7"
export ACCENT="0xff${hex#\#}"
export ACCENT_DIM="0x66${hex#\#}"
export TEXT=0xfff3ecff
export DIM=0xaaf3ecff
export BAR_COLOR=0x9e120a1c      # dark plum glass
export BORDER=0x26ffffff
export PILL=0x1effffff

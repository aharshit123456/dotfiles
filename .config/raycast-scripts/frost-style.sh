#!/bin/zsh
# @raycast.schemaVersion 1
# @raycast.title Frost Style
# @raycast.mode silent
# @raycast.packageName Sakura
# @raycast.icon 🧊
# @raycast.argument1 { "type": "dropdown", "placeholder": "style", "data": [{"title": "Fern", "value": "fern"}, {"title": "Hoar", "value": "hoar"}, {"title": "Rime", "value": "rime"}, {"title": "Fog", "value": "fog"}, {"title": "Cracked", "value": "cracked"}, {"title": "Snowdrift", "value": "snowdrift"}] }
$HOME/.local/bin/frost style "$1" | tail -1

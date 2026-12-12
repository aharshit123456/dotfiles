#!/bin/zsh
# @raycast.schemaVersion 1
# @raycast.title Elements Style
# @raycast.mode silent
# @raycast.packageName Sakura
# @raycast.icon 🧊
# @raycast.argument1 { "type": "dropdown", "placeholder": "style", "data": [{"title": "Fern", "value": "fern"}, {"title": "Hoar", "value": "hoar"}, {"title": "Rime", "value": "rime"}, {"title": "Fog", "value": "fog"}, {"title": "Cracked", "value": "cracked"}, {"title": "Snowdrift", "value": "snowdrift"}, {"title": "💧 Rain", "value": "rain"}, {"title": "🔥 Embers", "value": "embers"}, {"title": "🌿 Ivy", "value": "ivy"}, {"title": "🌸 Petals", "value": "petals"}, {"title": "⚡ Lightning", "value": "lightning"}] }
$HOME/.local/bin/frost style "$1" | tail -1

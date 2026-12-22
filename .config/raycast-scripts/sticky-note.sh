#!/bin/zsh
# @raycast.schemaVersion 1
# @raycast.title Sticky Note
# @raycast.mode silent
# @raycast.packageName Sakura
# @raycast.icon 📌
# @raycast.description Put a task note on the desktop. "a; b; c" makes a list, "title: a; b" adds a title
# @raycast.argument1 { "type": "text", "placeholder": "buy milk; call bank" }
~/.local/bin/note "$1"

#!/bin/zsh
# Build + start SketchyBar on a new Mac. (Homebrew's formula compiles from source and refuses
# when the Command Line Tools are old; Xcode's compiler works fine, so build it directly.)
set -e
V=${1:-v2.24.1}
T=$(mktemp -d); cd $T
curl -sL https://github.com/FelixKratz/SketchyBar/archive/refs/tags/$V.tar.gz | tar xz
cd SketchyBar-*; make -j4
mkdir -p ~/.local/bin && cp bin/sketchybar ~/.local/bin/sketchybar
brew install --cask font-symbols-only-nerd-font || true
launchctl bootout gui/$(id -u)/com.sakura.sketchybar 2>/dev/null || true
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.sakura.sketchybar.plist
echo "SketchyBar $V running. Set System Settings > Menu Bar > Automatically hide and show the menu bar: Always."

#!/bin/zsh
ncpu=$(sysctl -n hw.ncpu)
cpu=$(ps -A -o %cpu= | awk -v n="$ncpu" '{s+=$1} END {printf "%d", s/n}')
free=$(memory_pressure -Q 2>/dev/null | awk -F': ' '/percentage/ {gsub("%","",$2); print $2}')
mem=$(( 100 - ${free:-100} ))
sketchybar --set "$NAME" label="cpu ${cpu}%  mem ${mem}%"

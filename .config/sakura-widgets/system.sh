#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Battery / CPU / memory as JSON for the Sakura system strip. Cheap: ps + pmset + memory_pressure.
ncpu=$(sysctl -n hw.ncpu)
cpu=$(ps -A -o %cpu= | awk -v n="$ncpu" '{s+=$1} END {printf "%.0f", s/n}')
b=$(pmset -g batt)
batt=$(print -r -- "$b" | grep -o '[0-9]*%' | head -1 | tr -d %)
if print -r -- "$b" | grep -q "not charging"; then power=ac_not_charging
elif print -r -- "$b" | grep -q "charging\|charged\|finishing"; then power=charging
elif print -r -- "$b" | grep -q "AC Power"; then power=ac
else power=battery; fi
fault=$(print -r -- "$b" | grep -o 'Detailed failures: "[^"]*"' | sed 's/Detailed failures: //; s/"//g')
free=$(memory_pressure -Q 2>/dev/null | grep -o '[0-9]*%' | tr -d %)
echo "{\"cpu\":${cpu:-0},\"battery\":${batt:-null},\"power\":\"$power\",\"fault\":\"$fault\",\"mem\":$((100-${free:-100}))}"

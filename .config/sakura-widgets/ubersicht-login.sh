#!/bin/sh
# Start Übersicht only once the login load spike is over: started during it,
# the widgets stay blank. Run by ~/Library/LaunchAgents/com.sakura.ubersicht.plist
log() { echo "$(date '+%F %T') $*"; }
limit=$(sysctl -n hw.ncpu)
sleep 90
calm=0 tries=0
# three calm samples 20s apart; give up waiting after about 15 minutes
while [ "$calm" -lt 3 ] && [ "$tries" -lt 45 ]; do
  load=$(sysctl -n vm.loadavg | awk '{print $2}')
  if awk -v l="$load" -v m="$limit" 'BEGIN{exit !(l<m)}'; then calm=$((calm+1)); else calm=0; fi
  tries=$((tries+1))
  sleep 20
done
log "load $load after $tries samples"
# macOS "reopen windows" may have started it during the spike
if pkill -f 'bersicht\.app/Contents'; then log "stopped early instance"; sleep 3; fi
open /Applications/*bersicht.app && log "started"

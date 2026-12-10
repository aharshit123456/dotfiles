#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Open PRs you authored across GitHub, with CI + review state, for the Sakura 'work glance' widget.
GH=/opt/homebrew/bin/gh
CACHE=$HOME/.cache/sakura-widgets/work.json
# Always ask as this account, whichever gh account is active (switching to the fixxoit login made it show 0)
ME=aharshit123456
export GH_TOKEN=$($GH auth token --user $ME 2>/dev/null)
out=$($GH api graphql -f q="is:pr is:open author:$ME archived:false sort:updated-desc" -f query='
query($q: String!) { search(query: $q, type: ISSUE, first: 30) {
    issueCount
    nodes { ... on PullRequest {
      number title url isDraft reviewDecision updatedAt
      repository { name }
      baseRefName
      commits(last:1) { nodes { commit { statusCheckRollup { state } } } }
    } } } }' 2>/dev/null)
if [ -n "$out" ]; then echo "$out" > "$CACHE"; echo "$out"; else cat "$CACHE" 2>/dev/null || echo '{"error":"gh failed"}'; fi

#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Open PRs you authored across GitHub, with CI + review state, for the Sakura 'work glance' widget.
GH=/opt/homebrew/bin/gh
CACHE=$HOME/.cache/sakura-widgets/work.json
out=$($GH api graphql -f query='
{ search(query:"is:pr is:open author:@me archived:false sort:updated-desc", type:ISSUE, first:8) {
    issueCount
    nodes { ... on PullRequest {
      number title url isDraft reviewDecision updatedAt
      repository { name }
      baseRefName
      commits(last:1) { nodes { commit { statusCheckRollup { state } } } }
    } } } }' 2>/dev/null)
if [ -n "$out" ]; then echo "$out" > "$CACHE"; echo "$out"; else cat "$CACHE" 2>/dev/null || echo '{"error":"gh failed"}'; fi

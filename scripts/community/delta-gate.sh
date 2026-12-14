#!/usr/bin/env bash
# delta-gate.sh: the full release gate on a wiki delta's DATA COMMIT, run while the quest review
# works on the delta branch, so every red the new data causes (unit census pins, engine tests that
# embed the data, e2e specs) is known at the start of the red-clearing, not after the final gate.
#
# Why (owner, 2026-12-14: "figure out how to be faster without sacrificing things"): that day the
# delta's red-clearing ran only the unit suite; an engine test pinned to a mob the wiki renamed was
# found by the release gate after the 44-minute review, and its fix cost a second full gate (15
# minutes on the critical path). Run here, in parallel with the review, it costs no wall time.
#
# Usage, from the MAIN clone (Git Bash, Node 24 first on PATH in /c/ form), in the background:
#   bash scripts/community/delta-gate.sh <data commit>     # e.g. the "Delta scrape <date>" commit
#
# It makes a DETACHED worktree at that commit (the delta branch's own worktree keeps changing while
# the review writes to it, which a gate must not read), junctions in node_modules and the four wiki
# caches like wiki-delta.sh, and engine/target from a persistent folder
# (.claude/worktrees/.gate-engine-target) so the engine's release and test builds are incremental
# from one delta to the next. Then release-gate.sh, whose stamp lands in the clone's common git dir
# like any other. The junctions are unlinked by handle before the worktree is removed.
#
# Reading the result: reds in the quest tests of pages whose override moved are EXPECTED here (the
# review has not run yet); every other red is the data's, to clear on the delta branch alongside the
# review. The final release gate still runs on the trunk after the merge.
set -uo pipefail

commit=${1:-}
[ -n "$commit" ] || { echo "usage: delta-gate.sh <data commit>" >&2; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
repo=$(git rev-parse --show-toplevel)
cd "$repo"
[ "$(git rev-parse --git-dir)" = "$(git rev-parse --git-common-dir)" ] || { echo "delta-gate: run it from the main clone" >&2; exit 2; }
full=$(git rev-parse --verify "$commit^{commit}") || { echo "delta-gate: no commit $commit" >&2; exit 2; }
short=$(git rev-parse --short "$full")
wt="$repo/.claude/worktrees/gate-$short"
target="$repo/.claude/worktrees/.gate-engine-target"
mkdir -p "$target"

git worktree add --detach "$wt" "$full" >/dev/null || { echo "delta-gate: worktree add failed" >&2; exit 1; }
wwt=$(cygpath -w "$wt"); wrepo=$(cygpath -w "$repo"); wtarget=$(cygpath -w "$target")
unlink_all() {
  powershell -NoProfile -Command "
    foreach (\$p in 'node_modules','engine\\target','scripts\\sources\\cache\\items','scripts\\sources\\cache\\mobs','scripts\\sources\\cache\\rendered','scripts\\sources\\cache\\eoz') {
      \$j = Join-Path '$wwt' \$p; if (Test-Path \$j) { \$i = Get-Item \$j -Force; if (\$i.Attributes -band [IO.FileAttributes]::ReparsePoint) { \$i.Delete() } }
    }" >/dev/null
}
cleanup() {
  unlink_all
  # FAIL-SAFE: none of these paths is in the checkout (all gitignored), so after unlinking nothing may
  # exist there. Anything that does (a junction that would not unlink, for whatever reason) blocks the
  # removal, which would otherwise delete through it into the clone's caches or node_modules.
  for p in node_modules engine/target scripts/sources/cache/items scripts/sources/cache/mobs scripts/sources/cache/rendered scripts/sources/cache/eoz; do
    if [ -e "$wt/$p" ] || [ -L "$wt/$p" ]; then
      echo "delta-gate: $wt/$p still exists after unlinking; the worktree is LEFT IN PLACE. Unlink by hand: (Get-Item <path>).Delete(), then git worktree remove --force" >&2
      return
    fi
  done
  git worktree remove --force "$wt" >/dev/null 2>&1 || true
}
trap cleanup EXIT

powershell -NoProfile -Command "
  New-Item -ItemType Junction -Path '$wwt\\node_modules' -Target '$wrepo\\node_modules' | Out-Null
  New-Item -ItemType Junction -Path '$wwt\\engine\\target' -Target '$wtarget' | Out-Null
  foreach (\$c in 'items','mobs','rendered','eoz') {
    New-Item -ItemType Junction -Path \"$wwt\\scripts\\sources\\cache\\\$c\" -Target \"$wrepo\\scripts\\sources\\cache\\\$c\" | Out-Null
  }" || { echo "delta-gate: junctions failed" >&2; exit 1; }

echo "delta-gate: gating $short in $wt (engine builds in $target)"
( cd "$wt" && EQC_GATE_KEEP_LAST=1 bash "$here/release-gate.sh" --force )   # this tooling, not the commit's
status=$?
echo "delta-gate: release-gate exit $status on $short; stamp: $(git rev-parse "$full^{tree}")"
exit $status

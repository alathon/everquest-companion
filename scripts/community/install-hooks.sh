#!/usr/bin/env bash
# install-hooks.sh: copy the fork's versioned git hooks (scripts/community/hooks/) into the clone's
# common git dir, where every worktree of the clone runs them. Run it once per clone, and again
# after a hook in scripts/community/hooks/ changes. It never touches a hook it did not write: an
# existing hook of the same name without the marker line is left alone and named.
set -euo pipefail

repo=$(git rev-parse --show-toplevel)
hooks="$(git rev-parse --git-common-dir)/hooks"
mkdir -p "$hooks"
marker="Installed by scripts/community/install-hooks.sh"
for src in "$repo"/scripts/community/hooks/*; do
  name=$(basename "$src")
  dst="$hooks/$name"
  if [ -f "$dst" ] && ! grep -q "$marker" "$dst"; then
    echo "install-hooks: $dst exists and is not ours; left alone" >&2
    continue
  fi
  tr -d '\r' < "$src" > "$dst"   # LF: a CRLF checkout would break the shebang
  chmod +x "$dst"
  echo "install-hooks: $name"
done

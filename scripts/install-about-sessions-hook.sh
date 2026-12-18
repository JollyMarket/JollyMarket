#!/bin/sh
set -eu

root=$(git rev-parse --show-toplevel)
source="$root/scripts/git-hooks/post-commit"
hook=$(git rev-parse --git-path hooks/post-commit)
marker="JollyMarket about-sessions post-commit hook"

if [ ! -f "$source" ]; then
  echo "Hook source not found: $source" >&2
  exit 1
fi
if [ -e "$hook" ] && ! grep -q "$marker" "$hook"; then
  echo "Refusing to replace an unrelated existing hook: $hook" >&2
  echo "Chain $source from that hook manually if desired." >&2
  exit 1
fi

mkdir -p "$(dirname "$hook")"
cp "$source" "$hook"
chmod +x "$hook"
echo "Installed $hook"

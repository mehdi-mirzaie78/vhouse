#!/usr/bin/env bash
set -euo pipefail

# The deployment key can only submit one monorepo revision to this command.
read -r -t 10 web_sha extra
if [[ ! $web_sha =~ ^[0-9a-f]{40}$ || -n $extra ]]; then
  echo "Expected one approved monorepo commit SHA." >&2
  exit 2
fi

web=/opt/vhouse/web
git -C "$web" fetch -q origin refs/heads/main
if [[ $(git -C "$web" rev-parse FETCH_HEAD) != "$web_sha" ]]; then
  echo "Monorepo main advanced. Start a new deployment." >&2
  exit 1
fi
if ! git -C "$web" cat-file -e "$web_sha:deploy/authorized-release.sh"; then
  echo "Monorepo main does not contain the GitHub Actions release gateway yet." >&2
  exit 1
fi

git -C "$web" show "$web_sha:deploy/release.sh" | bash -s -- "$web_sha"

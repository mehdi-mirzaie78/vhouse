#!/usr/bin/env bash
# Only switches the local frontend. Never rebuilds, migrates or deploys the API.
set -euo pipefail
cd "$(dirname "$0")/.."
base=(docker compose -p vhouse-dev -f docker-compose.dev.yml)
preview=(-f docker-compose.preview.yml)
case "${1:-}" in
  preview)
    "${base[@]}" stop web
    if ! "${base[@]}" "${preview[@]}" run --rm --no-deps web npm run build -w @vhouse/web; then
      echo "Preview build failed; restoring the development frontend." >&2
      "${base[@]}" up -d --no-deps web
      exit 1
    fi
    "${base[@]}" "${preview[@]}" up -d --no-deps web
    ;;
  dev)
    "${base[@]}" up -d --no-deps web
    ;;
  *) echo "Usage: $0 preview|dev" >&2; exit 2 ;;
esac

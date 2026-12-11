#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 0 ]]; then
  echo "usage: scripts/deploy.sh" >&2
  exit 1
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

events="pager-events-production"
dlq="pager-events-dlq-production"
wrangler="$root/node_modules/.bin/wrangler"
queues="$("$wrangler" queues list)"

for name in "$events" "$dlq"; do
  if ! grep -q "$name" <<<"$queues"; then
    echo "missing queue ${name}. Apply terraform/ before deploy." >&2
    exit 1
  fi
done

bun run --filter @pager/pager deploy:production
bun run --filter @pager/tail deploy:production
bun run --filter @pager/shop deploy:production
bun run --filter @pager/web deploy:production

#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

wait_port() {
  local port=$1
  local pid=$2
  local i=0
  while ! (echo >/dev/tcp/127.0.0.1/"$port") 2>/dev/null; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "process for port ${port} exited before it was ready" >&2
      exit 1
    fi
    i=$((i + 1))
    if ((i > 90)); then
      echo "timed out waiting for port ${port}" >&2
      exit 1
    fi
    sleep 1
  done
}

bun run --filter @pager/shop dev &
shop_pid=$!
bun run --filter @pager/tail dev &
tail_pid=$!
bun run --filter @pager/pager dev &
pager_pid=$!

trap 'kill "$shop_pid" "$tail_pid" "$pager_pid" "${web_pid:-}" 2>/dev/null || true' EXIT

wait_port 3101 "$shop_pid"
wait_port 3102 "$tail_pid"
wait_port 3103 "$pager_pid"

bun run --filter @pager/web preview &
web_pid=$!

wait

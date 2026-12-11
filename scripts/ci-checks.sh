#!/usr/bin/env bash
set -euo pipefail

bun run format:check &
format_pid=$!
bun run lint:check &
lint_pid=$!
bun run ts:check &
ts_pid=$!
bun run test &
test_pid=$!

status=0
wait "$format_pid" || status=1
wait "$lint_pid" || status=1
wait "$ts_pid" || status=1
wait "$test_pid" || status=1
exit "$status"

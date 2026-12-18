#!/usr/bin/env bash
# Runs a command with DATABASE_URL pointing at a disposable local Postgres.
# Uses $DATABASE_URL if already set (CI service container); otherwise spins up a temp cluster
# with initdb/pg_ctl from PATH (e.g. `mise exec postgres@17 -- npm run test:db`).
set -euo pipefail
if [[ -n "${DATABASE_URL:-}" ]]; then exec "$@"; fi

dir="$(mktemp -d)"
port="${TEST_PG_PORT:-54329}"
cleanup() { pg_ctl -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap cleanup EXIT
initdb -D "$dir/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$dir/data" -o "-p $port -k $dir -c listen_addresses=127.0.0.1" -l "$dir/log" -w start >/dev/null
DATABASE_URL="postgres://postgres@127.0.0.1:$port/postgres" "$@"

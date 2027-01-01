#!/usr/bin/env bash
# Smoke test for a running stack (docker compose up, or backend + frontend started by hand).
#   BACKEND=http://127.0.0.1:8000 FRONTEND=http://127.0.0.1:3000 ./scripts/smoke_test.sh
# Needs DEMO_MODE=true (it signs in as the seeded demo researcher). Exits non-zero on any failure.
set -euo pipefail

BACKEND="${BACKEND:-http://127.0.0.1:${BACKEND_PORT:-8000}}"
FRONTEND="${FRONTEND:-http://127.0.0.1:${FRONTEND_PORT:-3000}}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT

wait_for() { # url, attempts
  for _ in $(seq 1 "$2"); do
    if curl -sf "$1" > /dev/null; then return 0; fi
    sleep 2
  done
  echo "FAIL: $1 did not become available" >&2
  return 1
}
json() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

wait_for "$BACKEND/health" 60
echo "ok  backend /health"
wait_for "$BACKEND/ready" 120
echo "ok  backend /ready: $(curl -sf "$BACKEND/ready" | json 'd["checks"]')"
wait_for "$FRONTEND/login" 60
echo "ok  frontend /login"

meta="$(curl -sf "$FRONTEND/api/v1/meta")"
[ "$(echo "$meta" | json 'd["demo_mode"]')" = "True" ] || { echo "FAIL: backend is not in demo mode" >&2; exit 1; }
password="$(echo "$meta" | json 'd["demo_password"]')"
echo "ok  frontend proxies /api/v1/meta"

curl -sf -c "$JAR" -b "$JAR" -H 'Content-Type: application/json' \
  -d "{\"email\":\"researcher@demo.example.com\",\"password\":\"$password\"}" \
  "$FRONTEND/api/v1/auth/login" > /dev/null
csrf="$(awk '$6=="pase_csrf"{print $7}' "$JAR")"
[ -n "$csrf" ] || { echo "FAIL: no CSRF cookie after login" >&2; exit 1; }
workspace="$(curl -sf -b "$JAR" "$FRONTEND/api/v1/auth/me" | json 'd["default_workspace_id"] or ""')"
echo "ok  signed in as the demo researcher"

claim='1. A lithium secondary battery comprising a positive electrode with a nickel-rich layered oxide and an electrolyte containing fluoroethylene carbonate.'
result="$(curl -sf -b "$JAR" -H 'Content-Type: application/json' -H "X-CSRF-Token: $csrf" \
  ${workspace:+-H "X-Workspace-Id: $workspace"} \
  -d "{\"claim\":\"$claim\",\"top_k\":5,\"ephemeral\":true}" "$FRONTEND/api/v1/search")"
n="$(echo "$result" | json 'len(d["results"])')"
[ "$n" -gt 0 ] || { echo "FAIL: search returned no results" >&2; exit 1; }
echo "ok  search returned $n results (search type: $(echo "$result" | json 'd["search_type"]'))"
echo "SMOKE TEST PASSED"

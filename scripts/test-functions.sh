#!/bin/sh
# Run Edge Function tests against the local stack.
# Unit tests (ISBN, normalizers) need nothing running. The dedupe test needs `npx supabase
# start`; the HTTP integration tests also need `npx supabase functions serve`.
set -eu
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(PUBLISHABLE_KEY|API_URL|DB_URL)=')"
SUPABASE_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-}" SUPABASE_API_URL="${API_URL:-}" \
  SUPABASE_DB_URL="${DB_URL:-}" \
  deno test --allow-env --allow-net --allow-read=supabase/functions \
  --config supabase/functions/deno.json supabase/functions "$@"

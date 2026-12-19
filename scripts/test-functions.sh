#!/bin/sh
# Run Edge Function tests against the local stack.
# Needs `npx supabase start` and `npx supabase functions serve` running.
set -eu
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(PUBLISHABLE_KEY|API_URL)=')"
SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" SUPABASE_API_URL="$API_URL" \
  deno test --allow-env --allow-net --config supabase/functions/deno.json supabase/functions "$@"

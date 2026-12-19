#!/bin/sh
# PostToolUse hook: lint the file Claude just edited and report problems back to it.
# Exit 2 sends stderr to Claude so it fixes the problem in the same turn.
cd "$CLAUDE_PROJECT_DIR" || exit 0
file=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input?.file_path??"")}catch{}})')
[ -n "$file" ] && [ -f "$file" ] || exit 0
rel=${file#"$CLAUDE_PROJECT_DIR"/}

case "$rel" in
  supabase/functions/*.ts)
    out=$(cd supabase/functions && deno lint "${rel#supabase/functions/}" 2>&1 && deno fmt --check "${rel#supabase/functions/}" 2>&1) ;;
  *.ts|*.tsx|*.js)
    out=$(npx --no-install eslint --max-warnings 0 "$rel" 2>&1 && npx --no-install prettier --check "$rel" 2>&1) ;;
  *.json|*.md|*.yml|*.yaml|*.jsonc)
    out=$(npx --no-install prettier --check "$rel" 2>&1) ;;
  *) exit 0 ;;
esac

if [ $? -ne 0 ]; then
  echo "Lint/format problems in $rel (fix them, e.g. with prettier --write / deno fmt):" >&2
  echo "$out" | tail -30 >&2
  exit 2
fi
exit 0

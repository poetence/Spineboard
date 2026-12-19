#!/bin/sh
# Stop hook: typecheck the app before Claude ends its turn. Blocks once; if the errors are
# still there on the retry (stop_hook_active), let the turn end so it can't loop forever.
cd "$CLAUDE_PROJECT_DIR" || exit 0
active=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).stop_hook_active??false))}catch{process.stdout.write("false")}})')
[ "$active" = "true" ] && exit 0
# Nothing changed since the last commit? Skip the typecheck.
git diff --quiet HEAD -- '*.ts' '*.tsx' 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard -- '*.ts' '*.tsx')" ] && exit 0

out=$(npx --no-install tsc --noEmit 2>&1)
if [ $? -ne 0 ]; then
  echo "TypeScript errors (npm run typecheck):" >&2
  echo "$out" | head -40 >&2
  exit 2
fi
exit 0

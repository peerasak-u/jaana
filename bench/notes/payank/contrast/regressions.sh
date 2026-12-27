#!/usr/bin/env bash
# The selective bundle understands both the original feature schema and D's.
set -euo pipefail
out=$(bun run bench/notes/payank/contrast/settings.ts)
cd "$(cat "$out/work")"
if [[ ${1:-} == --calibrated ]]; then out="$out/calibrated"; fi
failed=0
for arm in chars payank; do
  echo "Testing $arm"
  cp "$out/$arm/notes-model.json" resources/
  bun run bench/notes/intent.ts > "$out/$arm/intent.json"
  if ! bun test ./test > "$out/$arm/tests.log" 2>&1; then
    grep -F "(fail)" "$out/$arm/tests.log" >&2 || true
    failed=1
  fi
  tail -5 "$out/$arm/tests.log"
done
exit "$failed"

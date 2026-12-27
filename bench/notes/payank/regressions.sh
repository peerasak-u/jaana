#!/usr/bin/env bash
# Run once after selection. v5 is aggregate-only and every read is audited.
set -euo pipefail
[[ ${1:-} == --read-holdout ]] || { echo 'Pass --read-holdout for sealed v5.' >&2; exit 1; }
out="$PWD/.bench-results/notes16"
audit="$PWD/.audit/holdout-reads.tsv"
cd "$(cat "$out/work")"
for arm in B C D; do
  cp "$out/$arm/experiment.ts" src/notes/
  cp "$out/$arm/notes-model.json" resources/
  bun run bench/notes/intent.ts > "$out/$arm/intent.json"
  if ! bun test ./test > "$out/$arm/tests.log" 2>&1; then
    tail -20 "$out/$arm/tests.log" >&2
    exit 1
  fi
  tail -5 "$out/$arm/tests.log"
  bun run bench/run-notes.ts --model "$out/$arm/notes-model.json" --set test --read-holdout > "$out/$arm/v5.json"
  tail -2 .audit/holdout-reads.tsv | sed "s|$out/|.bench-results/notes16/|" >> "$audit"
done

#!/usr/bin/env bash
# Run after ../train.sh. Reuse the exact pinned Payank implementation.
set -euo pipefail
export NOTES_TEACHER=both
out=$(bun run bench/notes/payank/contrast/settings.ts)
mkdir -p "$out"
bun run bench/notes/payank/contrast/train-data.ts
work=$(mktemp -d "$out/run.XXXXXX")
base=f2cd62c830e55691ec904c589642068efad033f9
git archive "$base" src scripts resources bench test package.json tsconfig.json tsconfig.build.json | tar -x -C "$work"
ln -s "$PWD/bench/notes/cache" "$work/bench/notes/cache"
old=$(cat .bench-results/notes16/work)
echo "$work" > "$out/work"
cd "$work"
for arm in chars payank; do
  if [[ $arm == payank ]]; then
    cp -R "$old/src/notes/." src/notes/
    cp "$old/scripts/notes/train.ts" scripts/notes/
    cp "$out/../notes16/D/experiment.ts" src/notes/
  fi
  # Inject only the extra training rows. Preserve the original dev split and shuffle.
  sed 's|^const pool = await loadNoteSet("train");|const pool = (await loadNoteSet("train")).concat(await Bun.file(process.env.EXTRA!).json());|' \
    scripts/notes/train.ts > scripts/notes/contrast.ts
  EXTRA="$out/train.json" bun run scripts/notes/contrast.ts --eval dev --epochs 12 --dimension 65536 --margin 1 --output resources/notes-model.json
  bun run build
  mkdir -p "$out/$arm"
  cp dist/index.js dist/models/notes-model.js resources/notes-model.json "$out/$arm/"
done

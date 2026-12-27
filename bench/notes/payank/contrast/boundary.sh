#!/usr/bin/env bash
# Build both readers with frozen weights and a local limit on word repair.
set -euo pipefail
out=$(bun run bench/notes/payank/contrast/settings.ts)
work=$(cat "$out/work")
here="$PWD/bench/notes/payank/contrast"
old=$(cat .bench-results/notes16/work)
cd "$work"
cp -R "$old/src/notes/." src/notes/
cp "$out/../notes16/D/experiment.ts" src/notes/
patch -p1 < "$here/boundary.patch"
bun run build
cp dist/index.js "$out/bounded.js"
patch -p1 < "$here/selective.patch"
bun run build
cp dist/index.js "$out/selective.js"

#!/usr/bin/env bash
# Run from the Jaana root after bun install --frozen-lockfile.
set -euo pipefail
base=f2cd62c830e55691ec904c589642068efad033f9
payank=6aa459fcce4b79ed8002e7873fa3ef56da15053d
here="$PWD/bench/notes/payank"
out="$PWD/.bench-results/notes16"
mkdir -p "$out"
if [[ ! -d .bench-results/payank/.git ]]; then
  git clone -q https://github.com/peerasak-u/payank.git .bench-results/payank
fi
export NOTES_TEACHER=both
# Extract into a fresh directory. Never patch the user's checkout.
work=$(mktemp -d "$out/run.XXXXXX")
git archive "$base" src scripts resources bench test package.json tsconfig.json tsconfig.build.json .audit | tar -x -C "$work"
mkdir -p bench/notes/cache
ln -s "$PWD/bench/notes/cache" "$work/bench/notes/cache"
git -C .bench-results/payank archive "$payank" src | tar -x -C "$work/src/notes"
mv "$work/src/notes/src" "$work/src/notes/payank"
cd "$work"

train() {
  bun run scripts/notes/train.ts --eval dev --epochs 12 --dimension 65536 --margin 1 --output "$1"
}
build() {
  bun run build
  mkdir -p "$out/$1"
  cp dist/index.js dist/models/{tagger-model,gazetteer,notes-model}.js "$out/$1/"
  cp resources/notes-model.json "$out/$1/"
}
build A
train matched.json
cmp resources/notes-model.json matched.json
# A' reproduced A byte-for-byte. Both use the same unmodified bundle.
cp matched.json resources/notes-model.json
build matched
patch -s -p1 < "$here/integration.patch"
cp "$here/features.ts" src/notes/
# B/C use lexicon:false. Omit unused learned tables from their packages.
mv src/notes/payank/context.ts context.ts
mv src/notes/payank/lexicon.ts lexicon.ts
echo 'export const pairWeights: Record<string, Record<string, number>> = {};' > src/notes/payank/context.ts
echo 'export function spellingPrior(_: string) { return 0; }' > src/notes/payank/lexicon.ts
for arm in B C D; do
  lexical=true
  contextual=false
  if [[ $arm == B ]]; then lexical=false; fi
  if [[ $arm == D ]]; then
    contextual=true
    mv context.ts lexicon.ts src/notes/payank/
  fi
  cat > src/notes/experiment.ts <<CONFIG
export const config = { shape: true, lexical: $lexical, contextual: $contextual };
export const schema = "payank-6aa459f-v1-$arm";
CONFIG
  train resources/notes-model.json
  build "$arm"
  cp src/notes/experiment.ts "$out/$arm/"
done
echo "$work" > "$out/work"

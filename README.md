# Jaana · จ่าหน้า

`จ่าหน้า` (jaa-naa) is the Thai word for writing the recipient and address on
a parcel. Jaana does that from a chat message.

Thai address extraction that runs anywhere JavaScript runs. The library takes
one raw message and returns name, phone, address detail, subdistrict, district,
province, and postcode. It has no runtime dependencies and reads no files.

Two parsers share one gazetteer:

- **Tagger.** Two small character-level models scored together: a linear
  model with 65,536 hashed feature buckets and int8 weights, and a BiGRU-CRF
  with 104K int8 parameters. Their scores are summed, a constrained Viterbi
  pass labels every character, then a deterministic resolver maps the
  administrative spans to one gazetteer tuple. This is the learned model.
- **Candidate Engine.** Hand-written evidence rules, a pruner, and a validator.
  It is the rule-based baseline and still wins on the hand-written messy
  fixture.

## Install

```sh
npm install jaana
# or
bun add jaana
pnpm add jaana
yarn add jaana
```

The package is ESM with TypeScript types. It runs in Node, Bun, Deno,
browsers and edge runtimes, and needs nothing at runtime.

## Use

```ts
import { createTaggerParser, expandGazetteer } from "jaana";
import gazetteer from "jaana/gazetteer";
import model from "jaana/tagger-model";

const parser = createTaggerParser(model, expandGazetteer(gazetteer));
const { fields, spans } = parser.parse(
  "คุณสมชาย ใจดี\nโทร 089-123-4567\n99/1 หมู่ 2 ถ.นิตโย ต.ธาตุเชิงชุม อ.เมือง จ.สกลนคร 47000",
);
```

`parse` also returns:

- `recipients`: one entry per delivery when a message holds several. `fields`
  and `inferred` repeat the first.
- `inferred`: the subdistrict, district, province and postcode filled in from
  the gazetteer when the message leaves them out.
- `warnings`: any of `"ambiguous-location"` (the written fields fit more than
  one district, province or postcode), `"phone-length"` (the phone is not a
  Thai length; it is kept as typed) and `"multiple-recipients"`.

### Delivery notes

Pass the note model to read what the shopper wrote for the courier:

```ts
import notes from "jaana/notes-model";

const parser = createTaggerParser(model, expandGazetteer(gazetteer), { notes });
parser.parse("88 ม.2 ต.หนองบัว อ.เมือง จ.อุดรธานี 41000 คุณแดง 0812345678 บ้านอยู่ตรงข้ามร้านของชำ รั้วสีเขียว ถ้าไม่อยู่ฝากร้านของชำได้เลยค่ะ").notes;
// "บ้านอยู่ตรงข้ามร้านของชำ รั้วสีเขียว ถ้าไม่อยู่ฝากร้านของชำ"
```

`notes` holds drop-off instructions, timing and call-first requests, how to
find the place, and COD or courier choice, joined by one space; `noteSpans`
gives each piece with its offsets. A landmark written inside the address
(`12 ม.4 ตรงข้ามร้านของชำ ต.ธาตุเชิงชุม`) stays in `address`; written as its own
sentence it is a note. The note model reads only text outside the seven
fields, so the fields are the same with or without it. See
`docs/adr/0005-delivery-note-reader.md`.

`createAddressParser({ version, locations })` builds the Candidate Engine from
the same expanded gazetteer. Pass `{ diagnostics: "full" }` to it for candidate
evidence, pruning outcomes, and abstention reasons. Full diagnostics may
contain input text, so do not log them for private data.

### Experimental Thai note intent reader

Use this optional reader when a chat mixes order questions, instructions
for the shop and delivery notes. It requires Thai word segmentation via
`Intl.Segmenter`. The regular note reader remains available as above.

```ts
import { createTaggerParser, expandGazetteer } from "jaana";
import { createIntentNoteReader } from "jaana/intent-notes";
import gazetteer from "jaana/gazetteer";
import model from "jaana/tagger-model";
import notes from "jaana/notes-model";

const parser = createTaggerParser(model, expandGazetteer(gazetteer), {
  notes: createIntentNoteReader(notes),
});
parser.parse("ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า").notes;
// "สามารถวางไว้ที่หน้าประตู"
parser.parse("ถ้าทางร้านเช็กยอดแล้วโทรยืนยันด้วยค่ะ").notes;
// null
```

The extra weights load only when you import the optional entry point.
Reported speech can still look like a new instruction. Check the
[synthetic results and limitations](bench/notes/intent-model/README.md)
against your own messages.

## What ships

| File | Raw | Gzip |
|---|---:|---:|
| `resources/tagger-model.json` (linear + neural) | 742 KB | 168 KB |
| `resources/gazetteer.json` (7,431 tuples) | 345 KB | 59 KB |
| `resources/notes-model.json` (delivery notes, optional) | 88 KB | 55 KB |
| `dist/index.js` (both parsers and the note reader) | 166 KB | 41 KB |
| `dist/intent-notes.js` (optional Thai intent reader and weights) | 1,552 KB | 730 KB |

The model file is an ensemble: the linear half holds an Int8Array and a
transition table, the neural half holds int8 tensors with one scale each.
Inference is integer addition over hashed features per character (character
n-grams, line classes, cue words, whitespace tokens, Anchor flags), plus one
BiGRU forward pass in plain typed-array arithmetic (`src/tagger/neural.ts`),
followed by a Viterbi pass that keeps run edges where the gold rules allow
them. It needs `atob`, typed arrays, and nothing else. `createTaggerParser`
also accepts the linear half alone (64 KB gzip, about 2 ms p95) when size
matters more than the last few points of accuracy.

## Chat benchmark

`bench/chat/` holds chat-style shipping messages in 14 categories, written
and reviewed by separate agents under `bench/chat/GUIDE.md`. A record counts
only when all seven fields match exactly.

Measured on 2026-11-16, one machine, shipped model:

| Set | Tagger | Candidate Engine |
|---|---:|---:|
| Sealed holdout v2, exact records (860) | 826 (96.0%) | 72 (8.4%) |
| Sealed holdout v4, issue #6 categories, exact records (375) | 345 (92.0%) | 0 |
| Parse time, median / p95 | 8.1 ms / 14.4 ms | 3.4 ms / 6.7 ms |

Holdout v2 fields correct out of 860: name 842, phone 858, address 840,
subdistrict 857, district 855, province 856, zipcode 860.

Holdout v4 covers issue #6: contact handles 57/62, name labels 62/64,
partial administrative chains 61/66, shared Bangkok postcodes 58/60,
wrong-length phones 60/63, and several deliveries in one message 47/60
(the recipient count is right on all 60). It was read once, against a
pre-registered bar of 95% on the first five categories; they scored
298/315 (94.6%), two records short.

Read it with these limits in mind:

- Every message is synthetic: written by language-model agents to imitate
  real shopper chat, then reviewed. No real customer message is in it.
- The v2 holdout messages were never trained on and their failures were
  never inspected, but its total, with per-category and per-field counts,
  was read about twenty-five times across two releases, so 96.0% is mildly
  optimistic. GUIDE v2 also relabelled it: the previous model scores 824 on
  the relabelled gold, against 823 before. An earlier independent audit put
  the unbiased figure near 94.5 to 95.5%, with about 1.4 points of sampling
  error on 860 records.
- The v4 holdout was read once. Its 375 records carry about 1.4 points of
  sampling error on the five-category figure.
- The first bench batch (1,588 records, the old dev and test1 splits) is
  folded into the shipped model's training, so its numbers no longer measure
  anything. The spent v3 holdout (`bench/chat/sources/spent/`) and the round
  4 development sets (`bench/chat/sources/dev/`) are never trained on.
- Reviewers flagged about twenty v2 holdout records that the guide does not
  settle.

Rebuild the shipped model (needs Python with PyTorch only for training):

```bash
CHAT_BENCH_FOLD=all bash scripts/chat/retrain.sh resources/experiments/final-p2.json
CHAT_BENCH_FOLD=all bash scripts/neural/build.sh <python> resources/experiments/final-p2.json 31
cp resources/experiments/neural/ensemble-gru96crf-s31.json resources/tagger-model.json
bun run bench/run-chat.ts
```

## Delivery-note benchmark

GUIDE v3 marks notes with `R`. These scores from 2026-12-27 count non-space
UTF-16 units for precision, recall and F1. Exact counts include messages
where both the reader and the annotation have no note.

| Set | Precision | Recall | F1 | Exact | Cue-word rules F1 |
|---|---:|---:|---:|---:|---:|
| Dev, spent v3 and dev r4 | 0.898 | 0.844 | 0.870 | 701/730 | 0.532 |
| Sealed v5, second evaluation | 0.966 | 0.923 | 0.944 | 97/120 | 0.709 |
| Order questions and courier instructions | 0.808 | 0.938 | 0.868 | 48/60 | n/a |

We chose the model on dev and checked v5 after training. The same kind of
agent wrote v5 and the `notes.w7*` training files, so treat v5 as an upper
bound. The tagger still matches all seven fields on 110 of 120 v5 records.

The separate intent check runs 30 synthetic messages with and without a
recipient through the full parser. It covers questions, instructions and
messages that contain both. Compared with 0.3.1, exact matches rose from
41 to 48, but character recall fell from 0.966 to 0.938. Keep these cases
out of training and model selection.

The [Payank experiment](bench/notes/payank/README.md) reduced exact-note
errors by 4.2% on a separate synthetic set. It missed the 20% adoption
threshold, so the shipped reader remains unchanged. A separate
[Thai intent classifier](bench/notes/intent-model/README.md) recovered
217 of 240 exact notes on 120 new synthetic messages tested both alone
and with an address. Its training and demo scripts live under `bench/`.

Retrain the note reader (seconds, no PyTorch). `scripts/notes/teach.ts`
relabels the train pool with Claude (resumable; about $1 with Haiku and $3
for the Sonnet pass over likely-note records):

```bash
bun run scripts/notes/train.ts --eval dev --epochs 12 --dimension 65536 --output resources/notes-model.json
bun run bench/run-notes.ts --set dev
bun run bench/notes/intent.ts
```

## Commands

```bash
bun install
bun test
bun run typecheck
bun run build
```

Train the tagger. Base datasets are split into train, development, and
evaluation. Extra datasets are train-only, and the loader drops every extra
record that shares a location tuple or template family with a held-out record:

```bash
D=~/Workspace/indie/thai-address-synth-dataset/data/generated
bun run train:tagger \
  --dataset $D/construction-v1.jsonl \
  --dataset $D/name-robust-v1-2040-r1.jsonl \
  --extra-dataset $D/chat-v2-scale-1500-r1.jsonl \
  --extra-dataset $D/address-detail-robust-v1-600-r1.jsonl
```

Training takes about six seconds and is deterministic for a given `--seed`.
`--dimension` and `--epochs` change the model size and the number of passes.
`--margin` (default 200) is the training bonus on wrong tags; 0 is the plain
perceptron. `--prune` (default 2) holds weights the first run left below that
many int8 steps at zero and trains a second run around them, which cuts the
gzipped model from about 145 KB to about 61 KB for about two dev records;
`--prune 0` trains once. `scripts/chat/retrain.sh <model.json>` trains with
the chat pool and runs the chat benchmark.

Compare the tagger with the Candidate Engine on the held-out split and the
messy fixture:

```bash
bun run bench:tagger \
  --dataset $D/construction-v1.jsonl \
  --dataset $D/name-robust-v1-2040-r1.jsonl
```

Other benchmarks:

```bash
bun run bench --dataset ... --legacy ~/Workspace/indie/thai-address-splitter
bun run bench:fixture
bun run bench:list --input bench/private/list.txt --min-exact-accuracy 0.95
bun run build:gazetteer
bun run explainer:snapshot
```

`explainer:snapshot` re-records the walkthrough data in `explainer.html` from
the shipped model, so run it after retraining.

`bench:list` writes aggregate-only results for a private recipient list and
exits non-zero below the threshold. `bench/private/` is gitignored.

## Synthetic benchmark verdict (earlier model)

Measured on 2026-11-14 with the earlier linear-only model, one run per
system. These numbers were not re-measured for the shipped ensemble.

| Set | Tagger | Candidate Engine |
|---|---:|---:|
| Development, exact records (401) | 352 (87.8%) | 292 (72.8%) |
| Evaluation, exact records (259) | 205 (79.2%) | 161 (62.2%) |
| Messy fixture, exact records (20) | 15 | 17 |
| Evaluation p95 per parse | 6.2 ms | 6.1 ms |

Evaluation fields correct out of 259:

| Field | Tagger | Candidate Engine |
|---|---:|---:|
| name | 247 | 216 |
| phone | 241 | 223 |
| address | 219 | 190 |
| subdistrict | 246 | 253 |
| district | 253 | 253 |
| province | 258 | 253 |
| zipcode | 258 | 247 |

Read these numbers with three limits in mind:

- Every training and evaluation record is synthetic. The tagger learned the
  generator's styles, and it makes boundary mistakes on layouts the generator
  never produced, such as a `ส่งที่` lead-in before the name.
- The Candidate Engine was developed against the messy fixture. The tagger
  never saw it. The fixture has 20 records, so one record is five points.
- The 58-record private acceptance list has not been run against the tagger.
  The engine's recorded result on it is 56 exact.

Retraining with a different shuffle seed moves the result by a few records.
The shipped model is the `--seed 20260720` run, which sits at the top of its
range. Five seeds per size, exact records as mean and range:

| `--dimension` | Model gzip | Development (401) | Evaluation (259) | Messy fixture (20) |
|---:|---:|---:|---:|---:|
| 8,192 | 34 KB | 336.2 (334-342) | 196.4 (195-200) | 12.6 (11-14) |
| 16,384 | 52 KB | 345.6 (344-347) | 197.0 (194-202) | 14.4 (13-16) |
| 32,768 (shipped) | 73 KB | 349.4 (346-352) | 202.6 (199-205) | 13.6 (12-15) |
| 65,536 | 91 KB | 349.6 (347-354) | 199.4 (190-206) | 13.8 (12-15) |

Differences inside these ranges are noise. Fourteen epochs instead of eight
changed nothing measurable.

## Evaluation policy

The loader preserves generator-declared train and evaluation provenance and the
template family. `splitForTraining` partitions the base datasets with seed
`20260720`. A complete location tuple never crosses partitions. Evaluation
template families are admitted only to evaluation.

Selection gold for `NAME` and `ADDRESS_DETAIL` is the annotated source span
after whitespace normalization. Dataset expectations that expand abbreviations
or correct typos are normalization tasks and do not count as selection
failures.

See `CONTEXT.md` for the domain language and `docs/adr/` for decisions.

## License

MIT. Use it, change it, ship it in commercial products; see `LICENSE`.

The gazetteer (`resources/gazetteer.json`) is built from `src/subdistricts.json`
in [thai-address-splitter](https://github.com/peerasak-u/thai-address-splitter)
(commit `6a365f1`, published on npm under ISC). It lists subdistrict, district,
province and postcode names only. The models are trained by this repository
and ship under the same MIT license.

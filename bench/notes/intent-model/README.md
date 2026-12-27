# Thai delivery intent experiment

The trained reader recovered the exact note on **217 of 240** new synthetic
messages (90.4%). The opt-in reader leaves the seven address fields and
the original note model unchanged. This experiment uses Bun's Thai word segmenter
(`Intl.Segmenter`). Payank supplies syllables in the earlier comparison arm.

## Reproduce

Run from the repository root with Bun 1.3.5. The training and evaluation
commands require no Payank checkout. The demo prints the clause scores,
the joined note and the UTF-16 offsets in the original text.

```sh
NOTES_TEACHER=both bun run bench/notes/intent-model/train.ts
bun run bench/notes/intent-model/evaluate.ts
bun run bench/notes/intent-model/predict.ts 'ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า' 'ถ้าทางร้านเช็กยอดแล้วโทรยืนยันด้วยค่ะ'
```

The two demo predictions are `สามารถวางไว้ที่หน้าประตู` and `null`.
To include the calibrated Payank baseline, run the [contrast experiment](../payank/contrast/README.md)
through its negative-only calibration step, then append `--payank` to the
evaluation command.

Local files in `.bench-results/intent/` include the split dataset in
`dataset.json`, the trained classifier in `full.json` and all scores,
confusion matrices and failures in `results.json`. These are generated files.
The local full model is 2,328,197 bytes and contains vocabulary fragments.
Run `bun run bench/notes/intent-model/export.ts` after training to rebuild
`resources/intent-model.json`. The exporter replaces feature text with pairs
of 32-bit fingerprints, checks for collisions and verifies all four weights
per feature after decoding. Only the optional `jaana/intent-notes` entry
point includes this data. Word boundaries may vary with the runtime's ICU
version.

| File | SHA-256 |
|---|---|
| dataset.json | e1fea82f5873008bbe5febe60dc3db35aa003ed357c0c7c933e3202f89e0b4e9 |
| full.json | b35f9371149449d07ecbbc9fcd7e2668b46dae5f9326ba8b89383d065e70c5e9 |

## Data and training

The classifier predicts one of four intents. A courier clause can be a
request, restriction, direction, payment instruction or useful fact. Seller
covers shop requests, orders and administrative chat. Inquiry covers shipping
questions and tracking requests. Report describes a past delivery or problem.

* [data.ts](data.ts) derives labels from the topics and bracketed notes in the
  two earlier 400-message training additions. Tracking and status rows have
  explicit exceptions. [pairs.txt](pairs.txt) adds 24 groups of four related
  utterances. Every fifth line within each source group goes to development,
  including all clauses or variants from that line. [extra.txt](extra.txt)
  adds 120 training examples for hard cases.
* Training has 872 full-weight examples and 5,660 examples with weight 0.1
  from the chat training pool. Those comprise 1,812 distinct annotated note
  spans and 3,848 free text fragments from records where no teacher found a
  note. Background fragments get the broad seller label. Topic-derived and
  teacher-derived labels can contain noise. Development has 184 examples.
  Normalized train and development utterances are disjoint.
* [train.ts](train.ts) fits four deterministic multinomial logistic regressions.
  Each uses character 2–5 grams. Optional features include Thai words,
  adjacent word pairs, cue groups and combinations of those groups. All
  features must occur in at least two samples. The full model scored
  170/184 on development, with macro F1 91.3% and courier F1 97.1%.
* [reader.ts](../../../src/notes/intent/reader.ts) splits the text outside the shipped field spans at
  line breaks, particles and some question/action boundaries. The shipped
  character reader provides prior spans. A courier score can suppress a span,
  expand it to a clause, or add a missed clause. Short fragments, non-Thai
  text and some mixed order lines retain the character reader's boundaries.
  Thresholds are heuristic and scores are uncalibrated. The extraction
  results include these rules for all four classifier variants.

## First evaluation after freezing the model and decoder

[fresh.txt](fresh.txt) contains 100 single-intent messages (40 courier,
20 each of the other classes) and 20 mixed messages. Each runs alone and
with a recipient, for 240 records with 120 positives. The two renderings
of each message are correlated. The evaluation rejects exact normalized
overlap of these messages or their gold notes with classifier train or dev.
All examples are synthetic and written within this experiment. Similar
phrasing may occur across sets. The sealed notes.v5 set was left untouched.

| Reader | Intent /100 | Exact /240 | Spurious /120 | Missed /120 | Character P / R / F1 |
|---|---:|---:|---:|---:|---:|
| Shipped 0.3.2 | — | 114 | 77 | 22 | .466 / .798 / .589 |
| Previous calibrated Payank | — | 173 | 38 | 9 | .687 / .900 / .779 |
| Character classifier | 89 | 202 | 16 | 15 | .823 / .849 / .835 |
| + words | 89 | 212 | 10 | 11 | .885 / .885 / .885 |
| + cues only | 89 | 208 | 18 | 8 | .805 / .907 / .853 |
| + words and cues | 91 | 217 | 12 | 4 | .865 / .936 / .899 |

The full model has four-class macro F1 90.5% and courier F1 92.9%.
On message-level note presence, precision is 90.6% and recall is 96.7%.
Exact match compares joined notes, including empty predictions. The full
reader scored 106/120 standalone, 111/120 with an address and 38/40 on the
mixed subset. Eight records had gold characters inside predicted address
fields. The reader cannot recover those characters without changing the fields.

| Actual / predicted | Courier | Seller | Inquiry | Report |
|---|---:|---:|---:|---:|
| Courier | 39 | 1 | 0 | 0 |
| Seller | 2 | 17 | 1 | 0 |
| Inquiry | 1 | 1 | 18 | 0 |
| Report | 2 | 1 | 0 | 17 |

One remaining false positive is `รอบก่อนเคยขอให้โทรหาแม่แต่เขาโทรหาหนูแทน`.
One missed instruction is `มาแล้วถ่ายรูปตำแหน่งที่วางของส่งให้ที`.
These examples illustrate reported speech and the ambiguous recipient of
a request for a photo. Test on independently labelled chat before rollout.

## Regression checks

The older synthetic sets and chat development set have been used for
diagnostics. Two short normalized phrases from the frozen set occur in
existing chat training annotations. Treat these as regression results.

| Reader | Chat dev /730 | Previous /448 | Follow-up /120 | Contrast /400 | Frozen /60 |
|---|---:|---:|---:|---:|---:|
| Shipped | 701 | 233 | 31 | 200 | 48 |
| Calibrated Payank | 697 | 346 | 81 | 298 | 60 |
| Full | 706 | 433 | 110 | 385 | 60 |

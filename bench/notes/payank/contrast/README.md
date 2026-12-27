# Follow-up to #16 · separating questions and courier requests

**The strongest lever was training data.** The existing 11,996 training rows contain
10,149 unique strings. Only 34 match the probe
`/หรือยัง|รึยัง|กี่โมง|วันไหน|เมื่อไหร่|กี่วัน|ถึงไหน/u`. This is a coverage
check for a few expressions, not a count of all questions.

I added 1,280 synthetic training rows. Each pairing contributes four examples
with the same context, a question or seller message on its own, a delivery
instruction alone, and both orders of the two clauses. The generator uses
40 phrases per side, eight pairings each, with different layouts, spacing and
particles. The original tagger supplies field masks. Both retrains use these
same 13,276 rows and the prior dimensions, quantization, margin and epochs.

Three postprocessing settings use the same weights per row below.

- **Original** uses the 0.3.2 repair and trimming rules.
- **Bounded** refuses to extend a decoded note by more than six UTF-16 units
  on either side. It also protects the spelling `เจ้า` from trimming as `จ้า`.
- **Selective** keeps that spelling fix. It blocks a long extension only if
  it contains a possible question or particle boundary. It retains the existing
  check for a question ending at the edge. An earlier version treated words
  like `วันไหน` anywhere in a long gap as boundaries. That failed the existing
  conditional timing test, so the final version leaves those words to the
  end-anchored check.

## Exact notes

| Training | Repair | Dev /730 | Previous /448 | New /400 | Follow-up /120 |
|---|---|---:|---:|---:|---:|
| Original | Original | 701 | 233 | 200 | 31 |
| Original | Bounded | 701 | 224 | 188 | 33 |
| Original | Selective | 701 | 248 | 210 | 36 |
| Payank | Original | 698 | 242 | 195 | 33 |
| Payank | Bounded | 698 | 237 | 187 | 39 |
| Payank | Selective | 698 | 258 | 210 | 40 |
| Extra examples | Original | 696 | 282 | 246 | 51 |
| Extra examples | Bounded | 695 | 289 | 249 | 65 |
| Extra examples | Selective | 695 | 312 | 274 | 68 |
| Extra examples + Payank | Original | 700 | 287 | 248 | 52 |
| Extra examples + Payank | Bounded | 700 | 298 | 253 | 69 |
| Extra examples + Payank | Selective | 700 | 325 | 282 | 72 |

On the 400 messages, adding training data alone reduced exact errors from
200 to 154 (23%). Selective repair reduced them to 126 (37% relative to
baseline). Payank then reduced 126 to 118 (6.3% relative to the matched
reader, 41% overall). This remains below the 20% incremental threshold for
adopting Payank. Both retrains return `สามารถวางไว้ที่หน้าประตู` for the
issue example with original or selective repair.

| New set | Char P/R/F1 | No-gold FP /152 | Completely missed /248 | Requests exact /80 | Mixed exact /104 |
|---|---|---:|---:|---:|---:|
| Original | .584/.755/.659 | 61 | 52 | 56 | 20 |
| Extra + selective | .733/.856/.789 | 50 | 24 | 66 | 64 |
| Extra + Payank + bounded | .787/.790/.788 | 47 | 27 | 48 | 65 |
| Extra + Payank + selective | .733/.855/.790 | 47 | 27 | 71 | 64 |

The 400 messages contain 100 authored utterances in four contexts. Results
for the original and bounded settings were inspected before trying selective
repair. The follow-up uses 40 additional utterances in three contexts each,
half of them mixed clauses. It was written after defining selective repair,
before the timing regression fix. The two selective retrains still scored
68 and 72 after the fix. The 448 previous cases are regression data. All
examples are synthetic and layouts within a family are correlated. The
evaluator rejects exact overlap with training and development messages.
These results guide another experiment, not an estimate of live accuracy.

## Recommendation

Keep both variants experimental. Start with the extra examples and selective
repair as the next control. Add more naturally written, independent families
covering complete instructions and seller messages before a final evaluation.
The Payank variant with selective repair scored 57/60 on frozen intent
(original 48, extra + selective 53), but dev character recall fell from .844
to .818 (.821 without Payank). On dev it fixed two records and broke three,
including lost text in timing and surprise-delivery instructions. The extra
examples without Payank also missed fewer whole notes on the 400 cases.
Both selective retrains passed all 307 existing tests. No production change,
sealed v5 reread, new package latency claim or change to name/address tagging.

## Reproduction

Run from the Jaana root after the [first experiment's training step](../README.md).
The follow-up uses its A and D builds, cache and pinned source. Changes apply
only to disposable copies. All arms share the tagger predictions. The selective
and bounded experimental bundles support both feature schemas. Evaluation
checks span bounds, surrogate safety and field exclusions. Detailed results
are written to `.bench-results/contrast/results.json`.

```sh
export NOTES_TEACHER=both
bash bench/notes/payank/contrast/train.sh
bash bench/notes/payank/contrast/boundary.sh
bun run bench/notes/payank/contrast/evaluate.ts
bash bench/notes/payank/contrast/regressions.sh
```

SHA-256 over the ordered JSON arrays, deterministic generation with no random seed.

```text
extra  96a3086fd26707426ead5298206067374a09ed6a29cee72d501a78e7e8df2984
new    9e96c497647b8e0523dca8bd0a72345af5f088c06c2249654156880f73e549e3
check  94b0bf6a5684cecedc1bb441215294bc10908555779c2eba055fab2619de436e
```

## Additional 400 training messages

[additional.txt](additional.txt) contains 400 distinct synthetic message bodies
in ten groups of 40. Brackets mark literal courier notes. The two characters
`\n` in a fixture represent a line break. Each body is used once. Some receive
a synthetic recipient, with the same location tuples as the first batch.
The 280 positives contain 320 pieces covering timing, contact, handoff,
warnings, directions, multiple instructions and mixed intent. The 120
negatives cover order status, messages to the seller and recipient details.

The first 1,280 extra rows are unchanged. The expanded run adds the 400 rows
to both training arms for 13,676 rows total, including 4,694 with notes.
During preparation we clarified some recipient layouts where the tagger
masked part of an instruction. Generation rejects any new masked gold or
duplicate message. The evaluator also checks for exact message overlap with
the original train, dev and three synthetic evaluation sets. The original
trimmer would split five literals containing `เจ้า`. Keep the annotated words
intact in training. The selective rule already protects them.

### Exact note records with selective repair

| Training | Dev /730 | Previous /448 | New /400 | Follow-up /120 | Intent /60 |
|---|---:|---:|---:|---:|---:|
| Characters + 1,280 | 695 | 312 | 274 | 68 | 53 |
| Characters + 1,680 | 695 | 338 | 280 | 77 | 56 |
| Payank + 1,280 | 700 | 325 | 282 | 72 | 57 |
| Payank + 1,680 | 698 | 344 | 279 | 81 | 59 |

On the existing 400 **evaluation** messages, the expanded Payank reader
missed 18 entire notes instead of 27 and generated 50 spurious notes instead
of 47. Character recall rose from .855 to .876 and precision fell from .733
to .731. Dev recall moved from .818 to .819, still below the shipped .844.
Both expanded readers reproduced the desired issue example and passed 307
existing tests each. These are repeated synthetic regression measurements.
Keep the shipped model unchanged. The next independent evaluation should
include seller requests and status messages that look like courier instructions.

Run the four reproduction commands above with `CONTRAST_PLUS_400=1` exported
for the entire run. This writes to `.bench-results/contrast-plus400` and keeps
the earlier run intact. Unset the variable to reproduce the first batch.
The SHA-256 of the expanded 1,680-row JSON including predicted masks is
`d45e4ea833a374ef2cfefe9ad89277ecc726b0e5d370aff4767da3055b10aace`.

## Adding 400 messages without notes

[negatives.txt](negatives.txt) contains 400 newly written Thai messages, each
used once. Ten groups of 40 cover arrival, dispatch, tracking, past deliveries,
seller contact, packing, payment, inventory, product descriptions and order
changes or returns. A report of where a driver left a parcel differs from
a request to leave it there. Every new example has empty gold. All 1,680
previous extra records, including predicted masks, are unchanged. The two
readers trained on 14,076 rows including 4,694 with notes.

The **400 evaluation messages** are the previous synthetic benchmark, separate
from these new training examples. FP counts predictions on 152 messages with
no note. Misses count empty predictions on the 248 messages with notes. Exact
also penalizes partial or overlong notes. All runs below use selective repair.

| Reader | Extra rows | Exact /400 | FP | Missed | Character P/R/F1 | Intent /60 | Tests /307 |
|---|---:|---:|---:|---:|---|---:|---:|
| Characters | 1,680 | 280 | 52 | 23 | .722/.867/.788 | 56 | 307 |
| Characters | 2,080 | 291 | 21 | 46 | .841/.760/.799 | 54 | 306 |
| Characters, bias +54 | 2,080 | 298 | 31 | 22 | .809/.853/.831 | 55 | 305 |
| Payank | 1,680 | 279 | 50 | 18 | .731/.876/.797 | 59 | 307 |
| Payank | 2,080 | 285 | 15 | 54 | .870/.716/.786 | 58 | 306 |
| Payank, bias +87 | 2,080 | 298 | 29 | 23 | .816/.852/.834 | 60 | 307 |

| Exact records with selective repair | Dev /730 | Previous /448 | Follow-up /120 |
|---|---:|---:|---:|
| Characters, 1,680 | 695 | 338 | 77 |
| Characters, 2,080 | 700 | 322 | 76 |
| Characters, 2,080 adjusted | 692 | 334 | 71 |
| Payank, 1,680 | 698 | 344 | 81 |
| Payank, 2,080 | 698 | 326 | 80 |
| Payank, 2,080 adjusted | 697 | 346 | 81 |

The negative-only addition made the readers more conservative. Both retrains
initially dropped `วันไหน` from `วันไหนมาส่งโทรก่อนนะ`. A separate diagnostic
raised the note bias by the smallest nonnegative integer shift up to 256 that
restored the **shipped reader's dev character recall** (.844). The shifts were
chosen on dev only. Both reached .848 on dev. The adjusted character reader
included an adjacent timing question in two tests. The adjusted Payank reader
passed every existing test. It still missed five more whole notes than the
previous Payank reader on the 400 messages. These are exploratory, repeated
measurements on correlated synthetic families. No production weights changed.

Run the first Payank training step as above, then run these commands individually.
The two regression commands deliberately return nonzero for the recorded failures.
Both arms run even when one fails. The diagnostic saves separate adjusted models
in `.bench-results/contrast-negatives/calibrated`.

```sh
export NOTES_TEACHER=both CONTRAST_NEGATIVES=1
bash bench/notes/payank/contrast/train.sh
bash bench/notes/payank/contrast/boundary.sh
bun run bench/notes/payank/contrast/evaluate.ts
bash bench/notes/payank/contrast/regressions.sh
bun run bench/notes/payank/contrast/recall.ts
bash bench/notes/payank/contrast/regressions.sh --calibrated
unset CONTRAST_NEGATIVES
```

This flag includes the earlier 400 automatically. SHA-256 for the ordered
2,080 extra examples with masks is
`f1972c1d2b28440820da7b3cdd42e910f160efeac3f8a872d2ca7ffd1f03b061`.

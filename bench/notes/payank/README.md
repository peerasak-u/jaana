# Payank and delivery notes · 2026-12-27

**Keep Jaana 0.3.2 unchanged.** In [#16](https://github.com/peerasak-u/jaana/issues/16),
the adoption threshold was a 20% relative reduction in exact-note errors on new messages.
That requires at most 172 errors out of 448. The best result was 206.
All five builds included the status question in the example from the issue.

See the [follow-up experiment](contrast/README.md) for paired training examples
and a more selective rule for repairing partial words.

## What changed

A is [Jaana f2cd62c](https://github.com/peerasak-u/jaana/commit/f2cd62c830e55691ec904c589642068efad033f9).
A′ uses the original trainer and reproduces the shipped JSON byte for byte.
B adds recognized status, position within a syllable and a capped length using
[Payank 6aa459f](https://github.com/peerasak-u/payank/commit/6aa459fcce4b79ed8002e7873fa3ef56da15053d)
with `lexicon: false`. C adds the spelling at offsets −1, 0 and +1 and both
adjacent pairs. D keeps C's features and enables Payank's unigram and bigram priors.

The patch applies only to a disposable copy. It segments each free stretch once.
Masked fields, newlines, unknowns and other spans break syllable context. The decoder
can still place boundaries independently of Payank. Each experiment has a separate
schema. Untagged weights use only the original features. No Payank code is committed
or shipped. The pinned repository has no explicit license file. Confirm redistribution
terms with the author before bundling in a release.

## Fresh evaluation

Gold uses literal UTF-16 ranges after GUIDE v3 trimming. Exact compares joined text,
including null. Span matches require both endpoints. Character metrics exclude whitespace.
FP counts records with a prediction and no gold. Misses count records with gold and no
prediction. A partial or unrelated prediction can still fail exact and span scoring.

| Arm | Exact /448 | Errors | Reduction vs A′ | Span P/R/F1 | Character P/R/F1 | FP /176 | Misses /272 |
|---|---:|---:|---:|---|---|---:|---:|
| A | 233 | 215 | — | .500/.616/.552 | .639/.806/.713 | 60 | 52 |
| A′ | 233 | 215 | — | .500/.616/.552 | .639/.806/.713 | 60 | 52 |
| B | 236 | 212 | 1.4% | .507/.616/.556 | .642/.799/.712 | 60 | 55 |
| C | 239 | 209 | 2.8% | .500/.630/.558 | .638/.834/.723 | 56 | 43 |
| D | 242 | 206 | 4.2% | .510/.620/.560 | .650/.815/.723 | 53 | 48 |

| Group | Metric | A and A′ | B | C | D |
|---|---|---:|---:|---:|---:|
| Status questions | False positives /96 ↓ | 47 | 47 | 43 | 41 |
| Instructions only | Missed entirely /88 ↓ | 29 | 28 | 25 | 26 |
| Instructions only | Exact /88 | 54 | 56 | 58 | 57 |
| Glued question and instruction | Exact /96 | 9 | 10 | 7 | 8 |
| Landmark directions | Exact /40 | 38 | 38 | 38 | 38 |
| Backup contacts | Exact /32 | 12 | 12 | 12 | 12 |
| Names and address details | Exact notes /40 | 40 | 40 | 40 | 40 |
| Multiple recipients | Exact /32 | 31 | 31 | 31 | 32 |
| Long messages | Exact /24 | 0 | 0 | 0 | 0 |

The 448 synthetic messages are four renderings of each of 112 authored families.
All renderings stay together in evaluation. They share clauses and some layouts,
especially the long order text. Treat the results as paired diagnostics with correlated
examples. They do not estimate production accuracy. The 40 address cases check false
notes. They do not measure name extraction accuracy. Every non-note output, including
recipients, field spans, inferred fields and warnings, matched across builds. All
checked spans sliced back to the original text and no note overlapped a field.

### Why glued clauses remain difficult

A post-evaluation diagnostic compared the frozen predictions with whitespace expansion
disabled, keeping the same weights and trimming. Among the 96 glued messages,
expansion repaired 3 exact matches and broke 13 in A. In D it repaired 4 and broke 15.
D was wrong in both modes on 73 messages. This points to two separate follow-ups,
training on more mixed clauses and testing a narrower expansion rule on new data.
In the issue example A already includes `ส่งแล้วหรือยังคะ` before expansion.

The current particle rule also treats the substring `จ้า` in `เจ้าหน้าที่` and `เจ้าของ`
as a clause separator. The eight fixtures containing these words retain the human
reading. No trimming rules changed for this experiment.

## Regression checks

| Arm | Dev exact /730 | Dev char F1 | Frozen intent exact /60 | Intent char P/R/F1 | v5 exact /120 | v5 char P/R/F1 |
|---|---:|---:|---:|---|---:|---|
| A and A′ | 701 | .870 | 48 | .808/.938/.868 | 97 | .966/.923/.944 |
| B | 699 | .867 | 49 | .794/.982/.878 | 99 | .968/.927/.947 |
| C | 698 | .863 | 49 | .799/.982/.881 | 100 | .969/.928/.948 |
| D | 698 | .864 | 49 | .800/.985/.883 | 101 | .978/.924/.950 |

The same tagger scored 110/120 on all seven fields on v5. The sealed set was read
for aggregate regressions only, once per distinct model. A′ reuses A's scores.
The frozen intent set and v5 already include the #13 and #14 fixes in the baseline.

## Cost and collisions

The final browser ESM builds ran interleaved under Bun 1.3.5 on an Apple M4.
Each parser warmed up on 60 inputs. The input stride was 41 modulo 448 and the
first arm rotated on each input. Times are nearest-rank p95 for full parse calls,
excluding construction and assertions. The separate length stratum used the first
500 UTF-16 units of each of 24 long messages, five rotations per message.
Runtime size sums gzip bytes of index.js and the three built resource modules.

| Arm | Runtime bytes | Δ bytes | p95 ms /448 | p95 ms at 500 units |
|---|---:|---:|---:|---:|
| A | 326412 | 0 | 45.046 | 42.038 |
| A′ | 326412 | 0 | 45.272 | 43.627 |
| B | 329677 | +3265 | 46.303 | 43.350 |
| C | 330773 | +4361 | 46.387 | 44.440 |
| D | 331794 | +5382 | 46.434 | 43.570 |

All three were within the size and overall latency budgets. The different timings
for identical A and A′ illustrate run variation. C at 500 units was 2.402 ms slower
than A and 0.813 ms slower than A′. The 307 existing tests passed for each arm after
adding a legacy path for unversioned weights. Rebuilding after this compatibility
fix reproduced all model hashes and fresh accuracy metrics.

The original 65,536 buckets already have 64,603 distinct active indices on train.
B adds 11 distinct keys in 11 buckets, 10 shared with original features.
C adds 22,785 keys in 19,291 buckets, 19,008 shared. D adds 22,596 keys in
19,164 buckets, 18,888 shared. This measures potential interference, without
establishing that collisions caused the errors.

## Reproduce

Use Bun 1.3.5 from the repository root with the baseline commit available locally.
The first training run needs Git access to Payank. Outputs and scratch builds stay
under `.bench-results`. Training uses 11,996 rows including both teacher labels,
12 epochs, margin 1, 65,536 buckets and the original int8 quantization. No additional
labels, threshold search or random seed. The trainer sorts by FNV-1a of
`${epoch}:${index}`. The fixture generator uses fixed arrays and modular indexing.
All candidates were fixed before fresh evaluation.

```sh
bun install --frozen-lockfile
export NOTES_TEACHER=both
bun run bench:notes --set dev
bun run bench/notes/intent.ts
bun run bench:notes --set test --read-holdout
bash bench/notes/payank/train.sh
bun run bench/notes/payank/evaluate.ts
bun run bench/notes/payank/collisions.ts
bun run bench/notes/payank/diagnose.ts
bash bench/notes/payank/regressions.sh --read-holdout
bun test
bun run typecheck
bun run build
```

SHA-256 over JSON.stringify of the ordered examples including masks for train and dev,
and over the original files for the two existing regression sets.

```text
train   b06b5cd563786a057494983fd2a03752dd9a4347dcedb2add24e30a377876da2
dev     d3819018519756db46511eb8c427d28f09213068b7d4b2fe874961f5dfaa39eb
fresh   59c379f3bead80faade61f3f027db724b4c1421ab1da5405b272b9102fd65036
intent  ee3d431d8c5b47a4fba1206f5b77bdb1b661ee6e787287bba677da0126e58598
v5      fa914720c1006ab46a985ee8d86b87e3cbc7ff8478f157d745fa464e8904a477
```

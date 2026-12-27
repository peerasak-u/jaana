import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createTaggerParser } from "../../../src";
import { createNoteReader, joinNotes, type NoteReader } from "../../../src/notes/model";
import { loadParserResources } from "../../gazetteer";
import { intentExamples } from "../intent";
import { loadNoteSet } from "../data";
import { scoreNotes, type NoteExample } from "../score";
import { holdout } from "../payank/holdout";
import { check } from "../payank/contrast/check";
import { unseen } from "../payank/contrast/unseen";
import { fresh } from "./fresh";
import { reader } from "../../../src/notes/intent/reader";
import { evaluate, output } from "./train";

const { locations } = await loadParserResources("resources/gazetteer.json");
const parser = createTaggerParser(await Bun.file("resources/tagger-model.json").json(), locations);
const base = createNoteReader(await Bun.file("resources/notes-model.json").json());
const { train, dev } = await Bun.file(output + "/dataset.json").json();
const { single, records } = await fresh([...train, ...dev]);
function mask(rows: Pick<NoteExample, "id" | "raw" | "gold">[]): NoteExample[] {
	return rows.map((x) => ({ ...x, spans: parser.parse(x.raw).spans, goldAddress: [] }));
}
const test = mask(records);
const sets = {
	frozen: intentExamples,
	fresh: test,
	standalone: test.filter((x) => x.id.endsWith("-0")),
	addressed: test.filter((x) => x.id.endsWith("-1")),
	mixed: test.filter((x) => x.id.startsWith("mixed-")),
	dev: await loadNoteSet("dev"),
	unseen: mask(unseen()),
	holdout: mask(holdout()),
	check: mask(check()),
};
const readers: Record<string, NoteReader> = { shipped: base };
const prev = ".bench-results/contrast-negatives";
if (process.argv.includes("--payank")) {
	const prior = await import(resolve(prev + "/selective.js"));
	readers.payank = prior.createNoteReader(await Bun.file(prev + "/calibrated/payank/notes-model.json").json());
}
// The same masks and decoder thresholds are used for all four feature sets.
const results: Record<string, unknown> = {};
for (const mode of ["chars", "words", "cues", "full"]) {
	const model = await Bun.file(output + "/" + mode + ".json").json();
	readers[mode] = reader(model, base);
	const { errors, ...s } = evaluate(model, single);
	console.log(mode, JSON.stringify(s));
	results[mode + "-intent"] = { ...s, errors, dev: evaluate(model, dev) };
}

for (const [name, r] of Object.entries(readers)) {
	const scores: Record<string, unknown> = {};
	for (const [id, rows] of Object.entries(sets)) {
		const blocked = rows.filter((x) =>
			x.gold.some((g) => x.spans.some((f) => f.end > g.start && f.start < g.end)),
		).length;
		const s = scoreNotes(rows, ({ raw, spans }) => {
			const prediction = r.read(raw, spans);
			let last = 0;
			for (const p of prediction) {
				assert(p.start >= last && p.end > p.start && p.end <= raw.length);
				assert(!spans.some((f) => f.end > p.start && f.start < p.end));
				assert(!/[\r\n]|[\uD800-\uDFFF]/u.test(raw.slice(p.start, p.end)));
				last = p.end;
			}
			return prediction;
		});
		const missed = s.failures.filter((x) => !x.predicted).length;
		scores[id] = { ...s, missed, blocked };
		console.log(
			name,
			id,
			s.exact,
			s.records,
			s.spurious,
			missed,
			blocked,
			...Object.values(s.chars).map((v) => v.toFixed(3)),
		);
	}
	results[name] = scores;
	const example = "ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า";
	console.log(name, joinNotes(example, r.read(example, parser.parse(example).spans)));
}
await Bun.write(output + "/results.json", JSON.stringify(results, null, 2));

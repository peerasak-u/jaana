// Run after train.sh. Use built browser ESM for both predictions and timing.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { TaggerParser } from "../../../src";
import { joinNotes, type NoteModel } from "../../../src/notes/model";
import { loadNoteSet } from "../data";
import { scoreNotes, type NoteExample } from "../score";
import { holdout } from "./holdout";

const root = resolve(".bench-results/notes16");
const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const data = holdout();
const splits: Record<string, string> = { fresh: digest(data) };
for (const set of ["train", "dev"] as const) {
	const examples = await loadNoteSet(set);
	splits[set] = digest(examples);
	const known = new Set(examples.map(x => x.raw));
	assert(data.every(x => !known.has(x.raw)));
}
console.log({ splits });

const arms = ["A", "matched", "B", "C", "D"];
const parsers: TaggerParser[] = [];
const models: NoteModel[] = [];
const sizes: number[] = [];
const baseline = (await import(`${root}/A/index.js`)).createNoteReader((await import(`${root}/A/notes-model.js`)).default);
const predictions = arms.map(() => new Map<string, { start: number; end: number }[]>());
for (const arm of arms) {
	const path = `${root}/${arm}`;
	const { createTaggerParser, expandGazetteer, createNoteReader }: typeof import("../../../src") = await import(`${path}/index.js`);
	const resource = async (name: string) => (await import(`${path}/${name}.js`)).default;
	const notes = await resource("notes-model");
	if (models.length >= 2) {
		const legacy = createNoteReader(models[0]!);
		for (const x of data.slice(0, 12)) {
			assert.deepEqual(legacy.read(x.raw, []), baseline.read(x.raw, []));
		}
		assert.throws(() => createNoteReader({ ...notes, featureSchema: "other" } as NoteModel), /schema/);
		for (const other of models.slice(2)) assert.throws(() => createNoteReader(other), /schema/);
	}
	models.push(notes);
	parsers.push(createTaggerParser(await resource("tagger-model"), expandGazetteer(await resource("gazetteer")), { notes }));
	let size = 0;
	for (const file of ["index", "notes-model", "tagger-model", "gazetteer"]) {
		size += Bun.gzipSync(await Bun.file(`${path}/${file}.js`).bytes()).length;
	}
	sizes.push(size);
}
assert.deepEqual(models[0], models[1]);

const timings = arms.map(() => ({ fresh: [] as number[], units500: [] as number[] }));
const probes = data.filter(x => x.group === "long").map(x => x.raw.slice(0, 500));
assert(probes.every(x => x.length === 500));
function measure(raw: string, round: number, set?: "fresh" | "units500", id?: string) {
	let reference;
	for (let j = 0; j < parsers.length; j++) {
		const i = (round + j) % parsers.length;
		const parser = parsers[i]!;
		const start = performance.now();
		const parsed = parser.parse(raw);
		const ms = performance.now() - start;
		if (set) timings[i]![set].push(ms);
		const { notes, noteSpans, ...fields } = parsed;
		reference ??= fields;
		assert.deepEqual(fields, reference);
		assert.equal(fields.raw, raw);
		assert(noteSpans);
		assert.equal(joinNotes(raw, noteSpans), notes);
		for (const span of [...fields.spans, ...noteSpans]) {
			assert.equal(raw.slice(span.start, span.end), span.text);
			assert(span.start >= 0 && span.start < span.end && span.end <= raw.length);
		}
		for (const { start, end, text } of noteSpans) {
			assert(!/[\n\uD800-\uDFFF]/u.test(text));
			assert(!fields.spans.some(field => field.start < end && start < field.end));
		}
		if (id) predictions[i]!.set(id, noteSpans.map(({ start, end }) => ({ start, end })));
	}
}

for (let i = 0; i < 60; i++) measure(data[(i * 41) % data.length]!.raw, i);
for (let i = 0; i < data.length; i++) {
	const x = data[(i * 41) % data.length]!;
	measure(x.raw, i, "fresh", x.id);
	if (i % 40 === 0) console.error(`fresh ${i}/${data.length}`);
}
assert.deepEqual(predictions[0], predictions[1]);
for (let k = 0; k < 5; k++) {
	for (const [i, raw] of probes.entries()) measure(raw, k + i, "units500");
}
function p95(ms: number[]) {
	return Number(ms.sort((a, b) => a - b)[Math.ceil(ms.length * 0.95) - 1]!.toFixed(3));
}
const diagnostic = "ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า";
const report = arms.map((arm, i) => {
	const read = (x: NoteExample) => predictions[i]!.get(x.id)!;
	const { exact, chars, spurious, withGold } = scoreNotes(data, read);
	let hit = 0, predicted = 0, actual = 0;
	for (const x of data) {
		predicted += read(x).length;
		actual += x.gold.length;
		hit += x.gold.filter(g => read(x).some(p => p.start === g.start && p.end === g.end)).length;
	}
	const byGroup = Object.fromEntries([...new Set(data.map(x => x.group))].map(group => {
		const records = data.filter(x => x.group === group);
		const score = scoreNotes(records, read);
		return [group, { n: records.length, exact: score.exact, fp: score.spurious,
			missed: records.filter(x => x.gold.length && !read(x).length).length }];
	}));
	return { arm, modelHash: digest(models[i]), bytes: sizes[i], p95: p95(timings[i]!.fresh), units500: p95(timings[i]!.units500),
		exact, withGold, spurious, missed: data.filter(x => x.gold.length && !read(x).length).length,
		span: { precision: hit / predicted, recall: hit / actual, f1: 2 * hit / (predicted + actual) },
		chars, byGroup, diagnostic: parsers[i]!.parse(diagnostic).notes };
});
await Bun.write(`${root}/results.json`, JSON.stringify({ splits, report }, null, 2));
console.log(JSON.stringify(report, null, 2));

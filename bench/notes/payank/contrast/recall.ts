// Post-experiment diagnostic. Fit a bias on dev only, then check the frozen
// bias on the existing synthetic regression sets. Save separate diagnostic models for regression tests.
import { resolve } from "node:path";
import type { NoteModel } from "../../../../src";
import { loadNoteSet } from "../../data";
import { scoreNotes, type NoteExample } from "../../score";
import { holdout } from "../holdout";
import { check } from "./check";
import { unseen } from "./unseen";

const root = resolve(".bench-results/contrast-negatives");
const original = resolve(".bench-results/notes16/A");
const api: typeof import("../../../../src") = await import(`${original}/index.js`);
const { createNoteReader }: typeof api = await import(`${root}/selective.js`);
const dev = await loadNoteSet("dev");
function score(rows: NoteExample[], reader: ReturnType<typeof createNoteReader>) {
	const { exact, spurious, chars, detection, withGold } = scoreNotes(rows, x => reader.read(x.raw, x.spans));
	return { exact, spurious, missed: Math.round(withGold * (1 - detection.recall)), chars };
}
const target = score(dev, api.createNoteReader((await import(`${original}/notes-model.js`)).default)).chars.recall;
console.log({ target });
const work = (await Bun.file(`${root}/work`).text()).trim();
const engine = await import(`${work}/src/notes/model.ts`);
const arms = [];
for (const arm of ["chars", "payank"]) {
	const model: NoteModel = (await import(`${root}/${arm}/notes-model.js`)).default;
	// Cache emissions from the isolated selective build while sweeping the bias.
	const weights = new Int8Array(Buffer.from(model.weights, "base64"));
	const rows = new Map(dev.map(x => {
		const { rows, free } = engine.noteFeatures(x.raw, x.spans, model.dimension, arm === "payank");
		const scores: Float64Array = engine.noteScores(rows, weights, model.bias);
		return [x.id, { free, scores, breaks: engine.noteBreaks(x.raw) }];
	}));
	for (let shift = 0; shift <= 256; shift++) {
		const trial = scoreNotes(dev, x => {
			const { free, scores, breaks } = rows.get(x.id)!;
			const labels = engine.decodeNotes(scores.map(value => value + shift), free, model.transitions, breaks);
			return engine.noteRanges(x.raw, labels, free);
		});
		if (trial.chars.recall >= target) {
			const adjusted = { ...model, bias: model.bias + shift, version: `${model.version}-b${shift}` };
			const reader = createNoteReader(adjusted);
			const result = score(dev, reader);
			if (result.chars.recall !== trial.chars.recall) throw new Error("cache and built reader disagree");
			console.log(arm, shift, result);
			await Bun.write(`${root}/calibrated/${arm}/notes-model.json`, JSON.stringify(adjusted));
			arms.push({ arm, reader });
			break;
		}
	}
}
if (arms.length !== 2) throw new Error("dev recall target unreachable");
const tagger = api.createTaggerParser((await import(`${original}/tagger-model.js`)).default,
	api.expandGazetteer((await import(`${original}/gazetteer.js`)).default));
for (const data of [unseen(), holdout(), check()]) {
	const cases = data.map(x => ({ ...x, spans: tagger.parse(x.raw).spans, goldAddress: [] }));
	for (const { arm, reader } of arms) console.log(arm, cases.length, score(cases, reader));
}

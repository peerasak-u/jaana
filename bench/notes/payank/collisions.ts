// Compare distinct experimental keys with the occupied baseline hash buckets.
import { resolve } from "node:path";
import { noteFeatures } from "../../../src/notes/model";
import { fnv1a } from "../../chat/markup";
import { loadNoteSet } from "../data";
import { syllableFeatures } from "./features";

const root = resolve(".bench-results/notes16");
const work = (await Bun.file(`${root}/work`).text()).trim();
const { segment } = await import(`${work}/src/notes/payank/index.ts`);
const dimension = 65536;
const used = new Set<number>();
const variants = await Promise.all(["B", "C", "D"].map(async arm => ({
	arm, config: (await import(`${root}/${arm}/experiment.ts`)).config, keys: new Set<string>(),
})));
for (const { raw, spans } of await loadNoteSet("train")) {
	const { rows, free } = noteFeatures(raw, spans, dimension);
	for (const row of rows) for (const slot of row) used.add(slot);
	for (const { config, keys } of variants) {
		for (const row of syllableFeatures(raw, free, segment, config)) {
			for (const key of row) keys.add(key);
		}
	}
}
console.log("baseline buckets", used.size);
for (const { arm, keys } of variants) {
	const slots = new Set([...keys].map(key => fnv1a(key) % dimension));
	console.log(arm, { keys: keys.size, slots: slots.size, shared: [...slots].filter(slot => used.has(slot)).length });
}

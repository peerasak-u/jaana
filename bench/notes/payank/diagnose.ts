// After evaluation only. Count glued-clause errors recovered or introduced
// by whitespace expansion. Do not use this set for model selection.
import { resolve } from "node:path";
import { joinNotes } from "../../../src/notes/model";
import { holdout } from "./holdout";

const root = resolve(".bench-results/notes16");
const { createTaggerParser, expandGazetteer }: typeof import("../../../src") = await import(`${root}/A/index.js`);
const parser = createTaggerParser((await import(`${root}/A/tagger-model.js`)).default,
	expandGazetteer((await import(`${root}/A/gazetteer.js`)).default));
const cases = holdout().filter(x => x.group === "glued").map(x => ({ ...x, spans: parser.parse(x.raw).spans }));
for (const arm of ["A", "B", "C", "D"]) {
	const { createNoteReader }: typeof import("../../../src") = await import(`${root}/${arm}/index.js`);
	const model = (await import(`${root}/${arm}/notes-model.js`)).default;
	const before = createNoteReader({ ...model, snap: false });
	const after = createNoteReader(model);
	let unchangedCorrect = 0, gained = 0, lost = 0, bothWrong = 0;
	for (const { raw, spans, gold } of cases) {
		const expected = joinNotes(raw, gold);
		const first = joinNotes(raw, before.read(raw, spans)) === expected;
		const last = joinNotes(raw, after.read(raw, spans)) === expected;
		if (first && last) unchangedCorrect++;
		else if (first) lost++;
		else if (last) gained++;
		else bothWrong++;
	}
	console.log(arm, { unchangedCorrect, gained, lost, bothWrong });
}

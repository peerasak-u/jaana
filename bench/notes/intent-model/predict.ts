// Local demo. Use the shipped parser's fields unchanged.
import { createTaggerParser } from "../../../src";
import { createNoteReader, joinNotes } from "../../../src/notes/model";
import { loadParserResources } from "../../gazetteer";
import { classify, type Model } from "../../../src/notes/intent/model";
import { clauses, reader } from "../../../src/notes/intent/reader";

const model: Model = await Bun.file(".bench-results/intent/full.json").json();
const { locations } = await loadParserResources("resources/gazetteer.json");
const parser = createTaggerParser(await Bun.file("resources/tagger-model.json").json(), locations);
const notes = reader(model, createNoteReader(await Bun.file("resources/notes-model.json").json()));
for (const raw of process.argv.slice(2)) {
	const { spans } = parser.parse(raw);
	const ranges = notes.read(raw, spans);
	const parts = clauses(raw, spans).map(({ start, end }) => {
		const text = raw.slice(start, end);
		return { text, ...classify(model, text) };
	});
	console.log(JSON.stringify({ parts, notes: joinNotes(raw, ranges), ranges }, null, 2));
}

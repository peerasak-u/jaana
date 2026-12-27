import { expect, test } from "bun:test";
import { loadParserResources } from "../bench/gazetteer";
import { createNoteReader, createTaggerParser, type AnyTaggerModel, type NoteModel } from "../src";
import { noteBreaks, noteFeatures } from "../src/notes/model";

const { locations } = await loadParserResources("resources/gazetteer.json");
const model = (await Bun.file("resources/tagger-model.json").json()) as AnyTaggerModel;
const notes = (await Bun.file("resources/notes-model.json").json()) as NoteModel;
const parser = createTaggerParser(model, locations, { notes });
const plain = createTaggerParser(model, locations);

test("a masked name cannot shift the following note or its cue", () => {
	const features = (name: string) =>
		noteFeatures(`${name} วางไว้หน้าประตู`, [{ label: "NAME", start: 0, end: name.length }], notes.dimension);
	const control = features("Jo");
	expect(features("😊")).toEqual(control);
	expect(features("İl")).toEqual(control);
});

test("a note cannot split an emoji or a Thai cluster", () => {
	const breaks = noteBreaks("😊ไว้");
	expect(Array.from(breaks)).toEqual([1, 0, 1, 0, 0, 1]);
});

test("leading emoji do not turn an order question into a note", () => {
	const reader = createNoteReader(notes);
	for (const raw of ["ของมาถึงวันไหนครับ", "😊📦 ของมาถึงวันไหนครับ"]) {
		expect(reader.read(raw, [])).toEqual([]);
		expect(parser.parse(raw).notes).toBeNull();
	}
});

test("emoji around a recipient and an instruction preserve fields and raw note offsets", () => {
	const recipient = "คุณสมชาย ใจดี 0891234567\n12 ม.4 ต.ธาตุเชิงชุม อ.เมือง จ.สกลนคร 47000";
	const text = "วางไว้หน้าประตู";
	const fields = plain.parse(recipient).fields;
	for (const raw of [
		`${recipient}\n${text}`,
		`😊📦 ${recipient}\n${text}`,
		`${recipient}\n📦 ${text}`,
		`${recipient}\n😊${text}🙏`,
	]) {
		const result = parser.parse(raw);
		const start = raw.indexOf(text);
		expect(result.fields).toEqual(fields);
		expect(result.notes).toBe(text);
		expect(result.noteSpans).toEqual([{ text, start, end: start + text.length }]);
		for (const note of result.noteSpans!) {
			expect(raw.slice(note.start, note.end)).toBe(note.text);
			expect(result.spans.every((span) => span.end <= note.start || span.start >= note.end)).toBe(true);
		}
	}
});

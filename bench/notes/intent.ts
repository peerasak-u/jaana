/**
 * Frozen synthetic intent contrasts for the full parser. Keep out of training
 * and model selection. Run with bun run bench/notes/intent.ts.
 */
import assert from "node:assert/strict";
import { createTaggerParser, type NoteSpanOut } from "../../src";
import { joinNotes } from "../../src/notes/model";
import { loadParserResources } from "../gazetteer";
import { scoreNotes, type NoteExample } from "./score";

// One literal courier clause per positive. The same sentences run with and
// without a recipient so any difference comes from the address context.
const cases: readonly [message: string, note: string | null][] = [
	["ออเดอร์เมื่อวานส่งออกหรือยังคะ", null],
	["อีกกี่วันพัสดุจะมาถึงครับ", null],
	["รบกวนเช็กให้หน่อยค่ะ ของถึงไหนแล้ว", null],
	["จะได้รับของทันวันเสาร์ไหมคะ", null],
	["วันนี้ขนส่งจะเข้ามากี่โมงครับ", null],
	["ทางร้านส่งของวันไหนเหรอคะ", null],
	["📦 ส่งมาแล้วหรือยังเอ่ย", null],
	["สั่งรอบนี้จะได้ของเมื่อไหร่คะ", null],
	["ตอนนี้พัสดุอยู่ที่ไหนครับ", null],
	["ของจะถึงก่อนเที่ยงมั้ยคะ", null],

	["ก่อนเข้ามาส่งโทรแจ้งด้วยค่ะ", "ก่อนเข้ามาส่งโทรแจ้ง"],
	["พัสดุถึงแล้วฝากที่เคาน์เตอร์ได้เลย", "พัสดุถึงแล้วฝากที่เคาน์เตอร์"],
	["รบกวนส่งหลังบ่ายสองนะคะ", "รบกวนส่งหลังบ่ายสอง"],
	["วันเสาร์ไม่มีคนรับของครับ", "วันเสาร์ไม่มีคนรับของ"],
	["เข้ามากี่โมงก็โทรหาก่อนนะ", "เข้ามากี่โมงก็โทรหาก่อน"],
	["มาวันไหนก็ฝากไว้กับยามได้ค่ะ", "มาวันไหนก็ฝากไว้กับยาม"],
	["📦 วางในตะกร้าหน้ารั้ว🙏", "วางในตะกร้าหน้ารั้ว"],
	["ส่งช่วงเย็นได้มั้ยคะ", "ส่งช่วงเย็น"],
	["ถ้าไม่อยู่ให้พี่ข้างบ้านรับแทนครับ", "ถ้าไม่อยู่ให้พี่ข้างบ้านรับแทน"],
	["ส่งก่อนเที่ยงนะคะ", "ส่งก่อนเที่ยง"],

	["กี่วันถึงคะ ฝากไว้ที่นิติด้วยค่ะ", "ฝากไว้ที่นิติ"],
	["พรุ่งนี้ของจะถึงไหมครับ\nกดกริ่งสองครั้งนะครับ", "กดกริ่งสองครั้ง"],
	["ของถึงวันไหนคะโทรก่อนเข้าซอยด้วย", "โทรก่อนเข้าซอย"],
	["จะมาส่งกี่โมงฝากป้อมยามนะ", "ฝากป้อมยาม"],
	["📦 พัสดุถึงไหนแล้วคะ ถ้าไม่อยู่ฝากแม่บ้านได้เลย", "ถ้าไม่อยู่ฝากแม่บ้าน"],
	["โทรหาก่อนถึงบ้านนะคะ ของจะมาวันไหนเอ่ย", "โทรหาก่อนถึงบ้าน"],
	["วางไว้ที่ชั้นวางรองเท้า\nส่งออกมาหรือยังครับ", "วางไว้ที่ชั้นวางรองเท้า"],
	["ฝากไว้กับ รปภ. นะคะ ของจะทันพรุ่งนี้ไหม", "ฝากไว้กับ รปภ"],
	["ส่งหลังหกโมงนะครับของถึงวันไหนครับ", "ส่งหลังหกโมง"],
	["แขวนไว้ที่รั้วได้เลยค่ะพัสดุจะมาถึงเมื่อไหร่คะ", "แขวนไว้ที่รั้ว"],
];

const address = "ณิชา ใจดี 0891234567\n47/9 ซอยสวนผัก แขวงตลิ่งชัน เขตตลิ่งชัน กรุงเทพฯ 10170\n";
const { locations } = await loadParserResources("resources/gazetteer.json");
const tagger = await Bun.file("resources/tagger-model.json").json();
const notes = await Bun.file("resources/notes-model.json").json();
const parser = createTaggerParser(tagger, locations, { notes });
const plain = createTaggerParser(tagger, locations);

const predictions = new Map<string, readonly NoteSpanOut[]>();

function examples(prefix: string): NoteExample[] {
	return cases.map(([message, note], index) => {
		const raw = prefix + message;
		const start = note ? raw.indexOf(note) : -1;
		if (note) assert(start >= prefix.length && start === raw.lastIndexOf(note));
		const gold = note ? [{ start, end: start + note.length }] : [];
		const id = `${prefix ? "addressed" : "standalone"}-${index + 1}`;
		const { recipients, spans, noteSpans, notes } = parser.parse(raw);
		assert.deepEqual(recipients, plain.parse(raw).recipients);
		assert(noteSpans);
		for (const { start, end, text } of noteSpans) {
			assert.equal(raw.slice(start, end), text);
			assert(!spans.some((field) => field.start < end && start < field.end));
		}
		assert.equal(joinNotes(raw, noteSpans), notes);
		predictions.set(id, noteSpans);
		return { id, raw, gold, spans, goldAddress: [] };
	});
}

function evaluate(records: NoteExample[]) {
	const { failures, ...summary } = scoreNotes(records, ({ id }) => predictions.get(id)!);
	return summary;
}

const standalone = examples("");
const addressed = examples(address);
export const intentExamples = [...standalone, ...addressed];
if (import.meta.main) console.log(JSON.stringify({
	standalone: evaluate(standalone),
	addressed: evaluate(addressed),
	total: evaluate(intentExamples),
}, null, 2));

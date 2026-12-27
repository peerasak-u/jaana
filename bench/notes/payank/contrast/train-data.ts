import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createTaggerParser, type AnyTaggerModel } from "../../../../src";
import { loadParserResources } from "../../../gazetteer";
import { additionalCases, negativeCases } from "./additional";
import { expanded, negatives, out } from "./settings";
import type { NoteExample } from "../../score";

// Training only. Pair the same clause with and without an instruction.
// No validation messages or templates enter this generator.
const questions = [
	"อันนี้ต้องรออีกกี่วัน", "ของที่จองส่งตอนไหน", "พัสดุใกล้มาถึงหรือยัง", "ตอนนี้อยู่ศูนย์ไหนแล้ว",
	"รอบบ่ายรถจะมาถึงกี่โมง", "ทางร้านแพ็กเสร็จหรือยัง", "ส่งมาทันใช้วันศุกร์ไหม", "ตัดรอบส่งกี่โมง",
	"จะได้เสื้อวันไหน", "ได้คิวจัดส่งรึยัง", "ขอทราบว่าส่งถึงเมื่อไร", "น้องจะได้ขนมทันพรุ่งนี้มั้ย",
	"กล่องสุดท้ายส่งไปแล้วหรือยัง", "มีรถเข้ารับของหรือเปล่า", "ถึงปลายทางวันไหน", "เช็กได้ไหมว่าของถึงไหน",
	"วันอาทิตย์มีรอบส่งไหม", "อยู่ระหว่างจัดส่งใช่ไหม", "จะมาถึงบ้านเมื่อไหร่", "ส่งกับขนส่งอะไร",
	"ได้รับเลขพัสดุวันไหน", "ของออกจากร้านไปนานรึยัง", "ปกติถึงในกี่วัน", "ส่งทันก่อนสงกรานต์มั้ย",
	"คนส่งเข้ามาประมาณกี่โมง", "ทำไมของยังมาไม่ถึง", "พอจะเช็กสถานะให้ได้ไหม", "ของส่งช้าเพราะอะไร",
	"ถ้าโอนตอนนี้จะจัดส่งวันไหน", "ตามให้ทีของไปถึงไหนแล้ว", "รถจะมาส่งอีกทีตอนไหน", "ปลายทางได้รับของหรือยัง",
	"ทางร้านแจ้งเลขพัสดุให้ด้วย", "ฝากแจ้งราคาส่งทางแชต", "ขอดูรูปก่อนส่งหน่อย", "ขอบิลใส่ในกล่อง",
	"ฝากแอดมินเช็กสลิปให้หน่อย", "ถ้ามีของเข้ามาโทรบอกที", "ร้านเปิดรับออเดอร์กี่โมง", "ช่วยห่อกันกระแทกหนา ๆ",
];
const instructions = [
	"รถเข้ากี่โมงก็ขอให้โทรมาก่อน", "วันไหนที่มาช่วยแจ้งก่อนถึง", "ถ้าไม่มีใครเปิดให้ฝากห้องข้าง ๆ", "ให้แม่รับแทน",
	"วางไว้ในโรงจอดรถ", "ช่วยกดออดหน้าบ้าน", "พอถึงปากทางโทรมาเดี๋ยวออกไปรับ", "รับได้หลังสองทุ่มเท่านั้น",
	"ไม่ต้องรอให้วางที่โต๊ะรับพัสดุ", "เอาไปไว้บนชั้นล่างสุด", "ส่งขึ้นมาถึงห้อง", "ขอรับวันเสาร์ช่วงสาย",
	"แขวนที่ลูกบิดประตู", "อย่าเข้ามาในบ้านมีหมา", "โทรหาพี่สาวก่อนส่ง", "ขอส่งช่วงบ่าย",
	"ขอให้เก็บเงินที่ปลายทาง", "ลงชื่อรับแทนให้หน่อย", "ฝากคนที่บ้านฝั่งตรงข้าม", "ช่วยโทรก่อนถึงครึ่งชั่วโมง",
	"เลี่ยงวันพุธไม่มีใครอยู่", "สามารถวางบนโต๊ะหน้าลิฟต์", "ถ้าร้านยังไม่เปิดให้ฝากป้อมหน้าโครงการ", "ต้องเข้าทางด้านหลังตึก",
	"เอาใส่ลังใต้โต๊ะ", "ขอเป็นขนส่งไปรษณีย์ไทย", "ส่งให้ทันก่อนเลิกงาน", "ไว้ตรงซุ้มรับของของคอนโด",
	"มาถึงเมื่อไหร่ให้โทรตาม", "ขอให้โทรซ้ำถ้าไม่รับสาย", "อย่าวางไว้หน้ารั้วของหายบ่อย", "กดแตรสั้น ๆ สองที",
	"ห้ามโยนกล่อง", "บ่ายนี้ไม่สะดวกรับของ", "ฝากที่พนักงานต้อนรับ", "ให้มาส่งก่อนสิบโมงเช้า",
	"สะดวกรับหลังหกโมง", "โทรถามทางถ้าหาไม่เจอ", "ไปวางไว้ข้างประตูไม้", "ให้ส่งที่จุดรับของเท่านั้น",
];
const addresses = [
	"พลอยฝัน มีแสง 0800000341\n75/3 ม.7 ต.หนองบัว อ.เมือง จ.อุดรธานี 41000",
	"22/8 ซอยใบไม้ ม.5",
	"โทร 0800000342 พี่น้อย",
	"นที อรุณสุข\n88 ม.1 ต.ธาตุเชิงชุม อ.เมืองสกลนคร สกลนคร 47000\n0800000343",
];
const { locations } = await loadParserResources("resources/gazetteer.json");
const parser = createTaggerParser(await Bun.file("resources/tagger-model.json").json() as AnyTaggerModel, locations);
const examples: NoteExample[] = [];
const seen = new Set<string>();
function add(body: string, note: string | null, index: number) {
	const address = addresses[index % addresses.length];
	const raw = [body, `${address}\n${body}`, `${body}\n${address}`, `${address} ${body}`, `โอนครบแล้วค่ะ 📦 ${body}\nขอบคุณค่ะ`][index % 5]!;
	if (seen.has(raw)) return;
	seen.add(raw);
	const start = note ? raw.indexOf(note) : -1;
	if (note) assert(start >= 0 && start === raw.lastIndexOf(note));
	const gold = note ? [{ start, end: start + note.length }] : [];
	const spans = parser.parse(raw).spans.map(({ start, end, label }) => ({ start, end, label }));
	examples.push({ id: `contrast-${examples.length}`, raw, gold, spans, goldAddress: [] });
}
for (const [i, question] of questions.entries()) {
	for (let j = 0; j < 8; j++) {
		const note = instructions[(i * 13 + j * 7) % instructions.length]!;
		const index = i * 8 + j;
		const [q, n] = [["คะ", "นะคะ"], ["ครับ", "ครับ"], ["", "ค่ะ"], ["คะ", "ด้วยค่ะ"],
			["ครับ", "นะครับ"], ["", "นะ"], ["คะ", "ค่ะ"], ["?", "จ้า"]][j]!;
		const status = question + (i >= 32 && q === "คะ" ? "ค่ะ" : q);
		const delivery = note + (j === 7 ? "ได้มั้ยคะ" : n);
		const space = j === 4 ? " " : j === 7 ? "\n" : "";
		add(status, null, index);
		add(delivery, note, index);
		add(status + space + delivery, note, index);
		add(delivery + space + status, note, index);
	}
}
if (expanded) {
	const batch = additionalCases();
	if (negatives) batch.push(...negativeCases());
	for (const example of batch) {
		assert(!seen.has(example.raw), example.id);
		seen.add(example.raw);
		const spans = parser.parse(example.raw).spans.map(({ start, end, label }) => ({ start, end, label }));
		for (const { start, end } of example.gold) {
			assert(!spans.some(field => field.start < end && start < field.end), `masked note in ${example.id}`);
		}
		examples.push({ ...example, spans });
	}
}
assert.equal(examples.length, negatives ? 2080 : expanded ? 1680 : 1280);
const json = JSON.stringify(examples);
console.log(examples.length, createHash("sha256").update(json).digest("hex"));
await Bun.write(`${out}/train.json`, json);

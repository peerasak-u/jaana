/**
 * Plain-Thai readings of the Tagger's feature keys (see `featureRows` in
 * src/tagger/features.ts). The page shows the key as the model sees it and
 * this reading beside it.
 */

export type ClueGroup = "window" | "far" | "shape" | "position" | "line" | "cue" | "map" | "word" | "bias";

export const GROUP_META: Readonly<Record<ClueGroup, { thai: string; hint: string }>> = {
	window: { thai: "ตัวอักษรรอบๆ", hint: "ตัวเดี่ยว คู่ สามตัว สี่ตัว ภายในระยะ 4 ตัว" },
	far: { thai: "มองไกล", hint: "กลุ่มสามตัวที่อยู่ห่างออกไป 4 ถึง 14 ตัว" },
	shape: { thai: "รูปร่าง", hint: "ไทย ตัวเลข ช่องว่าง เรียงกันแบบไหน" },
	position: { thai: "ตำแหน่ง", hint: "บรรทัดที่เท่าไร อยู่ต้นหรือท้ายข้อความ" },
	line: { thai: "หน้าตาบรรทัด", hint: "บรรทัดนี้มีเบอร์ไหม มีรหัสไปรษณีย์ไหม" },
	cue: { thai: "คำสัญญาณ", hint: "คำที่ส่อว่าอะไรกำลังจะมา เช่น คุณ ม. โทร" },
	map: { thai: "แผนที่", hint: "ตรงนี้ตรงกับชื่อพื้นที่จริงในฐานข้อมูลไหม" },
	word: { thai: "คำ", hint: "ก้อนตัวอักษรที่คั่นด้วยช่องว่าง" },
	bias: { thai: "ค่าตั้งต้น", hint: "ทุกตัวอักษรได้เบาะแสนี้เหมือนกัน" },
};

const CUE_NAMES = ["คำนำหน้าชื่อ", "องค์กร", "ป้ายบอกช่อง", "คำบอกที่อยู่", "คำลงท้าย", "คำเรื่องออเดอร์"];
const ANCHOR_NAMES = ["ตำบล", "อำเภอ", "จังหวัด", "รหัส"];

function cueText(value: string): string {
	const bits = Number(value);
	if (!bits) return "ไม่มี";
	return CUE_NAMES.filter((_, index) => bits & (1 << index)).join(" + ");
}

function anchorText(value: string): string {
	const bits = Number(value);
	if (!bits) return "ไม่ใช่";
	return ANCHOR_NAMES.filter((_, index) => bits & (1 << index)).join(" + ");
}

/** Shows the characters inside a key: the edge of the text, space and newline get a symbol. */
export function showKeyText(text: string): string {
	return text.replace(/\^/gu, "⟂").replace(/\n/gu, "↵").replace(/ /gu, "␣");
}

export interface Clue {
	readonly key: string;
	readonly group: ClueGroup;
	readonly reading: string;
	/** Units the clue looks at, relative to the cursor, for window clues. */
	readonly from?: number;
	readonly to?: number;
}

const OFFSET = /^([ubt])(-?\d+)$/u;

export function readClue(key: string): Clue {
	if (key === "b") return { key, group: "bias", reading: "ค่าตั้งต้นของทุกตัว" };
	const colon = key.indexOf(":");
	const head = key.slice(0, colon);
	const value = key.slice(colon + 1);
	const offset = OFFSET.exec(head);
	if (offset) {
		const o = Number(offset[2]);
		const width = offset[1] === "u" ? 1 : offset[1] === "b" ? 2 : 3;
		const where = o === 0 ? "เริ่มที่ตัวนี้" : o < 0 ? `เริ่ม ${-o} ตัวทางซ้าย` : `เริ่ม ${o} ตัวทางขวา`;
		const kind = width === 1 ? (o === 0 ? "ตัวมันเอง" : o < 0 ? `ตัวที่ ${-o} ทางซ้าย` : `ตัวที่ ${o} ทางขวา`) : width === 2 ? `คู่ตัวอักษร ${where}` : `สามตัว ${where}`;
		return { key, group: "window", reading: `${kind} คือ “${showKeyText(value)}”`, from: o, to: o + width - 1 };
	}
	switch (head) {
		case "q-":
			return { key, group: "window", reading: `สี่ตัวก่อนหน้า “${showKeyText(value)}”`, from: -4, to: -1 };
		case "q+":
			return { key, group: "window", reading: `สี่ตัวถัดไป “${showKeyText(value)}”`, from: 1, to: 4 };
		case "L":
			return { key, group: "far", reading: `ไกลออกไปทางซ้ายมี “${showKeyText(value)}”` };
		case "R":
			return { key, group: "far", reading: `ไกลออกไปทางขวามี “${showKeyText(value)}”` };
		case "s":
			return { key, group: "shape", reading: `รูปร่าง 11 ตัวรอบๆ ${value}`, from: -5, to: 5 };
		case "s3":
			return { key, group: "shape", reading: `รูปร่าง 5 ตัวรอบๆ ${value}`, from: -2, to: 2 };
		case "r":
			return { key, group: "shape", reading: `อยู่ในช่วงชนิด ${value[0]} ยาว ${value.slice(1)} ตัว` };
		case "rp":
			return { key, group: "shape", reading: `ห่างจากหัวและท้ายช่วงนั้น ${value.slice(1).replace(":", " / ")}` };
		case "dt":
			return { key, group: "shape", reading: `ทั้งข้อความมีตัวเลข ${value} ตัว (นับสูงสุด 20)` };
		case "ln":
			return { key, group: "position", reading: `อยู่บรรทัดที่ ${Number(value) + 1}` };
		case "lp":
			return { key, group: "position", reading: `ห่างจากต้นบรรทัดราว ${Number(value) * 4} ตัว` };
		case "pos":
			return { key, group: "position", reading: `อยู่ช่วงที่ ${Number(value) + 1} จาก 10 ของข้อความ` };
		case "rem":
			return { key, group: "position", reading: `เหลืออีกราว ${Number(value) * 6} ตัวจะจบข้อความ` };
		case "lf":
			return { key, group: "position", reading: value === "10" ? "เป็นบรรทัดแรก" : value === "01" ? "เป็นบรรทัดสุดท้าย" : value === "11" ? "มีบรรทัดเดียว" : "เป็นบรรทัดกลาง" };
		case "lc":
		case "lk":
			return { key, group: "line", reading: lineReading(value) };
		case "lc-":
			return { key, group: "line", reading: `บรรทัดก่อนหน้าคู่กับบรรทัดนี้ ${value}` };
		case "lc+":
			return { key, group: "line", reading: `บรรทัดนี้คู่กับบรรทัดถัดไป ${value}` };
		case "ci":
			return { key, group: "cue", reading: `อยู่ในคำสัญญาณ: ${cueText(value)}` };
		case "cs":
			return { key, group: "cue", reading: `คำสัญญาณเริ่มที่ตัวนี้: ${cueText(value)}` };
		case "cf":
			return { key, group: "cue", reading: `ตามหลังคำสัญญาณ: ${cueText(value)}` };
		case "cl":
			return { key, group: "cue", reading: `คำสัญญาณล่าสุดในบรรทัด: ${cueText(value.split(":")[0]!)}` };
		case "cn":
			return { key, group: "cue", reading: `คำสัญญาณถัดไปในบรรทัด: ${cueText(value.split(":")[1]!)}` };
		case "a":
			return { key, group: "map", reading: `ตรงกับชื่อพื้นที่จริง: ${anchorText(value)}` };
		case "a-":
		case "a+":
		case "a2":
		case "ab":
		case "ac":
		case "ar":
		case "arp":
		case "arn":
		case "arc":
			return { key, group: "map", reading: mapReading(head, value) };
		case "w0":
			return { key, group: "word", reading: `คำนี้คือ “${showKeyText(value)}”` };
		case "w-":
			return { key, group: "word", reading: `คำก่อนหน้า “${showKeyText(value)}”` };
		case "w+":
			return { key, group: "word", reading: `คำถัดไป “${showKeyText(value)}”` };
		default:
			return { key, group: "shape", reading: key };
	}
}

function lineReading(value: string): string {
	const summary = value.split(":")[0]!;
	const parts: string[] = [];
	if (summary[0] === "1") parts.push("มีชื่อพื้นที่จริง");
	if (summary[1] === "1") parts.push("มีเบอร์โทร");
	if (summary[2] === "1") parts.push("มีรหัสไปรษณีย์");
	return parts.length ? `บรรทัดนี้${parts.join(" ")}` : "บรรทัดนี้ไม่มีเบอร์ รหัส หรือชื่อพื้นที่";
}

function mapReading(head: string, value: string): string {
	const first = value.split(":")[0]!;
	switch (head) {
		case "a-":
			return `ตัวก่อนหน้าเป็นชื่อพื้นที่: ${anchorText(first)}`;
		case "a+":
			return `ตัวถัดไปเป็นชื่อพื้นที่: ${anchorText(value.split(":")[1]!)}`;
		case "ab":
			return ["ไม่ได้อยู่ที่ขอบชื่อพื้นที่", "ชื่อพื้นที่เริ่มตรงนี้", "ชื่อพื้นที่จบตรงนี้", "ชื่อพื้นที่เริ่มและจบตรงนี้"][Number(first)] ?? "ขอบชื่อพื้นที่";
		default:
			return `ชื่อพื้นที่รอบๆ (${head}) ${showKeyText(value)}`;
	}
}

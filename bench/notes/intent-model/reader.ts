import type { FieldSpan, NoteReader } from "../../../src/notes/model";
import { trimNote, type NoteRange } from "../../../src/notes/trim";
import { classify, type Model } from "./model";

// Keep the question attached to its clause. Only split an unpunctuated
// question before an action, so conditional phrases ending in ก็ survive.
const boundary =
	/[\r\n?？!]+|นะครับ|นะคะ|ครับ|ค่ะ|คะ|จ๊ะ|(?<!เ)จ้า|(?:หรือยัง|รึยัง|มั้ย|ไหม|กี่โมง|วันไหน|ไหนแล้ว|หรือเปล่า|ยัง)(?=\s*(?:ให้|ขอ|รบกวน|ฝาก|วาง|ช่วย|โทร|หาก|ถ้า|พอถึง|ก่อน|มาถึง|ถึงแล้ว|อย่า|กรุณา|เลือก|สามารถ|ย้ำ|แขวน|ส่งตอน))|(?:ได้เลย|นะ)(?=\s*(?:ของ|รถ|ส่งออก|พัสดุ|วันนี้|ส่งมา|วัน|ช่วง))/gu;

export function clauses(raw: string, fields: readonly FieldSpan[]): NoteRange[] {
	const result: NoteRange[] = [];
	let pos = 0;
	function free(end: number) {
		const from = pos;
		function emit(to: number) {
			const span = trimNote(raw, { start: pos, end: to });
			if (span) result.push(span);
		}
		for (const m of raw.slice(from, end).matchAll(boundary)) {
			const i = from + m.index;
			emit(i + m[0].length);
			pos = i + m[0].length;
		}
		emit(end);
	}
	for (const f of [...fields].sort((a, b) => a.start - b.start)) {
		if (pos < f.start) free(f.start);
		pos = Math.max(pos, f.end);
	}
	free(raw.length);
	return result;
}

export function reader(model: Model, base: NoteReader): NoteReader {
	return {
		read(raw, fields) {
			const prior = base.read(raw, fields);
			const result: NoteRange[] = [];
			for (const c of clauses(raw, fields)) {
				const s = raw.slice(c.start, c.end);
				if (/^(?:พี่|แอด|แม่ค้า|ตามเดิม|ผู้รับ|เบอร์|โทร|ที่อยู่|ติดต่อ|ขอบคุณ|สวัสดี)$/u.test(s)) continue;
				const overlap = prior.filter((p) => p.start < c.end && c.start < p.end);
				const { courier } = classify(model, s);
				const short = s.length < 9 && !/ไหน|กี่|ไหม|มั้ย|ยัง$|เหรอ/u.test(s);
				// Trust the character reader on fragments and when an order and a
				// carrier choice occupy the same clause.
				if (
					!/[ก-ฮ]/u.test(s) ||
					(short && !/โทรก่อน|กดออด|กดกริ่ง|ฝาก|วาง|แขวน/u.test(s)) ||
					(/ไซส์|บาท|\)|ชิ้น/u.test(s) && /ส่ง|เก็บเงิน/u.test(s))
				) {
					for (const p of overlap) result.push({ start: Math.max(p.start, c.start), end: Math.min(p.end, c.end) });
					continue;
				}
				const action =
					/ฝาก|โทรก่อน|ถามทาง|วาง|ยกขึ้น|เคาะ|ตะกร้า|ไม่เจอคน|ในตู้|กริ่ง|กดออด|รั้ว|เก็บเงิน|ถ้าติดต่อไม่ได้/u.test(
						s,
					) && !/สินค้า|สต็อก|แม่ค้า|แอด|ทางร้าน|ยอด|โอน|แพ็ก|แพ็ค|หรือยัง|หรือเปล่า/u.test(s);
				// Scores are uncalibrated. Require more evidence to create a new
				// note than to restore the edges of an existing prediction.
				const threshold = overlap.length ? (action ? 0.25 : 0.4) : action ? 0.4 : s.length < 18 ? 0.94 : 0.7;
				if (courier >= threshold) {
					const end = s.endsWith("ได้ไหม") ? c.end - "ได้ไหม".length : c.end;
					const note = trimNote(raw, { start: c.start, end });
					if (note) result.push(note);
				}
			}
			return result;
		},
	};
}

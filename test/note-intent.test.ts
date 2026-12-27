import { expect, test } from "bun:test";
import { classify, labels, normalize, type Model } from "../bench/notes/intent-model/model";
import { clauses, reader } from "../bench/notes/intent-model/reader";
import { fit } from "../bench/notes/intent-model/train";
import { fresh } from "../bench/notes/intent-model/fresh";
import { joinNotes } from "../src/notes/model";

test("intent training is deterministic and the JSON round trip preserves predictions", () => {
	const texts = ["มาถึงโทรหาแม่", "แม่ค้าช่วยห่อ", "ส่งหรือยัง", "เมื่อวานรับแล้ว"];
	const samples = labels.flatMap((label, i) =>
		[1, 2].map((n) => ({ id: label + n, text: texts[i]!, label, weight: 1 })),
	);
	const model = fit(samples, "full");
	expect(model).toEqual(fit(samples, "full"));
	const restored = JSON.parse(JSON.stringify(model));
	expect(texts.map((t) => classify(restored, t).label)).toEqual([...labels]);
});

test("clause offsets keep fields and line breaks out, even with emoji and overlapping masks", () => {
	const raw = "📦 กานต์ ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า\r\nโทรก่อนนะ";
	const fields = [
		{ label: "NAME", start: 4, end: 8 },
		{ label: "NAME", start: 3, end: 8 },
	];
	const ranges = clauses(raw, fields);
	expect(ranges.map((r) => raw.slice(r.start, r.end))).toEqual([
		"ของส่งแล้วหรือยัง",
		"สามารถวางไว้ที่หน้าประตู",
		"โทรก่อน",
	]);
	expect(normalize("ฝากไว้กับเจ้าของร้านนะครับ")).toBe("ฝากไว้กับเจ้าของร้าน");
});

test("the reader can reject a status question and recover a missed courier clause", () => {
	const model: Model = { mode: "chars", weights: { "c:วา": [20, 0, 0, 0], "c:กี": [0, 0, 20, 0], bias: [0, 0, 0, 0] } };
	const r = reader(model, { read: () => [{ start: 0, end: "ส่งถึงกี่โมง".length }] });
	const raw = "ส่งถึงกี่โมงวางหน้าบ้านนะ";
	expect(joinNotes(raw, r.read(raw, []))).toBe("วางหน้าบ้าน");
	const conditional = "มาวันไหนก็ฝากไว้กับเจ้าหน้าที่ได้เลย";
	expect(clauses(conditional, [])).toHaveLength(1);
});

test("fresh evaluation contains 120 unique messages paired with address contexts", async () => {
	const { single, records } = await fresh([]);
	expect(single).toHaveLength(100);
	expect(new Set(records.map((r) => r.raw)).size).toBe(240);
	expect(records.filter((r) => r.gold.length)).toHaveLength(120);
	for (let i = 0; i < records.length; i += 2) {
		const a = records[i]!,
			b = records[i + 1]!;
		expect(joinNotes(a.raw, a.gold)).toEqual(joinNotes(b.raw, b.gold));
	}
});

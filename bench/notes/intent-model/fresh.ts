import assert from "node:assert/strict";
import { labels, normalize } from "../../../src/notes/intent/model";
import type { Sample } from "./data";

export async function fresh(samples: Sample[]) {
	const sampleKeys = new Set(samples.map((r) => normalize(r.text)));
	const known = new Set(sampleKeys);
	const single: Sample[] = [];
	const records = [];
	let group = "";
	const addresses = [
		"ชื่นฤดี ทองสาย 0860008421\n37/5 ม.2 ต.บางแก้ว อ.บางพลี จ.สมุทรปราการ 10540",
		"สุชาติ นาคงาม 0880001291 26 ซอยแสนดี ต.บ้านใหม่ อ.ปากเกร็ด จ.นนทบุรี 11120",
		"ปาริชาติ สุขสบาย 0640004281\n51/2 ถ.ศรีจันทร์ ต.ในเมือง อ.เมืองขอนแก่น จ.ขอนแก่น 40000",
		"วีระชัย พรศรี 0930005531 59 ม.5 ต.สันทรายหลวง อ.สันทราย เชียงใหม่ 50210",
	];
	for (const line of (await Bun.file(import.meta.dir + "/fresh.txt").text()).split(/\r?\n/u)) {
		if (!line) continue;
		if (line.startsWith("# ")) {
			group = line.slice(2);
			continue;
		}
		const label = labels.find((x) => x === group);
		assert(label || group === "mixed");
		const i: number = records.length / 2;
		const id = group + "-" + i;
		const parts = line.split(/[\[\]]/u);
		assert(parts.length % 2 && parts.length > 1 === (group === "mixed" || label === "courier"));
		const text = parts.join("");
		assert(!known.has(normalize(text)), id + " duplicates a development or training utterance");
		known.add(normalize(text));
		if (label) single.push({ id, text, label, weight: 1 });
		const addr = addresses[i % 4]!;
		const context = i % 4 === 0 ? ["📦 ", "\n" + addr] : [addr + (i % 4 === 1 ? " " : "\n"), " 🙏"];
		for (const [j, [before, after]] of [["", ""], context].entries()) {
			let raw = before!;
			const gold = [];
			for (const [k, part] of parts.entries()) {
				if (k % 2) {
					assert(!sampleKeys.has(normalize(part)), "repeated note " + id);
					gold.push({ start: raw.length, end: raw.length + part.length });
				}
				raw += part;
			}
			records.push({ id: id + "-" + j, raw: raw + after, group, gold });
		}
	}
	assert.equal(single.length, 100);
	assert.equal(records.length, 240);
	return { single, records };
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { NoteExample } from "../../score";

// One synthetic message per line. Brackets delimit literal courier instructions.
// Reuse the original training contexts and vary the recipient and field order.
const recipients = [
	"กนกพร สายลม 0800004011\n28/4 หมู่ 3 ซอยร่มตาล ต.หนองบัว อ.เมือง จ.อุดรธานี 41000",
	"15/7 ซอยบ้านดิน ตึกเอ ชั้น 3 ต.ธาตุเชิงชุม อ.เมืองสกลนคร สกลนคร 47000\nธีรภพ 0800004012",
	"พี่อิง 71/6 อาคารพวงแก้ว โทร 0800004013",
	"ร้านดอกไม้ใบหอม 51 ถ.สามัคคี สกลนคร 47000 โทร 0800004016",
	"นารา พิมพ์ใจ\n99/23 อาคารแสงดาว ห้อง 803\n0800004014",
	"ภูริ 0800004017 บ้านเลขที่ 37/1 หมู่ 5 ต.ธาตุเชิงชุม อ.เมืองสกลนคร สกลนคร 47000",
	"ชัยพล 0800004015\n67 หมู่บ้านมะลิ ซอย 2 ต.หนองบัว อ.เมือง จ.อุดรธานี 41000",
];

export function additionalCases(): Omit<NoteExample, "spans">[] {
	const examples: Omit<NoteExample, "spans">[] = [];
	const seen = new Set<string>();
	let group = "";
	const lines = readFileSync(new URL("./additional.txt", import.meta.url), "utf8").split(/\r?\n/u);
	for (const line of lines) {
		if (!line) continue;
		if (line.startsWith("# ")) {
			group = line.slice(2);
			continue;
		}
		const message = line.replaceAll("\\n", "\n");
		const body = message.replace(/[\[\]]/gu, "");
		assert(!seen.has(body), line);
		seen.add(body);
		const i = examples.length;
		const recipient = recipients[i % recipients.length]!;
		const layouts = [`${recipient}\n📦 ${message}`, `${recipient}\n${message}`, `${message}\n${recipient}`,
			`${recipient} ${message}`, `📦 ${message} 🙏`];
		// Keep directions on a separate line so they are notes under GUIDE v3.
		let marked = layouts[i % layouts.length]!;
		if (group === "details") marked = message;
		if (group === "directions" || group === "multiple") {
			marked = `${recipient}\n${i % 3 === 0 ? "หมายเหตุ " : ""}${message}`;
		}
		let raw = "";
		const gold = [];
		for (const part of marked.split(/(\[[^\[\]\n]+\])/u)) {
			if (part.startsWith("[") && part.endsWith("]")) {
				gold.push({ start: raw.length, end: raw.length + part.length - 2 });
				raw += part.slice(1, -1);
			} else {
				assert(!/[\[\]]/u.test(part), line);
				raw += part;
			}
		}
		const negative = ["status", "seller", "details"].includes(group);
		assert.equal(gold.length, negative ? 0 : group === "multiple" ? 2 : 1, line);
		examples.push({ id: `additional-${group}-${i}`, raw, gold, goldAddress: [] });
	}
	assert.equal(examples.length, 400);
	return examples;
}

// Negatives have no courier instruction anywhere in the message. Keep each
// utterance in one layout so a new address cannot inflate the batch count.
export function negativeCases(): Omit<NoteExample, "spans">[] {
	const examples: Omit<NoteExample, "spans">[] = [];
	const seen = new Set<string>();
	let group = "";
	for (const body of readFileSync(new URL("./negatives.txt", import.meta.url), "utf8").split(/\r?\n/u)) {
		if (!body) continue;
		if (body.startsWith("# ")) {
			group = body.slice(2);
			continue;
		}
		assert(group && body === body.trim() && !/[\[\]]/u.test(body) && !seen.has(body), body);
		seen.add(body);
		const i = examples.length;
		const recipient = recipients[i % recipients.length]!;
		const raw = [body, `${recipient}\n${body}`, `${body}\n${recipient}`,
			`${recipient} ${body}`, `📦 ${body} 🙏`][i % 5]!;
		examples.push({ id: `negative-${group}-${i}`, raw, gold: [], goldAddress: [] });
	}
	assert.equal(examples.length, 400);
	return examples;
}

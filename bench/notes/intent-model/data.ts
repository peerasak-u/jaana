import { clauses } from "../../../src/notes/intent/reader";
import assert from "node:assert/strict";
import { loadNoteSet } from "../data";
import { labels, normalize, type Label } from "../../../src/notes/intent/model";

export interface Sample {
	id: string;
	text: string;
	label: Label;
	weight: number;
}

// Override the source topic when a tracking conversation describes a past
// event or asks the shop for documents. Rows are one-based within each topic.
function negative(group: string, n: number): Label {
	if (group === "tracking") {
		if ([2, 13, 15, 26, 29, 30, 33, 35, 39].includes(n)) return "report";
		if ([1, 4, 14, 24, 28, 31].includes(n)) return "seller";
		return "inquiry";
	}
	if (group === "status" && [13, 14, 21, 23].includes(n)) return "report";
	if (group === "past") return "report";
	return ["arrival", "dispatch", "status"].includes(group) ? "inquiry" : "seller";
}

export async function dataset() {
	const train: Sample[] = [],
		dev: Sample[] = [];
	const add = (id: string, n: number, text: string, label: Label) =>
		(n % 5 === 0 ? dev : train).push({ id, text, label, weight: 1 });
	for (const file of ["additional", "negatives"]) {
		let group = "",
			n = 0;
		for (const line of (await Bun.file(import.meta.dir + "/../payank/contrast/" + file + ".txt").text()).split(
			/\r?\n/u,
		)) {
			if (!line) continue;
			if (line.startsWith("# ")) {
				group = line.slice(2);
				n = 0;
				continue;
			}
			const id = file + "/" + group + "/" + ++n;
			const notes = [...line.matchAll(/\[([^\]]+)\]/gu)];
			if (notes.length) {
				for (const [i, m] of notes.entries()) add(id + "/" + i, n, m[1]!, "courier");
			} else add(id, n, line, negative(group, n));
		}
	}
	let n = 0;
	for (const line of (await Bun.file(import.meta.dir + "/pairs.txt").text()).split(/\r?\n/u)) {
		if (!line || line.startsWith("#")) continue;
		const parts = line.split("|");
		assert.equal(parts.length, labels.length);
		n++;
		for (const [i, label] of labels.entries()) add("pairs/" + n + "/" + label, n, parts[i]!, label);
	}
	let label: Label | undefined;
	for (const line of (await Bun.file(import.meta.dir + "/extra.txt").text()).split(/\r?\n/u)) {
		if (!line) continue;
		if (line.startsWith("# ")) {
			label = labels.find((x) => x === line.slice(2));
			continue;
		}
		assert(label);
		train.push({ id: "extra/" + label + "/" + train.length, text: line, label, weight: 1 });
	}
	const held = new Set(dev.map((x) => normalize(x.text)));
	const seen = new Set(train.map((x) => normalize(x.text)));
	assert(!train.some((x) => held.has(normalize(x.text))));
	// Teacher spans are weak supervision. Cap their contribution and avoid
	// repeated labels from the two teachers and repeated short phrases.
	const pool = await loadNoteSet("train");
	for (const row of pool) {
		for (const [i, g] of row.gold.entries()) {
			const text = row.raw.slice(g.start, g.end);
			const key = normalize(text);
			if (key.length < 3 || held.has(key) || seen.has(key)) continue;
			seen.add(key);
			train.push({ id: "aux/" + row.id + "/" + i, text, label: "courier", weight: 0.1 });
		}
	}
	// Non-note chat includes metadata and incomplete address fragments.
	// Avoid conflicting supervision if either teacher found a note.
	const positive = new Set(pool.filter((r) => r.gold.length).map((r) => r.raw));
	for (const row of pool) {
		if (positive.has(row.raw)) continue;
		for (const [i, c] of clauses(row.raw, row.spans).entries()) {
			const text = row.raw.slice(c.start, c.end);
			const key = normalize(text);
			if (key.length < 4 || held.has(key) || seen.has(key)) continue;
			seen.add(key);
			train.push({ id: "background/" + row.id + "/" + i, text, label: "seller", weight: 0.1 });
		}
	}
	return { train, dev };
}

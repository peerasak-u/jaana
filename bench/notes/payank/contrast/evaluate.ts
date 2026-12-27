import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { NoteModel } from "../../../../src";
import { joinNotes } from "../../../../src/notes/model";
import { loadNoteSet } from "../../data";
import { scoreNotes, type NoteExample } from "../../score";
import { holdout } from "../holdout";
import { check } from "./check";
import { out } from "./settings";
import { unseen } from "./unseen";

const original = resolve(".bench-results/notes16");
const api = async (file: string): Promise<typeof import("../../../../src")> => import(file);
const { createTaggerParser, expandGazetteer } = await api(`${original}/A/index.js`);
const tagger = createTaggerParser((await import(`${original}/A/tagger-model.js`)).default,
	expandGazetteer((await import(`${original}/A/gazetteer.js`)).default));
const extra: NoteExample[] = await Bun.file(`${out}/train.json`).json();
const train = await loadNoteSet("train");
const dev = await loadNoteSet("dev");
const old = holdout();
const fresh = unseen();
const additional = check();
const seen = new Set([...train, ...dev, ...old].map(x => x.raw));
for (const x of [...extra, ...fresh, ...additional]) {
	assert(!seen.has(x.raw), x.id);
	seen.add(x.raw);
}
const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
console.log("extra", digest(extra), "fresh", digest(fresh), "check", digest(additional));
function masked(record: Pick<NoteExample, "id" | "raw" | "gold"> & { group: string }) {
	return { ...record, spans: tagger.parse(record.raw).spans, goldAddress: [] };
}
const sets = {
	dev: dev.map(x => ({ ...x, group: "dev" })),
	previous: old.map(masked),
	fresh: fresh.map(masked),
	check: additional.map(masked),
};
const diagnostic = "ของส่งแล้วหรือยังคะสามารถวางไว้ที่หน้าประตูได้เลยจ้า";
const results = [];
for (const [name, dir] of Object.entries({
	original: `${original}/A`, originalPayank: `${original}/D`, extra: `${out}/chars`, extraPayank: `${out}/payank`,
})) {
	const model: NoteModel = (await import(`${dir}/notes-model.js`)).default;
	for (const repair of ["original", "bounded", "selective"]) {
		const { createNoteReader } = await api(repair === "original" ? `${dir}/index.js` : `${out}/${repair}.js`);
		const reader = createNoteReader(model);
		const scores = Object.entries(sets).map(([set, records]) => {
			const ranges = new Map(records.map(x => [x.id, reader.read(x.raw, x.spans)]));
			assert.equal(ranges.size, records.length);
			const read = (x: NoteExample) => ranges.get(x.id)!;
			for (const x of records) {
				for (const { start, end } of read(x)) {
					assert(start >= 0 && start < end && end <= x.raw.length);
					assert(!/[\n\uD800-\uDFFF]/u.test(x.raw.slice(start, end)));
					assert(!x.spans.some(f => f.start < end && f.end > start));
				}
			}
			const { exact, chars, spurious, withGold } = scoreNotes(records, read);
			const groups = Object.fromEntries([...new Set(records.map(x => x.group))].map(group => {
				const subset = records.filter(x => x.group === group);
				const { exact, spurious } = scoreNotes(subset, read);
				return [group, { exact, spurious, n: subset.length }];
			}));
			return [set, { exact, chars, spurious, withGold, groups, missed: records.filter(x => x.gold.length && !read(x).length).length }];
		});
		results.push({ name, repair, ...Object.fromEntries(scores), diagnostic: joinNotes(diagnostic, reader.read(diagnostic, [])) });
	}
}
await Bun.write(`${out}/results.json`, JSON.stringify(results, null, 2));

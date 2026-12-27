import { expect, test } from "bun:test";
import { additionalCases, negativeCases } from "../bench/notes/payank/contrast/additional";
import { check } from "../bench/notes/payank/contrast/check";
import { unseen } from "../bench/notes/payank/contrast/unseen";
import { holdout } from "../bench/notes/payank/holdout";
import { syllableFeatures } from "../bench/notes/payank/features";

const config = { shape: true, lexical: true, contextual: false };

test("syllable features keep UTF-16 offsets and segment once between fields and line breaks", () => {
	const raw = "📦วางชื่อไว้\nวาง";
	const free = new Uint8Array(raw.length).fill(1);
	free.fill(0, raw.indexOf("ชื่อ"), raw.indexOf("ไว้"));
	free[raw.indexOf("\n")] = 0;
	const calls: string[] = [];
	const rows = syllableFeatures(raw, free, (text, options) => {
		calls.push(text);
		expect(options.lexicon).toBe(false);
		const start = text.startsWith("📦") ? 2 : 0;
		return [
			...(start ? [{ start: 0, end: 2, text: "📦", kind: "other" as const }] : []),
			{ start, end: text.length, text: text.slice(start), kind: "syllable" },
		];
	}, config);
	expect(calls).toEqual(["📦วาง", "ไว้", "วาง"]);
	expect(rows[2]).toContain("sy:start");
	expect(rows[3]).toContain("sy:inside");
	expect(rows[4]).toContain("sy:end");
	expect(rows[5]).toEqual([]);
	expect(rows[raw.indexOf("ไว้")]).toContain("sy:0:ไว้");
	expect(rows.flat().some(key => key.includes("|"))).toBe(false);
});

test("only adjacent known syllables contribute lexical context", () => {
	const raw = "วางไว้📦ก";
	const free = new Uint8Array(raw.length).fill(1);
	const rows = syllableFeatures(raw, free, () => [
		{ start: 0, end: 3, kind: "syllable", text: "วาง" },
		{ start: 3, end: 6, kind: "syllable", text: "ไว้" },
		{ start: 6, end: 8, kind: "other", text: "📦" },
		{ start: 8, end: 9, kind: "unknown", text: "ก" },
	], config);
	expect(rows[0]).toContain("sy:0,+1:วาง|ไว้");
	expect(rows[3]).toContain("sy:-1,0:วาง|ไว้");
	expect(rows[5]).not.toContain("sy:+1:📦");
	expect(rows.slice(6)).toEqual([["sy:unknown"], ["sy:unknown"], ["sy:unknown"]]);
});

test("the evaluation set keeps four layouts per family and literal UTF-16 gold", () => {
	const data = holdout();
	expect(data).toHaveLength(448);
	const families = new Map<string, number>();
	for (const { id, raw, gold } of data) {
		const family = id.slice(0, id.lastIndexOf("-"));
		families.set(family, (families.get(family) ?? 0) + 1);
		for (const { start, end } of gold) {
			const text = raw.slice(start, end);
			expect(text.length).toBeGreaterThan(0);
			expect(text).not.toMatch(/[\n\uD800-\uDFFF]/u);
		}
	}
	expect(new Set(families.values())).toEqual(new Set([4]));
});

test("the additional training batch has distinct messages and complete literal note spans", () => {
	const examples = additionalCases();
	const evaluation = new Set([...holdout(), ...unseen(), ...check()].map(x => x.raw));
	expect(examples).toHaveLength(400);
	expect(new Set(examples.map(x => x.raw)).size).toBe(400);
	expect(examples.filter(x => !x.gold.length)).toHaveLength(120);
	expect(examples.filter(x => x.gold.length === 2)).toHaveLength(40);
	const counts = new Map<string, number>();
	for (const { id, raw, gold } of examples) {
		const group = id.split("-")[1]!;
		counts.set(group, (counts.get(group) ?? 0) + 1);
		expect(evaluation.has(raw)).toBe(false);
		expect(raw).not.toMatch(/[\[\]]/u);
		let previousEnd = 0;
		for (const { start, end } of gold) {
			expect(start >= previousEnd && start < end && end <= raw.length).toBe(true);
			expect(raw.slice(start, end)).not.toMatch(/[\n\uD800-\uDFFF]|^\s|\s$/u);
			previousEnd = end;
		}
	}
	expect(counts.size).toBe(10);
	expect(new Set(counts.values())).toEqual(new Set([40]));
});

test("the 400 negative training messages have no note and stay separate from evaluation", () => {
	const negatives = negativeCases();
	const used = new Set([...additionalCases(), ...holdout(), ...unseen(), ...check()].map(x => x.raw));
	const counts = new Map<string, number>();
	expect(negatives).toHaveLength(400);
	for (const { id, raw, gold } of negatives) {
		const group = id.split("-")[1]!;
		counts.set(group, (counts.get(group) ?? 0) + 1);
		expect(used.has(raw)).toBe(false);
		used.add(raw);
		expect(gold).toEqual([]);
	}
	expect(counts.size).toBe(10);
	expect(new Set(counts.values())).toEqual(new Set([40]));
});

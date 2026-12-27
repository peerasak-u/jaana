import { dataset, type Sample } from "./data";
import { classify, features, labels, probabilities, vector, type Mode, type Model } from "../../../src/notes/intent/model";

export function fit(train: Sample[], mode: Mode): Model {
	const counts = new Map<string, number>();
	for (const row of train) {
		for (const key of features(row.text, mode).keys()) counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const model = {
		mode,
		weights: Object.fromEntries([...counts].filter(([, v]) => v >= 2).map(([k]) => [k, labels.map(() => 0)])),
	};
	const rows = train.map((r) => ({ x: vector(model, r.text), y: labels.indexOf(r.label), weight: r.weight }));
	let seed = 173;
	// Multinomial logistic regression, shuffled SGD with a fixed seed.
	for (let epoch = 0; epoch < 24; epoch++) {
		for (let k = rows.length - 1; k > 0; k--) {
			seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
			const j = Math.floor(((k + 1) * seed) / 2 ** 32);
			[rows[k], rows[j]] = [rows[j]!, rows[k]!];
		}
		for (const { x, y, weight } of rows) {
			const p = probabilities(x);
			const rate = (weight * 1.6) / (1 + epoch / 8);
			for (const [w, a] of x) {
				for (let j = 0; j < p.length; j++) w[j] = w[j]! + rate * a * (Number(y === j) - p[j]!);
			}
		}
	}
	for (const w of Object.values(model.weights)) for (let i = 0; i < w.length; i++) w[i] = +w[i]!.toFixed(4);
	return model;
}

export function evaluate(model: Model, rows: Sample[]) {
	const matrix = labels.map(() => labels.map(() => 0));
	let correct = 0;
	const errors = [];
	for (const r of rows) {
		const { label, courier } = classify(model, r.text);
		const line = matrix[labels.indexOf(r.label)]!;
		const j = labels.indexOf(label);
		line[j] = line[j]! + 1;
		if (label === r.label) correct++;
		else errors.push([r.label, label, +courier.toFixed(3), r.text]);
	}
	const f1 = labels.map(
		(_, i) =>
			(2 * matrix[i]![i]!) /
			Math.max(1, matrix.reduce((v, line) => v + line[i]!, 0) + matrix[i]!.reduce((a, b) => a + b)),
	);
	return {
		correct,
		total: rows.length,
		matrix,
		macroF1: f1.reduce((a, b) => a + b) / labels.length,
		courierF1: f1[0],
		errors,
	};
}

export const output = ".bench-results/intent";
if (import.meta.main) {
	const { train, dev } = await dataset();
	await Bun.write(output + "/dataset.json", JSON.stringify({ train, dev }));
	for (const mode of ["chars", "words", "cues", "full"] as const) {
		const model = fit(train, mode);
		await Bun.write(output + "/" + mode + ".json", JSON.stringify(model));
		const { errors, ...metrics } = evaluate(model, dev);
		console.log(mode, JSON.stringify(metrics));
		if (mode === "full") for (const e of errors) console.log(e.join(" "));
	}
}

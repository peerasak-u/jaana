import { labels, type Model } from "./model";

// Two independent 32-bit accumulators keep the feature spellings out of
// the release artifact. The exporter rejects collisions in the vocabulary.
export function fingerprint(feature: string): [number, number] {
	let a = 2166136261;
	let b = 5381;
	for (let i = 0; i < feature.length; i++) {
		const c = feature.charCodeAt(i);
		a = Math.imul(a ^ c, 16777619);
		b = Math.imul(b, 33) ^ c;
	}
	return [a >>> 0, b >>> 0];
}

export const rowBytes = (2 + labels.length) * 4;
export const scale = 10000;

export function unpack(data: string): Model {
	const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
	if (!bytes.length || bytes.length % rowBytes) throw new Error("Invalid intent model length");
	const view = new DataView(bytes.buffer);
	const weights: Model["weights"] = Object.create(null);
	for (let i = 0; i < bytes.length; i += rowBytes) {
		const key = view.getUint32(i, true) + "," + view.getUint32(i + 4, true);
		weights[key] = labels.map((_, j) => view.getInt32(i + 8 + j * 4, true) / scale);
	}
	return { mode: "full", weights, keyOf: (feature) => fingerprint(feature).join(",") };
}

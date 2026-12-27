import assert from "node:assert/strict";
import { labels, type Model } from "../../../src/notes/intent/model";
import { fingerprint, rowBytes, scale, unpack } from "../../../src/notes/intent/packed";

// Preserve all four decimal places of the fitted weights, including outliers.
const model: Model = await Bun.file(".bench-results/intent/full.json").json();
assert.equal(model.mode, "full");
const rows = Object.entries(model.weights);
const data = Buffer.alloc(rows.length * rowBytes);
for (const [i, [key, w]] of rows.entries()) {
	const offset = i * rowBytes;
	const [a, b] = fingerprint(key);
	data.writeUInt32LE(a, offset);
	data.writeUInt32LE(b, offset + 4);
	assert.equal(w.length, labels.length);
	w.forEach((v, j) => data.writeInt32LE(Math.round(v * scale), offset + 8 + j * 4));
}
const packed = data.toString("base64");
const decoded = unpack(packed);
assert.equal(Object.keys(decoded.weights).length, rows.length, "intent feature collision");
for (const [key, w] of rows)
	assert.deepEqual(
		decoded.weights[decoded.keyOf!(key)],
		w.map((v) => v || 0),
	);
await Bun.write("resources/intent-model.json", JSON.stringify({ data: packed }) + "\n");

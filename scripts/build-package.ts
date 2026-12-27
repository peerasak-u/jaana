/**
 * Builds the npm package into dist/: the library bundle, its type
 * declarations, and one ES module per shipped resource so consumers can
 * `import model from "jaana/tagger-model"` in Node, Bun, Deno or a bundler
 * without JSON import attributes.
 */
import { $ } from "bun";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

await rm("dist", { recursive: true, force: true });
await $`bun build ./src/index.ts ./src/intent-notes.ts --outdir ./dist --target browser --format esm`;
await $`bunx tsc -p tsconfig.build.json`;

// Node's ESM resolution (TypeScript "nodenext") needs explicit extensions.
for (const entry of await readdir("dist", { recursive: true })) {
	if (!entry.endsWith(".d.ts")) continue;
	const file = join("dist", entry);
	const text = await readFile(file, "utf8");
	const fixed = text.replace(/((?:from|import\()\s*")(\.{1,2}\/[^"]+)"/gu, (match, head: string, path: string) => {
		if (/\.(?:js|json)$/u.test(path)) return match;
		const base = join(dirname(file), path);
		if (existsSync(`${base}.d.ts`)) return `${head}${path}.js"`;
		if (existsSync(join(base, "index.d.ts"))) return `${head}${path}/index.js"`;
		throw new Error(`${file}: cannot resolve ${path}`);
	});
	if (fixed !== text) await writeFile(file, fixed);
}

await mkdir("dist/models", { recursive: true });
const RESOURCES = [
	{ name: "tagger-model", type: "EnsembleTaggerModel", from: "../tagger/model.js" },
	{ name: "gazetteer", type: "CompactGazetteer", from: "../gazetteer.js" },
	{ name: "notes-model", type: "NoteModel", from: "../notes/model.js" },
] as const;

for (const resource of RESOURCES) {
	const text = await Bun.file(`resources/${resource.name}.json`).text();
	const json = JSON.stringify(JSON.parse(text));
	// JSON.parse of a string literal starts faster than an object literal this size.
	await writeFile(`dist/models/${resource.name}.js`, `export default JSON.parse(${JSON.stringify(json)});\n`);
	await writeFile(
		`dist/models/${resource.name}.d.ts`,
		`import type { ${resource.type} } from "${resource.from}";\ndeclare const value: ${resource.type};\nexport default value;\n`,
	);
}
console.log("dist ready");

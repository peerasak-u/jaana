// The experiment copies this module beside model.ts in a disposable build.
// Keep the segmenter injectable so the shipped package needs no dependency.
type Span = { start: number; end: number; kind: "syllable" | "unknown" | "other"; text: string };
type Segment = (text: string, options: { lexicon: boolean }) => readonly Span[];

export function syllableFeatures(
	raw: string,
	free: Uint8Array,
	segment: Segment,
	{ shape, lexical, contextual }: { shape: boolean; lexical: boolean; contextual: boolean },
): string[][] {
	const rows = Array.from({ length: raw.length }, (): string[] => []);
	for (let offset = 0; offset < raw.length;) {
		if (!free[offset]) {
			offset++;
			continue;
		}
		const base = offset;
		while (free[offset]) offset++;
		const spans = segment(raw.slice(base, offset), { lexicon: contextual });
		const spelling = (i: number) => spans[i]?.kind === "syllable" ? spans[i]!.text : undefined;
		for (const [i, { start, end, kind, text }] of spans.entries()) {
			const keys: string[] = [];
			const known = kind === "syllable";
			if (shape) {
				keys.push(known ? "sy:known" : "sy:unknown");
				if (known) keys.push(`sy:length:${Math.min(6, end - start)}`);
			}
			if (lexical && known) {
				const prev = spelling(i - 1);
				const next = spelling(i + 1);
				keys.push(`sy:0:${text}`);
				if (prev) keys.push(`sy:-1:${prev}`, `sy:-1,0:${prev}|${text}`);
				if (next) keys.push(`sy:+1:${next}`, `sy:0,+1:${text}|${next}`);
			}
			for (let p = start; p < end; p++) {
				const row = rows[base + p]!;
				row.push(...keys);
				if (known && shape) {
					if (p === start) row.push("sy:start");
					if (p === end - 1) row.push("sy:end");
					if (p > start && p < end - 1) row.push("sy:inside");
				}
			}
		}
	}
	return rows;
}

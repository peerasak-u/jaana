/**
 * Everything the landing page shows comes from here: the shipped model,
 * run step by step on one message, so every picture on the page is the
 * model's own numbers rather than an illustration.
 */
import { expandGazetteer, type CompactGazetteer } from "../gazetteer";
import gazetteerJson from "../../resources/gazetteer.json";
import modelJson from "../../resources/tagger-model.json";
import notesJson from "../../resources/notes-model.json";
import { createAnchorer, type Anchor } from "../tagger/anchor";
import { emissionScores, decodeEmissions, spanEdges } from "../tagger/decode";
import { featureBucket, featureKeys } from "../tagger/features";
import { compileTaggerModel, TAG_COUNT, TAGS, type EnsembleTaggerModel, type Tag } from "../tagger/model";
import { createNeuralEmitter } from "../tagger/neural";
import { createTaggerParser, type TaggedAddress } from "../tagger/parser";
import type { NoteModel } from "../notes/model";

const model = modelJson as unknown as EnsembleTaggerModel;
export const locations = expandGazetteer(gazetteerJson as unknown as CompactGazetteer);
const anchorer = createAnchorer(locations);
const linear = compileTaggerModel(model.linear);
const neural = createNeuralEmitter(model.neural);
const neuralTransitions = model.neural.transitions ?? [];
const transitions = linear.transitions.map((value, index) =>
	Math.round(value + model.neuralWeight * (neuralTransitions[index] ?? 0)),
);
export const parser = createTaggerParser(model, locations, { notes: notesJson as NoteModel });

export const DIMENSION = linear.dimension;
export const NEURAL_WEIGHT = model.neuralWeight;
export const NEURAL_HIDDEN = model.neural.hidden;
export { TAG_COUNT, TAGS, type Tag };

/** The message the page walks through. Every section reads it. */
export const SPECIMEN = [
	"สวัสดีค่ะ โอนแล้วนะคะ 590 บาท",
	"ส่งที่ คุณมะลิ ศรีสุข",
	"88/12 หมู่ 5 ซ.วัดป่า ต.ธาตุเชิงชุม อ.เมือง จ.สกลนคร 47000",
	"โทร 089-123-4567",
	"ถ้าไม่อยู่ฝากร้านขายของชำหน้าซอยได้เลยค่ะ",
].join("\n");

export interface TagMeta {
	readonly tag: Tag;
	readonly thai: string;
	readonly short: string;
	/** CSS custom property holding the tag colour. */
	readonly color: string;
}

export const TAG_META: readonly TagMeta[] = [
	{ tag: "OTHER", thai: "ไม่ใช่อะไร", short: "อื่น", color: "var(--t-other)" },
	{ tag: "NAME", thai: "ชื่อผู้รับ", short: "ชื่อ", color: "var(--t-name)" },
	{ tag: "PHONE", thai: "เบอร์โทร", short: "เบอร์", color: "var(--t-phone)" },
	{ tag: "ADDRESS_DETAIL", thai: "ที่อยู่", short: "ที่อยู่", color: "var(--t-addr)" },
	{ tag: "SUBDISTRICT", thai: "ตำบล / แขวง", short: "ตำบล", color: "var(--t-sub)" },
	{ tag: "DISTRICT", thai: "อำเภอ / เขต", short: "อำเภอ", color: "var(--t-dist)" },
	{ tag: "PROVINCE", thai: "จังหวัด", short: "จังหวัด", color: "var(--t-prov)" },
	{ tag: "POSTCODE", thai: "รหัสไปรษณีย์", short: "รหัส", color: "var(--t-zip)" },
	{ tag: "ORG", thai: "องค์กร", short: "องค์กร", color: "var(--t-org)" },
];

export const LABEL_TAG: Readonly<Record<string, number>> = Object.fromEntries(TAGS.map((tag, index) => [tag, index]));

export interface Lens {
	readonly raw: string;
	readonly anchor: Anchor;
	/** Feature keys per UTF-16 unit, before hashing. */
	readonly keys: readonly (readonly string[])[];
	readonly buckets: readonly Int32Array[];
	/** `TAG_COUNT` scores per unit. */
	readonly linear: Int32Array;
	readonly neural: Int32Array;
	readonly ensemble: Int32Array;
	/** Best constrained path over the ensemble scores. */
	readonly path: Uint8Array;
	/** The tag each unit would get alone, without the path. */
	readonly greedyLinear: Uint8Array;
	readonly greedyEnsemble: Uint8Array;
	/** Final tag per unit after the parser's whole pipeline, from its spans. */
	readonly final: Uint8Array;
	readonly result: TaggedAddress;
}

function greedy(scores: Int32Array, n: number): Uint8Array {
	const tags = new Uint8Array(n);
	for (let index = 0; index < n; index += 1) {
		let best = 0;
		for (let tag = 1; tag < TAG_COUNT; tag += 1) {
			if (scores[index * TAG_COUNT + tag]! > scores[index * TAG_COUNT + best]!) best = tag;
		}
		tags[index] = best;
	}
	return tags;
}

export function look(raw: string): Lens {
	const anchor = anchorer(raw);
	const keys = featureKeys(raw, anchor.flags);
	const buckets = keys.map((row) => Int32Array.from(row, (key) => featureBucket(key, DIMENSION)));
	const linearScores = emissionScores(buckets, linear.weights);
	const neuralScores = neural(raw, anchor.flags);
	const ensemble = linearScores.map((value, index) => Math.round(value + model.neuralWeight * neuralScores[index]!));
	const path = decodeEmissions(ensemble, transitions, spanEdges(raw));
	const result = parser.parse(raw);
	const final = new Uint8Array(raw.length);
	for (const span of result.spans) final.fill(LABEL_TAG[span.label] ?? 0, span.start, span.end);
	return {
		raw,
		anchor,
		keys,
		buckets,
		linear: linearScores,
		neural: neuralScores,
		ensemble,
		path,
		greedyLinear: greedy(linearScores, raw.length),
		greedyEnsemble: greedy(ensemble, raw.length),
		final,
		result,
	};
}

/** One linear weight: bucket × tag. */
export function weight(bucket: number, tag: number): number {
	return linear.weights[bucket * TAG_COUNT + tag]!;
}

export interface WeightAtlas {
	/** The tag each bucket votes for most strongly. */
	readonly tag: Uint8Array;
	/** That vote's size, 0 to 127. */
	readonly strength: Uint8Array;
	readonly used: number;
}

let atlas: WeightAtlas | null = null;

/** A one-pixel-per-bucket summary of the whole linear model. */
export function weightAtlas(): WeightAtlas {
	if (atlas) return atlas;
	const tag = new Uint8Array(DIMENSION);
	const strength = new Uint8Array(DIMENSION);
	let used = 0;
	for (let bucket = 0; bucket < DIMENSION; bucket += 1) {
		let best = 0;
		let size = 0;
		let any = false;
		for (let index = 0; index < TAG_COUNT; index += 1) {
			const value = linear.weights[bucket * TAG_COUNT + index]!;
			if (value !== 0 && value !== -128) any = true;
			if (value > size) {
				size = value;
				best = index;
			}
		}
		if (any) used += 1;
		tag[bucket] = best;
		strength[bucket] = Math.min(127, size);
	}
	atlas = { tag, strength, used };
	return atlas;
}

const COMBINING = /[ัิ-ฺ็-๎]/u;

export function isCombining(unit: string): boolean {
	return COMBINING.test(unit);
}

/** One UTF-16 unit drawn on its own: a mark sits on a dotted circle, space and newline get a symbol. */
export function glyph(unit: string): string {
	if (unit === "\n") return "↵";
	if (unit === " ") return "␣";
	if (isCombining(unit)) return `◌${unit}`;
	return unit;
}

export interface Cluster {
	readonly start: number;
	readonly end: number;
	readonly text: string;
}

/** A base character and the marks above or below it, so Thai renders whole. */
export function clusters(raw: string): Cluster[] {
	const result: Cluster[] = [];
	let index = 0;
	while (index < raw.length) {
		let end = index + 1;
		while (end < raw.length && isCombining(raw[end]!)) end += 1;
		result.push({ start: index, end, text: raw.slice(index, end) });
		index = end;
	}
	return result;
}

/** What the features see: every digit is 0, Latin is lower case. */
export function folded(unit: string): string {
	if (/[0-9๐-๙]/u.test(unit)) return "0";
	return unit.toLowerCase();
}

export function characterClass(unit: string): string {
	if (unit === "\n") return "N";
	if (/\s/u.test(unit)) return "S";
	if (/[0-9๐-๙]/u.test(unit)) return "D";
	if (/[A-Za-z]/u.test(unit)) return "A";
	if (/[฀-๿]/u.test(unit)) return "T";
	return unit;
}

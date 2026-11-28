import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { STATS } from "../site/stats";
import { FIELD_BY_LABEL } from "../site/fields";
import { GROUP_META, readClue, type Clue, type ClueGroup } from "./clues";
import {
	characterClass,
	clusters,
	DIMENSION,
	folded,
	glyph,
	LABEL_TAG,
	look,
	NEURAL_HIDDEN,
	NEURAL_WEIGHT,
	SPECIMEN,
	TAG_COUNT,
	TAG_META,
	weight,
	weightAtlas,
	type Lens,
} from "./lens";
import { Legend, Message, SectionHead, ShippingLabel, TagChip, Tabs, tagStyle } from "./bits";

const ALL_TAGS = TAG_META.map((_, index) => index);
const n = (value: number) => value.toLocaleString("th-TH");
const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

function lineRange(raw: string, line: number): [number, number] {
	let start = 0;
	for (let index = 0; index < line; index += 1) start = raw.indexOf("\n", start) + 1;
	const end = raw.indexOf("\n", start);
	return [start, end < 0 ? raw.length : end];
}

/* ───────────────────────── 01 · characters ───────────────────────── */

type CharView = "see" | "fold" | "class";

const CLASS_NAME: Record<string, string> = { T: "ไทย", D: "ตัวเลข", S: "ช่องว่าง", N: "ขึ้นบรรทัด", A: "อังกฤษ" };

export function CharsSection({ lens }: { lens: Lens }) {
	const [view, setView] = useState<CharView>("see");
	const units = lens.raw.split("");
	const marks = units.filter((unit) => /[ัิ-ฺ็-๎]/u.test(unit)).length;
	const captions: Record<CharView, string> = {
		see: `ข้อความนี้ยาว ${n(units.length)} ตัว โมเดลจึงต้องตัดสินใจ ${n(units.length)} ครั้ง สระบนล่างและวรรณยุกต์ ${n(marks)} ตัวก็นับเป็นหนึ่งตัวเหมือนกัน ไม่มีขั้นตัดคำและไม่มีพจนานุกรมคำ`,
		fold: "ตัวเลขทุกตัวกลายเป็น 0 เบอร์ 089-123-4567 กับ 081-999-0000 จึงหน้าตาเหมือนกันในสายตาโมเดล มันจำรูปทรงของเบอร์ ไม่ได้จำตัวเลข",
		class: "T ไทย · D ตัวเลข · S ช่องว่าง · N ขึ้นบรรทัด รูปทรงอย่าง DD/DD หรือ DDD-DDD-DDDD เป็นเบาะแสที่แรงมากว่ากำลังอ่านอะไรอยู่",
	};
	return (
		<section className="sec" id="how">
			<div className="wrap">
				<SectionHead index="01" eyebrow="ตัวอักษร" dark="อ่านทีละตัว." light="ไม่ต้องตัดคำ.">
					<p>
						ภาษาไทยไม่เว้นวรรคระหว่างคำ จ่าหน้าจึงไม่พยายามตัดคำเลย มันอ่านทีละตัวอักษร แล้วติดป้ายให้ทุกตัวว่าเป็นส่วนไหนของจ่าหน้า
						ป้ายมีให้เลือก {TAG_COUNT} แบบ
					</p>
					<Legend tags={ALL_TAGS} />
				</SectionHead>
				<div className="card">
					<div className="card-inner">
						<div className="card-bar">
							<Tabs
								label="มุมมองตัวอักษร"
								value={view}
								onChange={setView}
								options={[
									{ value: "see", label: "ที่เราเห็น" },
									{ value: "fold", label: "ที่โมเดลเห็น" },
									{ value: "class", label: "ชนิดตัวอักษร" },
								]}
							/>
						</div>
						<div className="tiles" aria-label="ตัวอักษรทีละตัว">
							{units.map((unit, index) => {
								if (unit === "\n") return <span key={index} className="tile-break" aria-hidden="true" />;
								const shown = view === "see" ? glyph(unit) : view === "fold" ? glyph(folded(unit)) : characterClass(unit);
								const kind = characterClass(unit);
								const changed = view === "fold" && folded(unit) !== unit;
								return (
									<span key={index} className={`tile k-${kind in CLASS_NAME ? kind : "P"} ${changed ? "is-changed" : ""} v-${view}`}>
										{shown}
									</span>
								);
							})}
						</div>
						<p className="caption">{captions[view]}</p>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 02 · anchor ───────────────────────── */

const ANCHOR_TAG = [4, 5, 6, 7];
const ANCHOR_FIELD = ["subdistrict", "district", "province", "zipcode"] as const;
const ANCHOR_THAI = ["ตำบล", "อำเภอ", "จังหวัด", "รหัสไปรษณีย์"];

type AnchorCase = "base" | "typo" | "nozip";

export function AnchorSection() {
	const [which, setWhich] = useState<AnchorCase>("base");
	const variants = useMemo(
		() => ({
			base: look(SPECIMEN),
			typo: look(SPECIMEN.replace("ธาตุเชิงชุม", "ธาตุเชิงชุ่ม")),
			nozip: look(SPECIMEN.replace(" 47000", "")),
		}),
		[],
	);
	const lens = variants[which];
	const [lineStart, lineEnd] = lineRange(lens.raw, 2);
	const flags = lens.anchor.flags;
	const found = [0, 1, 2, 3].map((bit) => flags.some((flag) => (flag & (1 << bit)) !== 0));
	const tuple = lens.anchor.tuple;
	const notes: Record<AnchorCase, string> = {
		base: "เจอครบทั้งสี่ชื่อ และทั้งสี่อยู่ในชุดเดียวกัน คำว่า “เมือง” เฉยๆ ก็รู้ทันทีว่าเป็นเมืองสกลนคร",
		typo: "“ธาตุเชิงชุ่ม” ไม่ตรงกับชื่อไหนเลย แต่อำเภอ จังหวัด และรหัสยังชี้ไปที่เมืองสกลนคร ส่วนตำบลจะถูกแก้ในขั้น 07",
		nozip: "ไม่มีรหัสไปรษณีย์ก็ยังเจอชุดเดิมจากชื่อสามชื่อ รหัสจะถูกเติมให้ทีหลัง",
	};
	return (
		<section className="sec" id="map">
			<div className="wrap">
				<SectionHead index="02" eyebrow="แผนที่" dark="เปิดแผนที่." light="ก่อนเริ่มอ่าน.">
					<p>
						ก่อนโมเดลจะเริ่ม จ่าหน้าเอาข้อความไปเทียบกับชุดพื้นที่จริงทั้งประเทศ {n(STATS.datasets.gazetteerTuples)} ชุด
						(ตำบล อำเภอ จังหวัด รหัส) แล้วหาชุดเดียวที่ชื่อในข้อความเข้ากันได้มากที่สุด ขั้นนี้เรียกว่า <b>Anchor</b> มันไม่ได้ให้คำตอบ
						มันแค่ปักธงไว้ตรงตัวอักษรที่ตรงกับชื่อจริง ธงเหล่านี้จะกลายเป็นเบาะแสข้อหนึ่งให้โมเดล
					</p>
				</SectionHead>
				<div className="card">
					<div className="card-inner">
						<div className="card-bar">
							<Tabs
								label="ตัวอย่าง"
								value={which}
								onChange={setWhich}
								options={[
									{ value: "base", label: "ตามที่พิมพ์" },
									{ value: "typo", label: "พิมพ์ผิด" },
									{ value: "nozip", label: "ไม่มีรหัส" },
								]}
							/>
						</div>
						<div className="split">
							<div className="anchor-text">
								<Message
									raw={lens.raw.slice(lineStart, lineEnd)}
									tags={Uint8Array.from(flags.subarray(lineStart, lineEnd), (flag) => {
										const bit = [0, 1, 2, 3].find((b) => flag & (1 << b));
										return bit === undefined ? 0 : ANCHOR_TAG[bit]!;
									})}
									className="message-lg"
								/>
								<p className="caption">{notes[which]}</p>
							</div>
							<div className="tuple-card">
								<p className="mini-head">ชุดพื้นที่ที่เข้ากันที่สุด</p>
								{tuple ? (
									<ul className="tuple-list">
										{ANCHOR_FIELD.map((field, bit) => (
											<li key={field} className={found[bit] ? "is-found" : ""}>
												<TagChip tag={ANCHOR_TAG[bit]!}>{ANCHOR_THAI[bit]}</TagChip>
												<strong>{found[bit] || bit > 0 ? tuple[field] : "ยังไม่รู้"}</strong>
												<span className="check">{found[bit] ? "เจอในข้อความ" : bit > 0 ? "ไม่ได้เขียน แต่ชุดนี้มีค่าเดียว" : "ชื่อในข้อความไม่ตรง รอขั้น 07"}</span>
											</li>
										))}
									</ul>
								) : (
									<p className="muted">ไม่มีชุดไหนเข้ากันพอ</p>
								)}
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 03 + 04 · the linear model ───────────────────────── */

const PRESETS: readonly { label: string; at: number }[] = [
	{ label: "ม ใน “มะลิ”", at: SPECIMEN.indexOf("มะลิ") },
	{ label: "5 ใน “หมู่ 5”", at: SPECIMEN.indexOf("หมู่ 5") + 5 },
	{ label: "ขีดในเบอร์", at: SPECIMEN.indexOf("089-") + 3 },
	{ label: "590 ยอดโอน", at: SPECIMEN.indexOf("590") },
	{ label: "ธ ใน “ธาตุ”", at: SPECIMEN.indexOf("ธาตุ") },
	{ label: "ฝ ใน “ฝาก”", at: SPECIMEN.indexOf("ฝาก") },
];

const REACH = 14;

const GROUP_ORDER: readonly ClueGroup[] = ["window", "far", "shape", "word", "cue", "map", "line", "position", "bias"];

function argmax(scores: Int32Array, at: number): number {
	let best = 0;
	for (let tag = 1; tag < TAG_COUNT; tag += 1) {
		if (scores[at * TAG_COUNT + tag]! > scores[at * TAG_COUNT + best]!) best = tag;
	}
	return best;
}

interface RankedClue extends Clue {
	readonly bucket: number;
	/** Total vote for the winning tag: one bucket weight times how often the key occurs. */
	readonly vote: number;
	/** The same key can be emitted more than once; the model adds it each time. */
	readonly times: number;
}

/** One entry per distinct key, so the list has stable unique keys and shows each clue's real total. */
function rankClues(keys: readonly string[], buckets: Int32Array, winner: number): RankedClue[] {
	const merged = new Map<string, RankedClue>();
	keys.forEach((key, index) => {
		const seen = merged.get(key);
		if (seen) {
			merged.set(key, { ...seen, times: seen.times + 1, vote: seen.vote + weight(seen.bucket, winner) });
			return;
		}
		const bucket = buckets[index]!;
		merged.set(key, { ...readClue(key), bucket, vote: weight(bucket, winner), times: 1 });
	});
	return [...merged.values()];
}

export function LinearChapter({ lens }: { lens: Lens }) {
	const [cursor, setCursor] = useState(PRESETS[0]!.at);
	const [hover, setHover] = useState<RankedClue | null>(null);
	const [group, setGroup] = useState<ClueGroup | "top">("top");
	const raw = lens.raw;
	const winner = argmax(lens.linear, cursor);
	const final = lens.final[cursor]!;
	const lookups = lens.keys[cursor]!.length;
	const clues = useMemo(() => rankClues(lens.keys[cursor]!, lens.buckets[cursor]!, winner), [lens, cursor, winner]);
	const top = [...clues].sort((left, right) => right.vote - left.vote).slice(0, 7);
	const listed = group === "top" ? top : clues.filter((clue) => clue.group === group);
	const scores = Array.from({ length: TAG_COUNT }, (_, tag) => lens.linear[cursor * TAG_COUNT + tag]!);
	const low = Math.min(...scores);
	const high = Math.max(...scores);
	const focus = hover ?? top[0]!;

	const move = (to: number) => {
		let next = Math.max(0, Math.min(raw.length - 1, to));
		if (raw[next] === "\n") next = Math.max(0, Math.min(raw.length - 1, next + (to < cursor ? -1 : 1)));
		setCursor(next);
		setHover(null);
	};
	const onKey = (event: KeyboardEvent) => {
		if (event.key === "ArrowLeft") move(cursor - 1);
		else if (event.key === "ArrowRight") move(cursor + 1);
		else return;
		event.preventDefault();
	};

	return (
		<>
			<section className="sec" id="clues">
				<div className="wrap">
					<SectionHead index="03" eyebrow="เบาะแส" dark="เลื่อนดูทีละตัว." light="เห็นสิ่งที่โมเดลเห็น.">
						<p>
							แต่ละตัวอักษร โมเดลไม่ได้ “อ่าน” แบบคน มันจดเบาะแสสั้นๆ ราว {lookups} ข้อ ว่ารอบตัวมันมีอะไรบ้าง ตัวข้างๆ คืออะไร
							อยู่บรรทัดไหน ตามหลังคำว่า “คุณ” หรือเปล่า ลองเลื่อนเคอร์เซอร์ดู
						</p>
					</SectionHead>

					<div className="card">
						<div className="card-inner">
							<div className="card-bar wrap-row">
								<div className="presets">
									{PRESETS.map((preset) => (
										<button
											key={preset.label}
											type="button"
											className={`chip ${cursor === preset.at ? "is-on" : ""}`}
											onClick={() => move(preset.at)}
										>
											{preset.label}
										</button>
									))}
								</div>
							</div>

							<Message raw={raw} tags={null} cursor={cursor} onPick={move} className="message-pick" />

							<div className="tape-wrap" tabIndex={0} onKeyDown={onKey} aria-label="ตัวอักษรรอบเคอร์เซอร์ ใช้ลูกศรซ้ายขวาเพื่อเลื่อน">
								<div className="tape">
									{Array.from({ length: REACH * 2 + 1 }, (_, slot) => {
										const offset = slot - REACH;
										const at = cursor + offset;
										const unit = raw[at];
										const lit =
											focus.from !== undefined && focus.to !== undefined && offset >= focus.from && offset <= focus.to;
										const band = Math.abs(offset) <= 4 ? "near" : "far";
										return (
											<button
												type="button"
												key={slot}
												className={`cell b-${band} ${offset === 0 ? "is-cursor" : ""} ${lit ? "is-lit" : ""} ${unit === undefined ? "is-edge" : ""}`}
												onClick={() => unit !== undefined && move(at)}
												tabIndex={-1}
											>
												<span className="cell-glyph">{unit === undefined ? "⟂" : glyph(folded(unit))}</span>
												<span className="cell-off">{offset === 0 ? "▲" : offset}</span>
											</button>
										);
									})}
								</div>
								<div className="tape-legend">
									<span className="band near">ระยะใกล้ ±4 · ดูทุกตัว</span>
									<span className="band far">ระยะไกล 4 ถึง 14 · ดูเป็นกลุ่มสามตัว</span>
								</div>
							</div>
							<input
								className="scrub"
								type="range"
								min={0}
								max={raw.length - 1}
								value={cursor}
								onChange={(event) => move(Number(event.target.value))}
								aria-label="เลื่อนเคอร์เซอร์"
							/>

							<div className="explain-grid">
								<div className="panel">
									<div className="panel-head">
										<p className="mini-head">
											เบาะแสของตัว “{glyph(raw[cursor]!)}” <span className="muted">{clues.length} ข้อ</span>
										</p>
										<div className="group-chips">
											<button type="button" className={`chip ${group === "top" ? "is-on" : ""}`} onClick={() => setGroup("top")}>
												ดันแรงสุด
											</button>
											{GROUP_ORDER.map((name) => {
												const count = clues.filter((clue) => clue.group === name).length;
												if (!count) return null;
												return (
													<button
														key={name}
														type="button"
														className={`chip g-${name} ${group === name ? "is-on" : ""}`}
														onClick={() => setGroup(name)}
														title={GROUP_META[name].hint}
													>
														{GROUP_META[name].thai} {count}
													</button>
												);
											})}
										</div>
									</div>
									<ul className="clue-list" onMouseLeave={() => setHover(null)}>
										{listed.map((clue) => (
											<li
												key={clue.key}
												className={`clue g-${clue.group} ${focus.key === clue.key ? "is-focus" : ""}`}
												onMouseEnter={() => setHover(clue)}
												onFocus={() => setHover(clue)}
												tabIndex={0}
											>
												<i className="clue-dot" aria-hidden="true" />
												<span className="clue-read">
													{clue.reading}
													{clue.times > 1 && <span className="clue-times">×{clue.times}</span>}
												</span>
												<code className="clue-key">{clue.key.replace(/\n/gu, "↵")}</code>
												<span className={`clue-vote ${clue.vote > 0 ? "up" : clue.vote < 0 ? "down" : ""}`}>{signed(clue.vote)}</span>
											</li>
										))}
									</ul>
									<p className="caption small">
										ตัวเลขขวาสุดคือคะแนนที่เบาะแสข้อนั้นโหวตให้ป้าย “{TAG_META[winner]!.thai}” ⟂ คือขอบข้อความ ␣ คือช่องว่าง ↵ คือขึ้นบรรทัด
									</p>
								</div>

								<div className="panel">
									<p className="mini-head">คะแนนรวมของตัวนี้</p>
									<ul className="score-bars">
										{scores.map((score, tag) => (
											<li key={tag} className={tag === winner ? "is-win" : ""}>
												<span className="score-name">
													<i style={{ background: TAG_META[tag]!.color }} aria-hidden="true" />
													{TAG_META[tag]!.thai}
												</span>
												<span className="score-track">
													<span
														className="score-fill"
														style={{
															width: `${high === low ? 0 : ((score - low) / (high - low)) * 100}%`,
															background: TAG_META[tag]!.color,
														}}
													/>
												</span>
												<span className="score-num">{n(score)}</span>
											</li>
										))}
									</ul>
									<div className="verdict">
										<span>Linear โหวต</span>
										<TagChip tag={winner} />
										{final !== winner ? (
											<>
												<span>แต่คำตอบสุดท้ายคือ</span>
												<TagChip tag={final} />
												<span className="muted">ขั้น 05 และ 06 แก้ให้</span>
											</>
										) : (
											<span className="muted">ตรงกับคำตอบสุดท้าย</span>
										)}
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</section>

			<SumSection lens={lens} cursor={cursor} clues={clues} lookups={lookups} focus={focus} winner={winner} />
		</>
	);
}

/* The colour of each tag for the canvas, in sRGB. Kept beside the CSS tokens by hand. */
const ATLAS_RGB: readonly [number, number, number][] = [
	[150, 160, 156],
	[224, 96, 63],
	[123, 92, 240],
	[20, 135, 111],
	[211, 150, 15],
	[47, 111, 219],
	[194, 61, 140],
	[79, 138, 20],
	[154, 107, 63],
];

function Atlas({ lit, focus }: { lit: readonly number[]; focus: number }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const atlas = weightAtlas();
	useEffect(() => {
		const element = canvas.current;
		const context = element?.getContext("2d");
		if (!element || !context) return;
		const dark = matchMedia("(prefers-color-scheme: dark)").matches;
		const ground = dark ? [26, 31, 30] : [241, 245, 243];
		const image = context.createImageData(256, 256);
		for (let bucket = 0; bucket < DIMENSION; bucket += 1) {
			const strength = atlas.strength[bucket]! / 127;
			const [r, g, b] = ATLAS_RGB[atlas.tag[bucket]!]!;
			const mix = strength === 0 ? 0 : 0.25 + 0.75 * Math.min(1, strength * 2.2);
			image.data[bucket * 4] = Math.round(ground[0]! + (r - ground[0]!) * mix);
			image.data[bucket * 4 + 1] = Math.round(ground[1]! + (g - ground[1]!) * mix);
			image.data[bucket * 4 + 2] = Math.round(ground[2]! + (b - ground[2]!) * mix);
			image.data[bucket * 4 + 3] = 255;
		}
		context.putImageData(image, 0, 0);
	}, [atlas]);
	return (
		<div className="atlas">
			<canvas ref={canvas} width={256} height={256} aria-label="น้ำหนักทั้ง 65,536 ช่องของโมเดลเชิงเส้น หนึ่งจุดต่อหนึ่งช่อง" />
			<svg viewBox="0 0 256 256" aria-hidden="true">
				{lit.map((bucket, index) => (
					<circle key={index} cx={(bucket % 256) + 0.5} cy={Math.floor(bucket / 256) + 0.5} r={2.6} className="atlas-ring" />
				))}
				<circle cx={(focus % 256) + 0.5} cy={Math.floor(focus / 256) + 0.5} r={6} className="atlas-focus" />
			</svg>
		</div>
	);
}

function SumSection({
	lens,
	cursor,
	clues,
	lookups,
	focus,
	winner,
}: {
	lens: Lens;
	cursor: number;
	clues: readonly RankedClue[];
	lookups: number;
	focus: RankedClue;
	winner: number;
}) {
	const atlas = weightAtlas();
	const row = Array.from({ length: TAG_COUNT }, (_, tag) => weight(focus.bucket, tag));
	return (
		<section className="sec" id="sum">
			<div className="wrap">
				<SectionHead index="04" eyebrow="Linear model" dark="บวกเลข." light="ไม่ต้องคูณ.">
					<p>
						เบาะแสแต่ละข้อเป็นแค่ข้อความสั้นๆ จ่าหน้าไม่เก็บพจนานุกรมของมัน แต่โยนเข้าฟังก์ชัน hash แล้วหารเอาเศษด้วย {n(DIMENSION)}
						ได้เลขช่องหนึ่งช่อง (เรียกว่า <b>hashing trick</b>) แต่ละช่องเก็บตัวเลขไว้ {TAG_COUNT} ตัว ตัวละหนึ่งไบต์ (int8) คือคะแนนที่ช่องนั้นโหวตให้แต่ละป้าย
						ทำแบบนี้กับเบาะแสทุกข้อแล้ว<b>บวกกัน</b> ป้ายไหนได้คะแนนสูงสุดก็ชนะ ไม่มีการคูณเมทริกซ์ ไม่ต้องใช้ GPU
					</p>
				</SectionHead>

				<div className="sum-grid">
					<div className="card">
						<div className="card-inner">
							<p className="mini-head">ตามเบาะแสหนึ่งข้อ</p>
							<ol className="hash-steps">
								<li>
									<span className="step-k">เบาะแส</span>
									<code className="code-pill">{focus.key.replace(/\n/gu, "↵")}</code>
									<span className="muted small">{focus.reading}</span>
								</li>
								<li>
									<span className="step-k">hash % {n(DIMENSION)}</span>
									<code className="code-pill strong">ช่อง #{n(focus.bucket)}</code>
								</li>
								<li>
									<span className="step-k">{TAG_COUNT} คะแนนในช่องนั้น</span>
									<div className="weight-row">
										{row.map((value, tag) => (
											<span
												key={tag}
												className={`w-cell ${tag === winner ? "is-win" : ""}`}
												style={{ "--c": TAG_META[tag]!.color } as CSSProperties}
												title={TAG_META[tag]!.thai}
											>
												<i aria-hidden="true" />
												{value === -128 ? "–" : signed(value)}
											</span>
										))}
									</div>
								</li>
								<li>
									<span className="step-k">ทำซ้ำ</span>
									<span>
										อีก {lookups - 1} ข้อของตัวนี้ แล้วบวกทั้งหมด ได้คะแนนในขั้น 03 ทั้งหมดนี้คือการเปิดตาราง {lookups} ครั้งกับการบวกเลข
									</span>
								</li>
							</ol>
							<p className="caption small">เอาเมาส์ไปวางที่เบาะแสในขั้น 03 เพื่อเปลี่ยนข้อที่ตามดู</p>
						</div>
					</div>

					<div className="card">
						<div className="card-inner atlas-card">
							<p className="mini-head">สมองทั้งหมดของ linear model</p>
							<Atlas lit={lens.buckets[cursor] ? Array.from(lens.buckets[cursor]!) : []} focus={focus.bucket} />
							<p className="caption small">
								หนึ่งจุดคือหนึ่งช่อง จาก {n(DIMENSION)} ช่อง สีคือป้ายที่ช่องนั้นโหวตให้แรงที่สุด ภาพดูเหมือนสัญญาณรบกวนเพราะ hash กระจายเบาะแสไปทั่วตารางแบบสุ่ม
								ไม่มีโซนของชื่อหรือโซนของเบอร์ ใช้จริง{" "}
								{n(atlas.used)} ช่อง วงกลมคือ {clues.length} ช่องที่ตัว “{glyph(lens.raw[cursor]!)}” ไปเปิด ทั้งตารางนี้บีบอัดแล้วเหลือราว 64 KB
							</p>
						</div>
					</div>
				</div>

				<div className="train-row">
					<div className="train-card">
						<span className="train-n">1</span>
						<h3>ให้มันเดา</h3>
						<p>อ่านข้อความฝึก แล้วติดป้ายทุกตัวด้วยตารางที่มีตอนนั้น</p>
					</div>
					<div className="train-card">
						<span className="train-n">2</span>
						<h3>เทียบเฉลย</h3>
						<p>ตัวไหนป้ายถูกก็ผ่านไป ตัวไหนผิดก็จดไว้ว่าผิดเป็นอะไร</p>
					</div>
					<div className="train-card">
						<span className="train-n">3</span>
						<h3>ผิดตรงไหน แก้ตรงนั้น</h3>
						<p>ทุกช่องที่ตัวที่ผิดไปเปิด: ป้ายที่ถูก +1 ป้ายที่เดาผิด −1 แล้ววนกับ {n(STATS.datasets.trainRecords)} ข้อความ หลายรอบ ใช้เวลาราว 6 วินาที</p>
					</div>
				</div>
				<p className="caption center">
					วิธีเทรนนี้ชื่อ <b>averaged structured perceptron</b> เป็นอัลกอริทึมยุคก่อน deep learning ที่ยังใช้ได้ดีมากกับงานติดป้ายแบบนี้
				</p>
			</div>
		</section>
	);
}

/* ───────────────────────── 05 · BiGRU ───────────────────────── */

export function NeuralSection({ lens }: { lens: Lens }) {
	const [mode, setMode] = useState<"linear" | "both">("linear");
	const [start] = lineRange(lens.raw, 1);
	const [, end] = lineRange(lens.raw, 2);
	const tags = mode === "linear" ? lens.greedyLinear : lens.greedyEnsemble;
	const changed = lens.greedyLinear.reduce((count, tag, index) => count + (tag !== lens.greedyEnsemble[index] ? 1 : 0), 0);
	const word = "คุณมะลิ";
	const glyphs = clusters(word);
	return (
		<section className="sec" id="bigru">
			<div className="wrap">
				<SectionHead index="05" eyebrow="BiGRU" dark="อ่านไปและอ่านกลับ." light="จำได้ทั้งข้อความ.">
					<p>
						Linear model มองได้ไกลแค่ 14 ตัว มันจึงไม่รู้ว่า “ศรีสุข” อยู่หลัง “คุณมะลิ” ในบรรทัดที่ขึ้นต้นด้วย “ส่งที่” จ่าหน้าเลยมีโมเดลตัวที่สองคือ
						<b> BiGRU</b> โครงข่ายเล็กๆ ที่อ่านข้อความจากซ้ายไปขวาหนึ่งรอบ จากขวาไปซ้ายอีกรอบ และพกความจำขนาด {NEURAL_HIDDEN} ตัวเลขติดตัวไปตลอดทาง
						คะแนนของมันคูณ {NEURAL_WEIGHT} แล้วบวกเข้ากับคะแนนของ linear
					</p>
				</SectionHead>

				<div className="card">
					<div className="card-inner">
						<svg className="gru" viewBox={`0 0 ${glyphs.length * 76 + 40} 210`} role="img" aria-label="BiGRU อ่านไปข้างหน้าและย้อนกลับ">
							<defs>
								<marker id="arr-f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
									<path d="M0,0 L10,5 L0,10 z" className="gru-head-f" />
								</marker>
								<marker id="arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
									<path d="M0,0 L10,5 L0,10 z" className="gru-head-b" />
								</marker>
							</defs>
							<text x="6" y="38" className="gru-side">→</text>
							<text x="6" y="182" className="gru-side">←</text>
							{glyphs.map((cluster, index) => {
								const x = 40 + index * 76;
								return (
									<g key={cluster.start}>
										<rect x={x} y={18} width={52} height={34} rx={9} className="gru-mem f" />
										<rect x={x} y={160} width={52} height={34} rx={9} className="gru-mem b" />
										<rect x={x + 6} y={84} width={40} height={48} rx={10} className="gru-char" />
										<text x={x + 26} y={117} className="gru-glyph">{cluster.text}</text>
										<line x1={x + 26} y1={84} x2={x + 26} y2={56} className="gru-up" />
										<line x1={x + 26} y1={132} x2={x + 26} y2={158} className="gru-up" />
										{index < glyphs.length - 1 && (
											<>
												<line x1={x + 54} y1={35} x2={x + 74} y2={35} className="gru-f" markerEnd="url(#arr-f)" />
												<line x1={x + 74} y1={177} x2={x + 54} y2={177} className="gru-b" markerEnd="url(#arr-b)" />
											</>
										)}
									</g>
								);
							})}
						</svg>
						<p className="caption">
							กล่องบนคือความจำขาไป กล่องล่างคือความจำขากลับ ทุกตัวอักษรเลยรู้ทั้งสิ่งที่มาก่อนและสิ่งที่ตามมา โมเดลนี้มีพารามิเตอร์ราว 104,000 ตัว
							เก็บเป็น int8 รันด้วยการคำนวณ typed array ธรรมดาในเบราว์เซอร์
						</p>
					</div>
				</div>

				<div className="card gap-top">
					<div className="card-inner">
						<div className="card-bar">
							<Tabs
								label="เปรียบเทียบ"
								value={mode}
								onChange={setMode}
								options={[
									{ value: "linear", label: "Linear อย่างเดียว" },
									{ value: "both", label: "Linear + BiGRU" },
								]}
							/>
						</div>
						<Message raw={lens.raw.slice(start, end)} tags={tags.subarray(start, end)} className="message-lg" />
						<p className="caption">
							{mode === "linear"
								? "ถ้าแต่ละตัวเลือกป้ายเองจากคะแนน linear อย่างเดียว ชื่อ “ศรีสุข” มีบางตัวหลุดไปเป็นอำเภอกับจังหวัด และที่อยู่ขาดเป็นท่อนๆ"
								: `พอบวกคะแนนของ BiGRU ชื่อกลับมาครบ ที่อยู่ต่อกันมากขึ้น ทั้งข้อความมี ${changed} ตัวที่เปลี่ยนใจ ช่องว่างที่ยังเหลือ ขั้นถัดไปจะปิดให้`}
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 06 · Viterbi ───────────────────────── */

export function PathSection({ lens }: { lens: Lens }) {
	const [mode, setMode] = useState<"greedy" | "path">("greedy");
	const [hoverColumn, setHoverColumn] = useState<number | null>(null);
	const [lineStart] = lineRange(lens.raw, 2);
	const width = "88/12 หมู่ 5 ซ.วัดป่า".length;
	const columns = Array.from({ length: width }, (_, index) => lineStart + index);
	const cell = { w: 34, h: 30 };
	const left = 92;
	const top = 34;
	const column = (at: number) => Array.from({ length: TAG_COUNT }, (_, tag) => lens.ensemble[at * TAG_COUNT + tag]!);
	const greedyTags = columns.map((at) => lens.greedyEnsemble[at]!);
	const pathTags = columns.map((at) => lens.path[at]!);
	const chosen = mode === "greedy" ? greedyTags : pathTags;
	const point = (index: number, tag: number) => [left + index * cell.w + cell.w / 2, top + tag * cell.h + cell.h / 2] as const;
	const shown = hoverColumn ?? null;
	return (
		<section className="sec" id="viterbi">
			<div className="wrap">
				<SectionHead index="06" eyebrow="Viterbi" dark="ไม่เลือกทีละตัว." light="เลือกทั้งเส้นทาง.">
					<p>
						ถ้าแต่ละตัวเลือกป้ายเอง จะได้ผลกระพริบแบบ ที่อยู่ ที่อยู่ ไม่ใช่ ที่อยู่ ขั้นสุดท้ายจึงใช้ <b>Viterbi</b> หาเส้นทางที่คะแนนรวมสูงสุดทั้งบรรทัดในรอบเดียว
						ภายใต้กติกาไม่กี่ข้อ เหมือนแอปแผนที่ที่หาเส้นทางดีที่สุด โดยมีถนนบางเส้นปิดไว้
					</p>
				</SectionHead>
				<div className="card">
					<div className="card-inner">
						<div className="card-bar">
							<Tabs
								label="วิธีเลือก"
								value={mode}
								onChange={setMode}
								options={[
									{ value: "greedy", label: "เลือกทีละตัว" },
									{ value: "path", label: "Viterbi" },
								]}
							/>
						</div>
						<div className="trellis-scroll">
							<svg
								className="trellis"
								viewBox={`0 0 ${left + width * cell.w + 8} ${top + TAG_COUNT * cell.h + 8}`}
								role="img"
								aria-label="ตารางคะแนนของแต่ละป้ายในแต่ละตัวอักษร"
								onMouseLeave={() => setHoverColumn(null)}
							>
								{columns.map((at, index) => {
									const scores = column(at);
									const low = Math.min(...scores);
									const high = Math.max(...scores);
									return (
										<g key={at} onMouseEnter={() => setHoverColumn(index)}>
											<text x={left + index * cell.w + cell.w / 2} y={22} className="tr-glyph">
												{glyph(lens.raw[at]!)}
											</text>
											{scores.map((score, tag) => {
												const strength = high === low ? 0 : (score - low) / (high - low);
												return (
													<rect
														key={tag}
														x={left + index * cell.w + 2}
														y={top + tag * cell.h + 2}
														width={cell.w - 4}
														height={cell.h - 4}
														rx={6}
														className={`tr-cell ${hoverColumn === index ? "is-col" : ""}`}
														style={{ fill: TAG_META[tag]!.color, fillOpacity: 0.06 + strength ** 3 * 0.6 }}
													/>
												);
											})}
										</g>
									);
								})}
								{TAG_META.map((meta, tag) => (
									<text key={meta.tag} x={left - 10} y={top + tag * cell.h + cell.h / 2 + 4} className="tr-tag">
										{meta.short}
									</text>
								))}
								<polyline
									className={`tr-path ${mode}`}
									points={chosen.map((tag, index) => point(index, tag).join(",")).join(" ")}
								/>
								{chosen.map((tag, index) => {
									const [x, y] = point(index, tag);
									return <circle key={index} cx={x} cy={y} r={5} className={`tr-dot ${mode}`} style={{ fill: TAG_META[tag]!.color }} />;
								})}
							</svg>
						</div>
						<div className="trellis-foot">
							{shown !== null ? (
								<p className="caption">
									ตัว “{glyph(lens.raw[columns[shown]!]!)}”: เลือกเองได้ <TagChip tag={greedyTags[shown]!} /> Viterbi เลือก <TagChip tag={pathTags[shown]!} />
								</p>
							) : mode === "greedy" ? (
								<p className="caption">
									เลือกตามคะแนนสูงสุดของแต่ละตัว ช่องว่าง เครื่องหมาย / และจุด ได้ป้าย “ไม่ใช่อะไร” เพราะลำพังตัวมันเองไม่ได้บอกอะไร
									ที่อยู่เลยขาดเป็นท่อน
								</p>
							) : (
								<p className="caption">
									Viterbi รู้ว่าที่อยู่ที่ขาดกลางทางแล้วกลับมาใหม่ต้องเสียคะแนนค่าเปลี่ยนป้าย และป้ายส่วนใหญ่มาได้ก้อนเดียว
									การเชื่อมทั้งบรรทัดเป็นที่อยู่ก้อนเดียวจึงได้คะแนนรวมสูงกว่า
								</p>
							)}
						</div>
						<ul className="rules">
							<li>
								<b>ก้อนเดียว</b> ชื่อ เบอร์ ตำบล อำเภอ จังหวัด รหัส ต่อกันได้แค่ก้อนเดียวในข้อความ
							</li>
							<li>
								<b>ไม่ตัดกลางพยางค์</b> สระและวรรณยุกต์ต้องได้ป้ายเดียวกับพยัญชนะของมัน
							</li>
							<li>
								<b>ค่าเปลี่ยนป้าย</b> มีตาราง 9×9 บอกว่าป้ายไหนต่อจากป้ายไหนได้ง่ายแค่ไหน
							</li>
						</ul>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 07 · resolver ───────────────────────── */

type ResolveCase = "base" | "typo" | "sound" | "nozip";

const RESOLVE_CASES: Record<ResolveCase, { label: string; text: string; note: string }> = {
	base: {
		label: "ตามที่พิมพ์",
		text: SPECIMEN,
		note: "“อ.เมือง” เฉยๆ ถูกขยายเป็น “เมืองสกลนคร” เพราะชื่ออื่นในชุดเดียวกันยืนยัน",
	},
	typo: {
		label: "ไม้เอกเกิน",
		text: SPECIMEN.replace("ธาตุเชิงชุม", "ธาตุเชิงชุ่ม"),
		note: "ชื่อตำบลที่พิมพ์ผิดถูกเทียบความคล้ายกับชื่อจริง แล้วได้ชื่อที่สะกดถูกออกมา",
	},
	sound: {
		label: "พิมพ์ตามเสียง",
		text: SPECIMEN.replace("ธาตุเชิงชุม", "ทาสเชิงชุม").replace("สกลนคร", "สกลนคอน"),
		note: "เขียนตามเสียงผิดสองที่ ระบบยังได้ชุดพื้นที่ที่ถูกต้อง เพราะชื่อที่เหลือกับรหัสไปรษณีย์ช่วยกันยืนยัน",
	},
	nozip: {
		label: "ไม่บอกรหัส",
		text: SPECIMEN.replace(" 47000", ""),
		note: "ไม่มีรหัสไปรษณีย์ในข้อความ แต่ชุดพื้นที่มีรหัสเดียว ระบบจึงเติมให้และบอกว่าเป็นค่าที่เติม",
	},
};

const ADMIN_LABELS = ["SUBDISTRICT", "DISTRICT", "PROVINCE", "POSTCODE"] as const;

export function ResolveSection() {
	const [which, setWhich] = useState<ResolveCase>("base");
	const results = useMemo(
		() => Object.fromEntries(Object.entries(RESOLVE_CASES).map(([key, value]) => [key, look(value.text).result])) as Record<ResolveCase, Lens["result"]>,
		[],
	);
	const result = results[which];
	const inferred = new Set<string>(result.inferred);
	return (
		<section className="sec" id="resolve">
			<div className="wrap">
				<SectionHead index="07" eyebrow="จับคู่พื้นที่" dark="จับคู่กับของจริง." light="ไม่แต่งพื้นที่ขึ้นเอง.">
					<p>
						ป้ายบอกแค่ว่าตรงไหนคือตำบล อำเภอ จังหวัด ขั้นนี้เอาช่วงที่ได้ไปหาชุดพื้นที่จริงที่ชื่อคล้ายที่สุด ถ้าชื่อในข้อความไม่ตรงทั้งหมด
						ก็ดูความคล้ายของตัวสะกด ผลจึงเป็นชื่อพื้นที่ที่มีอยู่จริงเสมอ ส่วนช่องที่ลูกค้าไม่ได้พิมพ์ ถ้าเดาได้แน่นอนก็เติมให้
					</p>
				</SectionHead>
				<div className="card">
					<div className="card-inner">
						<div className="card-bar">
							<Tabs
								label="ตัวอย่าง"
								value={which}
								onChange={setWhich}
								options={(Object.keys(RESOLVE_CASES) as ResolveCase[]).map((key) => ({ value: key, label: RESOLVE_CASES[key].label }))}
							/>
						</div>
						<ul className="resolve-list">
							{ADMIN_LABELS.map((label) => {
								const tag = LABEL_TAG[label]!;
								const field = FIELD_BY_LABEL.get(label)!;
								const span = result.spans.find((item) => item.label === label);
								const value = result.fields[field.key];
								return (
									<li key={label}>
										<TagChip tag={tag}>{field.thai}</TagChip>
										<span className="written">{span ? span.text : <span className="muted">ไม่ได้พิมพ์</span>}</span>
										<span className="arrow" aria-hidden="true">→</span>
										<strong className="resolved" style={tagStyle(tag)}>
											{value ?? "ไม่มี"}
										</strong>
										{inferred.has(field.key) && <span className="pill-mini">เติมให้</span>}
									</li>
								);
							})}
						</ul>
						<p className="caption">{RESOLVE_CASES[which].note}</p>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 08 · notes ───────────────────────── */

export function NotesSection({ lens }: { lens: Lens }) {
	const { result, raw } = lens;
	const pieces: { start: number; end: number; kind: "field" | "note" | "free"; label?: string }[] = [];
	const marks = [
		...result.spans.map((span) => ({ start: span.start, end: span.end, kind: "field" as const, label: span.label })),
		...(result.noteSpans ?? []).map((span) => ({ start: span.start, end: span.end, kind: "note" as const })),
	].sort((left, right) => left.start - right.start);
	let at = 0;
	for (const mark of marks) {
		if (mark.start > at) pieces.push({ start: at, end: mark.start, kind: "free" });
		pieces.push(mark);
		at = Math.max(at, mark.end);
	}
	if (at < raw.length) pieces.push({ start: at, end: raw.length, kind: "free" });
	return (
		<section className="sec" id="notes">
			<div className="wrap">
				<SectionHead index="08" eyebrow="หมายเหตุ" dark="ที่เหลือ." light="คือคำฝากถึงคนส่ง.">
					<p>
						พอได้เจ็ดช่องแล้ว โมเดลตัวที่สาม (linear เหมือนกัน ขนาด {STATS.notes.modelGzipKB} KB) อ่านเฉพาะข้อความที่เหลือ ช่องที่ได้แล้วถูกยุบเหลือแค่ป้าย
						โมเดลจึงเห็นแค่โครงของข้อความ แล้วตัดสินว่าท่อนไหนเป็นคำฝากถึงคนส่ง ท่อนไหนเป็นแค่คำทักทาย โมเดลนี้ไม่แก้เจ็ดช่องเดิมเลย
					</p>
				</SectionHead>
				<div className="card">
					<div className="card-inner">
						<div className="notes-view">
							{pieces.map((piece) => {
								const text = raw.slice(piece.start, piece.end);
								if (piece.kind === "field") {
									const tag = LABEL_TAG[piece.label!]!;
									return (
										<span key={piece.start} className="collapsed" style={{ "--c": TAG_META[tag]!.color } as CSSProperties}>
											{TAG_META[tag]!.short}
										</span>
									);
								}
								if (piece.kind === "free" && !text.trim()) return <span key={piece.start}> </span>;
								return (
									<span key={piece.start} className={piece.kind === "note" ? "note-text" : "free-text"}>
										{text.split("\n").map((line, index) => (
											<span key={index}>
												{index > 0 && <br />}
												{line}
											</span>
										))}
									</span>
								);
							})}
						</div>
						<p className="caption">
							คำทักทายกับยอดโอนเป็นข้อความเหลือที่ไม่ได้ถึงคนส่ง จึงถูกทิ้งไป ส่วน “ถ้าไม่อยู่ฝากร้านขายของชำหน้าซอย” คือคำฝาก “ได้เลยค่ะ” ท้ายประโยคถูกเล็มออก
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}

/* ───────────────────────── 09 · result ───────────────────────── */

export function ResultSection({ lens }: { lens: Lens }) {
	const [mode, setMode] = useState<"label" | "json">("label");
	const { result } = lens;
	const json = JSON.stringify({ fields: result.fields, notes: result.notes, inferred: result.inferred, warnings: result.warnings }, null, 2);
	return (
		<section className="sec" id="result">
			<div className="wrap">
				<SectionHead index="09" eyebrow="ผลลัพธ์" dark="ได้จ่าหน้า." light="พร้อมพิมพ์ใบปะหน้า." align="center" />
				<div className="result-stage">
					<div className="tabs-center">
						<Tabs
							label="รูปแบบ"
							value={mode}
							onChange={setMode}
							options={[
								{ value: "label", label: "ใบปะหน้า" },
								{ value: "json", label: "JSON" },
							]}
						/>
					</div>
					{mode === "label" ? <ShippingLabel result={result} /> : <pre className="code-block">{json}</pre>}
				</div>
			</div>
		</section>
	);
}

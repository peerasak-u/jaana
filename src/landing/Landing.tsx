import { useEffect, useMemo, useState } from "react";
import { EXAMPLES } from "../site/examples";
import { FIELDS } from "../site/fields";
import { REPO_URL, STATS } from "../site/stats";
import { Message, SectionHead, ShippingLabel, prefersReducedMotion, useSeen } from "./bits";
import { featureBucket } from "../tagger/features";
import { DIMENSION, look, parser, SPECIMEN, TAG_COUNT, TAG_META, weight } from "./lens";
import { AnchorSection, CharsSection, LinearChapter, NeuralSection, NotesSection, PathSection, ResolveSection, ResultSection } from "./Walk";

const n = (value: number) => value.toLocaleString("th-TH");
const TOTAL_KB = STATS.modelGzipKB + STATS.gazetteerGzipKB + STATS.notes.modelGzipKB;
const EXACT = (STATS.holdout.exact / STATS.holdout.records) * 100;

function GithubIcon() {
	return (
		<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
			<path
				fill="currentColor"
				d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
			/>
		</svg>
	);
}

/** map-pin from Lucide (lucide.dev, ISC). */
function PinIcon() {
	return (
		<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
			<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
			<circle cx="12" cy="10" r="3" />
		</svg>
	);
}

function Nav() {
	return (
		<header className="nav-shell">
			<nav className="nav" aria-label="หลัก">
				<a className="brand" href="#top">
					<span className="brand-mark" aria-hidden="true">
						<PinIcon />
					</span>
					<span>Jaana</span>
				</a>
				<div className="nav-links">
					<a href="#how">วิธีคิด</a>
					<a href="#small">ทำไมเล็ก</a>
					<a href="#accuracy">ความแม่น</a>
					<a href="#try">ลองเอง</a>
					{REPO_URL && (
						<a className="btn btn-dark btn-sm" href={REPO_URL}>
							<GithubIcon />
							GitHub
						</a>
					)}
				</div>
			</nav>
		</header>
	);
}

function Hero() {
	const lens = useMemo(() => look(SPECIMEN), []);
	const [reveal, setReveal] = useState(0);
	const [run, setRun] = useState(0);
	const [stageRef, seen] = useSeen<HTMLDivElement>();
	const total = SPECIMEN.length;
	useEffect(() => {
		if (!seen) return;
		if (prefersReducedMotion()) {
			setReveal(total);
			return;
		}
		setReveal(0);
		let frame = 0;
		const started = performance.now();
		const duration = 1700;
		const tick = (now: number) => {
			const share = Math.min(1, (now - started) / duration);
			setReveal(Math.round(share * total));
			if (share < 1) frame = requestAnimationFrame(tick);
		};
		const wait = setTimeout(() => {
			frame = requestAnimationFrame(tick);
		}, 450);
		return () => {
			clearTimeout(wait);
			cancelAnimationFrame(frame);
		};
	}, [seen, run, total]);
	const done = reveal >= total;
	const shown = Math.floor((reveal / total) * 8);
	return (
		<section className="hero" id="top">
			<div className="wrap hero-copy">
				<p className="hero-kicker">ไลบรารี JavaScript แยกที่อยู่ไทย · ทำงานในเบราว์เซอร์ · ไม่ใช้ LLM</p>
				<h1 className="display display-xl">
					<span>แปะแชต.</span>
					<span className="display-soft">ได้จ่าหน้า.</span>
				</h1>
				<p className="hero-lede">
					ลูกค้าพิมพ์ที่อยู่มายังไงก็ได้ จ่าหน้าแยกชื่อ เบอร์ ที่อยู่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์ และคำฝากถึงคนส่ง
					ด้วยโมเดลจิ๋วขนาด {TOTAL_KB} KB ในราว {STATS.parseMs.median} มิลลิวินาที
				</p>
				<div className="hero-cta">
					<a className="btn btn-glow" href="#how">
						ดูว่ามันคิดยังไง
					</a>
					{REPO_URL && (
						<a className="btn btn-ghost" href={REPO_URL}>
							<GithubIcon />
							ดูโค้ด
						</a>
					)}
				</div>
				<p className="hero-meta">
					ไม่มี dependency · ข้อความไม่ออกจากเครื่อง · ถูกครบเจ็ดช่อง {EXACT.toFixed(1)}% บนชุดทดสอบสังเคราะห์
				</p>
			</div>

			<div className="wrap">
				<div className="stage" ref={stageRef}>
					<div className="stage-mist" aria-hidden="true" />
					<div className="stage-inner">
						<div className="chat-window">
							<div className="chat-top">
								<span className="dots" aria-hidden="true">
									<i />
									<i />
									<i />
								</span>
								<span className="chat-title">แชตร้าน · ลูกค้า</span>
								<span className="chat-time">14:32</span>
							</div>
							<div className="chat-body">
								<div className="bubble">
									<Message raw={SPECIMEN} tags={lens.final} reveal={reveal} />
								</div>
								<p className="chat-hint">{done ? "แยกเสร็จใน " + STATS.parseMs.median + " ms (ภาพนี้เล่นช้าลงให้ดู)" : "กำลังอ่านทีละตัว…"}</p>
							</div>
						</div>
						<div className={`stage-link ${done ? "is-done" : ""}`} aria-hidden="true">
							<span className="link-pill">
								<span className="pulse" />
								จ่าหน้า
							</span>
						</div>
						<div className="label-slot">
							<ShippingLabel result={lens.result} shown={done ? 8 : shown} />
						</div>
					</div>
					<div className="keys">
						<button type="button" className="key" onClick={() => setRun((value) => value + 1)} aria-label="เล่นอีกครั้ง">
							<span className="key-top">⌘</span>
							<span className="key-sub">command</span>
						</button>
						<button type="button" className="key key-v" onClick={() => setRun((value) => value + 1)} aria-label="เล่นอีกครั้ง">
							<span className="key-top">V</span>
							<span className="key-sub">วาง</span>
						</button>
						<p className="key-hint">กด ⌘V เพื่อดูอีกรอบ</p>
					</div>
				</div>
			</div>
		</section>
	);
}

function Walkthrough() {
	const lens = useMemo(() => look(SPECIMEN), []);
	return (
		<>
			<section className="sec sec-intro" id="specimen">
				<div className="wrap">
					<SectionHead eyebrow="ข้อความเดียว ตั้งแต่ต้นจนจบ" dark="ข้อความจริงไม่เรียบร้อย." light="มาดูทีละขั้นกัน." align="center">
						<p>
							นี่คือแชตแบบที่ร้านออนไลน์เจอทุกวัน มีคำทักทาย ยอดโอนที่เป็นตัวเลขหลอก ตัวย่อ ต. อ. จ. คำว่า “เมือง” ที่ไม่บอกว่าเมืองไหน
							และคำฝากของท้ายข้อความ ทุกภาพข้างล่างคำนวณจากโมเดลตัวจริงที่รันอยู่ในหน้านี้
						</p>
					</SectionHead>
					<div className="specimen card">
						<div className="card-inner">
							<Message raw={SPECIMEN} tags={null} className="message-xl" />
							<ul className="specimen-notes">
								<li>
									<b>590</b> เป็นตัวเลข แต่ไม่ใช่เบอร์ ไม่ใช่รหัส
								</li>
								<li>
									<b>คุณ</b> เป็นคำนำหน้า ส่อว่าชื่อตามมา
								</li>
								<li>
									<b>88/12</b> ทรงแบบนี้มักเป็นบ้านเลขที่
								</li>
								<li>
									<b>อ.เมือง</b> เมืองไหนก็ไม่บอก
								</li>
								<li>
									<b>ฝากร้าน…</b> ไม่ใช่ที่อยู่ แต่คนส่งต้องรู้
								</li>
							</ul>
						</div>
					</div>
				</div>
			</section>
			<CharsSection lens={lens} />
			<AnchorSection />
			<LinearChapter lens={lens} />
			<NeuralSection lens={lens} />
			<PathSection lens={lens} />
			<ResolveSection />
			<NotesSection lens={lens} />
			<ResultSection lens={lens} />
		</>
	);
}

const SMALL = [
	{
		title: `${n(DIMENSION)} ช่อง ไม่มีพจนานุกรม`,
		body: "เบาะแสทุกข้อถูก hash ลงช่องจำนวนตายตัว ไม่ต้องเก็บรายการคำ ไฟล์จึงไม่โตตามจำนวนคำที่โมเดลเคยเห็น",
		visual: "hash",
	},
	{
		title: "หนึ่งคะแนน หนึ่งไบต์",
		body: "น้ำหนักทุกตัวเป็น int8 ช่วง −127 ถึง 127 ช่องที่โหวตเบาถูกตัดเป็นศูนย์ แล้วเทรนใหม่รอบสอง ไฟล์บีบอัดเหลือไม่ถึงครึ่ง",
		visual: "int8",
	},
	{
		title: "บวกเลขล้วน",
		body: "ฝั่ง linear คือการเปิดตารางแล้วบวก ไม่มีการคูณเมทริกซ์ รันเดี่ยวๆ ได้ในราว 2 มิลลิวินาที",
		visual: "sum",
	},
	{
		title: `แผนที่ในตัว ${n(STATS.datasets.gazetteerTuples)} ชุด`,
		body: "ชื่อพื้นที่ไม่ต้องให้โมเดลจำ เพราะมีฐานข้อมูลคอยยืนยัน โมเดลแค่ต้องรู้ว่าตรงไหนคือชื่อพื้นที่",
		visual: "map",
	},
	{
		title: "ไม่มี dependency",
		body: "ต้องการแค่ atob กับ typed array รันได้ทุกที่ที่ JavaScript รันได้ เบราว์เซอร์ Node Bun หรือ edge function",
		visual: "deps",
	},
	{
		title: "ข้อความไม่ออกจากเครื่อง",
		body: "ไม่มี API ไม่มีเซิร์ฟเวอร์ ไม่มีค่าใช้จ่ายต่อข้อความ ที่อยู่และเบอร์ของลูกค้าไม่ถูกส่งไปที่ไหน",
		visual: "local",
	},
] as const;

/** A real sum from the specimen: the first clues of the ม in มะลิ, voting for NAME. */
function realSum(): { votes: number[]; total: number } {
	const lens = look(SPECIMEN);
	const at = SPECIMEN.indexOf("มะลิ");
	const name = 1;
	const votes = Array.from(lens.buckets[at]!, (bucket) => weight(bucket, name));
	return { votes: votes.filter((vote) => vote !== 0).slice(0, 4), total: lens.linear[at * TAG_COUNT + name]! };
}

function SmallVisual({ kind }: { kind: (typeof SMALL)[number]["visual"] }) {
	switch (kind) {
		case "hash":
			return (
				<div className="sv sv-hash">
					<code>“t-3:คุณ”</code>
					<span>→</span>
					<code className="strong">#{n(featureBucket("t-3:คุณ", DIMENSION))}</code>
				</div>
			);
		case "int8":
			return (
				<div className="sv sv-int8" aria-hidden="true">
					{[-96, -40, -8, 0, 0, 12, 37, 90, 127].map((value, index) => (
						<span key={index} style={{ height: `${10 + Math.abs(value) / 3}px` }} className={value < 0 ? "neg" : value > 0 ? "pos" : "zero"} />
					))}
				</div>
			);
		case "sum":
			return (
				<div className="sv sv-sum">
					<code>
						{(() => {
							const { votes, total } = realSum();
							return `${votes.map((vote) => (vote > 0 ? `+${vote}` : `−${-vote}`)).join(" ")} … = ${n(total)}`;
						})()}
					</code>
				</div>
			);
		case "map":
			return (
				<div className="sv sv-map">
					<span>ธาตุเชิงชุม</span>
					<span>เมืองสกลนคร</span>
					<span>สกลนคร</span>
					<span>47000</span>
				</div>
			);
		case "deps":
			return (
				<div className="sv sv-deps">
					<code>"dependencies": {"{}"}</code>
				</div>
			);
		case "local":
			return (
				<div className="sv sv-local">
					<span className="dot-ok" />
					<span>offline ก็ทำงาน</span>
				</div>
			);
	}
}

function Small() {
	return (
		<section className="sec" id="small">
			<div className="wrap">
				<SectionHead eyebrow="ขนาดและความเร็ว" dark="เล็กกว่ารูปถ่ายหนึ่งรูป." light="เร็วกว่ากระพริบตา." align="center">
					<p>
						ทั้งหมดที่ต้องโหลดคือโมเดล {STATS.modelGzipKB} KB ฐานข้อมูลพื้นที่ {STATS.gazetteerGzipKB} KB และโมเดลหมายเหตุ {STATS.notes.modelGzipKB} KB
						หลังบีบอัด งานแยกที่อยู่ไม่ต้องการความรู้รอบตัวแบบ LLM มันต้องการเบาะแสที่ถูกจุด กับแผนที่ที่ถูกต้อง
					</p>
				</SectionHead>
				<div className="kpis">
					<div className="kpi">
						<strong>{TOTAL_KB} KB</strong>
						<span>ทั้งหมดหลัง gzip</span>
					</div>
					<div className="kpi">
						<strong>{STATS.parseMs.median} ms</strong>
						<span>ค่ากลางต่อข้อความ · p95 {STATS.parseMs.p95} ms</span>
					</div>
					<div className="kpi">
						<strong>{TAG_COUNT}</strong>
						<span>ป้ายต่อตัวอักษร ไม่มีขั้นตัดคำ</span>
					</div>
				</div>
				<div className="grid-cards">
					{SMALL.map((item) => (
						<article key={item.title} className="card small-card">
							<div className="card-inner visual-box">
								<SmallVisual kind={item.visual} />
							</div>
							<div className="small-text">
								<h3>{item.title}</h3>
								<p>{item.body}</p>
							</div>
						</article>
					))}
				</div>
			</div>
		</section>
	);
}

const LIMITS = [
	"ข้อความทดสอบทั้งหมดเป็นข้อความสังเคราะห์ที่เขียนเลียนแบบแชตจริงแล้วรีวิว ยังไม่ได้วัดกับแชตลูกค้าจริง ผลกับข้อมูลของคุณอาจต่างออกไป",
	"ตัวเลขที่เขียนเป็นคำ เช่น “ศูนย์แปดหนึ่ง…” จากการพิมพ์ด้วยเสียง ยังอ่านเป็นเบอร์ไม่ได้ และ “99 ทับ 1” ที่เว้นวรรคอาจเหลือแค่ “99 1”",
	"ถ้ารหัสไปรษณีย์ผิดแต่บังเอิญเป็นรหัสที่มีอยู่จริง ระบบจะเชื่อรหัสมากกว่าชื่อตำบลอำเภอที่เขียนไว้",
	"ไม่ได้ตรวจว่าบ้านเลขที่หรือเบอร์โทรมีอยู่จริง ตรวจได้แค่รูปแบบ ข้อความที่มีหลายผู้รับยังมีหมายเหตุรวมก้อนเดียว",
	"ควรให้คนตรวจทานก่อนส่งของ โดยเฉพาะเมื่อมีคำเตือน ambiguous-location หรือ phone-length",
];

function Accuracy() {
	const fieldThai = new Map(FIELDS.map((field) => [field.key, field.thai]));
	const fieldTag = new Map(FIELDS.map((field) => [field.key, TAG_META.findIndex((meta) => meta.tag === field.label)]));
	return (
		<section className="sec" id="accuracy">
			<div className="wrap">
				<SectionHead eyebrow="ความแม่น" dark={`ถูกครบเจ็ดช่อง ${EXACT.toFixed(1)}%.`} light="และนี่คือเงื่อนไขของตัวเลขนี้.">
					<p>
						วัดบนชุดทดสอบปิดผนึก {n(STATS.holdout.records)} ข้อความ ใน 14 หมวด นับว่าถูกเฉพาะเมื่อทั้งเจ็ดช่องตรงทุกตัวอักษร ช่องเดียวผิดถือว่าผิดทั้งข้อความ
					</p>
				</SectionHead>
				<div className="acc-grid">
					<div className="card">
						<div className="card-inner">
							<p className="mini-head">ถูกรายช่อง</p>
							<ul className="acc-bars">
								{STATS.fields.map((row) => {
									const tag = fieldTag.get(row.field) ?? 0;
									return (
										<li key={row.field}>
											<span>{fieldThai.get(row.field)}</span>
											<span className="acc-track">
												<span style={{ width: `${((row.accuracy - 0.9) / 0.1) * 100}%`, background: TAG_META[tag]!.color }} />
											</span>
											<b>{(row.accuracy * 100).toFixed(1)}%</b>
										</li>
									);
								})}
							</ul>
							<p className="caption small">แกนเริ่มที่ 90% เพื่อให้เห็นความต่าง</p>
						</div>
					</div>
					<div className="card">
						<div className="card-inner">
							<p className="mini-head">ข้อควรรู้</p>
							<ul className="caveats">
								{STATS.caveats.map((caveat) => (
									<li key={caveat}>{caveat}</li>
								))}
							</ul>
						</div>
					</div>
				</div>
				<div className="card gap-top">
					<div className="card-inner">
						<p className="mini-head">สิ่งที่ยังทำได้ไม่ดี</p>
						<ul className="caveats">
							{LIMITS.map((limit) => (
								<li key={limit}>{limit}</li>
							))}
						</ul>
					</div>
				</div>
			</div>
		</section>
	);
}

function Try() {
	const [text, setText] = useState(EXAMPLES[2]!.text);
	const [submitted, setSubmitted] = useState(text);
	const lens = useMemo(() => look(submitted), [submitted]);
	const ms = useMemo(() => {
		const times: number[] = [];
		for (let round = 0; round < 5; round += 1) {
			const started = performance.now();
			parser.parse(submitted);
			times.push(performance.now() - started);
		}
		return times.sort((left, right) => left - right)[2]!;
	}, [submitted]);
	return (
		<section className="sec" id="try">
			<div className="wrap">
				<SectionHead eyebrow="ลองเอง" dark="แปะของคุณเอง." light="ทุกอย่างรันในหน้านี้." align="center" />
				<div className="presets center">
					{EXAMPLES.slice(0, 6).map((example) => (
						<button
							key={example.id}
							type="button"
							className={`chip ${submitted === example.text ? "is-on" : ""}`}
							onClick={() => {
								setText(example.text);
								setSubmitted(example.text);
							}}
						>
							{example.label}
						</button>
					))}
				</div>
				<div className="try-grid">
					<div className="card">
						<div className="card-inner">
							<label className="mini-head" htmlFor="try-input">
								ข้อความจากแชต
							</label>
							<textarea
								id="try-input"
								className="try-input"
								value={text}
								rows={7}
								onChange={(event) => setText(event.target.value)}
								onKeyDown={(event) => {
									if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) setSubmitted(text);
								}}
							/>
							<div className="try-actions">
								<button type="button" className="btn btn-dark" onClick={() => setSubmitted(text)}>
									แยกจ่าหน้า
								</button>
								<span className="muted small">หรือกด ⌘ + Enter</span>
							</div>
							<p className="mini-head gap-top">ป้ายของแต่ละตัว</p>
							<Message raw={lens.raw} tags={lens.final} className="message-sm" />
						</div>
					</div>
					<div className="try-out">
						<ShippingLabel result={lens.result} />
						<p className="muted small center">
							parse ใช้เวลา {ms.toFixed(1)} ms ในเบราว์เซอร์นี้ (ค่ากลางของ 5 รอบ){" "}
							{lens.result.warnings.length > 0 && <>· คำเตือน: {lens.result.warnings.join(", ")}</>}
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}

const SNIPPET = `import { createTaggerParser, expandGazetteer } from "jaana";
import gazetteer from "jaana/gazetteer";
import model from "jaana/tagger-model";
import notes from "jaana/notes-model";

const parser = createTaggerParser(model, expandGazetteer(gazetteer), { notes });

const { fields, notes: note, warnings } = parser.parse(chatMessage);
// fields.name, .phone, .address, .subdistrict, .district, .province, .zipcode`;

const MANAGERS = [
	{ value: "npm", label: "npm", command: "npm install jaana" },
	{ value: "bun", label: "bun", command: "bun add jaana" },
	{ value: "pnpm", label: "pnpm", command: "pnpm add jaana" },
	{ value: "yarn", label: "yarn", command: "yarn add jaana" },
] as const;
type Manager = (typeof MANAGERS)[number]["value"];
const MANAGER_KEY = "jaana:package-manager";

function storedManager(): Manager {
	try {
		const value = localStorage.getItem(MANAGER_KEY);
		if (MANAGERS.some((manager) => manager.value === value)) return value as Manager;
	} catch {
		// Storage can be blocked; npm is the default.
	}
	return "npm";
}

function Install() {
	const [manager, setManager] = useState<Manager>(storedManager);
	const [copied, setCopied] = useState(false);
	const command = MANAGERS.find((entry) => entry.value === manager)!.command;

	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1600);
		return () => clearTimeout(timer);
	}, [copied]);

	function choose(value: Manager) {
		setManager(value);
		setCopied(false);
		try {
			localStorage.setItem(MANAGER_KEY, value);
		} catch {
			// Not remembering is fine.
		}
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(command);
			setCopied(true);
		} catch {
			// Clipboard refused: select the text so the shortcut still works.
			const range = document.createRange();
			const node = document.getElementById("install-command");
			if (!node) return;
			range.selectNodeContents(node);
			getSelection()?.removeAllRanges();
			getSelection()?.addRange(range);
		}
	}

	return (
		<div className="install">
			<div className="install-bar">
				<div className="install-switch" role="radiogroup" aria-label="ตัวจัดการแพ็กเกจ">
					{MANAGERS.map((entry) => (
						<button
							key={entry.value}
							type="button"
							role="radio"
							aria-checked={entry.value === manager}
							className="install-option"
							onClick={() => choose(entry.value)}
						>
							{entry.label}
						</button>
					))}
				</div>
			</div>
			<div className="install-line">
				<span className="install-prompt" aria-hidden="true">
					$
				</span>
				<code id="install-command" key={command} className="install-command">
					{command}
				</code>
				<button type="button" className={`install-copy ${copied ? "is-done" : ""}`} onClick={copy} aria-label="คัดลอกคำสั่ง">
					{copied ? (
						<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
							<path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
						</svg>
					) : (
						<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
							<rect x="5" y="5" width="8.5" height="8.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
							<path d="M10.5 3.2V3a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
						</svg>
					)}
					<span>{copied ? "คัดลอกแล้ว" : "คัดลอก"}</span>
				</button>
			</div>
		</div>
	);
}

function Code() {
	return (
		<section className="sec">
			<div className="wrap code-wrap">
				<SectionHead eyebrow="ใช้งาน" dark="สามบรรทัด." light="ไม่ต้องตั้งเซิร์ฟเวอร์.">
					<p>
						สร้าง parser ครั้งเดียวตอนเปิดแอป แล้วเรียก <code>parse</code> กับทุกข้อความ ได้เจ็ดช่อง คำฝาก ช่องที่เติมให้ และคำเตือนเมื่อควรให้คนตรวจ
					</p>
				</SectionHead>
				<pre className="code-block">{SNIPPET}</pre>
			</div>
		</section>
	);
}

function Closing() {
	return (
		<section className="closing">
			<div className="stage-mist" aria-hidden="true" />
			<div className="wrap closing-inner">
				<h2 className="display display-xl">
					<span>แปะแชต.</span>
					<span className="display-soft">ได้จ่าหน้า.</span>
				</h2>
				<p className="hero-lede">โมเดลจิ๋วสองตัว แผนที่หนึ่งชุด และการบวกเลข ไม่ต้องมี LLM</p>
				<Install />
				<p className="license-line">
					<span className="license-badge">MIT</span>
					โอเพนซอร์ส ใช้ฟรี ดัดแปลงได้ ใช้ในงานเชิงพาณิชย์ได้
				</p>
				<div className="hero-cta">
					{REPO_URL && (
						<a className="btn btn-dark" href={REPO_URL}>
							<GithubIcon />
							ดูบน GitHub
						</a>
					)}
					<a className="btn btn-ghost" href="#try">
						ลองเอง
					</a>
				</div>
			</div>
		</section>
	);
}

export function Landing() {
	return (
		<>
			<Nav />
			<main>
				<Hero />
				<Walkthrough />
				<Small />
				<Accuracy />
				<Try />
				<Code />
				<Closing />
			</main>
			<footer className="footer">
				<div className="wrap footer-inner">
					<span>Jaana</span>
					<span className="footer-links">
						<a href="demo.html">เดโมแบบเดิม</a>
						<a href="explainer.html">คำอธิบายเชิงเทคนิค</a>
					</span>
					<span className="muted">ข้อมูลทดสอบวัดเมื่อ {STATS.measuredOn} · ตัวเลขทุกตัวในหน้านี้คำนวณจากโมเดลที่ส่งจริง</span>
				</div>
			</footer>
		</>
	);
}

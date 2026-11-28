import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { TaggedAddress } from "../tagger/parser";
import { FIELDS } from "../site/fields";
import { clusters, LABEL_TAG, TAG_META } from "./lens";

export function tagStyle(tag: number, strong = false): CSSProperties {
	const color = TAG_META[tag]?.color ?? "var(--t-other)";
	if (tag === 0) return {};
	return {
		color: `color-mix(in oklab, ${color} 82%, var(--ink))`,
		background: `color-mix(in oklab, ${color} ${strong ? 26 : 15}%, transparent)`,
	};
}

export interface MessageProps {
	readonly raw: string;
	/** Tag per UTF-16 unit; a cluster takes the tag of its first unit. */
	readonly tags?: Uint8Array | null;
	/** Only units below this index show their tag. */
	readonly reveal?: number;
	readonly cursor?: number | null;
	readonly onPick?: (index: number) => void;
	/** Extra class per cluster, by its first unit. */
	readonly mark?: (start: number, end: number) => string | undefined;
	readonly className?: string;
}

export function Message({ raw, tags, reveal = Infinity, cursor = null, onPick, mark, className }: MessageProps) {
	const parts: ReactNode[] = [];
	for (const cluster of clusters(raw)) {
		if (cluster.text === "\n") {
			parts.push(<br key={cluster.start} />);
			continue;
		}
		const tag = tags && cluster.start < reveal ? tags[cluster.start]! : 0;
		const active = cursor !== null && cursor >= cluster.start && cursor < cluster.end;
		const extra = mark?.(cluster.start, cluster.end);
		parts.push(
			<span
				key={cluster.start}
				className={["ch", active ? "is-cursor" : "", extra ?? "", onPick ? "is-pickable" : ""].join(" ").trim()}
				style={tagStyle(tag)}
				onClick={onPick ? () => onPick(cluster.start) : undefined}
			>
				{cluster.text}
			</span>,
		);
	}
	return <div className={`message ${className ?? ""}`}>{parts}</div>;
}

export function TagChip({ tag, children }: { tag: number; children?: ReactNode }) {
	const meta = TAG_META[tag]!;
	return (
		<span className="tag-chip" style={{ "--c": meta.color } as CSSProperties}>
			<i aria-hidden="true" />
			{children ?? meta.thai}
		</span>
	);
}

export function Legend({ tags }: { tags: readonly number[] }) {
	return (
		<div className="legend">
			{tags.map((tag) => (
				<TagChip key={tag} tag={tag} />
			))}
		</div>
	);
}

export function Tabs<T extends string>({
	value,
	options,
	onChange,
	label,
}: {
	value: T;
	options: readonly { value: T; label: string }[];
	onChange: (value: T) => void;
	label: string;
}) {
	return (
		<div className="tabs" role="tablist" aria-label={label}>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					role="tab"
					aria-selected={option.value === value}
					className="tab"
					onClick={() => onChange(option.value)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

export function ShippingLabel({ result, shown = 7, notes = true }: { result: TaggedAddress; shown?: number; notes?: boolean }) {
	const inferred = new Set<string>(result.inferred);
	return (
		<div className="label-card">
			<div className="label-head">
				<span>ผู้รับ</span>
				<span className="barcode" aria-hidden="true" />
			</div>
			<dl className="label-fields">
				{FIELDS.map((field, index) => {
					const value = result.fields[field.key];
					const tag = LABEL_TAG[field.label]!;
					return (
						<div key={field.key} className={`label-row ${index < shown ? "is-in" : ""}`}>
							<dt>
								<i style={{ background: TAG_META[tag]!.color }} aria-hidden="true" />
								{field.thai}
							</dt>
							<dd>
								{value ?? <span className="muted">ไม่มี</span>}
								{inferred.has(field.key) && <span className="pill-mini">เติมให้</span>}
							</dd>
						</div>
					);
				})}
				{notes && (
					<div className={`label-row note-row ${shown >= 7 ? "is-in" : ""}`}>
						<dt>
							<i className="note-dot" aria-hidden="true" />
							ฝากถึงคนส่ง
						</dt>
						<dd>{result.notes ?? <span className="muted">ไม่มี</span>}</dd>
					</div>
				)}
			</dl>
		</div>
	);
}

export function SectionHead({
	index,
	eyebrow,
	dark,
	light,
	children,
	align = "left",
}: {
	index?: string;
	eyebrow?: string;
	dark: string;
	light: string;
	children?: ReactNode;
	align?: "left" | "center";
}) {
	return (
		<header className={`sec-head is-${align}`}>
			{(index || eyebrow) && (
				<p className="eyebrow">
					{index && <span className="eyebrow-index">{index}</span>}
					{eyebrow}
				</p>
			)}
			<h2 className="display">
				<span>{dark}</span>
				<span className="display-soft">{light}</span>
			</h2>
			{children && <div className="sec-lede">{children}</div>}
		</header>
	);
}

/** True once the element has scrolled into view; stays true. */
export function useSeen<T extends Element>(): [React.RefObject<T | null>, boolean] {
	const ref = useRef<T>(null);
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element || seen) return;
		if (typeof IntersectionObserver === "undefined") {
			setSeen(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setSeen(true);
					observer.disconnect();
				}
			},
			{ threshold: 0.2 },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [seen]);
	return [ref, seen];
}

export function prefersReducedMotion(): boolean {
	return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

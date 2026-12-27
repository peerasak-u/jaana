import { resolve } from "node:path";

// The negative batch is cumulative. Keep each experiment's artifacts separate.
export const negatives = process.env.CONTRAST_NEGATIVES === "1";
export const expanded = negatives || process.env.CONTRAST_PLUS_400 === "1";
const suffix = negatives ? "-negatives" : expanded ? "-plus400" : "";
export const out = resolve(`.bench-results/contrast${suffix}`);
if (import.meta.main) console.log(out);

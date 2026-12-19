/**
 * npm run judge:import -- <labels.json>
 * Turns the labelling page's saved labels (one {id, data} object per line, or a JSON array) into
 * datasets/judge-labels.yaml. Labels missing a verdict are skipped (REQ-JV-001).
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { LabelsFileSchema, type Label } from "../src/lib/judge/agreement.ts";
import { DATASETS_DIR } from "./load.ts";

const RowSchema = z.object({
  id: z.string(),
  data: z.object({ complete: z.boolean().nullable(), grounded: z.boolean().nullable(), note: z.string().optional(), h: z.string() }).loose(),
});

const file = z.string().min(1, "Usage: npm run judge:import -- <labels.json>").parse(process.argv[2]);
const raw = (await readFile(file, "utf8")).trim();
const rows = z.array(RowSchema).parse(raw.startsWith("[") ? JSON.parse(raw) : raw.split("\n").filter(Boolean).map((l) => JSON.parse(l)));

const items: Label[] = rows
  .filter((r) => r.data.complete !== null && r.data.grounded !== null)
  .map((r) => ({
    id: r.id,
    answerHash: r.data.h,
    complete: r.data.complete === true,
    grounded: r.data.grounded === true,
    ...(r.data.note?.trim() ? { note: r.data.note.trim() } : {}),
  }))
  .sort((a, b) => a.id.localeCompare(b.id));

const target = join(DATASETS_DIR, "judge-labels.yaml");
const current = LabelsFileSchema.parse(parse(await readFile(target, "utf8")));
await writeFile(target, stringify(LabelsFileSchema.parse({ ...current, items }), { lineWidth: 100 }));
console.log(`Wrote ${items.length} labels (${rows.length - items.length} incomplete skipped).`);

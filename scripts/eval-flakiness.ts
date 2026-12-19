/**
 * npm run eval:flakiness -- <report.json> <report.json> ...   (REQ-REG-004)
 * Reads repeated reports of one suite and lists the evals that both passed and failed.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { flakiness, itemsFromReport, SUITES, type Suite } from "../src/lib/reports/junit.ts";
import { ROOT } from "./load.ts";

const files = process.argv.slice(2);
if (files.length < 2) throw new Error("Usage: npm run eval:flakiness -- <report.json> <report.json> ... (two or more runs of one suite)");
const suiteOf = (file: string): Suite => {
  const suite = SUITES.find((s) => basename(file).startsWith(s));
  if (!suite) throw new Error(`${file}: name it after its suite (${SUITES.join(", ")}), for example agent-1.json`);
  return suite;
};
const suites = new Set(files.map(suiteOf));
if (suites.size !== 1) throw new Error("All reports must be from the same suite");
const suite = suiteOf(files[0] ?? "");
const runs = await Promise.all(files.map(async (f) => itemsFromReport(suite, JSON.parse(await readFile(f, "utf8")))));
const result = flakiness(runs);
await mkdir(join(ROOT, "reports"), { recursive: true });
await writeFile(join(ROOT, "reports", "flakiness.json"), `${JSON.stringify({ suite, ...result }, null, 2)}\n`);
console.log(`Flakiness of ${suite} over ${result.runs} runs: ${result.flaky.length} of ${result.items.length} items flaky (${result.flakyShare})`);
for (const item of result.items) console.log(`  ${item.id}: passed ${item.passed} of ${item.runs}${result.flaky.includes(item.id) ? "  FLAKY" : ""}`);

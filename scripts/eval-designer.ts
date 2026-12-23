/**
 * npm run eval:designer [-- --check | --update]   (REQ-TD)
 * Runs spec-to-test-cases' test designer on each item of datasets/test-design.yaml and grades the
 * cases. Replays cache/llm/ unless EVAL_MODE=live. EVAL_ONLY=TD-001,TD-004 runs a subset.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { checkTestDesign } from "../src/lib/datasets/validate.ts";
import { checkCases, parseDesignerReply } from "../src/lib/designer/cases.ts";
import { buildCoveragePrompt, COVERAGE_SYSTEM_PROMPT, COVERAGE_VERSION, parseCoverage, type CoverageResult } from "../src/lib/designer/coverage.ts";
import { checkDesignerBaseline, DesignSummarySchema, gradeDesignItem, summarizeDesigner, type DesignResult } from "../src/lib/designer/grade.ts";
import { buildDesignerPrompt, buildDesignerSystemPrompt } from "../src/lib/designer/prompt.ts";
import type { TestDesignItem } from "../src/lib/datasets/schema.ts";
import { resolveMode } from "../src/lib/llm/claude-cli.ts";
import { complete } from "./claude.ts";
import { DATASETS_DIR, loadDesignedCases, loadRequirements, readSourceFiles, ROOT } from "./load.ts";

const mode = z.enum(["report", "--check", "--update"]).parse(process.argv[2] ?? "report");
const evalMode = resolveMode(process.env);
const DESIGNER_MODEL = process.env["DESIGNER_MODEL"] ?? "sonnet";
const COVERAGE_MODEL = process.env["COVERAGE_MODEL"] ?? "sonnet";
const CONCURRENCY = Number(process.env["EVAL_CONCURRENCY"] ?? "3");
const BASELINE = join(ROOT, "baselines", "designer.json");

const requirements = await loadRequirements();
const { items, problems } = checkTestDesign(
  parse(await readFile(join(DATASETS_DIR, "test-design.yaml"), "utf8")),
  requirements,
  await loadDesignedCases(),
);
if (problems.length > 0) throw new Error("The dataset has problems; run npm run validate");
const only = process.env["EVAL_ONLY"]?.split(",").map((s) => s.trim());
const selected = only ? items.filter((i) => only.includes(i.id)) : items;

const specs = await readSourceFiles("radar-specs");
const systemPrompt = buildDesignerSystemPrompt(await readSourceFiles("designer-prompt"));
const texts = new Map(requirements.map((r) => [r.id, r.text]));

/** Live designer calls that failed (REQ-TD-007). */
const runErrors: string[] = [];

async function runItem(item: TestDesignItem): Promise<DesignResult> {
  const requirement = requirements.find((r) => r.id === item.requirement);
  if (!requirement) throw new Error(`${item.id}: ${item.requirement} is not in the specs`);
  const base = { id: item.id, requirement: item.requirement, referenceCases: item.referenceCases.length, behaviours: item.mustCover.length };
  const prompt = buildDesignerPrompt({
    requirementId: item.requirement,
    specFile: requirement.file,
    specText: specs.get(requirement.file) ?? "",
    overviewText: specs.get("00-overview.md") ?? "",
  });
  let reply: string;
  try {
    reply = (await complete(DESIGNER_MODEL, systemPrompt, prompt)).text;
  } catch (error: unknown) {
    if (evalMode === "replay") throw error;
    const message = `the designer call failed: ${error instanceof Error ? error.message : String(error)}`;
    runErrors.push(`${item.id}: ${message}`);
    return gradeDesignItem({ ...base, parseError: message });
  }
  const parsed = parseDesignerReply(reply);
  if (!parsed.ok) return gradeDesignItem({ ...base, parseError: parsed.message });

  const checks = checkCases(parsed.cases, item.requirement, texts);
  const traced = [item.requirement, ...new Set(parsed.cases.flatMap((c) => c.traces.map((t) => t.requirement)))];
  const shown = [...new Set(traced)].flatMap((id) => (texts.has(id) ? [{ id, text: texts.get(id) ?? "" }] : []));
  const judgePrompt = buildCoveragePrompt({ requirements: shown, behaviours: item.mustCover.map((m) => m.behaviour), cases: parsed.cases });
  let coverage: CoverageResult;
  try {
    const verdict = await complete(COVERAGE_MODEL, COVERAGE_SYSTEM_PROMPT, judgePrompt);
    coverage = parseCoverage(verdict.text, item.mustCover.length, parsed.cases.map((c) => c.id));
  } catch (error: unknown) {
    if (evalMode === "replay") throw error;
    coverage = { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  return gradeDesignItem({ ...base, cases: parsed.cases, checks, coverage });
}

const results: DesignResult[] = new Array<DesignResult>(selected.length);
let next = 0;
await Promise.all(
  Array.from({ length: Math.max(1, CONCURRENCY) }, async () => {
    while (next < selected.length) {
      const index = next++;
      const item = selected[index];
      if (item) results[index] = await runItem(item);
    }
  }),
);

const summary = summarizeDesigner(results);
await mkdir(join(ROOT, "reports"), { recursive: true });
await writeFile(
  join(ROOT, "reports", "designer.json"),
  `${JSON.stringify({ designerModel: DESIGNER_MODEL, coverageModel: COVERAGE_MODEL, coverageVersion: COVERAGE_VERSION, summary, results }, null, 2)}\n`,
);

console.log(`Test designer (${DESIGNER_MODEL}) on ${summary.items} requirements, coverage judge ${COVERAGE_VERSION} (${COVERAGE_MODEL}), ${evalMode}:`);
console.log(`  ${JSON.stringify(summary)}`);
for (const r of results) {
  const line = `${r.pass ? "pass" : "FAIL"} ${r.id} ${r.requirement}: ${r.cases} cases (reference ${r.referenceCases}), ${r.flagged} flagged, covers ${r.covered}/${r.behaviours}`;
  console.log(`  ${line}${r.failures.length > 0 ? `\n      ${r.failures.join("\n      ")}` : ""}`);
}

for (const e of runErrors) console.log(`RUN ERROR: ${e}`);
if (mode !== "report" && runErrors.length > 0) process.exitCode = 1;

if (mode === "--update") {
  if (runErrors.length > 0) throw new Error(`Not moving the baseline: ${runErrors.length} designer calls failed (REQ-TD-007)`);
  if (only) throw new Error("Don't move the baseline from a subset (EVAL_ONLY is set)");
  await writeFile(BASELINE, `${JSON.stringify(summary, null, 2)}\n`);
  console.log("Baseline updated.");
} else if (mode === "--check") {
  const stored = await readFile(BASELINE, "utf8").catch(() => null);
  if (stored === null) {
    console.log("No baselines/designer.json yet: record one with the eval-baseline label (or EVAL_MODE=live npm run eval:designer -- --update).");
    process.exitCode = 1;
  } else {
    const { failures, warnings } = checkDesignerBaseline(summary, DesignSummarySchema.parse(JSON.parse(stored)));
    for (const w of warnings) console.log(`WARNING: ${w}`);
    for (const f of failures) console.log(`REGRESSION: ${f}`);
    if (failures.length > 0) process.exitCode = 1;
    else console.log("No regression against baselines/designer.json.");
  }
}

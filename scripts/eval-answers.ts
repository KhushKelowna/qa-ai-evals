/**
 * npm run eval:answers [-- --check | --update]   (REQ-ANS)
 * Runs the Promptfoo suite, then summarizes the graded answers. Replays cache/llm/ unless EVAL_MODE=live.
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { resolveMode } from "../src/lib/llm/claude-cli.ts";
import { AnswerSummarySchema, CaseResultSchema, checkAnswerBaseline, summarizeAnswers, type CaseResult } from "../src/lib/metrics/answers.ts";
import { ROOT } from "./load.ts";

const mode = z.enum(["report", "--check", "--update"]).parse(process.argv[2] ?? "report");
const evalMode = resolveMode(process.env);
const OUTPUT = join(ROOT, "reports", "promptfoo-answers.json");
const BASELINE = join(ROOT, "baselines", "answers.json");

await mkdir(join(ROOT, "reports"), { recursive: true });
const code = await new Promise<number | null>((resolve, reject) => {
  const child = spawn(
    join(ROOT, "node_modules", ".bin", "promptfoo"),
    ["eval", "-c", "evals/spec-questions.yaml", "-o", OUTPUT, "--no-cache", "--no-progress-bar", "--no-table", "-j", process.env["EVAL_CONCURRENCY"] ?? "2"],
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, PROMPTFOO_DISABLE_TELEMETRY: "1", PROMPTFOO_DISABLE_UPDATE: "1" } },
  );
  child.on("error", reject);
  child.on("close", resolve);
});
console.log(`Promptfoo exited with ${code} (it exits non-zero when any case fails; the summary below decides).`);

// Only the fields this script reads; the rest of Promptfoo's output is its own business.
const OutputSchema = z.object({
  results: z.object({
    results: z.array(
      z.object({
        vars: z.object({ id: z.string() }).loose(),
        error: z.string().nullish(),
        gradingResult: z
          .object({ componentResults: z.array(z.object({ metadata: z.object({ caseResult: z.unknown() }).loose().optional() }).loose()).nullish() })
          .loose()
          .nullish(),
      }).loose(),
    ),
  }).loose(),
}).loose();

const output = OutputSchema.parse(JSON.parse(await readFile(OUTPUT, "utf8")));
const cases: CaseResult[] = [];
const errors: string[] = [];
for (const row of output.results.results) {
  const graded = row.gradingResult?.componentResults?.[0]?.metadata?.caseResult;
  if (graded === undefined) errors.push(`${row.vars.id}: ${row.error ?? "no graded result"}`);
  else cases.push(CaseResultSchema.parse(graded));
}

const report = summarizeAnswers(cases);
await writeFile(join(ROOT, "reports", "answers.json"), `${JSON.stringify({ evalMode, ...report, errors }, null, 2)}\n`);

console.log(`\nAnswers (${evalMode}): ${JSON.stringify(report.overall)}`);
for (const [tag, s] of Object.entries(report.byTag)) {
  console.log(`  ${tag.padEnd(12)} n=${String(s.cases).padStart(2)}  pass ${s.passRate}  complete ${s.completeRate}  grounded ${s.groundedRate}`);
}
for (const f of report.failed) console.log(`  FAIL ${f.id}: ${f.failures.join("; ")}`);
for (const e of errors) console.log(`  ERROR ${e}`);

if (errors.length > 0) {
  console.log(`${errors.length} case(s) could not run.`);
  process.exitCode = 1;
} else if (mode === "--update") {
  await writeFile(BASELINE, `${JSON.stringify(report.overall, null, 2)}\n`);
  console.log("Baseline updated.");
} else if (mode === "--check") {
  const baseline = await readFile(BASELINE, "utf8").catch(() => null);
  if (baseline === null) {
    console.log("No baselines/answers.json yet. Label the PR eval-baseline to record one.");
    process.exit(1);
  }
  const problems = checkAnswerBaseline(report.overall, AnswerSummarySchema.parse(JSON.parse(baseline)));
  for (const p of problems) console.log(`REGRESSION: ${p}`);
  if (problems.length > 0) process.exitCode = 1;
  else console.log("No regression against baselines/answers.json.");
}

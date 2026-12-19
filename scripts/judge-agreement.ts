/**
 * npm run judge:agreement [-- --check | --update]   (REQ-JV)
 * Compares the human labels with the judge's recorded verdicts. No model calls.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { buildAgreementReport, isTrusted, LabelsFileSchema, MIN_KAPPA, MIN_LABELS, type Agreement } from "../src/lib/judge/agreement.ts";
import { JUDGE_VERSION } from "../src/lib/judge/judge.ts";
import { loadJudgedCases } from "./judge-cases.ts";
import { DATASETS_DIR, ROOT } from "./load.ts";

const mode = z.enum(["report", "--check", "--update"]).parse(process.argv[2] ?? "report");
const STORED = join(ROOT, "baselines", "judge-agreement.json");

const labels = LabelsFileSchema.parse(parse(await readFile(join(DATASETS_DIR, "judge-labels.yaml"), "utf8")));
const judged = await loadJudgedCases();
const report = buildAgreementReport(labels.items, judged);

const stored = {
  judgeVersion: JUDGE_VERSION,
  judgedAnswers: judged.length,
  passN: report.pass.n,
  passKappa: report.pass.kappa,
  complete: report.complete,
  grounded: report.grounded,
  pass: report.pass,
  stale: report.stale,
  unmatched: report.unmatched,
};
const trusted = isTrusted(stored, JUDGE_VERSION);

const line = (name: string, a: Agreement) =>
  `  ${name.padEnd(9)} n=${a.n}  accuracy ${a.accuracy ?? "-"}  kappa ${a.kappa ?? "-"}  false pass ${a.falsePassRate ?? "-"}  false fail ${a.falseFailRate ?? "-"}  ` +
  `(both pass ${a.matrix.bothPass}, judge pass/human fail ${a.matrix.judgePassHumanFail}, judge fail/human pass ${a.matrix.judgeFailHumanPass}, both fail ${a.matrix.bothFail})`;

console.log(`Judge ${JUDGE_VERSION}: ${report.pass.n} of ${judged.length} judged answers labelled by the ${labels.labeller}.`);
console.log(line("complete", report.complete));
console.log(line("grounded", report.grounded));
console.log(line("pass", report.pass));
for (const d of report.disagreements) {
  console.log(`  ${d.id} ${d.criterion}: judge ${d.judge ? "pass" : "fail"} ("${d.judgeReason}"), human ${d.human ? "pass" : "fail"}${d.note ? ` ("${d.note}")` : ""}`);
}
if (report.stale.length > 0) console.log(`  Stale labels (answer changed): ${report.stale.join(", ")}`);
if (report.unmatched.length > 0) console.log(`  Labels with no judged answer: ${report.unmatched.join(", ")}`);
console.log(
  trusted
    ? `Trusted: at least ${MIN_LABELS} labels and pass kappa ${report.pass.kappa} >= ${MIN_KAPPA}.`
    : `Not trusted: needs at least ${MIN_LABELS} labels and pass kappa >= ${MIN_KAPPA}. Judge-based rates only warn.`,
);

const text = `${JSON.stringify({ ...stored, trusted }, null, 2)}\n`;
if (mode === "--update") {
  await writeFile(STORED, text);
  console.log("Wrote baselines/judge-agreement.json.");
} else if (mode === "--check") {
  const current = await readFile(STORED, "utf8").catch(() => "");
  if (current !== text) {
    console.log("baselines/judge-agreement.json is out of date: run npm run judge:agreement -- --update and commit it.");
    process.exitCode = 1;
  } else console.log("baselines/judge-agreement.json is up to date.");
}

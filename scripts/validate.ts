/** Checks every dataset against its schema and the pinned sources (REQ-VAL-001, REQ-VAL-002). */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import {
  checkSpecQuestions,
  checkTestDesign,
  summarizeSpecQuestions,
  summarizeTestDesign,
} from "../src/lib/datasets/validate.ts";
import { DATASETS_DIR, loadDesignedCases, loadRequirements } from "./load.ts";

async function readYaml(file: string): Promise<unknown> {
  return parse(await readFile(join(DATASETS_DIR, file), "utf8"));
}

async function main(): Promise<void> {
  const requirements = await loadRequirements();
  const cases = await loadDesignedCases();
  const lines: string[] = [];

  const questionsFile = "spec-questions.yaml";
  const questions = checkSpecQuestions(await readYaml(questionsFile), requirements);
  const questionSummary = summarizeSpecQuestions(questions.items, requirements);
  lines.push(...questions.problems.map((p) => `datasets/${questionsFile}: ${p.itemId}: ${p.message}`));
  lines.push(...questionSummary.problems.map((p) => `datasets/${questionsFile}: -: ${p}`));

  const designFile = "test-design.yaml";
  const design = checkTestDesign(await readYaml(designFile), requirements, cases);
  const designSummary = summarizeTestDesign(design.items, cases);
  lines.push(...design.problems.map((p) => `datasets/${designFile}: ${p.itemId}: ${p.message}`));

  for (const line of lines) console.log(line);
  const statuses = Object.entries(designSummary.byStatus)
    .map(([status, count]) => `${count} ${status}`)
    .join(", ");
  console.log(
    [
      `spec-questions: ${questionSummary.items} (${questionSummary.answerable} answerable, ${questionSummary.unanswerable} unanswerable), areas ${questionSummary.areasCovered.join(", ")}`,
      `test-design: ${designSummary.items} requirements, ${designSummary.referenceCases} reference cases (${statuses})`,
      `${lines.length} problem${lines.length === 1 ? "" : "s"}`,
    ].join("\n"),
  );
  process.exitCode = lines.length > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

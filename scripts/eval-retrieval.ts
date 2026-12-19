/**
 * npm run eval:retrieval [-- --check | --update]   (REQ-MET-006)
 * Scores the retriever on the spec questions. No model, no cost.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { checkSpecQuestions } from "../src/lib/datasets/validate.ts";
import { compareToBaseline } from "../src/lib/metrics/baseline.ts";
import { retrievalReport } from "../src/lib/metrics/retrieval.ts";
import { search } from "../src/lib/rag/bm25.ts";
import { DATASETS_DIR, loadRequirements, ROOT } from "./load.ts";
import { loadIndex } from "./rag.ts";

const mode = z.enum(["report", "--check", "--update"]).parse(process.argv[2] ?? "report");
const BASELINE = join(ROOT, "baselines", "retrieval.json");
const BaselineSchema = z.record(z.string(), z.number());

const { items, problems } = checkSpecQuestions(
  parse(await readFile(join(DATASETS_DIR, "spec-questions.yaml"), "utf8")),
  await loadRequirements(),
);
if (problems.length > 0) throw new Error("The dataset has problems; run npm run validate");

const index = await loadIndex();
const rows = items.flatMap((item) =>
  item.kind === "answerable"
    ? [{ id: item.id, tags: item.tags, expected: item.requirements, retrieved: search(index, item.question).map((r) => r.id) }]
    : [],
);
const report = retrievalReport(rows);

// How confident the retriever is on questions the specs can't answer, for the abstention work in milestone 3.
const topScore = (q: string) => search(index, q, 1)[0]?.score ?? 0;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round((sorted[Math.floor(sorted.length / 2)] ?? 0) * 100) / 100;
};
const topScores = {
  answerableMedian: median(items.filter((i) => i.kind === "answerable").map((i) => topScore(i.question))),
  unanswerableMedian: median(items.filter((i) => i.kind === "unanswerable").map((i) => topScore(i.question))),
};

await mkdir(join(ROOT, "reports"), { recursive: true });
await writeFile(join(ROOT, "reports", "retrieval.json"), `${JSON.stringify({ ...report, topScores }, null, 2)}\n`);

const { questions, ...metrics } = report.overall;
console.log(`Retrieval on ${questions} answerable questions: ${JSON.stringify(metrics)}`);
for (const [tag, s] of Object.entries(report.byTag)) {
  console.log(`  ${tag.padEnd(12)} n=${String(s.questions).padStart(2)}  hit@1 ${s.hitAt1}  hit@5 ${s.hitAt5}  recall@5 ${s.recallAt5}  mrr ${s.mrr}`);
}
for (const miss of report.misses) console.log(`  miss ${miss.id}: expected ${miss.expected.join(", ")}, got ${miss.retrieved.join(", ") || "nothing"}`);
console.log(`Top BM25 score, median: answerable ${topScores.answerableMedian}, unanswerable ${topScores.unanswerableMedian}`);

if (mode === "--update") {
  await writeFile(BASELINE, `${JSON.stringify(metrics, null, 2)}\n`);
  console.log("Baseline updated.");
} else if (mode === "--check") {
  const drops = compareToBaseline(metrics, BaselineSchema.parse(JSON.parse(await readFile(BASELINE, "utf8"))));
  for (const drop of drops) console.log(`REGRESSION: ${drop}`);
  if (drops.length > 0) process.exitCode = 1;
  else console.log("No regression against baselines/retrieval.json.");
}

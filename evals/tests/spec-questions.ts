/** Turns datasets/spec-questions.yaml into Promptfoo tests, with retrieval done up front (REQ-ANS-001). */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { checkSpecQuestions } from "../../src/lib/datasets/validate.ts";
import { search } from "../../src/lib/rag/bm25.ts";
import { DATASETS_DIR, loadRequirements } from "../../scripts/load.ts";
import { loadIndex } from "../../scripts/rag.ts";

export default async function specQuestionTests(): Promise<unknown[]> {
  const { items, problems } = checkSpecQuestions(
    parse(await readFile(join(DATASETS_DIR, "spec-questions.yaml"), "utf8")),
    await loadRequirements(),
  );
  if (problems.length > 0) throw new Error("datasets/spec-questions.yaml has problems; run npm run validate");
  const only = process.env["EVAL_ONLY"]?.split(",").map((s) => s.trim());
  const index = await loadIndex();

  return items
    .filter((item) => !only || only.includes(item.id))
    .map((item) => {
      const chunks = search(index, item.question).map((r) => r.chunk);
      return {
        description: `${item.id}: ${item.question}`,
        vars: {
          id: item.id,
          question: item.question,
          chunks: JSON.stringify(chunks),
          item: JSON.stringify(item),
        },
        assert: [{ type: "javascript", value: "file://asserts/answer.ts:gradeSpecAnswer", metric: "answer" }],
      };
    });
}

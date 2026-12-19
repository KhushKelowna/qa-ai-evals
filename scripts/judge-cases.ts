/** Rebuilds each judged answer from the recorded calls, without calling a model (REQ-JV). */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { checkSpecQuestions } from "../src/lib/datasets/validate.ts";
import { buildJudgePrompt, JUDGE_SYSTEM_PROMPT, parseVerdict, type VerdictResult } from "../src/lib/judge/judge.ts";
import { isAbstention } from "../src/lib/metrics/citations.ts";
import { search } from "../src/lib/rag/bm25.ts";
import { ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from "../src/lib/rag/prompt.ts";
import { complete } from "./claude.ts";
import { DATASETS_DIR, loadRequirements } from "./load.ts";
import { loadIndex } from "./rag.ts";

export interface JudgedCase {
  id: string;
  question: string;
  facts: string[];
  requirements: { id: string; text: string }[];
  answer: string;
  verdict: VerdictResult;
}

export async function loadJudgedCases(answerModel = "haiku", judgeModel = process.env["JUDGE_MODEL"] ?? "sonnet"): Promise<JudgedCase[]> {
  process.env["EVAL_MODE"] = "replay";
  const { items } = checkSpecQuestions(parse(await readFile(join(DATASETS_DIR, "spec-questions.yaml"), "utf8")), await loadRequirements());
  const index = await loadIndex();
  const cases: JudgedCase[] = [];
  for (const item of items) {
    if (item.kind !== "answerable") continue;
    const chunks = search(index, item.question).map((r) => r.chunk);
    const answer = (await complete(answerModel, ANSWER_SYSTEM_PROMPT, buildAnswerPrompt(item.question, chunks))).text;
    if (isAbstention(answer)) continue; // no judge ran
    const requirements = chunks.map((c) => ({ id: c.id, text: c.text }));
    const judgePrompt = buildJudgePrompt({ question: item.question, facts: item.facts, requirements, answer });
    const verdict = parseVerdict((await complete(judgeModel, JUDGE_SYSTEM_PROMPT, judgePrompt)).text);
    cases.push({ id: item.id, question: item.question, facts: item.facts, requirements, answer, verdict });
  }
  return cases;
}

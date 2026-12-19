/** Grades one answer: deterministic checks, then the judge for answerable questions (REQ-ANS-002). */
import { z } from "zod";
import { SpecQuestionSchema } from "../../src/lib/datasets/schema.ts";
import { buildJudgePrompt, JUDGE_SYSTEM_PROMPT, JUDGE_VERSION, parseVerdict, type VerdictResult } from "../../src/lib/judge/judge.ts";
import { gradeAnswer } from "../../src/lib/metrics/answers.ts";
import { isAbstention } from "../../src/lib/metrics/citations.ts";
import { complete } from "../../scripts/claude.ts";

const JUDGE_MODEL = process.env["JUDGE_MODEL"] ?? "sonnet";
const ChunksSchema = z.array(z.object({ id: z.string(), text: z.string() }));

interface Context {
  vars: Record<string, unknown>;
}

export async function gradeSpecAnswer(output: string, context: Context) {
  const item = SpecQuestionSchema.parse(JSON.parse(z.string().parse(context.vars["item"])));
  const chunks = ChunksSchema.parse(JSON.parse(z.string().parse(context.vars["chunks"])));
  const retrieved = chunks.map((c) => c.id);

  let judge: VerdictResult | null = null;
  let judgeReply: string | null = null;
  if (item.kind === "answerable" && !isAbstention(output)) {
    try {
      const prompt = buildJudgePrompt({ question: item.question, facts: item.facts, requirements: chunks, answer: output });
      judgeReply = (await complete(JUDGE_MODEL, JUDGE_SYSTEM_PROMPT, prompt)).text;
      judge = parseVerdict(judgeReply);
    } catch (error: unknown) {
      judge = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  const result = gradeAnswer(item, output, retrieved, judge);
  return {
    pass: result.pass,
    score: result.pass ? 1 : 0,
    reason: result.pass ? "passed" : result.failures.join("; "),
    metadata: { caseResult: result, judgeVersion: JUDGE_VERSION, judgeModel: JUDGE_MODEL, judgeReply },
  };
}

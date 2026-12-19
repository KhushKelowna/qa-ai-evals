import { z } from "zod";
import type { VerdictResult } from "../judge/judge.ts";
import { extractCitations, isAbstention, scoreCitations } from "./citations.ts";

export interface AnswerCase {
  id: string;
  kind: "answerable" | "unanswerable";
  tags: readonly string[];
  requirements?: readonly string[];
}

/** One graded answer. Citation scores are null for unanswerable questions; complete and grounded are null when no judge verdict exists. */
export const CaseResultSchema = z.strictObject({
  id: z.string(),
  kind: z.enum(["answerable", "unanswerable"]),
  tags: z.array(z.string()),
  pass: z.boolean(),
  abstained: z.boolean(),
  citationPrecision: z.number().nullable(),
  citationRecall: z.number().nullable(),
  unsupported: z.array(z.string()),
  complete: z.boolean().nullable(),
  grounded: z.boolean().nullable(),
  judgeError: z.boolean(),
  failures: z.array(z.string()),
});

export type CaseResult = z.infer<typeof CaseResultSchema>;

/** Grades one answer (REQ-ANS-002). `judge` is null when no judge ran. */
export function gradeAnswer(
  item: AnswerCase,
  answer: string,
  retrieved: readonly string[],
  judge: VerdictResult | null,
): CaseResult {
  const abstained = isAbstention(answer);
  const citations = extractCitations(answer);
  const failures: string[] = [];
  const base = { id: item.id, kind: item.kind, tags: [...item.tags], abstained };

  if (item.kind === "unanswerable") {
    if (!abstained) failures.push("answered a question the specs don't cover");
    return {
      ...base,
      pass: failures.length === 0,
      citationPrecision: null,
      citationRecall: null,
      unsupported: citations.filter((id) => !retrieved.includes(id)),
      complete: null,
      grounded: null,
      judgeError: false,
      failures,
    };
  }

  const score = scoreCitations(citations, { retrieved, expected: item.requirements ?? [] });
  if (abstained) failures.push("refused an answerable question");
  else if (citations.length === 0) failures.push("no citation");
  for (const id of score.unsupported) failures.push(`cites ${id}, which it was not shown`);

  let complete: boolean | null = null;
  let grounded: boolean | null = null;
  let judgeError = false;
  if (judge && !judge.ok) {
    judgeError = true;
    failures.push(`judge error: ${judge.message}`);
  } else if (judge?.ok) {
    complete = judge.verdict.complete;
    grounded = judge.verdict.grounded;
    if (!judge.verdict.pass) failures.push(`judge: ${judge.verdict.reason}`);
  }

  return {
    ...base,
    pass: failures.length === 0,
    citationPrecision: score.precision,
    citationRecall: score.recall,
    unsupported: score.unsupported,
    complete,
    grounded,
    judgeError,
    failures,
  };
}

export const AnswerSummarySchema = z.strictObject({
  cases: z.number(),
  passRate: z.number(),
  completeRate: z.number(),
  groundedRate: z.number(),
  citationPrecision: z.number(),
  citationRecall: z.number(),
  unsupportedCitations: z.number(),
  wrongRefusals: z.number(),
  wrongAnswersToUnanswerable: z.number(),
  judgeErrors: z.number(),
});

export type AnswerSummary = z.infer<typeof AnswerSummarySchema>;

const round = (value: number) => Math.round(value * 1000) / 1000;
const rate = (values: readonly (number | boolean | null)[]) => {
  const known = values.filter((v): v is number | boolean => v !== null).map(Number);
  return known.length === 0 ? 0 : round(known.reduce((a, b) => a + b, 0) / known.length);
};

function summarize(cases: readonly CaseResult[]): AnswerSummary {
  return {
    cases: cases.length,
    passRate: rate(cases.map((c) => c.pass)),
    completeRate: rate(cases.map((c) => c.complete)),
    groundedRate: rate(cases.map((c) => c.grounded)),
    citationPrecision: rate(cases.map((c) => c.citationPrecision)),
    citationRecall: rate(cases.map((c) => c.citationRecall)),
    unsupportedCitations: cases.reduce((n, c) => n + c.unsupported.length, 0),
    wrongRefusals: cases.filter((c) => c.kind === "answerable" && c.abstained).length,
    wrongAnswersToUnanswerable: cases.filter((c) => c.kind === "unanswerable" && !c.abstained).length,
    judgeErrors: cases.filter((c) => c.judgeError).length,
  };
}

export interface AnswerReport {
  overall: AnswerSummary;
  byTag: Record<string, AnswerSummary>;
  failed: { id: string; failures: string[] }[];
}

/** REQ-ANS-003 */
export function summarizeAnswers(cases: readonly CaseResult[]): AnswerReport {
  const tags = [...new Set(cases.flatMap((c) => c.tags))].sort();
  const byTag: Record<string, AnswerSummary> = {};
  for (const tag of tags) byTag[tag] = summarize(cases.filter((c) => c.tags.includes(tag)));
  return {
    overall: summarize(cases),
    byTag,
    failed: cases.filter((c) => !c.pass).map((c) => ({ id: c.id, failures: c.failures })),
  };
}

export const RATE_MARGIN = 0.05;
const RATES = ["passRate", "completeRate", "groundedRate"] as const;
const COUNTS = ["unsupportedCitations", "wrongAnswersToUnanswerable"] as const;

/** REQ-ANS-004; judge-based rates only warn while the judge is not trusted (REQ-JV-004). */
export function checkAnswerBaseline(
  current: AnswerSummary,
  baseline: AnswerSummary,
  judgeTrusted: boolean,
): { failures: string[]; warnings: string[] } {
  const failures: string[] = [];
  const warnings: string[] = [];
  for (const name of RATES) {
    if (current[name] < round(baseline[name] - RATE_MARGIN)) {
      (judgeTrusted ? failures : warnings).push(
        `${name} dropped from ${baseline[name]} to ${current[name]} (more than ${RATE_MARGIN * 100} points)`,
      );
    }
  }
  for (const name of COUNTS) {
    if (current[name] > baseline[name]) failures.push(`${name} rose from ${baseline[name]} to ${current[name]}`);
  }
  return { failures, warnings };
}

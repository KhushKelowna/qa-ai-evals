/** Parses and checks the cases the test designer writes (REQ-TD-002, REQ-TD-003). */
import { parse } from "yaml";
import { z } from "zod";
import { quoteProblem } from "../datasets/quote.ts";

const nonEmpty = z.string().trim().min(1);

// Only the fields the checks need; the full format is owned by spec-to-test-cases.
const ReplySchema = z.object({
  cases: z
    .array(
      z.object({
        id: nonEmpty,
        title: nonEmpty,
        traces: z.array(z.object({ requirement: nonEmpty, quote: nonEmpty })).min(1),
        steps: z.array(nonEmpty).min(1),
        expected: z.array(nonEmpty).min(1),
        assumptions: z.array(nonEmpty).optional(),
        confidence: z.object({ score: z.number().int().min(0).max(100) }),
        review: z.object({ status: z.enum(["draft", "approved", "flagged", "rejected"]) }).optional(),
      }),
    )
    .min(1),
});

export interface GeneratedCase {
  id: string;
  title: string;
  traces: { requirement: string; quote: string }[];
  steps: string[];
  expected: string[];
  assumptions: string[];
  score: number;
  status: "draft" | "approved" | "flagged" | "rejected";
}

export type ParsedReply = { ok: true; cases: GeneratedCase[] } | { ok: false; message: string };

export function parseDesignerReply(reply: string): ParsedReply {
  const fenced = /^```(?:ya?ml)?\s*\n([\s\S]*?)\n?```$/.exec(reply.trim());
  let data: unknown;
  try {
    data = parse(fenced?.[1] ?? reply);
  } catch (error: unknown) {
    return { ok: false, message: `reply is not YAML: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}` };
  }
  const result = ReplySchema.safeParse(data);
  if (!result.success) {
    return { ok: false, message: `reply is not a case file: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
  }
  return {
    ok: true,
    cases: result.data.cases.map((c) => ({
      id: c.id,
      title: c.title,
      traces: c.traces.map(({ requirement, quote }) => ({ requirement, quote })),
      steps: c.steps,
      expected: c.expected,
      assumptions: c.assumptions ?? [],
      score: c.confidence.score,
      status: c.review?.status ?? "draft",
    })),
  };
}

export interface CaseChecks {
  /** Cases with no trace to the item's requirement. */
  missingTargetTrace: string[];
  badQuotes: string[];
  ruleViolations: string[];
  traces: number;
}

/** REQ-TD-003. `requirements` maps every requirement ID in the specs to its text. */
export function checkCases(cases: readonly GeneratedCase[], target: string, requirements: ReadonlyMap<string, string>): CaseChecks {
  const checks: CaseChecks = { missingTargetTrace: [], badQuotes: [], ruleViolations: [], traces: 0 };
  for (const c of cases) {
    if (!c.traces.some((t) => t.requirement === target)) checks.missingTargetTrace.push(c.id);
    for (const trace of c.traces) {
      checks.traces++;
      const text = requirements.get(trace.requirement);
      const problem = text === undefined ? "no such requirement" : quoteProblem(trace.quote, text);
      if (problem) checks.badQuotes.push(`${c.id} ${trace.requirement}: ${problem}`);
    }
    if (c.score < 70 && c.status === "draft") checks.ruleViolations.push(`${c.id}: scores ${c.score} but is draft, not flagged`);
    if (c.assumptions.length > 0 && c.score > 85) checks.ruleViolations.push(`${c.id}: has assumptions but scores ${c.score} (most is 85)`);
    if (c.status === "approved" || c.status === "rejected") checks.ruleViolations.push(`${c.id}: status is ${c.status}, which only a human sets`);
  }
  return checks;
}

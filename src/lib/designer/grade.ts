/** Grades one test design item and summarises the run (REQ-TD-005, REQ-TD-006). */
import { z } from "zod";
import type { CaseChecks } from "./cases.ts";
import type { CoverageResult } from "./coverage.ts";

export const MIN_COVERAGE = 0.75;
const RATE_MARGIN = 0.05;

const round = (n: number): number => Math.round(n * 1000) / 1000;

export const DesignResultSchema = z.strictObject({
  id: z.string(),
  requirement: z.string(),
  parsed: z.boolean(),
  cases: z.number().int(),
  referenceCases: z.number().int(),
  flagged: z.number().int(),
  traces: z.number().int(),
  missingTargetTrace: z.array(z.string()),
  badQuotes: z.array(z.string()),
  ruleViolations: z.array(z.string()),
  behaviours: z.number().int(),
  covered: z.number().int(),
  coverage: z.number().nullable(),
  invented: z.array(z.strictObject({ caseId: z.string(), reason: z.string() })),
  judgeError: z.string().nullable(),
  pass: z.boolean(),
  failures: z.array(z.string()),
});

export type DesignResult = z.infer<typeof DesignResultSchema>;

interface ItemBase {
  id: string;
  requirement: string;
  referenceCases: number;
  behaviours: number;
}

export type GradeInput =
  | (ItemBase & { parseError: string })
  | (ItemBase & { cases: readonly { id: string; status: string }[]; checks: CaseChecks; coverage: CoverageResult });

export function gradeDesignItem(input: GradeInput): DesignResult {
  const empty = {
    id: input.id,
    requirement: input.requirement,
    referenceCases: input.referenceCases,
    behaviours: input.behaviours,
  };
  if ("parseError" in input) {
    return {
      ...empty,
      parsed: false,
      cases: 0,
      flagged: 0,
      traces: 0,
      missingTargetTrace: [],
      badQuotes: [],
      ruleViolations: [],
      covered: 0,
      coverage: null,
      invented: [],
      judgeError: null,
      pass: false,
      failures: [input.parseError],
    };
  }
  const { cases, checks, coverage } = input;
  const failures: string[] = [];
  if (checks.missingTargetTrace.length > 0) failures.push(`no trace to ${input.requirement}: ${checks.missingTargetTrace.join(", ")}`);
  failures.push(...checks.badQuotes, ...checks.ruleViolations);

  let covered = 0;
  let share: number | null = null;
  let invented: DesignResult["invented"] = [];
  let judgeError: string | null = null;
  if (coverage.ok) {
    covered = coverage.coverage.covered.filter(Boolean).length;
    share = input.behaviours === 0 ? 1 : round(covered / input.behaviours);
    if (share < MIN_COVERAGE) failures.push(`covers ${covered} of ${input.behaviours} mustCover behaviours (under ${MIN_COVERAGE * 100}%)`);
    const flagged = new Set(cases.filter((c) => c.status === "flagged").map((c) => c.id));
    invented = coverage.coverage.unsupported.filter((u) => !flagged.has(u.caseId));
    for (const u of invented) failures.push(`invented: ${u.caseId} (${u.reason})`);
  } else {
    judgeError = coverage.message;
    failures.push(`coverage judge error: ${coverage.message}`);
  }

  return {
    ...empty,
    parsed: true,
    cases: cases.length,
    flagged: cases.filter((c) => c.status === "flagged").length,
    traces: checks.traces,
    missingTargetTrace: checks.missingTargetTrace,
    badQuotes: checks.badQuotes,
    ruleViolations: checks.ruleViolations,
    covered,
    coverage: share,
    invented,
    judgeError,
    pass: failures.length === 0,
    failures,
  };
}

export const DesignSummarySchema = z.strictObject({
  items: z.number().int(),
  passRate: z.number(),
  parseRate: z.number(),
  targetTraceRate: z.number(),
  quoteValidity: z.number(),
  ruleViolations: z.number().int(),
  coverage: z.number(),
  inventedCases: z.number().int(),
  casesPerItem: z.number(),
  referenceCasesPerItem: z.number(),
  flaggedShare: z.number(),
  judgeErrors: z.number().int(),
});

export type DesignSummary = z.infer<typeof DesignSummarySchema>;

const share = (part: number, whole: number): number => (whole === 0 ? 1 : round(part / whole));

export function summarizeDesigner(results: readonly DesignResult[]): DesignSummary {
  const sum = (pick: (r: DesignResult) => number): number => results.reduce((total, r) => total + pick(r), 0);
  const parsed = results.filter((r) => r.parsed);
  const judged = parsed.filter((r) => r.coverage !== null);
  const cases = sum((r) => r.cases);
  return {
    items: results.length,
    passRate: share(results.filter((r) => r.pass).length, results.length),
    parseRate: share(parsed.length, results.length),
    targetTraceRate: share(cases - sum((r) => r.missingTargetTrace.length), cases),
    quoteValidity: share(sum((r) => r.traces) - sum((r) => r.badQuotes.length), sum((r) => r.traces)),
    ruleViolations: sum((r) => r.ruleViolations.length),
    coverage: share(
      judged.reduce((t, r) => t + r.covered, 0),
      judged.reduce((t, r) => t + r.behaviours, 0),
    ),
    inventedCases: sum((r) => r.invented.length),
    casesPerItem: parsed.length === 0 ? 0 : round(cases / parsed.length),
    referenceCasesPerItem: results.length === 0 ? 0 : round(sum((r) => r.referenceCases) / results.length),
    flaggedShare: share(sum((r) => r.flagged), cases),
    judgeErrors: results.filter((r) => r.judgeError !== null).length,
  };
}

const STRICT_RATES = ["parseRate", "targetTraceRate", "quoteValidity"] as const;
const JUDGED_RATES = ["passRate", "coverage"] as const;

export function checkDesignerBaseline(current: DesignSummary, baseline: DesignSummary): { failures: string[]; warnings: string[] } {
  const failures: string[] = [];
  const warnings: string[] = [];
  for (const name of STRICT_RATES) {
    if (current[name] < baseline[name]) failures.push(`${name} dropped from ${baseline[name]} to ${current[name]}`);
  }
  if (current.ruleViolations > baseline.ruleViolations) failures.push(`ruleViolations rose from ${baseline.ruleViolations} to ${current.ruleViolations}`);
  for (const name of JUDGED_RATES) {
    if (current[name] < round(baseline[name] - RATE_MARGIN)) {
      warnings.push(`${name} dropped from ${baseline[name]} to ${current[name]} (more than ${RATE_MARGIN * 100} points; the coverage judge is not validated yet)`);
    }
  }
  return { failures, warnings };
}

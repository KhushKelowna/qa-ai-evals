import { createHash } from "node:crypto";
import { z } from "zod";
import type { VerdictResult } from "./judge.ts";

export const MIN_LABELS = 40;
export const MIN_KAPPA = 0.6;

/** First 12 hex characters of the answer's SHA-256 (REQ-JV-001). */
export function answerHash(answer: string): string {
  return createHash("sha256").update(answer).digest("hex").slice(0, 12);
}

export const LabelSchema = z.strictObject({
  id: z.string().regex(/^RAG-\d{3,}$/),
  answerHash: z.string().regex(/^[0-9a-f]{12}$/, "must be 12 lower-case hex characters"),
  complete: z.boolean(),
  grounded: z.boolean(),
  note: z.string().optional(),
});

export const LabelsFileSchema = z.strictObject({
  dataset: z.literal("judge-labels"),
  description: z.string().min(1),
  labeller: z.string().min(1),
  items: z.array(LabelSchema),
});

export type Label = z.infer<typeof LabelSchema>;

export interface Agreement {
  n: number;
  matrix: { bothPass: number; judgePassHumanFail: number; judgeFailHumanPass: number; bothFail: number };
  accuracy: number | null;
  kappa: number | null;
  falsePassRate: number | null;
  falseFailRate: number | null;
}

const round = (value: number) => Math.round(value * 1000) / 1000;
const ratio = (a: number, b: number) => (b === 0 ? null : round(a / b));

/** Confusion matrix, accuracy, Cohen's kappa and error rates (REQ-JV-003). */
export function agreement(pairs: readonly { judge: boolean; human: boolean }[]): Agreement {
  const count = (judge: boolean, human: boolean) => pairs.filter((p) => p.judge === judge && p.human === human).length;
  const matrix = {
    bothPass: count(true, true),
    judgePassHumanFail: count(true, false),
    judgeFailHumanPass: count(false, true),
    bothFail: count(false, false),
  };
  const n = pairs.length;
  const observed = n === 0 ? 0 : (matrix.bothPass + matrix.bothFail) / n;
  const judgePass = (matrix.bothPass + matrix.judgePassHumanFail) / (n || 1);
  const humanPass = (matrix.bothPass + matrix.judgeFailHumanPass) / (n || 1);
  const expected = judgePass * humanPass + (1 - judgePass) * (1 - humanPass);
  return {
    n,
    matrix,
    accuracy: ratio(matrix.bothPass + matrix.bothFail, n),
    kappa: n === 0 || expected === 1 ? null : round((observed - expected) / (1 - expected)),
    falsePassRate: ratio(matrix.judgePassHumanFail, matrix.judgePassHumanFail + matrix.bothFail),
    falseFailRate: ratio(matrix.judgeFailHumanPass, matrix.judgeFailHumanPass + matrix.bothPass),
  };
}

export interface JudgedAnswer {
  id: string;
  answer: string;
  verdict: VerdictResult;
}

export interface Disagreement {
  id: string;
  criterion: "complete" | "grounded";
  judge: boolean;
  human: boolean;
  judgeReason: string;
  note: string | undefined;
}

export interface AgreementReport {
  complete: Agreement;
  grounded: Agreement;
  pass: Agreement;
  stale: string[];
  unmatched: string[];
  disagreements: Disagreement[];
}

/** Joins human labels to judge verdicts on the exact same answers (REQ-JV-002, REQ-JV-003). */
export function buildAgreementReport(labels: readonly Label[], judged: readonly JudgedAnswer[]): AgreementReport {
  const byId = new Map(judged.map((j) => [j.id, j]));
  const stale: string[] = [];
  const unmatched: string[] = [];
  const rows: { label: Label; complete: boolean; grounded: boolean; reason: string }[] = [];

  for (const label of labels) {
    const found = byId.get(label.id);
    if (!found || !found.verdict.ok) {
      unmatched.push(label.id);
      continue;
    }
    if (answerHash(found.answer) !== label.answerHash) {
      stale.push(label.id);
      continue;
    }
    const v = found.verdict.verdict;
    rows.push({ label, complete: v.complete, grounded: v.grounded, reason: v.reason });
  }

  const disagreements: Disagreement[] = [];
  for (const row of rows) {
    for (const criterion of ["complete", "grounded"] as const) {
      if (row[criterion] !== row.label[criterion]) {
        disagreements.push({ id: row.label.id, criterion, judge: row[criterion], human: row.label[criterion], judgeReason: row.reason, note: row.label.note });
      }
    }
  }

  return {
    complete: agreement(rows.map((r) => ({ judge: r.complete, human: r.label.complete }))),
    grounded: agreement(rows.map((r) => ({ judge: r.grounded, human: r.label.grounded }))),
    pass: agreement(rows.map((r) => ({ judge: r.complete && r.grounded, human: r.label.complete && r.label.grounded }))),
    stale,
    unmatched,
    disagreements,
  };
}

export const StoredAgreementSchema = z.object({
  judgeVersion: z.string(),
  passN: z.number(),
  passKappa: z.number().nullable(),
});

/** REQ-JV-004, REQ-JV-005 */
export function isTrusted(stored: z.infer<typeof StoredAgreementSchema> | null, judgeVersion: string): boolean {
  if (!stored || stored.judgeVersion !== judgeVersion) return false;
  return stored.passN >= MIN_LABELS && stored.passKappa !== null && stored.passKappa >= MIN_KAPPA;
}

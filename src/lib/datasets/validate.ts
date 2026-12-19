import type { z } from "zod";
import type { DesignedCase } from "../sources/designed-cases.ts";
import type { Requirement } from "../sources/parse-spec.ts";
import { quoteProblem } from "./quote.ts";
import {
  datasetFileSchema,
  SpecQuestionSchema,
  TestDesignItemSchema,
  type SpecQuestion,
  type TestDesignItem,
} from "./schema.ts";

/** One problem in a dataset; itemId is "-" for the file itself (REQ-DATA-001). */
export interface Problem {
  itemId: string;
  message: string;
}

export interface Checked<T> {
  items: T[];
  problems: Problem[];
}

const formatIssues = (error: z.ZodError) =>
  error.issues.map((i) => `${i.path.length > 0 ? i.path.join(".") : "item"}: ${i.message}`).join("; ");

function idOf(raw: unknown, index: number): string {
  if (typeof raw === "object" && raw !== null && "id" in raw && typeof raw.id === "string" && raw.id !== "") {
    return raw.id;
  }
  return `items[${index}]`;
}

/** Parses the file and each item, and flags duplicate IDs (REQ-DATA-001, REQ-DATA-002). */
function parseItems<T extends { id: string }>(data: unknown, name: string, itemSchema: z.ZodType<T>): Checked<T> {
  const file = datasetFileSchema(name).safeParse(data);
  if (!file.success) return { items: [], problems: [{ itemId: "-", message: formatIssues(file.error) }] };

  const items: T[] = [];
  const problems: Problem[] = [];
  const seen = new Set<string>();
  file.data.items.forEach((raw, index) => {
    const result = itemSchema.safeParse(raw);
    if (!result.success) {
      problems.push({ itemId: idOf(raw, index), message: formatIssues(result.error) });
      return;
    }
    if (seen.has(result.data.id)) {
      problems.push({ itemId: result.data.id, message: "ID is used more than once" });
      return;
    }
    seen.add(result.data.id);
    items.push(result.data);
  });
  return { items, problems };
}

/** REQ-DATA-006 */
function requirementProblem(id: string, byId: Map<string, Requirement>): string | undefined {
  const requirement = byId.get(id);
  if (!requirement) return `${id} is not in the pinned specs`;
  if (requirement.withdrawn) return `${id} is withdrawn`;
  return undefined;
}

const indexRequirements = (requirements: readonly Requirement[]) => new Map(requirements.map((r) => [r.id, r]));

/** Checks the spec question set against the pinned specs (REQ-DATA-001 to 006). */
export function checkSpecQuestions(data: unknown, requirements: readonly Requirement[]): Checked<SpecQuestion> {
  const parsed = parseItems(data, "spec-questions", SpecQuestionSchema);
  const byId = indexRequirements(requirements);
  const problems = [...parsed.problems];
  const report = (itemId: string, message: string) => problems.push({ itemId, message });

  for (const item of parsed.items) {
    if (item.kind === "unanswerable") continue;
    for (const id of item.requirements) {
      const problem = requirementProblem(id, byId);
      if (problem) report(item.id, problem);
    }
    for (const evidence of item.evidence) {
      if (!item.requirements.includes(evidence.requirement)) {
        report(item.id, `evidence ${evidence.requirement} is not in the question's requirements`);
        continue;
      }
      const requirement = byId.get(evidence.requirement);
      if (!requirement) continue; // already reported above
      const problem = quoteProblem(evidence.quote, requirement.text);
      if (problem) report(item.id, `evidence ${evidence.requirement}: ${problem}`);
    }
  }
  return { items: parsed.items, problems };
}

export const MIN_UNANSWERABLE_SHARE = 0.15;

export interface SpecQuestionSummary {
  items: number;
  answerable: number;
  unanswerable: number;
  areasCovered: string[];
  areasMissing: string[];
  problems: string[];
}

/** Coverage of spec areas and the share of unanswerable questions (REQ-DATA-007). */
export function summarizeSpecQuestions(
  items: readonly SpecQuestion[],
  requirements: readonly Requirement[],
): SpecQuestionSummary {
  const areaOf = new Map(requirements.map((r) => [r.id, r.area]));
  const allAreas = [...new Set(requirements.filter((r) => !r.withdrawn).map((r) => r.area))];
  const covered = new Set<string>();
  for (const item of items) {
    if (item.kind === "answerable") {
      for (const id of item.requirements) {
        const area = areaOf.get(id);
        if (area) covered.add(area);
      }
    }
  }
  const unanswerable = items.filter((i) => i.kind === "unanswerable").length;
  const areasCovered = allAreas.filter((a) => covered.has(a));
  const areasMissing = allAreas.filter((a) => !covered.has(a));

  const problems = areasMissing.map((area) => `no question covers spec area ${area}`);
  const share = items.length === 0 ? 0 : unanswerable / items.length;
  if (share < MIN_UNANSWERABLE_SHARE) {
    problems.push(
      `${Math.round(share * 100)}% of questions are unanswerable; at least ${MIN_UNANSWERABLE_SHARE * 100}% must be`,
    );
  }
  return { items: items.length, answerable: items.length - unanswerable, unanswerable, areasCovered, areasMissing, problems };
}

/** Checks the test design set against the pinned specs and designed cases (REQ-DATA-006, 008, 009). */
export function checkTestDesign(
  data: unknown,
  requirements: readonly Requirement[],
  cases: readonly DesignedCase[],
): Checked<TestDesignItem> {
  const parsed = parseItems(data, "test-design", TestDesignItemSchema);
  const byId = indexRequirements(requirements);
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const problems = [...parsed.problems];
  const report = (itemId: string, message: string) => problems.push({ itemId, message });

  for (const item of parsed.items) {
    const requirementIssue = requirementProblem(item.requirement, byId);
    if (requirementIssue) report(item.id, requirementIssue);

    for (const caseId of item.referenceCases) {
      const found = caseById.get(caseId);
      if (!found) report(item.id, `reference case ${caseId} is not in the pinned designed cases`);
      else if (!found.requirements.includes(item.requirement)) {
        report(item.id, `reference case ${caseId} does not trace ${item.requirement}`);
      }
    }

    const requirement = byId.get(item.requirement);
    if (!requirement) continue;
    for (const cover of item.mustCover) {
      const problem = quoteProblem(cover.quote, requirement.text);
      if (problem) report(item.id, `mustCover "${cover.behaviour}": ${problem}`);
    }
  }
  return { items: parsed.items, problems };
}

export interface TestDesignSummary {
  items: number;
  referenceCases: number;
  byStatus: Partial<Record<DesignedCase["status"], number>>;
}

/** How many reference cases a human approved, so the README can say so honestly (REQ-VAL-002). */
export function summarizeTestDesign(items: readonly TestDesignItem[], cases: readonly DesignedCase[]): TestDesignSummary {
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const ids = new Set(items.flatMap((i) => i.referenceCases));
  const byStatus: TestDesignSummary["byStatus"] = {};
  for (const id of ids) {
    const status = caseById.get(id)?.status;
    if (status) byStatus[status] = (byStatus[status] ?? 0) + 1;
  }
  return { items: items.length, referenceCases: ids.size, byStatus };
}

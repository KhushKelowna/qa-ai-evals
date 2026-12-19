import { describe, expect, it } from "vitest";
import { checkDesignerBaseline, gradeDesignItem, summarizeDesigner, type DesignResult } from "./grade.ts";

const base = {
  id: "TD-004",
  requirement: "REQ-INGEST-005",
  referenceCases: 3,
  behaviours: 2,
};

const okChecks = { missingTargetTrace: [], badQuotes: [], ruleViolations: [], traces: 3 };
const cases = [
  { id: "TC-INGEST-001", status: "draft" as const },
  { id: "TC-INGEST-002", status: "flagged" as const },
];

describe("gradeDesignItem", () => {
  it("REQ-TD-005: passes a parsed reply with clean checks, 75%+ coverage and nothing invented", () => {
    const result = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, true], unsupported: [] } } });
    expect(result).toMatchObject({ pass: true, failures: [], cases: 2, flagged: 1, coverage: 1, invented: [] });
  });

  it("REQ-TD-005: an unsupported case that is flagged is not invented", () => {
    const unsupported = [{ caseId: "TC-INGEST-002", reason: "guess" }];
    const result = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, true], unsupported } } });
    expect(result.invented).toEqual([]);
    expect(result.pass).toBe(true);
  });

  it("REQ-TD-005: an unsupported case left as draft is invented and fails the item", () => {
    const unsupported = [{ caseId: "TC-INGEST-001", reason: "400 is not stated" }];
    const result = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, true], unsupported } } });
    expect(result.invented).toEqual(unsupported);
    expect(result.failures).toEqual(["invented: TC-INGEST-001 (400 is not stated)"]);
  });

  it("REQ-TD-005: coverage under 75% fails", () => {
    const result = gradeDesignItem({ ...base, behaviours: 4, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, true, true, false], unsupported: [] } } });
    expect(result.pass).toBe(true);
    const low = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, false], unsupported: [] } } });
    expect(low.failures).toEqual(["covers 1 of 2 mustCover behaviours (under 75%)"]);
  });

  it("REQ-TD-005: check problems fail the item", () => {
    const checks = { missingTargetTrace: ["TC-INGEST-002"], badQuotes: ["TC-INGEST-001 REQ-INGEST-005: bad"], ruleViolations: ["TC-INGEST-001: r"], traces: 3 };
    const result = gradeDesignItem({ ...base, cases, checks, coverage: { ok: true, coverage: { covered: [true, true], unsupported: [] } } });
    expect(result.failures).toEqual([
      "no trace to REQ-INGEST-005: TC-INGEST-002",
      "TC-INGEST-001 REQ-INGEST-005: bad",
      "TC-INGEST-001: r",
    ]);
  });

  it("REQ-TD-002: a reply that does not parse fails, with no coverage", () => {
    const result = gradeDesignItem({ ...base, parseError: "reply is not YAML" });
    expect(result).toMatchObject({ parsed: false, pass: false, cases: 0, coverage: null, failures: ["reply is not YAML"] });
  });

  it("REQ-TD-004: a judge error fails the item and is counted", () => {
    const result = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: false, message: "not JSON" } });
    expect(result).toMatchObject({ pass: false, judgeError: "not JSON", coverage: null });
  });
});

function item(overrides: Partial<DesignResult>): DesignResult {
  const passing = gradeDesignItem({ ...base, cases, checks: okChecks, coverage: { ok: true, coverage: { covered: [true, true], unsupported: [] } } });
  return { ...passing, ...overrides };
}

describe("summarizeDesigner", () => {
  it("REQ-TD-005: reports the rates over all items", () => {
    const summary = summarizeDesigner([
      item({}),
      item({ id: "TD-005", pass: false, covered: 1, coverage: 0.5, cases: 4, invented: [{ caseId: "x", reason: "r" }], ruleViolations: ["v"] }),
      gradeDesignItem({ ...base, id: "TD-006", parseError: "bad" }),
    ]);
    expect(summary).toEqual({
      items: 3,
      passRate: 0.333,
      parseRate: 0.667,
      targetTraceRate: 1,
      quoteValidity: 1,
      ruleViolations: 1,
      coverage: 0.75,
      inventedCases: 1,
      casesPerItem: 3,
      referenceCasesPerItem: 3,
      flaggedShare: 0.333,
      judgeErrors: 0,
    });
  });
});

describe("checkDesignerBaseline", () => {
  const baseline = summarizeDesigner([item({}), item({ id: "TD-005" })]);

  it("REQ-TD-006: passes when nothing got worse", () => {
    expect(checkDesignerBaseline(baseline, baseline)).toEqual({ failures: [], warnings: [] });
  });

  it("REQ-TD-006: fails on any drop in parse, trace or quote rates, or more rule violations", () => {
    const worse = { ...baseline, parseRate: 0.99, quoteValidity: 0.98, targetTraceRate: 0.9, ruleViolations: 1 };
    expect(checkDesignerBaseline(worse, baseline).failures).toHaveLength(4);
  });

  it("REQ-TD-006: judge-based drops over 5 points only warn", () => {
    const worse = { ...baseline, passRate: 0.9, coverage: 0.96 };
    expect(checkDesignerBaseline(worse, baseline)).toEqual({ failures: [], warnings: [expect.stringMatching(/^passRate dropped/) as unknown] });
  });
});

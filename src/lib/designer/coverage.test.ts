import { describe, expect, it } from "vitest";
import { buildCoveragePrompt, COVERAGE_SYSTEM_PROMPT, COVERAGE_VERSION, parseCoverage } from "./coverage.ts";
import type { GeneratedCase } from "./cases.ts";

const CASES: GeneratedCase[] = [
  {
    id: "TC-INGEST-001",
    title: "Upload just over 10 MB returns 413",
    traces: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 MB return HTTP 413" }],
    steps: ["Send 10 MB plus one byte"],
    expected: ["The response status is 413"],
    assumptions: [],
    score: 95,
    status: "draft",
  },
  {
    id: "TC-INGEST-002",
    title: "Upload of 0 bytes returns 400",
    traces: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 MB return HTTP 413" }],
    steps: ["Send an empty body"],
    expected: ["The response status is 400"],
    assumptions: ["empty means invalid"],
    score: 50,
    status: "flagged",
  },
];

describe("coverage judge prompt", () => {
  it("REQ-TD-004: has a version and asks for JSON only", () => {
    expect(COVERAGE_VERSION).toBe("coverage-v1");
    expect(COVERAGE_SYSTEM_PROMPT).toMatch(/JSON only/);
  });

  it("REQ-TD-004: shows requirement text, numbered behaviours without quotes, and the cases", () => {
    const prompt = buildCoveragePrompt({
      requirements: [{ id: "REQ-INGEST-005", text: "Uploads over 10 MB return HTTP 413." }],
      behaviours: ["Just over 10 MB returns 413", "Exactly 10 MB is accepted"],
      cases: CASES,
    });
    expect(prompt).toContain("[REQ-INGEST-005] Uploads over 10 MB return HTTP 413.");
    expect(prompt).toContain("1. Just over 10 MB returns 413");
    expect(prompt).toContain("2. Exactly 10 MB is accepted");
    expect(prompt).toContain("id: TC-INGEST-002");
    expect(prompt).toContain("The response status is 400");
    expect(prompt).toMatch(/<cases>[\s\S]*<\/cases>/);
    expect(prompt).not.toContain("confidence");
  });
});

describe("parseCoverage", () => {
  const ids = ["TC-INGEST-001", "TC-INGEST-002"];

  it("REQ-TD-004: reads covered behaviours and unsupported cases", () => {
    const reply = JSON.stringify({
      behaviours: [
        { behaviour: 1, covered: true, caseIds: ["TC-INGEST-001"] },
        { behaviour: 2, covered: false, caseIds: [] },
      ],
      unsupportedCases: [{ caseId: "TC-INGEST-002", reason: "400 is not stated" }],
    });
    expect(parseCoverage(reply, 2, ids)).toEqual({
      ok: true,
      coverage: { covered: [true, false], unsupported: [{ caseId: "TC-INGEST-002", reason: "400 is not stated" }] },
    });
  });

  it("REQ-TD-004: allows a json code fence", () => {
    const reply = "```json\n" + JSON.stringify({ behaviours: [{ behaviour: 1, covered: true, caseIds: ["TC-INGEST-001"] }], unsupportedCases: [] }) + "\n```";
    expect(parseCoverage(reply, 1, ids).ok).toBe(true);
  });

  it("REQ-TD-004: a missing or extra behaviour is a judge error", () => {
    const reply = JSON.stringify({ behaviours: [{ behaviour: 1, covered: true, caseIds: [] }], unsupportedCases: [] });
    expect(parseCoverage(reply, 2, ids)).toMatchObject({ ok: false, message: expect.stringMatching(/behaviour 2/) as unknown });
  });

  it("REQ-TD-004: a case ID that was not designed is a judge error", () => {
    const reply = JSON.stringify({ behaviours: [{ behaviour: 1, covered: true, caseIds: ["TC-INGEST-009"] }], unsupportedCases: [] });
    expect(parseCoverage(reply, 1, ids)).toMatchObject({ ok: false, message: expect.stringMatching(/TC-INGEST-009/) as unknown });
  });

  it("REQ-TD-004: text that is not JSON is a judge error", () => {
    expect(parseCoverage("All covered!", 1, ids).ok).toBe(false);
  });
});

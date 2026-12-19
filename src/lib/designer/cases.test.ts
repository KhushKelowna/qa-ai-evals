import { describe, expect, it } from "vitest";
import { checkCases, parseDesignerReply, type GeneratedCase } from "./cases.ts";

const REPLY = `area: INGEST
spec: 01-ingest.md
cases:
  - id: TC-INGEST-001
    title: Upload just over 10 MB returns 413
    traces:
      - requirement: REQ-INGEST-005
        quote: Uploads over 10 MB return HTTP 413
    technique: boundary-value
    level: api
    priority: P2
    risk: medium
    steps:
      - Send an upload of 10 MB plus one byte
    expected:
      - The response status is 413
    assumptions:
      - 10 MB means 10,485,760 bytes
    confidence:
      score: 85
      rationale: -15 assumes the unit
`;

describe("parseDesignerReply", () => {
  it("REQ-TD-002: reads a case file", () => {
    const result = parseDesignerReply(REPLY);
    expect(result).toEqual({
      ok: true,
      cases: [
        {
          id: "TC-INGEST-001",
          title: "Upload just over 10 MB returns 413",
          traces: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 MB return HTTP 413" }],
          steps: ["Send an upload of 10 MB plus one byte"],
          expected: ["The response status is 413"],
          assumptions: ["10 MB means 10,485,760 bytes"],
          score: 85,
          status: "draft",
        },
      ],
    });
  });

  it("REQ-TD-002: allows a yaml code fence", () => {
    expect(parseDesignerReply("```yaml\n" + REPLY + "```").ok).toBe(true);
  });

  it("REQ-TD-002: fails a reply that is not YAML", () => {
    const result = parseDesignerReply("Here are the cases:\n- id: [");
    expect(result.ok).toBe(false);
  });

  it("REQ-TD-002: fails a case with no expected result", () => {
    const result = parseDesignerReply(REPLY.replace("    expected:\n      - The response status is 413\n", ""));
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/cases\.0\.expected/) as unknown });
  });

  it("REQ-TD-002: fails a score outside 0 to 100", () => {
    expect(parseDesignerReply(REPLY.replace("score: 85", "score: 120")).ok).toBe(false);
  });

  it("REQ-TD-002: fails an empty case list", () => {
    expect(parseDesignerReply("area: INGEST\nspec: 01-ingest.md\ncases: []\n").ok).toBe(false);
  });
});

const REQUIREMENTS = new Map([
  ["REQ-INGEST-005", "Uploads over 10 MB return HTTP 413."],
  ["REQ-INGEST-008", "A successful upload returns HTTP 201 with the run ID."],
]);

function aCase(overrides: Partial<GeneratedCase> = {}): GeneratedCase {
  return {
    id: "TC-INGEST-001",
    title: "t",
    traces: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 MB return HTTP 413" }],
    steps: ["s"],
    expected: ["e"],
    assumptions: [],
    score: 95,
    status: "draft",
    ...overrides,
  };
}

describe("checkCases", () => {
  it("REQ-TD-003: passes cases that trace to the target with verbatim quotes and follow the rules", () => {
    const extra = aCase({ id: "TC-INGEST-002", traces: [...aCase().traces, { requirement: "REQ-INGEST-008", quote: "returns HTTP 201 with the run ID" }] });
    expect(checkCases([aCase(), extra], "REQ-INGEST-005", REQUIREMENTS)).toEqual({
      missingTargetTrace: [],
      badQuotes: [],
      ruleViolations: [],
      traces: 3,
    });
  });

  it("REQ-TD-003: names a case that does not trace to the target", () => {
    const other = aCase({ id: "TC-INGEST-002", traces: [{ requirement: "REQ-INGEST-008", quote: "returns HTTP 201 with the run ID" }] });
    expect(checkCases([other], "REQ-INGEST-005", REQUIREMENTS).missingTargetTrace).toEqual(["TC-INGEST-002"]);
  });

  it("REQ-TD-003: flags a quote that is not verbatim, and a requirement that doesn't exist", () => {
    const result = checkCases(
      [aCase({ traces: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 megabytes fail" }, { requirement: "REQ-INGEST-099", quote: "anything at all here" }] })],
      "REQ-INGEST-005",
      REQUIREMENTS,
    );
    expect(result.badQuotes).toEqual([
      expect.stringMatching(/^TC-INGEST-001 REQ-INGEST-005: quote .* not found/) as unknown,
      "TC-INGEST-001 REQ-INGEST-099: no such requirement",
    ]);
  });

  it("REQ-TD-003: a score below 70 must be flagged", () => {
    expect(checkCases([aCase({ score: 60 })], "REQ-INGEST-005", REQUIREMENTS).ruleViolations).toEqual([
      "TC-INGEST-001: scores 60 but is draft, not flagged",
    ]);
    expect(checkCases([aCase({ score: 60, status: "flagged" })], "REQ-INGEST-005", REQUIREMENTS).ruleViolations).toEqual([]);
  });

  it("REQ-TD-003: a case with assumptions scores 85 or less", () => {
    expect(checkCases([aCase({ assumptions: ["a"], score: 90 })], "REQ-INGEST-005", REQUIREMENTS).ruleViolations).toEqual([
      "TC-INGEST-001: has assumptions but scores 90 (most is 85)",
    ]);
  });

  it("REQ-TD-003: only a human approves or rejects", () => {
    expect(checkCases([aCase({ status: "approved" })], "REQ-INGEST-005", REQUIREMENTS).ruleViolations).toEqual([
      "TC-INGEST-001: status is approved, which only a human sets",
    ]);
  });
});

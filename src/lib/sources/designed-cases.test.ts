import { describe, expect, it } from "vitest";
import { parseDesignedCases } from "./designed-cases.ts";

const FILE = `area: SCORE
spec: 02-flaky-score.md
cases:
  - id: TC-SCORE-001
    title: Skipped results do not count
    traces:
      - requirement: REQ-SCORE-001
        quote: Only passed and failed results count
      - requirement: REQ-SCORE-002
        quote: at least 5 counted results
    technique: boundary-value
    steps: [Score it]
    expected: [It is null]
  - id: TC-SCORE-002
    title: Four results give no score
    traces:
      - requirement: REQ-SCORE-002
        quote: at least 5 counted results
    review:
      status: approved
`;

describe("parseDesignedCases", () => {
  it("REQ-SRC-004: keeps ID, title, traced requirement IDs and review status", () => {
    const result = parseDesignedCases(FILE, "score.yaml");
    expect(result).toEqual({
      ok: true,
      cases: [
        {
          id: "TC-SCORE-001",
          title: "Skipped results do not count",
          requirements: ["REQ-SCORE-001", "REQ-SCORE-002"],
          status: "draft",
          file: "score.yaml",
        },
        {
          id: "TC-SCORE-002",
          title: "Four results give no score",
          requirements: ["REQ-SCORE-002"],
          status: "approved",
          file: "score.yaml",
        },
      ],
    });
  });

  it("REQ-SRC-004: lists a requirement traced twice only once", () => {
    const yaml = `cases:
  - id: TC-A-001
    title: T
    traces:
      - { requirement: REQ-A-001, quote: one two three }
      - { requirement: REQ-A-001, quote: four five six }
`;
    const result = parseDesignedCases(yaml, "a.yaml");
    expect(result.ok && result.cases[0]?.requirements).toEqual(["REQ-A-001"]);
  });

  it("REQ-SRC-004: reports a file that is not valid YAML", () => {
    const result = parseDesignedCases("cases: [", "bad.yaml");
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/^bad\.yaml: /) });
  });

  it("REQ-SRC-004: reports a case without an ID, naming where", () => {
    const result = parseDesignedCases("cases:\n  - title: T\n    traces: []\n", "a.yaml");
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("cases.0.id") });
  });
});

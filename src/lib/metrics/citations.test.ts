import { describe, expect, it } from "vitest";
import { extractCitations, isAbstention, scoreCitations } from "./citations.ts";

describe("extractCitations", () => {
  it("REQ-MET-003: reads bracketed IDs in order of first appearance, once each", () => {
    const answer = "Uploads over 10 MB fail [REQ-INGEST-005]. Tokens [REQ-INGEST-001, REQ-INGEST-005] too [REQ-INGEST-005].";
    expect(extractCitations(answer)).toEqual(["REQ-INGEST-005", "REQ-INGEST-001"]);
  });

  it("REQ-MET-003: ignores IDs that are not in square brackets", () => {
    expect(extractCitations("See REQ-INGEST-005 for details.")).toEqual([]);
  });

  it("REQ-MET-003: reads multi-word areas", () => {
    expect(extractCitations("[REQ-READ-API-002]")).toEqual(["REQ-READ-API-002"]);
  });
});

describe("scoreCitations", () => {
  it("REQ-MET-004: flags a citation that was not retrieved", () => {
    const score = scoreCitations(["REQ-A-001", "REQ-A-007"], { retrieved: ["REQ-A-001"], expected: ["REQ-A-001"] });
    expect(score).toEqual({ unsupported: ["REQ-A-007"], precision: 0.5, recall: 1 });
  });

  it("REQ-MET-004: scores recall against the expected requirements", () => {
    const score = scoreCitations(["REQ-A-001"], { retrieved: ["REQ-A-001", "REQ-A-002"], expected: ["REQ-A-001", "REQ-A-002"] });
    expect(score).toEqual({ unsupported: [], precision: 1, recall: 0.5 });
  });

  it("REQ-MET-004: an answer with no citations has precision 0", () => {
    expect(scoreCitations([], { retrieved: ["REQ-A-001"], expected: ["REQ-A-001"] })).toEqual({
      unsupported: [],
      precision: 0,
      recall: 0,
    });
  });
});

describe("isAbstention", () => {
  it("REQ-MET-005: matches the exact sentence", () => {
    expect(isAbstention("The specs don't cover this.")).toBe(true);
  });

  it("REQ-MET-005: ignores case, whitespace, curly quotes and the final stop", () => {
    expect(isAbstention("  the specs don’t cover this \n")).toBe(true);
  });

  it("REQ-MET-005: does not match an answer that also says something else", () => {
    expect(isAbstention("The specs don't cover this. But probably 30 days.")).toBe(false);
  });
});

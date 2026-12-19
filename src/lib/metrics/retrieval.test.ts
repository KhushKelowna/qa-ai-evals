import { describe, expect, it } from "vitest";
import { retrievalReport, scoreRetrieval } from "./retrieval.ts";

describe("scoreRetrieval", () => {
  it("REQ-MET-001: scores a first-place hit", () => {
    expect(scoreRetrieval(["REQ-A-001"], ["REQ-A-001", "REQ-A-002"])).toEqual({
      hitAt1: 1,
      hitAt5: 1,
      recallAt5: 1,
      reciprocalRank: 1,
    });
  });

  it("REQ-MET-001: scores a hit at rank 3 with partial recall", () => {
    expect(scoreRetrieval(["REQ-A-003", "REQ-A-009"], ["REQ-A-001", "REQ-A-002", "REQ-A-003"])).toEqual({
      hitAt1: 0,
      hitAt5: 1,
      recallAt5: 0.5,
      reciprocalRank: 1 / 3,
    });
  });

  it("REQ-MET-001: only the top 5 count towards hit@5 and recall@5", () => {
    const retrieved = ["R-1", "R-2", "R-3", "R-4", "R-5", "REQ-A-001"];
    expect(scoreRetrieval(["REQ-A-001"], retrieved)).toEqual({ hitAt1: 0, hitAt5: 0, recallAt5: 0, reciprocalRank: 1 / 6 });
  });

  it("REQ-MET-001: scores a miss as 0", () => {
    expect(scoreRetrieval(["REQ-A-001"], [])).toEqual({ hitAt1: 0, hitAt5: 0, recallAt5: 0, reciprocalRank: 0 });
  });
});

describe("retrievalReport", () => {
  const rows = [
    { id: "RAG-001", tags: ["lookup"], expected: ["REQ-A-001"], retrieved: ["REQ-A-001"] },
    { id: "RAG-002", tags: ["lookup", "multi-hop"], expected: ["REQ-A-002", "REQ-A-003"], retrieved: ["REQ-A-009", "REQ-A-002"] },
    { id: "RAG-003", tags: ["paraphrase"], expected: ["REQ-A-004"], retrieved: ["REQ-A-009"] },
  ];
  const report = retrievalReport(rows);

  it("REQ-MET-002: averages over all answerable questions, rounded to 3 decimals", () => {
    expect(report.overall).toEqual({ questions: 3, hitAt1: 0.333, hitAt5: 0.667, recallAt5: 0.5, mrr: 0.5 });
  });

  it("REQ-MET-002: reports each tag separately", () => {
    expect(report.byTag["lookup"]).toEqual({ questions: 2, hitAt1: 0.5, hitAt5: 1, recallAt5: 0.75, mrr: 0.75 });
    expect(report.byTag["paraphrase"]?.hitAt5).toBe(0);
  });

  it("REQ-MET-002: lists the questions that missed at 5", () => {
    expect(report.misses).toEqual([{ id: "RAG-003", expected: ["REQ-A-004"], retrieved: ["REQ-A-009"] }]);
  });

  it("REQ-MET-002: handles an empty set", () => {
    expect(retrievalReport([]).overall).toEqual({ questions: 0, hitAt1: 0, hitAt5: 0, recallAt5: 0, mrr: 0 });
  });
});

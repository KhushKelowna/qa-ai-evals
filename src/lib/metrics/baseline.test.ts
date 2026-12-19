import { describe, expect, it } from "vitest";
import { compareToBaseline } from "./baseline.ts";

describe("compareToBaseline", () => {
  it("REQ-MET-006: passes when every metric is at or above the baseline", () => {
    expect(compareToBaseline({ hitAt5: 0.9, mrr: 0.8 }, { hitAt5: 0.9, mrr: 0.7 })).toEqual([]);
  });

  it("REQ-MET-006: names each metric that dropped", () => {
    expect(compareToBaseline({ hitAt5: 0.85, mrr: 0.8 }, { hitAt5: 0.9, mrr: 0.8 })).toEqual([
      "hitAt5 dropped from 0.9 to 0.85",
    ]);
  });

  it("REQ-MET-006: reports a metric missing from the new results", () => {
    expect(compareToBaseline({}, { mrr: 0.8 })).toEqual(["mrr is missing from the new results"]);
  });
});

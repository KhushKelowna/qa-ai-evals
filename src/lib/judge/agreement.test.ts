import { describe, expect, it } from "vitest";
import { agreement, answerHash, buildAgreementReport, isTrusted, MIN_LABELS, MIN_KAPPA } from "./agreement.ts";

const pairs = (spec: string) =>
  spec.split(" ").map((p) => ({ judge: p[0] === "P", human: p[1] === "P" }));

describe("agreement", () => {
  it("REQ-JV-003: builds the confusion matrix and rates", () => {
    // 6 both pass, 1 judge pass/human fail, 1 judge fail/human pass, 2 both fail
    const result = agreement(pairs("PP PP PP PP PP PP PF FP FF FF"));
    expect(result).toEqual({
      n: 10,
      matrix: { bothPass: 6, judgePassHumanFail: 1, judgeFailHumanPass: 1, bothFail: 2 },
      accuracy: 0.8,
      kappa: 0.524,
      falsePassRate: 0.333,
      falseFailRate: 0.143,
    });
  });

  it("REQ-JV-003: kappa is 1 for perfect agreement with both classes", () => {
    expect(agreement(pairs("PP FF PP FF")).kappa).toBe(1);
  });

  it("REQ-JV-003: kappa is null when both raters gave one value only", () => {
    expect(agreement(pairs("PP PP PP")).kappa).toBeNull();
  });

  it("REQ-JV-003: a rate with no denominator is null", () => {
    expect(agreement(pairs("PP PP")).falsePassRate).toBeNull();
    expect(agreement(pairs("FF")).falseFailRate).toBeNull();
  });

  it("REQ-JV-003: kappa can be negative when the judge disagrees more than chance", () => {
    expect(agreement(pairs("PF FP PF FP")).kappa).toBe(-1);
  });

  it("REQ-JV-003: handles no pairs", () => {
    expect(agreement([])).toMatchObject({ n: 0, accuracy: null, kappa: null });
  });
});

describe("answerHash", () => {
  it("REQ-JV-001: is the first 12 hex characters of the SHA-256", () => {
    expect(answerHash("abc")).toBe("ba7816bf8f01");
  });
});

const verdict = (complete: boolean, grounded: boolean, reason = "r") => ({
  ok: true as const,
  verdict: { complete, grounded, missingFacts: [], unsupportedClaims: [], reason, pass: complete && grounded },
});

describe("buildAgreementReport", () => {
  const judged = [
    { id: "RAG-001", answer: "a1", verdict: verdict(true, true) },
    { id: "RAG-002", answer: "a2", verdict: verdict(true, false, "names the product") },
    { id: "RAG-003", answer: "a3", verdict: verdict(true, true) },
    { id: "RAG-004", answer: "a4", verdict: { ok: false as const, message: "not JSON" } },
  ];
  const labels = [
    { id: "RAG-001", answerHash: answerHash("a1"), complete: true, grounded: true },
    { id: "RAG-002", answerHash: answerHash("a2"), complete: true, grounded: true, note: "Fine" },
    { id: "RAG-003", answerHash: answerHash("old answer"), complete: true, grounded: true },
    { id: "RAG-004", answerHash: answerHash("a4"), complete: true, grounded: true },
    { id: "RAG-009", answerHash: "000000000000", complete: true, grounded: true },
  ];
  const report = buildAgreementReport(labels, judged);

  it("REQ-JV-002: leaves out a label for an answer that changed, and reports it as stale", () => {
    expect(report.stale).toEqual(["RAG-003"]);
    expect(report.pass.n).toBe(2);
  });

  it("REQ-JV-003: leaves out answers the judge could not grade, and labels with no judged answer", () => {
    expect(report.unmatched).toEqual(["RAG-004", "RAG-009"]);
  });

  it("REQ-JV-003: reports complete, grounded and pass separately", () => {
    expect(report.complete.matrix.bothPass).toBe(2);
    expect(report.grounded.matrix).toEqual({ bothPass: 1, judgePassHumanFail: 0, judgeFailHumanPass: 1, bothFail: 0 });
  });

  it("REQ-JV-004: lists disagreements with both sides' reasons", () => {
    expect(report.disagreements).toEqual([
      { id: "RAG-002", criterion: "grounded", judge: false, human: true, judgeReason: "names the product", note: "Fine" },
    ]);
  });
});

describe("isTrusted", () => {
  const report = (n: number, kappa: number | null) => ({ judgeVersion: "judge-v1", passN: n, passKappa: kappa });

  it("REQ-JV-004: trusts the judge at 40 labels and kappa 0.6", () => {
    expect(MIN_LABELS).toBe(40);
    expect(MIN_KAPPA).toBe(0.6);
    expect(isTrusted(report(40, 0.6), "judge-v1")).toBe(true);
  });

  it("REQ-JV-004: does not trust it with too few labels or low kappa", () => {
    expect(isTrusted(report(39, 0.9), "judge-v1")).toBe(false);
    expect(isTrusted(report(50, 0.59), "judge-v1")).toBe(false);
    expect(isTrusted(report(50, null), "judge-v1")).toBe(false);
  });

  it("REQ-JV-005: does not trust agreement measured for another judge version", () => {
    expect(isTrusted(report(50, 0.9), "judge-v2")).toBe(false);
  });

  it("REQ-JV-004: does not trust a judge with no agreement report", () => {
    expect(isTrusted(null, "judge-v1")).toBe(false);
  });
});

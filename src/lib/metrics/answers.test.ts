import { describe, expect, it } from "vitest";
import { CaseResultSchema, checkAnswerBaseline, gradeAnswer, summarizeAnswers, type CaseResult } from "./answers.ts";

const answerable = { id: "RAG-001", kind: "answerable" as const, tags: ["lookup"], requirements: ["REQ-A-001"] };
const unanswerable = { id: "RAG-050", kind: "unanswerable" as const, tags: ["unanswerable"] };
const pass = { ok: true as const, verdict: { complete: true, grounded: true, missingFacts: [], unsupportedClaims: [], reason: "ok", pass: true } };

describe("gradeAnswer", () => {
  it("REQ-ANS-002: passes a cited, judged-correct answer", () => {
    const result = gradeAnswer(answerable, "Over 10 MB gets 413 [REQ-A-001].", ["REQ-A-001"], pass);
    expect(result).toMatchObject({ pass: true, failures: [], citationPrecision: 1, citationRecall: 1, unsupported: [] });
  });

  it("REQ-ANS-002: fails an answer with no citation", () => {
    expect(gradeAnswer(answerable, "Over 10 MB gets 413.", ["REQ-A-001"], pass).failures).toEqual(["no citation"]);
  });

  it("REQ-ANS-002: fails an unsupported citation", () => {
    expect(gradeAnswer(answerable, "413 [REQ-A-001] [REQ-A-009].", ["REQ-A-001"], pass).failures).toEqual([
      "cites REQ-A-009, which it was not shown",
    ]);
  });

  it("REQ-ANS-002: fails a wrong refusal", () => {
    const result = gradeAnswer(answerable, "The specs don't cover this.", ["REQ-A-001"], null);
    expect(result).toMatchObject({ pass: false, abstained: true, failures: ["refused an answerable question"] });
  });

  it("REQ-ANS-002: fails when the judge fails the answer, with its reason", () => {
    const fail = { ok: true as const, verdict: { ...pass.verdict, grounded: false, pass: false, reason: "Invents a 30-day limit." } };
    expect(gradeAnswer(answerable, "413 [REQ-A-001].", ["REQ-A-001"], fail).failures).toEqual(["judge: Invents a 30-day limit."]);
  });

  it("REQ-JUDGE-003: counts a judge error apart from a model failure", () => {
    const result = gradeAnswer(answerable, "413 [REQ-A-001].", ["REQ-A-001"], { ok: false, message: "not JSON" });
    expect(result).toMatchObject({ pass: false, judgeError: true, failures: ["judge error: not JSON"] });
  });

  it("REQ-ANS-002: passes an abstention on an unanswerable question with no judge", () => {
    expect(gradeAnswer(unanswerable, "The specs don't cover this.", [], null)).toMatchObject({ pass: true, abstained: true });
  });

  it("REQ-ANS-002: fails an answer to an unanswerable question", () => {
    expect(gradeAnswer(unanswerable, "Data is kept 30 days [REQ-A-001].", ["REQ-A-001"], null).failures).toEqual([
      "answered a question the specs don't cover",
    ]);
  });
});

const result = (overrides: Partial<CaseResult>): CaseResult => ({
  id: "RAG-001",
  kind: "answerable",
  tags: ["lookup"],
  pass: true,
  abstained: false,
  citationPrecision: 1,
  citationRecall: 1,
  unsupported: [],
  complete: true,
  grounded: true,
  judgeError: false,
  failures: [],
  ...overrides,
});

describe("summarizeAnswers", () => {
  const cases = [
    result({}),
    result({ id: "RAG-002", tags: ["paraphrase"], pass: false, grounded: false, citationPrecision: 0.5, unsupported: ["REQ-A-9"], failures: ["x"] }),
    result({ id: "RAG-003", tags: ["lookup"], pass: false, abstained: true, complete: null, grounded: null, citationPrecision: 0, citationRecall: 0, failures: ["refused"] }),
    result({ id: "RAG-050", kind: "unanswerable", tags: ["unanswerable"], abstained: true, complete: null, grounded: null, citationPrecision: null, citationRecall: null }),
    result({ id: "RAG-051", kind: "unanswerable", tags: ["unanswerable"], pass: false, complete: null, grounded: null, citationPrecision: null, citationRecall: null, failures: ["answered"] }),
  ];
  const summary = summarizeAnswers(cases);

  it("REQ-ANS-003: reports overall rates, rounded to 3 decimals", () => {
    expect(summary.overall).toEqual({
      cases: 5,
      passRate: 0.4,
      completeRate: 1,
      groundedRate: 0.5,
      citationPrecision: 0.5,
      citationRecall: 0.667,
      unsupportedCitations: 1,
      wrongRefusals: 1,
      wrongAnswersToUnanswerable: 1,
      judgeErrors: 0,
    });
  });

  it("REQ-ANS-003: reports each tag", () => {
    expect(summary.byTag["lookup"]).toMatchObject({ cases: 2, passRate: 0.5, wrongRefusals: 1 });
    expect(summary.byTag["unanswerable"]).toMatchObject({ cases: 2, passRate: 0.5, wrongAnswersToUnanswerable: 1 });
  });

  it("REQ-ANS-003: lists the failed cases with their reasons", () => {
    expect(summary.failed.map((f) => f.id)).toEqual(["RAG-002", "RAG-003", "RAG-051"]);
  });
});

describe("checkAnswerBaseline", () => {
  const baseline = {
    cases: 64,
    passRate: 0.8,
    completeRate: 0.9,
    groundedRate: 0.9,
    citationPrecision: 0.9,
    citationRecall: 0.8,
    unsupportedCitations: 1,
    wrongRefusals: 2,
    wrongAnswersToUnanswerable: 1,
    judgeErrors: 0,
  };

  it("REQ-ANS-004: allows a drop of up to 5 points", () => {
    expect(checkAnswerBaseline({ ...baseline, passRate: 0.75, groundedRate: 0.851 }, baseline, true)).toEqual({ failures: [], warnings: [] });
  });

  it("REQ-ANS-004: fails a drop of more than 5 points when the judge is trusted", () => {
    expect(checkAnswerBaseline({ ...baseline, completeRate: 0.84 }, baseline, true).failures).toEqual([
      "completeRate dropped from 0.9 to 0.84 (more than 5 points)",
    ]);
  });

  it("REQ-JV-004: only warns about judge-based rates while the judge is not trusted", () => {
    expect(checkAnswerBaseline({ ...baseline, completeRate: 0.84 }, baseline, false)).toEqual({
      failures: [],
      warnings: ["completeRate dropped from 0.9 to 0.84 (more than 5 points)"],
    });
  });

  it("REQ-ANS-004: fails any rise in unsupported citations or wrong answers to unanswerable questions, trusted or not", () => {
    expect(checkAnswerBaseline({ ...baseline, unsupportedCitations: 2, wrongAnswersToUnanswerable: 2 }, baseline, false).failures).toEqual([
      "unsupportedCitations rose from 1 to 2",
      "wrongAnswersToUnanswerable rose from 1 to 2",
    ]);
  });
});

describe("CaseResultSchema", () => {
  it("REQ-ANS-003: reads back a graded case from the Promptfoo output", () => {
    const graded = gradeAnswer(answerable, "413 [REQ-A-001].", ["REQ-A-001"], pass);
    expect(CaseResultSchema.parse(JSON.parse(JSON.stringify(graded)))).toEqual(graded);
  });
});

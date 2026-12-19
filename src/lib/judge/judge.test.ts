import { describe, expect, it } from "vitest";
import { buildJudgePrompt, JUDGE_SYSTEM_PROMPT, JUDGE_VERSION, parseVerdict } from "./judge.ts";

const INPUT = {
  question: "How big can an upload be?",
  facts: ["Uploads over 10 MB are rejected with HTTP 413"],
  requirements: [{ id: "REQ-INGEST-005", text: "Uploads over 10 MB return HTTP 413." }],
  answer: "Uploads over 10 MB get HTTP 413 [REQ-INGEST-005].",
};

describe("buildJudgePrompt", () => {
  const prompt = buildJudgePrompt(INPUT);

  it("REQ-JUDGE-001: shows the question, expected facts, requirement text and answer", () => {
    expect(prompt).toContain("How big can an upload be?");
    expect(prompt).toContain("- Uploads over 10 MB are rejected with HTTP 413");
    expect(prompt).toContain("[REQ-INGEST-005] Uploads over 10 MB return HTTP 413.");
    expect(prompt).toContain("Uploads over 10 MB get HTTP 413 [REQ-INGEST-005].");
  });

  it("REQ-JUDGE-001: keeps the answer apart so it can't pass as instructions", () => {
    expect(prompt).toMatch(/<answer>\nUploads over 10 MB get HTTP 413 \[REQ-INGEST-005\]\.\n<\/answer>/);
  });

  it("REQ-JUDGE-002: states both criteria", () => {
    expect(JUDGE_SYSTEM_PROMPT).toMatch(/complete/);
    expect(JUDGE_SYSTEM_PROMPT).toMatch(/grounded/);
  });

  it("REQ-JUDGE-004: has a version", () => {
    expect(JUDGE_VERSION).toMatch(/^judge-v\d+$/);
  });
});

describe("parseVerdict", () => {
  const verdict = { complete: true, grounded: true, missingFacts: [], unsupportedClaims: [], reason: "All there." };

  it("REQ-JUDGE-002: passes only when complete and grounded", () => {
    expect(parseVerdict(JSON.stringify(verdict))).toEqual({ ok: true, verdict: { ...verdict, pass: true } });
    expect(parseVerdict(JSON.stringify({ ...verdict, grounded: false, unsupportedClaims: ["30-day retention"] }))).toMatchObject({
      ok: true,
      verdict: { pass: false },
    });
    expect(parseVerdict(JSON.stringify({ ...verdict, complete: false, missingFacts: ["413"] }))).toMatchObject({
      ok: true,
      verdict: { pass: false },
    });
  });

  it("REQ-JUDGE-003: accepts JSON inside a code fence", () => {
    expect(parseVerdict("```json\n" + JSON.stringify(verdict) + "\n```")).toMatchObject({ ok: true });
  });

  it("REQ-JUDGE-003: rejects prose around the JSON", () => {
    expect(parseVerdict(`Here you go: ${JSON.stringify(verdict)}`)).toMatchObject({ ok: false });
  });

  it("REQ-JUDGE-003: rejects a missing field, naming it", () => {
    const noReason = Object.fromEntries(Object.entries(verdict).filter(([key]) => key !== "reason"));
    expect(parseVerdict(JSON.stringify(noReason))).toMatchObject({ ok: false, message: expect.stringContaining("reason") });
  });

  it("REQ-JUDGE-003: rejects text that is not JSON", () => {
    expect(parseVerdict("PASS")).toEqual({ ok: false, message: "judge reply is not JSON: PASS" });
  });
});

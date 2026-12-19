import { describe, expect, it } from "vitest";
import { ABSTAIN, ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from "./prompt.ts";

const CHUNKS = [
  { id: "REQ-INGEST-005", area: "INGEST", section: "Ingest", text: "Uploads over 10 MB return HTTP 413." },
  { id: "REQ-INGEST-001", area: "INGEST", section: "Ingest", text: "A wrong token returns HTTP 401." },
];

describe("buildAnswerPrompt", () => {
  const prompt = buildAnswerPrompt("How big can an upload be?", CHUNKS);

  it("REQ-RAG-004: includes every retrieved chunk labelled with its ID", () => {
    expect(prompt).toContain("[REQ-INGEST-005] (Ingest) Uploads over 10 MB return HTTP 413.");
    expect(prompt).toContain("[REQ-INGEST-001] (Ingest) A wrong token returns HTTP 401.");
  });

  it("REQ-RAG-004: asks for answers only from the chunks, with bracketed citations", () => {
    expect(prompt).toMatch(/only from the requirements below/i);
    expect(prompt).toContain("[REQ-AREA-NNN]");
  });

  it("REQ-RAG-004: gives the exact abstention sentence", () => {
    expect(ABSTAIN).toBe("The specs don't cover this.");
    expect(prompt).toContain(`reply with exactly: ${ABSTAIN}`);
  });

  it("REQ-RAG-004: ends with the question", () => {
    expect(prompt.trimEnd().endsWith("Question: How big can an upload be?")).toBe(true);
  });

  it("REQ-RAG-004: says so when nothing was retrieved", () => {
    expect(buildAnswerPrompt("Dark mode?", [])).toContain("(no requirements matched)");
  });
});

describe("ANSWER_SYSTEM_PROMPT", () => {
  it("REQ-RAG-004: keeps the model to the requirements in the message", () => {
    expect(ANSWER_SYSTEM_PROMPT).toMatch(/only from the requirements/i);
  });
});

import { describe, expect, it } from "vitest";
import { stem, tokenize } from "./tokenize.ts";

describe("tokenize", () => {
  it("REQ-RAG-002: lowercases, splits words and drops common words", () => {
    expect(tokenize("What is the Flaky Score of a test?")).toEqual(["flaky", "score", "test"]);
  });

  it("REQ-RAG-002: keeps numbers as written", () => {
    expect(tokenize("Uploads over 10 MB return HTTP 413")).toEqual(["upload", "10", "mb", "return", "http", "413"]);
  });

  it("REQ-RAG-002: splits on punctuation such as hyphens and slashes", () => {
    expect(tokenize("data-testid /api/runs")).toEqual(["data", "testid", "api", "run"]);
  });

  it("REQ-RAG-002: drops single letters", () => {
    expect(tokenize("a b c token")).toEqual(["token"]);
  });
});

describe("stem", () => {
  it("REQ-RAG-002: strips -ing, -ed, -es and -s from long enough words", () => {
    expect([stem("uploading"), stem("loaded"), stem("codes"), stem("results")]).toEqual(["upload", "load", "cod", "result"]);
  });

  it("REQ-RAG-002: leaves short words and -ss, -us, -is endings alone", () => {
    expect([stem("runs"), stem("class"), stem("status"), stem("analysis")]).toEqual(["run", "class", "status", "analysis"]);
  });
});

import { describe, expect, it } from "vitest";
import { normalizeForQuote, quoteProblem } from "./quote.ts";

const TEXT = "Uploads over **10 MB** return HTTP `413`. A missing   token returns HTTP 401.";

describe("normalizeForQuote", () => {
  it("REQ-DATA-004: drops emphasis and code marks, folds case and whitespace", () => {
    expect(normalizeForQuote("  Uploads over **10 MB**\n return `413` ")).toBe("uploads over 10 mb return 413");
  });
});

describe("quoteProblem", () => {
  it("REQ-DATA-004: accepts a quote found in the requirement text", () => {
    expect(quoteProblem("uploads over 10 MB return http 413", TEXT)).toBeUndefined();
  });

  it("REQ-DATA-004: accepts a quote across collapsed whitespace", () => {
    expect(quoteProblem("A missing token returns", TEXT)).toBeUndefined();
  });

  it("REQ-DATA-004: rejects a quote that is not in the text", () => {
    expect(quoteProblem("Uploads over 20 MB return HTTP 413", TEXT)).toMatch(/not found in the requirement text/);
  });

  it("REQ-DATA-004: rejects a quote shorter than three words", () => {
    expect(quoteProblem("HTTP 413", TEXT)).toMatch(/at least 3 words/);
  });
});

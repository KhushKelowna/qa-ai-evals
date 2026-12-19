import { describe, expect, it } from "vitest";
import { buildIndex, search } from "./bm25.ts";
import type { Chunk } from "./chunks.ts";

const chunk = (id: string, text: string, section = "Ingest"): Chunk => ({ id, area: "X", section, text });

const CHUNKS = [
  chunk("REQ-X-001", "Uploads over 10 MB return HTTP 413."),
  chunk("REQ-X-002", "A missing or wrong token returns HTTP 401."),
  chunk("REQ-X-003", "Only passed and failed results count.", "Flaky score"),
  chunk("REQ-X-004", "Skipped results are ignored by the score.", "Flaky score"),
];

describe("search", () => {
  const index = buildIndex(CHUNKS);

  it("REQ-RAG-003: ranks the chunk that shares the rarest terms first", () => {
    expect(search(index, "What happens when the upload is over 10 MB?")[0]?.id).toBe("REQ-X-001");
  });

  it("REQ-RAG-002: matches word forms through stemming", () => {
    expect(search(index, "uploading a big file")[0]?.id).toBe("REQ-X-001");
  });

  it("REQ-RAG-002: searches the section heading as well as the text", () => {
    const ids = search(index, "flaky").map((r) => r.id);
    expect(ids).toEqual(["REQ-X-003", "REQ-X-004"]);
  });

  it("REQ-RAG-003: returns at most k results, best first", () => {
    const results = search(index, "results HTTP score", 2);
    expect(results).toHaveLength(2);
    expect(results[0]?.score).toBeGreaterThanOrEqual(results[1]?.score ?? 0);
  });

  it("REQ-RAG-003: defaults to 5 results", () => {
    const many = buildIndex(Array.from({ length: 8 }, (_, i) => chunk(`REQ-Y-00${i}`, "same words here")));
    expect(search(many, "same words")).toHaveLength(5);
  });

  it("REQ-RAG-003: leaves out chunks with no shared term", () => {
    expect(search(index, "dark mode theme")).toEqual([]);
  });

  it("REQ-RAG-003: keeps spec order on ties, so results repeat", () => {
    const tied = buildIndex([chunk("REQ-Z-002", "alpha beta"), chunk("REQ-Z-001", "alpha beta")]);
    expect(search(tied, "alpha").map((r) => r.id)).toEqual(["REQ-Z-002", "REQ-Z-001"]);
  });

  it("REQ-RAG-002: gives a higher score to a term that appears more often, saturating", () => {
    const idx = buildIndex([chunk("REQ-A-001", "token token token"), chunk("REQ-A-002", "token other words")]);
    const [first, second] = search(idx, "token");
    expect(first?.id).toBe("REQ-A-001");
    expect((first?.score ?? 0) / (second?.score ?? 1)).toBeLessThan(3);
  });
});

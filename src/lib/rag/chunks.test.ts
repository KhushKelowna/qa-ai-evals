import { describe, expect, it } from "vitest";
import { parseSpec } from "../sources/parse-spec.ts";
import { chunksFrom } from "./chunks.ts";

const REQUIREMENTS = parseSpec(
  `# Ingest

## Limits

- **REQ-INGEST-005:** Uploads over 10 MB return HTTP 413.
- **REQ-INGEST-009:** **Withdrawn** Replaced.
`,
  "01-ingest.md",
);

describe("chunksFrom", () => {
  it("REQ-RAG-001: makes one chunk per requirement with ID, area, section and text", () => {
    expect(chunksFrom(REQUIREMENTS)).toEqual([
      { id: "REQ-INGEST-005", area: "INGEST", section: "Limits", text: "Uploads over 10 MB return HTTP 413." },
    ]);
  });

  it("REQ-RAG-001: leaves out withdrawn requirements", () => {
    expect(chunksFrom(REQUIREMENTS).map((c) => c.id)).not.toContain("REQ-INGEST-009");
  });
});

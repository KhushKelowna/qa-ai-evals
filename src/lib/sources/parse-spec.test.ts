// Ported from spec-to-test-cases (src/lib/specs/parse-spec.test.ts), so both repos read specs the same way.
import { describe, expect, it } from "vitest";
import { findDuplicateIds, parseSpec } from "./parse-spec.ts";

const SPEC = `# Ingest

Intro paragraph that is not a requirement.

- **REQ-INGEST-001:** A CI job can upload a report with \`POST /api/runs\`.
  A missing or wrong token returns HTTP 401.
- **REQ-INGEST-002:** Supported formats: JUnit XML.

## Mapping results

- **REQ-INGEST-010:** A test is identified by its suite and name.
- **REQ-INGEST-099:** **Withdrawn** Replaced by REQ-INGEST-010.
- A plain bullet that is not a requirement.
`;

describe("parseSpec", () => {
  it("REQ-SRC-003: parses bold-ID list items and ignores other text", () => {
    const reqs = parseSpec(SPEC, "01-ingest.md");
    expect(reqs.map((r) => r.id)).toEqual([
      "REQ-INGEST-001",
      "REQ-INGEST-002",
      "REQ-INGEST-010",
      "REQ-INGEST-099",
    ]);
  });

  it("REQ-SRC-003: joins a requirement that wraps over several lines", () => {
    const [first] = parseSpec(SPEC, "01-ingest.md");
    expect(first?.text).toBe(
      "A CI job can upload a report with `POST /api/runs`. A missing or wrong token returns HTTP 401.",
    );
  });

  it("REQ-SRC-003: stops a requirement at a blank line", () => {
    const reqs = parseSpec("- **REQ-A-001:** One.\n\nNot part of it.\n", "a.md");
    expect(reqs[0]?.text).toBe("One.");
  });

  it("REQ-SRC-003: keeps area, file, line and section", () => {
    const reqs = parseSpec(SPEC, "01-ingest.md");
    expect(reqs[0]).toMatchObject({
      area: "INGEST",
      file: "01-ingest.md",
      line: 5,
      section: "Ingest",
      withdrawn: false,
    });
    expect(reqs[2]).toMatchObject({ id: "REQ-INGEST-010", line: 11, section: "Mapping results" });
  });

  it("REQ-SRC-003: reads multi-word areas", () => {
    const [req] = parseSpec("- **REQ-READ-API-001:** Text.", "x.md");
    expect(req?.area).toBe("READ-API");
  });

  it("REQ-SRC-003: marks withdrawn requirements", () => {
    const withdrawn = parseSpec(SPEC, "01-ingest.md").find((r) => r.id === "REQ-INGEST-099");
    expect(withdrawn?.withdrawn).toBe(true);
  });

  it("REQ-SRC-003: returns nothing for a file with no requirements", () => {
    expect(parseSpec("# Title\n\nJust prose.\n", "x.md")).toEqual([]);
  });
});

describe("findDuplicateIds", () => {
  it("REQ-SRC-003: reports an ID used twice, naming both places", () => {
    const reqs = [
      ...parseSpec("- **REQ-A-001:** One.", "a.md"),
      ...parseSpec("\n- **REQ-A-001:** Again.", "b.md"),
      ...parseSpec("- **REQ-A-002:** Fine.", "c.md"),
    ];
    expect(findDuplicateIds(reqs)).toEqual(["REQ-A-001 is defined more than once: a.md:1, b.md:2"]);
  });

  it("REQ-SRC-003: returns no errors when IDs are unique", () => {
    expect(findDuplicateIds(parseSpec(SPEC, "01-ingest.md"))).toEqual([]);
  });
});

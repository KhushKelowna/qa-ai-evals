import { describe, expect, it } from "vitest";
import { parseSpec } from "../sources/parse-spec.ts";
import type { DesignedCase } from "../sources/designed-cases.ts";
import { checkSpecQuestions, checkTestDesign, summarizeSpecQuestions, summarizeTestDesign } from "./validate.ts";

const REQUIREMENTS = [
  ...parseSpec(
    `# Ingest
- **REQ-INGEST-005:** Uploads over 10 MB return HTTP 413.
- **REQ-INGEST-009:** **Withdrawn** Replaced.
`,
    "01-ingest.md",
  ),
  ...parseSpec(
    `# Score
- **REQ-SCORE-002:** A test needs at least 5 counted results in the window before it gets a score.
`,
    "02-flaky-score.md",
  ),
];

const answerable = (overrides: Record<string, unknown> = {}) => ({
  id: "RAG-001",
  question: "How big can an upload be?",
  kind: "answerable",
  tags: ["lookup"],
  requirements: ["REQ-INGEST-005"],
  facts: ["Uploads over 10 MB are rejected with HTTP 413"],
  evidence: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 10 MB" }],
  ...overrides,
});

const unanswerable = (overrides: Record<string, unknown> = {}) => ({
  id: "RAG-002",
  question: "How long is data kept?",
  kind: "unanswerable",
  tags: ["unanswerable"],
  reason: "The specs set no retention period.",
  ...overrides,
});

const questions = (...items: unknown[]) => ({ dataset: "spec-questions", description: "d", items });
const messages = (result: { problems: { itemId: string; message: string }[] }) =>
  result.problems.map((p) => `${p.itemId}: ${p.message}`);

describe("checkSpecQuestions", () => {
  it("REQ-DATA-003: accepts a grounded answerable and an unanswerable question", () => {
    const result = checkSpecQuestions(questions(answerable(), unanswerable()), REQUIREMENTS);
    expect(result.problems).toEqual([]);
    expect(result.items.map((i) => i.id)).toEqual(["RAG-001", "RAG-002"]);
  });

  it("REQ-DATA-001: reports a schema problem with the item ID and path", () => {
    const result = checkSpecQuestions(questions(answerable({ facts: [] })), REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringMatching(/^RAG-001: facts: /)]);
  });

  it("REQ-DATA-001: reports a broken file without item IDs", () => {
    const result = checkSpecQuestions({ dataset: "spec-questions", description: "d" }, REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringMatching(/^-: items: /)]);
  });

  it("REQ-DATA-001: names an item without an ID by its position", () => {
    const result = checkSpecQuestions(questions({ question: "Q?" }), REQUIREMENTS);
    expect(messages(result)[0]).toMatch(/^items\[0\]: /);
  });

  it("REQ-DATA-002: rejects a malformed ID", () => {
    const result = checkSpecQuestions(questions(answerable({ id: "RAG-1" })), REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringContaining("id: ")]);
  });

  it("REQ-DATA-002: rejects the wrong prefix", () => {
    const result = checkSpecQuestions(questions(answerable({ id: "TD-001" })), REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringContaining("RAG-")]);
  });

  it("REQ-DATA-002: rejects a duplicate ID", () => {
    const result = checkSpecQuestions(questions(answerable(), unanswerable({ id: "RAG-001" })), REQUIREMENTS);
    expect(messages(result)).toEqual(["RAG-001: ID is used more than once"]);
  });

  it("REQ-DATA-003: an answerable question needs evidence", () => {
    const result = checkSpecQuestions(questions(answerable({ evidence: [] })), REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringMatching(/^RAG-001: evidence: /)]);
  });

  it("REQ-DATA-004: rejects a quote that is not in the requirement", () => {
    const result = checkSpecQuestions(
      questions(answerable({ evidence: [{ requirement: "REQ-INGEST-005", quote: "Uploads over 20 MB" }] })),
      REQUIREMENTS,
    );
    expect(messages(result)).toEqual([
      'RAG-001: evidence REQ-INGEST-005: quote "Uploads over 20 MB" was not found in the requirement text',
    ]);
  });

  it("REQ-DATA-004: evidence must name a listed requirement", () => {
    const result = checkSpecQuestions(
      questions(
        answerable({
          requirements: ["REQ-INGEST-005"],
          evidence: [{ requirement: "REQ-SCORE-002", quote: "at least 5 counted results" }],
        }),
      ),
      REQUIREMENTS,
    );
    expect(messages(result)).toEqual(["RAG-001: evidence REQ-SCORE-002 is not in the question's requirements"]);
  });

  it("REQ-DATA-005: an unanswerable question cannot list requirements", () => {
    const result = checkSpecQuestions(questions(unanswerable({ requirements: ["REQ-INGEST-005"] })), REQUIREMENTS);
    expect(messages(result)).toEqual([expect.stringMatching(/^RAG-002: /)]);
  });

  it("REQ-DATA-006: rejects an unknown requirement", () => {
    const result = checkSpecQuestions(
      questions(answerable({ requirements: ["REQ-INGEST-005", "REQ-INGEST-404"] })),
      REQUIREMENTS,
    );
    expect(messages(result)).toEqual(["RAG-001: REQ-INGEST-404 is not in the pinned specs"]);
  });

  it("REQ-DATA-006: rejects a withdrawn requirement", () => {
    const result = checkSpecQuestions(
      questions(answerable({ requirements: ["REQ-INGEST-005", "REQ-INGEST-009"] })),
      REQUIREMENTS,
    );
    expect(messages(result)).toEqual(["RAG-001: REQ-INGEST-009 is withdrawn"]);
  });
});

describe("summarizeSpecQuestions", () => {
  it("REQ-DATA-007: reports a spec area with no question", () => {
    const { items } = checkSpecQuestions(questions(answerable(), unanswerable()), REQUIREMENTS);
    const summary = summarizeSpecQuestions(items, REQUIREMENTS);
    expect(summary).toMatchObject({ answerable: 1, unanswerable: 1, areasCovered: ["INGEST"], areasMissing: ["SCORE"] });
    expect(summary.problems).toEqual(["no question covers spec area SCORE"]);
  });

  it("REQ-DATA-007: needs at least 15% unanswerable questions", () => {
    const items = checkSpecQuestions(
      questions(
        answerable(),
        answerable({
          id: "RAG-003",
          requirements: ["REQ-SCORE-002"],
          evidence: [{ requirement: "REQ-SCORE-002", quote: "at least 5 counted results" }],
        }),
      ),
      REQUIREMENTS,
    ).items;
    expect(summarizeSpecQuestions(items, REQUIREMENTS).problems).toEqual([
      "0% of questions are unanswerable; at least 15% must be",
    ]);
  });

  it("REQ-DATA-007: passes with every area covered and enough unanswerable questions", () => {
    const items = checkSpecQuestions(
      questions(
        answerable(),
        answerable({
          id: "RAG-003",
          requirements: ["REQ-SCORE-002"],
          evidence: [{ requirement: "REQ-SCORE-002", quote: "at least 5 counted results" }],
        }),
        unanswerable(),
      ),
      REQUIREMENTS,
    ).items;
    expect(summarizeSpecQuestions(items, REQUIREMENTS).problems).toEqual([]);
  });
});

const CASES: DesignedCase[] = [
  { id: "TC-SCORE-003", title: "Four counted results", requirements: ["REQ-SCORE-002"], status: "approved", file: "score.yaml" },
  { id: "TC-SCORE-004", title: "Five counted results", requirements: ["REQ-SCORE-002"], status: "draft", file: "score.yaml" },
  { id: "TC-INGEST-001", title: "Big upload", requirements: ["REQ-INGEST-005"], status: "draft", file: "ingest.yaml" },
];

const design = (...items: unknown[]) => ({ dataset: "test-design", description: "d", items });
const designItem = (overrides: Record<string, unknown> = {}) => ({
  id: "TD-001",
  requirement: "REQ-SCORE-002",
  referenceCases: ["TC-SCORE-003", "TC-SCORE-004"],
  mustCover: [{ behaviour: "Four counted results give no score", quote: "at least 5 counted results" }],
  ...overrides,
});

describe("checkTestDesign", () => {
  it("REQ-DATA-008: accepts an item whose reference cases trace its requirement", () => {
    const result = checkTestDesign(design(designItem()), REQUIREMENTS, CASES);
    expect(result.problems).toEqual([]);
  });

  it("REQ-DATA-002: needs the TD prefix", () => {
    const result = checkTestDesign(design(designItem({ id: "RAG-001" })), REQUIREMENTS, CASES);
    expect(messages(result)).toEqual([expect.stringContaining("TD-")]);
  });

  it("REQ-DATA-006: rejects an unknown requirement", () => {
    const result = checkTestDesign(design(designItem({ requirement: "REQ-SCORE-999", mustCover: [] })), REQUIREMENTS, CASES);
    expect(messages(result)).toContain("TD-001: REQ-SCORE-999 is not in the pinned specs");
  });

  it("REQ-DATA-008: rejects a reference case that does not exist", () => {
    const result = checkTestDesign(design(designItem({ referenceCases: ["TC-SCORE-404"] })), REQUIREMENTS, CASES);
    expect(messages(result)).toEqual(["TD-001: reference case TC-SCORE-404 is not in the pinned designed cases"]);
  });

  it("REQ-DATA-008: rejects a reference case that traces another requirement", () => {
    const result = checkTestDesign(design(designItem({ referenceCases: ["TC-INGEST-001"] })), REQUIREMENTS, CASES);
    expect(messages(result)).toEqual(["TD-001: reference case TC-INGEST-001 does not trace REQ-SCORE-002"]);
  });

  it("REQ-DATA-009: rejects a mustCover quote that is not in the requirement", () => {
    const result = checkTestDesign(
      design(designItem({ mustCover: [{ behaviour: "b", quote: "at least 6 counted results" }] })),
      REQUIREMENTS,
      CASES,
    );
    expect(messages(result)).toEqual([
      'TD-001: mustCover "b": quote "at least 6 counted results" was not found in the requirement text',
    ]);
  });

  it("REQ-DATA-002: rejects two items for the same ID", () => {
    const result = checkTestDesign(design(designItem(), designItem()), REQUIREMENTS, CASES);
    expect(messages(result)).toEqual(["TD-001: ID is used more than once"]);
  });
});

describe("summarizeTestDesign", () => {
  it("REQ-VAL-002: counts reference cases by review status", () => {
    const { items } = checkTestDesign(design(designItem()), REQUIREMENTS, CASES);
    expect(summarizeTestDesign(items, CASES)).toEqual({ items: 1, referenceCases: 2, byStatus: { approved: 1, draft: 1 } });
  });
});

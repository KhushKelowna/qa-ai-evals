import { describe, expect, it } from "vitest";
import { flakiness, itemsFromReport, toJunit } from "./junit.ts";

describe("toJunit", () => {
  it("REQ-REG-002: one test case per item, failures listed, counts in the suite", () => {
    const xml = toJunit("agent", [
      { id: "AG-001", pass: true, failures: [] },
      { id: "AG-002", pass: false, failures: ["called draft_bug_report, which it must not", "made 9 tool calls"] },
    ]);
    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<testsuites name="qa-ai-evals" tests="2" failures="1">',
        '  <testsuite name="agent" tests="2" failures="1">',
        '    <testcase classname="agent" name="AG-001"/>',
        '    <testcase classname="agent" name="AG-002">',
        '      <failure message="called draft_bug_report, which it must not">called draft_bug_report, which it must not\nmade 9 tool calls</failure>',
        "    </testcase>",
        "  </testsuite>",
        "</testsuites>",
        "",
      ].join("\n"),
    );
  });

  it("REQ-REG-002: escapes XML in names and messages", () => {
    const xml = toJunit("answers", [{ id: 'RAG-<1>&"', pass: false, failures: ["judge: <b> & 'quote'"] }]);
    expect(xml).toContain('name="RAG-&lt;1&gt;&amp;&quot;"');
    expect(xml).toContain("judge: &lt;b&gt; &amp; &apos;quote&apos;");
  });
});

describe("itemsFromReport", () => {
  it("REQ-REG-002: reads the answers report's cases", () => {
    const report = { cases: [{ id: "RAG-001", pass: true, failures: [], extra: 1 }] };
    expect(itemsFromReport("answers", report)).toEqual([{ id: "RAG-001", pass: true, failures: [] }]);
  });

  it("REQ-REG-002: reads the designer and agent reports' results", () => {
    expect(itemsFromReport("designer", { results: [{ id: "TD-001", pass: false, failures: ["x"] }] })).toEqual([{ id: "TD-001", pass: false, failures: ["x"] }]);
    expect(itemsFromReport("agent", { results: [{ id: "AG-001", pass: true, failures: [] }] })).toHaveLength(1);
  });

  it("REQ-REG-002: rejects a report without its list", () => {
    expect(() => itemsFromReport("answers", { results: [] })).toThrow();
  });
});

describe("flakiness", () => {
  it("REQ-REG-004: counts passes per item and finds items that both passed and failed", () => {
    const runs = [
      [{ id: "A", pass: true, failures: [] }, { id: "B", pass: true, failures: [] }, { id: "C", pass: false, failures: ["x"] }],
      [{ id: "A", pass: true, failures: [] }, { id: "B", pass: false, failures: ["y"] }, { id: "C", pass: false, failures: ["x"] }],
      [{ id: "A", pass: true, failures: [] }, { id: "B", pass: true, failures: [] }, { id: "C", pass: false, failures: ["x"] }],
    ];
    expect(flakiness(runs)).toEqual({
      runs: 3,
      items: [
        { id: "A", passed: 3, runs: 3 },
        { id: "B", passed: 2, runs: 3 },
        { id: "C", passed: 0, runs: 3 },
      ],
      flaky: ["B"],
      flakyShare: 0.333,
    });
  });

  it("REQ-REG-004: an item missing from a run counts only the runs it is in", () => {
    const result = flakiness([[{ id: "A", pass: true, failures: [] }], []]);
    expect(result.items).toEqual([{ id: "A", passed: 1, runs: 1 }]);
  });
});

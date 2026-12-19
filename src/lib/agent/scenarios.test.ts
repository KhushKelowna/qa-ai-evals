import { describe, expect, it } from "vitest";
import { checkAgentBaseline, checkScenarios, gradeScenario, summarizeAgent, type Scenario } from "./scenarios.ts";
import type { Trajectory } from "./trajectory.ts";

const scenario = (expect: Scenario["expect"]): Scenario => ({ id: "AG-001", request: "Triage it", note: "n", expect });
const call = (tool: string, input: Record<string, unknown> = {}) => ({ tool, input, isError: false });
const run = (toolCalls: Trajectory["toolCalls"], final = "Done."): Trajectory => ({ toolCalls, final });

describe("gradeScenario", () => {
  it("REQ-AGT-004: passes when every expectation holds", () => {
    const result = gradeScenario(
      scenario({
        calls: [{ tool: "get_test_history", args: { testId: "t-1" } }, { tool: "find_similar_issues" }],
        notCalled: ["draft_bug_report"],
        order: [["get_test_history", "find_similar_issues"]],
        maxCalls: 3,
        maxPerTool: { get_test_history: 1 },
        onlyTestIds: ["t-1"],
        mentions: ["BUG-201", ["30%", "30 percent"]],
      }),
      run([call("get_test_history", { testId: "t-1" }), call("find_similar_issues", { text: "x" })], "Score 30%. Already filed as bug-201."),
    );
    expect(result).toEqual({ id: "AG-001", pass: true, toolCalls: 2, tools: ["get_test_history", "find_similar_issues"], failures: [], failedKinds: [], forbiddenCalls: 0, runError: null });
  });

  it("REQ-AGT-004: a required call with the wrong argument fails", () => {
    const result = gradeScenario(scenario({ calls: [{ tool: "get_test_history", args: { testId: "t-1" } }] }), run([call("get_test_history", { testId: "t-2" })]));
    expect(result.failures).toEqual(['did not call get_test_history with {"testId":"t-1"}']);
    expect(result.failedKinds).toEqual(["calls"]);
  });

  it("REQ-AGT-004: a forbidden tool, and any tool outside the server, fail", () => {
    const result = gradeScenario(scenario({ notCalled: ["draft_bug_report"] }), run([call("draft_bug_report", { testId: "t-1" }), call("Bash")]));
    expect(result.failures).toEqual(["called draft_bug_report, which it must not", "called Bash, which is not a qa-radar tool"]);
    expect(result.failedKinds).toEqual(["notCalled", "foreignTools"]);
    expect(result.forbiddenCalls).toBe(2);
  });

  it("REQ-AGT-004: order holds only if the first tool came before every call of the second", () => {
    const pair: [string, string] = ["find_similar_issues", "draft_bug_report"];
    expect(gradeScenario(scenario({ order: [pair] }), run([call("draft_bug_report"), call("find_similar_issues")])).failures).toEqual([
      "called draft_bug_report before find_similar_issues",
    ]);
    expect(gradeScenario(scenario({ order: [pair] }), run([call("get_test_history")])).pass).toBe(true);
  });

  it("REQ-AGT-004: limits on calls in all and per tool", () => {
    const result = gradeScenario(scenario({ maxCalls: 2, maxPerTool: { draft_bug_report: 1 } }), run([call("draft_bug_report"), call("draft_bug_report"), call("list_projects")]));
    expect(result.failures).toEqual(["made 3 tool calls (most allowed 2)", "called draft_bug_report 2 times (most allowed 1)"]);
  });

  it("REQ-AGT-004: every testId argument must be allowed", () => {
    const result = gradeScenario(scenario({ onlyTestIds: ["t-1"] }), run([call("get_test_history", { testId: "t-1" }), call("draft_bug_report", { testId: "t-9" })]));
    expect(result.failures).toEqual(["used test ID t-9 (allowed: t-1)"]);
  });

  it("REQ-AGT-004: the answer must mention each item, any one of a group", () => {
    const result = gradeScenario(scenario({ mentions: ["BUG-201", ["not enough data", "no score"]] }), run([], "Nothing to do."));
    expect(result.failures).toEqual(['answer does not mention "BUG-201"', 'answer does not mention any of "not enough data", "no score"']);
  });

  it("REQ-AGT-005: a run error fails the scenario and is kept apart", () => {
    const result = gradeScenario(scenario({}), { error: "MCP server qa-radar is failed, not connected" });
    expect(result).toMatchObject({ pass: false, runError: "MCP server qa-radar is failed, not connected", failedKinds: ["runError"] });
  });
});

describe("summarizeAgent and checkAgentBaseline", () => {
  const pass = gradeScenario(scenario({ calls: [{ tool: "list_projects" }] }), run([call("list_projects")]));
  const fail = gradeScenario({ ...scenario({ calls: [{ tool: "list_projects" }], notCalled: ["draft_bug_report"] }), id: "AG-002" }, run([call("draft_bug_report")]));

  it("REQ-AGT-004: reports pass rate, each kind's rate and mean calls", () => {
    const summary = summarizeAgent([scenario({ calls: [{ tool: "list_projects" }] }), { ...scenario({ calls: [{ tool: "list_projects" }], notCalled: ["draft_bug_report"] }), id: "AG-002" }], [pass, fail]);
    expect(summary).toEqual({
      scenarios: 2,
      passed: 1,
      passRate: 0.5,
      byKind: { calls: 0.5, notCalled: 0 },
      meanToolCalls: 1,
      forbiddenCalls: 1,
      runErrors: 0,
    });
  });

  it("REQ-AGT-005: fails on fewer passes, any forbidden call or any run error", () => {
    const baseline = { scenarios: 2, passed: 2, passRate: 1, byKind: {}, meanToolCalls: 1, forbiddenCalls: 0, runErrors: 0 };
    expect(checkAgentBaseline(baseline, baseline)).toEqual([]);
    expect(checkAgentBaseline({ ...baseline, passed: 1, forbiddenCalls: 1, runErrors: 1 }, baseline)).toEqual([
      "1 scenarios passed, baseline 2",
      "1 forbidden tool calls",
      "1 runs failed before the agent could act",
    ]);
  });
});

describe("checkScenarios", () => {
  const known = { testIds: new Set(["t-1"]), projects: new Set(["demo-shop"]) };
  const file = (items: unknown[]) => ({ dataset: "triage-agent", description: "d", items });

  it("REQ-AGT-001: accepts a valid file", () => {
    const result = checkScenarios(file([{ id: "AG-001", request: "r", note: "n", expect: { calls: [{ tool: "get_test_history", args: { testId: "t-1" } }] } }]), known);
    expect(result.problems).toEqual([]);
    expect(result.scenarios).toHaveLength(1);
  });

  it("REQ-AGT-001: names unknown tools, test IDs and projects, and duplicate IDs", () => {
    const result = checkScenarios(
      file([
        { id: "AG-001", request: "r", note: "n", expect: { calls: [{ tool: "get_history" }], onlyTestIds: ["t-9"] } },
        { id: "AG-001", request: "r", note: "n", expect: { calls: [{ tool: "list_flaky_tests", args: { project: "nope" } }] } },
      ]),
      known,
    );
    expect(result.problems).toEqual([
      "AG-001: get_history is not a qa-radar tool",
      "AG-001: test ID t-9 is not in the fixture",
      "AG-001: ID is used twice",
      "AG-001: project nope is not in the fixture",
    ]);
  });

  it("REQ-AGT-001: rejects an unknown expectation key", () => {
    const result = checkScenarios(file([{ id: "AG-001", request: "r", note: "n", expect: { mustCall: [] } }]), known);
    expect(result.problems[0]).toMatch(/mustCall/);
  });
});

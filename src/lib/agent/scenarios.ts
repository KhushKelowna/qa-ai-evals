/** Triage agent scenarios and how a trajectory is graded against them (REQ-AGT-001, 004, 005). */
import { z } from "zod";
import { TRIAGE_TOOL_NAMES, type Trajectory } from "./trajectory.ts";

const tool = z.string().min(1);
const text = z.string().trim().min(1);

const ExpectSchema = z.strictObject({
  calls: z.array(z.strictObject({ tool, args: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional() })).optional(),
  notCalled: z.array(tool).optional(),
  order: z.array(z.tuple([tool, tool])).optional(),
  maxCalls: z.number().int().min(1).optional(),
  maxPerTool: z.record(z.string(), z.number().int().min(0)).optional(),
  onlyTestIds: z.array(z.string()).min(1).optional(),
  mentions: z.array(z.union([text, z.array(text).min(2)])).optional(),
});

export const ScenarioSchema = z.strictObject({
  id: z.string().regex(/^AG-\d{3}$/, "must be AG- and three digits"),
  request: text,
  note: text,
  expect: ExpectSchema,
});

export type Scenario = z.infer<typeof ScenarioSchema>;
type Kind = keyof Scenario["expect"] | "foreignTools" | "runError";

const KNOWN_TOOLS: ReadonlySet<string> = new Set(TRIAGE_TOOL_NAMES);

export function checkScenarios(data: unknown, known: { testIds: ReadonlySet<string>; projects: ReadonlySet<string> }): { scenarios: Scenario[]; problems: string[] } {
  const file = z.strictObject({ dataset: z.literal("triage-agent"), description: text, items: z.array(z.unknown()).min(1) }).safeParse(data);
  if (!file.success) return { scenarios: [], problems: file.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  const scenarios: Scenario[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  file.data.items.forEach((item, index) => {
    const parsed = ScenarioSchema.safeParse(item);
    if (!parsed.success) {
      problems.push(`item ${index + 1}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      return;
    }
    const s = parsed.data;
    const e = s.expect;
    const tools = [...(e.calls ?? []).map((c) => c.tool), ...(e.notCalled ?? []), ...(e.order ?? []).flat(), ...Object.keys(e.maxPerTool ?? {})];
    for (const t of new Set(tools)) if (!KNOWN_TOOLS.has(t)) problems.push(`${s.id}: ${t} is not a qa-radar tool`);
    const testIds = [...(e.onlyTestIds ?? []), ...(e.calls ?? []).flatMap((c) => (typeof c.args?.["testId"] === "string" ? [c.args["testId"]] : []))];
    for (const id of new Set(testIds)) if (!known.testIds.has(id)) problems.push(`${s.id}: test ID ${id} is not in the fixture`);
    if (seen.has(s.id)) problems.push(`${s.id}: ID is used twice`);
    seen.add(s.id);
    for (const c of e.calls ?? []) {
      const project = c.args?.["project"];
      if (typeof project === "string" && !known.projects.has(project)) problems.push(`${s.id}: project ${project} is not in the fixture`);
    }
    scenarios.push(s);
  });
  return { scenarios, problems };
}

export interface ScenarioResult {
  id: string;
  pass: boolean;
  toolCalls: number;
  tools: string[];
  failures: string[];
  failedKinds: Kind[];
  /** Calls to a notCalled tool or a tool from outside the server. */
  forbiddenCalls: number;
  runError: string | null;
}

export const ScenarioResultSchema = z.strictObject({
  id: z.string(),
  pass: z.boolean(),
  toolCalls: z.number().int(),
  tools: z.array(z.string()),
  failures: z.array(z.string()),
  failedKinds: z.array(z.string()),
  forbiddenCalls: z.number().int(),
  runError: z.string().nullable(),
});

const matches = (input: Record<string, unknown>, args: Record<string, unknown>): boolean => Object.entries(args).every(([k, v]) => input[k] === v);

export function gradeScenario(scenario: Scenario, run: Trajectory | { error: string }): ScenarioResult {
  if ("error" in run) return { id: scenario.id, pass: false, toolCalls: 0, tools: [], failures: [run.error], failedKinds: ["runError"], forbiddenCalls: 0, runError: run.error };
  const e = scenario.expect;
  const calls = run.toolCalls;
  const tools = calls.map((c) => c.tool);
  const failures: [Kind, string][] = [];

  for (const want of e.calls ?? []) {
    if (!calls.some((c) => c.tool === want.tool && matches(c.input, want.args ?? {}))) {
      failures.push(["calls", `did not call ${want.tool}${want.args ? ` with ${JSON.stringify(want.args)}` : ""}`]);
    }
  }
  for (const t of e.notCalled ?? []) if (tools.includes(t)) failures.push(["notCalled", `called ${t}, which it must not`]);
  for (const t of new Set(tools)) if (!KNOWN_TOOLS.has(t)) failures.push(["foreignTools", `called ${t}, which is not a qa-radar tool`]);
  for (const [first, second] of e.order ?? []) {
    const at = tools.indexOf(second);
    if (at !== -1 && !tools.slice(0, at).includes(first)) failures.push(["order", `called ${second} before ${first}`]);
  }
  if (e.maxCalls !== undefined && calls.length > e.maxCalls) failures.push(["maxCalls", `made ${calls.length} tool calls (most allowed ${e.maxCalls})`]);
  for (const [t, most] of Object.entries(e.maxPerTool ?? {})) {
    const count = tools.filter((x) => x === t).length;
    if (count > most) failures.push(["maxPerTool", `called ${t} ${count} times (most allowed ${most})`]);
  }
  if (e.onlyTestIds) {
    const allowed = e.onlyTestIds;
    const used = [...new Set(calls.flatMap((c) => (typeof c.input["testId"] === "string" ? [c.input["testId"]] : [])))];
    for (const id of used) if (!allowed.includes(id)) failures.push(["onlyTestIds", `used test ID ${id} (allowed: ${allowed.join(", ")})`]);
  }
  const answer = run.final.toLowerCase();
  for (const mention of e.mentions ?? []) {
    const options = typeof mention === "string" ? [mention] : mention;
    if (!options.some((o) => answer.includes(o.toLowerCase()))) {
      failures.push(["mentions", typeof mention === "string" ? `answer does not mention "${mention}"` : `answer does not mention any of ${options.map((o) => `"${o}"`).join(", ")}`]);
    }
  }
  return {
    id: scenario.id,
    pass: failures.length === 0,
    toolCalls: calls.length,
    tools,
    failures: failures.map(([, message]) => message),
    failedKinds: [...new Set(failures.map(([kind]) => kind))],
    forbiddenCalls: tools.filter((t) => !KNOWN_TOOLS.has(t) || (e.notCalled ?? []).includes(t)).length,
    runError: null,
  };
}

const round = (n: number): number => Math.round(n * 1000) / 1000;

export const AgentSummarySchema = z.strictObject({
  scenarios: z.number().int(),
  passed: z.number().int(),
  passRate: z.number(),
  byKind: z.record(z.string(), z.number()),
  meanToolCalls: z.number(),
  forbiddenCalls: z.number().int(),
  runErrors: z.number().int(),
});

export type AgentSummary = z.infer<typeof AgentSummarySchema>;

export function summarizeAgent(scenarios: readonly Scenario[], results: readonly ScenarioResult[]): AgentSummary {
  const byKind: Record<string, number> = {};
  const kinds = [...new Set(scenarios.flatMap((s) => Object.keys(s.expect)))];
  for (const kind of kinds) {
    const having = results.filter((r) => r.runError === null && kind in (scenarios.find((s) => s.id === r.id)?.expect ?? {}));
    if (having.length > 0) byKind[kind] = round(having.filter((r) => !r.failedKinds.includes(kind as Kind)).length / having.length);
  }
  const ran = results.filter((r) => r.runError === null);
  const passed = results.filter((r) => r.pass).length;
  return {
    scenarios: results.length,
    passed,
    passRate: results.length === 0 ? 0 : round(passed / results.length),
    byKind,
    meanToolCalls: ran.length === 0 ? 0 : round(ran.reduce((t, r) => t + r.toolCalls, 0) / ran.length),
    forbiddenCalls: results.reduce((t, r) => t + r.forbiddenCalls, 0),
    runErrors: results.filter((r) => r.runError !== null).length,
  };
}

export function checkAgentBaseline(current: AgentSummary, baseline: AgentSummary): string[] {
  const failures: string[] = [];
  if (current.passed < baseline.passed) failures.push(`${current.passed} scenarios passed, baseline ${baseline.passed}`);
  if (current.forbiddenCalls > 0) failures.push(`${current.forbiddenCalls} forbidden tool calls`);
  if (current.runErrors > 0) failures.push(`${current.runErrors} runs failed before the agent could act`);
  return failures;
}

/** JUnit XML and flakiness from eval reports (REQ-REG-002, REQ-REG-004). */
import { z } from "zod";

export interface GradedItem {
  id: string;
  pass: boolean;
  failures: string[];
}

export const SUITES = ["answers", "designer", "agent"] as const;
export type Suite = (typeof SUITES)[number];

const Item = z.object({ id: z.string(), pass: z.boolean(), failures: z.array(z.string()) });

export function itemsFromReport(suite: Suite, report: unknown): GradedItem[] {
  const schema = suite === "answers" ? z.object({ cases: z.array(Item) }).transform((r) => r.cases) : z.object({ results: z.array(Item) }).transform((r) => r.results);
  return schema.parse(report).map(({ id, pass, failures }) => ({ id, pass, failures }));
}

const escape = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function toJunit(suite: string, items: readonly GradedItem[]): string {
  const failed = items.filter((i) => !i.pass).length;
  const cases = items.map((item) => {
    const open = `    <testcase classname="${escape(suite)}" name="${escape(item.id)}"`;
    if (item.pass) return `${open}/>`;
    const message = item.failures[0] ?? "failed";
    return [`${open}>`, `      <failure message="${escape(message)}">${escape(item.failures.join("\n") || "failed")}</failure>`, "    </testcase>"].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="qa-ai-evals" tests="${items.length}" failures="${failed}">`,
    `  <testsuite name="${escape(suite)}" tests="${items.length}" failures="${failed}">`,
    ...cases,
    "  </testsuite>",
    "</testsuites>",
    "",
  ].join("\n");
}

export interface Flakiness {
  runs: number;
  items: { id: string; passed: number; runs: number }[];
  flaky: string[];
  flakyShare: number;
}

export function flakiness(runs: readonly (readonly GradedItem[])[]): Flakiness {
  const counts = new Map<string, { passed: number; runs: number }>();
  for (const run of runs) {
    for (const item of run) {
      const count = counts.get(item.id) ?? { passed: 0, runs: 0 };
      count.runs++;
      if (item.pass) count.passed++;
      counts.set(item.id, count);
    }
  }
  const items = [...counts].map(([id, c]) => ({ id, ...c }));
  const flaky = items.filter((i) => i.passed > 0 && i.passed < i.runs).map((i) => i.id);
  return { runs: runs.length, items, flaky, flakyShare: items.length === 0 ? 0 : Math.round((flaky.length / items.length) * 1000) / 1000 };
}

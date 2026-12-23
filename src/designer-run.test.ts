import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const root = fileURLToPath(new URL("..", import.meta.url));

function runDesigner(mode: string) {
  // "false" stands in for the Claude CLI: every live call fails at once.
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_BIN: "false", EVAL_MODE: "live", EVAL_REUSE_CACHE: "0", EVAL_ONLY: "TD-002,TD-003" };
  delete env["ANTHROPIC_API_KEY"];
  return spawnSync("node_modules/.bin/tsx", ["scripts/eval-designer.ts", mode], { cwd: root, env, encoding: "utf8" });
}

describe("eval:designer when Claude calls fail", () => {
  it("REQ-TD-007: still reports every item, and fails the check", { timeout: 30_000 }, () => {
    const run = runDesigner("--check");
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("RUN ERROR: TD-002: the designer call failed");
    const report = z
      .object({ results: z.array(z.object({ id: z.string(), pass: z.boolean() })) })
      .parse(JSON.parse(readFileSync(`${root}/reports/designer.json`, "utf8")));
    expect(report.results).toEqual([
      { id: "TD-002", pass: false },
      { id: "TD-003", pass: false },
    ]);
  });

  it("REQ-TD-007: refuses to move the baseline", { timeout: 30_000 }, () => {
    const run = runDesigner("--update");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Not moving the baseline: 2 designer calls failed");
  });
});

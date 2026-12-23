/**
 * Runs one Claude call through the Claude Code CLI, or replays it from cache/llm/ (REQ-LLM).
 * EVAL_MODE=replay (default) never calls a model. EVAL_MODE=live uses CLAUDE_CODE_OAUTH_TOKEN.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { agentArgs, parseStream, TrajectorySchema, type Trajectory } from "../src/lib/agent/trajectory.ts";
import { cacheKey, claudeArgs, parseClaudeOutput, resolveMode } from "../src/lib/llm/claude-cli.ts";
import { ROOT } from "./load.ts";

const CACHE_DIR = join(ROOT, "cache", "llm");
const TIMEOUT_MS = 180_000;

const CachedSchema = z.object({ key: z.string(), model: z.string(), modelUsed: z.string().nullable(), createdAt: z.string(), text: z.string() });
export type Completion = { text: string; modelUsed: string | null; cached: boolean };

function runCli(args: string[], prompt: string, cwd: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    // A CLI that exits before reading its prompt breaks the pipe; its exit is handled above.
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
  });
}

async function callClaude(model: string, systemPrompt: string, prompt: string): Promise<{ text: string; modelUsed: string | null }> {
  // An empty folder, so no CLAUDE.md or project settings reach the model (REQ-LLM-002).
  const cwd = await mkdtemp(join(tmpdir(), "qa-ai-evals-"));
  try {
    const { stdout, stderr } = await runCli(claudeArgs({ model, systemPrompt }), prompt, cwd);
    const result = parseClaudeOutput(stdout);
    if (!result.ok) throw new Error(`${result.message}${stderr ? ` (stderr: ${stderr.trim().slice(0, 300)})` : ""}`);
    return { text: result.text, modelUsed: result.modelUsed };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

/** Replays a cached call, or makes it live and stores it (REQ-LLM-004, REQ-LLM-005). */
async function cached(
  model: string,
  key: string,
  live: () => Promise<{ text: string; modelUsed: string | null }>,
): Promise<Completion> {
  const mode = resolveMode(process.env);
  const file = join(CACHE_DIR, `${key}.json`);

  if (mode === "live" && process.env["EVAL_REUSE_CACHE"] === "1") {
    const existing = await readFile(file, "utf8").catch(() => null);
    if (existing !== null) {
      const entry = CachedSchema.parse(JSON.parse(existing));
      return { text: entry.text, modelUsed: entry.modelUsed, cached: true };
    }
  }

  if (mode === "replay") {
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch {
      throw new Error(`No cached answer for this ${model} call (${key.slice(0, 12)}). The prompt or data changed: run the live eval (EVAL_MODE=live, or the eval-live label on the PR) to record it.`);
    }
    const entry = CachedSchema.parse(JSON.parse(raw));
    return { text: entry.text, modelUsed: entry.modelUsed, cached: true };
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { text, modelUsed } = await live();
      await mkdir(CACHE_DIR, { recursive: true });
      const entry = { key, model, modelUsed, createdAt: new Date().toISOString(), text };
      await writeFile(file, `${JSON.stringify(entry, null, 2)}\n`);
      return { text, modelUsed, cached: false };
    } catch (error: unknown) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function complete(model: string, systemPrompt: string, prompt: string): Promise<Completion> {
  return cached(model, cacheKey({ model, systemPrompt, prompt }), () => callClaude(model, systemPrompt, prompt));
}

export interface AgentRun {
  model: string;
  systemPrompt: string;
  prompt: string;
  /** The MCP config for the run (REQ-LLM-006). */
  mcpConfig: unknown;
  /** Everything outside the prompts that shapes the run (server commit, fixture hashes), so a change misses the cache. */
  context: string;
}

/** Runs an agent with MCP tools, or replays its trajectory (REQ-LLM-006). */
export async function runAgent(run: AgentRun): Promise<Trajectory> {
  const key = cacheKey({ model: run.model, systemPrompt: `${run.systemPrompt}\n<context>${run.context}</context>`, prompt: run.prompt });
  const result = await cached(run.model, key, async () => {
    const cwd = await mkdtemp(join(tmpdir(), "qa-ai-evals-agent-"));
    try {
      const mcpConfigPath = join(cwd, "mcp.json");
      await writeFile(mcpConfigPath, JSON.stringify(run.mcpConfig));
      const { stdout, stderr } = await runCli(agentArgs({ model: run.model, systemPrompt: run.systemPrompt, mcpConfigPath }), run.prompt, cwd);
      const parsed = parseStream(stdout);
      if (!parsed.ok) throw new Error(`${parsed.message}${stderr ? ` (stderr: ${stderr.trim().slice(0, 300)})` : ""}`);
      return { text: JSON.stringify(parsed.trajectory), modelUsed: null };
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
  return TrajectorySchema.parse(JSON.parse(result.text));
}

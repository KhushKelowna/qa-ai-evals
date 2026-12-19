/**
 * Runs one Claude call through the Claude Code CLI, or replays it from cache/llm/ (REQ-LLM).
 * EVAL_MODE=replay (default) never calls a model. EVAL_MODE=live uses CLAUDE_CODE_OAUTH_TOKEN.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { cacheKey, claudeArgs, parseClaudeOutput, resolveMode } from "../src/lib/llm/claude-cli.ts";
import { ROOT } from "./load.ts";

const CACHE_DIR = join(ROOT, "cache", "llm");
const TIMEOUT_MS = 180_000;

const CachedSchema = z.object({ key: z.string(), model: z.string(), modelUsed: z.string().nullable(), createdAt: z.string(), text: z.string() });
export type Completion = { text: string; modelUsed: string | null; cached: boolean };

function run(args: string[], prompt: string, cwd: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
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
    child.stdin.end(prompt);
  });
}

async function callClaude(model: string, systemPrompt: string, prompt: string): Promise<{ text: string; modelUsed: string | null }> {
  // An empty folder, so no CLAUDE.md or project settings reach the model (REQ-LLM-002).
  const cwd = await mkdtemp(join(tmpdir(), "qa-ai-evals-"));
  try {
    const { stdout, stderr } = await run(claudeArgs({ model, systemPrompt }), prompt, cwd);
    const result = parseClaudeOutput(stdout);
    if (!result.ok) throw new Error(`${result.message}${stderr ? ` (stderr: ${stderr.trim().slice(0, 300)})` : ""}`);
    return { text: result.text, modelUsed: result.modelUsed };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function complete(model: string, systemPrompt: string, prompt: string): Promise<Completion> {
  const mode = resolveMode(process.env);
  const key = cacheKey({ model, systemPrompt, prompt });
  const file = join(CACHE_DIR, `${key}.json`);

  if (mode === "replay") {
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch {
      throw new Error(`No cached answer for this ${model} call (${key.slice(0, 12)}). The prompt or data changed: run the live eval (EVAL_MODE=live, or the eval-live label on the PR) to record it.`);
    }
    const cached = CachedSchema.parse(JSON.parse(raw));
    return { text: cached.text, modelUsed: cached.modelUsed, cached: true };
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { text, modelUsed } = await callClaude(model, systemPrompt, prompt);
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

import { createHash } from "node:crypto";
import { z } from "zod";

export interface ClaudeCall {
  model: string;
  systemPrompt: string;
}

/** CLI arguments for one isolated, tool-less call (REQ-LLM-002). The prompt goes on stdin. */
export function claudeArgs(call: ClaudeCall): string[] {
  return [
    "-p",
    "--output-format",
    "json",
    "--model",
    call.model,
    "--system-prompt",
    call.systemPrompt,
    "--tools",
    "",
    "--strict-mcp-config",
    "--no-session-persistence",
  ];
}

const OutputSchema = z.object({
  is_error: z.boolean(),
  subtype: z.string().optional(),
  result: z.string().optional(),
  modelUsage: z.record(z.string(), z.unknown()).optional(),
});

export type ClaudeResult = { ok: true; text: string; modelUsed: string | null } | { ok: false; message: string };

/** Validates the CLI's JSON output (REQ-LLM-003). */
export function parseClaudeOutput(stdout: string): ClaudeResult {
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    return { ok: false, message: `Claude's output is not JSON: ${stdout.trim().slice(0, 200)}` };
  }
  const parsed = OutputSchema.safeParse(data);
  if (!parsed.success) return { ok: false, message: "Claude's JSON output has an unexpected shape" };
  const { is_error, subtype, result, modelUsage } = parsed.data;
  if (is_error) return { ok: false, message: `Claude returned an error (${subtype ?? "unknown"}): ${result ?? ""}`.trim() };
  const text = (result ?? "").trim();
  if (text === "") return { ok: false, message: "Claude returned an empty answer" };
  return { ok: true, text, modelUsed: Object.keys(modelUsage ?? {})[0] ?? null };
}

/** SHA-256 of the model, system prompt and prompt, length-prefixed so fields can't run together (REQ-LLM-004). */
export function cacheKey(input: { model: string; systemPrompt: string; prompt: string }): string {
  const hash = createHash("sha256");
  for (const part of [input.model, input.systemPrompt, input.prompt]) hash.update(`${part.length}:${part}\n`);
  return hash.digest("hex");
}

export type EvalMode = "replay" | "live";

/** Reads EVAL_MODE and refuses to run with an API key in the environment (REQ-LLM-001, REQ-LLM-005). */
export function resolveMode(env: Readonly<Record<string, string | undefined>>): EvalMode {
  if (env["ANTHROPIC_API_KEY"]) {
    throw new Error("ANTHROPIC_API_KEY is set. These evals run on CLAUDE_CODE_OAUTH_TOKEN only; unset the key.");
  }
  const mode = env["EVAL_MODE"] ?? "replay";
  if (mode !== "replay" && mode !== "live") throw new Error(`EVAL_MODE must be replay or live, not "${mode}"`);
  return mode;
}

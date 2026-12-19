import { describe, expect, it } from "vitest";
import { cacheKey, claudeArgs, parseClaudeOutput, resolveMode } from "./claude-cli.ts";

describe("claudeArgs", () => {
  const args = claudeArgs({ model: "haiku", systemPrompt: "You answer questions." });

  it("REQ-LLM-002: runs in print mode with JSON output and the given model", () => {
    expect(args.slice(0, 5)).toEqual(["-p", "--output-format", "json", "--model", "haiku"]);
  });

  it("REQ-LLM-002: replaces the system prompt", () => {
    expect(args).toEqual(expect.arrayContaining(["--system-prompt", "You answer questions."]));
  });

  it("REQ-LLM-002: turns off tools, MCP servers and session saving", () => {
    const joined = args.join(" ");
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(joined).toContain("--strict-mcp-config");
    expect(joined).toContain("--no-session-persistence");
  });

  it("REQ-LLM-001: never passes --bare, which ignores the OAuth token", () => {
    expect(args).not.toContain("--bare");
  });
});

describe("parseClaudeOutput", () => {
  const ok = {
    type: "result",
    subtype: "success",
    is_error: false,
    result: "Uploads over 10 MB return 413 [REQ-INGEST-005].",
    modelUsage: { "claude-haiku-5-5": { inputTokens: 10 } },
  };

  it("REQ-LLM-003: returns the answer and the model the CLI used", () => {
    expect(parseClaudeOutput(JSON.stringify(ok))).toEqual({
      ok: true,
      text: "Uploads over 10 MB return 413 [REQ-INGEST-005].",
      modelUsed: "claude-haiku-5-5",
    });
  });

  it("REQ-LLM-003: reports an error result", () => {
    const out = JSON.stringify({ ...ok, is_error: true, subtype: "error_during_execution", result: "Login expired" });
    expect(parseClaudeOutput(out)).toEqual({ ok: false, message: "Claude returned an error (error_during_execution): Login expired" });
  });

  it("REQ-LLM-003: reports output that is not JSON", () => {
    expect(parseClaudeOutput("Not logged in")).toMatchObject({ ok: false, message: expect.stringMatching(/not JSON/) });
  });

  it("REQ-LLM-003: reports an empty answer", () => {
    expect(parseClaudeOutput(JSON.stringify({ ...ok, result: "  " }))).toMatchObject({ ok: false, message: expect.stringMatching(/empty/) });
  });

  it("REQ-LLM-003: reports JSON in the wrong shape", () => {
    expect(parseClaudeOutput(JSON.stringify({ answer: "x" }))).toMatchObject({ ok: false, message: expect.stringMatching(/unexpected shape/) });
  });

  it("REQ-LLM-003: leaves modelUsed empty when the CLI doesn't report it", () => {
    const rest = Object.fromEntries(Object.entries(ok).filter(([key]) => key !== "modelUsage"));
    expect(parseClaudeOutput(JSON.stringify(rest))).toMatchObject({ ok: true, modelUsed: null });
  });
});

describe("cacheKey", () => {
  it("REQ-LLM-004: is a SHA-256 hex digest", () => {
    expect(cacheKey({ model: "haiku", systemPrompt: "s", prompt: "p" })).toMatch(/^[0-9a-f]{64}$/);
  });

  it("REQ-LLM-004: changes with the model, system prompt or prompt", () => {
    const base = { model: "haiku", systemPrompt: "s", prompt: "p" };
    const keys = new Set([
      cacheKey(base),
      cacheKey({ ...base, model: "sonnet" }),
      cacheKey({ ...base, systemPrompt: "t" }),
      cacheKey({ ...base, prompt: "q" }),
    ]);
    expect(keys.size).toBe(4);
  });

  it("REQ-LLM-004: does not mix up field boundaries", () => {
    expect(cacheKey({ model: "a", systemPrompt: "bc", prompt: "" })).not.toBe(cacheKey({ model: "ab", systemPrompt: "c", prompt: "" }));
  });
});

describe("resolveMode", () => {
  it("REQ-LLM-005: defaults to replay", () => {
    expect(resolveMode({})).toBe("replay");
  });

  it("REQ-LLM-005: accepts live", () => {
    expect(resolveMode({ EVAL_MODE: "live", CLAUDE_CODE_OAUTH_TOKEN: "t" })).toBe("live");
  });

  it("REQ-LLM-005: rejects an unknown mode", () => {
    expect(() => resolveMode({ EVAL_MODE: "record" })).toThrow(/EVAL_MODE/);
  });

  it("REQ-LLM-001: refuses to run while ANTHROPIC_API_KEY is set", () => {
    expect(() => resolveMode({ EVAL_MODE: "live", ANTHROPIC_API_KEY: "sk-x" })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("REQ-LLM-001: refuses even in replay mode, so the setting is caught early", () => {
    expect(() => resolveMode({ ANTHROPIC_API_KEY: "sk-x" })).toThrow(/ANTHROPIC_API_KEY/);
  });
});

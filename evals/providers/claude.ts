/** Promptfoo provider that answers through the Claude Code CLI (REQ-LLM-001). */
import { ANSWER_SYSTEM_PROMPT } from "../../src/lib/rag/prompt.ts";
import { complete } from "../../scripts/claude.ts";

interface Options {
  id?: string;
  config?: { model?: string };
}

export default class ClaudeCodeProvider {
  private readonly model: string;
  private readonly providerId: string;

  constructor(options: Options = {}) {
    this.model = options.config?.model ?? "haiku";
    this.providerId = options.id ?? `claude-code:${this.model}`;
  }

  id(): string {
    return this.providerId;
  }

  async callApi(prompt: string): Promise<{ output?: string; error?: string; cached?: boolean; metadata?: Record<string, unknown> }> {
    try {
      const result = await complete(this.model, ANSWER_SYSTEM_PROMPT, prompt);
      return { output: result.text, cached: result.cached, metadata: { modelUsed: result.modelUsed } };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }
}

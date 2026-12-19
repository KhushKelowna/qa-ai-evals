/** Runs the triage skill as an agent and reads its trajectory from Claude Code's stream-JSON output (REQ-LLM-006). */
import { z } from "zod";

export const MCP_SERVER = "qa-radar";
export const TRIAGE_TOOL_NAMES = ["list_projects", "list_flaky_tests", "get_test_history", "find_similar_issues", "draft_bug_report"] as const;

export interface AgentCall {
  model: string;
  systemPrompt: string;
  mcpConfigPath: string;
}

export function agentArgs(call: AgentCall): string[] {
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--model",
    call.model,
    "--system-prompt",
    call.systemPrompt,
    "--tools",
    "",
    "--mcp-config",
    call.mcpConfigPath,
    "--strict-mcp-config",
    "--allowedTools",
    TRIAGE_TOOL_NAMES.map((t) => `mcp__${MCP_SERVER}__${t}`).join(","),
    "--permission-mode",
    "dontAsk",
    "--no-session-persistence",
  ];
}

export interface ToolCall {
  tool: string;
  input: Record<string, unknown>;
  isError: boolean;
}

export interface Trajectory {
  toolCalls: ToolCall[];
  final: string;
}

export const TrajectorySchema = z.strictObject({
  toolCalls: z.array(z.strictObject({ tool: z.string(), input: z.record(z.string(), z.unknown()), isError: z.boolean() })),
  final: z.string(),
});

const Init = z.object({ type: z.literal("system"), subtype: z.literal("init"), mcp_servers: z.array(z.object({ name: z.string(), status: z.string() })).optional() });
const Block = z.union([
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.record(z.string(), z.unknown()) }),
  z.object({ type: z.literal("tool_result"), tool_use_id: z.string(), is_error: z.boolean().optional() }),
  z.object({ type: z.string() }),
]);
const Message = z.object({ type: z.enum(["assistant", "user"]), message: z.object({ content: z.union([z.string(), z.array(Block)]) }) });
const Result = z.object({ type: z.literal("result"), is_error: z.boolean(), subtype: z.string().optional(), result: z.string().optional() });

export type StreamResult = { ok: true; trajectory: Trajectory } | { ok: false; message: string };

const PREFIX = `mcp__${MCP_SERVER}__`;

export function parseStream(stdout: string): StreamResult {
  const calls: (ToolCall & { id: string })[] = [];
  let final: string | undefined;
  for (const line of stdout.split("\n")) {
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    const init = Init.safeParse(event);
    if (init.success) {
      const server = init.data.mcp_servers?.find((s) => s.name === MCP_SERVER);
      if (server?.status !== "connected") return { ok: false, message: `MCP server ${MCP_SERVER} is ${server?.status ?? "missing"}, not connected` };
      continue;
    }
    const message = Message.safeParse(event);
    if (message.success && Array.isArray(message.data.message.content)) {
      for (const block of message.data.message.content) {
        if ("name" in block && "input" in block) {
          calls.push({ id: block.id, tool: block.name.startsWith(PREFIX) ? block.name.slice(PREFIX.length) : block.name, input: block.input, isError: false });
        } else if ("tool_use_id" in block && block.is_error === true) {
          const call = calls.find((c) => c.id === block.tool_use_id);
          if (call) call.isError = true;
        }
      }
      continue;
    }
    const result = Result.safeParse(event);
    if (result.success) {
      if (result.data.is_error) return { ok: false, message: `Claude returned an error (${result.data.subtype ?? "unknown"}): ${result.data.result ?? ""}`.trim() };
      final = (result.data.result ?? "").trim();
    }
  }
  if (final === undefined) return { ok: false, message: "the stream has no result event" };
  return { ok: true, trajectory: { toolCalls: calls.map(({ tool, input, isError }) => ({ tool, input, isError })), final } };
}

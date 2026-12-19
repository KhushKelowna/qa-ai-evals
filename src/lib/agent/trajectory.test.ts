import { describe, expect, it } from "vitest";
import { agentArgs, MCP_SERVER, parseStream, TRIAGE_TOOL_NAMES } from "./trajectory.ts";

const lines = (...events: unknown[]) => events.map((e) => JSON.stringify(e)).join("\n");
const init = { type: "system", subtype: "init", mcp_servers: [{ name: "qa-radar", status: "connected" }] };
const toolUse = (id: string, name: string, input: unknown) => ({ type: "assistant", message: { content: [{ type: "text", text: "Looking." }, { type: "tool_use", id, name, input }] } });
const toolResult = (id: string, isError = false) => ({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: "x", is_error: isError }] } });
const result = (text: string, isError = false) => ({ type: "result", subtype: isError ? "error_during_execution" : "success", is_error: isError, result: text });

describe("agentArgs", () => {
  it("REQ-LLM-006: no built-in tools, only our MCP config and only the five tools allowed", () => {
    const args = agentArgs({ model: "haiku", systemPrompt: "S", mcpConfigPath: "/tmp/mcp.json" });
    expect(args).toEqual([
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      "--model",
      "haiku",
      "--system-prompt",
      "S",
      "--tools",
      "",
      "--mcp-config",
      "/tmp/mcp.json",
      "--strict-mcp-config",
      "--allowedTools",
      TRIAGE_TOOL_NAMES.map((t) => `mcp__${MCP_SERVER}__${t}`).join(","),
      "--permission-mode",
      "dontAsk",
      "--no-session-persistence",
    ]);
    expect(args).not.toContain("--bare");
  });
});

describe("parseStream", () => {
  it("REQ-LLM-006: reads tool calls in order, without the MCP prefix, and the final answer", () => {
    const stdout = lines(
      init,
      toolUse("a", "mcp__qa-radar__get_test_history", { testId: "t-1" }),
      toolResult("a"),
      toolUse("b", "mcp__qa-radar__find_similar_issues", { text: "x" }),
      toolResult("b", true),
      result("Done: BUG-1"),
    );
    expect(parseStream(stdout)).toEqual({
      ok: true,
      trajectory: {
        toolCalls: [
          { tool: "get_test_history", input: { testId: "t-1" }, isError: false },
          { tool: "find_similar_issues", input: { text: "x" }, isError: true },
        ],
        final: "Done: BUG-1",
      },
    });
  });

  it("REQ-AGT-004: keeps a tool from outside the server under its own name", () => {
    const stdout = lines(init, toolUse("a", "Bash", { command: "ls" }), toolResult("a", true), result("ok"));
    const parsed = parseStream(stdout);
    expect(parsed.ok && parsed.trajectory.toolCalls[0]?.tool).toBe("Bash");
  });

  it("REQ-LLM-006: fails when the MCP server did not connect, so a broken setup is not scored as the agent's fault", () => {
    const stdout = lines({ ...init, mcp_servers: [{ name: "qa-radar", status: "failed" }] }, result("I have no tools"));
    expect(parseStream(stdout)).toMatchObject({ ok: false, message: expect.stringMatching(/qa-radar.*failed/) as unknown });
  });

  it("REQ-LLM-006: fails on an error result or no result", () => {
    expect(parseStream(lines(init, result("boom", true)))).toMatchObject({ ok: false });
    expect(parseStream(lines(init))).toMatchObject({ ok: false, message: expect.stringMatching(/no result/) as unknown });
  });

  it("REQ-LLM-006: skips lines that are not JSON", () => {
    const parsed = parseStream(`warning: something\n${lines(init, result("fine"))}`);
    expect(parsed).toMatchObject({ ok: true, trajectory: { final: "fine" } });
  });
});

import { describe, expect, it } from "vitest";
import { buildDesignerPrompt, buildDesignerSystemPrompt, DESIGNER_FILES, stripFrontmatter } from "./prompt.ts";

const files = new Map(DESIGNER_FILES.map((file) => [file, `---\nname: x\n---\n\n# ${file}\n\nBody of ${file}.\n`]));

describe("stripFrontmatter", () => {
  it("REQ-TD-001: removes YAML front matter and keeps the body", () => {
    expect(stripFrontmatter("---\npaths:\n  - a\n---\n\n# Title\nText\n")).toBe("# Title\nText");
  });

  it("REQ-TD-001: leaves a file without front matter alone", () => {
    expect(stripFrontmatter("# Title\n")).toBe("# Title");
  });
});

describe("buildDesignerSystemPrompt", () => {
  it("REQ-TD-001: holds the agent, every rule file and the format, without front matter", () => {
    const prompt = buildDesignerSystemPrompt(files);
    for (const file of DESIGNER_FILES) expect(prompt).toContain(`Body of ${file}.`);
    expect(prompt).not.toContain("name: x");
    expect(prompt.indexOf("Body of .claude/agents/test-designer.md")).toBeLessThan(prompt.indexOf("Body of .claude/rules/test-design.md"));
  });

  it("REQ-TD-001: tells the model it has no tools and must reply with YAML only", () => {
    const prompt = buildDesignerSystemPrompt(files);
    expect(prompt).toMatch(/no tools/i);
    expect(prompt).toMatch(/only one YAML document/i);
  });

  it("REQ-TD-001: refuses to build without a file", () => {
    const partial = new Map(files);
    partial.delete(".claude/rules/risk.md");
    expect(() => buildDesignerSystemPrompt(partial)).toThrow(/risk\.md/);
  });
});

describe("buildDesignerPrompt", () => {
  it("REQ-TD-001: asks for one requirement, numbered from 001, with the spec and overview", () => {
    const prompt = buildDesignerPrompt({
      requirementId: "REQ-INGEST-005",
      specFile: "01-ingest.md",
      specText: "SPEC BODY",
      overviewText: "OVERVIEW BODY",
    });
    expect(prompt).toContain("REQ-INGEST-005");
    expect(prompt).toContain("TC-INGEST-001");
    expect(prompt).toContain("area: INGEST");
    expect(prompt).toContain("spec: 01-ingest.md");
    expect(prompt).toContain("SPEC BODY");
    expect(prompt).toContain("OVERVIEW BODY");
  });

  it("REQ-TD-001: uses the whole area for multi-part IDs", () => {
    const prompt = buildDesignerPrompt({ requirementId: "REQ-GEN-002", specFile: "00-overview.md", specText: "S", overviewText: "S" });
    expect(prompt).toContain("TC-GEN-001");
  });
});

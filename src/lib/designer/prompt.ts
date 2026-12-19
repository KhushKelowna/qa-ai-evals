/** The test designer's prompts, built from spec-to-test-cases' own agent and rules (REQ-TD-001). */

export const DESIGNER_FILES = [
  ".claude/agents/test-designer.md",
  ".claude/rules/test-design.md",
  ".claude/rules/naming.md",
  ".claude/rules/priority.md",
  ".claude/rules/risk.md",
  ".claude/rules/confidence.md",
  "docs/test-case-format.md",
] as const;

/** Replaces the agent's tool steps (read files, run the validator), which this tool-less run can't take. */
export const DESIGNER_RUN_NOTE = [
  "# How this run works",
  "",
  "In this run you have no tools. The rule files and the test case format are above, and the spec text is in the message.",
  "There is no existing case file, and you cannot run the validator, so check your cases against the rules yourself.",
  "Design cases for the one requirement you are given, not the whole spec.",
  "Reply with only one YAML document in the test case format (area, spec, cases). No summary or other text.",
].join("\n");

export function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
}

export function buildDesignerSystemPrompt(files: ReadonlyMap<string, string>): string {
  const sections = DESIGNER_FILES.map((file) => {
    const text = files.get(file);
    if (text === undefined) throw new Error(`The designer prompt needs ${file} from sources/designer-prompt`);
    return file === DESIGNER_FILES[0] ? stripFrontmatter(text) : `# File: ${file}\n\n${stripFrontmatter(text)}`;
  });
  return [...sections, DESIGNER_RUN_NOTE].join("\n\n");
}

export interface DesignerPromptInput {
  requirementId: string;
  specFile: string;
  specText: string;
  overviewText: string;
}

export function areaOf(requirementId: string): string {
  return requirementId.replace(/^REQ-/, "").replace(/-\d+$/, "");
}

export function buildDesignerPrompt(input: DesignerPromptInput): string {
  const area = areaOf(input.requirementId);
  const overview = input.specFile === "00-overview.md" ? [] : ["", `<spec file="00-overview.md">`, input.overviewText.trim(), "</spec>"];
  return [
    `Design test cases for ${input.requirementId} only. Number them from TC-${area}-001.`,
    `Use area: ${area} and spec: ${input.specFile}.`,
    "",
    `<spec file="${input.specFile}">`,
    input.specText.trim(),
    "</spec>",
    ...overview,
    "",
  ].join("\n");
}

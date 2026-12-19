/** File loading shared by the scripts. Pure logic lives in src/lib/. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseFixture, type RadarFixture } from "../src/lib/agent/fixture.ts";
import { parseDesignedCases, type DesignedCase } from "../src/lib/sources/designed-cases.ts";
import { findDuplicateIds, parseSpec, type Requirement } from "../src/lib/sources/parse-spec.ts";
import { parseSource, type Source } from "../src/lib/sources/source.ts";

export const ROOT = join(import.meta.dirname, "..");
export const SOURCES_DIR = join(ROOT, "sources");
export const DATASETS_DIR = join(ROOT, "datasets");

export const SOURCE_NAMES = ["radar-specs", "designed-cases", "designer-prompt", "triage-skill"] as const;
export type SourceName = (typeof SOURCE_NAMES)[number];

export async function loadSource(name: SourceName): Promise<Source> {
  return parseSource(JSON.parse(await readFile(join(SOURCES_DIR, name, "SOURCE.json"), "utf8")));
}

/** Specs are every listed .md file except the index (REQ-SRC-003). */
export function requirementsFrom(files: ReadonlyMap<string, string>): Requirement[] {
  const requirements = [...files]
    .filter(([file]) => file.endsWith(".md") && file !== "README.md")
    .flatMap(([file, text]) => parseSpec(text, file));
  const duplicates = findDuplicateIds(requirements);
  if (duplicates.length > 0) throw new Error(duplicates.join("\n"));
  return requirements;
}

/** REQ-SRC-004 */
export function casesFrom(files: ReadonlyMap<string, string>): DesignedCase[] {
  return [...files].flatMap(([file, text]) => {
    const result = parseDesignedCases(text, file);
    if (!result.ok) throw new Error(result.message);
    return result.cases;
  });
}

export async function readSourceFiles(name: SourceName): Promise<Map<string, string>> {
  const source = await loadSource(name);
  const texts = await Promise.all(source.files.map((file) => readFile(join(SOURCES_DIR, name, file), "utf8")));
  return new Map(source.files.map((file, i) => [file, texts[i] ?? ""]));
}

export async function loadRequirements(): Promise<Requirement[]> {
  return requirementsFrom(await readSourceFiles("radar-specs"));
}

export async function loadDesignedCases(): Promise<DesignedCase[]> {
  return casesFrom(await readSourceFiles("designed-cases"));
}

export const AGENT_DATA_DIR = join(ROOT, "data", "agent");

export async function loadFixture(): Promise<RadarFixture> {
  return parseFixture(JSON.parse(await readFile(join(AGENT_DATA_DIR, "radar.json"), "utf8")));
}

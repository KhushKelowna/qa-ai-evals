/**
 * Downloads a pinned source at a commit (REQ-SRC-002).
 *
 *   npm run sources:sync -- radar-specs              re-fetch at the pinned commit
 *   npm run sources:sync -- radar-specs <sha>        move the pin
 *
 * New sources start from a SOURCE.json written by hand in sources/<name>/.
 */
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseSource, rawFileUrl } from "../src/lib/sources/source.ts";
import { casesFrom, loadSource, requirementsFrom, SOURCE_NAMES, SOURCES_DIR, type SourceName } from "./load.ts";

function parseName(value: string | undefined): SourceName {
  const name = SOURCE_NAMES.find((n) => n === value);
  if (!name) throw new Error(`Usage: npm run sources:sync -- <${SOURCE_NAMES.join("|")}> [<commit-sha>]`);
  return name;
}

async function main(): Promise<void> {
  const name = parseName(process.argv[2]);
  const current = await loadSource(name);
  const source = parseSource({ ...current, commit: process.argv[3] ?? current.commit });

  const contents = new Map<string, string>();
  for (const file of source.files) {
    const url = rawFileUrl(source, file);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
    contents.set(file, await response.text());
  }

  // Check before writing, so a bad commit never replaces a good pin.
  const summary =
    name === "radar-specs"
      ? `${requirementsFrom(contents).length} requirements`
      : name === "designed-cases"
        ? `${casesFrom(contents).length} test cases`
        : `${contents.size} files`;

  const dir = join(SOURCES_DIR, name);
  for (const file of await readdir(dir)) {
    if (file !== "SOURCE.json") await rm(join(dir, file), { recursive: true });
  }
  for (const [file, text] of contents) {
    await mkdir(dirname(join(dir, file)), { recursive: true });
    await writeFile(join(dir, file), text);
  }
  await writeFile(join(dir, "SOURCE.json"), `${JSON.stringify(source, null, 2)}\n`);
  console.log(`Synced ${name}: ${source.files.length} files, ${summary}, from ${source.repo}@${source.commit.slice(0, 7)}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

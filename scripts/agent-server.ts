/** Where the triage agent eval finds qa-radar-mcp, and how it checks the build matches the pin (REQ-AGT-003). */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { ROOT } from "./load.ts";

export function serverDir(): string {
  const dir = process.env["QA_RADAR_MCP_DIR"] ?? join(ROOT, ".cache", "qa-radar-mcp");
  return isAbsolute(dir) ? dir : join(ROOT, dir);
}

/** The built server's entry point, after checking it is the pinned commit. */
export async function serverEntry(commit: string): Promise<string> {
  const dir = serverDir();
  const entry = join(dir, "dist", "index.js");
  if (!existsSync(entry)) throw new Error(`qa-radar-mcp is not built in ${dir}. Run npm run agent:setup.`);
  const { stdout } = await promisify(execFile)("git", ["rev-parse", "HEAD"], { cwd: dir });
  if (stdout.trim() !== commit) {
    throw new Error(`qa-radar-mcp in ${dir} is at ${stdout.trim().slice(0, 7)}, not the pinned ${commit.slice(0, 7)}. Run npm run agent:setup.`);
  }
  return entry;
}

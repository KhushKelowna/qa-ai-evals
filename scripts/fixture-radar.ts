/**
 * npm run fixture:radar [-- <port>]   (REQ-AGT-002)
 * Serves data/agent/radar.json on localhost in the shapes of the radar's read API.
 */
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseFixture, routeFixture } from "../src/lib/agent/fixture.ts";
import { ROOT } from "./load.ts";

export const FIXTURE_FILE = join(ROOT, "data", "agent", "radar.json");
export const BUGS_FILE = join(ROOT, "data", "agent", "bugs.json");

export async function startFixtureRadar(port = 0): Promise<{ url: string; server: Server }> {
  const fixture = parseFixture(JSON.parse(await readFile(FIXTURE_FILE, "utf8")));
  const server = createServer((request, response) => {
    const { status, body } = request.method === "GET" ? routeFixture(fixture, request.url ?? "/") : { status: 405, body: { error: "Read only" } };
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("The fixture radar has no port");
  return { url: `http://127.0.0.1:${address.port}`, server };
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const { url } = await startFixtureRadar(Number(process.argv[2] ?? "4010"));
  console.log(`Fixture radar on ${url} (Ctrl+C to stop)`);
}

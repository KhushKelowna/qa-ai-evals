/**
 * npm run junit -- <answers|designer|agent> <out.xml> [<report.json>]   (REQ-REG-002)
 * Turns an eval report (default reports/<suite>.json) into JUnit XML for Flaky Test Radar.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { itemsFromReport, SUITES, toJunit } from "../src/lib/reports/junit.ts";
import { ROOT } from "./load.ts";

const suite = z.enum(SUITES).parse(process.argv[2]);
const out = z.string().min(1).parse(process.argv[3]);
const input = process.argv[4] ?? join(ROOT, "reports", `${suite}.json`);
const items = itemsFromReport(suite, JSON.parse(await readFile(input, "utf8")));
await mkdir(dirname(out), { recursive: true });
await writeFile(out, toJunit(suite, items));
console.log(`${out}: ${items.length} ${suite} items, ${items.filter((i) => !i.pass).length} failed`);

/** npm run ask -- "<question>": shows what the model would see (REQ-RAG-005). */
import { z } from "zod";
import { search } from "../src/lib/rag/bm25.ts";
import { buildAnswerPrompt } from "../src/lib/rag/prompt.ts";
import { loadIndex } from "./rag.ts";

const question = z.string().trim().min(3, 'Usage: npm run ask -- "<question>"').parse(process.argv.slice(2).join(" "));
const results = search(await loadIndex(), question);

console.log("Retrieved:");
for (const r of results) console.log(`  ${r.score.toFixed(2).padStart(6)}  ${r.id}  ${r.chunk.text.slice(0, 90)}`);
if (results.length === 0) console.log("  (nothing)");
console.log(`\nPrompt:\n${buildAnswerPrompt(question, results.map((r) => r.chunk))}`);

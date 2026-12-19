/** Builds the answer prompt from the retrieved chunks stored on the test (REQ-ANS-001). */
import { z } from "zod";
import { buildAnswerPrompt } from "../../src/lib/rag/prompt.ts";

const ChunksSchema = z.array(z.object({ id: z.string(), area: z.string(), section: z.string(), text: z.string() }));

export default function answerPrompt({ vars }: { vars: Record<string, unknown> }): string {
  return buildAnswerPrompt(z.string().parse(vars["question"]), ChunksSchema.parse(JSON.parse(z.string().parse(vars["chunks"]))));
}

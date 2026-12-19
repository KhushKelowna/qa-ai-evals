import { parse } from "yaml";
import { z } from "zod";

/** The parts of a spec-to-test-cases case that the evals use (REQ-SRC-004). */
export interface DesignedCase {
  id: string;
  title: string;
  requirements: string[];
  status: "draft" | "approved" | "flagged" | "rejected";
  file: string;
}

// Loose on purpose: the full format is owned and validated by spec-to-test-cases.
const CaseFileSchema = z.object({
  cases: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      traces: z.array(z.object({ requirement: z.string().min(1) })),
      review: z.object({ status: z.enum(["draft", "approved", "flagged", "rejected"]) }).optional(),
    }),
  ),
});

export type DesignedCasesResult = { ok: true; cases: DesignedCase[] } | { ok: false; message: string };

export function parseDesignedCases(text: string, file: string): DesignedCasesResult {
  let data: unknown;
  try {
    data = parse(text);
  } catch (error: unknown) {
    return { ok: false, message: `${file}: ${error instanceof Error ? error.message : String(error)}` };
  }
  const result = CaseFileSchema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return { ok: false, message: `${file}: ${details}` };
  }
  return {
    ok: true,
    cases: result.data.cases.map((c) => ({
      id: c.id,
      title: c.title,
      requirements: [...new Set(c.traces.map((t) => t.requirement))],
      status: c.review?.status ?? "draft",
      file,
    })),
  };
}

const CITATION = /\[([^\]]*)\]/g;
const REQUIREMENT_ID = /REQ-[A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*-\d+/g;

/** Every distinct requirement ID cited in square brackets, in order of first appearance (REQ-MET-003). */
export function extractCitations(answer: string): string[] {
  const found: string[] = [];
  for (const bracket of answer.matchAll(CITATION)) {
    for (const id of (bracket[1] ?? "").matchAll(REQUIREMENT_ID)) {
      if (!found.includes(id[0])) found.push(id[0]);
    }
  }
  return found;
}

export interface CitationScore {
  /** Cited, but not among the chunks the model was shown. */
  unsupported: string[];
  precision: number;
  recall: number;
}

/** REQ-MET-004 */
export function scoreCitations(
  citations: readonly string[],
  context: { retrieved: readonly string[]; expected: readonly string[] },
): CitationScore {
  const unsupported = citations.filter((id) => !context.retrieved.includes(id));
  const correct = citations.filter((id) => context.expected.includes(id)).length;
  const cited = context.expected.filter((id) => citations.includes(id)).length;
  return {
    unsupported,
    precision: citations.length === 0 ? 0 : correct / citations.length,
    recall: context.expected.length === 0 ? 0 : cited / context.expected.length,
  };
}

const ABSTENTION = "the specs don't cover this";

/** True when the answer is only the abstention sentence (REQ-MET-005). */
export function isAbstention(answer: string): boolean {
  const normalized = answer
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/\.$/, "");
  return normalized === ABSTENTION;
}

// The quote rules match spec-to-test-cases (REQ-FMT-004 there), so a quote means the same thing in both repos.

export const MIN_QUOTE_WORDS = 3;

/** Collapses text for quote matching: no emphasis or code marks, lower case, single spaces (REQ-DATA-004). */
export function normalizeForQuote(text: string): string {
  return text
    .replace(/\*\*|__|[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Why a quote does not hold for a requirement's text, or undefined when it does (REQ-DATA-004). */
export function quoteProblem(quote: string, requirementText: string): string | undefined {
  const normalized = normalizeForQuote(quote);
  if (normalized.split(" ").filter(Boolean).length < MIN_QUOTE_WORDS) {
    return `quote "${quote}" must be at least ${MIN_QUOTE_WORDS} words`;
  }
  if (!normalizeForQuote(requirementText).includes(normalized)) {
    return `quote "${quote}" was not found in the requirement text`;
  }
  return undefined;
}

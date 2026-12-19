/** Metrics that fell below the committed baseline (REQ-MET-006). Higher is better for every metric. */
export function compareToBaseline(
  current: Readonly<Record<string, number>>,
  baseline: Readonly<Record<string, number>>,
): string[] {
  const problems: string[] = [];
  for (const [name, expected] of Object.entries(baseline)) {
    const actual = current[name];
    if (actual === undefined) problems.push(`${name} is missing from the new results`);
    else if (actual < expected) problems.push(`${name} dropped from ${expected} to ${actual}`);
  }
  return problems;
}

export interface RetrievalScore {
  hitAt1: number;
  hitAt5: number;
  recallAt5: number;
  reciprocalRank: number;
}

/** Scores one answerable question's retrieval (REQ-MET-001). */
export function scoreRetrieval(expected: readonly string[], retrieved: readonly string[]): RetrievalScore {
  const top5 = retrieved.slice(0, 5);
  const firstRank = retrieved.findIndex((id) => expected.includes(id));
  const found = expected.filter((id) => top5.includes(id)).length;
  return {
    hitAt1: expected.includes(retrieved[0] ?? "") ? 1 : 0,
    hitAt5: found > 0 ? 1 : 0,
    recallAt5: expected.length === 0 ? 0 : found / expected.length,
    reciprocalRank: firstRank === -1 ? 0 : 1 / (firstRank + 1),
  };
}

export interface RetrievalRow {
  id: string;
  tags: readonly string[];
  expected: readonly string[];
  retrieved: readonly string[];
}

export interface RetrievalSummary {
  questions: number;
  hitAt1: number;
  hitAt5: number;
  recallAt5: number;
  mrr: number;
}

export interface RetrievalReport {
  overall: RetrievalSummary;
  byTag: Record<string, RetrievalSummary>;
  misses: { id: string; expected: string[]; retrieved: string[] }[];
}

const round = (value: number) => Math.round(value * 1000) / 1000;

function summarize(scores: readonly RetrievalScore[]): RetrievalSummary {
  const mean = (pick: (s: RetrievalScore) => number) =>
    scores.length === 0 ? 0 : round(scores.reduce((sum, s) => sum + pick(s), 0) / scores.length);
  return {
    questions: scores.length,
    hitAt1: mean((s) => s.hitAt1),
    hitAt5: mean((s) => s.hitAt5),
    recallAt5: mean((s) => s.recallAt5),
    mrr: mean((s) => s.reciprocalRank),
  };
}

/** Overall and per-tag retrieval metrics, plus the misses (REQ-MET-002). */
export function retrievalReport(rows: readonly RetrievalRow[]): RetrievalReport {
  const scored = rows.map((row) => ({ row, score: scoreRetrieval(row.expected, row.retrieved) }));
  const tags = [...new Set(rows.flatMap((r) => r.tags))].sort();
  const byTag: Record<string, RetrievalSummary> = {};
  for (const tag of tags) {
    byTag[tag] = summarize(scored.filter((s) => s.row.tags.includes(tag)).map((s) => s.score));
  }
  return {
    overall: summarize(scored.map((s) => s.score)),
    byTag,
    misses: scored
      .filter((s) => s.score.hitAt5 === 0)
      .map((s) => ({ id: s.row.id, expected: [...s.row.expected], retrieved: [...s.row.retrieved] })),
  };
}

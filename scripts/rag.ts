/** Loads the "Ask the specs" retriever over the pinned specs. */
import { buildIndex, type Bm25Index } from "../src/lib/rag/bm25.ts";
import { chunksFrom } from "../src/lib/rag/chunks.ts";
import { loadRequirements } from "./load.ts";

export async function loadIndex(): Promise<Bm25Index> {
  return buildIndex(chunksFrom(await loadRequirements()));
}

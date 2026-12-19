import { z } from "zod";

const nonEmpty = z.string().trim().min(1, "must not be empty");
const requirementId = z.string().regex(/^REQ-[A-Z][A-Z0-9-]*-\d+$/, "must be a requirement ID such as REQ-INGEST-001");
const itemId = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}-\\d{3,}$`), `must look like ${prefix}-001 (REQ-DATA-002)`);

export const QUESTION_TAGS = ["lookup", "numeric", "multi-hop", "paraphrase", "edge-case", "unanswerable"] as const;

export const EvidenceSchema = z.strictObject({ requirement: requirementId, quote: nonEmpty });

const questionBase = {
  id: itemId("RAG"),
  question: nonEmpty,
  tags: z.array(z.enum(QUESTION_TAGS)).min(1, "tag the question so results can be sliced"),
};

/** REQ-DATA-003 */
export const AnswerableQuestionSchema = z.strictObject({
  ...questionBase,
  kind: z.literal("answerable"),
  requirements: z.array(requirementId).min(1, "list the requirements that answer the question"),
  facts: z.array(nonEmpty).min(1, "list the key facts a correct answer must contain"),
  evidence: z.array(EvidenceSchema).min(1, "quote at least one requirement line"),
});

/** REQ-DATA-005 */
export const UnanswerableQuestionSchema = z.strictObject({
  ...questionBase,
  kind: z.literal("unanswerable"),
  reason: nonEmpty,
});

export const SpecQuestionSchema = z.discriminatedUnion("kind", [AnswerableQuestionSchema, UnanswerableQuestionSchema]);

/** REQ-DATA-008, REQ-DATA-009 */
export const TestDesignItemSchema = z.strictObject({
  id: itemId("TD"),
  requirement: requirementId,
  referenceCases: z.array(z.string().regex(/^TC-[A-Z][A-Z0-9-]*-\d{3,}$/, "must be a case ID such as TC-SCORE-001")).min(1),
  mustCover: z.array(z.strictObject({ behaviour: nonEmpty, quote: nonEmpty })),
});

export const datasetFileSchema = (name: string) =>
  z.strictObject({
    dataset: z.literal(name),
    description: nonEmpty,
    items: z.array(z.unknown()).min(1, "a dataset needs at least one item"),
  });

export type SpecQuestion = z.infer<typeof SpecQuestionSchema>;
export type TestDesignItem = z.infer<typeof TestDesignItemSchema>;

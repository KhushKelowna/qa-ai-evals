# Golden datasets

Each file has `dataset` (its name), `description` and `items`. `npm run validate` checks them
against [docs/requirements.md](../docs/requirements.md) (`REQ-DATA`) and the pinned sources.

## `spec-questions.yaml`

Questions about Flaky Test Radar for the "Ask the specs" assistant.

| Field | Meaning |
| --- | --- |
| `id` | `RAG-NNN`, never reused |
| `question` | Asked the way a user would, not in the spec's words |
| `kind` | `answerable` or `unanswerable` |
| `tags` | `lookup`, `numeric`, `multi-hop`, `paraphrase`, `edge-case`, `unanswerable`, for slicing results |
| `requirements` | Answerable only: the requirement IDs a retriever should find |
| `facts` | Answerable only: what a correct answer must say. The judge checks these |
| `evidence` | Answerable only: `requirement` and a verbatim `quote` that backs the facts |
| `reason` | Unanswerable only: why the specs can't answer it |

## `test-design.yaml`

Requirements for scoring the test designer agent.

| Field | Meaning |
| --- | --- |
| `id` | `TD-NNN`, never reused |
| `requirement` | The one requirement the agent designs cases for |
| `referenceCases` | Cases from `sources/designed-cases` that trace it, for comparison |
| `mustCover` | Behaviours a good set of cases covers, each with the `quote` it comes from |

Most reference cases were designed by the test designer agent and challenged by the reviewer
agent, and only some were approved by a human (`npm run validate` prints the split). They are a
reference, not ground truth, which is why `mustCover` is scored on its own.

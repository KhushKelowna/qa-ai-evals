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

## `triage-agent.yaml`

Scenarios for the triage agent (REQ-AGT-001), run against the fixture radar and bug list in
[`data/agent/`](../data/agent/). Every expectation is optional.

| Field | Meaning |
| --- | --- |
| `id` | `AG-` and three digits |
| `request` | What the person asks the agent |
| `note` | What the scenario tests and why the expectations follow from the skill |
| `expect.calls` | Tools that must be called, with argument values that must match |
| `expect.notCalled` | Tools that must not be called |
| `expect.order` | Pairs `[a, b]`: whenever `b` is called, `a` was called earlier |
| `expect.maxCalls` / `expect.maxPerTool` | Most tool calls, in all and per tool |
| `expect.onlyTestIds` | Every `testId` argument must be one of these |
| `expect.mentions` | Text the final answer must contain (case ignored); a nested list means any one of them |

The expected tool results (scores, duplicate verdicts) were checked by calling the MCP server on
the fixture directly, so a scenario never expects something the tools can't return.

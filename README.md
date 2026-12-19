# qa-ai-evals

Evaluations for the AI features of an AI-first QA lab, built with Claude Code.

AI writes more of the tests now, so QA needs a way to tell whether the AI is any good. This repo
measures three AI features from the lab with scored datasets, deterministic metrics, an
LLM-as-judge that is itself checked against human labels, and a regression gate in CI.

| AI feature under test | Comes from | What is measured |
| --- | --- | --- |
| **Ask the specs**: answers questions about [Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar) from its specs and cites requirement IDs | This repo (milestone 2) | Retrieval, grounding, citations, and saying "the specs don't cover that" |
| **Test designer agent**: drafts test cases from one requirement | [spec-to-test-cases](https://github.com/KhushKelowna/spec-to-test-cases) | Coverage of the behaviours a reviewer expects, trace accuracy, invented behaviour |
| **Flaky test triage agent**: investigates a flaky test with MCP tools | [qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp) | Whether it calls the right tools in a safe order |

Part of the AI-first QA lab:
[Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar) (app under test) ·
[spec-to-test-cases](https://github.com/KhushKelowna/spec-to-test-cases) (AI test design) ·
[flaky-test-radar-e2e](https://github.com/KhushKelowna/flaky-test-radar-e2e) (automation and self-healing) ·
[qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp) (MCP server) ·
[qa-team-kit](https://github.com/KhushKelowna/qa-team-kit) (Claude Code plugin).

## Status

| Milestone | What it adds | State |
| --- | --- | --- |
| 1 | Pinned sources, golden datasets, dataset checks, CI | This PR |
| 2 | "Ask the specs" with local BM25 retrieval, retrieval and citation metrics | Planned |
| 3 | Claude provider (`claude -p`), Promptfoo suites, LLM-as-judge rubrics, first baseline | Planned |
| 4 | Judge validated against human labels (agreement, Cohen's kappa) | Planned |
| 5 | Triage agent trajectory checks, test designer scored against the dataset | Planned |
| 6 | Weekly live run as a regression gate, flaky evals tracked on the radar, results write-up | Planned |

## Golden datasets

| Dataset | Items | Notes |
| --- | --- | --- |
| [`spec-questions.yaml`](datasets/spec-questions.yaml) | 64 questions: 53 answerable, 11 unanswerable | Every spec area. Tagged lookup, numeric, multi-hop, paraphrase or edge case |
| [`test-design.yaml`](datasets/test-design.yaml) | 20 requirements, 68 reference cases | Boundaries, error codes, decision rules and state, across every area |

Every expected fact is backed by a verbatim quote from the specs, and `npm run validate` checks
each quote against the pinned requirement text. A dataset that drifts from the spec fails CI
before any model is called. About 17% of the questions are deliberately unanswerable, so an
assistant that always answers can't score well.

The specs and the designed test cases are copied in at pinned commits
([`sources/`](sources/)), so a score always refers to a known input.

## Run it

```bash
npm install
npm run validate      # check the datasets against the pinned sources
npm test              # unit tests
npm run sources:sync -- radar-specs <commit-sha>   # move a pin
```

Model calls (from milestone 3) go through the Claude Code CLI with a Claude subscription token
(`CLAUDE_CODE_OAUTH_TOKEN`), not a paid API key.

## How this is built with Claude Code

Same rules as the rest of the lab: requirements first in
[`docs/requirements.md`](docs/requirements.md), with IDs in test names; pure logic in `src/lib/`
with tests written first; the parsing and quote rules ported from spec-to-test-cases so both
repos read the specs the same way. Repo conventions for Claude are in [`CLAUDE.md`](CLAUDE.md).

All data is synthetic. MIT licence.

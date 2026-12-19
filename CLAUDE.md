# qa-ai-evals

Evaluations for the AI features of the AI-first QA lab, written with Claude Code: a RAG assistant
over [Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar)'s specs, the test
designer agent from [spec-to-test-cases](https://github.com/KhushKelowna/spec-to-test-cases) and
the triage agent from [qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp).

## Source of truth

- `sources/<name>/` holds files from other repos at the commit in its `SOURCE.json`. Never edit
  them by hand. Change the other repo, then run `npm run sources:sync -- <name> <full-sha>`.
- `docs/requirements.md` holds this repo's requirements (`REQ-SRC`, `REQ-DATA`, `REQ-VAL`, `REQ-RAG`, `REQ-MET`, `REQ-LLM`,
  `REQ-JUDGE`, `REQ-ANS`, `REQ-JV`, `REQ-TD`, `REQ-AGT`, `REQ-REG`).
  Update it first when behaviour changes, and reference the IDs in test names, e.g.
  `it("REQ-DATA-004: rejects a quote that is not in the requirement")`.
- The radar's rules (`REQ-SCORE-…` and the rest) live in its specs. Never re-define them here.

## Datasets

- Golden datasets live in `datasets/` (format in `datasets/README.md`). Every expected fact is
  backed by a verbatim quote from the pinned specs. Never add an expected answer the spec does
  not support; if the spec is silent, the question is `unanswerable`.
- Never change an expected answer to make a model pass. Fix the model, the prompt or the dataset
  for a reason you state in the PR.
- Run `npm run validate` after every change to `datasets/` or `sources/`.

## Stack

- TypeScript (strict, ES modules, run with `tsx`), Vitest, ESLint, `yaml`, `zod`, Promptfoo (runs
  the answer suite in `evals/`). Node 22+.
- Pure logic (schemas, metrics, scoring) goes in `src/lib/` with no file, network or model
  access, and every exported function there gets unit tests, written first. Scripts in
  `scripts/` do the I/O and stay thin.
- No `any`. Validate all external input (YAML, JSON, model output, CLI arguments) at the boundary.

## Models and cost

- Model calls go through the Claude Code CLI (`claude -p`) with `CLAUDE_CODE_OAUTH_TOKEN`.
  Never use `ANTHROPIC_API_KEY` or any paid per-use API, and never pass `--bare` (it ignores the
  OAuth token).
- Pull requests replay cached model outputs and cost nothing. Only the scheduled or labelled
  live run calls a model.

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate` / `npm run eval:retrieval -- --check`
- `npm run eval:answers -- --check` replays `cache/llm/`. A changed prompt or dataset misses the
  cache: label the PR `eval-live` (or `eval-baseline` to move the baseline) so the Live eval
  workflow records new answers. Cloud sessions can't run `claude -p` themselves.
- The judge prompt changes only with a new `JUDGE_VERSION`, and only after asking.
- `datasets/judge-labels.yaml` holds a person's labels. Never write or change a label yourself:
  import them with `npm run judge:import -- <file>`, then `npm run judge:agreement -- --update`.
- `npm run ask -- "<question>"` shows what "Ask the specs" retrieves and the prompt it would send.
- Never tune the retriever or prompt to one dataset question. A change must help the slice it
  targets without hurting others, and the baseline moves only with `--update` in the same PR.
- `npm run sources:sync -- <radar-specs|designed-cases> [<commit-sha>]`
- Run all of them before every commit. CI runs all of them. Never merge with CI red or running.

## Git workflow

- One milestone per branch (`milestone-N/<topic>`) and PR. Small Conventional Commits
  (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`). Keep the `Co-Authored-By: Claude` trailer.
- PR descriptions list the requirement IDs covered and how the change was verified.

## Where Claude should ask instead of guessing

- New dependencies beyond the stack above and Promptfoo.
- Changing a metric's definition, a judge rubric or a regression threshold once it exists.
- Anything that would put real company data, prompts or code in this repo. Everything is synthetic.

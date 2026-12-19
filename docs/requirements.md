# Requirements

What this repo must do. Every requirement has an ID such as `REQ-DATA-003`, and tests reference
these IDs in their names.

The systems under evaluation have their own requirements, which are never re-defined here:

- Flaky Test Radar's rules (`REQ-GEN`, `REQ-INGEST`, `REQ-SCORE`, `REQ-DASH`, `REQ-MOB`) live in
  its [`specs/`](https://github.com/KhushKelowna/flaky-test-radar/tree/main/specs).
- The test case format and design rules live in
  [spec-to-test-cases](https://github.com/KhushKelowna/spec-to-test-cases).

## Pinned sources (`REQ-SRC`)

An evaluation is only repeatable if its inputs stand still, so everything it reads from another
repo is copied in at a pinned commit.

- **REQ-SRC-001:** Each source lives in `sources/<name>/` with a `SOURCE.json` that records the
  repo, the full 40-character commit SHA, the folder inside that repo and the files to copy.
- **REQ-SRC-002:** `npm run sources:sync -- <name> [<commit>]` downloads the listed files at that
  commit (or the pinned one) and rewrites `SOURCE.json`. Files are never edited by hand.
- **REQ-SRC-003:** `radar-specs` holds Flaky Test Radar's specs. They are parsed with the same
  rules as spec-to-test-cases (REQ-SPEC-001 to 004 there): a requirement is a list item that starts
  with a bold ID and a colon, and an ID defined twice is an error.
- **REQ-SRC-004:** `designed-cases` holds the test case YAML from spec-to-test-cases. Each case
  keeps its ID, title, traced requirement IDs and review status (`draft` when it has none).

## Golden datasets (`REQ-DATA`)

Datasets live in `datasets/*.yaml`. Every item has a stable ID, and IDs are never reused.

- **REQ-DATA-001:** Every dataset file is checked against its schema, and each problem names the
  file, the item ID and the path inside the item.
- **REQ-DATA-002:** Item IDs have the form `<PREFIX>-<NNN>` (three or more digits) and are unique
  within the dataset. The prefix is `RAG` for spec questions and `TD` for test design.
- **REQ-DATA-003:** A spec question is `answerable` or `unanswerable`. An answerable question
  lists the requirements that answer it, the key facts a correct answer must contain, and at
  least one piece of evidence: a requirement ID and a quote from it.
- **REQ-DATA-004:** Evidence quotes are verbatim: the quote must appear in that requirement's
  text, ignoring Markdown emphasis, code marks, case and runs of whitespace, and be at least three
  words long. Every evidence requirement is also listed in the question's requirements. This is
  what keeps the expected answers grounded in the spec rather than in the author's memory.
- **REQ-DATA-005:** An unanswerable question lists no requirements or evidence, and says why the
  specs cannot answer it. A correct answer to it says the specs do not cover it.
- **REQ-DATA-006:** Every requirement a dataset item names exists in the pinned specs and is not
  withdrawn.
- **REQ-DATA-007:** The spec question set covers every spec area, and at least 15% of its
  questions are unanswerable, so a system that always answers cannot score well.
- **REQ-DATA-008:** A test design item names one requirement and the reference cases for it.
  Every reference case exists in the pinned designed cases and traces that requirement.
- **REQ-DATA-009:** A test design item lists the behaviours a good set of cases must cover
  (`mustCover`), each with the evidence quote it comes from, using the same quote rules as
  REQ-DATA-004.

## Dataset check (`REQ-VAL`)

- **REQ-VAL-001:** `npm run validate` checks every dataset against its schema and the pinned
  sources and prints one line per problem as `file: item-id: message`.
- **REQ-VAL-002:** It exits with code 1 if there is any problem and 0 otherwise, and ends with a
  summary: items per dataset, answerable and unanswerable counts, spec areas covered, and the
  review status of the reference cases.
- **REQ-VAL-003:** CI runs the check on every pull request, so a broken dataset cannot merge.

## Ask the specs (`REQ-RAG`)

A small retrieval-augmented assistant that answers questions about Flaky Test Radar from its
pinned specs. It is the system under test for the spec question dataset.

- **REQ-RAG-001:** The knowledge base is one chunk per requirement in the pinned specs: its ID,
  area, section and text. Withdrawn requirements are left out. One chunk per requirement means a
  citation always names exactly one requirement.
- **REQ-RAG-002:** Retrieval is BM25 (k1 = 1.2, b = 0.75) over each chunk's section heading and
  text, run locally with no model or API. Text is lowercased and split into words and numbers;
  common English words are dropped and words lose the suffixes `-ing`, `-ed`, `-es` and `-s`, the
  same rules as qa-radar-mcp's duplicate search, except that numbers are kept as written because
  "10 MB" and "2,000 characters" matter in a spec.
- **REQ-RAG-003:** A search returns the top `k` chunks (default 5) with a score above 0, best
  first. Ties keep the order of the specs, so results are repeatable.
- **REQ-RAG-004:** The answer prompt gives the model only the retrieved chunks, each labelled with
  its ID, and tells it to answer only from them, cite every requirement it uses as
  `[REQ-AREA-NNN]`, and reply with exactly `The specs don't cover this.` when the chunks don't
  answer the question.
- **REQ-RAG-005:** `npm run ask -- "<question>"` prints the retrieved chunks with their scores and
  the prompt that would be sent, so a person can see what the model sees.

## Metrics (`REQ-MET`)

Deterministic metrics run on every pull request, with no model and no cost.

- **REQ-MET-001:** Retrieval is scored on answerable questions only. For each question:
  hit@k is 1 if any expected requirement is in the top k; recall@k is the share of expected
  requirements in the top k; reciprocal rank is 1 / the rank of the first expected requirement,
  or 0 if none is retrieved.
- **REQ-MET-002:** A retrieval report gives hit@1, hit@5, recall@5 and MRR over all answerable
  questions and for each tag, each rounded to 3 decimals, plus the questions that missed at 5.
- **REQ-MET-003:** Citations are read from an answer as every distinct `REQ-…-NNN` inside square
  brackets, in order of first appearance.
- **REQ-MET-004:** Citation checks for one answer: a citation is *unsupported* if it was not in
  the retrieved chunks (the model cited something it was not shown); citation precision is the
  share of citations that are expected requirements; citation recall is the share of expected
  requirements cited. With no citations, precision is 0 for an answerable question.
- **REQ-MET-005:** An answer is an *abstention* when, ignoring case, surrounding whitespace,
  curly quotes and a final full stop, it equals `The specs don't cover this`. An abstention on an
  answerable question is a wrong refusal; anything else on an unanswerable question is a wrong
  answer.
- **REQ-MET-006:** `npm run eval:retrieval` scores the retriever on the spec questions and writes
  the report to `reports/retrieval.json`. With `--check` it fails if any overall metric is below
  the committed `baselines/retrieval.json`, and with `--update` it rewrites the baseline. CI runs
  the check, so a change that makes retrieval worse cannot merge unnoticed.

## Calling Claude (`REQ-LLM`)

- **REQ-LLM-001:** Every model call goes through the Claude Code CLI in print mode, authenticated
  with `CLAUDE_CODE_OAUTH_TOKEN` from the owner's Claude plan. No API key and no paid per-use API
  is ever used. If `ANTHROPIC_API_KEY` is set, the call refuses to run, so a key can't take over
  billing by accident.
- **REQ-LLM-002:** A call runs `claude -p` with JSON output, the given model, its own system
  prompt, no tools, no MCP servers and no saved session, from an empty temporary folder, so
  nothing from this repo (such as `CLAUDE.md`) leaks into what the model sees. The prompt is sent
  on stdin.
- **REQ-LLM-003:** The CLI's JSON output is validated. An error result, invalid JSON or an empty
  answer is a failed call with a message that says which.
- **REQ-LLM-004:** Every answer is stored in `cache/llm/<key>.json`, where the key is a SHA-256
  of the model, system prompt and prompt. The file keeps the model, the answer, the model the CLI
  reports it used, and the time.
- **REQ-LLM-005:** `EVAL_MODE` picks how calls run: `replay` (the default) only reads the cache
  and fails on a miss with a message to run the live eval; `live` calls Claude and writes the
  cache. Pull request CI always replays, so it never uses the plan's quota.

## LLM-as-judge (`REQ-JUDGE`)

The judge grades what code can't: whether an answer is correct and stays inside the spec.

- **REQ-JUDGE-001:** The judge sees the question, the expected facts, the requirement text the
  answer may use and the answer. It does not see the dataset's evidence quotes or tags.
- **REQ-JUDGE-002:** The rubric has two criteria, each pass or fail: *complete* (every expected
  fact is stated or clearly implied, and nothing contradicts one) and *grounded* (every claim is
  supported by the requirement text given). The answer passes only if both pass.
- **REQ-JUDGE-003:** The judge replies with JSON only: `complete`, `grounded`, `missingFacts`,
  `unsupportedClaims` and a one-sentence `reason` (a Markdown code fence around it is allowed).
  Anything else is a judge error, which fails the case and is counted apart from a model failure.
- **REQ-JUDGE-004:** The judge prompt has a version (`JUDGE_VERSION`). Changing the prompt means
  changing the version, so cached verdicts and human agreement figures always name the prompt
  they belong to.
- **REQ-JUDGE-005:** The judge uses a stronger model than the one that answers (Sonnet judges
  Haiku by default), so it is not grading its own answer style.

## Answer eval (`REQ-ANS`)

- **REQ-ANS-001:** `npm run eval:answers` runs the spec question set through Promptfoo: for each
  question it retrieves the top 5 requirements (REQ-RAG-003), asks Claude with the answer prompt
  (REQ-RAG-004), and grades the answer.
- **REQ-ANS-002:** An answerable question passes when the answer is not an abstention, cites at
  least one requirement, has no unsupported citation (REQ-MET-004), and the judge passes it. An
  unanswerable question passes when the answer is an abstention (REQ-MET-005); it needs no judge.
- **REQ-ANS-003:** The summary reports, overall and per tag: pass rate, judge complete and
  grounded rates, citation precision and recall, unsupported citation count, wrong refusals and
  wrong answers to unanswerable questions, and judge errors. It is written to
  `reports/answers.json`.
- **REQ-ANS-004:** `npm run eval:answers -- --check` fails if the pass rate, complete rate or
  grounded rate drops more than 5 points below `baselines/answers.json`, or if unsupported
  citations or wrong answers to unanswerable questions rise above it. The margin allows for model
  non-determinism; milestone 6 measures that non-determinism directly. Judge-based rates gate
  only while the judge is trusted (REQ-JV-004).

## Judge validation (`REQ-JV`)

An LLM judge is a model too, so its verdicts are checked against a person's before they gate
anything.

- **REQ-JV-001:** Human labels live in `datasets/judge-labels.yaml`. Each label names the
  question ID, a short hash of the exact answer it grades (the first 12 hex characters of its
  SHA-256), and the person's `complete` and `grounded` verdicts, using the same definitions as the
  judge (REQ-JUDGE-002). An optional note says why. The person labels without seeing the judge's
  verdict.
- **REQ-JV-002:** A label counts only if its answer hash matches the recorded answer it is
  compared with. A label for an answer that has since changed is reported as stale and left out.
- **REQ-JV-003:** For each criterion (complete, grounded) and for the overall pass, the agreement
  report gives the number of labelled answers, the confusion matrix (judge pass or fail against
  human pass or fail), accuracy, Cohen's kappa, the false-pass rate (judge passed what the person
  failed, as a share of the person's fails) and the false-fail rate (judge failed what the person
  passed, as a share of the person's passes), each rounded to 3 decimals. Kappa is null when it is
  undefined (both raters gave one value only), and so is a rate whose denominator is 0.
- **REQ-JV-004:** The judge is *trusted* when at least 40 answers are labelled and the kappa for
  the overall pass is at least 0.6 (substantial agreement). `npm run judge:agreement` prints the
  report, the disagreements with both sides' reasons, and the verdict, and writes
  `baselines/judge-agreement.json` with the judge version.
- **REQ-JV-005:** Agreement is tied to the judge version. When `JUDGE_VERSION` changes, the
  stored agreement no longer applies and the judge is untrusted until the answers are labelled
  against it again.

REQ-ANS-004 is refined by this: while the judge is not trusted, the pass, complete and grounded
rate checks are printed as warnings and do not fail the build. The checks that need no judge
(unsupported citations and wrong answers to unanswerable questions) always fail the build.

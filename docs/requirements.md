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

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

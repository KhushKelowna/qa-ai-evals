---
paths:
  - "test-cases/**/*.yaml"
---

# Naming rules

## Case IDs

- `TC-<AREA>-<NNN>`, where `<AREA>` matches the file's `area` and the requirement IDs, for
  example `TC-SCORE-014`.
- Number cases in the order they are written, starting at `001`. Never reuse or renumber an ID,
  even after a case is deleted, because reviews, bugs and automation refer to it.

## Titles

A title says **what** is done, under **which condition**, and **what happens**, in one line of
at most 100 characters, in plain present tense.

| Good | Why |
| --- | --- |
| `Upload with a wrong token returns 401` | Action, condition and outcome |
| `Score is null when no commit has two results` | Names the exact condition |
| `Upload of exactly 10 MB is accepted` | States which side of the boundary |

| Avoid | Why |
| --- | --- |
| `Verify that upload works` | Starts with filler, and has no condition or outcome |
| `Test 401` | Not readable without the steps |
| `Upload should be rejected if token is wrong` | "should" hides whether this is required |

Titles must not start with `Verify`, `Check`, `Ensure`, `Validate` or `Test that`, and must not
contain `should`. "Test" on its own is fine as a noun ("Test with 4 results has no score"),
because in this app a test is often the subject. The validator enforces this (REQ-RULE-004).

## Steps and expected results

- Steps are imperative and numbered by their order in the list: `Send POST /api/runs with ...`.
- Put concrete values in `testData` and refer to them by name in the steps, for example
  `` Send the report in `testData.report` ``.
- Each `expected` item is one observable fact. Do not combine two checks in one sentence.

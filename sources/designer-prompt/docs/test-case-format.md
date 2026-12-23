# Test case format

Test cases are YAML, one file per spec area, in `test-cases/`. YAML keeps them readable in a pull
request diff, which is where a human reviews them.

```yaml
area: INGEST
spec: 01-ingest.md
cases:
  - id: TC-INGEST-001
    title: "Upload with a wrong token is rejected with 401"
    traces:
      - requirement: REQ-INGEST-001
        quote: "A missing or wrong token returns HTTP 401"
    technique: negative
    level: api
    priority: P1
    risk: high
    preconditions:
      - "A project exists with a known API token"
    steps:
      - "Send POST /api/runs with a valid JUnit report and `Authorization: Bearer wrong-token`"
    expected:
      - "The response status is 401"
      - "No run is stored for the project"
    confidence:
      score: 90
      rationale: "The requirement states the status code exactly."
    review:
      status: draft
```

## Writing text values

Put every text value in double quotes, on one line: `title`, `quote`, `rationale`, `notes`, and each
item of `preconditions`, `steps`, `expected`, `assumptions` and `testData`. Without quotes, a colon and a
space turns the text into a map, and a leading backtick, `[`, `{` or `*` breaks the file.

- Write `\"` for a double quote inside the text, and `\\` for a backslash.
- IDs, numbers and the fixed values in the table below need no quotes.

A trace quote needs at least three words. When the words that matter are fewer, quote
more of the sentence around them.

## Fields

| Field | Required | Values |
| --- | --- | --- |
| `area` | yes | Upper-case area from the requirement IDs, e.g. `INGEST` |
| `spec` | yes | Spec file name in `specs/flaky-test-radar/` |
| `cases[].id` | yes | `TC-<AREA>-<NNN>`, unique (REQ-FMT-002) |
| `cases[].title` | yes | What is checked and the expected outcome, in one line |
| `cases[].traces` | yes, 1+ | `requirement` ID and a verbatim `quote` of at least three words from it (REQ-FMT-003, 004) |
| `cases[].technique` | yes | `happy-path`, `equivalence-partitioning`, `boundary-value`, `decision-table`, `state-transition`, `negative`, `error-guessing` |
| `cases[].level` | yes | `unit`, `api`, `ui`, `mobile`, `e2e` |
| `cases[].priority` | yes | `P1` (must pass to release), `P2`, `P3` |
| `cases[].risk` | yes | `high`, `medium`, `low` |
| `cases[].preconditions` | no | List of states that must hold before the steps |
| `cases[].steps` | yes, 1+ | Actions, one per item |
| `cases[].expected` | yes, 1+ | Observable results, one per item |
| `cases[].testData` | no | Map of named values used in the steps |
| `cases[].assumptions` | no | Where the spec was unclear and the designer had to assume |
| `cases[].confidence` | yes | `score` 0 to 100 and a `rationale` (REQ-FMT-006) |
| `cases[].review` | no | `status` (`draft`, `approved`, `flagged`, `rejected`) and `notes`. Defaults to `draft` |

## How the values are decided

The rule files in [`.claude/rules/`](../.claude/rules/) say how to choose each value. Claude Code
loads them whenever it works on a file in `test-cases/`.

| Rule file | Decides |
| --- | --- |
| [test-design.md](../.claude/rules/test-design.md) | Which cases a requirement needs, `technique` and `level` |
| [naming.md](../.claude/rules/naming.md) | `id`, `title`, `steps` and `expected` wording |
| [priority.md](../.claude/rules/priority.md) | `priority` |
| [risk.md](../.claude/rules/risk.md) | `risk` |
| [confidence.md](../.claude/rules/confidence.md) | `confidence.score`, `rationale` and when to set `review.status: flagged` |

The parts that can be checked mechanically are enforced by `npm run validate` (REQ-RULE-001 to 005
in [requirements.md](requirements.md)).

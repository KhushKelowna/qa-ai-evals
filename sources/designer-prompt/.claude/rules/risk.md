---
paths:
  - "test-cases/**/*.yaml"
---

# Risk rules

Risk says **how likely and how harmful** a failure in this behaviour is. It decides where the
deepest testing goes. Rate it as impact × likelihood.

## Impact

- **High:** wrong data is shown as true (a wrong flaky score or label), data is lost or
  duplicated, or someone without the token can write data.
- **Medium:** a feature does not work but the data is still correct, or there is a workaround.
- **Low:** cosmetic, or wording only.

## Likelihood

- **High:** complex logic (scoring, recency weighting, parsing two report formats), boundaries,
  time and time zones, or behaviour added through a clarification (`REQ-SCORE-009` to `012`).
- **Medium:** ordinary branching logic and input validation.
- **Low:** static content and simple display.

## Risk level

| Impact \ Likelihood | High | Medium | Low |
| --- | --- | --- | --- |
| **High** | `high` | `high` | `medium` |
| **Medium** | `high` | `medium` | `low` |
| **Low** | `medium` | `low` | `low` |

## Hot spots in Flaky Test Radar

These areas start at `high` unless the case clearly only touches display:

- The flaky score: windows, minimum results, per-commit flips, recency weights, rounding and labels
  (`REQ-SCORE`).
- Parsing JUnit XML and Playwright JSON into tests and outcomes, especially retries
  (`REQ-INGEST-010` to `014`).
- Tokens and authentication (`REQ-INGEST-001`, `REQ-INGEST-015`).
- Re-uploading the same CI run (`REQ-INGEST-006`).

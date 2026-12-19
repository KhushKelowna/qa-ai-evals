---
paths:
  - "test-cases/**/*.yaml"
---

# Priority rules

Priority says **when** a case must run and how bad it is to skip it. Decide it from the impact on
the people using Flaky Test Radar, not from how hard the case is to write.

| Priority | Meaning | Typical cases in this app |
| --- | --- | --- |
| `P1` | Must pass before any release. A failure blocks the release. | Authentication and tokens, uploads being stored or rejected correctly, the flaky score formula and labels, data being replaced instead of duplicated |
| `P2` | Should pass before a release. A failure needs a decision. | Filters, sorting, result strips, failure messages, empty states, mobile refresh |
| `P3` | Nice to check. A failure can ship with a known-issue note. | Wording, layout details, rare edge cases with a workaround |

## Rules

- Priority and risk are decided separately, then checked against each other: a `high` risk case
  is never `P3` (REQ-RULE-003).
- If a case protects against wrong data being shown as truth (a wrong score, a lost result), it
  is `P1` even when the screen it appears on is minor.
- Do not mark everything `P1`. Aim for roughly a quarter of cases at `P1` in each area. If more
  than half are `P1`, look again.

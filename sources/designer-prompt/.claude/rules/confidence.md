---
paths:
  - "test-cases/**/*.yaml"
---

# Confidence rubric

Confidence answers one question: **how sure are we that this case's expected result is what the
spec requires?** It is not about whether the app passes the case. A low score means a human must
check the case or the spec before the case is trusted.

## How to score

Start at 100 and subtract every deduction that applies. The score cannot go below 0.

| Deduction | When |
| --- | --- |
| −10 | The expected result is stated, but the exact value or wording has to be inferred (for example "a message naming the problem" with no exact text) |
| −15 | Each entry in `assumptions`: the spec does not say, so the case assumes |
| −20 | The expected result is not in the spec at all and comes from general good practice (typical for `error-guessing`) |
| −10 | Two requirements interact and the spec does not say which one wins |
| −10 | The case depends on time, time zones or ordering that the spec leaves open |
| −5 | The quoted line is vague in itself (words such as "quickly", "explain", "realistic") |

Write the `rationale` as the deductions you applied, for example:
`-10 exact error text not specified; -15 assumes the limit is in bytes (10 MB = 10,000,000).`
A case with no deductions says so: `Status code and condition are stated exactly.`

## What the score means

| Score | Band | What happens |
| --- | --- | --- |
| 90 to 100 | High | Expected result is stated in the spec. No human review needed |
| 70 to 89 | Medium | Small inference. The reviewer subagent checks it |
| 0 to 69 | Low | Set `review.status: flagged`. A human decides, and the spec may need a clarification |

## Rules the validator enforces

- A case scoring below 70 must not stay `draft`: it is `flagged` until a human approves or
  rejects it (REQ-RULE-001).
- A case with any `assumptions` cannot score above 85, because an assumption costs at least 15
  (REQ-RULE-002).

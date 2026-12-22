# AI never produces final numbers

Status: Accepted. Date: 2026-11 (rule in CLAUDE.md).

## Context

Models are fluent and wrong in ways that look right. Amounts, nutrition and diet verdicts
are things a user acts on.

## Decision

Scaling, units, nutrition, diet classification, inventory differences and costs are pure
functions with unit tests. A model may propose (a substitution, a time) and the app
recomputes every number itself. A refused proposal is shown with the reason.

## Consequences

- The diet variant flow recomputes nutrition and the diet verdict after every proposal and
  retries once with the reasons it failed.
- The food-safety table checks every optimized method; an unsafe step is refused.

# 0013 Receipts are read by AI as a draft and household items are opt-in

Status: Accepted

## Context

Receipts carry the real prices and the real shop. Typing them is the reason people stop
tracking. They also carry things that are not food: cleaning products, toilet paper, and
lasting goods such as a drill.

## Decision

- A new function mode `receipt` reads one to three photos. The AI only copies what is printed
  (names, counts, pack content, line prices, kind). It never calculates a price. This follows
  the rule that AI never produces final numbers: the app checks the copied lines against the
  printed total in code (`checkTotal`) and shows a warning when they differ.
- Nothing is saved before the user has checked every line, can change the name, and can set a
  line to food, household or skip. The shop is matched to the known stores and can be changed.
- Items have a `kind`: `food` or `household` (non-food consumables). Household items are
  switched on in the settings, or by the answer to a one-time question when the first one is
  seen (with "Don't show again"). They live in their own collapsible section in the shopping
  list and the stock, and never merge with food.
- Lasting non-food goods (tools, clothes, electronics), deposits, bag fees and discounts are
  skipped by default. The user can bring a line in.
- The mode runs on the free provider by default; `AI_PROVIDER_RECEIPT=anthropic` switches it
  when the free model misreads small print. A receipt not in euro is imported without prices.

## Consequences

- Needs a function redeploy. No new SQL: the mode name fits the existing `ai_usage` check.
- Prices read wrongly are caught by the total check, not silently stored.

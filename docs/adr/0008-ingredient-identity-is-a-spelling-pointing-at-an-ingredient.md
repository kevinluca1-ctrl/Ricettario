# Ingredient identity is a spelling pointing at an ingredient

Status: Accepted, built in part. Date: 2026-12-21 (from the Norish review, Phase 5).

## Context

Inventory, shopping, prices and aisles all hang off an ingredient. Matching by text means
"onion", "onions" and "onion, diced" are three things, and whatever the user teaches the app
about one is lost on the others.

## Decision

An Ingredient is one food known by many Spellings. Recipe lines, inventory and shopping
store the text as written plus the Spelling it resolved to. One resolver reads a text,
cleans it and finds the Spelling by its words, never by a contained word, and never asks an
AI. A text it cannot place becomes a new Ingredient flagged for review; a wrong match
silently lends one food's data to another, which is worse. A general food can be the parent of
a specific one ("onion" of "red onion"): a child with no aisle or icon uses its parent's.

## Consequences

- Phase 5 starts with this model, then builds inventory on it.
- `matchIngredientName` and `indexIngredients` become the resolver's first rungs.

## What was built

- `ingredient_spellings`, one resolver (`foodResolver`) and parents (`src/db/seed/parents.ts`).
- Changed by ADR-0016 (unknown plain names now become own ingredients). Until then, different from the decision: an unknown name stays text without a link instead of becoming a
  flagged new Ingredient, so the library is never filled with misspellings. The user links it by
  hand once and the spelling is remembered.

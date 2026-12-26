# "Flour" means plain flour

Status: Accepted. Date: 2026-12-26.

## Context

The ingredient list knows many kinds of flour. A recipe that only said "flour" led to a question each time, or to an
ingredient of its own without nutrition and without the allergen gluten.

## Decision

- General names mean the usual food: "Mehl", "Weizenmehl", "flour", "all-purpose flour", "farina", "farine" and "harina"
  are plain wheat flour (type 405). The list is in `src/features/ingredients/generalNames.ts`.
- Words that say nothing about the kind ("sifted", "for the tin", "a little") do not change that.
- Every other word does. Rice flour, chickpea flour, gluten-free flour or type 1050 are never taken for plain flour; the
  app looks for them in the list or asks.
- When the list learns a name that somebody had to create as an own ingredient, the own one is replaced by the known one
  in recipes, stock, shopping, prices and barcodes (`adoptKnownFoods`). The words of the recipe stay as written.

## Consequences

- Nutrition and gluten are right for old recipes too, without anybody doing anything.
- A recipe that means another flour but only says "flour" gets the values of type 405. They hardly differ, and the
  ingredient can be changed by hand.
- Only names that agree exactly are replaced. An own ingredient with nutrition values of its own stays.

## Alternatives

- **Remembering the first answer:** still one question for everybody, and each phone would know something else.
- **Leaving it to the AI:** it does not run without a connection, and it would sometimes decide differently.

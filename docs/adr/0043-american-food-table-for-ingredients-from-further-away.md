# The American food table for ingredients from further away

Status: Accepted. Date: 2026-12-26. Adds to decision D9 (European nutrition sources) in PLAN.md.

## Context

The library had 460 ingredients, most of them European. A recipe with cassava, okra or coconut milk
had no known ingredient and so no nutrition, allergens or diets. The two European tables hold few of
these foods, and their complete files are not in the repository.

## Decision

- 447 ingredients and 286 dishes are added. Names, origins and main foods are facts; every entry is
  written for this app, nothing is copied from a website.
- FoodData Central, SR Legacy (U.S. Department of Agriculture, 2018) is the third source. It is in
  the public domain. It is asked last: where BLS or CIQUAL has the food, that value is used.
- Its values are converted to the way Europe counts: carbohydrate without fibre, salt instead of
  sodium.
- Only the foods in use are committed (`scripts/nutrition/usda_sr_legacy.csv`), as published.
- What no table knows has no value. The recipe then says that its nutrition is incomplete. A
  relative stands in only where it is one in the kitchen too, and `mapping.csv` says `close` or
  `proxy`.
- An own ingredient with the same name becomes the one of the library by itself (`adoptFoods.ts`).
  A line whose food had been recognized by half of its name ("almonds, flour") is linked to the
  right one (`relinkFoods.ts`). What is written in a recipe stays as it is.

## Consequences

- Values from different tables stand next to each other. They differ by methods and varieties; the
  app calls its results estimates.
- Three cuisines cover more than their name said. They say so now, for example "Persian (with
  Central Asia)", and an import that says "Persian" still finds them.

## Alternatives

- **Values from the AI:** ruled out by the rules of the project; it never makes up numbers.
- **The branded foods of FoodData Central:** many more, but entered by manufacturers and often
  incomplete.
- **A cuisine for every country:** the filter would have more entries than most people have recipes.
  The place of a dish already names the country.

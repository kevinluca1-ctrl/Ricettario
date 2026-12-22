# Recipes and own ingredients in every language

Status: Accepted. Date: 2026-12-22. Replaces the last point of "What was built" in ADR-0008.

## Context

The library (ingredients, tags, places, dishes) is complete in German, English and Italian. What
the user adds was not: a recipe had only the words of its original, and sharing it in another
language translated the headings and units around them. A food the library did not have stayed
text, so there was nothing that could carry a name per language.

## Decision

- A translation is kept beside the recipe (`recipe_translations`), never instead of it. It maps
  each text of the original to its translation. After an edit only the changed text is missing.
- Amounts, units, times and temperatures are not part of a translation. The app writes them.
- A line that is just the name of a linked ingredient takes its name from the library, not from
  the AI. The word is then the same in every recipe.
- The page opens in the language of the app if the recipe has it, else in the original. The
  languages of a recipe are visible under its title. Missing texts are counted and said.
- AI translations of a recipe are checked by the user before saving. Without an account the same
  screen is filled in by hand.
- A food the library does not have becomes an own ingredient when a recipe or an item at home is
  saved. Only a plain name counts: no amount, list or remark.
- Whole names, plurals and learnt spellings link to the existing food. A name recognised only in
  part (a compound such as "Rispentomaten") stays text: no guess, and no second tomato.
- Names of own ingredients and own tags are translated automatically when signed in. This is the
  one AI result that is saved without a tap, because the user asked for it: it only fills an empty
  name, is marked, and can be changed under Settings, Own ingredients.
- Diet flags and allergens of an own ingredient are unknown. It never makes a recipe fit a diet.

## Alternatives

- One recipe per language: edits, photos and variants would drift apart.
- Translating on every view: needs a connection and an account to read one's own recipe.

## Consequences

- Recipes saved before this have own ingredients only after they are saved again.
- Recipes without a known original language get neither until "written in" is set.
- Existing modes are used (`translate`, `learn`), so translation needs no new deployment.

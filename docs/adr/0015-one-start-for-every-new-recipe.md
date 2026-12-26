# One start for every new recipe

Status: Accepted. Date: 2026-12-22. The panel with the suggestions was replaced by ADR-0038.

## Context

A new recipe began in different places: a menu on the overview, two buttons on a dish of the
library, a menu under AI ideas. Each led to another screen with its own rules. AI suggestions came
from three separate actions, and each filled field had its own keep button. There was no way to
get a complete recipe from only the name of a dish.

## Decision

- Every way leads to one start screen (`/recipe/import`; the route keeps its name because the
  share targets use it). It asks one thing first: do you know only the dish, or do you have the
  recipe already? One way is open at a time.
- New AI mode `compose`: a complete recipe from a name, servings, time, wishes and the diet
  profile, with the ingredients in groups. Given ingredients and steps stay as they are.
- Its amounts are a draft: the user sees them marked in the form before saving, and scaling,
  nutrition, diets and costs are still computed by our own functions (ADR-0003).
- What our data knows is checked by our data: conflicts with the diet profile come from the
  ingredient list, core temperatures from the food-safety table. Both warn, neither blocks.
- Origin and themes are suggestions in the form, not questions before it. Questions are only
  asked where a source was unclear.
- All suggestions of a form are in one panel, by area (basics, kind of dish, ingredients, steps,
  notes), with keep and remove. Editing a field keeps it. Saving keeps what is still there.
- One action "Fill empty fields with AI" replaces the separate ones. It writes the recipe when
  ingredients or steps are missing, and only describes it otherwise.

## Alternatives

- Saving the AI draft at once and editing later: breaks the rule that AI results are confirmed.
- Refusing a draft with a low core temperature: a pink steak is the user's choice.

## Consequences

- `compose` needs a new deployment of the Edge Function. Until then the app says the feature is
  not available, and all other ways work.
- The mode `dish` stays on the server for older app versions.

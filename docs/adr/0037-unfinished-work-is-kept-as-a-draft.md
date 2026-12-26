# Unfinished work is kept as a draft

Status: Accepted. Date: 2026-12-26.

## Context

Typing a family recipe takes a while, and phones ring. Leaving the form asked "Discard changes?", and when Android closed
the app in the background everything was gone without a question.

## Decision

- The form, the import and the page of a translation write what was typed into the table `recipe_drafts` while the user
  works, at the latest when the app goes to the background. Nobody has to do anything for it.
- Leaving asks nothing. A message says that the draft is kept, with a button to discard it.
- What is not finished shows on the overview, on the page of the recipe and at the start of a new recipe, under "Not
  finished yet". Tapping it goes on where the user stopped.
- The recipe itself changes only with "Save". Saving the recipe and removing the draft are one transaction.
- Photos of a draft stay until the draft is saved or discarded.
- An ingredient, theme or place that was deleted in the meantime is left out when the draft is saved.

## Consequences

- There is one draft per recipe and language, and one for each new recipe that was begun.
- Drafts are not in a backup: unfinished work stays on its device. Restoring a backup removes the drafts that belong to
  the recipes it replaces.
- Discarding is the only way to lose work, and it asks first.

## Alternatives

- **Saving every change into the recipe at once:** there would be no way back from a wrong tap, and half a recipe would
  show up in lists and shopping.
- **Keeping the question:** it does not help when Android closes the app.

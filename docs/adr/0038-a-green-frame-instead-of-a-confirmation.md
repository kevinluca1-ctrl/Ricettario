# What was filled in counts, and shows a green frame

Status: Accepted. Date: 2026-12-26. Replaces the panel with "Keep" and "Remove" from ADR-0015.

## Context

When the AI or the library filled in empty fields, a large green box at the top listed them, and the user was to keep or
remove them. The values were in the form already, so the box asked for something that had happened. People either tapped
"Keep all" without looking or did not know what the box wanted.

## Decision

- A value that was filled in is part of the form at once. "Save" is the confirmation, for the whole recipe.
- The field has a green, softly glowing frame with a small symbol; a screen reader hears where the value comes from. The
  frame goes with the first change to that field.
- One line above the fields explains the frame. Beside it, "Undo" takes back what came in last.
- Only empty fields are ever filled in. What the user wrote stays.
- Tags, cuisine, course and themes that belong to the recipe are green with a check. Gray is only for what is not chosen.

## Consequences

- The rule that AI results are drafts still holds: nothing is saved without the user's tap on "Save".
- Somebody can save without having looked at a green field. The frame, the review of an import and the check of diets and
  allergens on the phone make that visible, not impossible.
- "Undo" works while the form is open, not after the app was closed.

## Alternatives

- **A check mark at each field:** up to 19 taps for one recipe.
- **A color alone:** not visible to everybody, so there is a symbol and a spoken text as well.

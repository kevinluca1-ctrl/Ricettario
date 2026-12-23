# The user chooses the main recipe, and may overwrite it

Status: Accepted. Date: 2026-12-22. Extends ADR-0004.

## Context

The optimizer could only save a variant, and the recipe a group began with stayed on top for ever, even
when a variant had become the one that is cooked.

## Decision

- After optimizing, the user chooses: a new variant (chosen at the start, changes nothing), change the
  recipe and keep the old one as a variant, or overwrite the recipe. Overwriting asks once more.
- Any variant can become the **main recipe** of its group, from the menu of the variant or of the main
  recipe. Only the links on the way to the old main recipe turn around. The kind (regional, dietary,
  personal) belongs to the link and stays with it, because it says how two recipes differ.

## Consequences

- Switching back restores the group exactly, so the message has an Undo and there is no question before.
- Titles stay as they are: "Pizza (vegan)" keeps its name as the main recipe.
- The overview shows the main recipe of a group. Nothing is copied or deleted by a switch.
- The app still never changes a recipe without the user asking for it (ADR-0003, ADR-0004).

# 25. The guide watches what is true instead of counting taps

Date: 2026-12-22. Extended by ADR-0029 (one example per chapter, chapters about the AI).

## Context

The tour described twelve features on pictures. Someone new still had to find the buttons alone.

## Decision

- Five short chapters are done in the real app: first recipe, cooking, first stock item, shopping list,
  backup. A bar below every screen says the next thing to do, and a ring marks the control.
- The step to do is worked out from facts (open screen, content of the form, number of recipes). It is
  never stored. Whoever goes back or takes another way is told the right thing again.
- A chapter ends when the thing exists, not when a page was opened: the backup chapter needs a backup.
- Dialogs cover the bar, so the first hint for them stands inside the dialog.
- What was done without the guide counts as done. The tour stays as an overview.
- A "?" explains a screen in three lines at most, and offers to be shown where a chapter fits.

## Consequences

- A new way to do a step (another button) needs no change in the guide, a renamed button does: its name
  stands in `guide.json`. A test checks that every step and help topic has a text in each language.

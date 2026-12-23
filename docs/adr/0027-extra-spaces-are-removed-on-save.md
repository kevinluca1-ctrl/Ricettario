# 27. Extra spaces are taken out when a text is saved

Date: 2026-12-22

## Context

Texts arrive from keyboards, pages, scans and the AI, often with double spaces and spaces at the end.
Correcting them while someone types moves the cursor and fights the keyboard.

## Decision

- The columns that hold written text tidy it on the way into the database (`src/lib/tidyText.ts`): one
  space at most, none at the end. No field and no screen does it by itself.
- Nothing changes while typing.

## Consequences

- A new column for written text has to use the tidying column type in `src/db/schema/tables.ts`.
- Texts saved before are corrected the next time they are saved.

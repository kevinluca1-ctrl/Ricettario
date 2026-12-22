# Homes hold storage places

Status: Accepted. Date: 2026-12-22.

## Context

Stock knew four fixed places (fridge, freezer, pantry, spices). Real homes have a second
freezer in the basement, and some people look after two homes.

## Decision

- A home has storage places. A place has a kind (one of the four), and may have a name and a
  spot ("Basement"). Stock points at a place; `location` stays as the kind of that place, because
  shelf life, icons and suggestions depend on the kind.
- The pantry shows one home, or all. New things go to the home on screen, or to the first home
  while all are shown. Each home has its own shopping list.
- Existing stock moves into a first home with four places at the first start, by code that also
  runs after restoring an older backup.
- The word is "home". "Household" already means non-food items in the app.

## Consequences

- `location` and `place_id` have to agree. Only `resolvePlace` and `updatePlace` write them.
- Prices, shops and recipes belong to no home.
- Sharing a home between people stays out (D15).

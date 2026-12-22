# 22. Discover is built from rules and the user's own choices

Date: 2026-12-22

## Context

Discover had 14 fixed collections, half of them places in Italy and Germany, two of them with the
same dishes, and season for two countries. Nothing could be arranged. ADR-0021 says that the backup
carries two settings only: diet and allergens.

## Decision

- A collection is a rule, never a list somebody maintains. Every cuisine with eight or more dishes
  gets the same kind of tile. Which tiles are shown is a pure function of the month, the week and
  the user's choices, so the same week always looks the same and tests can go through a whole year.
- Two tiles on the screen never share more than half of the smaller one. Pinned tiles are exempt:
  the user asked for them.
- With favourite cuisines in the profile, no other cuisine comes up by itself.
- Own collections are a table (`my_collections`). Picked recipes are kept as ids in the row and not
  as references, so a recipe that comes back from the bin is in its collection again.
- Order, hidden sections, pinned and hidden collections and the season country describe the person
  and not the phone. They join diet and allergens in the backup. This widens ADR-0021.
- A season calendar needs a public source for that country, named in `docs/SOURCES.md`. Months are
  never guessed or taken from a model. Without a source the app names the neighbour it shows.

## Consequences

- The calendars are not equal: some count stored goods or greenhouses, Austria's only the fresh
  harvest. The app says which, and does not mix them.
- A key food stands in for ones the ingredient list lacks (fish sauce, coconut milk). The allergen
  filter on known dishes is therefore a help and not a promise, as it was before.

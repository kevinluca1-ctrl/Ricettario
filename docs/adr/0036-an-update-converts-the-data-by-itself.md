# An update converts the data by itself, and never costs a recipe

Status: Accepted. Date: 2026-12-26.

## Context

The database is on the phone, and the phone is often the only place where a recipe exists. Each new version may need
another shape of the data. Many people who use the app have never made a backup and should not have to know the word.
Until now the migrations ran at the start, and an error showed a message, but nothing checked afterwards whether
everything was still there.

## Decision

- Every version brings the data to its own state at the first start, from any earlier version, without a question.
- If there is something to convert, the app first copies the database file (`src/db/upgrade.ts`). Afterwards it checks
  that every recipe, ingredient line and step is still there and can be read. If not, the copy comes back, and the app
  says that the update did not work and that the recipes are safe.
- A migration only adds or converts. It never drops a table or column and never deletes rows. Migrations that exist are
  never edited. Both are guarded by tests: a search for deleting statements and a checksum per file.
- Conversions of the user's own rows live in one place, `convertOwnRows` (`src/db/seed/convert.ts`). It runs after an
  update and after a restore, so a backup of an older version is converted too.

## Consequences

- The first start after an update takes a moment longer and needs free storage for one more copy of the database (without
  the photos). An ordinary start is as fast as before.
- Columns that are no longer used stay in the database.
- A conversion must be able to run twice without harm.

## Alternatives

- **Asking for a backup before the update:** the people who need it most would tap it away.
- **Relying on the automatic backup:** it is off until somebody chooses a place for it.
- **Only testing the migrations:** tests know the data we think of, not the data that is on a phone.

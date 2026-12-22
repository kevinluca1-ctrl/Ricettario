# Deleted things move whole into the bin

Status: Accepted. Date: 2026-12-22.

## Context

Everything the user deletes should be kept for 30 days and come back complete: a recipe with
its lines, steps, photos and translations. The plan proposed a `deleted_at` column. That would
need a filter in every query, now and later; one forgotten filter shows a deleted recipe in
search, costs or a pantry check.

## Decision

Deleting takes the rows out of their tables and stores them as JSON in one row of `trash_items`
(`src/db/repositories/trash.ts`). Which rows belong to a thing is read from the foreign keys of
the schema. Restoring puts them back; a pointer to something that is gone meanwhile is emptied.
Photo files stay on the phone until the bin entry is removed. Entries older than 30 days are
removed at start. Backups hold the bin.

## Consequences

- No query has to know about deleting, and a new table with a foreign key is covered by itself.
- Something in the bin cannot be searched, and is stored in the shape of the day it was deleted.
  A later migration that renames a column has to think of that.
- This also ended a crash: deleting a shop that a stock or list line pointed to was refused by
  the database.

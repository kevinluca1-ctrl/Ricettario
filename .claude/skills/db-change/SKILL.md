---
name: db-change
description: Change the Ricettario SQLite schema or seed data safely (new column/table, new seed rows, renamed labels, nutrition mapping). Use before editing src/db/schema, src/db/seed or src/db/backup.
---

# Changing the database

## Schema (tables, columns)

1. Edit `src/db/schema/tables.ts` (types in `types.ts`). New columns need a default or must be
   nullable: existing installs get them through `ALTER TABLE`.
2. Generate the migration: `npx drizzle-kit generate --name <what_changed>`. Never edit an
   existing migration; never delete one. Check the SQL it wrote: it must not drop or delete anything
   (a test refuses it). Then `npx jest migration-upgrade -u` adds its checksum; only one line may be new.
3. Carry the field everywhere it must travel, in the same change:
   - Zod input schema (`src/features/recipes/schema.ts`) and form conversion (`form.ts`)
   - `toRecipeInput` in `src/db/repositories/recipes.ts` (variants copy through it)
   - backup: `TABLES` in `src/db/backup/backup.ts` if it is a new table
4. Tests: repository round trip, variant copy, backup round trip (`src/db/__tests__`).

## Converting rows the user has

- Never in a migration that deletes. Write a function and call it in `convertOwnRows`
  (`src/db/seed/convert.ts`): it runs after an update and after a restore of an older backup.
- It can run twice, never changes what the user wrote, and leaves a row alone when in doubt.
- Test it with rows as the older version wrote them, and with a restored old backup.
- `src/db/upgrade.ts` copies the database before and checks it afterwards (ADR-0036). Do not go around it.
- A field of the recipe also goes into `FIELDS` in `src/features/drafts/draftPayload.ts`.

## Seed data (ingredients, terms, places, themes, diets, nutrition)

- Ids are stable slugs; never rename or reuse one (recipes and backups point to them).
- Labels: capital first letter in every language, German nouns capitalised, proper nouns
  kept (`label-case.test.ts` enforces the first rule).
- Bump `SEED_VERSION` in `src/db/seed/index.ts` so existing installs pick the change up.
  Seeded rows are upserted; user-created rows and user overrides must never be touched.
- Nutrition: edit `src/db/seed/nutrition/mapping.csv`, then rebuild `values.json` with
  `scripts/nutrition/build_nutrition.py` (see `scripts/nutrition/README.md`). Mark stand-ins
  as `proxy` with a note.

Then run the `verify` skill.

# How the app is built

Principles, structure, budgets and the definition of done. It began as a review in December 2026 that led
to Phase 2.5; that work is finished, and this page describes the result.

## 1. The code at a glance

| Area          | State (2026-12-22)                                                                       |
| ------------- | ---------------------------------------------------------------------------------------- |
| Runtime       | Expo SDK 58, React Native 0.88, new architecture, Hermes, React Compiler; Android        |
| Code          | About 53,700 lines without seed data and tests; about 24,000 lines of tests in 209 files |
| Data          | 25 migrations, seed version 16                                                           |
| Quality gates | ESLint, strict TypeScript, Prettier, Jest, speed budgets, Android bundle; all in CI      |

## 2. Layers

| Folder          | Task                                                                                   |
| --------------- | -------------------------------------------------------------------------------------- |
| `app/`          | Screens. They put parts together and hold little logic of their own                    |
| `src/features/` | One folder per feature: its parts, its state and its pure logic with tests next to it  |
| `src/db/`       | Schema, migrations, seed, backup. `repositories/` is the only code that queries tables |
| `src/ui/`       | Shared building blocks. A new general part goes here, nowhere else                     |
| `src/theme/`    | Colours, spacing, corners, type                                                        |
| `src/i18n/`     | All texts in three languages                                                           |
| `supabase/`     | The Edge Function. `_shared/` is copied from `src/features/`, never edited there       |

## 3. Principles

1. **Fast by construction.** Screens read precomputed data; heavy work happens at write time, off the
   render path. Lists and queries have a budget (section 5) that `npm run bench` checks.
2. **One way to do each thing.** Shared primitives and one data-access pattern. A second way needs a
   reason in the review.
3. **Small files, clear layers.** The aim is under 250 lines per component file.
4. **Bugs caught before the phone.** Each migration is tested as an upgrade from every earlier version;
   each bug found on the phone gets a test before its fix.
5. **Small pull requests.** One topic each, reviewed before merge.

## 4. How it works

### A. Data layer

- **Queries follow their tables.** `ChangeTracker` (`src/db/changes.ts`) reads every SQL statement and knows
  which tables were written. `useDbQuery` re-runs only when one of its own tables changed, and only while its
  screen is in front.
- **Library data in memory.** Terms, places, themes, ingredients and diets are loaded once
  (`useCatalogQuery`).
- **Results are stored.** Nutrition and diet facts are written in the same transaction as the recipe
  (`src/db/repositories/derived.ts`), so list filters are plain SQL. They are built again after a seed
  update and a restore.

### Updates never cost a recipe

The rule for every new version, whatever it changes (ADR-0036): the data on the phone is converted by itself at the
first start, from any earlier version, and nobody needs a backup for it.

- Before a conversion the database file is copied. Afterwards every recipe, ingredient line and step must be there and
  readable, or the copy comes back (`src/db/upgrade.ts`).
- Migrations add or convert. They never drop or delete, and an existing one is never edited. Tests refuse both.
- Conversions of the user's own rows go into `convertOwnRows` (`src/db/seed/convert.ts`), so that a restored backup of
  an older version is converted too. Each can run twice, leaves the words of the user alone, and is tested with rows as
  the older version wrote them.
- A change of the data is tried once as a real update: the published version with recipes in it, then the new one on top.

### B. Rendering

- The React Compiler does the memoisation; by hand only where it cannot (queries, providers, hooks).
- FlashList for the recipe list, with 512 pixel thumbnails made in the background.
- Reordering by drag is our own, on Gesture Handler and Reanimated, with "move up" and "move down" for
  screen readers.

### C. Texts

- The linter refuses literal texts in the interface. Icon names and test ids are constants outside the
  components.

### D. Quality and process

- Jest with an in-memory database that runs the real migrations.
- Render tests for screens, a handler test for the Edge Function with a fake model, tests that guard spoken
  names, contrast, equal keys in all languages and stale copies of shared files.
- Maestro flows in `.maestro/` for what only a device shows.
- Project skills in `.claude/skills/` describe recurring tasks (`verify`, `db-change`, `ui-text`,
  `phone-check`).

### E. Crash reports

- Sentry (`src/lib/monitoring.ts`) starts only in builds with `EXPO_PUBLIC_SENTRY_DSN` and sends no names,
  recipes or screenshots.

## 5. Performance budgets

Measured by `npm run bench` on the 300-recipe archive (Mac, Node). CI fails above budget.
Each timing is the median of five batch averages. A second bench with 3,300 recipes, 2,000 items in stock and
500 recipes in the bin (`large.bench.ts`) shows where the app stops being quick; its limits are generous.
The bench first
times a fixed piece of work without app code (1.1 ms on the Mac) and stretches the budgets by how
much slower the machine is: at least `BENCH_BUDGET_FACTOR` (2 in CI), at most 4. The 0 ms row is
checked by `src/__tests__/db-query-invalidation.test.tsx` instead of a timing.

| Operation                                               | Budget |
| ------------------------------------------------------- | ------ |
| Recipe list query incl. filters                         | 3 ms   |
| Recipe detail (`getRecipe` + nutrition + diets)         | 3 ms   |
| Save recipe incl. derived data                          | 10 ms  |
| Work triggered on the list screen by an unrelated write | 0 ms   |

On the phone (release build): list scroll at 60 fps with 300 recipes, recipe opens in under
300 ms, keyboard input never drops characters.

## Definition of done

A change is done when all of these pass, and the commit says so only after they have:

1. `npm run lint`, `npm run typecheck`, `npm run format:check`.
2. `node scripts/sync-functions.mjs` leaves no diff (shared AI files copied to the function).
3. `npm test`, with a test for every new behaviour and a regression test for every bug found on the phone.
4. `npx expo export --platform android` builds.
5. New UI text exists in de, en and it, without an em dash.
6. New words are in `CONTEXT.md`; a decision that someone could later question is a record in `docs/adr/`.
7. `docs/STATUS.md` is updated at the end of the session.

Boundaries the linter enforces: no `any`, no literal UI strings, and the AI Edge Function is
called only from `src/features/import/ai/aiClient.ts` and `mealDbClient.ts` (ADR-0002).

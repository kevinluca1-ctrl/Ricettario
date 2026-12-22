# Engineering review and redesign (December 2026)

Status quo after Phase 0, Phase 1 and most of Phase 2, and how we build from here on.
Proposals in section 4 need approval before implementation (CLAUDE.md: plan first).

## 1. Where the project stands

| Area          | State                                                                                                                                                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phases        | 0 and 1 done and tagged; Phase 2 implemented, waiting for the phone check                                                                                        |
| Code          | ~9,400 app lines, ~1,850 seed lines, ~3,700 test lines (39 files, 329 tests)                                                                                     |
| Data          | 346 ingredients, 182 terms, 11 diets, 331 nutrition rows (BLS 4.0, CIQUAL 2020); 6 migrations; seed version 8 (at the review; now 8 migrations, seed version 11) |
| Runtime       | Expo SDK 58, RN 0.88, new architecture, Hermes, Expo Go on Android                                                                                               |
| Quality gates | ESLint (incl. i18n rule), strict TS, Prettier, Jest; GitHub Actions CI runs on every push (green)                                                                |

What works well and stays:

- Offline-first SQLite with Drizzle, synchronous repositories, generated migrations.
- Pure, tested engines for scaling, units, nutrition, diets, crop and timers.
- Versioned seeds with upserts that keep user overrides.
- Backup ZIP with transactional restore.
- Regression test for every bug found on the phone.

## 2. Findings

### 2.1 Responsiveness (most important)

Measured with `npm run bench` (300 recipes x 12 ingredient lines, Node on a Mac; a mid-range
phone is roughly 3 to 5 times slower):

| Query                         | Mac                          | Phone (est.) |
| ----------------------------- | ---------------------------- | ------------ |
| `listAllNutritionInputs`      | 22.6 ms                      | 70 to 110 ms |
| `recipeFacts` for all recipes | 25.8 ms                      | 80 to 130 ms |
| `listRecipes`                 | 1.4 ms                       | 5 ms         |
| search + place filter         | 5.4 ms (1.65 ms after 2.5.7) | 15 to 25 ms  |
| terms, places, ingredients    | under 1.5 ms each            | under 5 ms   |

1. **Global invalidation.** `useDbMutation` bumps one `dataVersion`; all 13 `useDbQuery` call
   sites re-run on any write, including those on screens that are hidden but mounted (tabs,
   stack). One timer tick or photo crop re-runs the whole list screen work: about 27 ms on the
   Mac, 80 to 140 ms on the phone, on the JS thread. This is the main source of jank as the
   archive grows.
2. **Nutrition and diets computed on read.** The list screen loads all nutrition inputs and
   classifies every recipe on each render pass, even when no diet or nutrition filter is set.
   The tables `recipe_nutrition` and `recipe_diets` exist in the schema but are never written.
3. **Lists.** `FlatList` instead of FlashList; thumbnails decode full-size photos (up to
   1600 px) for 72 px tiles.
4. **No React Compiler.** Every component re-renders its subtree on parent updates; memo is
   done by hand in a few places only.

### 2.2 Code structure

1. Large components mix state, layout and dialogs: `RecipeForm` (632 lines), recipe detail
   screen (365), `IngredientDialog` (366); repository `recipes.ts` (470).
2. Duplicated UI: pill/chip styles in `RecipeHeader` and `DietSummary`; section headers and
   empty states repeated per screen. No shared design tokens beyond the Paper theme.
3. `react-native-draggable-flatlist` was unmaintained and patched with `patch-package`
   (replaced in 2.5.6).
4. `babel-preset-expo` sits in `dependencies` instead of `devDependencies`.
5. The i18n lint allowlist has grown to 25 attributes and 16 callee patterns; each new one is
   a hole where real UI text can slip through.

### 2.3 Process and tooling

1. CI runs on push, but work lands directly on the feature branch: no pull requests, no review step, and pushes depend on the user.
2. Expo Go only: no development build, so no share intent (needed for Phase 3b import), no
   release-mode performance testing, no crash reporting.
3. No end-to-end tests. Gesture, keyboard and scrolling bugs (SwiftKey, nested lists, discard
   loop) were all found by hand on the phone. (2.5.8: first Maestro flows in `.maestro/`.)
4. No migration-upgrade test: a fresh database is tested, an old one upgraded step by step is
   not. (Added in 2.5.7: `src/db/__tests__/migration-upgrade.test.ts`.)
5. Work goes straight to the feature branch in large commits; no review step.

## 3. Principles from here on

1. **Fast by construction.** Screens read precomputed data; heavy work happens at write time,
   off the render path. Every list and query has a budget (section 5) that `npm run bench`
   enforces.
2. **One way to do each thing.** Shared primitives (text input, pill, section, list row,
   dialog) and one data-access pattern. A second way needs a reason in the code review.
3. **Small files, clear layers.** `app/` screens compose; `src/features/*` own state and UI;
   `src/db` owns data; engines stay pure. Target under 250 lines per component file.
4. **Bugs caught before the phone.** Each touch-related flow gets a Maestro flow; each
   migration gets an upgrade test; CI runs everything on every push.
5. **Small pull requests.** One topic per PR, reviewed with `/code-review` before merge.

## 4. Redesign proposal

### A. Data layer (biggest gain)

- **Table-scoped invalidation.** Replace the global `dataVersion` with per-table versions fed
  by `addDatabaseChangeListener` from expo-sqlite (enable `enableChangeListener`). Each
  `useDbQuery` declares the tables it reads; it re-runs only when one of them changes.
- **Hidden screens do not re-query.** Combine with `useIsFocused`: stale queries re-run when
  the screen regains focus, not in the background.
- **Reference catalog in memory.** Terms, places, themes, ingredients and diets are small and
  change rarely; load once into an immutable catalog, rebuilt only when their tables change.
- **Persist derived data.** On each recipe save, compute nutrition and diet flags and write
  `recipe_nutrition` and `recipe_diets` in the same transaction (plus a one-time backfill
  migration step and a rebuild after seed updates). List filters become SQL `WHERE` clauses.
  Expected: list screen work drops from ~27 ms to ~2 ms on the Mac.

### B. Rendering

- Enable the React Compiler (`experiments.reactCompiler` in `app.json`) and remove hand-made
  memoisation where the compiler covers it.
- FlashList for the recipe list and atlas lists.
- Thumbnails: generate a 256 px thumbnail when a photo is added (expo-image-manipulator), store
  its path next to the photo, backfill existing photos once.
- Replace `react-native-draggable-flatlist` with a small reorder list built on Reanimated and
  Gesture Handler (or up/down buttons as a fallback), and drop `patch-package`.

### C. Code structure

- Split `RecipeForm` into section components (basics, photos, ingredients, steps, equipment,
  facts) with one `useRecipeFormState` hook; split the detail screen the same way.
- `src/ui/`: `Pill`, `PillRow`, `Section`, `EmptyState`, `ListRow`, `ConfirmDialog`,
  `StableTextInput`, design tokens (spacing, radii, type scale).
- Move icon names, test ids and other non-visible literals to constants so the i18n allowlist
  can shrink back to a handful of entries.
- Move `babel-preset-expo` to `devDependencies`.

### D. Tooling and process

- **Development build** with EAS (`npx eas-cli build --profile development`), installed once on the
  phone; Expo Go stays possible for quick checks while we only use Expo Go modules.
- **Sentry** (`@sentry/react-native`) for crash and performance reports from the phone, without
  personal data.
- **Maestro** flows for: create recipe, type with keyboard in every field, reorder, discard,
  scale, cook mode, backup and restore.
- **Migration-upgrade test:** build a database at each past migration with fixture data, run
  the current migrations and seeds, assert nothing is lost.
- **CI** (GitHub Actions): lint, typecheck, format, tests, bench budgets, Android export.
- **Workflow:** branch per topic from `main`, PR, `/code-review`, CI green, phone check for
  visible changes, then merge. Project skills in `.claude/skills/` describe the recurring
  tasks (`verify`, `db-change`, `ui-text`, `phone-check`).

### E. Roadmap

Insert **Phase 2.5 Foundation** before Phase 3b; everything after builds on it.

| Step  | Content                                                                        | Size |
| ----- | ------------------------------------------------------------------------------ | ---- |
| 2.5.1 | PR workflow on `main`, `babel-preset-expo` move                                | S    |
| 2.5.2 | Table-scoped invalidation + focus-aware queries + catalog                      | M    |
| 2.5.3 | Persisted nutrition and diets, SQL filters, backfill                           | M    |
| 2.5.4 | React Compiler, FlashList, thumbnails                                          | M    |
| 2.5.5 | `src/ui` primitives, split RecipeForm and detail screen, shrink lint allowlist | M    |
| 2.5.6 | Replace draggable list, drop patch-package                                     | S    |
| 2.5.7 | Migration-upgrade test, bench budgets in CI                                    | S    |
| 2.5.8 | Development build, Sentry, first Maestro flows                                 | M    |

Phase 2 is ticked after the user's phone check, independent of 2.5. Phase 3b (smart entry
and import) follows 2.5 and needs the development build for the share intent.

## 5. Performance budgets

Measured by `npm run bench` on the 300-recipe archive (Mac, Node). CI fails above budget.
Each timing is the median of five batch averages. The bench first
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

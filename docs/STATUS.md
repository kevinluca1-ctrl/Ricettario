# Status and handoff

Read this first in a new session, together with CLAUDE.md, docs/PLAN.md and
docs/ENGINEERING.md. Update it at the end of every working session.

Last updated: 2026-12-04 (session 2)

## Where we are

- Remote: `https://github.com/kevinluca1-ctrl/Ricettario.git`. Tags: `v0.1-phase0`,
  `v0.2-phase1`, `v0.3-phase2` (Phase 2 confirmed on the phone and ticked in docs/PLAN.md).
- Phase 2.5 Foundation is approved and listed in docs/PLAN.md. Workflow from now on: topic
  branch from `main`, pull request, `/code-review`, CI green, phone check for visible changes,
  merge. CI runs on pull requests and on pushes to `main`.
- Branches (local, not pushed yet; Claude cannot push):
  - `main`: Phase 2 tick + Phase 2.5 in the plan (= `v0.3-phase2`).
  - `foundation/2.5.1-workflow`: `babel-preset-expo` in devDependencies, CI triggers.
  - `foundation/2.5.2-scoped-queries` (stacked on 2.5.1): `ChangeTracker` in
    `src/db/changes.ts` reads every SQL statement through Drizzle's logger; `useDbQuery`
    re-runs only when one of its own tables changes and only on a focused screen;
    `useCatalogQuery` shares terms, places, themes, ingredients and diet definitions.
- 340 tests pass; lint, typecheck, format and the Android export are clean.

## Waiting for the user

1. Push: `git push -u origin main foundation/2.5.1-workflow foundation/2.5.2-scoped-queries --follow-tags`,
   set `main` as the default branch on GitHub, open PRs (2.5.1 into `main`, 2.5.2 into 2.5.1
   or into `main` after 2.5.1 is merged).
2. Phone check of 2.5.2 (data refresh behaviour, see the checklist in the session summary):
   favourite toggle, edit and save, delete, new recipe, new custom tag, restore a backup,
   cooking mode timers.
3. Approval of the 2.5.3 plan below.

## Proposed plan for 2.5.3 (persisted nutrition and diets)

- `src/db/repositories/derived.ts`: `refreshRecipeFacts(db, recipeIds?)` computes nutrition
  and diet status with the existing pure engines (`computeNutrition`, `classifyDiets`) and
  upserts `recipe_nutrition` and `recipe_diets`. Keeps `user_override` rows untouched.
- Called inside the same transaction as `createRecipe`, `updateRecipe`, variant creation and
  restore. Full rebuild when ingredients, ingredient nutrition or diet definitions change
  (seed run with a new `SEED_VERSION`, user override edits). Backfill: a one-time rebuild
  keyed in `app_meta` (`derived_version`), so no SQL migration is needed; bumping the key
  rebuilds after engine changes.
- List filters: diets via `EXISTS (select 1 from recipe_diets where status = 'compliant')`;
  ranges via `json_extract(per_portion, '$.kcal')` plus `completeness >= MIN_COMPLETENESS`.
  The list screen drops `listAllNutritionInputs` and `recipeFacts`.
- Detail screen keeps computing live for the chosen servings (scaling, optional ingredients
  toggle); the stored row is for lists and filters only.
- Tests: stored facts equal live `recipeFacts` for every fixture; saving, deleting an
  ingredient line, a diet threshold change and a seed bump all refresh; filter results equal
  the old in-memory filter. Bench: list query with diet and range filters under 3 ms, save
  under 10 ms.
- Open question: backup keeps exporting the two derived tables (harmless) or skips them and
  rebuilds on restore (smaller files, one source of truth). Proposal: skip and rebuild.

## Next after that

2.5.4 to 2.5.8, then Phase 3b (offline dish dictionary, smart entry, import), which needs the
development build from step 2.5.8 for the share intent.

## Working notes

- Run Metro with `npx expo start -c` in a terminal tab; the user scans the QR code with Expo
  Go on Android.
- The user's keyboard is SwiftKey; test text input changes with that in mind.
- `rm` and writes into the repo's `data/` folder are blocked by permissions.
- Plugins suggested for this project: expo, react-native-best-practices, typescript-lsp,
  code-review.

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
- Branches (local, not pushed yet; Claude cannot push). Each is stacked on the previous one:
  - `main`: Phase 2 tick + Phase 2.5 in the plan (= `v0.3-phase2`).
  - `foundation/2.5.1-workflow`: `babel-preset-expo` in devDependencies, CI triggers.
  - `foundation/2.5.2-scoped-queries`: `ChangeTracker` in `src/db/changes.ts` reads every
    SQL statement through Drizzle's logger; `useDbQuery` re-runs only when one of its own
    tables changes and only on a focused screen; `useCatalogQuery` shares terms, places,
    themes, ingredients and diet definitions.
  - `foundation/2.5.3-derived-facts`: `src/db/repositories/derived.ts` stores nutrition and
    diet status on every save; list diet and range filters and the random pick are SQL;
    `ensureRecipeFacts` backfills on start (keyed `derived_version` = engine.seed version);
    backups skip the derived tables and restore rebuilds them.
  - `foundation/2.5.4-rendering`: React Compiler on (app.json; also in Jest via
    babel.config.js so tests run compiled code), FlashList for the recipe list, 512 px list
    thumbnails (`photos.thumb_uri`, migration 0006) made on import and backfilled in the
    background by `useThumbnailBackfill`.
- 362 tests pass; lint, typecheck, format and the Android export are clean.
- Bench (Mac, 300 recipes): list with diet + range filter 0.95 ms (was ~25 ms with the
  in-memory engines), save incl. facts 3.8 ms, full rebuild 163 ms (once after an update,
  roughly 0.5 to 0.8 s on the phone at startup).

## Waiting for the user

1. Branches up to 2.5.3 are pushed. Push 2.5.4:
   `git push -u origin foundation/2.5.4-rendering`. Set `main` as the default branch on
   GitHub and open PRs in order.
2. Phone check of 2.5.2 to 2.5.4 together. Restart Metro with `npx expo start -c` first
   (Babel config and dependencies changed).

## Notes for later steps

- `recipe_diets.reasons` stores reason kinds only; the detail screen computes full reasons
  live for the chosen servings.
- User diet overrides (`user_override`) have no UI yet. Refresh keeps them, but a restore
  drops them because derived tables are not backed up. Back them up separately when an
  override UI arrives.
- Hand-written `useMemo`/`useCallback` stay for now; remove them where the compiler covers
  it once the compiled build is confirmed on the phone (part of 2.5.5).
- FlashList is only on the recipe list; the atlas has no long lists yet.
- When ingredients, ingredient nutrition or diet definitions become editable in the app,
  call `rebuildAllRecipeFacts` (or refresh the affected recipes) in the same transaction.

## Next after that

Next step: 2.5.5 (`src/ui` primitives, split RecipeForm and the detail screen, shrink the i18n lint allowlist). Then 2.5.6 to 2.5.8, then Phase 3b (offline dish dictionary, smart entry, import), which needs the
development build from step 2.5.8 for the share intent.

## Working notes

- Run Metro with `npx expo start -c` in a terminal tab; the user scans the QR code with Expo
  Go on Android.
- The user's keyboard is SwiftKey; test text input changes with that in mind.
- `rm` and writes into the repo's `data/` folder are blocked by permissions.
- Plugins suggested for this project: expo, react-native-best-practices, typescript-lsp,
  code-review.

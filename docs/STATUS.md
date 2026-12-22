# Status and handoff

Read this first in a new session, together with CLAUDE.md, docs/PLAN.md and docs/ENGINEERING.md. Update
it at the end of every working session. What changed when is in the git history; why it is the way it
is, in `docs/adr/`. This page only says where things stand and what is easy to get wrong.

Last updated: 2026-12-22 (all documentation revised)

## Where we are

- Everything up to Phase 14 is merged into `main`. **Phase 16 (easier to use) is on the branch
  `phase16/easier-to-use`**. It needs no new APK, no function deploy and no SQL; migrations 0023 and 0024 run by
  themselves.
- Phase 15 (suggestions from the app) is planned but not approved. Phase 13 (groups and a feed) must
  not be started. Cloud sync is not built (ADR-0007 stays proposed).
- The app runs on the owner's Android phone as a development build (`app.ricettario`).
- Way of working: one branch from `main` per topic, pull request, green CI, phone check for visible
  changes, merge.

## What is open

1. **Phone checks 88 to 117** in docs/AUDIT.md (shared files and all of Phase 16). Phase 16 was only
   looked at in the browser, and the AI chapters of the guide only up to signing in.
2. The acceptance run of Phase 3: ten inputs, among them a handwritten recipe in German and one in
   Italian.
3. Sentry is built in but has no project; without a DSN nothing is sent.
4. The Maestro flows have never run on a device.
5. Not measured: how well the free model quotes when a recipe is dictated (ADR-0020 names the switch).

## Where things are

| Topic                   | Code                                                                            | Decisions            |
| ----------------------- | ------------------------------------------------------------------------------- | -------------------- |
| Database, repositories  | `src/db/`                                                                       | ADR-0001             |
| AI: requests and rules  | `src/features/import/ai/`, function in `supabase/functions/ai-extract-recipe/`  | ADR-0002, 0003, 0010 |
| Variants, main recipe   | `src/db/repositories/variants.ts`, `src/features/recipes/`                      | ADR-0004, 0030       |
| Import, all sources     | `src/features/import/`, start screen `app/recipe/import.tsx`                    | ADR-0015, 0028       |
| Step photos of websites | `src/features/import/stepImages.ts`                                             | ADR-0026             |
| Titles, marks in steps  | `src/features/titles/`, `src/features/recipes/mentions.ts`                      | ADR-0023, 0024       |
| Translations            | `src/features/translation/`, `src/db/repositories/translations.ts`              | ADR-0016, 0028       |
| Suggestions in the form | `src/features/suggestions/`                                                     | ADR-0005, 0009       |
| Search                  | `src/features/search/`                                                          |                      |
| Pantry, homes, barcodes | `src/features/pantry/`, `src/features/barcode/`, `src/db/repositories/homes.ts` | ADR-0008, 0012, 0019 |
| Receipts, prices, shops | `src/features/receipt/`, `src/features/prices/`                                 | ADR-0013             |
| Dictation               | `src/features/speech/`, `src/features/dictation/`                               | ADR-0020             |
| Discover, season        | `src/features/discover/`                                                        | ADR-0022             |
| PDF, Word, text         | `src/features/export/`                                                          |                      |
| Backup, recycle bin     | `src/db/backup/`, `src/features/backup/`, `src/db/repositories/trash.ts`        | ADR-0014, 0018       |
| Profile                 | `src/features/profile/`, `src/db/repositories/profile.ts`                       | ADR-0021             |
| Guide, help, tour       | `src/features/guide/`, `src/features/help/`, `src/features/welcome/`            | ADR-0025, 0029       |
| Settings                | `src/features/settings/`, pages at `/settings/<topic>`                          |                      |
| Shared building blocks  | `src/ui/`, `src/theme/`                                                         |                      |

## Easy to get wrong

**Database**

- `useDbQuery` re-runs only when one of its own tables changes, and only on a focused screen.
- Nutrition and diet results are stored on every save (`derived.ts`). If ingredients, their nutrition or
  diet rules become editable, call `rebuildAllRecipeFacts` in the same transaction. Backups leave these
  tables out; a restore builds them again.
- `user_override` of a diet has no screen yet, and a restore would drop it.
- A backup carries the recipes with photos, stock, shops, prices, profile, recycle bin and a few personal
  settings (ADR-0021, ADR-0022), not the settings that belong to the phone.
- Written text is tidied by the column types in `tables.ts` when it is saved (ADR-0027).

**Screens**

- The content of a Paper `Portal` renders at the PaperProvider, outside `DatabaseProvider`: database hooks
  run in the component that renders the `<Portal>`, never inside it.
- Android draws the app from edge to edge and does not shrink a page for the keyboard. Pages with text
  fields use `FormScroll` from `@/ui`; sheets use `BottomSheet`.
- Text fields are `StableTextInput`. Android keyboards rewrite what is typed, so test typing on the phone.
- The windows for a step, an ingredient and a group keep the edits when closed by a tap beside them. The
  other windows of the app do not.
- The web version is only for design checks. It has no keyboard functions, no camera and no share target.

**Import and AI**

- Shared files of the function are copied by `scripts/sync-functions.mjs`; a test fails when they are old.
- Several large recipe sites refuse automatic readers. The app says so and offers to paste the text.
- Pages without machine-readable recipe data are read by the AI and get no step photos.
- `description` of a website is advertising copy and is never filled in.
- The function's Word path loads `mammoth` late and is not covered in Jest.
- An unlinked dish name is looked up on Wikidata only after the one-time notice is answered.

**Library data**

- 460 ingredients, 423 dishes, 270 places, 40 themes; `SEED_VERSION` 16. Dish times and key foods were
  written from general knowledge and checked by tests for form only. Corrections are welcome.
- The nutrition values of most cheeses are those of a close relative (`close` or `proxy` in
  `mapping.csv`), because the source files are not in the repository.
- Country names are generated (`scripts/build-countries.mjs`), because the phone's JavaScript engine is
  not known to translate country codes.

## Working notes

- Metro for the development build: `npx expo start --dev-client`, with `-c` after changes to
  dependencies or configuration. Only one Metro at a time (port 8081). If the phone cannot load the
  script, start it with `REACT_NATIVE_PACKAGER_HOSTNAME` set to the computer's Wi-Fi address.
- Browser preview: `node scripts/web-preview.mjs`.
- A new APK is needed after changes to native modules, icons or the splash screen; a function deploy
  after changes in `supabase/functions/`. The owner does both.
- The README screenshots come from the browser preview with sample recipes (600 pixels wide, WebP).

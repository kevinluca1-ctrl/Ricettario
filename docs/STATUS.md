# Status and handoff

Read this first in a new session, together with CLAUDE.md, docs/PLAN.md and docs/ENGINEERING.md. Update
it at the end of every working session. What changed when is in the git history; why it is the way it
is, in `docs/adr/`. This page only says where things stand and what is easy to get wrong.

Last updated: 2026-12-27 (1.0.1 is being prepared as the first public release)

## Where we are

- Everything built so far is merged into `main`: up to Phase 14, **Phase 16 (easier to use), Phase 17 (first
  release)** and **Phase 18, step 1 (who may use the AI, ADR-0033)**. Phases 16 to 18 need a new APK
  (`expo-intent-launcher` and the permission to install); migrations 0023 and 0024 run by themselves.
- For Phase 18 the SQL file `20261223000000_ai_access.sql` has run, the owner's account is approved and the
  function is deployed (2026-12-23). The app on the phone reads its own access.
  Reading a receipt through the new function worked. One attempt before it lost its connection while the AI was
  reading and never finished on the server; the cause is not known, the next one worked. If it comes back: the
  receipt page says "no connection" for every error, also for one after the answer (`app/pantry/receipt.tsx`).
  Still open: the rest of checks 133 to 137.
- GitHub's machines differ a lot in speed. A test may take 20 seconds (`testTimeout` in `package.json`), because
  one ran past the usual 5 on a slow machine although nothing was wrong. The release build runs the same tests.
- **Version 1.0.0 is published on GitHub since 2026-12-25** (built 2026-12-23, internal version 3, from
  `55d5123`). It installed over the development build on the owner's phone and kept everything (check
  119). The tag `v1.0.0` was set too early once and moved before anything was built. It was meant as a trial;
  1.0.1 is to be the first version for everybody.
- **1.0.1 is written, not built**: people delete their account in the app, accounts are by invitation, and the app
  links to a page with the legal notice and contact (ADR-0034, merged). The app asks before diet and allergies go to
  the AI (ADR-0035, branch `feature/ai-diet-consent`).
- For 1.0.1 the SQL file `20261224000000_delete_own_account.sql` has run and sign-ups are off (both looked up on the
  server on 2026-12-25). `delete_own_account()` exists with the right permissions, but **has never been called**: its
  first real use is check 142.
- **Phase 19 (easier editing)**, branch `feature/easier-editing`, on top of `feature/ai-diet-consent`: all of it is
  built and tested on a computer, not on a phone (checks 147 to 188). It needs **the function deployed again** (ten
  pages, languages, feedback, serving size) and no SQL. The old function keeps working with the new app, only a seventh page and
  feedback are refused. Feedback also needs the secret `GITHUB_ISSUES_TOKEN` (docs/SUPABASE.md); without it the app
  says that it is not set up yet and keeps the words.
- Issues 10, 11 and 12 are solved on that branch and close by themselves when it reaches `main`.
- The update from the published state (`main`) to this branch was tried in a browser: the recipe stayed, and its
  "Mehl" became plain flour. On a phone it is check 150.
- **The repository is protected** (2026-12-27, all looked up afterwards): GitHub looks for leaked keys and stops a push
  that has one, warns of weak packages, takes private reports (SECURITY.md), runs nothing from a stranger's pull request
  before the owner agrees, allows only GitHub's own actions, and locks published releases. `main` cannot be deleted
  or overwritten and changes only by pull request (the owner's rule "Protect main"). Not switched on, because they have a drawback: a green CI as a condition for merging, and limits on who may write issues or open pull requests.
- GitHub names ten weak packages (cross-spawn, glob, minimatch, parse5, esbuild). They belong to the tools that build
  and test; none is in the finished app (looked up in the source map). Update them with the Expo packages below.
- Phase 15 (suggestions from the app) is planned but not approved. Phase 13 (groups and a feed) must
  not be started. Cloud sync is not built (ADR-0007 stays proposed).
- The owner's Android phone runs the release 1.0.0. It does not load from Metro. To try changes there again, make a
  new development build (docs/RELEASING.md, Rules that keep updates working).
- Way of working: one branch from `main` per topic, pull request, green CI, phone check for visible
  changes, merge.

## What is open

1. **The phone checks still open** are listed at the top of docs/AUDIT.md (between 89 and 188). With 1.0.0 on the
   phone these passed: updating over the old app, backup, restore, offline, large text, dark mode, the back
   gesture, the first guide. **Not yet tried there: the automatic backup (122) and installing a new version from
   inside the app (124).**
2. Before 1.0.1 can be built, the owner has the page with the legal notice checked and puts it online (it is filled
   in), and its address goes into `.env` (`EXPO_PUBLIC_LEGAL_URL`). Still to decide: a licence for the repository.
   **"Sign out" does nothing without a connection** (`signOut` in `src/features/account/account.ts`): the library
   keeps the sign-in if it cannot reach the server, unlike the comment there says. Older than 1.0.1, not fixed.
3. 14 Expo packages are a few patches behind (`npx expo install --check`). Left alone right before the
   release, because the installed ones are proven on the phone. Update them first thing afterwards.
4. The acceptance run of Phase 3: ten inputs, among them a handwritten recipe in German and one in
   Italian.
5. Sentry is built in but has no project; without a DSN nothing is sent.
6. The Maestro flows have never run on a device.
7. Not measured: how well the free model quotes when a recipe is dictated (ADR-0020 names the switch).

## Where things are

| Topic                   | Code                                                                            | Decisions            |
| ----------------------- | ------------------------------------------------------------------------------- | -------------------- |
| Database, repositories  | `src/db/`                                                                       | ADR-0001             |
| AI: requests and rules  | `src/features/import/ai/`, function in `supabase/functions/ai-extract-recipe/`  | ADR-0002, 0003, 0010 |
| Who may use the AI      | `src/features/account/useAiAccess.ts`, `AiHint.tsx`, table `ai_access`          | ADR-0033             |
| Account, legal notice   | `src/features/account/`, `src/features/settings/LegalRow.tsx`                   | ADR-0034             |
| Diet and the AI         | `src/features/diets/useDietConsent.ts`, `DietConsentDialog.tsx`                 | ADR-0035             |
| Variants, main recipe   | `src/db/repositories/variants.ts`, `src/features/recipes/`                      | ADR-0004, 0030       |
| Import, all sources     | `src/features/import/`, start screen `app/recipe/import.tsx`                    | ADR-0015, 0028       |
| Step photos of websites | `src/features/import/stepImages.ts`                                             | ADR-0026             |
| Titles, marks in steps  | `src/features/titles/`, `src/features/recipes/mentions.ts`                      | ADR-0023, 0024       |
| Translations            | `src/features/translation/`, `src/db/repositories/translations.ts`              | ADR-0016, 0028       |
| Suggestions in the form | `src/features/suggestions/`                                                     | ADR-0005, 0009, 0038 |
| Drafts                  | `src/features/drafts/`, `src/db/repositories/drafts.ts`                         | ADR-0037             |
| Updating the data       | `src/db/upgrade.ts`, `src/db/seed/convert.ts`                                   | ADR-0036             |
| What is new             | `src/features/news/`, `app/news/`, `src/features/welcome/Pager.tsx`             | ADR-0044             |
| Search                  | `src/features/search/`                                                          |                      |
| Pantry, homes, barcodes | `src/features/pantry/`, `src/features/barcode/`, `src/db/repositories/homes.ts` | ADR-0008, 0012, 0019 |
| Receipts, prices, shops | `src/features/receipt/`, `src/features/prices/`                                 | ADR-0013             |
| Dictation               | `src/features/speech/`, `src/features/dictation/`                               | ADR-0020             |
| Discover, season        | `src/features/discover/`                                                        | ADR-0022             |
| PDF, Word, text         | `src/features/export/`                                                          |                      |
| Export preview          | `src/features/export/components/ExportPreview.tsx`                              |                      |
| Backup, recycle bin     | `src/db/backup/`, `src/features/backup/`, `src/lib/zip.ts`                      | ADR-0014, 0018, 0032 |
| New versions            | `src/features/updates/`, `.github/workflows/release.yml`, docs/RELEASING.md     | ADR-0031             |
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
- Anything that converts rows of the user belongs into `convertOwnRows`, never into a deleting migration (ADR-0036).
- Written text is tidied by the column types in `tables.ts` when it is saved (ADR-0027).

**Screens**

- The content of a Paper `Portal` renders at the PaperProvider, outside `DatabaseProvider`: database hooks
  run in the component that renders the `<Portal>`, never inside it.
- Android draws the app from edge to edge and does not shrink a page for the keyboard. Pages with text
  fields use `FormScroll` from `@/ui`; sheets use `BottomSheet`.
- Windows with fields end with `DialogActions` from `@/ui` (one filled button), plain questions use
  `ConfirmDialog`.
- Labels must survive the largest system font: `Segmented` stacks by itself; two buttons side by side set
  `maxFontSizeMultiplier={PAIRED_LABEL}`.
- The browser returns at most 1 MB per query, the phone has no such limit. Around 700 recipes the web
  version starts to fail; that is not a bug of the app.
- Text fields are `StableTextInput`. Android keyboards rewrite what is typed, so test typing on the phone. The field
  takes a text from outside only if it is no late echo of its own; echoes come in the order of typing.
- The windows for a step, an ingredient and a group keep the edits when closed by a tap beside them. The
  other windows of the app do not.
- `RecipeForm` needs a `draft`: whoever shows the form says where unfinished work is kept (`useFormDraft`). A new field
  of the recipe also goes into `FIELDS` in `draftPayload.ts`, or it is missing after a restart.
- The web version is only for design checks. It has no keyboard functions, no camera and no share target.
- **The web preview talks to the real Supabase project.** Expo reads the address from `.env` itself, whatever is
  passed at the start, so a test sign-in there creates a real account. To try signing in, copy the project to a
  temporary folder, give the copy an `.env` with a local address, and look into the built file before typing.

**Import and AI**

- Shared files of the function are copied by `scripts/sync-functions.mjs`; a test fails when they are old.
- A screen that uses the AI asks `useAiAccess`, not `useAccount`: `blocked` says why it is closed (`AiHint` shows
  it), and whatever runs without a tap waits for `ready`. `useAccount` is only for TheMealDB and the settings.
- Several large recipe sites refuse automatic readers. The app says so and offers to paste the text.
- Pages without machine-readable recipe data are read by the AI and get no step photos.
- `description` of a website is advertising copy and is never filled in.
- The function's Word path loads `mammoth` late and is not covered in Jest.
- An unlinked dish name is looked up on Wikidata only after the one-time notice is answered.

**Library data**

- 907 ingredients, 709 dishes, 334 places, 102 tags; `SEED_VERSION` 17. Dish times and key foods were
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

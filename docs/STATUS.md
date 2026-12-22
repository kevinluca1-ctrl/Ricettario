# Status and handoff

Read this first in a new session, together with CLAUDE.md, docs/PLAN.md and
docs/ENGINEERING.md. Update it at the end of every working session.

Last updated: 2026-12-22 (easier to use; one import for everything; guide by example)

## Where we are

- Remote: `https://github.com/kevinluca1-ctrl/Ricettario.git`. Tags: `v0.1-phase0`,
  `v0.2-phase1`, `v0.3-phase2` (Phase 2 confirmed on the phone and ticked in docs/PLAN.md).
- Phase 2.5 Foundation is approved and listed in docs/PLAN.md. Workflow from now on: topic
  branch from `main`, pull request, `/code-review`, CI green, phone check for visible changes,
  merge. CI runs on pull requests and on pushes to `main`.
- Since 2026-12-22 everything is merged into `main`, the default branch, and the old topic branches
  are gone. New work: one branch from `main`, one pull request. What each old branch brought:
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
  - `seed/cheeses` (on 2.5.4): 110 cheese varieties in DE/EN/IT with aged sub-variants,
    `SEED_VERSION` 10 (Kashkaval added after the phone check). Nutrition borrows the food code of the closest cheese already mapped
    (`close`/`proxy` in `mapping.csv`), because the BLS/CIQUAL source files are not on
    this machine; Harzer has none. With the source files, exact codes for Brie, Camembert,
    Cheddar, Edam, Comté, Manchego, Halloumi and others would improve the numbers.
  - `foundation/2.5.5-ui-primitives` (on `seed/cheeses`): `src/ui` with `Pill`, `Section`,
    `ConfirmDialog` (used by recipe header, diet summary, detail screen, four confirm
    dialogs); RecipeForm split into `components/form/` (632 to 285 lines) with
    `useLeaveGuard`; `RecipeMoreInfo` out of the detail screen (365 to 257 lines); the
    i18n lint rule checks only text props (label, title, placeholder, ...) instead of
    excluding 24 non-text props, guarded by a test; hand-written memoisation removed
    where the compiler compiles the component (kept for `useDbQuery` queries, providers,
    hooks and CropEditor). 2.5.5 is done.
  - `foundation/2.5.6-reorder` (on 2.5.5): `ReorderSheet` rebuilt on Gesture Handler 3
    (`usePanGesture`) and Reanimated: drag starts on the handle, rows make room, the list
    scrolls at the top and bottom edges, screen readers get "move up" and "move down".
    Position maths in `src/features/recipes/reorder.ts` (unit tested).
    `react-native-draggable-flatlist`, `patch-package`, `postinstall` and `patches/` are
    gone. Jest now loads the Reanimated, Worklets and Gesture Handler mocks
    (`jest.setup.ts`, with a no-op for a Reanimated 4.7 CSS handler call under jest-expo).
  - `foundation/2.5.7-safety-nets` (on 2.5.6): migration-upgrade test builds a database
    at each of the 7 past migrations with user data (recipe, lines, step, photo, own
    ingredient, own tag), upgrades, seeds and rebuilds facts, and checks the schema equals
    a fresh one and nothing is lost. The bench asserts the budgets of ENGINEERING.md
    section 5; CI runs it with `BENCH_BUDGET_FACTOR=2` and also builds the Android
    bundle. The bench caught the place filter at 4.9 ms (budget 3): the recursive place
    lookup ran once per recipe; now it is one uncorrelated subquery (1.55 ms).
  - `foundation/2.5.8-dev-build` (on 2.5.7): `expo-dev-client` and `eas.json` with
    `development` (dev client APK), `preview` (release APK for Maestro) and `production`
    profiles. Sentry (`@sentry/react-native`, `src/lib/monitoring.ts`) starts only when
    `EXPO_PUBLIC_SENTRY_DSN` is set; it sends no personal data (no user, request, extras,
    console breadcrumbs or breadcrumb texts; no screenshots), tested. Source map upload is
    off (`SENTRY_DISABLE_AUTO_UPLOAD` in `eas.json`) until a Sentry project exists. Four
    Maestro flows in `.maestro/` (create and cook, reorder steps, discard, typing) with a
    Jest guard that their test ids exist. Not run yet: this Mac has no Maestro, emulator or
    EAS login.
- Phase 3b started offline (the plan's own prompt says to begin with the dictionary schema
  and the pure suggestion functions; online sources wait for the user's license review):
  - `smart-entry/3b.1-dish-dictionary` (on 2.5.8): `dishes` table (migration 0007, own
    rows in backups), 149 seeded dishes in DE/EN/IT with local names and aliases, cuisine,
    course, origin place, typical difficulty and times, key ingredients; 29 Sardinian.
    `SEED_VERSION` 11. Pure functions in `src/features/suggestions/`: `matchDishes`
    (accent, umlaut and typo tolerant, own archive first on equal fit) and
    `mergeSuggestions` with confirm, confirm all, clear (never overwrites typed values).
    No UI yet.
  - `smart-entry/3b.2-title-suggestions` (on 3b.1): typing a title lists known dishes
    (own recipes first, then the dictionary); picking one sets the title and fills
    local name, cuisine, course, difficulty, times and origin as suggestions. Suggested
    fields are tinted with "Suggested from: ..." and a Keep button; typing in a field
    keeps only that field; a bar offers "Keep all" and "Remove". Typed values are never
    overwritten. `useFormSuggestions` uses react-hook-form `subscribe` (not `watch`) so
    the React Compiler still compiles RecipeForm. Maestro flow `title-suggestions.yaml`.
  - `smart-entry/3b.3-ingredient-rows` (on 3b.2), F57: when an ingredient row is linked
    to a canonical ingredient, the dialog shows "Usually in your recipes" with the
    median amount per serving from the user's own lines (most used unit), scaled to the
    form's servings and rounded like the portion scaler, plus up to three usual
    preparations. Chips fill a field only on tap, and only while that field is empty.
    Pure functions in `src/features/suggestions/ingredientUsage.ts`; query
    `listIngredientUsage`. The dish dictionary has no amounts, so only the archive
    feeds this.
  - `smart-entry/3b.4-archive-habits` (on 3b.3), F58: cuisine, course and tag pickers
    start with "Your usual" (terms used in at least two own recipes, most used first;
    hidden while searching), and a new recipe starts with the servings most own recipes
    have. Pure functions in `src/features/suggestions/archiveHabits.ts`; query
    `listHabitRows` (originals only, newest first).
  - `smart-entry/3b.5-photo-attribution` (on `chore/expo-58.1.1`): photos get `source`
    (own, wikimedia, import, ai_illustration; default own), `license`, `license_url`,
    `author`, `source_url` (migration 0008). `addRecipePhotos` takes an optional
    attribution; backups carry it. The photo viewer shows "Photo: author, license
    (source)" for photos that are not the user's own and opens the source page on tap;
    Commons HTML is stripped (`src/features/photos/credit.ts`). No UI creates such
    photos yet: Commons suggestions and imports will.
  - `feature/step-photos` (on 2.5.5), merged into `smart-entry/3b.5-photo-attribution`
    on 2026-12-07: photos per preparation step for cooking mode. No migration
    (`photos.owner_type = 'step'` existed); steps keep their ids across edits
    (`src/db/repositories/steps.ts`), step input carries its photos, `updateRecipe`
    returns files to delete, variants copy step photo files. Step dialog: camera/gallery,
    view, remove; unsaved files are deleted when the form closes. Cooking mode shows a
    200 px strip, tap for the full photo; the recipe card shows a chip with the count.
    Shared `PhotoViewer` (now with the credit line as footer) and `usePhotoPicker`.
  - `smart-entry/3b.6-wikidata` (on 3b.5, 2026-12-07), level 3 of 6.10: when the own
    recipes and the dictionary have no good fit (no name starting with the typed text),
    the title field looks the name up on Wikidata after a 700 ms pause, from 3 letters.
    Two requests: `wbsearchentities` (top 7 hits) and one SPARQL query that keeps only
    food (instance or subclass of Q2095 within 5 subclass steps; unbounded took 8 to 17 s,
    bounded about 2 s) and reads names, aliases, country ISO and image file. Up to three
    results, marked "From Wikidata"; picking fills title, local name, cuisine and origin
    as suggestions (country and cuisine only when Wikidata names one country). User-Agent
    names the GitHub repository (Q1). Answers are cached 90 days in `online_lookups`
    (migration 0009, not backed up); errors and time-outs (5 s) are silent and not cached.
    Settings has "Online suggestions" (on by default, D12); nothing is sent until the
    one-time notice in the title suggestions is answered ("Allow" or "Not now", which
    turns it off). Pure code in `src/features/suggestions/online/wikidata.ts`, tested on
    live answers saved as fixtures.
  - `smart-entry/3b.7-commons-photos` (on 3b.6, 2026-12-07), level 4 of 6.10 (F54):
    recipes keep the Wikidata item of their dish (`recipes.wikidata_id`, migration 0010,
    set on a Wikidata pick; form, variants and backups carry it). A recipe with an item
    and no photo shows "Suggested photo" above the empty photo area: image (loaded from
    upload.wikimedia.org with the User-Agent), "Photo: author, license (Wikimedia
    Commons)", "Use as cover" and "Dismiss". Use downloads about 1600 px, stores it like
    a gallery photo with its attribution and opens the crop editor; Dismiss is kept per
    recipe in device storage. Only public domain, CC0, CC BY, CC BY-SA without
    restrictions, JPEG, PNG or WebP. Answers (also "no photo") cached as
    `commons:<item>`. Commons reports the asked width but may serve the original or a
    standard size, so only the shape is taken from it. 131 of 149 dictionary dishes
    have a Wikidata item (`src/db/seed/dishWikidata.ts`, checked by hand, SEED_VERSION
    12); picking a dictionary dish or an own recipe passes it on. Missing: most
    Sardinian specialties, trofie al pesto, tagliatelle al ragù, mushroom risotto,
    orecchiette. Wikidata names are capitalised. Recipes saved before keep no item.
- 605 tests pass; lint, typecheck, format, the Android export and the bench are clean.
- Development build: EAS project `@kevinluca1/ricettario` is linked (commit 0b532d2) and
  the first development APK was built and installed on the phone (2026-12-04). The dev
  build is a separate app (`app.ricettario`) with its own storage: the user's recipes
  and photos are still in Expo Go and move over with a backup export and restore.
- Bench (Mac, 300 recipes): list with diet + range filter 0.95 ms (was ~25 ms with the
  in-memory engines), save incl. facts 3.8 ms, full rebuild 163 ms (once after an update,
  roughly 0.5 to 0.8 s on the phone at startup).

- Phase 3 started 2026-12-07: `phase3/3.1-draft-schema` (on 3b.7) defines the DraftRecipe
  contract in `src/features/import/draft.ts` (zod and relative imports only, so the Edge
  Function can share it): confidence High/Medium/Low per field, raw ingredient line kept,
  free-text cuisine/course/tags mapped by the app, suggested origin and themes,
  uncertainties that drive the questionnaire, source and reader recorded. Approved by the
  user on 2026-12-07; D2 decided: optional login.
- 3.2 website import (branch `phase3/3.2-url-import`, on 3.1), no AI and no UI yet:
  - `ingredientLine.ts`: amount, unit and name from DE/IT/EN lines, leading or trailing
    amounts, fractions, ranges (kept for a question), "q.b."/"nach Geschmack", optional,
    Chefkoch plural markers. Pure, shared with the Edge Function.
  - `jsonLd.ts`: finds schema.org Recipe in the page (arrays, `@graph`, `@id` references),
    reads times, servings or a yield note, sections, ingredient groups ("Für den Teig:"),
    step minutes and °C when a step names exactly one, author, site and photo. Nutrition
    from sites is ignored (the app computes its own). GialloZafferano's photo numbers in
    steps are removed for that site only.
  - `urlImport.ts`: loads the page (15 s, contact header as for Wikidata) and names each
    failure: blocked, not found, offline, not a page, no recipe.
  - Draft got one optional field, `imageUrl` (the page's photo, for the cover suggestion).
  - Tested on saved pages from Chefkoch, GialloZafferano, BBC Good Food, EAT SMARTER and
    Misya (only the JSON-LD kept, long texts cut because the repository is public).
    Lecker.de has no JSON-LD, Allrecipes, Serious Eats, Sally's and Benedetta refuse
    automatic readers: those go to the AI reader (3.5) or to pasting the text.
- 3.3 draft mapping (branch `phase3/3.3-draft-mapping`, on 3.2), pure, no UI yet:
  - `mapDraft.ts` turns a draft into form values plus questions. Ingredients: whole name,
    then singular guesses (Eier, Tuorli, Äpfel), descriptive words dropped (große, fresh,
    DOP), parts of the line, compounds (Knoblauchzehen, Weizenmehl). Only an exact match
    is filled in; anything else is a question with up to 4 candidates.
  - Cuisine and course from site words ("Primi piatti", "Backen", "Italienische", "Dinner,
    Main course"), tags only when the app has the same tag. Unknown words stay hints;
    no terms are created. Origin and themes are questions, not prefilled.
  - Seed version 13: other names for 19 ingredients (Parmesan, Vanillinzucker,
    Schlagsahne, Pfeffer, caffè, ...), also used by the normal ingredient search.
  - On the five saved pages 33 of 41 ingredient lines match exactly; the other 8 are
    questions with the right ingredient among the candidates (except "Fett für das Blech").
- 3.4 website import screens (branch `phase3/3.4-import-screens`, on 3.3), waiting for the
  phone check:
  - Small link button above the + on the list opens `app/recipe/import.tsx`: link, then
    questions as chips (only those with something to decide, all skippable), then
    `RecipeForm` as review screen with `ImportSourcePanel` on top (original lines on
    demand, open website). Nothing is saved before Save; leaving the review asks first.
  - Not in 3.4: sharing into the app (F60, needs a native module and a new development
    build) and offering the website's photo as cover (`draft.imageUrl` is already read).
- 3.5 AI reader and optional login (branch `phase3/3.5-supabase-guide`), code done, not
  deployed, not phone-checked:
  - Supabase project exists (EU). The URL and the publishable key are in `.env`
    (`EXPO_PUBLIC_SUPABASE_*`, public by design).
  - Settings > Account: sign in with an email link (PKCE, redirect `ricettario://auth/callback`,
    handled by `app/auth/callback.tsx`; `shouldCreateUser` is true since 2026-12-19: anyone may register, see the spending limit below).
    Session in AsyncStorage (no new native module, so no new dev build is needed).
  - `supabase/functions/ai-extract-recipe`: needs a signed-in user (checked in code,
    `verify_jwt = false` in `supabase/config.toml` because the publishable key is not a JWT),
    sends text to Claude Sonnet 5.5, Zod validation plus one retry, nothing stored or logged.
    The logic is `src/features/import/ai/extract.ts`; `scripts/sync-functions.mjs` copies it
    with `draft.ts` and `units.ts` to `supabase/functions/_shared` (a test fails when stale).
  - Import screen: "Read with AI" appears for a page without recipe data (its visible text
    is sent) and for pasted recipe text; signed-out users are sent to Settings. The draft
    goes through the same questions and review as a website import.
  - Photo, PDF and DOCX input: 3.6 below. TheMealDB: see Phase 3b rest.
- Phone check of 3.4 on 2026-12-19 (EAT SMARTER carbonara): import works; three findings,
  fixed on `phase3/3.5-supabase-guide` (not yet re-checked on the phone):
  - The website's `description` is advertising copy: `mapDraft` no longer prefills the short
    description for `source.kind === 'url'`; the text is shown under "Show the original".
  - Cover photo: `coverPhoto.ts` offers the page photo (credit: author or site, photo source
    `import`); the review panel has a switch, off by default; on Save the photo is downloaded
    (`coverPhotoClient.ts`) and added only when the switch is on. A failed download saves the
    recipe without it. Step photos: see "Step photos from web pages" below.
  - Translation: the function has a second mode, `{mode: 'translate', texts, to}`
    (`ai/translate.ts`, shared like extract). The model gets only words (title, description,
    notes, ingredient names, preparations, group labels, steps; `translateValues.ts`). Every
    number of a text must come back unchanged (decimal comma and point read alike), else one
    retry, else an error: the AI never changes an amount, time or temperature. The button
    "Translate to ... with AI" shows when the recipe language differs from the app language
    and replaces the form values (translate before editing); result is a draft to check.
    Needs the function redeployed (`ai-extract-recipe`, same command as before). The saved
    recipe's original language becomes the app language after a translation.
  - `supabase/.temp` is now git-ignored.

- 3.6 scans and documents (branch `phase3/3.6-scans-documents`, on 3.5), code done, not
  deployed, not phone-checked:
  - Function: the request may carry `files` (`checkFiles` in `ai/extract.ts`): up to 6 photos
    of one recipe in page order, or exactly one PDF, or exactly one Word file; each file at
    most 7 M base64 characters, all together 12 M (a 413 `ai_too_large` answer). Photos and
    PDFs go to Claude as image and document blocks (prompt version `extract-2`: one recipe
    over all pages, handwriting doubts become low confidence plus a question). A Word file
    is turned into text in the function with `mammoth` (loaded late, because its zip library
    needs a global `Buffer`; checked with Node on a small docx, not run under Deno here).
    Source kinds `photo_text`, `pdf`, `docx` are set from the files, not by the model.
  - App: the import screen has "Or read photos or a file" under the link: camera, gallery
    (stored photos are 1600 px JPEGs, so they are sent as they are), PDF or Word picker.
    Pages can be moved earlier or removed; documents and scans do not mix. Needs sign-in.
  - Review: the scans show as a strip above the form, tap to open full size next to the
    draft; the switch "Keep the scans with the recipe" is on by default and stores them as
    photos with source `import` on Save (the first becomes the cover); off deletes the files.
    Leaving without saving deletes them too.
  - Not in 3.6: sharing into the app (F60), dish photos. Open: the acceptance test with the
    family's handwriting (2 photos to be provided), and a redeploy of the function.

- Phase 3b rest, on the same branch (code done, not deployed, not phone-checked):
  - F56 "Start from a known recipe": the import screen has a TheMealDB search (English
    names). The function proxies the search (`mode: 'themealdb'`, only the search word is
    sent; `ai/mealDbRequest.ts`), the app checks the answer with Zod (`mealDb.ts`) and
    `mealToDraft` makes a normal draft (source kind `themealdb`, credit "TheMealDB" plus the
    meal page). Servings are unknown, so the questionnaire asks. The photo is offered as
    cover only when TheMealDB flags it Creative Commons (`strCreativeCommonsConfirmed`).
    The function reads the key from the secret `THEMEALDB_KEY`; without it, it falls back
    to the free test key "1" (development only, docs/SOURCES.md section 5).
  - AI fallback for an unknown dish: in the title suggestions an extra row "Ask the AI about
    ..." appears when signed in, the title has 3+ letters and nothing local or online fits
    well. A tap sends only the dish name (`mode: 'dish'`, `ai/dish.ts`); the answer is checked
    with Zod and mapped by `suggestions/aiDish.ts` to cuisine, course, difficulty, typical
    minutes, origin and themes, only where the app has the same term, place or theme. They
    appear as suggestions marked "AI draft" (keep, edit or remove), never over typed values.
  - All function modes are in one function: read recipe (text, files), translate, dish,
    themealdb. One deploy covers all of them. See docs/AUDIT.md for the checklist.

- Open registration and spending limit (2026-12-19, after the user could not sign in because
  the address had no account): the app now creates an account for a new address when its
  email link is opened. Because every AI call spends the owner's key, the function counts
  calls per user in `ai_usage` (RLS: own rows only; migration
  `supabase/migrations/20261219000000_ai_usage.sql`, to be run once by the user before the
  next deploy) and answers 429 over the limit (`ai/quota.ts`: weights read 5, files 8,
  translate 3, dish 1, TheMealDB 1; 40 units an hour, 150 a day). The app shows "used up
  for now" (`ai_limit`). If the table is missing the function answers 503 and makes no
  call (fails closed). Not done: CAPTCHA, own SMTP, deleting old usage rows.

- Step photos from web pages (2026-12-19, reworked 2026-12-22, ADR-0026): `stepImages.ts` finds
  the images beside each step in the page when the recipe data names none, and removes the photo
  numbers GialloZafferano leaves in its texts. The review panel shows a switch (off by default),
  the count and a preview. On Save `loadStepPhotos` loads them behind a dialog with progress and
  "Skip the rest"; joined photos (`_strip_1-3`) are cut into single ones. At most 60 per recipe.
  Translated and edited steps keep their photos, reordered-and-changed ones get none.
- Wide photos (more than 2:1): whole in cooking mode in a row that scrolls, turned on the full
  screen, full width in the PDF. Three photos of a step share one row in PDF and Word.
- Keyboard (2026-12-22): Android draws the app from edge to edge and no longer shrinks a page for the
  keyboard. Pages with text fields use `FormScroll` from `@/ui` instead of `ScrollView`: it ends
  where the keyboard begins and scrolls the active field into view. Dialogs do not use it yet.
- Edge Function handler tests (`supabase/functions/ai-extract-recipe/__tests__/handler.test.ts`):
  run the real `index.ts` with fakes for Deno, Supabase, the model and TheMealDB. They cover
  auth (401), the spending limit (503 when the table is missing, 429, weights), every mode,
  scans, PDF and the size answers (413). Word files are not covered in Jest because mammoth
  loads with a dynamic import; that path was checked by hand.
- Blank list covers after a backup restore (phone, 2026-12-19): the restore brings back
  photos but not list thumbnails; for two of three recipes the list stayed blank until the
  app was restarted, while the recipe pages showed the photo. Root cause not proven. Three
  layers now make it self-healing: (1) `CroppedImage` shows the full photo when the thumbnail
  fails to load (`fallbackUri`, used by the list); (2) at every start and after every
  restore `repairThumbnails` forgets thumbnails whose file is gone, so the background job
  makes them again; (3) Settings, Photos: counts (photos, waiting for a thumbnail, thumbnail
  file missing, photo file missing), "Check again" and "Repair thumbnails". Regression
  tests: photoHealth, thumbnail-backfill (lost file), cropped-image-fallback,
  photo-health-section. The earlier note about the project folder move was wrong: the
  photos had been lost with the development build's storage and came back from the backup of
  2026-12-07 (3 recipes, 7 photos); later recipes are not in it.

- Sign-in by emailed code (2026-12-19): tapping the email link did nothing on the phone
  (the app link is swallowed by the mail app or browser, cause not proven). Settings,
  Account now also takes the code from the email (`verifyLoginCode`, `verifyOtp` type
  email). Needs the email templates Magic Link and Confirm signup to contain
  `{{ .Token }}` (docs/SUPABASE.md step 4).

- Ingredient matching (2026-12-19, user feedback on the carbonara import): a line is linked to
  the closest library ingredient without asking when exactly one fits; the other words
  (adjectives, size, freshness) go to the line's Preparation in the recipe's language
  ("durchwachsener Speck" -> Speck + "durchwachsen", "streaky bacon" -> bacon + "streaky";
  German adjective endings are trimmed). The recipe's language decides between names that
  exist in several languages (German "Speck" is bacon). A family word with variants
  ("Pecorino") gets the variant the dish points to (title, local name, cuisine, origin,
  tags) with the other likely variant as an alternative line ("or Pecorino Sardo"); with no
  hint, Romano or Sardo (`variantPreference.ts`, add families there). Several unrelated
  candidates and compounds (Mehl) still ask; an unknown line stays free text, the library
  is never extended. The AI prompt (extract-3, files extract-4) now puts adjectives in
  `preparation`; needs a function redeploy.

- Share into the app, F60 (2026-12-19, branch `phase4/ai-enrichment`): `expo-share-intent` 9
  (Expo 58) with Android filters for text, PDF, Word and images (several images at once);
  iOS is switched off (`disableIOS`) until an iOS build exists. `ShareIntentBridge`
  (root layout) turns what arrives into a `SharedItem` (`shared.ts`, pure and tested) and
  opens the import screen: a link is read at once, shared text waits for the AI button, a
  PDF or Word file and photos fill the files section. Nothing goes to the AI before the
  user taps. Needs a NEW development APK (native module and intent filters):
  `npx eas-cli build --profile development --platform android`, install, then share a link from
  the browser and a PDF from Files. Expo Go ignores the bridge.

- Phase 4 and the second half of Phase 3 (2026-12-19, branch `phase4/ai-enrichment`, built
  in one unsupervised run; NOT yet checked on the phone, see AUDIT.md):
  - TheMealDB plus AI (`enrich` mode): after picking a meal the AI fills only the empty
    fields (cuisine, course, tags, themes incl. history and seasonal, times, difficulty,
    origin, local name), using the library's own names; the database's ingredients, method
    and source are never touched; a failed AI step still imports the plain recipe.
  - "Browse web" photo option (since 2026-12-22 Wikimedia Commons first, Openverse as
    backup because of its limit of 10 searches a day): search by the recipe title (CC0, public domain,
    CC BY, CC BY-SA), credit saved, only after a tap, only with online suggestions on.
  - Narrow "Suggested from" note wraps by words.
  - F60 share into the app (see the entry above).
  - Phase 4: `optimize` (method optimizer, deterministic food-safety table in
    `features/optimize/foodSafety.ts`, accept per step, saved as a linked variant), `variant`
    (diet variant, the app recomputes nutrition and the diet rule, one retry, before and
    after, kind "dietary"), `family` (dish family review, "Also known as" line on the card,
    join an existing family), `recognize` (photo to candidates, ingredients, questions,
    then the normal import review or a TheMealDB search). All run in the one function
    `ai-extract-recipe` through `ai/modes.ts`; costs in `ai/quota.ts`.
  - To go live: run `supabase/migrations/20261220000000_ai_usage_modes.sql` in the SQL
    Editor, redeploy the function, build a new development APK (share intent), then do
    the Phase 4 section of AUDIT.md.

- Overnight hardening pass (2026-12-19, same branch, no new features): the function now
  refuses a body that is not an object (`null` crashed it with a 500); the food-safety
  keywords match word starts for short words (avocado was read as goose); a failed save of
  an optimized or diet variant deletes the half-made copy; handler tests for all new modes
  and their usage weights; share bridge tests. 843 tests. The function needs a redeploy for
  the null-body fix.

- Norish review (2026-12-21, docs and lint only, no app code): `CONTEXT.md` glossary, nine
  decision records in `docs/adr/` (0006 is the TheMealDB course bug, 0007 to 0009 are
  proposed), a Definition of done in ENGINEERING.md, an ESLint rule that only
  `aiClient.ts` and `mealDbClient.ts` may call the Edge Function, and PLAN changes: new
  Phase 4b (AI after saving), ingredient identity first in Phase 5, aisle per store and pack
  arithmetic in Phase 8, other-app import in Phase 7, sync as replay with parked conflicts in
  Phase 10, F61 to F63, D15 and D16. Norish is AGPL-3.0: ideas only, no code copied. Check 13
  is still open (course empty, offline half not done); your AI limit was used up.

- Free providers and step images, planned only (2026-12-21): Phase 4c in PLAN.md, ADR-0010
  and ADR-0011 (Proposed), F64, F65, D17, and the provider findings in SOURCES.md. Cloudflare
  Workers AI first; Gemini's free tier is not usable in the EU. Needs from you before it
  can be built: a Cloudflare account and an API token set as the secrets `CF_ACCOUNT_ID`
  and `CF_API_TOKEN`.

- Phase 4c built (2026-12-21): `ai/providers.ts` is the one provider table (free Cloudflare
  Workers AI for the basic modes, Anthropic for reading scans and PDFs, `AI_PROVIDER_<MODE>`
  secrets to flip one mode), the function talks to Cloudflare's chat and image endpoints,
  an exhausted allowance answers "used up for now", and the new mode `illustrate` draws one
  step (FLUX.1 schnell). In the app: recipe menu "Draw steps with AI", drafts kept only on a
  tap, saved as step photos with source `ai_illustration` and never as cover. Drawings have
  their own day cap. 870 tests. Not run against the real Cloudflare API yet: request shapes
  follow Cloudflare's docs and are covered by fakes, so the phone checks 21 to 25 in
  docs/AUDIT.md are the first real test. Before them: run
  `supabase/migrations/20261221000000_ai_usage_illustrate.sql`, redeploy the function.

- Usage limits split into three pools (2026-12-21, found on the phone): TheMealDB searches and
  free-provider modes no longer use up the reading limit, so "used up for now" no longer
  appears after a few searches. Needs a redeploy of the function; no new migration.

- "Suggest ingredients with AI" (2026-12-21): button in the recipe form's ingredient section,
  mode `ingredients` on the free provider. The dialog lists lines with a tick box and a note
  where the amount comes from (your steps, an AI estimate, none); nothing enters the form until
  Add. Already present foods are dropped by the app. Needs migration
  `20261222000000_ai_usage_free_mode_names.sql` (SQL Editor) and a redeploy. Phone check to add.

- Overview redesign (2026-12-21): recipes show as a two-column (three on wide screens) grid of
  photo cards with time and favorite badges; a variant is no longer a second card but a pill
  "N variants" on its original (`groupVariants.ts`). A variant that a search or filter shows
  without its original appears on its own with "Variant of X". Empty state has two buttons.
- Cover photos (2026-12-21): the cover is always the first photo (choosing a cover moves it to
  the front); a reorder tile in the photo strip opens the drag sheet and the first photo becomes
  the cover. Web photo search now runs up to five searches (plain dish, local name, last words,
  with and without the photograph filter), 20 results each, merged without duplicates.
- Empty course (2026-12-21): course terms are also matched without their bracket note
  ("First course" finds "First course (pasta, risotto)") and more course words were added. AI
  filled import fields now show "Suggested from: AI draft" in the review form.

- Phase 4b built (2026-12-21): recipe menu "Fill in details with AI" (only for recipes with
  empty cuisine, course, difficulty, times, local name, origin or themes), result on the edit
  screen as marked suggestions, nothing saved before Save. New setting "AI details on import"
  (default on). ADR-0009 accepted. Phone check 29 in docs/AUDIT.md.

- Smart search (2026-12-21): one search bar for the app, offline and without AI limits
  (`src/features/search`). Recipes are matched on folded words (accents, umlauts as ae/oe/ue,
  typos, plurals, end of compound words) in title, local name, ingredient lines and library
  names in all languages, cuisine, course, tags, themes, origin places, notes and steps, ranked
  title over ingredient over step text. Diet, cuisine, course, "under 30 min", favourites and
  "with photo" words become removable chips. Sort menu (best match, favourites, title,
  recently added or edited, quickest) and quick chips (favourites, up to 30 min, with photo).
  Under the recipes a card "In the app" lists matching settings, actions (new, import,
  recognise, random, nutrition filter) and library entries (ingredient, origin, theme). A
  diet word filters by the stored diet facts, so a recipe not yet classified will not show.
  Phone check 30 in docs/AUDIT.md (passed).

- Pantry and shopping list, first part of Phases 5 and 6 (2026-12-21): new tab "Pantry" with
  "At home" (sections fridge, freezer, pantry, spices; "Use soon" on top for items that
  expire within 7 days) and "Shopping list". Add or edit an item with autocomplete from the
  ingredient library (unmatched names are kept as typed). Recipe menu "Check pantry": every
  line is at home, partly at home ("200 g still missing"), missing, or cannot be compared;
  "Add missing to the shopping list" merges into open lines; "Cooked it" takes the amounts
  from the stock (item that expires first used first) with Undo. All amounts are pure
  functions in `src/features/pantry/stock.ts` (500 g needed, 0.3 kg at home gives 200 g to
  buy). New tables `inventory_items` and `shopping_items` (migration 0011), part of the
  backup. A line that is missing but has an allowed alternative at home says so ("At home
  instead: Olive oil"). Recipe menu "Share or export": WhatsApp text (docs/PLAN.md Appendix B) and
  a PDF (three looks, six colours, two fonts, cover photo with its credit) in German, English
  or Italian, scaled to the servings shown, with switches for nutrition per portion, origin and
  "also known as"; the shopping list can be shared as text. The PDF needs the new native
  module expo-print: a new development APK is required. Import from other apps: the import screen reads a Paprika
  (.paprikarecipes) or Mealie (.json, .zip) export into the normal review (nothing saved before
  confirmation; `src/features/import/otherApps.ts`, new direct dependency pako). Word
  export, barcode scan, photo of the fridge and the Spelling table came later (below). Phone checks 31 to 34 in docs/AUDIT.md.

- Prices and cost estimate, first part of Phase 8 (2026-12-21): checking off a shopping item
  opens a small optional sheet for price, pack size and store (skip is one tap and never blocks;
  setting "Ask for the price when checking off"). 1.29 EUR for 500 g is stored as 2.58 EUR per
  kg. Stores: 18 German and Italian chains seeded (seed version 14), "type a new store" saves
  it to the list (no duplicates), rename, hide, favourite exist in the data layer. The recipe
  pantry check shows "Estimated cost" per recipe and per portion from the user's own prices
  (latest, average or lowest), as pack arithmetic with pieces and weight converted, and names
  the lines that have no price. Pure code in `src/features/prices/prices.ts`; tables `stores`
  and `price_records` (migration 0012), in the backup. Store
  management, price trend and aisles per store came later (below). Phone check 35 in docs/AUDIT.md.

- Shopping aisles and "what is at home" (2026-12-21): the shopping list is grouped by aisle in
  walking order (fruit and vegetables, dairy, meat and fish, dry goods, spices, drinks, other),
  checked items last, and the screen stays awake while the list is open. The overview has an
  "I have it all" chip and a sort "Most at home", from the pantry stock (pure `cookability`).
  Phone check 36 in docs/AUDIT.md.

- Pantry and shopping overhaul, barcode scan (2026-12-21): the "Bought" sheet saves pack,
  price and store on the shopping line itself (tick = saved at once, row tap = details, errors
  shown next to the field, a price alone is saved as a price per piece); the pantry gets what
  was bought (pack, price, store, barcode), tops up stock of the same food, and puts food in
  the fridge or pantry by category. New design: progress and trip total, aisle cards, stock
  cards with search and place filter, expiry words and colour, price per item. Barcode scan
  (`app/pantry/scan.tsx`, expo-camera, needs a new development APK): EAN-13, EAN-8, UPC-A,
  UPC-E with check digit, any country, typed number as fallback, torch, region chips with
  Germany preselected (ADR-0012), Open Food Facts lookup, food guess, remembered offline in
  `barcode_products`, ticks off the matching list line or adds to the pantry, scanning stays on
  for the next pack. Migration 0013. Phone check 37.

## Suggestions, household items and receipts

- The shopping add field suggests foods from the library while typing and links the line.
- New item kind `household` (migration 0014): setting `householdItems` (ask, on, off), a
  one-time question with "Don't show again", own collapsible section in list and stock.
- Receipt import (`app/pantry/receipt.tsx`, function mode `receipt`, ADR-0013): photos, AI copy,
  total check, editable lines, shop match, save to stock with prices and price history.
  Needs: new development APK, function redeploy. AUDIT row 38.
- Prices and stores screen (`app/pantry/prices.tsx`, from Settings): history per food with
  delete, show/hide stores. AUDIT row 39.

## Overnight run (2026-12-21): redesign and Phases 5 to 10

- **Redesign** of every screen: tokens in `src/theme`, shared parts in `src/ui` (Card, CardGroup,
  ListRow, Chip, Segmented, BottomSheet, BottomBar, EmptyState, Check). `src/ui` is the only
  place for new general parts. `npm run web` shows the app in a browser for design checks.
- **Phase 5:** general foods cover their kinds (onion, red onion), spellings are learned
  (`ingredient_spellings`), photo of a shelf (`app/pantry/shelf.tsx`, mode `inventory`).
- **Phase 6:** the pantry check offers swaps that are at home and fit the recipe's diets
  (`features/pantry/substitutes.ts`, a hand-kept list).
- **Phase 7:** Word export (`features/export/recipeDocx.ts`), diet badges in every export.
- **Phase 8:** stores can be renamed, moved, deleted; an aisle per food and shop
  (`food_aisles`, migration 0016); price trend and prices per shop.
- **Phase 9:** tab Discover (`app/(tabs)/discover.tsx`): tonight from the stock, AI ideas (mode
  `ideas`), random from mine or new, harvest calendar for Germany and Italy
  (`features/discover/season.ts`, usual open-air months, hand-kept), collections (rules over the
  dish library), atlas by place, dish pages, "Good to know" texts (mode `learn`, table
  `learn_cards`, migration 0017). Diet profile and allergens in Settings (F47).
- **Phase 10:** `accessibility.test.ts` guards spoken names, roles and contrast; Settings, Privacy
  and `docs/PRIVACY.md`; Maestro flows for shopping and Discover (not run: no device here).
  **Cloud sync is not built** (ADR-0007 stays proposed): recipes would leave the phone.
- **Bugs found by the review, each with a test:** household items that are tracked never showed
  at home; hidden, favourite and renamed built-in shops were missing from backups and a renamed
  one was overwritten by an update; correcting a price on a ticked line left the typo in the
  price history; leaving a read receipt or shelf photo threw it away without asking.
- Needs: function redeploy (modes `inventory`, `ideas`, `learn`). No new SQL. Phone checks 40 to 47.

## Automatic backup (2026-12-22)

Settings, Your data, Automatic backup (ADR-0014): one file chosen by the user, for example in
Google Drive, is kept up to date weekly or daily while the app is used. Rules in
`src/features/backup/autoBackup.ts`, writing in `autoBackupRunner.ts`. No new APK, no server.
Cloud sync was decided against for now. Phone check 48.

## Creating, translating, Good to know (2026-12-22)

- **Creating (ADR-0015):** one start screen (`/recipe/import`) for every new recipe. New: the AI
  writes a full draft with grouped ingredients (mode `compose`). Suggestions are in one panel by
  area in the form.
- **Good to know** is a field of the recipe (`good_to_know`): form, page, AI draft, search and
  sharing. A text saved about a dish in Discover shows in its recipes.
- **Translations (ADR-0016):** `src/features/translation/`, `repositories/translations.ts`, screen
  `/recipe/[id]/translate`, language chips on the recipe page, sharing uses the translation.
- **Own ingredients:** `repositories/ownFoods.ts`, screen `/pantry/foods` (from Settings). Names are
  translated by `NameTranslationWatcher` when signed in, else a message offers to type them.
- Migration 0018 runs by itself on the phone. Needs a function redeploy for `compose` and for Good
  to know in "Fill empty fields with AI". No new SQL, no new APK. Phone checks 49 to 56.

- `brand/logo-and-icons` (on `main`): new Ricettario icons (Android adaptive and themed, iOS
  light, dark and tinted, favicon) and `expo-splash-screen` with a light and a dark splash.
  Colours come from `src/theme`. Needs a new native build; not checked on the phone yet.

## Selecting, recycle bin, homes, dictation (Phase 11, 2026-12-22)

Built and tested on the Mac, not on the phone yet. **Needs one function deploy
(`ai-extract-recipe`) and one new APK (microphone).** No SQL; migrations 0019 and 0020 run by
themselves on the phone.

- **Recycle bin (ADR-0018):** `repositories/trash.ts`, `src/features/trash/`, screen `/trash`. Every
  delete goes through `requestTrash()`: question, bin, Undo.
- **Selecting:** `src/ui/useSelection.ts` and `SelectionBar.tsx` for recipes, stock, shopping, photos, own
  ingredients, prices and shops. Several recipes are shared as one text, PDF or Word file.
- **Homes (ADR-0019):** `repositories/homes.ts`, `usePlaces`, screen `/pantry/homes`.
- **Dictation (ADR-0020):** `src/features/speech/` (microphone; without the native part only typing),
  `src/features/dictation/` (said or added, numbers, dates), modes `dictate_stock` and
  `dictate_recipe`, screen `/pantry/dictate`, "Tell the recipe" in the start screen.
- **Found on the way:** deleting a shop that a stock or list line used crashed; fixed with a test.
- **Not measured:** how well the free model quotes. See ADR-0020 for the switch.
- **Shops:** added from the shop list, and the shop can be noted when typing in stock.
- **Fixed:** the unit list could stay shut after a quick tap (Paper's menu hides itself at the end of
  its first animation).
- Next: Phase 12 (profile) waits for approval in `docs/PLAN.md`. Phase 13 (groups, feed) is an idea for
  much later.

## Profile and top 10 (Phase 12, 2026-12-22)

Branch `phase12/profile`. Needs no new APK, no function deploy, no SQL; migration 0021 runs by itself.

- Tables `user_profile` (one row) and `top_recipes`; repository `src/db/repositories/profile.ts`.
  The photo is a row in `photos` with owner type `profile`. Screens `app/profile/`, parts in
  `src/features/profile/`. Entry: top of Settings, search, recipe menu (top 10).
- A backup now also carries diet and allergens (`src/features/preferences/personal.ts`, ADR-0021).
- Country names are generated (`scripts/build-countries.mjs`): Hermes is not known to have
  `Intl.DisplayNames`, without which barcode scans show "IT" instead of "Italy" (not checked on the phone).
- Not checked on a phone: camera and gallery with the round cut, dragging, keyboard in the pickers
  (AUDIT 76 to 80).

## Discover, wider and your own (Phase 14, 2026-12-22)

Branch `phase14/discover`, on top of `phase12/profile`. Needs no new APK, no function deploy, no SQL;
migration 0022 runs by itself. Decisions: ADR-0022.

- `src/features/discover/`: `collections.ts` (rules), `tiles.ts` (which six are shown), `sections.ts`
  (order), `season.ts` (nine calendars). Screens `/discover/collections`, `/discover/arrange`,
  `/discover/mine`. Table `my_collections`.
- 274 more dishes in `src/db/seed/dishesWorld.ts`, 423 in all; every cuisine has at least ten. 193
  of the new ones have a Wikidata entry. The others had none that was certain, or the service did
  not answer for the name: worth a second look some day.
- Dish names, times and key foods were written from general knowledge and checked by tests for
  form, not by a cook from each country. Corrections are welcome.
- The user's name and year stand at the very bottom of Settings.
- Confirmed on the phone 2026-12-22 (AUDIT 63 to 87).
- Proposed, not approved: Phase 15 (suggestions from the app).

## Shared files (2026-12-22)

- Names come from `shareFileName` (`src/features/export/fileName.ts`): recipe, the profile name when
  it may stand on a PDF, date, for example `Spaghetti-alla-carbonara_Kevin_2026-12-22.pdf`. The recipe
  comes first because chats cut the end of long names. Before, a PDF had the random name of the
  print service.
- `PdfStyle.layout`: `print` (A4, white, two columns; before it was US Letter) or `phone` (360 x 720
  points, one column, large text). Also for several recipes at once.
- Step pictures (`stepPicturesFor`): shrunk to 1000 pixels, in PDF and Word, on by default, the
  switch shows only when a step has one. AI images carry their label. Several recipes at once still
  go out without step pictures.
- Not checked on a phone: AUDIT 88 to 90. The pages were looked at in the Mac's WebKit; Android
  prints with Chromium, so page breaks may fall differently.

## Easier to use (Phase 16, 2026-12-22)

Branch `phase16/easier-to-use`, not pushed. Needs no new APK, no function deploy, no SQL; migration
0023 runs by itself. Decisions: ADR-0023 to 0029.

- Two names: `src/features/titles/`. Marks in steps: `src/features/recipes/mentions.ts`.
- Settings: `src/features/settings/`, pages at `/settings/<topic>`. Links into the settings must name
  the topic (`settingsHref`).
- Guide: `src/features/guide/` (`chapters.ts` holds the rules). Help: `src/features/help/topics.ts`,
  the "?" of most screens is set in `app/_layout.tsx`.
- Audit for ease of use, what changed: the form asked for eleven optional things before the
  ingredients; the settings were one long page; the tour described but did not lead; no screen
  explained itself; "Ingredient" and "Step" on buttons now say "Add ingredient" and "Add step".
- Found on the way: a recipe called by a short name of a listed dish ("Carbonara") was shown under the
  long name of the list. Fixed with a test before it was pushed.
- "One detail missing" that never went away is fixed; the AI offer names what is empty.
- Windows for a step, ingredient or group keep the edits when closed by a tap beside them. The other
  windows of the app still work as before.
- Spaces: `src/lib/tidyText.ts` and the column types in `tables.ts` (ADR-0027).
- Import target: `src/features/import/target.ts`, `ImportTargetCard`; a source laid beside the
  original: `src/features/translation/sourceTexts.ts` (ADR-0028).
- Guide by example (ADR-0029). "Eier" now offers "Ei" first in the ingredient window.
- The bar of the guide moves above the keyboard. Only a phone can show that.
- Looked at in the browser only: all chapters about the basics, those about the AI only up to
  signing in. On a phone: AUDIT 91 to 112.

## Waiting for the user

0. The audit in `docs/AUDIT.md` is under way (since 2026-12-19). Passed on the phone:
   check 1 (carbonara import, empty description, cover photo switch and save), check 3
   (Allrecipes message), email sign-in link opens the app, backup restore. Open: sign-in
   completion (blocked by the built-in mailer's hourly email limit, wait about an hour and
   send one link), translate (check 2), the AI checks 4 to 9, checks 10 and 11, the extra
   step photo check, and the two handwritten family recipes. The function is deployed
   (version 4) and the `ai_usage` table exists.
1. Phone checks of 2.5.2 to 2.5.4, the cheeses and the first part of 2.5.5 passed
   (2026-12-04). All branches up to `foundation/2.5.8-dev-build` are pushed.
2. Done on 2026-12-22: `main` is the default branch, all pull requests are merged or closed.
3. Phone check of the last 2.5.5 commits: ingredient search, tag picker search and groups,
   theme picker, place search, cooking mode steps, diet and nutrition panels.
4. Phone check of 2.5.6 (not done yet; the user asked to continue without manual tests for
   now): reorder ingredients and steps by drag in short and long lists, edge scrolling,
   cancel keeps the old order, done saves the new one.
5. For 2.5.8, account steps only you can do:
   `npm i -g eas-cli`, `eas login`, `eas init` (adds the project id to app.json, commit
   it), then `npx eas-cli build --profile development --platform android` and install the APK.
   Start Metro with `npx expo start --dev-client`. Optional: create a Sentry project and
   put its DSN in `.env` as `EXPO_PUBLIC_SENTRY_DSN=...`. Install Maestro and run
   `maestro test .maestro` against a `preview` build.

6. Phone check of step photos passed (2026-12-04): camera and gallery in the step dialog,
   reorder keeps photos, cooking mode strip and full view, chip on the recipe card, discard,
   variant copy, recipe photo viewer. Push `feature/step-photos`.

7. Phone check of 3b.6 Wikidata suggestions passed (2026-12-07).
8. Phone check of 3b.7 Commons photos passed (2026-12-07), including dictionary dishes.

## Notes for later steps

- Step photos have no crop. Orphan files are only possible if the app is killed while
  the form is open with newly picked step photos; a sweep of unreferenced files in
  `photos/` could clean that up later.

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

Next step: phone check in the development build (reorder sheet, title suggestions,
ingredient usage hints), after moving the archive over from Expo Go with a backup.
Expo patch updates (expo 58.1.1, expo-router 58.0.34 and their expo-file-system and
metro-runtime patches) are on `chore/expo-58.1.1` (on 3b.4). expo-file-system has native
code, so build a new development APK once that branch is used. The expo-router
"invalid package.json" warning in Metro stays after the update; it is in expo-router's
own exports map and harmless.
Then the online levels after the user has answered the decisions in docs/SOURCES.md
(sources, licenses, what is sent). Import (Phase 3) needs the
development build from step 2.5.8 for the share intent.

- Welcome, brand and step images (2026-12-22):
  - **Step images** (ADR-0017): a scene is described first, FLUX.2 klein makes the image, a
    vision check throws away anything with writing. Needs a redeploy; not run live yet.
  - **Welcome screen** (`app/welcome.tsx`, `src/features/welcome/`): moving photo collage with
    the logo. `WelcomeGate` opens it once, only without recipes. Then the tour (`app/tour.tsx`,
    12 steps, skippable as a whole or per step, "Show me" opens the feature). Again under
    Settings, "Tour of the app", and in the search.
  - **One field design:** `StableTextInput` owns the look (pill, long texts rounded); screens
    can no longer choose one. Paper sets its own top corners, so all four are set by name.
  - **Empty state:** its title was cut off on Android ("Your recipe book is"); it now has the
    full width.
  - **Brand kit** (pull request 3 merged into this branch): icons, splash screen, wordmark. The
    splash background is the app's own background, so nothing jumps at the start. Icons and
    splash need a new APK. Dedication at the bottom of Settings.
  - **Bench** stretches its budgets by the measured speed of the machine.
  - **README** rewritten with screenshots from the web preview (demo recipes, `docs/screenshots/`).

## Working notes

- Paper `Portal` content renders at the PaperProvider, outside `DatabaseProvider`:
  database hooks must run in the component that renders the `<Portal>`, never inside
  it (see `useIngredientUsage` in IngredientDialog).
- Start Metro for the development build with `npx expo start --dev-client`; `--go`
  for Expo Go. Run only one Metro at a time (both use port 8081).
- Expo Go keeps app files per project identity (`ExperienceData/<scopeKey>`). Linking
  the EAS project id changed it from an anonymous key to `@kevinluca1/ricettario`: the
  database stayed, but photo files were in the old folder and looked lost (2026-12-07).
  Removing `extra.eas.projectId` for one Metro start (not `--offline`, which reuses a
  cached signed key) reopened the old folder; a backup moved everything over. Keep real
  data in the development build. Backup export now leaves out photos whose file is gone.
  Restore reads the picked file itself (Expo Go cannot read the picker's cache copy),
  writes every photo file that is missing on the phone even when its row exists, and
  tells open screens that photo files changed, so the list loads the covers again.
  Confirmed on the phone 2026-12-07: 3 recipes and 7 photos restored, list covers show.

- Run Metro with `npx expo start -c` in a terminal tab; the user scans the QR code with Expo
  Go on Android.
- The user's keyboard is SwiftKey; test text input changes with that in mind.
- `rm` and writes into the repo's `data/` folder are blocked by permissions.
- Plugins suggested for this project: expo, react-native-best-practices, typescript-lsp,
  code-review.

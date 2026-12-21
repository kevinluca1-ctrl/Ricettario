# Audit checklist (state of 2026-12-19)

Branch `phase3/3.6-scans-documents` carries everything since 3.4: the three fixes after the
first phone check, translation, 3.6 (scans, PDF, Word), TheMealDB (F56) and the AI dish
fallback. Automated checks pass (lint, typecheck, format, tests, Android export). Nothing
below has been tried on the phone or against the real services.

## Before testing

0. Run `supabase/migrations/20261219000000_ai_usage.sql` once in the Supabase SQL Editor
   (spending limit table; without it the function refuses every call with 503).
1. Redeploy the function (one deploy covers every mode):
   `npx supabase functions deploy ai-extract-recipe --remote=gegrgygijnmmddwztaxu --use-api`
2. Set the secret `THEMEALDB_KEY` (supporter key) in the Supabase dashboard.
3. Start Metro with the Wi-Fi address: `REACT_NATIVE_PACKAGER_HOSTNAME=$(ipconfig getifaddr en0) npx expo start --dev-client`
4. Sign in with the email link in Settings with any address; a new address gets an account
   (3.5 check: the link opens `ricettario://auth/callback`).

## Phone checks, in order

| #   | Check                                                                                    | Expect                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Link import of the EAT SMARTER carbonara                                                 | no ad text in the short description; "Show the original" shows it; cover switch with the site credit (off by default); Save with it on stores the photo |
| 2   | Allrecipes link                                                                          | "site does not let apps read it" message                                                                                                                |
| 3   | "Translate to English with AI" on the carbonara (app in English)                         | words translated, amounts and minutes unchanged, note "Translated by AI"; original under "Show the original"                                            |
| 4   | "Read with AI" on a page without recipe data, and on pasted text                         | draft, questions, review                                                                                                                                |
| 5   | Scans: two photos of one recipe, reorder, remove one, read                               | one draft, scans strip in the review, tap opens a page, Save keeps them as photos (first is cover); switch off drops them                               |
| 6   | A PDF with text, and a scanned PDF                                                       | draft from both                                                                                                                                         |
| 7   | A Word (.docx) file                                                                      | draft (first run of the function's Word path under Deno)                                                                                                |
| 8   | TheMealDB search "carbonara" in the import screen                                        | results with photo, area, category; pick opens questions then review; source "TheMealDB: <meal page>"                                                   |
| 9   | New recipe, type a rare dish name (for example "Seadas di nonna Pina"), tap "Ask the AI" | fields filled as "AI draft" suggestions; typed fields untouched; Keep all / Remove work                                                                 |
| 10  | Offline and signed out                                                                   | no AI rows; local import and dictionary still work                                                                                                      |
| 11  | Old deferred checks 2.5.5 and 2.5.6 (ingredient search, tag picker, reorder by drag)     | as in STATUS                                                                                                                                            |

Bugs found get a regression test before the fix.

## Things to judge in the audit

- Handwriting quality (needs 2 family recipe photos, German and Italian).
- Translation wording, and that nothing numeric changed in a real recipe.
- TheMealDB: terms and photo license handling (docs/SOURCES.md section 5); the supporter
  key and naming TheMealDB as source.
- Costs: every AI mode spends the owner's Anthropic key. Registration is open, protected by
  a per-user limit (`ai/quota.ts`); judge whether the limits fit, and whether a CAPTCHA or
  email-domain rule is wanted.
- Known gaps: step photos of web recipes are not offered; sharing into the app (F60) needs
  a new development build; the function has no automated test under Deno (the shared logic
  is tested in Jest, the Word extraction was checked once with Node).
- Housekeeping: `main` is not the GitHub default branch yet; stacked branches 3.1 to 3.6
  are unmerged.

Extra check (step photos): import a recipe whose page shows photos per step (not every site does). The panel shows "Also use the step photos (N)", off. Turn it on and Save: the photos appear on the steps in cooking mode, with the site as credit. Edit a step text before saving: that step gets no photo.

Extra check (F60 share into the app, needs the new development APK): from the browser share a recipe link to Ricettario, it opens the import screen and reads the page. Share a PDF from Files and photos from the gallery (several at once): they appear in "Or read photos or a file" and nothing is sent until you tap "Read with AI".

## Phase 4 and the unsupervised run (2026-12-19): structured audit

Before starting: run `supabase/migrations/20261220000000_ai_usage_modes.sql` in the SQL
Editor, redeploy `ai-extract-recipe` (see SUPABASE.md), and for F60 install a new development
APK (`eas build --profile development --platform android`). Sign in first; every check below
except 12 needs an account.

| #   | Check                           | Steps and expected result                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12  | Narrow note layout              | Import a recipe with Prep or Cook suggestions. The "Suggested from: AI draft" note wraps by words, never inside a word, and Keep stays reachable.                                                                                                                                                                                                                               |
| 13  | TheMealDB plus AI               | Import, search "carbonara", pick a meal. Review shows cuisine, course, tags, themes (look for history or regional themes), times and an origin that the database did not have. Ingredients and steps are exactly TheMealDB's. Turn Wi-Fi off after the search: the plain recipe still imports.                                                                                  |
| 14  | Browse web photos               | Open a recipe, tap the photo area or "+", choose "Browse web". Photos for the title appear. Tap one: it is added, opens the crop editor, and the photo credit shows author and license. Settings, online suggestions off: the menu entry is gone.                                                                                                                               |
| 15  | Share into the app (new APK)    | From the browser share a recipe link: Ricettario opens the import screen and reads it. Share a PDF from Files and two photos from the gallery: they show in the files section and nothing is sent until you tap read. Share a video: nothing happens.                                                                                                                           |
| 16  | Recognize a dish                | Import screen, "Recognize a dish from a photo". Use a photo of a lasagne or a pizza. Up to 3 candidates, probable ingredients (untick one), at most 3 questions, and none when the dish is obvious. "Continue" opens the review with your ingredients; "Look for a known recipe" runs the TheMealDB search. The photo is gone from storage afterwards.                          |
| 17  | Optimize method                 | Recipe with a chicken or minced meat step, menu, "Optimize method with AI". Original and suggestion appear step by step with a reason. Accept some, refuse others, Save: a new variant exists, refused steps keep their text, the original recipe is unchanged. No suggestion may state a core temperature under 74 C for poultry or minced meat.                               |
| 18  | Diet variant (keto lasagne)     | Recipe with pasta sheets and minced meat, menu, "Make a diet variant", choose Keto, run. Before and after nutrition per portion are shown, with "fits Keto" or the reasons it does not (e.g. carbohydrates per portion over the limit). Changes list each swap with a reason. Save: variant of kind "Dietary", original untouched. Try Vegan: meat and dairy lines are swapped. |
| 19  | Dish families (börek and burek) | Create "Börek", menu, "Dish family", "Find the family with AI", review, Save. Create "Burek", ask again or tap the existing family chip. The card shows one line "Also known as: ..." only, origin shows "disputed" with the claims one tap deeper on the family screen.                                                                                                        |
| 20  | Limits                          | Run several optimize or variant calls in a row: after the hourly limit the app says the AI is used up for now (not an error page).                                                                                                                                                                                                                                              |

## Phase 4c: free provider and step drawings (2026-12-21)

Before starting: run `supabase/migrations/20261221000000_ai_usage_illustrate.sql` in the SQL
Editor, then redeploy `ai-extract-recipe`. The secrets `CF_ACCOUNT_ID` and `CF_API_TOKEN` are
set. In the Cloudflare dashboard, Workers AI, you can watch the requests and the Neurons used.

| #   | Check                      | Steps and expected result                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21  | Basic modes on the free AI | Import, search "carbonara", pick a meal (enrich). Then optimize a chicken recipe, make a keto variant, ask for a dish family. All work. The Cloudflare dashboard shows the requests; the Anthropic usage page shows none for these.                                                                                                                                                                                         |
| 22  | Quality against Anthropic  | Repeat checks 13, 17, 18 and 19 and note what is worse. If one mode is clearly worse, set its secret to `anthropic` (for example `AI_PROVIDER_ENRICH=anthropic`) and compare again. Tell me which modes should stay free.                                                                                                                                                                                                   |
| 23  | Photos and reading         | Recognize a dish from a photo (free vision model). Reading handwritten pages, PDFs and scans still uses Anthropic: one real handwritten page still reads well. If recognize is poor, set `AI_PROVIDER_RECOGNIZE=anthropic`.                                                                                                                                                                                                 |
| 24  | Draw steps                 | Recipe with 4 or more steps, menu, "Draw steps with AI", "Draw all steps". One drawing per step appears labelled "Drawn by AI"; nothing is saved yet. Keep two, discard the rest. The kept ones show on their step, the viewer says it is an AI illustration, and the cover photo is unchanged.                                                                                                                             |
| 25  | Free allowance             | Draw many steps in a row. When the free allowance or the drawing cap is reached the app says the AI is used up for now (no error page) and the recipe is unchanged. No bill appears on the Anthropic side.                                                                                                                                                                                                                  |
| 26  | Suggest ingredients        | Open a recipe with no ingredients (a dish-name draft), edit, "Suggest ingredients with AI". A list appears with tick boxes; lines whose amount comes from your steps say so, others say "AI estimate, check the amount". Add two: they appear in the form, nothing was saved before you tap Save. Ask again: the ones you added are not suggested again.                                                                    |
| 27  | Overview and variants      | Open Recipes: image cards in two columns, one card per dish. A dish with variants has a pill "N variants"; search for the name of a variant: it shows with "Variant of ...". Is it clear and inviting?                                                                                                                                                                                                                      |
| 28  | Cover photos               | Open a recipe with 3 photos, open the third, "Use as cover": it moves to the first place. Use the swap tile in the strip to reorder; the first becomes the cover. "Browse web": long titles like "Braised Pork Belly (Hong Shao Rou)" now give many photos.                                                                                                                                                                 |
| 29  | AI after saving            | Save a recipe with only a title and steps, open it, menu "Fill in details with AI": the edit screen shows suggested cuisine, course, times as marked fields; Save keeps them, leaving does not. Turn off "AI details on import" in Settings, import a TheMealDB recipe: no AI call, plain recipe.                                                                                                                           |
| 30  | Smart search               | Type "kaesespaetzle", "carbonra", "nudeln" (finds spaghetti recipes), "vegan italienisch", "unter 30 min": chips appear, recipes follow, a chip's x puts its word back as text. Type "backup" or "sprache": a card "In der App" opens Settings. Try the sort menu and the three quick chips.                                                                                                                                |
| 31  | Pantry and shopping list   | New tab Vorrat: add flour 300 g (type "Mehl", pick the suggestion), yoghurt with a date two days ahead (it shows under "Bald verbrauchen"). Open a recipe that needs 500 g flour, menu "Vorrat prüfen": 200 g still missing. "Fehlendes zur Einkaufsliste", open the list, check it off, "Gekaufte in den Vorrat verschieben". "Gekocht" takes from the stock, Undo puts it back. Change servings first: the check follows. |
| 32  | Share as text              | Recipe menu, "Share as text": the share sheet opens with the recipe in WhatsApp layout (title, facts, ingredients with bullets, numbered steps). Pick another language: labels and unit names change. Switch off nutrition: that line is gone. Change servings first: amounts follow. In Vorrat, Einkaufsliste, "Liste teilen" shares the open items.                                                                       |
| 33  | PDF export (new APK)       | After installing the new development APK: recipe menu, "Teilen oder exportieren", "PDF erstellen". The share sheet offers the PDF; open it: title, facts, cover photo (with credit line for web photos), two-column ingredients, numbered steps. Try the three looks, a colour and a font; switch the cover photo off; try Italian.                                                                                         |
| 34  | Import from another app    | Import screen, "Aus einer anderen Rezept-App": choose a Paprika export (.paprikarecipes) or a Mealie export (.json or .zip) from Files. One recipe goes straight to the review, several show a list. Ingredient groups ("Batter:"), times and steps look right; nothing is saved until you confirm. If you have no export, say so and I will make test files.                                                               |
| 35  | Prices and cost estimate   | Einkaufsliste: check off pasta, in the sheet enter 1,29 and 500 g, type a store "Wochenmarkt Heidelberg", "als neuen Laden verwenden", save. Check off another and "Überspringen": the item is checked either way. Open a recipe with pasta, "Vorrat prüfen": "Geschätzte Kosten" shows the cost and names the ingredients without a price. Settings, Einkaufen: switch the question off and check an item: no sheet.       |
| 36  | Aisles and at home         | Vorrat, Einkaufsliste: items sit under headings like Obst und Gemüse, the screen stays on. Overview: chip "Alles da" shows only recipes whose ingredients are all in stock; sort menu "Meiste zuhause" puts nearly complete recipes first.                                                                                                                                                                                  |

Judge in this audit:

- Are the drawings useful at all for steps (hands and objects are often wrong), or only for a few kinds of step?
- Does the free text model keep our numbers and safety rules intact (they are rechecked by our own code, so the question is only the quality of suggestions)?
- Is `Drawn by AI` clear enough, and should drawings be hidden by default in the cooking view?

Judge in this audit:

- Do the AI suggestions in 13, 16, 17, 18, 19 read as drafts (nothing saved before you tap)?
- Is the retry in 18 visible ("the first proposal did not pass the check") and honest when the
  second also fails?
- The food-safety table (`features/optimize/foodSafety.ts`) is a keyword table for English,
  German and Italian; it will not catch every dish. Say which foods you want added.
- Costs: variant costs 8 per call, up to 16 with the retry; are the limits (40 per hour, 150
  per day) right for the family?
- Still open from before: the two handwritten recipes (German, Italian) and the 10-input
  acceptance run of Phase 3: use the list in docs/AUDIT.md checks 4 to 11 plus these inputs:
  a link, a PDF, a Word file, a screenshot of a recipe, a printed card, a cookbook page, two
  handwritten pages (German and Italian), a shared WhatsApp text, a TheMealDB meal. The
  questionnaire must only show real uncertainties.

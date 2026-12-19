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

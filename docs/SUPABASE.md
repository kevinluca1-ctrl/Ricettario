# Supabase setup (Phase 3.5)

What you do once, in the browser, so the AI reading of photos, handwriting, PDFs and Word
files can work. Nothing here runs on your computer and nothing needs a local server. It
takes about 20 minutes. Everything on the phone that is not AI reading or TheMealDB
keeps working without an account (decision D2: login is optional).

## What the backend is for

- **AI reading and TheMealDB** run as Edge Functions. They hold the secret keys, so no key
  is ever in the app.
- **Sign in** with an email link. Only these two features need it. The reason: the app
  carries the project's public key, so without a login anyone who found it could use the
  AI key at your cost. The functions check the login before they do anything.
- **Not stored on the server:** your recipes, photos or the pages and scans you import.
  The phone stays the source of truth. A function reads what it is sent, answers and
  forgets it; it must not log the content.

## Steps

### 1. Create the project

1. Sign up at supabase.com (free plan).
2. New project. Region: **Central EU (Frankfurt)**, so the data stays in the EU
   (docs/PLAN.md 8.2). Name: `ricettario`.
3. Choose a long database password and keep it in your password manager. The app never
   needs it.

### 2. Sign in by email link

1. Authentication, Providers: make sure **Email** is on. Leave passwords off if you
   like; the app uses the link ("magic link").
2. Authentication, URL configuration: add `ricettario://auth/callback` to the redirect
   URLs. This is the app's own address scheme (`app.json`), so the link in the email
   opens the app.
3. Authentication, sign-ups: leave **Allow new users to sign up** on. Anyone can register
   by typing an address in the app and opening the link that arrives by email (opening it
   proves the address). The app asks for the link with `shouldCreateUser: true`, so no user
   has to be created by hand. The protection against misuse is the spending limit below,
   not a list of allowed people.
4. Authentication, Emails, Templates, **Magic Link** (and **Confirm signup**, which a first
   sign-in of a new address uses): add the code to the text, for example
   `Your code: {{ .Token }}`, next to the link. The app lets the user type that code
   (Settings, Account), because some mail apps and browsers do not hand the link over to
   the app. Both ways sign in the same account.
5. Optional later: the built-in Supabase mailer only sends a few emails an hour. For more
   users, add your own SMTP service under Authentication, Emails, SMTP settings.

### Spending limit per user (run once, before deploying the function)

Every AI call spends your Anthropic key, so the function counts each user's calls and
refuses calls over a limit (about 8 recipe reads an hour and 30 a day; a scan or PDF read
counts more than a text read; limits in `src/features/import/ai/quota.ts`). The counts live
in the table `ai_usage` (user id, kind of call, weight, time: no recipe text or photos).

1. Supabase dashboard, SQL Editor: paste the file
   `supabase/migrations/20261219000000_ai_usage.sql` and run it. (Or with the command
   line: `npx supabase db push --linked`, which asks for the database password.)
2. Then deploy the function. If the table is missing, the function answers 503 and no AI
   call is made, so nothing can be spent unchecked. The file also grants `select, insert` to
   `authenticated`; without that grant the function answers 503 "permission denied for table
   ai_usage" and the app says the AI reader is busy. If the table was made earlier without the
   grant, run only: `grant select, insert on public.ai_usage to authenticated;`
3. Your Anthropic monthly spending limit stays the last safety net.
4. For the later AI modes (enrich, recognize, optimize, variant, family) run once, before
   deploying the function that has them: `supabase/migrations/20261220000000_ai_usage_modes.sql`
   and for step drawings `supabase/migrations/20261221000000_ai_usage_illustrate.sql`
   (it widens the allowed kinds of call). Costs: enrich 3, recognize 6, optimize 6, variant 8
   (up to 16 when the retry runs), family 4.

### 3. The AI key (Anthropic)

1. Create a **new** API key at console.anthropic.com just for this project, with a
   monthly spending limit you are comfortable with (a few cents per scan; a limit of
   5 to 10 euro is plenty for family use).
2. In Supabase: Edge Functions, Secrets, add `ANTHROPIC_API_KEY` with that key.
3. Later, for TheMealDB: add `THEMEALDB_KEY` the same way (you bought the premium key on
   2026-12-07).

Never paste a key into the chat, a file in the repository or the app. If one ever lands
in one of those places, delete it in the provider's console and make a new one.

### 4. What to tell me

Only these two, which are public by design:

- **Project URL**, like `https://abcdefgh.supabase.co`
- **Publishable (anon) key**, the long key labelled public or anon

Do **not** send the `service_role` key or the database password. Also tell me whether
you want to deploy the functions from the browser editor (nothing to install) or with
the Supabase command line (`npx supabase functions deploy`, run by you in a terminal,
which needs internet access but opens no server).

## What I build after that (3.5)

1. `supabase/functions/ai-extract-recipe`: gets a page's text, a photo, a PDF or a Word
   file, asks Claude Sonnet 5.5 for a draft in the app's DraftRecipe format
   (`src/features/import/draft.ts`, shared with the app), checks it with Zod, retries once
   with the error list, and returns it with the prompt version and model.
2. The sign-in screen in Settings (email link), kept out of the way unless you use an
   AI feature.
3. The app side: the "read with AI" step when a website has no recipe data (Lecker,
   sites that block apps), photo and document import, all ending in the same questions
   and review screens as the website import.
4. Tests with saved model answers, so they need no network or key.

## Secrets of the function

- `ANTHROPIC_API_KEY`: the key for the AI reader, translator and dish fallback.
- `CF_ACCOUNT_ID` and `CF_API_TOKEN`: Cloudflare Workers AI, the free provider for the basic
  modes and the step drawings (docs/adr/0010). Set in the dashboard; never paste them into
  chat or the repository. The token needs the Workers AI permission.
- `AI_PROVIDER_<MODE>` (optional, for example `AI_PROVIDER_ENRICH=anthropic`): moves one mode
  to the paid provider without a code change. `read` and `read_files` always start on Anthropic.
  There is no automatic paid fallback: when the free allowance is gone the app says so.
- `THEMEALDB_KEY`: the TheMealDB supporter key for "Start from a known recipe". Set it in
  the dashboard under Edge Functions, Secrets (never in the app or the repository). Without
  it the function uses the free test key, which is for development only.

## What the function does (modes of `ai-extract-recipe`)

| Request          | Sent                                                                                                  | Answer                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| read a recipe    | page or pasted text, or scans, a PDF or a Word file, and the app language                             | a draft, checked with Zod                                                                                                                                             |
| `translate`      | the words of the review form (no amounts or units)                                                    | the same number of texts, every number unchanged                                                                                                                      |
| `compose`        | dish name, servings, time, wishes, diet and allergen words, given ingredients and steps, app language | a complete recipe draft with grouped ingredients and Good to know; cost 8                                                                                             |
| `dictate_stock`  | the text the user spoke, names of the storage places, app language                                    | foods in spoken order with amount, date, place and the words they came from; the app checks and calculates; cost 5                                                    |
| `dictate_recipe` | the text the user spoke, app language, library names                                                  | a complete recipe with the quoted words for everything said; the app decides what counts as added; cost 8                                                             |
| `dish`           | the dish name                                                                                         | a suggestion for cuisine, course, difficulty, times, origin, themes                                                                                                   |
| `themealdb`      | a search word                                                                                         | TheMealDB's answer                                                                                                                                                    |
| `enrich`         | title, area, category, tags, ingredient names, start of the method, library names                     | cuisine, course, tags, themes, times, origin, Good to know (suggestions)                                                                                              |
| `recognize`      | one photo                                                                                             | up to 3 dish candidates, likely ingredients, up to 3 questions                                                                                                        |
| `receipt`        | one to three photos of a shop receipt                                                                 | shop, date, total and per line name, count, pack content, line price, kind (food, household, durable, other); copied, never calculated                                |
| `optimize`       | ingredient lines and steps                                                                            | reordered steps with temperatures, times and reasons, safety-checked                                                                                                  |
| `variant`        | ingredient lines, the chosen diet's rule                                                              | which lines to replace or remove (the app recalculates the result)                                                                                                    |
| `illustrate`     | dish title and one step's text                                                                        | one image (base64) without any writing, or 422 `writing` after three attempts; a draft the app labels as an AI image. About 100 to 185 Neurons each, at most 40 a day |
| `family`         | title, local name, cuisine, ingredient names, names of the user's families                            | dish family, local names, places, origin status and claims                                                                                                            |

All modes need a signed-in user. Nothing is stored or logged.

## Costs and limits

Limits per signed-in user (table `ai_usage`, `src/features/import/ai/quota.ts`), three separate
budgets: reading scans and PDFs (Anthropic) 40 units an hour and 150 a day; every other AI
call (free provider) 120 an hour and 400 a day, drawings at most 120 a day; TheMealDB searches
no AI limit, 150 a day. Suggesting ingredients (mode `ingredients`, 3 units, free pool) is a free-provider call. Found on the phone on 2026-12-21: with one shared limit, 12 searches
plus a few enrichments used up the hour.

- Supabase free plan: enough for personal use. A free project may pause after a week
  without use; the first AI import after a pause takes a little longer while it wakes.
- Anthropic: pay per use, capped by your spending limit. Only reading photos, scans and PDFs
  starts there now.
- Cloudflare Workers AI: 10,000 Neurons a day free for everything else, shared by all modes
  and users of this project (a drawing is about 43 Neurons). Drawings also have a day cap of
  their own so they cannot use up what the text modes need.

## Privacy

- Sent to the function: the text, photo or file you chose to import, and the app
  language. Nothing else about you.
- The photo is not kept on the AI side or on the server. The original scan stays on your
  phone with the recipe if you choose to keep it.

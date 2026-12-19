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
3. Authentication, Users, **Add user**, Create new user: enter your email address, leave
   the password empty if the form allows it, and tick **Auto Confirm User**. The app never
   creates accounts itself (it asks for a link with `shouldCreateUser: false`), so an
   address without a user here gets no email and the app shows only a generic "not
   available" message, on purpose. Do the same for each family member.
4. Authentication, sign-ups: turn **off** "Allow new users to sign up" after you have
   created your own account (and your family's), so nobody else can get in.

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
- `THEMEALDB_KEY`: the TheMealDB supporter key for "Start from a known recipe". Set it in
  the dashboard under Edge Functions, Secrets (never in the app or the repository). Without
  it the function uses the free test key, which is for development only.

## What the function does (modes of `ai-extract-recipe`)

| Request       | Sent                                                                      | Answer                                                              |
| ------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| read a recipe | page or pasted text, or scans, a PDF or a Word file, and the app language | a draft, checked with Zod                                           |
| `translate`   | the words of the review form (no amounts or units)                        | the same number of texts, every number unchanged                    |
| `dish`        | the dish name                                                             | a suggestion for cuisine, course, difficulty, times, origin, themes |
| `themealdb`   | a search word                                                             | TheMealDB's answer                                                  |

All modes need a signed-in user. Nothing is stored or logged.

## Costs and limits

- Supabase free plan: enough for personal use. A free project may pause after a week
  without use; the first AI import after a pause takes a little longer while it wakes.
- Anthropic: pay per use, capped by your spending limit.

## Privacy

- Sent to the function: the text, photo or file you chose to import, and the app
  language. Nothing else about you.
- The photo is not kept on the AI side or on the server. The original scan stays on your
  phone with the recipe if you choose to keep it.

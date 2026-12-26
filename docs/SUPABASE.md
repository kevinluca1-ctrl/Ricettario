# Supabase setup

What the owner sets up once in the browser, so that the AI features and TheMealDB work. It takes about 20
minutes. Everything else in the app works without it and without an account (decision D2).

## What the backend is for

- **One Edge Function,** `ai-extract-recipe`, for all AI features and TheMealDB. It holds the secret keys, so
  no key is ever in the app.
- **Sign-in** by email. Only these features need it: the app carries the project's public key, so without a
  sign-in anyone who found it could use the AI at the owner's cost.
- **Two tables:** `ai_usage` counts calls (user, kind, weight, time; no content), `ai_access` says which
  accounts may use the AI.
- **Not on the server:** recipes, photos, or anything that is imported. The function reads what it is sent,
  answers and forgets it. It must not log content.

## Steps

### 1. Create the project

1. Sign up at supabase.com (free plan).
2. New project, region **Central EU (Frankfurt)**, so the data stays in the EU.
3. Choose a long database password and keep it in a password manager. The app never needs it.
4. Put the project URL and the publishable key into `.env` as `EXPO_PUBLIC_SUPABASE_URL` and
   `EXPO_PUBLIC_SUPABASE_KEY`. Both are public by design. The `service_role` key never goes anywhere near
   the app or the repository.

### 2. Sign-in by email

1. Authentication, Providers: **Email** on.
2. Authentication, URL configuration: add `ricettario://auth/callback` to the redirect URLs.
3. Authentication, sign-ups: switch **Allow new users to sign up** off (ADR-0034). You add accounts yourself
   (step 4). The app makes none either, but only this switch is a lock.
4. Authentication, Emails, Templates: paste the two templates from `docs/email-templates/` (**Magic Link** and
   **Confirm signup**). They show a one-time code, which is typed into the app under Settings, Account.
5. The built-in mailer sends only a few emails an hour, and only to members of the project's Supabase team.
   For anybody else, add an SMTP service of your own (Authentication, Emails, SMTP Settings). Without it the
   app may say that signing in is not possible for the address. Do not add people to the team for this: it
   would open the project itself to them.

### 3. Tables

Run these files once, in this order, in the SQL Editor (or `npx supabase db push --linked`):

1. `supabase/migrations/20261219000000_ai_usage.sql`
2. `supabase/migrations/20261220000000_ai_usage_modes.sql`
3. `supabase/migrations/20261221000000_ai_usage_illustrate.sql`
4. `supabase/migrations/20261222000000_ai_usage_free_mode_names.sql`
5. `supabase/migrations/20261223000000_ai_access.sql`
6. `supabase/migrations/20261224000000_delete_own_account.sql`: lets people delete their own account in the app.
   Without it the app says that the account could not be deleted.

After the last one, new kinds of AI call need no further SQL. If a table or its rights are missing, the
function answers 503 and calls no AI, so nothing is spent uncounted; the app then says the AI reader is busy.

### 4. Who may use the AI

Only accounts with a row in `ai_access` (ADR-0033). They have no hourly or daily limit. To add somebody:

1. Add the account in the dashboard (Authentication, Users, Add user), with the email address confirmed. The
   person then signs in with it in the app (Settings, Account and AI).
2. In the SQL Editor, with their address in place of the example:

   ```sql
   insert into public.ai_access (user_id)
   select id from auth.users where email = 'name@example.com'
   on conflict (user_id) do nothing
   returning user_id;
   ```

   One row comes back when it worked. No row means that the address has no account yet, or that it was
   approved before.

To take it back, delete the row in the Table Editor. Addresses stay in the dashboard: never write one into a
file of this repository.

People delete their account themselves in the app. You can do it too (Authentication, Users); either way the count
of AI calls and the approval go with it.

The app notices a new approval within seconds, on the next page that uses the AI. A withdrawn one is refused by
the server at once; the app may show the AI for up to five more minutes.

### 5. Secrets

Edge Functions, Secrets. Never put a key into a chat, a file of the repository or the app. If one lands there,
delete it at the provider and make a new one.

- `ANTHROPIC_API_KEY`: a key only for this project, with a monthly spending limit. Reads recipes from pages,
  texts, scans and PDFs.
- `CF_ACCOUNT_ID` and `CF_API_TOKEN`: Cloudflare Workers AI, the free provider for everything else
  (ADR-0010). The token needs the Workers AI permission.
- `THEMEALDB_KEY`: the supporter key. Without it the function uses the free test key, which is for development
  only.
- `GITHUB_ISSUES_TOKEN`: for the feedback of family and friends (ADR-0042). Without it the app says that feedback
  is not set up. On GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new
  token. Repository access: "Only select repositories" with this one. Permissions, Repositories: "Issues", "Read and
  write"; nothing else. It ends on the date chosen there. Then make a new one and replace the secret; feedback waits
  on the phones until then.
- `AI_PROVIDER_<MODE>` (optional, for example `AI_PROVIDER_ENRICH=anthropic`): moves one mode to the other
  provider without a code change. There is no automatic paid fallback: when the free allowance is gone, the
  app says so.

### 6. Deploy the function

On the first deploy with `ai_access` (step 3, file 5), add your own account before you deploy. Otherwise the AI
is closed for you too until you do.

```bash
npx supabase functions deploy ai-extract-recipe --project-ref <project-ref> --use-api
```

One deploy covers every mode. It is needed again after changes in `supabase/functions/`.

## What the function does (modes of `ai-extract-recipe`)

| Request          | Sent                                                                                                  | Answer                                                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| read a recipe    | page or pasted text, or scans, a PDF or a Word file, and the app language                             | a draft, checked with Zod                                                                                                                                                         |
| `translate`      | the words of the review form (no amounts or units)                                                    | the same number of texts, every number unchanged                                                                                                                                  |
| `compose`        | dish name, servings, time, wishes, diet and allergen words, given ingredients and steps, app language | a complete recipe draft with grouped ingredients and Good to know; cost 8                                                                                                         |
| `dictate_stock`  | the text the user spoke, names of the storage places, app language                                    | foods in spoken order with amount, date, place and the words they came from; the app checks and calculates; cost 5                                                                |
| `dictate_recipe` | the text the user spoke, app language, library names                                                  | a complete recipe with the quoted words for everything said; the app decides what counts as added; cost 8                                                                         |
| `dish`           | the dish name                                                                                         | a suggestion for cuisine, course, difficulty, times, origin, themes                                                                                                               |
| `themealdb`      | a search word                                                                                         | TheMealDB's answer                                                                                                                                                                |
| `ingredients`    | title, servings, the steps, names already in the recipe                                               | ingredient lines with the origin of each amount (your steps, an estimate)                                                                                                         |
| `inventory`      | one to three photos of a shelf and the kind of place                                                  | foods with an estimated amount and a likelihood                                                                                                                                   |
| `ideas`          | names of the stock, diets and allergens, dishes already known                                         | dish ideas                                                                                                                                                                        |
| `learn`          | the name of a dish, place or theme and where it belongs                                               | a short text for Good to know                                                                                                                                                     |
| `enrich`         | title, area, category, tags, ingredient names, start of the method, library names                     | cuisine, course, tags, themes, times, origin, Good to know (suggestions)                                                                                                          |
| `recognize`      | one photo                                                                                             | up to 3 dish candidates, likely ingredients, up to 3 questions                                                                                                                    |
| `receipt`        | one to three photos of a shop receipt                                                                 | shop, date, total and per line name, count, pack content, line price, kind (food, household, durable, other); copied, never calculated                                            |
| `optimize`       | ingredient lines and steps                                                                            | reordered steps with temperatures, times and reasons, safety-checked                                                                                                              |
| `variant`        | ingredient lines, the chosen diet's rule                                                              | which lines to replace or remove (the app recalculates the result)                                                                                                                |
| `illustrate`     | dish title and one step's text                                                                        | one image (base64) without any writing, or 422 `writing` after three attempts; a draft the app labels as an AI image. About 100 to 185 Neurons each (estimated), at most 40 a day |
| `family`         | title, local name, cuisine, ingredient names, names of the user's families                            | dish family, local names, places, origin status and claims                                                                                                                        |
| `feedback`       | what somebody of the family said, name of the page, app language                                      | kind, title and text in English and in that language, without names, and an open issue that says the same; only plan `family`; cost 3                                             |
| `feedback_send`  | exactly what the person confirmed, with an id made by the phone                                       | the number of the issue it became or was added to; about 20 a day per person; cost 1                                                                                              |

All modes need a signed-in user. Nothing is stored or logged. Answers are checked with Zod and asked for
once more if they do not fit.

## Costs and limits

### Spending limit per user

Accounts of the kind `family` in `ai_access` have no limit of their own, and today there is no other kind. Their
calls are still counted in `ai_usage`. What stops them is the spending limit of the Anthropic key and the free
allowance at Cloudflare.

The limits below apply to TheMealDB, and to any further kind of access. Every call has a weight, and there are
three separate budgets (`src/features/import/ai/quota.ts`):

| Budget                                   | Per hour | Per day |
| ---------------------------------------- | -------- | ------- |
| Reading recipes (`read`), on Anthropic   | 40       | 150     |
| All other AI modes, on the free provider | 120      | 400     |
| TheMealDB searches, no AI                | no limit | 150     |

| Weight | Modes                                                       |
| ------ | ----------------------------------------------------------- |
| 1      | `dish`, `themealdb`                                         |
| 2      | `learn`                                                     |
| 3      | `translate`, `enrich`, `illustrate`, `ingredients`, `ideas` |
| 4      | `family`                                                    |
| 5      | reading a text or a page, `dictate_stock`                   |
| 6      | `recognize`, `optimize`, `receipt`, `inventory`             |
| 8      | reading files, `variant`, `compose`, `dictate_recipe`       |

Images have a cap of their own inside the free budget: 120 units a day, which is 40 images.

### What it costs

- **Supabase:** the free plan is enough for personal use. A free project may pause after a week without use;
  the first call afterwards takes longer.
- **Anthropic:** pay per use, capped by the spending limit of the key.
- **Cloudflare Workers AI:** 10,000 Neurons a day are free, shared by all modes and all users of the project.

## Privacy

What is sent for each mode is in the table above, and what users are told is in `docs/PRIVACY.md`. A scan stays
on the phone with the recipe if the user keeps it.

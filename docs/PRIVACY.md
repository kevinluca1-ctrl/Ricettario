# Privacy

The text the user reads is in the app: Settings, Privacy (`app/privacy.tsx`, keys `privacy.*`
in `common.json`, three languages). Change both when a service is added or removed.

| Who                                                          | What it gets                                                                                                         | When                                                                      | Switch                       |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------- |
| The phone                                                    | everything: recipes, photos, stock, prices, settings                                                                 | always                                                                    | delete the app               |
| The cloud the user picked for the automatic backup           | the whole archive with photos, not encrypted                                                                         | weekly or daily after switching it on                                     | Settings, Automatic backup   |
| Supabase (Frankfurt)                                         | email address; kind, weight and time of AI calls (`ai_usage`)                                                        | after signing in                                                          | do not sign in               |
| Cloudflare Workers AI, Anthropic (through the Edge Function) | recipe text, chosen photos, receipts and files; for ideas the names of the stock, recipe titles, diets and allergens | when an AI feature runs, and on import while "AI details on import" is on | Settings; do not sign in     |
| TheMealDB (through the Edge Function)                        | the search word                                                                                                      | on a search                                                               | do not sign in               |
| Wikidata, Wikimedia Commons                                  | the typed dish name                                                                                                  | while typing a title                                                      | Settings, Online suggestions |
| Openverse                                                    | search words                                                                                                         | "Browse web"                                                              | Settings, Online suggestions |
| Open Food Facts                                              | the barcode number                                                                                                   | on a scan                                                                 | do not scan                  |
| Recipe websites                                              | a normal page request                                                                                                | link import                                                               | do not import                |
| Sentry                                                       | technical error data without names, recipes or screenshots                                                           | only in builds with a DSN                                                 | build setting                |

The Edge Function does not store or log content.

## Before the app goes to anyone outside the household

This is a personal, sideloaded app (decision D1). Before a public release:

- An Impressum and a privacy policy with a real name and address (needed in Germany). They are
  not in the repository because they hold personal data.
- Data processing agreements with Supabase, Cloudflare and Anthropic.
- A way to delete the account inside the app (Google Play asks for it).
- Google Play: closed test with 12 testers for 14 days, data safety form.

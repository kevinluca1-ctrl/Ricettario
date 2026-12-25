# People delete their account themselves, and accounts are by invitation

Status: Accepted. Date: 2026-12-24.

## Context

A public app has to let people delete their account, and has to name who is responsible for it. Until now the
owner deleted accounts by hand, and nothing in the app said who that is.

An account is a row in `auth.users`. The sign-ins (with IP address), the count of AI calls (`ai_usage`) and the
approval (`ai_access`) hang on it and go with it. No app user may touch that table.

Since ADR-0033 a new account opens nothing but TheMealDB. Whoever signed up still left an email address and an
IP address with us.

## Decision

- A database function `delete_own_account()` deletes the row of the sign-in that calls it. It runs with the
  owner's rights, takes no input, and only signed-in people may call it.
- The app asks first and says what goes and what stays. Recipes and everything else on the phone stay.
- Accounts are by invitation. The app no longer creates one for a new address, and **Allow new users to sign up**
  is off in the dashboard. Only the second one is a lock: anybody can take the first out of an app whose source is public.
- The legal notice and the full privacy policy are a web page outside this repository, because they hold a name
  and an address. The app links to it (`EXPO_PUBLIC_LEGAL_URL` in `.env`). `scripts/release-check.mjs` stops a
  release without it.

## Consequences

- Nothing new to deploy, and no key with full rights on the server.
- A sign-in that is still valid when the account goes stays formally valid for up to an hour. It opens nothing:
  the function asks the server for the account on every call, and there is no approval left.
- The dashboard warns about a function with the owner's rights that signed-in people may call. That is meant.
- TheMealDB is closed to people without an invitation. Letting everybody in means switching sign-ups on again.
- Without a connection the web page does not open. The privacy page in the app does.

## Alternatives

- **An Edge Function with the admin key:** a key with full rights in one more place, and a deploy.
- **An email to the owner:** slower for both, and an app store would not accept it.
- **Name and address built into the app:** readable offline, but a new address would need a new version.
- **Sign-ups stay open:** keeps addresses of strangers for one search service.

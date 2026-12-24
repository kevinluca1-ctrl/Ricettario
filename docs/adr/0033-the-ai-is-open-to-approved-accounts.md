# The AI is open to approved accounts

Status: Accepted. Date: 2026-12-23. Since 2026-12-24 sign-ups are off as well (ADR-0034), so the points about
TheMealDB for everybody and about signing in before the approval no longer hold.

## Context

The app becomes public with its first release, and anybody may sign up. Every AI call runs at the owner's
cost. The limits per person (ADR-0010) keep one person from spending everything, not a thousand people. The
owner and the family should use the AI without limits.

The code is public. A lock inside the app could simply be removed, so only the server can hold one. All AI
calls already pass through one function (ADR-0002).

## Decision

- A table `ai_access` holds one row per approved account. The owner adds it in the Supabase dashboard. The app
  can read its own row and write none.
- The function asks for the row before every AI call. No row: answer 403 `no_access`, and nothing is spent.
  If the table cannot be read, no AI is called either.
- The kind `family` has no hourly or daily limit. Its calls are still counted, so the owner sees what the AI
  costs. The spending limit of the Anthropic key stays as the last brake.
- TheMealDB is not AI and costs nothing per call. It stays open to everybody who signs in, with its daily
  limit.
- The app looks up its own row to say beforehand what is not open. If it cannot (offline), it tries, and the
  server decides.
- Everything else in the app stays free and works without an account.

## Consequences

- A new person writes to the owner, signs in once, and is then approved. That is fine for a family and not
  for a crowd.
- Other kinds of access can follow as further values of `plan`. The limits per person in `quota.ts` stay in
  the code for them.
- No address and no name of a person is in the repository or in this table, only the number of the account.

## Alternatives

- **Switch off sign-ups:** simpler, but nobody else could use TheMealDB, and each new person would need an
  invitation by email.
- **A list of addresses in the secrets of the function:** personal data in a place where it is easily
  forgotten, and a change needs care with the format.
- **A code to type in:** can be passed on.

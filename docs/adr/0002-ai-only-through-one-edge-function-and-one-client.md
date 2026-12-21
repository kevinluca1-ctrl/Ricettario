# Ai only through one edge function and one client

Status: Accepted. Date: 2026-12 (Phase 3, widened in Phase 4).

## Context

API keys must never be in the app. Every AI feature also needs the same checks: sign-in,
usage limits, a validated answer, one retry.

## Decision

All AI calls go to the Supabase Edge Function `ai-extract-recipe`, which holds the keys as
secrets. Modes share it (see CONTEXT.md, Mode). In the app only `src/features/import/ai/aiClient.ts`
(and `mealDbClient.ts` for TheMealDB through the same function) may call it; an ESLint rule
enforces that. Pure request and answer logic lives in `src/features/import/ai/` and is
copied to `supabase/functions/_shared` by `scripts/sync-functions.mjs`; a test fails when
the copy is stale. The model call goes through `askStructured`, which validates with Zod
and retries once with the problem named.

## Consequences

- A new Mode is a request schema, a prompt, an answer schema, a cost and a handler test.
- Adding a second place that calls the function is a decision to reopen this record.
- Deploys stay with the user (`docs/SUPABASE.md`).

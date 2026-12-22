# Ai after saving fills gaps on a saved recipe

Status: Accepted (built 2026-12-21). Date: 2026-12-21 (from the Norish review, Phase 4b).

## Context

Enrichment during import costs 3 usage units per meal picked, blocks the import screen and
spends the limits on recipes the user may then discard.

## Decision

Add a "Fill in details with AI" action on a saved Recipe. It runs the existing enrich Mode on
the stored recipe and fills only the empty fields (ADR-0005), shown as marked suggestions.
Import keeps working without any AI call; the import-time enrichment becomes optional and
off when the limit is low.

## Consequences

- No new Mode and no new Edge Function code, only a new entry point in the app.
- The review of import-time suggestions stays as is until this lands.

## Built

Menu entry "Fill in details with AI" on the recipe screen (only when a fillable field is empty)
opens the edit screen with `ai=1`. `fillWithAi.ts` places the enrich answer with the import's
own mapping and fills only empty fields; they show as "Suggested from: AI draft" until kept.
Setting "AI details on import" (default on) turns the import-time call off.

# Supplied data wins enrichment fills gaps

Status: Accepted. Date: 2026-12 (Phase 4).

## Context

A source may say little, but what it says is evidence. An AI guess next to it must not
override it or make two features fight.

## Decision

Enrichment only fills empty fields and joins lists; it never replaces Supplied data
(`mergeEnrichment`). The review marks suggestions until the user keeps them. An empty AI
answer never erases a stored value. A manual refresh on a saved Recipe may replace only
what the user asks it to.

## Consequences

- The review screen is the confirmation step; nothing is saved before Save.
- Known gap: values added by enrichment in the TheMealDB import are not yet marked as
  suggestions in the review (open).

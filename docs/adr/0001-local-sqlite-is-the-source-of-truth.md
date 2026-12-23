# Local SQLite is the source of truth

Status: Accepted. Date: 2026-11 (Phase 0).

## Context

The app is used in kitchens and shops with bad reception, and a recipe archive is a promise
that nothing is lost.

## Decision

Local SQLite is the source of truth. Every screen reads and writes it through synchronous
repositories. The network only adds things (AI, online suggestions, later sync); a recipe
never needs it to exist, open or save.

## Consequences

- Features that need a server say so in the UI and fall back to the offline path.
- Backup is a ZIP with a `formatVersion` and a transactional restore.
- Sync (Phase 10) is a copy of the local state, never a second source of truth (ADR-0007).

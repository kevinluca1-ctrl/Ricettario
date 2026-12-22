# Sync is replay with parked conflicts

Status: Proposed. Date: 2026-12-21 (from the Norish review, Phase 10).

## Context

Phase 10 planned "last write wins with a version field to start". That drops a change
silently, which is the opposite of the archive promise.

## Decision

Ids are minted on the device when a record is created, so a queued edit never refers to an
id the server has not seen. Every queued change carries an operation id, so replaying it
after a lost response is harmless. If a queued change meets a newer server state, the server
state wins and the dropped change is parked as a conflict the user can see and re-apply;
it is never discarded silently. A conflict is a normal answer, not a transport error.

## Consequences

- Needs an outbox table and a conflicts screen in Phase 10.
- Offline edits lose to newer online edits even on other fields; accepted for simplicity.

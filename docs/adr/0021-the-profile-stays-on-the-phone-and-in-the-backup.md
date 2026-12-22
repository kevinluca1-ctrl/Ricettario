# 21. The profile stays on the phone and travels in the backup

Date: 2026-12-22

## Context

Phase 12 adds a profile. Diet and allergens already exist as settings outside the database, and
settings were never part of a backup. Someone who restored on a new phone lost the allergens they
avoid without a word. Later (Phase 13) parts of a profile may be shared with others.

## Decision

- The profile is one row in SQLite, its photo an ordinary row in `photos`, the ten best recipes a
  table of their own. Backup, restore and recycle bin therefore treat them like everything else.
- Diet and allergens stay where they are and are not copied into the profile. The backup carries
  these two settings, and only these two: the others belong to the phone. A backup without them
  clears nothing.
- Nothing of the profile is sent. A name appears on shared PDFs only after switching it on, as
  "Shared by", because the recipe may come from someone else.
- Country names ship with the app: the phone's JavaScript engine cannot translate country codes.

## Consequences

- Backups made before this version restore as before, without a profile.
- Sharing parts of the profile later needs its own decision and its own consent.

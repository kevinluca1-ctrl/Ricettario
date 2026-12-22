# Automatic backup writes one file the user chose

Status: Accepted. Date: 2026-12-22.

## Context

The owner decided against syncing recipes through Supabase for now (ADR-0007 stays proposed) and
asked for an automatic backup instead, in Google Drive, OneDrive or another cloud. Losing the
phone must not mean losing the recipes.

## Decision

- The user picks one backup file with Android's file window. Android keeps the app's access to
  that document, and the app replaces its content when a backup is due. The cloud's own app
  uploads it. The same path serves any app that offers its files to Android this way, and files
  on the phone.
- Runs when the app is opened or comes back, weekly (default) or daily, and only when the
  archive changed. There is no background job.
- Only a file that is a Ricettario backup is accepted, so nothing else can be overwritten.
- After writing, the app reads the file back and compares length and ZIP directory. A failure is
  shown in Settings and once per start as a notice, and is tried again after six hours.
- If the file holds more than twice as many recipes as the app (a new installation), nothing is
  written until the user confirms.
- Backup and restore never run at the same time.

## Alternatives

- Google Drive API: needs a Google Cloud project, a published consent screen and a native
  sign-in module, because Google no longer supports custom scheme redirects. More setup, tokens
  to keep, one provider only. The fallback if Drive turns out not to accept writes.
- OneDrive API: the same with Microsoft.
- WebDAV: would mean keeping a password in the app.
- A folder instead of a file: would allow several copies, but Google Drive is reported not to
  offer its folders to other apps.

## Consequences

- No account, key or server of ours is involved. No new native module.
- One file means one version. Going further back depends on the cloud's own version history.
- If the phone dies while writing, the file can be incomplete. Until then the phone has the data.
- All photos are uploaded each time; that is why weekly is the default.
- The file is not encrypted. The app says so before the file is chosen.
- Android only: iOS hands the app a copy of the picked file.
- Whether Drive and OneDrive keep write access across a restart can only be checked on a phone
  (docs/AUDIT.md, check 48).

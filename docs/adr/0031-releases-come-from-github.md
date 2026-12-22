# Releases come from GitHub, and the app installs them itself

Status: Accepted. Date: 2026-12-22.

## Context

The app is installed as a file, not from a store. Everybody who has it needs a simple way to the next
version, in the app or with an app such as Obtainium that follows releases.

## Decision

- One release on GitHub per version, with one APK. A tag starts the build; the release stays a draft until
  a person has installed it over the version before.
- The build runs on GitHub, the signing key stays at Expo. It is the key of all builds so far.
- The app asks GitHub's public interface for the latest release at most once a day, and not on the first
  day. It sends nothing about the user. A switch turns it off.
- It tells about a version once, then only on the settings pages. It downloads only after a tap, checks the
  length, and hands the file to Android. Only files of this repository's releases are offered.
- No updates of the JavaScript alone (`expo-updates`): the server for them would learn about every start,
  and two kinds of update are hard to explain.

## Consequences

- The permission "install unknown apps" is in the manifest. Google Play does not allow it for an app like
  this, so a build for the Play Store would have to leave it out.
- Android checks the signature. A file that somebody else built cannot replace the app.
- Losing the key means that nobody can update any more. docs/RELEASING.md says how to keep a copy.
- Development builds from before this decision lack the installer; there the app opens the page on GitHub.

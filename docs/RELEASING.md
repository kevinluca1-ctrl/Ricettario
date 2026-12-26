# Releasing

Every version is a release on GitHub with one Android file (APK). The app finds it there by itself, and
so does Obtainium. Why it is done this way: ADR-0031.

## Once, before the first release

1. **Let GitHub build with your Expo account.** Create an access token at
   <https://expo.dev/settings/access-tokens> and save it in the repository under Settings, Secrets and
   variables, Actions, as `EXPO_TOKEN`. It goes only there: not into a file, a chat or an issue. Limit its
   access to the account that owns the project, with the role Developer: Expo lets this role make builds and
   manage signing keys. To take the token back, delete it on the same page.

2. **Save the signing key.** It lives at Expo. Whoever loses it can never update an installed app again,
   so keep a copy in a safe place:

   ```bash
   npx eas-cli credentials --platform android
   ```

   Choose the profile `release`, then the entry for `credentials.json`, then the download. It writes
   `credentials.json` and a key file into the project folder: move both to a safe place outside it.

3. **Name who is responsible.** Put the page with the legal notice online and its address into `.env` as
   `EXPO_PUBLIC_LEGAL_URL` (docs/PRIVACY.md). Without it no release is built.

The address of the server and its publishable key come from `.env`, which is in the repository on purpose:
both are public and end up inside the app. A secret key never goes there. Without the address nobody could
sign in, so the workflow looks for it in the finished file.

## Every release

1. Raise the version in `app.json` and `package.json` (`npm version 1.0.1 --no-git-tag-version` for the
   second one) and write what is new into `CHANGELOG.md`, for users. The app says it too: add the version to
   `src/features/news/news.ts` with its texts and pictures (ADR-0044). A test fails while it is missing.
   - 1.0.**1**: something was fixed. 1.**1**.0: something is new. **2**.0.0: something works differently
     and needs explaining.
2. Merge into `main` and check:

   ```bash
   node scripts/release-check.mjs v1.0.1
   ```

3. Make the tag. This starts the build (about 40 minutes):

   ```bash
   git tag v1.0.1 && git push origin v1.0.1
   ```

4. The workflow "Release" runs the tests, builds the APK, looks into it and leaves a **draft** under
   Releases. Install that file on a phone over the version before, open a recipe, and publish the draft.

Until the draft is published, nobody sees it. A release that went wrong is not replaced: publish the
next version, because a phone never goes back to a lower one. GitHub also locks a published release: its files
and its tag cannot be changed any more, and a deleted tag cannot be used again ("immutable releases", on since
2026-12-27). So look at the draft closely first; title and text can still be changed later.

### Without GitHub Actions

```bash
npx eas-cli build --platform android --profile release
```

Expo builds the same file with the same key. Download it, name it `ricettario-1.0.1.apk` and attach it
to a release with the tag `v1.0.1`.

## Rules that keep updates working

- **The same key, always.** Android refuses an update that is signed with another one.
- **The same package name**, `app.ricettario`. A development build has the same name and key, so a release
  installs over it and keeps the recipes. The way back needs a development build made after
  that release (`npx eas-cli build --platform android --profile development`): Android refuses older files.
- The internal version number is counted at Expo (`appVersionSource: remote`) and rises with every release
  build.
- Tags have the form `v1.2.3`, the release has exactly one `.apk`, and it is not marked as a pre-release.
- Migrations only ever add. An update must open an archive of any earlier version
  (`src/db/__tests__`, tests of old versions).

# Every version says in the app what is new

Status: Accepted. Date: 2026-12-27.

## Context

Until now the changes stood only in the release on GitHub. The people the app is for do not read there. After an update
they would find green frames, other tags and new buttons without a word about them, and might think something broke.

## Decision

- On the first start after an update a full screen with pictures opens once: first that all recipes are still there, then
  one page for each new thing with a picture, two sentences and where to find it. Every page can be skipped.
- It stays in the settings under "What is new": as a text for all versions, with a button that shows the pictures again.
- Both read the same list (`src/features/news/news.ts`) and the same texts (`news.json`), so they cannot differ.
- The pictures are drawn with parts of the app, not photographed. They follow the language, the colours and dark mode, and
  no screenshot gets old.
- Somebody new sees the welcome screen instead. To them everything is new, so the version counts as explained, also after
  their first recipe.
- Things only some accounts have (feedback) are shown only to them.
- It never opens over something else, such as a link shared into the app. It waits until the overview is in front.

## Consequences

- Every new version needs an entry. A test compares the newest one with `package.json`, so it cannot be forgotten.
- A version that only repairs something gets an entry too, a short one.
- Whoever skips a version sees only the pictures of the newest one. The text has all of them.

## Alternatives

- **Only a link to the release on GitHub:** in English, written for all, and one more place to get lost.
- **Hints beside each new button:** they come when somebody wants to cook, and many at once are in the way.
- **Screenshots:** three languages, two looks, and wrong again after the next change.

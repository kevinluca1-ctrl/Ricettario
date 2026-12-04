# Status and handoff

Read this first in a new session, together with CLAUDE.md, docs/PLAN.md and
docs/ENGINEERING.md. Update it at the end of every working session.

Last updated: 2026-12-04

## Where we are

- Branch `claude/adoring-franklin-8whjod`, pushed; remote is
  `https://github.com/kevinluca1-ctrl/Ricettario.git`. CI (GitHub Actions) runs on push.
- Tags: `v0.1-phase0`, `v0.2-phase1`.
- Phase 2 is implemented, including later additions: WW points toggle, alternative
  ingredients, equipment library (optional and alternative appliances), "count optional
  ingredients in nutrition" checkbox, label capitalisation, any unit when editing with the
  Settings unit system when viewing (tsp/tbsp/cup equivalents, solid vs liquid), Balsamic
  cream. Bug fixes: cursor jumping, SwiftKey keyboard closing (StableTextInput), scrolling in
  the edit form (ReorderSheet), Discard prompt loop.
- 329 tests pass; lint, typecheck, format clean.

## Waiting for the user

1. Phone check of Phase 2 and the recent fixes (Expo Go on Android). On confirmation: tick
   Phase 2 in docs/PLAN.md, tag `v0.3-phase2`, ask the user to push with
   `git push --follow-tags` (Claude's push permission is blocked).
2. Approval of Phase 2.5 Foundation (docs/ENGINEERING.md section 4 E). On approval: add it to
   docs/PLAN.md before Phase 3b, then start with 2.5.1 to 2.5.3.

## Next after that

Phase 3b (offline dish dictionary, smart entry, import), which needs the development build
from step 2.5.8 for the share intent.

## Working notes

- Run Metro with `npx expo start -c` in a terminal tab; the user scans the QR code with Expo
  Go on Android.
- The user's keyboard is SwiftKey; test text input changes with that in mind.
- `rm` and writes into the repo's `data/` folder are blocked by permissions.
- Plugins suggested for this project: expo, react-native-best-practices, typescript-lsp,
  code-review.

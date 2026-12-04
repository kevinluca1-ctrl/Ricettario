---
name: phone-check
description: Hand a finished change to the user for testing on their Android phone with Expo Go, and record the result. Use after verify passes for anything visible or touch-related.
---

# Phone check

1. If dependencies, `babel.config.js`, `metro.config.js` or `patches/` changed, restart Metro
   with a clean cache in a terminal tab: `npx expo start -c`. Otherwise a reload in Expo Go
   is enough.
2. Give the user a short numbered checklist: exact screen, exact taps, expected result.
   Include the riskiest path first (gestures, keyboards, scrolling, dialogs).
3. Bugs found on the phone get a regression test that fails without the fix before the
   fix is committed (render tests in `src/__tests__`, pure tests next to the logic).
4. A phase is ticked in `docs/PLAN.md` and tagged only after the user confirms the
   acceptance checklist on the device.

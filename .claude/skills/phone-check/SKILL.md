---
name: phone-check
description: Hand a finished change to the user for testing on their Android phone with the development build, and record the result. Use after verify passes for anything visible or touch-related.
---

# Phone check

1. If dependencies, `babel.config.js` or `metro.config.js` changed, restart Metro with a clean cache:
   `npx expo start --dev-client -c`. Otherwise a reload in the app is enough. New native modules, icons
   or the splash screen need a new APK.
2. Add the checks to `docs/AUDIT.md` (the numbers go on, none is reused) and give the user a short list: exact screen, exact taps, expected result.
   Include the riskiest path first (gestures, keyboards, scrolling, dialogs).
3. Bugs found on the phone get a regression test that fails without the fix before the
   fix is committed (render tests in `src/__tests__`, pure tests next to the logic).
4. A phase is ticked in `docs/PLAN.md` and tagged only after the user confirms the
   acceptance checklist on the device.

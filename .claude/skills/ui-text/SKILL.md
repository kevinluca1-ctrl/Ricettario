---
name: ui-text
description: Add or change any user-visible text in Ricettario (labels, messages, units, accessibility labels). Use whenever a screen or component shows new words.
---

# User-visible text

- Never hardcode UI text. Add keys to all three files: `src/i18n/locales/{de,en,it}/<ns>.json`
  (`atlas`, `common`, `discover`, `export`, `guide`, `help`, `pantry`, `recipes`, `welcome`). Keys are English and dot-separated; English is the typed
  reference, so a missing key is a type error.
- Plurals: `key_one` / `key_other` and pass `count`. Numbers via `formatNumber` /
  `formatAmount` (decimal comma in DE and IT), never string concatenation of numbers.
- Style: sentence case; German nouns capitalised; no em dash; short labels for narrow
  controls (segmented buttons, chips) since Android truncates them.
- `locales.test.ts` checks that all languages have the same keys and no empty strings.
- The ESLint rule `i18next/no-literal-string` flags literals in JSX. Prefer moving
  non-visible literals (icon names, test ids) into constants outside the component over
  widening the rule's allowlist.
- Text inputs: always `StableTextInput` (`src/components`), never Paper `TextInput`
  directly: it keeps the cursor and the keyboard stable on Android.

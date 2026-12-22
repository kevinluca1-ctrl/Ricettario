# Dictation separates what was said from what the AI added

Status: Accepted. Date: 2026-12-22.

## Context

The user wants to speak a recipe or the content of the pantry. The AI should fill in what is
missing in a recipe, but every such addition must be recognizable and approved. A model that
marks its own additions can be wrong about them.

## Decision

- **Speech to text** runs on the phone (`expo-speech-recognition`). If the language is installed
  (Android 13 or later), nothing leaves the phone. Otherwise the phone's speech service does it
  and may send audio to its maker; the app asks once first, and the switch is in Settings. The app
  stores no audio. The user sees and corrects the text before the AI gets it.
- **The model quotes, our code checks.** For every value the model copies the words it came from.
  `src/features/dictation/said.ts` looks them up in the text, and numbers must have been spoken as
  digits or words. Without a match the value counts as added.
- **Recipe:** additions look different, start unticked, and stay out of the recipe unless ticked,
  one by one, per area or all. If the wording of a told step contains a number nobody said, the
  user's own words are used and the wording is offered as an addition.
- **Stock:** nothing is added at all. What was not said stays empty and marked. A place counts until
  the next one; the usual place is filled in, marked, when none was named. Pack times size and
  dates ("in two months", "Friday") are worked out by our code.

## Consequences

- The check can be too strict: a said value in other words may show as an addition and needs a tap.
  That is the safe side.
- Quoted words are matched, not meaning: a real quote put on the wrong field would pass. The words are
  shown next to the value so the user can see it.
- Quality on the free provider is not measured yet. `AI_PROVIDER_DICTATE_RECIPE=anthropic` and
  `AI_PROVIDER_DICTATE_STOCK=anthropic` move a mode without a code change.

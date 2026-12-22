# 28. One import for recipes, variants and translations

Date: 2026-12-22

## Context

A website, a photo or a dictation could only become a new recipe. A variant began as a copy and had to
be typed; a translation could only be typed or written by the AI.

## Decision

- The import has a target: a new recipe, a variant of a recipe, or a translation of one. A card at the
  top of the start screen shows and changes it. The target travels in the address of the screens.
- Every source works for every target, apart from the two that need only a dish name: they make no
  translation, because that needs the recipe itself in the other language.
- A variant is saved like any import, with the link to its original. The original is never changed.
- For a translation the source is laid beside the original. Different foods are never paired, and steps
  only when both sides have as many, with the same numbers in them. What does not surely belong together
  stays empty for the AI or the user. Amounts come from the original.
- The result opens on the translation screen as a draft. The words of a source replace those of the AI,
  but never what the user wrote.

## Consequences

- The language of the source decides which translation it becomes, not the one chosen before.
- A source in the language of the original is refused with a message.

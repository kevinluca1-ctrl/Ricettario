# 24. Ingredients in the steps are marked by rules, without a kind

Date: 2026-12-22

## Context

Steps should make the ingredients stand out. A dictionary of all foods would mark wrong words, and a
model would need the network and could be wrong without anybody noticing.

## Decision

- Only the foods the recipe itself lists are looked for, as whole words, the longest name first, with
  plurals and common short names in German, English and Italian (`mentions.ts`, pure, tested).
- A word that could mean two of them stays plain. No mark is better than a wrong one.
- The mark is the word on a coloured ground, without an icon. "Paprika" is a vegetable or a spice, and
  an icon would claim one of the two (asked for by the user after the first version).
- The setting `ingredientPills` switches it off. It is on by default.

## Consequences

- A step that says it in other words ("the dough", "the vegetables") has no mark.
- Screen readers get the sentence as a whole.

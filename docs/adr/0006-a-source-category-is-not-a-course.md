# A source category is not a course

Status: Accepted. Date: 2026-12-21 (found on the phone, check 13).

## Context

TheMealDB gives every meal a category: Beef, Chicken, Pasta, Pork, Seafood, Vegan,
Dessert, Starter, Side, Breakfast. We copied it into Course, so a pork omelette had the
course "Pork", which matches no term, left the Course field empty and told the AI the
course was already known.

## Decision

Only categories that really are a course (breakfast, dessert, side, starter) become the
Course. Every other category becomes a Tag. The enrichment prompt tells the model to decide
the Course from the dish itself, not from the database category.

## Consequences

- Regression tests in `mealDb.test.ts`.
- Same rule for any future source: map a source's field to our field by what it means.

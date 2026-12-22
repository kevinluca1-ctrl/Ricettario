# Variants are new linked recipes

Status: Accepted. Date: 2026-11 (rule in CLAUDE.md).

## Context

Regional, dietary and personal changes must not destroy the recipe the user trusts.

## Decision

A variant is a new Recipe with a parent link, made by copying and then changing the copy.
If changing the copy fails, the copy is deleted so no half-made recipe is left behind.

## Consequences

- The original is untouched by every variant flow (optimize, diet, personal).
- Step photos follow their step by index when a method is rewritten.
- Since ADR-0028 a variant can also come from an import instead of a copy.

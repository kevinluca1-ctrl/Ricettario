// Per-recipe nutrition and diet facts for filtering the archive (F43).
import type { DietStatus, Nutrients } from '@/db/schema/types';
import { computeNutrition } from '@/features/nutrition/computeNutrition';
import { classifyDiets, MIN_COMPLETENESS, type DietInput, type DietRule } from './classifyDiets';

export type RecipeFacts = {
  perPortion: Nutrients;
  completeness: number;
  diets: Record<string, DietStatus>;
};

export function recipeFacts(
  inputs: readonly DietInput[],
  servings: number,
  rules: readonly DietRule[],
): RecipeFacts {
  const nutrition = computeNutrition(inputs, servings);
  return {
    perPortion: nutrition.perPortion,
    completeness: nutrition.completeness,
    diets: Object.fromEntries(
      classifyDiets(rules, inputs, servings).map((r) => [r.dietId, r.status]),
    ),
  };
}

export const MACRO_FILTER_KEYS = ['kcal', 'proteinG', 'carbsG', 'fatG', 'sugarG'] as const;
export type MacroFilterKey = (typeof MACRO_FILTER_KEYS)[number];

export type FactFilter = {
  /** Only recipes that certainly fit (unknown does not count). */
  dietIds: string[];
  /** Per-portion limits. */
  ranges: Partial<Record<MacroFilterKey, { min?: number; max?: number }>>;
};

export const EMPTY_FACT_FILTER: FactFilter = { dietIds: [], ranges: {} };

export function hasFactFilter(filter: FactFilter): boolean {
  return (
    filter.dietIds.length > 0 ||
    Object.values(filter.ranges).some((r) => r && (r.min !== undefined || r.max !== undefined))
  );
}

/**
 * Whether a recipe passes the filter. Recipes with too little nutrition data
 * never pass a range: the app cannot vouch for them.
 */
export function matchesFactFilter(facts: RecipeFacts, filter: FactFilter): boolean {
  for (const dietId of filter.dietIds) {
    if (facts.diets[dietId] !== 'compliant') return false;
  }
  const ranges = Object.entries(filter.ranges) as [
    MacroFilterKey,
    { min?: number; max?: number },
  ][];
  const active = ranges.filter(([, r]) => r.min !== undefined || r.max !== undefined);
  if (active.length === 0) return true;
  if (facts.completeness < MIN_COMPLETENESS) return false;
  return active.every(([key, r]) => {
    const value = facts.perPortion[key];
    return (r.min === undefined || value >= r.min) && (r.max === undefined || value <= r.max);
  });
}

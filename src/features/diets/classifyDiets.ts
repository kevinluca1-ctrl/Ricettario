// Diet classification (docs/PLAN.md 6.7): deterministic, rules live in data.
// Exclusion rules look at ingredient diet flags; threshold rules look at
// per-portion metrics. Missing data gives "unknown", never a guess.
import type { Allergen, DietFlag, DietStatus } from '@/db/schema/types';
import {
  computeNutrition,
  gramsOf,
  type NutritionInput,
} from '@/features/nutrition/computeNutrition';

export const DIET_METRICS = [
  'carbsG',
  'sugarG',
  'proteinG',
  'kcal',
  'carbsEnergyPct',
  'proteinEnergyPct',
  'sugarPer100g',
  'animalWeightPct',
] as const;
export type DietMetric = (typeof DIET_METRICS)[number];

export type DietRule = {
  id: string;
  excludedFlags: DietFlag[];
  thresholds: Partial<Record<DietMetric, { max?: number; min?: number }>>;
};

export type DietInput = NutritionInput & {
  /** Null when the line is not linked to the ingredient list. */
  dietFlags: DietFlag[] | null;
  allergens: Allergen[] | null;
  /** Category of the linked ingredient, e.g. to leave spices out of "animal share". */
  category: string | null;
};

export type DietReason =
  | { kind: 'contains'; ingredient: string; flag: DietFlag }
  | { kind: 'metric'; metric: DietMetric; value: number; limit: number; bound: 'max' | 'min' }
  | { kind: 'unknownIngredients'; ingredients: string[] }
  | { kind: 'incompleteData' };

export type DietResult = { dietId: string; status: DietStatus; reasons: DietReason[] };

/** Threshold rules need at least this share of ingredients with data. */
export const MIN_COMPLETENESS = 0.9;
/** Not counted for the share of animal products: seasoning, not food. */
const NEUTRAL_CATEGORIES = new Set(['spice', 'herb']);

export type DietMetrics = Record<DietMetric, number> & { completeness: number };

export function dietMetrics(items: readonly DietInput[], servings: number): DietMetrics {
  const nutrition = computeNutrition(items, servings);
  const p = nutrition.perPortion;
  const energy = p.kcal;
  let totalGrams = 0;
  let animalGrams = 0;
  let consideredGrams = 0;
  for (const item of items) {
    if (item.optional || item.unit === 'to_taste') continue;
    const grams = gramsOf(item);
    if (grams === null) continue;
    totalGrams += grams;
    if (item.category && NEUTRAL_CATEGORIES.has(item.category)) continue;
    // Water, salt and other things without energy do not count either.
    if (item.nutrition?.kcal === 0) continue;
    consideredGrams += grams;
    if (item.dietFlags?.includes('animal_origin')) animalGrams += grams;
  }
  const portionGrams = servings > 0 ? totalGrams / servings : totalGrams;
  return {
    carbsG: p.carbsG,
    sugarG: p.sugarG,
    proteinG: p.proteinG,
    kcal: energy,
    carbsEnergyPct: energy > 0 ? ((p.carbsG * 4) / energy) * 100 : 0,
    proteinEnergyPct: energy > 0 ? ((p.proteinG * 4) / energy) * 100 : 0,
    sugarPer100g: portionGrams > 0 ? (p.sugarG / portionGrams) * 100 : 0,
    animalWeightPct: consideredGrams > 0 ? (animalGrams / consideredGrams) * 100 : 0,
    completeness: nutrition.completeness,
  };
}

export function classifyDiet(
  rule: DietRule,
  items: readonly DietInput[],
  metrics: DietMetrics,
): DietResult {
  const reasons: DietReason[] = [];
  const counted = items.filter((item) => !item.optional && item.unit !== 'to_taste');

  // Exclusions: one offending ingredient is enough to fail.
  if (rule.excludedFlags.length > 0) {
    for (const item of counted) {
      const flag = item.dietFlags?.find((f) => rule.excludedFlags.includes(f));
      if (flag) reasons.push({ kind: 'contains', ingredient: item.rawText, flag });
    }
  }
  const unknown = counted.filter((item) => item.dietFlags === null).map((item) => item.rawText);

  // Thresholds on per-portion metrics.
  const thresholdEntries = Object.entries(rule.thresholds) as [
    DietMetric,
    { max?: number; min?: number },
  ][];
  const thresholdFailures: DietReason[] = [];
  for (const [metric, limit] of thresholdEntries) {
    const value = metrics[metric];
    if (limit.max !== undefined && value > limit.max) {
      thresholdFailures.push({ kind: 'metric', metric, value, limit: limit.max, bound: 'max' });
    }
    if (limit.min !== undefined && value < limit.min) {
      thresholdFailures.push({ kind: 'metric', metric, value, limit: limit.min, bound: 'min' });
    }
  }
  const thresholdsTrusted =
    thresholdEntries.length === 0 || metrics.completeness >= MIN_COMPLETENESS;
  if (thresholdsTrusted) reasons.push(...thresholdFailures);

  if (reasons.length > 0) return { dietId: rule.id, status: 'not_compliant', reasons };

  const unsure: DietReason[] = [];
  if (rule.excludedFlags.length > 0 && unknown.length > 0) {
    unsure.push({ kind: 'unknownIngredients', ingredients: unknown });
  }
  if (!thresholdsTrusted) unsure.push({ kind: 'incompleteData' });
  if (counted.length === 0) unsure.push({ kind: 'incompleteData' });
  if (unsure.length > 0) return { dietId: rule.id, status: 'unknown', reasons: unsure };

  return { dietId: rule.id, status: 'compliant', reasons: [] };
}

export function classifyDiets(
  rules: readonly DietRule[],
  items: readonly DietInput[],
  servings: number,
): DietResult[] {
  const metrics = dietMetrics(items, servings);
  return rules.map((rule) => classifyDiet(rule, items, metrics));
}

/** EU allergens of all linked ingredients; `unknown` when some lines are not linked. */
export function recipeAllergens(items: readonly DietInput[]): {
  allergens: Allergen[];
  unknown: boolean;
} {
  const found = new Set<Allergen>();
  let unknown = false;
  for (const item of items) {
    if (item.allergens === null) {
      if (!item.optional && item.unit !== 'to_taste') unknown = true;
      continue;
    }
    for (const allergen of item.allergens) found.add(allergen);
  }
  return { allergens: [...found], unknown };
}

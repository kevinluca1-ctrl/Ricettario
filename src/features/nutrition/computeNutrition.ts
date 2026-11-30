// Nutrition engine (docs/PLAN.md 6.6): deterministic, no AI.
// recipe ingredients -> grams (density, piece weight) -> x values per 100 g
// -> sum per recipe -> / servings -> per portion.
import type { Nutrients } from '@/db/schema/types';
import { dimensionOf, toBase } from '@/features/scaling/units';

export const NUTRIENT_KEYS = [
  'kcal',
  'proteinG',
  'fatG',
  'satFatG',
  'carbsG',
  'sugarG',
  'fiberG',
  'saltG',
] as const satisfies readonly (keyof Nutrients)[];

export type Per100g = { [K in keyof Nutrients]: number | null };

export type NutritionInput = {
  rawText: string;
  quantity: number | null;
  unit: string | null;
  optional: boolean;
  /** Optional lines count only when the user ticked "include in nutrition values". */
  includeInNutrition?: boolean;
  ingredient: {
    densityGPerMl: number | null;
    avgUnitWeightG: number | null;
    defaultUnit: string | null;
  } | null;
  nutrition: Per100g | null;
};

export type MissingReason = 'notLinked' | 'noData' | 'noAmount' | 'unknownWeight';

export type NutritionResult = {
  perRecipe: Nutrients;
  perPortion: Nutrients;
  /** Ingredients that count towards the total (not optional, not "to taste"). */
  counted: number;
  /** Of those, how many have a weight and nutrition data. */
  withData: number;
  /** 0..1 share of counted ingredients with data; 1 when nothing needs counting. */
  completeness: number;
  missing: { rawText: string; reason: MissingReason }[];
};

/** Kitchen conventions for approximate units. */
export const PINCH_G = 0.4;
export const DASH_ML = 1;

const zero = (): Nutrients => ({
  kcal: 0,
  proteinG: 0,
  fatG: 0,
  satFatG: 0,
  carbsG: 0,
  sugarG: 0,
  fiberG: 0,
  saltG: 0,
});

/**
 * Grams of one ingredient line. Count units use the ingredient's piece weight
 * when the unit is "pc", no unit, or the ingredient's own count unit (garlic: clove).
 */
export function gramsOf(
  item: Pick<NutritionInput, 'quantity' | 'unit' | 'ingredient'>,
): number | null {
  const { quantity, unit, ingredient } = item;
  if (quantity === null || quantity <= 0) return null;
  const dimension = dimensionOf(unit);
  if (dimension === 'mass') return toBase(quantity, unit as string);
  if (dimension === 'volume') {
    const ml = toBase(quantity, unit as string);
    return ml !== null && ingredient?.densityGPerMl ? ml * ingredient.densityGPerMl : null;
  }
  // Tiny but known amounts: a pinch of salt or spice, a dash of liquid.
  if (unit === 'pinch') return quantity * PINCH_G;
  if (unit === 'dash') return quantity * DASH_ML * (ingredient?.densityGPerMl ?? 1);
  const piece = ingredient?.avgUnitWeightG;
  if (!piece) return null;
  if (unit === null || unit === 'pc' || unit === ingredient?.defaultUnit) return quantity * piece;
  return null;
}

/**
 * "To taste" lines never count; optional lines only when the user said so
 * (e.g. the cheese on top that is almost always used).
 */
export function countsTowardsNutrition(
  item: Pick<NutritionInput, 'optional' | 'unit' | 'includeInNutrition'>,
): boolean {
  if (item.unit === 'to_taste') return false;
  return !item.optional || item.includeInNutrition === true;
}

export function computeNutrition(
  items: readonly NutritionInput[],
  servings: number,
): NutritionResult {
  const perRecipe = zero();
  const missing: NutritionResult['missing'] = [];
  let counted = 0;
  let withData = 0;

  for (const item of items) {
    if (!countsTowardsNutrition(item)) continue;
    counted += 1;
    if (!item.ingredient) {
      missing.push({ rawText: item.rawText, reason: 'notLinked' });
      continue;
    }
    if (!item.nutrition || item.nutrition.kcal === null) {
      missing.push({ rawText: item.rawText, reason: 'noData' });
      continue;
    }
    if (item.quantity === null) {
      missing.push({ rawText: item.rawText, reason: 'noAmount' });
      continue;
    }
    const grams = gramsOf(item);
    if (grams === null) {
      missing.push({ rawText: item.rawText, reason: 'unknownWeight' });
      continue;
    }
    withData += 1;
    for (const key of NUTRIENT_KEYS) {
      // A nutrient the source does not list counts as 0 (e.g. fibre in cheese).
      perRecipe[key] += ((item.nutrition[key] ?? 0) * grams) / 100;
    }
  }

  const portions = servings > 0 ? servings : 1;
  const perPortion = zero();
  for (const key of NUTRIENT_KEYS) perPortion[key] = perRecipe[key] / portions;

  return {
    perRecipe,
    perPortion,
    counted,
    withData,
    completeness: counted === 0 ? 1 : withData / counted,
    missing,
  };
}

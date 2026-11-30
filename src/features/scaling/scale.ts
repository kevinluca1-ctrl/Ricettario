// Portion scaling with smart rounding (F10) and display in the chosen unit system.
// Pure functions, no AI.
import type { ScalingRule } from '@/db/schema/types';
import {
  convert,
  dimensionOf,
  fromBase,
  IMPERIAL_UNITS,
  METRIC_UNITS,
  SPOON_UNITS,
  toBase,
  type UnitSystem,
} from './units';

export type ScalableIngredient = {
  quantity: number | null;
  unit: string | null;
  scalingRule: ScalingRule;
  /** From the linked ingredient: needed to show cups and spoons of solids in grams. */
  densityGPerMl?: number | null;
  /** From the linked ingredient: liquids are shown in ml, solids in grams. */
  isLiquid?: boolean | null;
};

export type Amount = { quantity: number; unit: string };

export type ScaledAmount = {
  /** Rounded amount to show, or null when there is none (to taste, no quantity). */
  quantity: number | null;
  unit: string | null;
  /** True when rounding moved the value noticeably (more than 10 %). */
  approximate: boolean;
  /** For spoons: the same amount in ml or g (metric) or fl oz or oz (imperial). */
  equivalent?: Amount;
};

/** Exponent for sublinear scaling: spices, salt, leavening grow slower than portions. */
export const SUBLINEAR_EXPONENT = 0.75;

export function scaleFactor(fromServings: number, toServings: number): number {
  if (!(fromServings > 0) || !(toServings > 0)) return 1;
  return toServings / fromServings;
}

export function scaleQuantity(quantity: number, rule: ScalingRule, factor: number): number {
  switch (rule) {
    case 'linear':
      return quantity * factor;
    case 'sublinear':
      return quantity * Math.pow(factor, SUBLINEAR_EXPONENT);
    case 'fixed':
    case 'to_taste':
      return quantity;
  }
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Kitchen rounding for grams and millilitres. */
function roundMetric(value: number): number {
  if (value <= 0) return 0;
  if (value < 5) return Math.max(0.5, roundTo(value, 0.5));
  if (value < 20) return Math.round(value);
  if (value < 1000) return roundTo(value, 5);
  return roundTo(value, 10);
}

/** Spoons and cups: quarters (thirds when closer). Never rounds a non-zero amount away. */
function roundFraction(value: number): number {
  const quarter = roundTo(value, 0.25);
  const third = roundTo(value, 1 / 3);
  const best = Math.abs(third - value) < Math.abs(quarter - value) ? third : quarter;
  return Math.max(0.25, best);
}

/** Ounces and fluid ounces: fractions below 4, halves below 16, whole above. */
function roundImperial(value: number): number {
  if (value < 4) return Math.max(0.25, roundFraction(value));
  if (value < 16) return roundTo(value, 0.5);
  return Math.round(value);
}

/**
 * Pieces: whole numbers ("no 1.75 eggs"), never below one. If the recipe itself
 * used a fraction (half a lemon), halves are allowed.
 */
function roundCount(value: number, originalWasFractional: boolean): number {
  if (originalWasFractional) return Math.max(0.5, roundTo(value, 0.5));
  return Math.max(1, Math.round(value));
}

/** Grams to g or kg, millilitres to ml or l, rounded. */
function metricFromBase(base: number, kind: 'mass' | 'volume'): Amount {
  if (base >= 1000)
    return {
      quantity: Math.max(0.05, roundTo(base / 1000, 0.05)),
      unit: kind === 'mass' ? 'kg' : 'l',
    };
  return { quantity: roundMetric(base), unit: kind === 'mass' ? 'g' : 'ml' };
}

/** Grams to oz or lb, rounded. */
function imperialMass(grams: number): Amount {
  const oz = fromBase(grams, 'oz') ?? 0;
  if (oz >= 16) return { quantity: roundImperial(oz / 16), unit: 'lb' };
  return { quantity: roundImperial(oz), unit: 'oz' };
}

/** Millilitres to fl oz, or cups from one cup up, rounded. */
function imperialVolume(ml: number): Amount {
  const cups = fromBase(ml, 'cup') ?? 0;
  if (cups >= 1) return { quantity: roundFraction(cups), unit: 'cup' };
  return { quantity: roundImperial(fromBase(ml, 'fl_oz') ?? 0), unit: 'fl_oz' };
}

/** A spoon or cup of this ingredient as grams (solids with a density) or millilitres. */
function volumeAs(ml: number, ingredient: ScalableIngredient, system: UnitSystem): Amount {
  const solidGrams =
    !ingredient.isLiquid && ingredient.densityGPerMl ? ml * ingredient.densityGPerMl : null;
  if (system === 'metric')
    return solidGrams !== null ? metricFromBase(solidGrams, 'mass') : metricFromBase(ml, 'volume');
  return solidGrams !== null ? imperialMass(solidGrams) : imperialVolume(ml);
}

/** Scales one ingredient, converts it to the chosen system and rounds it for the kitchen. */
export function scaleIngredient(
  ingredient: ScalableIngredient,
  factor: number,
  system: UnitSystem = 'metric',
): ScaledAmount {
  const { quantity, unit, scalingRule } = ingredient;
  if (quantity === null || unit === 'to_taste') return { quantity: null, unit, approximate: false };

  const unscaled = factor === 1;
  const raw = scaleQuantity(quantity, scalingRule, factor);
  const approx = (shown: number, exact: number) =>
    exact > 0 && Math.abs(shown - exact) / exact > 0.1;

  // A plain number ("2 lemons" without unit) behaves like pieces.
  if (unit === null || dimensionOf(unit) === 'count') {
    const rounded = unscaled ? quantity : roundCount(raw, !Number.isInteger(quantity));
    return { quantity: rounded, unit, approximate: approx(rounded, raw) };
  }
  if (dimensionOf(unit) === 'approximate') {
    const rounded = unscaled ? quantity : Math.max(1, Math.round(raw));
    return { quantity: rounded, unit, approximate: approx(rounded, raw) };
  }

  // Teaspoons and tablespoons are universal; their amount is added in brackets.
  if (SPOON_UNITS.has(unit)) {
    const spoons = unscaled ? quantity : roundFraction(raw);
    const ml = toBase(spoons, unit) ?? 0;
    return {
      quantity: spoons,
      unit,
      approximate: approx(spoons, raw),
      equivalent: volumeAs(ml, ingredient, system),
    };
  }

  // Already in the chosen system: keep the unit, and the exact value when unscaled.
  const keepsUnit = system === 'metric' ? METRIC_UNITS.has(unit) : IMPERIAL_UNITS.has(unit);
  if (unscaled && keepsUnit) return { quantity, unit, approximate: false };

  const base = toBase(raw, unit) ?? 0;
  let shown: Amount;
  if (unit === 'cup') {
    // Cups: imperial keeps cups, metric shows grams for solids or ml for liquids.
    shown =
      system === 'imperial'
        ? { quantity: unscaled ? quantity : roundFraction(raw), unit: 'cup' }
        : volumeAs(base, ingredient, 'metric');
  } else if (dimensionOf(unit) === 'mass') {
    shown = system === 'metric' ? metricFromBase(base, 'mass') : imperialMass(base);
  } else {
    shown = system === 'metric' ? metricFromBase(base, 'volume') : imperialVolume(base);
  }
  const exact = convert(raw, unit, shown.unit, ingredient.densityGPerMl) ?? shown.quantity;
  return { ...shown, approximate: approx(shown.quantity, exact) };
}

/** Scales a whole ingredient list from one number of servings to another. */
export function scaleRecipe<T extends ScalableIngredient>(
  ingredients: readonly T[],
  fromServings: number,
  toServings: number,
  system: UnitSystem = 'metric',
): (T & { scaled: ScaledAmount })[] {
  const factor = scaleFactor(fromServings, toServings);
  return ingredients.map((ingredient) => ({
    ...ingredient,
    scaled: scaleIngredient(ingredient, factor, system),
  }));
}

// Portion scaling with smart rounding (F10). Pure functions, no AI.
import type { ScalingRule } from '@/db/schema/types';
import { convert, dimensionOf, displayUnit, type UnitSystem } from './units';

export type ScalableIngredient = {
  quantity: number | null;
  unit: string | null;
  scalingRule: ScalingRule;
};

export type ScaledAmount = {
  /** Rounded amount to show, or null when there is none (to taste, no quantity). */
  quantity: number | null;
  unit: string | null;
  /** True when rounding moved the value noticeably (more than 10 %). */
  approximate: boolean;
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

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Kitchen rounding for grams and millilitres. */
function roundMetric(value: number): number {
  if (value <= 0) return 0;
  if (value < 5) return Math.max(0.5, roundTo(value, 0.5));
  if (value < 20) return Math.round(value);
  if (value < 1000) return roundTo(value, 5);
  return roundTo(value, 10);
}

/** Spoons and cups: quarters. Never rounds a non-zero amount down to nothing. */
function roundQuarter(value: number): number {
  return Math.max(0.25, roundTo(value, 0.25));
}

/** Imperial ounces: quarters below 4 oz, halves below 16 oz, whole above. */
function roundImperial(value: number): number {
  if (value < 4) return Math.max(0.25, roundTo(value, 0.25));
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

/** Bigger unit when the number gets large: 1500 g -> 1.5 kg, 1200 ml -> 1.2 l. */
function normaliseMetric(quantity: number, unit: string): { quantity: number; unit: string } {
  if (unit === 'g' && quantity >= 1000) return { quantity: quantity / 1000, unit: 'kg' };
  if (unit === 'ml' && quantity >= 1000) return { quantity: quantity / 1000, unit: 'l' };
  if (unit === 'kg' && quantity < 1) return { quantity: quantity * 1000, unit: 'g' };
  if (unit === 'l' && quantity < 1) return { quantity: quantity * 1000, unit: 'ml' };
  if ((unit === 'cl' || unit === 'dl') && quantity > 0) {
    const ml = convert(quantity, unit, 'ml') ?? quantity;
    return ml >= 1000 ? { quantity: ml / 1000, unit: 'l' } : { quantity, unit };
  }
  return { quantity, unit };
}

function roundForUnit(value: number, unit: string, originalWasFractional: boolean): number {
  switch (dimensionOf(unit)) {
    case 'mass':
    case 'volume':
      if (unit === 'kg' || unit === 'l') return Math.max(0.05, roundTo(value, 0.05));
      if (unit === 'tsp' || unit === 'tbsp' || unit === 'cup' || unit === 'us_cup')
        return roundQuarter(value);
      if (unit === 'oz' || unit === 'fl_oz' || unit === 'lb') return roundImperial(value);
      return roundMetric(value);
    case 'count':
      return roundCount(value, originalWasFractional);
    case 'approximate':
      return Math.max(1, Math.round(value));
    case 'none':
      return value;
  }
}

/** Scales one ingredient and rounds it for the kitchen. */
export function scaleIngredient(
  ingredient: ScalableIngredient,
  factor: number,
  system: UnitSystem = 'metric',
): ScaledAmount {
  const { quantity, unit, scalingRule } = ingredient;
  if (quantity === null || unit === 'to_taste') return { quantity: null, unit, approximate: false };

  // Unscaled metric amounts are shown exactly as written in the recipe.
  if (factor === 1 && system === 'metric') return { quantity, unit, approximate: false };

  const raw = scaleQuantity(quantity, scalingRule, factor);
  if (unit === null) {
    // A plain number ("2 lemons" without unit) behaves like pieces.
    const rounded = roundCount(raw, !Number.isInteger(quantity));
    return { quantity: rounded, unit, approximate: Math.abs(rounded - raw) / raw > 0.1 };
  }

  let value = raw;
  let shown = unit;
  const target = displayUnit(unit, system);
  if (target !== unit) {
    value = convert(raw, unit, target) ?? raw;
    shown = target;
  } else if (system === 'metric') {
    const normalised = normaliseMetric(raw, unit);
    value = normalised.quantity;
    shown = normalised.unit;
  }
  if (shown === 'oz' && value >= 16) {
    value = value / 16;
    shown = 'lb';
  }

  const rounded = roundForUnit(value, shown, !Number.isInteger(quantity));
  return {
    quantity: rounded,
    unit: shown,
    approximate: value > 0 && Math.abs(rounded - value) / value > 0.1,
  };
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

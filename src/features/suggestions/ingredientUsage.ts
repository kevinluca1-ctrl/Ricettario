// Smart ingredient rows (docs/PLAN.md F57): how the user usually writes one canonical
// ingredient in their own recipes, and the amount that suggests for a new recipe.
// Pure functions; the numbers come from the archive, never from AI.
import { scaleIngredient } from '@/features/scaling/scale';
import { dimensionOf, IMPERIAL_UNITS } from '@/features/scaling/units';

/** One line of an own recipe that uses the ingredient. */
export type UsageLine = {
  quantity: number | null;
  unit: string | null;
  preparation: string | null;
  /** Servings of the recipe the line belongs to. */
  servings: number;
};

export type IngredientUsage = {
  /** The unit used most often, or null when no line had one. */
  unit: string | null;
  /** Median amount per serving in `unit`, or null when no line in that unit has one. */
  perServing: number | null;
  /** Preparations from most to least used, at most `MAX_PREPARATIONS`. */
  preparations: string[];
  /** How many lines the summary is based on. */
  lines: number;
};

export const MAX_PREPARATIONS = 3;

/** Units that carry no amount to suggest. */
const NO_AMOUNT_UNITS = new Set(['to_taste', 'pinch', 'dash']);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Items grouped by key, most frequent group first; ties keep the order first seen. */
function groupedByFrequency<T>(items: T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

/** Summarises the lines of one ingredient. Returns null when there are none. */
export function summarizeUsage(lines: readonly UsageLine[]): IngredientUsage | null {
  if (lines.length === 0) return null;

  const withUnit = lines.filter((line) => line.unit !== null);
  const unit = groupedByFrequency(withUnit, (line) => line.unit ?? '')[0]?.[0]?.unit ?? null;

  const amounts = lines
    .filter(
      (line) =>
        line.unit === unit &&
        line.quantity !== null &&
        line.quantity > 0 &&
        line.servings > 0 &&
        !(unit !== null && NO_AMOUNT_UNITS.has(unit)),
    )
    .map((line) => (line.quantity ?? 0) / line.servings);

  const preparations = groupedByFrequency(
    lines.flatMap((line) => {
      const text = line.preparation?.trim() ?? '';
      return text ? [text] : [];
    }),
    (text) => text.toLowerCase(),
  )
    .slice(0, MAX_PREPARATIONS)
    .map((group) => group[0] ?? '');

  return {
    unit,
    perServing: amounts.length > 0 ? median(amounts) : null,
    preparations,
    lines: lines.length,
  };
}

/**
 * The usual amount for a recipe with `servings` servings, rounded the way the
 * portion scaler rounds (whole eggs, 5 g steps, quarter spoons). Null when there is
 * nothing to suggest.
 */
export function typicalAmount(
  usage: IngredientUsage | null,
  servings: number,
): { quantity: number; unit: string | null } | null {
  if (!usage || usage.perServing === null || !(servings > 0)) return null;
  const { unit } = usage;
  // Pieces: whole ones, half a piece only below one (half a lemon).
  if (unit === null || dimensionOf(unit) === 'count') {
    const raw = usage.perServing * servings;
    return { quantity: raw < 0.75 ? 0.5 : Math.round(raw), unit };
  }
  // The scaler leaves an unscaled amount exactly as typed, so scale from twice the
  // amount by one half: the result is always rounded for the kitchen.
  const scaled = scaleIngredient(
    { quantity: usage.perServing * servings * 2, unit, scalingRule: 'linear' },
    0.5,
    unit !== null && IMPERIAL_UNITS.has(unit) ? 'imperial' : 'metric',
  );
  if (scaled.quantity === null || scaled.quantity <= 0) return null;
  // Rounding steps like 0.05 kg leave float noise (1.2000000000000002); it would be saved.
  return { quantity: Math.round(scaled.quantity * 1000) / 1000, unit: scaled.unit };
}

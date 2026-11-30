// Unit system (F11): pure functions, no UI.

export type Dimension = 'mass' | 'volume' | 'count' | 'approximate' | 'none';

/** Grams per mass unit, millilitres per volume unit. Cup = US cup (recipes with cups are American). */
const MASS_G: Partial<Record<string, number>> = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
const VOLUME_ML: Partial<Record<string, number>> = {
  ml: 1,
  cl: 10,
  dl: 100,
  l: 1000,
  tsp: 5,
  tbsp: 15,
  cup: 236.5882365,
  fl_oz: 29.5735295625,
};
const COUNT = new Set(['pc', 'clove', 'slice', 'bunch', 'sprig', 'leaf', 'can', 'pack']);
const APPROXIMATE = new Set(['pinch', 'dash']);

/** Units that belong to one system; everything else (spoons, pieces) is universal. */
export const METRIC_UNITS = new Set(['g', 'kg', 'ml', 'cl', 'dl', 'l']);
export const IMPERIAL_UNITS = new Set(['oz', 'lb', 'fl_oz', 'cup']);
export const SPOON_UNITS = new Set(['tsp', 'tbsp']);

export type UnitSystem = 'metric' | 'imperial';

export function dimensionOf(unit: string | null): Dimension {
  if (unit === null || unit === 'to_taste') return 'none';
  if (unit in MASS_G) return 'mass';
  if (unit in VOLUME_ML) return 'volume';
  if (COUNT.has(unit)) return 'count';
  if (APPROXIMATE.has(unit)) return 'approximate';
  return 'none';
}

/** Amount in the base unit of its dimension (g or ml); null for other dimensions. */
export function toBase(quantity: number, unit: string): number | null {
  const factor = MASS_G[unit] ?? VOLUME_ML[unit];
  return factor === undefined ? null : quantity * factor;
}

export function fromBase(base: number, unit: string): number | null {
  const factor = MASS_G[unit] ?? VOLUME_ML[unit];
  return factor === undefined ? null : base / factor;
}

/**
 * Converts between units. Mass and volume convert through the ingredient's
 * density (g per ml) when it is known; anything else returns null.
 */
export function convert(
  quantity: number,
  from: string,
  to: string,
  densityGPerMl?: number | null,
): number | null {
  if (from === to) return quantity;
  const a = dimensionOf(from);
  const b = dimensionOf(to);
  const base = toBase(quantity, from);
  if (base === null) return null;
  if (a === b) return fromBase(base, to);
  if (!densityGPerMl || densityGPerMl <= 0) return null;
  if (a === 'volume' && b === 'mass') return fromBase(base * densityGPerMl, to);
  if (a === 'mass' && b === 'volume') return fromBase(base / densityGPerMl, to);
  return null;
}

/** Grams of an amount, using density for volumes and the average piece weight for counts. */
export function toGrams(
  quantity: number,
  unit: string | null,
  ingredient: { densityGPerMl?: number | null; avgUnitWeightG?: number | null } = {},
): number | null {
  if (unit === null) return ingredient.avgUnitWeightG ? quantity * ingredient.avgUnitWeightG : null;
  const dimension = dimensionOf(unit);
  if (dimension === 'mass') return toBase(quantity, unit);
  if (dimension === 'volume') return convert(quantity, unit, 'g', ingredient.densityGPerMl);
  if (unit === 'pc' && ingredient.avgUnitWeightG) return quantity * ingredient.avgUnitWeightG;
  return null;
}

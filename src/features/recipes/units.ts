/**
 * Unit codes a recipe ingredient can use. Labels live in i18n (`recipes:units.<code>`).
 * Conversion between units arrives in Phase 2.
 */
export const UNIT_CODES = [
  'g',
  'kg',
  'ml',
  'cl',
  'dl',
  'l',
  'tsp',
  'tbsp',
  'cup',
  'pc',
  'pinch',
  'dash',
  'clove',
  'slice',
  'bunch',
  'sprig',
  'leaf',
  'can',
  'pack',
  'to_taste',
] as const;

export type UnitCode = (typeof UNIT_CODES)[number];

export function isUnitCode(value: unknown): value is UnitCode {
  return typeof value === 'string' && (UNIT_CODES as readonly string[]).includes(value);
}

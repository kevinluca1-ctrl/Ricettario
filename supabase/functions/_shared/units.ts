// GENERATED from src/features/recipes/units.ts by scripts/sync-functions.mjs. Do not edit here.
/**
 * Unit codes a recipe ingredient can use, metric and imperial. Recipes keep the
 * unit they were entered with; display converts to the system chosen in
 * Settings (src/features/scaling). Labels live in i18n (`recipes:units.<code>`,
 * `recipes:unitNames.<code>` for the picker).
 */
export const UNIT_GROUPS = {
  weight: ['g', 'kg', 'oz', 'lb'],
  volume: ['ml', 'cl', 'dl', 'l', 'fl_oz', 'cup'],
  spoons: ['tsp', 'tbsp'],
  pieces: ['pc', 'clove', 'slice', 'bunch', 'sprig', 'leaf', 'can', 'pack'],
  other: ['pinch', 'dash', 'to_taste'],
} as const;

export type UnitGroup = keyof typeof UNIT_GROUPS;

export const UNIT_CODES = [
  ...UNIT_GROUPS.weight,
  ...UNIT_GROUPS.volume,
  ...UNIT_GROUPS.spoons,
  ...UNIT_GROUPS.pieces,
  ...UNIT_GROUPS.other,
] as const;

export type UnitCode = (typeof UNIT_CODES)[number];

export function isUnitCode(value: unknown): value is UnitCode {
  return typeof value === 'string' && (UNIT_CODES as readonly string[]).includes(value);
}

// Groups of the shopping list, in the order a shop is walked (Phase 8, in-store mode).
// A group is derived from the ingredient's category; items the library does not know go to "other".
export const AISLES = [
  'produce',
  'dairy',
  'meatFish',
  'pantry',
  'spices',
  'drinks',
  'other',
] as const;
export type Aisle = (typeof AISLES)[number];

const BY_CATEGORY: Record<string, Aisle> = {
  vegetable: 'produce',
  fruit: 'produce',
  herb: 'produce',
  dairy: 'dairy',
  egg: 'dairy',
  meat: 'meatFish',
  cured_meat: 'meatFish',
  fish: 'meatFish',
  grain: 'pantry',
  pasta: 'pantry',
  legume: 'pantry',
  nut_seed: 'pantry',
  oil_fat: 'pantry',
  baking: 'pantry',
  condiment: 'pantry',
  spice: 'spices',
  beverage: 'drinks',
};

export function aisleOf(category: string | null): Aisle {
  return (category && BY_CATEGORY[category]) || 'other';
}

/** Items in walking order: open items by aisle, then the checked ones at the bottom. */
export function groupByAisle<T extends { category: string | null; checked: boolean }>(
  items: readonly T[],
): { aisle: Aisle | 'done'; items: T[] }[] {
  const groups: { aisle: Aisle | 'done'; items: T[] }[] = AISLES.map((aisle) => ({
    aisle,
    items: items.filter((item) => !item.checked && aisleOf(item.category) === aisle),
  }));
  groups.push({ aisle: 'done', items: items.filter((item) => item.checked) });
  return groups.filter((group) => group.items.length > 0);
}

export type Place = 'fridge' | 'freezer' | 'pantry' | 'spices';

/** Where a food usually lives when it comes home; the user can change it per item. */
export function defaultLocation(category: string | null): Place {
  switch (category) {
    case 'dairy':
    case 'egg':
    case 'meat':
    case 'cured_meat':
    case 'fish':
    case 'vegetable':
    case 'herb':
      return 'fridge';
    case 'spice':
      return 'spices';
    default:
      return 'pantry';
  }
}

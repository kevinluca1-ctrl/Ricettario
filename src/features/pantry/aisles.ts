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

export const isAisle = (value: string): value is Aisle =>
  (AISLES as readonly string[]).includes(value);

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

export type AisleFact = { storeId: string | null; ingredientId: string; aisle: string };

/**
 * Where a food stands in a shop: what the user noted for this shop, then for its general food
 * there, then what holds in any shop, then the usual place of its category.
 */
export function aisleFinder(
  facts: readonly AisleFact[],
  storeId: string | null,
  parentOf: (id: string) => string | undefined = () => undefined,
): (item: { ingredientId: string | null; category: string | null }) => Aisle {
  const known = new Map(facts.map((fact) => [`${fact.storeId ?? ''}:${fact.ingredientId}`, fact]));
  return ({ ingredientId, category }) => {
    if (ingredientId) {
      const parent = parentOf(ingredientId);
      for (const shop of storeId ? [storeId, ''] : ['']) {
        for (const id of parent ? [ingredientId, parent] : [ingredientId]) {
          const aisle = known.get(`${shop}:${id}`)?.aisle;
          if (aisle && isAisle(aisle)) return aisle;
        }
      }
    }
    return aisleOf(category);
  };
}

/** Items in walking order: open items by aisle, then the checked ones at the bottom. */
export function groupByAisle<T extends { category: string | null; checked: boolean }>(
  items: readonly T[],
  find: (item: T) => Aisle = (item) => aisleOf(item.category),
): { aisle: Aisle | 'done'; items: T[] }[] {
  const groups: { aisle: Aisle | 'done'; items: T[] }[] = AISLES.map((aisle) => ({
    aisle,
    items: items.filter((item) => !item.checked && find(item) === aisle),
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

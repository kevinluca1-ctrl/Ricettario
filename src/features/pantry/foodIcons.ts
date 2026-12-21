// A small picture per kind of food, so a list can be scanned without reading.
const ICONS: Readonly<Record<string, string>> = {
  vegetable: 'carrot',
  fruit: 'food-apple-outline',
  herb: 'leaf',
  dairy: 'cheese',
  egg: 'egg-outline',
  meat: 'food-steak',
  cured_meat: 'food-steak',
  fish: 'fish',
  grain: 'barley',
  pasta: 'pasta',
  legume: 'seed-outline',
  nut_seed: 'peanut-outline',
  oil_fat: 'bottle-tonic-outline',
  baking: 'cupcake',
  condiment: 'soy-sauce',
  spice: 'shaker-outline',
  beverage: 'cup-outline',
};

export const HOUSEHOLD_ICON = 'spray-bottle';
export const UNKNOWN_FOOD_ICON = 'basket-outline';

export function foodIcon(category: string | null | undefined): string {
  return (category && ICONS[category]) || UNKNOWN_FOOD_ICON;
}

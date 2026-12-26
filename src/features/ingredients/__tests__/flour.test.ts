import type { IngredientRow } from '@/db/repositories/ingredients';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { indexIngredients, matchIngredientName } from '@/features/import/mapDraft';

import { createFoodResolver } from '../resolveFood';

const FOODS = INGREDIENT_SEED.map((row) => ({ ...row, isSeeded: true }));
const index = indexIngredients(FOODS);
const resolve = createFoodResolver(FOODS as unknown as IngredientRow[]);
const read = (name: string) => matchIngredientName(index, name);

// Asked for: "flour" is normal flour, without a question which one.
it.each([
  'Mehl',
  'mehl',
  'Weizenmehl',
  'Haushaltsmehl',
  'Weizenmehl Type 405',
  'gesiebtes Mehl',
  'Mehl zum Bestäuben',
  'Mehl für die Arbeitsfläche',
  'etwas Mehl',
  'flour',
  'Flour, sifted',
  'all-purpose flour',
  'wheat flour',
  'white flour',
  'plain flour',
  'flour for dusting',
  'farina',
  'farina bianca',
  'farina di frumento',
  'farina di grano tenero',
  'farina setacciata',
  'farina per la spianatoia',
  'farine de blé',
  'harina',
])('takes %s for plain flour', (name) => {
  expect(read(name)).toMatchObject({ ingredientId: 'flour_405', kind: 'exact' });
  expect(resolve(name)).toBe('flour_405');
});

// Another grain, another allergen: these must never pass as wheat flour.
it.each([
  'Reismehl',
  'Mandelmehl',
  'Kichererbsenmehl',
  'Buchweizenmehl',
  'glutenfreies Mehl',
  'Mehl Type 1050',
  'rice flour',
  'almond flour',
  'chickpea flour',
  'gluten-free flour',
  'self-raising flour',
  'farina di ceci',
  'farina di riso',
  'farina di castagne',
  'farina senza glutine',
  'farina manitoba',
])('does not take %s for plain flour', (name) => {
  expect(read(name).ingredientId).not.toBe('flour_405');
  expect(resolve(name)).not.toBe('flour_405');
});

it.each([
  ['Dinkelmehl', 'flour_spelt'],
  ['whole wheat flour', 'flour_wholewheat'],
  ['farina integrale', 'flour_wholewheat'],
  ['farina 00', 'flour_00'],
  ['farina tipo 00', 'flour_00'],
  ['Roggenmehl', 'flour_rye'],
  ['Weizenmehl Type 550', 'flour_550'],
  ['bread flour', 'flour_550'],
])('still knows %s', (name, id) => {
  expect(read(name).ingredientId).toBe(id);
});

it('keeps what was said about the flour', () => {
  expect(read('gesiebtes Mehl').modifiers).toEqual(['gesiebtes']);
  expect(matchIngredientName(index, 'gesiebtes Mehl', '', 'de').modifiers).toEqual(['gesiebt']);
});

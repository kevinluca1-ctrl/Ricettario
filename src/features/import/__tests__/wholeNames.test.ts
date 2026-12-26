import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { indexIngredients, matchIngredientName } from '../mapDraft';

const index = indexIngredients(INGREDIENT_SEED.map((row) => ({ ...row, isSeeded: true })));
const read = (name: string, language: 'de' | 'en' | 'it') =>
  matchIngredientName(index, name, '', language);

// "di", "cheese" or "dried" were left out before the list was asked, and the rest of the name is
// another food: yeast became beer, cider vinegar an apple, cream cheese cream.
it.each([
  ['Lievito di birra fresco', 'it', 'fresh_yeast'],
  ['Lievito di birra', 'it', 'fresh_yeast'],
  ['Farina di mandorle', 'it', 'ground_almonds'],
  ['Aceto di mele', 'it', 'apple_cider_vinegar'],
  ['Passata di pomodoro', 'it', 'tomato_passata'],
  ['Zucchero a velo', 'it', 'powdered_sugar'],
  ['Mozzarella di bufala', 'it', 'buffalo_mozzarella'],
  ['Brodo di pollo', 'it', 'chicken_stock'],
  ['Formaggio a pasta dura', 'it', 'hard_cheese'],
  ['Cream cheese', 'en', 'cream_cheese'],
  ['Dried figs', 'en', 'dried_figs'],
  ['Ground almonds', 'en', 'ground_almonds'],
  ['Curd cheese', 'en', 'quark'],
  ['Fior di Latte', 'de', 'fior_di_latte'],
] as const)('knows %s (%s) as the whole name it is', (name, language, id) => {
  expect(read(name, language)).toMatchObject({ ingredientId: id, kind: 'exact', modifiers: [] });
});

it.each([
  ['Farina di mandorle bio', 'it', 'ground_almonds', ['bio']],
  ['dried figs, chopped', 'en', 'dried_figs', ['chopped']],
  ['full-fat cream cheese', 'en', 'cream_cheese', ['full', 'fat']],
  ['Passata di pomodoro densa', 'it', 'tomato_passata', ['densa']],
] as const)('keeps what else was said in %s (%s)', (name, language, id, modifiers) => {
  const match = read(name, language);
  expect([match.ingredientId, match.modifiers]).toEqual([id, modifiers]);
});

// These words only say how much or in which state: the food stays the plain one.
it.each([
  ['foglie di basilico', 'it', 'basil'],
  ['spicchi di aglio', 'it', 'garlic'],
  ['fresh basil', 'en', 'basil'],
  ['large eggs', 'en', 'egg'],
  ['freshly ground black pepper', 'en', 'black_pepper'],
  ['frischer Basilikum', 'de', 'basil'],
  ['getrockneter Oregano', 'de', 'oregano'],
] as const)('still takes %s (%s) for the plain food', (name, language, id) => {
  expect(read(name, language).ingredientId).toBe(id);
});

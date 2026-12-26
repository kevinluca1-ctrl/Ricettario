/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { indexIngredients, matchIngredientName, matchTerm } from '@/features/import/mapDraft';

import { DISH_SEED } from '../seed/dishes';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { NUTRITION_SEED } from '../seed/nutrition';
import { TERM_SEED } from '../seed/terms';

const foods = new Map(INGREDIENT_SEED.map((row) => [row.id, row]));
const values = new Map(NUTRITION_SEED.map((row) => [row.ingredientId, row]));
const mapping = readFileSync(join(__dirname, '../seed/nutrition/mapping.csv'), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => {
    const [id = '', source = '', code = '', quality = ''] = line.split(',');
    return { id, source, code, quality };
  });

describe('dishes from the whole world', () => {
  it.each([
    ['african', 50],
    ['latin_american', 50],
    ['southeast_asian', 45],
    ['indian', 45],
    ['eastern_european', 45],
    ['middle_eastern', 35],
    ['caribbean', 30],
    ['persian', 30],
    ['korean', 25],
  ])('has %s dishes in good number', (cuisine, count) => {
    const own = DISH_SEED.filter((dish) => dish.cuisine === `cuisine.${cuisine}`);
    expect(own.length).toBeGreaterThanOrEqual(count);
    // Each one says where it is from, what is in it and how long it takes.
    const bare = own.filter(
      (dish) =>
        !dish.placeId || dish.keyIngredientIds.length < 2 || !dish.difficulty || !dish.course,
    );
    expect(bare.map((dish) => dish.id)).toEqual([]);
  });

  // A Georgian dish under "Eastern European", an Uzbek one under "Persian": the name says so,
  // and a recipe that only says "Persian" still finds it.
  it.each([
    ['indian', 'Indisch (mit Südasien)', ['Indisch', 'Indian', 'Indiana']],
    ['persian', 'Persisch (mit Zentralasien)', ['Persisch', 'Persian', 'Persiana']],
    ['eastern_european', 'Osteuropäisch (mit Kaukasus)', ['Osteuropäisch', 'Eastern European']],
  ])('says what else the %s cuisine covers', (slug, label, written) => {
    const terms = TERM_SEED.map((term) => ({ ...term, isHidden: false, isSeeded: true }));
    expect(terms.find((term) => term.id === `cuisine.${slug}`)?.names.de).toBe(label);
    for (const name of written) expect(matchTerm(terms, 'cuisine', name)).toBe(`cuisine.${slug}`);
  });

  it('has about 670 dishes and 750 ingredients', () => {
    expect(DISH_SEED.length).toBeGreaterThanOrEqual(665);
    expect(INGREDIENT_SEED.length).toBeGreaterThanOrEqual(750);
  });
});

describe('ingredients from the whole world', () => {
  it('have ids of their own', () => {
    expect(foods.size).toBe(INGREDIENT_SEED.length);
    expect([...foods.keys()].filter((id) => !/^[a-z][a-z0-9_]*$/.test(id))).toEqual([]);
  });

  // Two foods with one name: nothing could tell which one a recipe means.
  it.each(['de', 'en', 'it'] as const)('are found by every name they have (%s)', (language) => {
    const index = indexIngredients(INGREDIENT_SEED.map((row) => ({ ...row, isSeeded: true })));
    const lost = INGREDIENT_SEED.flatMap((row) =>
      [row.names[language], ...(row.synonyms[language] ?? [])]
        .filter((name) => matchIngredientName(index, name, '', language).ingredientId !== row.id)
        .map((name) => `${row.id}: ${name}`),
    );
    // The herb and the liqueur made of it do have one name in Italian: the app asks.
    expect(lost).toEqual(language === 'it' ? ['myrtle: Mirto', 'myrtle_liqueur: Mirto'] : []);
  });

  it('say about each food where its values come from, or that no table has it', () => {
    expect(mapping.map((row) => row.id).sort()).toEqual([...foods.keys()].sort());
    for (const { id, source, code, quality } of mapping) {
      if (quality === 'none') {
        expect([id, source, code, values.has(id)]).toEqual([id, '', '', false]);
      } else {
        expect([id, values.get(id)?.source]).toEqual([id, `${source.split(' ')[0]} ${code}`]);
      }
    }
  });

  it('have energy that fits their protein, fat and carbohydrate', () => {
    // Alcohol has energy of its own, and so has the acid of vinegar.
    const alcohol = INGREDIENT_SEED.filter(
      (row) => row.category === 'beverage' || row.id.endsWith('vinegar'),
    ).map(({ id }) => id);
    const odd = NUTRITION_SEED.filter(({ ingredientId, source, ...v }) => {
      if (!source.startsWith('USDA') || alcohol.includes(ingredientId)) return false;
      const sum = 4 * (v.proteinG ?? 0) + 4 * (v.carbsG ?? 0) + 9 * (v.fatG ?? 0);
      // The American table counts fibre nearly like sugar, the European ones by half or not.
      const most = sum + 4 * (v.fiberG ?? 0);
      const kcal = v.kcal ?? 0;
      return kcal < sum * 0.8 - 15 || kcal > most * 1.2 + 15;
    });
    expect(odd.map((row) => [row.ingredientId, row.kcal])).toEqual([]);
  });

  it('name the allergens people look for', () => {
    const allergens = (id: string) => [...(foods.get(id)?.allergens ?? ['missing'])].sort();
    expect(allergens('fish_sauce')).toEqual(['fish']);
    expect(allergens('tahini')).toEqual(['sesame']);
    expect(allergens('peanut_butter')).toEqual(['peanuts']);
    expect(allergens('cashews')).toEqual(['nuts']);
    expect(allergens('tempeh')).toEqual(['soy']);
    expect(allergens('dried_shrimp')).toEqual(['crustaceans']);
    expect(allergens('scallops')).toEqual(['molluscs']);
    expect(allergens('soba')).toEqual(['gluten']);
    expect(allergens('condensed_milk')).toEqual(['milk']);
    for (const id of ['cassava', 'plantain', 'rice_noodles', 'teff', 'coconut_milk', 'masa_harina'])
      expect([id, allergens(id)]).toEqual([id, []]);
    // Plants from far away are plants.
    for (const id of ['jackfruit', 'galangal', 'tamarind', 'coconut_milk'])
      expect([id, foods.get(id)?.dietFlags]).toEqual([id, []]);
  });
});

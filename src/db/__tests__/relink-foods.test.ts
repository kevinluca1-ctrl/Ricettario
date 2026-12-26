/** @jest-environment node */
import { eq, sql } from 'drizzle-orm';

import { createRecipe, getRecipe } from '../repositories/recipes';
import { recipeNutrition } from '../schema/tables';
import { runSeed } from '../seed';
import { relinkFoods } from '../seed/relinkFoods';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});

/** A line as an import before 1.0.1 saved it: one word of the name had become the note. */
function save(language: 'de' | 'en' | 'it', rawText: string, preparation: string, food: string) {
  return createRecipe(
    db,
    {
      title: 'X',
      servingsBase: 2,
      ingredients: [{ rawText, preparation, ingredientId: food, quantity: 100, unit: 'g' }],
    },
    { languageOriginal: language },
  );
}
const line = (id: string) => getRecipe(db, id)?.ingredients[0];

describe('a food the import had recognized by half of its name', () => {
  it.each([
    ['it', 'Mandorle', 'farina', 'almonds', 'ground_almonds'],
    ['it', 'Latte', 'cocco', 'milk', 'coconut_milk'],
    ['it', 'Birra', 'lievito', 'beer', 'fresh_yeast'],
    ['it', 'Mele', 'aceto', 'apple', 'apple_cider_vinegar'],
    ['it', 'Riso', 'aceto', 'rice_long', 'rice_vinegar'],
    ['en', 'Milk', 'coconut', 'milk', 'coconut_milk'],
    ['en', 'Butter', 'peanut', 'butter', 'peanut_butter'],
    ['en', 'Cream', 'sour', 'cream', 'sour_cream'],
    ['de', 'Linsen', 'rote', 'lentils', 'red_lentils'],
  ] as const)('%s: "%s, %s" is linked to the right one', (language, raw, note, was, now) => {
    const id = save(language, raw, note, was);
    relinkFoods(db);
    expect(line(id)).toMatchObject({
      ingredientId: now,
      rawText: raw,
      preparation: note,
      quantity: 100,
      unit: 'g',
    });
  });

  it.each([
    ['en', 'Basil', 'fresh', 'basil'],
    ['en', 'Onion', 'finely chopped', 'onion'],
    ['en', 'Butter', 'melted', 'butter'],
    ['de', 'Butter', 'weich', 'butter'],
    ['de', 'Ei', 'getrennt', 'egg'],
    ['it', 'Aglio', 'tritato', 'garlic'],
    ['it', 'Pomodori', 'a cubetti', 'tomato'],
    ['it', 'Latte', 'tiepido', 'milk'],
  ] as const)('%s: "%s, %s" stays as it is', (language, raw, note, food) => {
    const id = save(language, raw, note, food);
    relinkFoods(db);
    expect(line(id)?.ingredientId).toBe(food);
  });

  it('happens with the app update, brings the right nutrition and may run again', () => {
    const id = save('it', 'Latte', 'cocco', 'milk');
    const kcal = () =>
      db.select().from(recipeNutrition).where(eq(recipeNutrition.recipeId, id)).get()?.perRecipe
        .kcal ?? 0;
    const before = kcal();
    db.run(sql`UPDATE app_meta SET value = '16' WHERE key = 'seed_version'`);
    expect(runSeed(db)).toBe(true);
    expect(line(id)?.ingredientId).toBe('coconut_milk');
    expect(kcal()).toBeGreaterThan(before * 2);
    const after = line(id);
    relinkFoods(db);
    expect(line(id)).toEqual(after);
  });
});

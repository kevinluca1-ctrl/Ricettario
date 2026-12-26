/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { appMeta, ingredientNutrition, ingredients } from '../schema/tables';
import { ALLERGENS, DIET_FLAGS } from '../schema/types';
import { runSeed } from '../seed';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { NUTRITION_SEED } from '../seed/nutrition';
import { createTestDb } from '../testing/testDb';

const byId = new Map(INGREDIENT_SEED.map((row) => [row.id, row]));
const get = (id: string) => {
  const row = byId.get(id);
  if (!row) throw new Error(`unknown ingredient ${id}`);
  return row;
};

describe('ingredient properties', () => {
  it('only uses known diet flags and allergens', () => {
    for (const row of INGREDIENT_SEED) {
      for (const flag of row.dietFlags) expect(DIET_FLAGS).toContain(flag);
      for (const allergen of row.allergens) expect(ALLERGENS).toContain(allergen);
    }
  });

  it('flags animal products', () => {
    expect(get('guanciale').dietFlags).toEqual(expect.arrayContaining(['animal_origin', 'meat']));
    expect(get('egg_yolk').dietFlags).toEqual(expect.arrayContaining(['animal_origin', 'egg']));
    expect(get('honey').dietFlags).toEqual(expect.arrayContaining(['animal_origin', 'honey']));
    expect(get('gelatin').dietFlags).toContain('meat');
    expect(get('worcestershire').dietFlags).toContain('fish');
    expect(get('anchovy').dietFlags).toContain('fish');
    expect(get('tomato').dietFlags).toEqual([]);
    expect(get('olive_oil').dietFlags).toEqual([]);
  });

  it('knows that aged hard cheeses are practically lactose-free', () => {
    expect(get('parmigiano').dietFlags).not.toContain('lactose');
    expect(get('pecorino_romano').dietFlags).toContain('dairy');
    expect(get('mozzarella').dietFlags).toContain('lactose');
    expect(get('milk').dietFlags).toContain('lactose');
  });

  it('marks gluten in wheat products and not in rice or maize', () => {
    for (const id of [
      'spaghetti',
      'flour_00',
      'semolina',
      'couscous',
      'beer',
      'soy_sauce',
      'tagliatelle',
    ]) {
      expect(get(id).allergens).toContain('gluten');
    }
    for (const id of ['rice_arborio', 'cornmeal', 'quinoa', 'potato_starch']) {
      expect(get(id).allergens).not.toContain('gluten');
    }
    expect(get('tagliatelle').allergens).toEqual(expect.arrayContaining(['gluten', 'eggs']));
  });

  it('flags the EU allergens', () => {
    expect(get('shrimp').allergens).toEqual(['crustaceans']);
    expect(get('mussels').allergens).toEqual(['molluscs']);
    expect(get('walnuts').allergens).toEqual(['nuts']);
    expect(get('pine_nuts').allergens).toEqual([]);
    expect(get('peanuts').allergens).toEqual(['peanuts']);
    expect(get('celeriac').allergens).toEqual(['celery']);
    expect(get('tofu').allergens).toEqual(['soy']);
    expect(get('white_wine').allergens).toEqual(['sulphites']);
    expect(get('pesto_genovese').allergens).toContain('milk');
  });

  it('has densities for spoon ingredients and weights for pieces', () => {
    for (const id of ['flour_00', 'sugar', 'salt', 'olive_oil', 'milk', 'honey', 'butter']) {
      expect(get(id).densityGPerMl).toBeGreaterThan(0);
    }
    expect(get('egg').avgUnitWeightG).toBe(50);
    expect(get('garlic').avgUnitWeightG).toBe(5);
    expect(get('lemon').avgUnitWeightG).toBe(120);
  });
});

describe('nutrition seed', () => {
  it('covers almost every ingredient and points only to known ones', () => {
    expect(NUTRITION_SEED.length).toBeGreaterThanOrEqual(325);
    for (const row of NUTRITION_SEED) {
      expect(byId.has(row.ingredientId)).toBe(true);
      expect(row.kcal).not.toBeNull();
      expect(row.source).toMatch(/^(BLS|CIQUAL|USDA) /);
    }
  });

  it('is loaded and keeps values the user changed', async () => {
    const db = await createTestDb();
    runSeed(db);
    expect(db.select().from(ingredientNutrition).all()).toHaveLength(NUTRITION_SEED.length);
    const egg = db.select().from(ingredients).where(eq(ingredients.id, 'egg')).get();
    expect(egg).toMatchObject({ avgUnitWeightG: 50, allergens: ['eggs'] });

    db.update(ingredientNutrition)
      .set({ kcal: 999, isUserOverride: true })
      .where(eq(ingredientNutrition.ingredientId, 'egg'))
      .run();
    db.update(ingredientNutrition)
      .set({ kcal: 1 })
      .where(eq(ingredientNutrition.ingredientId, 'tomato'))
      .run();
    // Force the seed to run again, as after an app update.
    db.delete(appMeta).run();
    runSeed(db);

    const kcal = (id: string) =>
      db.select().from(ingredientNutrition).where(eq(ingredientNutrition.ingredientId, id)).get()
        ?.kcal;
    expect(kcal('egg')).toBe(999);
    expect(kcal('tomato')).toBe(22);
  });
});

/** @jest-environment node */
import { createRecipe } from '../repositories/recipes';
import {
  listIngredients,
  listIngredientUsage,
  localizedName,
  matchIngredients,
  normalizeForSearch,
} from '../repositories/ingredients';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';

describe('ingredient matching', () => {
  let all: ReturnType<typeof listIngredients>;

  beforeAll(async () => {
    const db = await createTestDb();
    runSeed(db);
    all = listIngredients(db);
  });

  it('normalizes accents and case', () => {
    expect(normalizeForSearch('  Crème Fraîche ')).toBe('creme fraiche');
  });

  it('ranks names in the UI language first', () => {
    const [first] = matchIngredients(all, 'pomod', 'it');
    expect(first?.id).toBe('tomato');
  });

  it('finds names in other languages and ignores accents', () => {
    expect(matchIngredients(all, 'kase', 'de').map((row) => row.id)).toEqual(
      expect.arrayContaining(['bergkaese', 'cream_cheese']),
    );
    expect(matchIngredients(all, 'tomato', 'de')[0]?.id).toBe('tomato');
  });

  it('prefers prefix matches and respects the limit', () => {
    const results = matchIngredients(all, 'zwiebel', 'de', 3);
    expect(results).toHaveLength(3);
    expect(results[0]?.id).toBe('onion');
  });

  it('needs at least two characters', () => {
    expect(matchIngredients(all, 't', 'en')).toEqual([]);
  });

  it('falls back to English for a missing translation', () => {
    expect(localizedName({ en: 'egg' }, 'it')).toBe('egg');
  });
});

describe('ingredient usage', () => {
  it('lists the lines of one ingredient with the servings of their recipe', async () => {
    const db = await createTestDb();
    runSeed(db);
    createRecipe(db, {
      title: 'Sugo',
      servingsBase: 4,
      ingredients: [
        { rawText: 'Zwiebel', ingredientId: 'onion', quantity: 1, preparation: 'fein gehackt' },
        { rawText: 'Tomaten', ingredientId: 'tomato', quantity: 800, unit: 'g' },
      ],
    });
    createRecipe(db, {
      title: 'Soffritto',
      servingsBase: 2,
      ingredients: [{ rawText: 'Zwiebel', ingredientId: 'onion', quantity: 2, unit: 'pc' }],
    });
    createRecipe(db, {
      title: 'Free text',
      ingredients: [{ rawText: 'Zwiebel', quantity: 3 }],
    });

    const onion = listIngredientUsage(db, 'onion');
    expect(onion).toHaveLength(2);
    expect(onion).toEqual(
      expect.arrayContaining([
        { quantity: 1, unit: null, preparation: 'fein gehackt', servings: 4 },
        { quantity: 2, unit: 'pc', preparation: null, servings: 2 },
      ]),
    );
    expect(listIngredientUsage(db, 'garlic')).toEqual([]);
  });
});

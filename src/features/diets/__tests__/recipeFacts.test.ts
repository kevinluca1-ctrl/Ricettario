/** @jest-environment node */
import { listAllNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import {
  EMPTY_FACT_FILTER,
  hasFactFilter,
  matchesFactFilter,
  recipeFacts,
  type FactFilter,
} from '../recipeFacts';

async function archive() {
  const db = await createTestDb();
  runSeed(db);
  const carbonara = createRecipe(db, {
    title: 'Carbonara',
    ingredients: [
      { rawText: 'Spaghetti', ingredientId: 'spaghetti', quantity: 400, unit: 'g' },
      { rawText: 'Guanciale', ingredientId: 'guanciale', quantity: 150, unit: 'g' },
      { rawText: 'Eigelb', ingredientId: 'egg_yolk', quantity: 4, unit: 'pc' },
    ],
  });
  const steak = createRecipe(db, {
    title: 'Steak',
    servingsBase: 2,
    ingredients: [
      { rawText: 'Steak', ingredientId: 'beef_steak', quantity: 500, unit: 'g' },
      { rawText: 'Butter', ingredientId: 'butter', quantity: 20, unit: 'g' },
    ],
  });
  const salad = createRecipe(db, {
    title: 'Insalata',
    ingredients: [
      { rawText: 'Tomaten', ingredientId: 'tomato', quantity: 600, unit: 'g' },
      { rawText: 'Olivenöl', ingredientId: 'olive_oil', quantity: 3, unit: 'tbsp' },
    ],
  });
  const mystery = createRecipe(db, {
    title: 'Mystery',
    ingredients: [{ rawText: 'Something', quantity: 1, unit: 'pc' }],
  });
  const rules = listDietDefinitions(db);
  const facts = new Map(
    [...listAllNutritionInputs(db)].map(([id, { servings, inputs }]) => [
      id,
      recipeFacts(inputs, servings, rules),
    ]),
  );
  const pick = (filter: FactFilter) =>
    [...facts]
      .filter(([, f]) => matchesFactFilter(f, filter))
      .map(([id]) => id)
      .sort();
  return { carbonara, steak, salad, mystery, pick };
}

describe('filtering the archive by facts', () => {
  it('passes everything without a filter', async () => {
    const { pick, carbonara, steak, salad, mystery } = await archive();
    expect(hasFactFilter(EMPTY_FACT_FILTER)).toBe(false);
    expect(pick(EMPTY_FACT_FILTER)).toEqual([carbonara, steak, salad, mystery].sort());
  });

  it('filters by diet and leaves out unknown recipes', async () => {
    const { pick, salad, steak } = await archive();
    expect(pick({ dietIds: ['vegan'], ranges: {} })).toEqual([salad]);
    expect(pick({ dietIds: ['keto'], ranges: {} }).sort()).toEqual([salad, steak].sort());
    expect(pick({ dietIds: ['keto', 'vegan'], ranges: {} })).toEqual([salad]);
  });

  it('filters by per-portion ranges, as in the plan (carbs < 20 g, protein > 30 g)', async () => {
    const { pick, steak } = await archive();
    const filter: FactFilter = {
      dietIds: [],
      ranges: { carbsG: { max: 20 }, proteinG: { min: 30 } },
    };
    expect(hasFactFilter(filter)).toBe(true);
    expect(pick(filter)).toEqual([steak]);
  });

  it('never lets a recipe without data pass a range', async () => {
    const { pick, mystery } = await archive();
    expect(pick({ dietIds: [], ranges: { kcal: { max: 100000 } } })).not.toContain(mystery);
  });
});

/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { matchesFactFilter, recipeFacts, type FactFilter } from '@/features/diets/recipeFacts';
import { restoreSnapshot, snapshot } from '../backup/backup';
import { ensureRecipeFacts } from '../repositories/derived';
import { listAllNutritionInputs, listDietDefinitions } from '../repositories/nutrition';
import {
  createRecipe,
  deleteRecipe,
  listRecipes,
  pickRandomRecipeId,
  toRecipeInput,
  getRecipe,
  updateRecipe,
} from '../repositories/recipes';
import { appMeta, recipeDiets, recipeNutrition } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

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
  return { db, carbonara, steak, salad, mystery };
}

/** The reference: the engines run in memory, as the list screen did before. */
function pickInMemory(db: AppDb, filter: FactFilter): string[] {
  const rules = listDietDefinitions(db);
  return [...listAllNutritionInputs(db)]
    .filter(([, { servings, inputs }]) =>
      matchesFactFilter(recipeFacts(inputs, servings, rules), filter),
    )
    .map(([id]) => id)
    .sort();
}

function pickWithSql(db: AppDb, filter: FactFilter): string[] {
  return listRecipes(db, filter)
    .map((recipe) => recipe.id)
    .sort();
}

const FILTERS: FactFilter[] = [
  { dietIds: [], ranges: {} },
  { dietIds: ['vegan'], ranges: {} },
  { dietIds: ['keto'], ranges: {} },
  { dietIds: ['keto', 'vegan'], ranges: {} },
  { dietIds: ['vegetarian'], ranges: {} },
  { dietIds: [], ranges: { carbsG: { max: 20 }, proteinG: { min: 30 } } },
  { dietIds: [], ranges: { kcal: { max: 100000 } } },
  { dietIds: [], ranges: { kcal: { min: 300, max: 900 } } },
  { dietIds: ['high_protein'], ranges: { fatG: { max: 60 } } },
];

describe('stored recipe facts', () => {
  it('match what the engines compute live', async () => {
    const { db } = await archive();
    const rules = listDietDefinitions(db);
    for (const [id, { servings, inputs }] of listAllNutritionInputs(db)) {
      const live = recipeFacts(inputs, servings, rules);
      const stored = db
        .select()
        .from(recipeNutrition)
        .where(eq(recipeNutrition.recipeId, id))
        .get();
      expect(stored?.perPortion).toEqual(live.perPortion);
      expect(stored?.completeness).toBe(live.completeness);
      const diets = db.select().from(recipeDiets).where(eq(recipeDiets.recipeId, id)).all();
      expect(Object.fromEntries(diets.map((d) => [d.dietId, d.status]))).toEqual(live.diets);
    }
  });

  it.each(FILTERS)('filter in SQL gives the same recipes as in memory: %j', async (filter) => {
    const { db } = await archive();
    expect(pickWithSql(db, filter)).toEqual(pickInMemory(db, filter));
  });

  it('keeps the plan examples: vegan salad, carbonara not vegetarian, no data never in a range', async () => {
    const { db, salad, carbonara, mystery } = await archive();
    expect(pickWithSql(db, { dietIds: ['vegan'], ranges: {} })).toEqual([salad]);
    expect(pickWithSql(db, { dietIds: ['vegetarian'], ranges: {} })).not.toContain(carbonara);
    expect(pickWithSql(db, { dietIds: [], ranges: { kcal: { max: 100000 } } })).not.toContain(
      mystery,
    );
  });

  it('refresh when a recipe is edited', async () => {
    const { db, salad } = await archive();
    const detail = getRecipe(db, salad);
    if (!detail) throw new Error('missing');
    const input = toRecipeInput(detail);
    updateRecipe(db, salad, {
      ...input,
      ingredients: [
        ...input.ingredients,
        { rawText: 'Guanciale', ingredientId: 'guanciale', quantity: 50, unit: 'g' },
      ],
    });
    expect(pickWithSql(db, { dietIds: ['vegan'], ranges: {} })).toEqual([]);
    expect(pickWithSql(db, { dietIds: ['vegan'], ranges: {} })).toEqual(
      pickInMemory(db, { dietIds: ['vegan'], ranges: {} }),
    );
  });

  it('disappear with their recipe', async () => {
    const { db, steak } = await archive();
    deleteRecipe(db, steak);
    expect(
      db.select().from(recipeNutrition).where(eq(recipeNutrition.recipeId, steak)).all(),
    ).toEqual([]);
    expect(db.select().from(recipeDiets).where(eq(recipeDiets.recipeId, steak)).all()).toEqual([]);
  });

  it('are backfilled once for archives from before they existed', async () => {
    const { db } = await archive();
    db.delete(recipeNutrition).run();
    db.delete(recipeDiets).run();
    db.delete(appMeta).where(eq(appMeta.key, 'derived_version')).run();
    expect(pickWithSql(db, { dietIds: ['vegan'], ranges: {} })).toEqual([]);
    expect(ensureRecipeFacts(db)).toBe(true);
    expect(ensureRecipeFacts(db)).toBe(false);
    for (const filter of FILTERS) expect(pickWithSql(db, filter)).toEqual(pickInMemory(db, filter));
  });

  it('keep diet rows the user overrode', async () => {
    const { db, carbonara } = await archive();
    db.update(recipeDiets)
      .set({ status: 'compliant', userOverride: true })
      .where(eq(recipeDiets.recipeId, carbonara))
      .run();
    const detail = getRecipe(db, carbonara);
    if (!detail) throw new Error('missing');
    updateRecipe(db, carbonara, toRecipeInput(detail));
    expect(pickWithSql(db, { dietIds: ['vegan'], ranges: {} })).toContain(carbonara);
  });

  it('are left out of backups and rebuilt on restore', async () => {
    const { db } = await archive();
    const data = snapshot(db);
    expect(data.tables.recipe_nutrition).toBeUndefined();
    expect(data.tables.recipe_diets).toBeUndefined();
    const target = await createTestDb();
    runSeed(target);
    restoreSnapshot(target, {
      tables: { ...data.tables, recipe_nutrition: [{ bogus: true }], recipe_diets: [] },
    });
    for (const filter of FILTERS) {
      expect(pickWithSql(target, filter)).toEqual(pickInMemory(target, filter));
    }
    expect(pickWithSql(target, { dietIds: ['vegan'], ranges: {} })).toHaveLength(1);
  });

  it('let the random pick respect diet and nutrition filters', async () => {
    const { db, salad } = await archive();
    expect(pickRandomRecipeId(db, { dietIds: ['vegan'], ranges: {} })).toBe(salad);
  });
});

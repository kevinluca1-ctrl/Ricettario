/**
 * @jest-environment node
 *
 * Timings for a realistic archive and the budgets of docs/ENGINEERING.md section 5.
 * Not part of `npm test` (timings vary); run with `npm run bench`, CI runs it too.
 * Node with sql.js is slower than a phone with native SQLite for queries, but faster
 * for JS: use the numbers for relative cost. Budgets are set for a Mac; slower
 * machines scale them with BENCH_BUDGET_FACTOR (CI uses 2).
 */
import { listIngredients } from '../repositories/ingredients';
import { listPlaces, listThemes } from '../repositories/atlas';
import { listAllNutritionInputs, listDietDefinitions } from '../repositories/nutrition';
import { rebuildAllRecipeFacts } from '../repositories/derived';
import {
  countRecipes,
  createRecipe,
  getRecipe,
  listRecipeFacets,
  listRecipes,
  toRecipeInput,
  updateRecipe,
} from '../repositories/recipes';
import { listTerms } from '../repositories/terms';
import { runSeed } from '../seed';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { createTestDb } from '../testing/testDb';
import { recipeFacts } from '@/features/diets/recipeFacts';

const RECIPES = 300;
const LINES = 12;

/** Budgets in ms (docs/ENGINEERING.md section 5). */
const BUDGET = { listQuery: 3, detail: 3, save: 10 } as const;
const FACTOR = Number(process.env.BENCH_BUDGET_FACTOR ?? 1) || 1;

/**
 * Median of five batch averages after one warm-up call: timer resolution here is about
 * 1 ms, so single calls are too coarse, and the median drops one slow batch.
 */
function time(label: string, fn: () => unknown, runs = 20): number {
  fn();
  const batches: number[] = [];
  for (let b = 0; b < 5; b += 1) {
    const start = performance.now();
    for (let i = 0; i < runs; i += 1) fn();
    batches.push((performance.now() - start) / runs);
  }
  batches.sort((a, b) => a - b);
  const ms = batches[2] ?? 0;
  process.stdout.write(`${`${label.padEnd(46)} ${ms.toFixed(2).padStart(8)} ms`}\n`);
  return ms;
}

it('measures what one write makes the app recompute', async () => {
  const db = await createTestDb();
  runSeed(db);
  const ids: string[] = [];
  for (let r = 0; r < RECIPES; r += 1) {
    ids.push(
      createRecipe(db, {
        title: `Recipe ${r}`,
        cuisine: 'cuisine.italian',
        tags: ['tag.quick', 'tag.classic'],
        ingredients: Array.from({ length: LINES }, (_, i) => {
          const ing = INGREDIENT_SEED[(r * 7 + i * 13) % INGREDIENT_SEED.length]!;
          return { rawText: ing.names.en, ingredientId: ing.id, quantity: 100, unit: 'g' };
        }),
        steps: [{ text: 'Cook.' }, { text: 'Serve.' }],
        origins: [{ placeId: 'it.sardegna.gallura' }],
      }),
    );
  }

  const rules = listDietDefinitions(db);
  const results = {
    listRecipes: time('listRecipes (no filter)', () => listRecipes(db)),
    listRecipesSearch: time('listRecipes (search + place filter)', () =>
      listRecipes(db, { search: 'reci', placeId: 'it' }),
    ),
    listSearch: time('listRecipes (search only)', () => listRecipes(db, { search: 'reci' })),
    listPlace: time('listRecipes (place filter only)', () => listRecipes(db, { placeId: 'it' })),
    facets: time('listRecipeFacets', () => listRecipeFacets(db)),
    count: time('countRecipes', () => countRecipes(db)),
    terms: time('listTerms (all)', () => listTerms(db)),
    places: time('listPlaces', () => listPlaces(db)),
    themes: time('listThemes', () => listThemes(db)),
    ingredients: time('listIngredients', () => listIngredients(db)),
    diets: time('listDietDefinitions', () => listDietDefinitions(db)),
    allInputs: time('listAllNutritionInputs', () => listAllNutritionInputs(db), 5),
    facts: time(
      'recipeFacts for every recipe (diet filter)',
      () => {
        for (const { inputs, servings } of listAllNutritionInputs(db).values()) {
          recipeFacts(inputs, servings, rules);
        }
      },
      5,
    ),
    listDietFilter: time('listRecipes (diet + range filter, SQL)', () =>
      listRecipes(db, { dietIds: ['vegetarian'], ranges: { kcal: { max: 900 } } }),
    ),
    detail: time('getRecipe (one recipe)', () => getRecipe(db, ids[0]!)),
    save: time(
      'updateRecipe incl. stored facts',
      () => updateRecipe(db, ids[0]!, toRecipeInput(getRecipe(db, ids[0]!)!)),
      10,
    ),
    rebuild: time('rebuild all facts (backfill, restore)', () => rebuildAllRecipeFacts(db), 3),
  };
  // Since 2.5.2 and 2.5.3: a recipe write re-runs only the list's own queries (list,
  // facets, count); reference data is cached and nutrition is filtered in SQL.
  const perRecipeWrite = results.listRecipes + results.facets + results.count;
  console.log(
    `${'list re-run after a recipe write'.padEnd(46)} ${perRecipeWrite.toFixed(2).padStart(8)} ms`,
  );

  // "Work on the list screen after an unrelated write: 0 ms" is checked by
  // src/__tests__/db-query-invalidation.test.tsx, not timed here.
  const checks: [label: string, ms: number, budget: number][] = [
    ['listRecipes (no filter)', results.listRecipes, BUDGET.listQuery],
    ['listRecipes (search + place filter)', results.listRecipesSearch, BUDGET.listQuery],
    ['listRecipes (search only)', results.listSearch, BUDGET.listQuery],
    ['listRecipes (place filter only)', results.listPlace, BUDGET.listQuery],
    ['listRecipes (diet + range filter)', results.listDietFilter, BUDGET.listQuery],
    ['getRecipe', results.detail, BUDGET.detail],
    ['updateRecipe incl. stored facts', results.save, BUDGET.save],
  ];
  const over = checks
    .filter(([, ms, budget]) => ms > budget * FACTOR)
    .map(
      ([label, ms, budget]) => `${label}: ${ms.toFixed(2)} ms > ${(budget * FACTOR).toFixed(1)} ms`,
    );
  expect(over).toEqual([]);
}, 120_000);

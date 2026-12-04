/**
 * @jest-environment node
 *
 * Rough timings for a realistic archive. Not part of `npm test` (timings vary);
 * run with `npm run bench`. Node with sql.js is slower than a phone with native
 * SQLite for queries, but faster for JS: use the numbers for relative cost.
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

function time(label: string, fn: () => unknown, runs = 20): number {
  fn();
  const start = performance.now();
  for (let i = 0; i < runs; i += 1) fn();
  const ms = (performance.now() - start) / runs;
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
});

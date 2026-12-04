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
import {
  countRecipes,
  createRecipe,
  getRecipe,
  listRecipeFacets,
  listRecipes,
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
    detail: time('getRecipe (one recipe)', () => getRecipe(db, ids[0]!)),
  };
  const perWrite =
    results.listRecipes +
    results.facets +
    results.count +
    results.terms +
    results.places +
    results.themes +
    results.ingredients +
    results.diets +
    results.allInputs;
  console.log(
    `${'re-run after ANY write (list tab mounted)'.padEnd(46)} ${perWrite.toFixed(2).padStart(8)} ms`,
  );
});

/**
 * @jest-environment node
 *
 * The same work as archive.bench.ts with an archive nobody will reach soon: 3,000 recipes, 600 things
 * at home and 3,000 prices. It looks for work that grows faster than the archive, not for exact times.
 */
import {
  createBackupZip,
  openBackupZip,
  photoFilesToBackup,
  restoreSnapshot,
  snapshot,
} from '../backup/backup';
import { listRecipeAllergens, listRecipeTraits } from '../repositories/discover';
import { allRecipeNeedLines, listShoppingNow, listStock } from '../repositories/pantry';
import { priceStatsByIngredient } from '../repositories/prices';
import { countRecipes, getRecipe, listRecipeFacets, listRecipes } from '../repositories/recipes';
import { listRecipeTexts } from '../repositories/search';
import { listTrash, moveToTrash, restoreFromTrash } from '../repositories/trash';
import { runSeed } from '../seed';
import { fillBigArchive } from '../testing/bigArchive';
import { createTestDb } from '../testing/testDb';
import { buildRecipeDoc, rankRecipes } from '@/features/search/recipeSearch';

const SIZE = { recipes: 3000, stock: 600, shopping: 300, prices: 3000 };
const FACTOR = Number(process.env.BENCH_BUDGET_FACTOR ?? 1) || 1;

const over: string[] = [];
async function measure<T>(label: string, budget: number, work: () => T | Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await work();
  const ms = performance.now() - start;
  process.stdout.write(`${label.padEnd(46)} ${ms.toFixed(0).padStart(7)} ms\n`);
  if (ms > budget * FACTOR * 2) over.push(`${label}: ${ms.toFixed(0)} ms, budget ${budget} ms`);
  return result;
}

it('stays usable with a very large archive', async () => {
  const db = await createTestDb();
  runSeed(db);
  const ids = await measure('fill the archive', 60_000, () => fillBigArchive(db, SIZE));
  const named = { language: 'de', first: 'translated' } as const;
  listRecipes(db, {}, named);

  const rows = await measure('list with both names', 60, () => listRecipes(db, {}, named));
  expect(rows).toHaveLength(3300);
  await measure('list with diet and range', 60, () =>
    listRecipes(db, { dietIds: ['vegetarian'], ranges: { kcal: { max: 900 } } }),
  );
  await measure('facets and count', 40, () => [listRecipeFacets(db), countRecipes(db)]);
  const texts = await measure('texts for the search', 120, () => listRecipeTexts(db));
  const docs = await measure('prepare the search', 400, () => texts.map(buildRecipeDoc));
  await measure('search with a typing error', 200, () => rankRecipes(docs, 'zupa tomate nonna'));
  await measure('allergens', 100, () => listRecipeAllergens(db));
  await measure('traits for Discover', 150, () => listRecipeTraits(db));
  await measure('ingredients of every recipe', 250, () => allRecipeNeedLines(db));
  await measure('stock and shopping', 30, () => [listStock(db), listShoppingNow(db)]);
  await measure('price statistics', 60, () => priceStatsByIngredient(db));
  await measure('open one recipe', 15, () => getRecipe(db, ids[1500]!));

  await measure('move 500 recipes to the bin', 4000, () =>
    moveToTrash(db, 'recipe', ids.slice(0, 500)),
  );
  const bin = listTrash(db);
  await measure('take them all back', 6000, () =>
    restoreFromTrash(
      db,
      bin.map((one) => one.id),
    ),
  );
  expect(countRecipes(db).originals + countRecipes(db).variants).toBe(3300);

  const data = await measure('snapshot for a backup', 1500, () => snapshot(db));
  const images = new Map(photoFilesToBackup(db).map(({ name }) => [name, new Uint8Array(2000)]));
  const zip = await measure('write the backup', 8000, () =>
    createBackupZip(data, images, { appVersion: '1.0.0' }),
  );
  process.stdout.write(`backup without photos: ${(zip.length / 1e6).toFixed(1)} MB\n`);
  const opened = await measure('open the backup', 6000, () => openBackupZip(zip));
  const other = await createTestDb();
  runSeed(other);
  await measure('restore it into an empty app', 30_000, () => restoreSnapshot(other, opened.data));
  expect(countRecipes(other)).toEqual(countRecipes(db));
  expect(listRecipes(other, {}, named)).toHaveLength(3300);
  expect(over).toEqual([]);
}, 300_000);

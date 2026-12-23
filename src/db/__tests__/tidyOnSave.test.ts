/** @jest-environment node */
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import { createRecipe, getRecipe } from '../repositories/recipes';
import { listTranslations, saveTranslation } from '../repositories/translations';
import * as schema from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import { missingTexts, translateDetail } from '@/features/translation/recipeTexts';

it('takes extra spaces out of every text of a recipe when it is saved', async () => {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, {
    title: 'Tiramisu  della tradizione ',
    notes: 'First.  \n Second. ',
    ingredients: [
      {
        rawText: 'ladyfingers  (large) ',
        groupLabel: 'For  the base ',
        alternatives: [{ ingredientId: null, rawText: 'sponge  cake ' }],
      },
    ],
    steps: [{ text: 'Whip the eggs.  Fold in,  slowly. ' }],
  });
  const detail = getRecipe(db, id);
  expect(detail?.recipe.title).toBe('Tiramisu della tradizione');
  expect(detail?.recipe.notes).toBe('First.\nSecond.');
  expect(detail?.ingredients[0]).toMatchObject({
    rawText: 'ladyfingers (large)',
    groupLabel: 'For the base',
    alternatives: [{ ingredientId: null, rawText: 'sponge cake' }],
  });
  expect(detail?.steps[0]?.text).toBe('Whip the eggs. Fold in, slowly.');
});

it('still finds the translation of a text that was saved with extra spaces', async () => {
  const db = await createTestDb();
  const id = createRecipe(db, { title: 'Torte', steps: [{ text: 'Lange backen.' }] });
  const detail = getRecipe(db, id);
  if (!detail) throw new Error('no recipe');
  const texts = { Torte: 'Cake', 'Lange  backen. ': 'Bake long.' };
  expect(missingTexts(detail, texts)).toEqual([]);
  expect(translateDetail(detail, texts).steps[0]?.text).toBe('Bake long.');
  saveTranslation(db, id, 'en', { texts, fromAi: false });
  expect(listTranslations(db, id)[0]?.texts).toEqual({
    Torte: 'Cake',
    'Lange backen.': 'Bake long.',
  });
});

it('knows for every text column named like a text whether it is tidied', () => {
  const plain = Object.values(schema)
    .flatMap((table) => {
      const { name, columns } = getTableConfig(table as SQLiteTable);
      return columns.map((column) => ({ column, path: `${name}.${column.name}` }));
    })
    .filter(
      ({ column }) =>
        /name$|^names$|note|title|label|summary|^text$|description|about|preparation/.test(
          column.name,
        ) && column.columnType !== 'SQLiteCustomColumn',
    )
    .map(({ path }) => path);
  // Written by the app itself, not by a person.
  expect(plain).toMatchSnapshot();
});

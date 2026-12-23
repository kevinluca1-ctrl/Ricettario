/** @jest-environment node */
import { buildRecipeDoc, rankRecipes } from '@/features/search/recipeSearch';

import { listUntitled, saveAiNames } from '../repositories/ownFoods';
import { createRecipe, listRecipes, updateRecipe } from '../repositories/recipes';
import { listRecipeTexts } from '../repositories/search';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';

async function withSoup() {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, { title: 'Omas Suppe' }, { languageOriginal: 'de' });
  return { db, id };
}
const find = (db: Awaited<ReturnType<typeof createTestDb>>, query: string) =>
  rankRecipes(listRecipeTexts(db).map(buildRecipeDoc), query);

describe('names of a recipe in other languages', () => {
  it('finds the same recipe by either name, whichever is shown first', async () => {
    const { db, id } = await withSoup();
    const [item] = listUntitled(db, 'en');
    expect(item).toMatchObject({ kind: 'recipe', id, source: 'Omas Suppe' });
    saveAiNames(db, 'en', [{ kind: 'recipe', id, source: 'Omas Suppe', name: 'Granny broth' }]);
    expect(listUntitled(db, 'en')).toEqual([]);
    expect(find(db, 'granny broth')).toEqual([id]);
    expect(find(db, 'omas suppe')).toEqual([id]);
    for (const first of ['translated', 'local'] as const) {
      const [row] = listRecipes(db, {}, { language: 'en', first });
      expect([row?.title, row?.otherTitle].sort()).toEqual(['Granny broth', 'Omas Suppe']);
    }
  });

  it('forgets the names when the title changes, and refuses a late answer', async () => {
    const { db, id } = await withSoup();
    saveAiNames(db, 'en', [{ kind: 'recipe', id, source: 'Omas Suppe', name: 'Granny broth' }]);
    updateRecipe(db, id, { title: 'Suppe von gestern' });
    saveAiNames(db, 'en', [{ kind: 'recipe', id, source: 'Omas Suppe', name: 'Granny broth' }]);
    expect(listUntitled(db, 'en')).toHaveLength(1);
    expect(find(db, 'granny')).toEqual([]);
  });
});

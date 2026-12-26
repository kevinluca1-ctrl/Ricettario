import { createTestDb } from '../testing/testDb';
import {
  freePhotoFiles,
  getDraft,
  keepDraft,
  listDrafts,
  listDraftsOf,
  removeDraft,
} from '../repositories/drafts';
import { addRecipePhotos } from '../repositories/photos';
import { createRecipe, deleteRecipe } from '../repositories/recipes';
import { moveToTrash, restoreFromTrash } from '../repositories/trash';
import type { AppDb } from '../types';

let db: AppDb;
const photo = (path: string) => ({ path, thumbPath: null, width: 1, height: 1 });

beforeEach(async () => {
  db = await createTestDb();
});

const draft = (id: string, patch = {}) => ({
  id,
  kind: 'new' as const,
  recipeId: null,
  title: 'Risotto',
  payload: '{}',
  ...patch,
});

it('keeps one draft per id and lists the newest first', () => {
  keepDraft(db, draft('a'), 1);
  keepDraft(db, draft('b', { title: 'Pasta' }), 2);
  keepDraft(db, draft('a', { title: 'Risotto verde', payload: '{"x":1}' }), 3);
  expect(listDrafts(db).map((row) => row.title)).toEqual(['Risotto verde', 'Pasta']);
  expect(getDraft(db, 'a')).toMatchObject({ payload: '{"x":1}', createdAt: 1, updatedAt: 3 });
  removeDraft(db, 'a');
  expect(getDraft(db, 'a')).toBeNull();
});

it('belongs to its recipe: gone with it, back with it from the recycle bin', () => {
  const recipeId = createRecipe(db, { title: 'Risotto' });
  keepDraft(db, draft(`edit:${recipeId}`, { kind: 'edit', recipeId }), 1);
  expect(listDraftsOf(db, recipeId)).toHaveLength(1);
  const bin = moveToTrash(db, 'recipe', [recipeId]);
  expect(listDrafts(db)).toEqual([]);
  restoreFromTrash(db, bin);
  expect(listDraftsOf(db, recipeId)).toHaveLength(1);
  deleteRecipe(db, recipeId);
  expect(listDrafts(db)).toEqual([]);
});

it('is not kept for a recipe that is gone, instead of failing', () => {
  expect(() => keepDraft(db, draft('x', { kind: 'edit', recipeId: 'gone' }), 1)).not.toThrow();
  expect(listDrafts(db)).toEqual([]);
});

it('frees only photo files that nothing else uses', () => {
  const recipeId = createRecipe(db, { title: 'Risotto' });
  const binnedId = createRecipe(db, { title: 'Pasta' });
  addRecipePhotos(db, recipeId, [photo('photos/used.jpg')]);
  addRecipePhotos(db, binnedId, [photo('photos/binned.jpg')]);
  moveToTrash(db, 'recipe', [binnedId]);
  keepDraft(db, draft('other', { payload: '{"files":["photos/other.jpg"]}' }), 1);
  expect(
    freePhotoFiles(db, [
      'photos/used.jpg',
      'photos/binned.jpg',
      'photos/other.jpg',
      'photos/free.jpg',
      'photos/free.jpg',
    ]),
  ).toEqual(['photos/free.jpg']);
});

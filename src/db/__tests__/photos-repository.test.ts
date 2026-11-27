/** @jest-environment node */
import { createRecipe, deleteRecipe, getRecipe, listRecipes } from '../repositories/recipes';
import {
  addRecipePhotos,
  deleteRecipePhoto,
  reorderRecipePhotos,
  setCoverPhoto,
} from '../repositories/photos';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const file = (name: string) => ({ path: `photos/${name}.jpg`, width: 1600, height: 1200 });

describe('photos repository', () => {
  let db: AppDb;
  let recipeId: string;

  beforeEach(async () => {
    db = await createTestDb();
    recipeId = createRecipe(db, { title: 'Seadas' });
  });

  const photoPaths = () => getRecipe(db, recipeId)?.photos.map((p) => p.uriLocal);
  const cover = () => getRecipe(db, recipeId)?.recipe.coverPhotoId;

  it('adds photos in order and makes the first one the cover', () => {
    const [a, b] = addRecipePhotos(db, recipeId, [file('a'), file('b')]);
    addRecipePhotos(db, recipeId, [file('c')]);
    expect(photoPaths()).toEqual(['photos/a.jpg', 'photos/b.jpg', 'photos/c.jpg']);
    expect(cover()).toBe(a);
    expect(b).toBeTruthy();
    expect(listRecipes(db)[0]?.coverUri).toBe('photos/a.jpg');
  });

  it('does nothing for an empty list and rejects unknown recipes', () => {
    expect(addRecipePhotos(db, recipeId, [])).toEqual([]);
    expect(() => addRecipePhotos(db, 'nope', [file('x')])).toThrow(/not found/);
  });

  it('changes the cover only to a photo of the same recipe', () => {
    const [, b] = addRecipePhotos(db, recipeId, [file('a'), file('b')]);
    setCoverPhoto(db, recipeId, b ?? '');
    expect(cover()).toBe(b);
    const other = createRecipe(db, { title: 'Other' });
    const [foreign] = addRecipePhotos(db, other, [file('f')]);
    expect(() => setCoverPhoto(db, recipeId, foreign ?? '')).toThrow(/does not belong/);
  });

  it('moves the cover to the next photo when the cover is deleted', () => {
    const [a, b, c] = addRecipePhotos(db, recipeId, [file('a'), file('b'), file('c')]);
    expect(deleteRecipePhoto(db, a ?? '')).toBe('photos/a.jpg');
    expect(cover()).toBe(b);
    expect(deleteRecipePhoto(db, c ?? '')).toBe('photos/c.jpg');
    expect(cover()).toBe(b);
    deleteRecipePhoto(db, b ?? '');
    expect(cover()).toBeNull();
    expect(deleteRecipePhoto(db, 'missing')).toBeNull();
  });

  it('reorders photos', () => {
    const [a, b, c] = addRecipePhotos(db, recipeId, [file('a'), file('b'), file('c')]);
    reorderRecipePhotos(db, recipeId, [c ?? '', a ?? '', b ?? '']);
    expect(photoPaths()).toEqual(['photos/c.jpg', 'photos/a.jpg', 'photos/b.jpg']);
  });

  it('returns photo files when the recipe is deleted', () => {
    addRecipePhotos(db, recipeId, [file('a'), file('b')]);
    expect(deleteRecipe(db, recipeId).photoUris.sort()).toEqual(['photos/a.jpg', 'photos/b.jpg']);
  });
});

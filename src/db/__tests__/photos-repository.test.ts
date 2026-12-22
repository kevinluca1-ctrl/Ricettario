/** @jest-environment node */
import { createRecipe, deleteRecipe, getRecipe, listRecipes } from '../repositories/recipes';
import {
  addRecipePhotos,
  addStepPhotos,
  photoAttribution,
  photoCrop,
  setPhotoCrop,
  deleteRecipePhoto,
  reorderRecipePhotos,
  setCoverPhoto,
} from '../repositories/photos';
import { getStepsWithPhotos } from '../repositories/steps';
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

  it('puts a chosen cover first and keeps the others in order (found on the phone)', () => {
    const [, , c] = addRecipePhotos(db, recipeId, [file('a'), file('b'), file('c'), file('d')]);
    setCoverPhoto(db, recipeId, c ?? '');
    expect(cover()).toBe(c);
    expect(photoPaths()).toEqual(['photos/c.jpg', 'photos/a.jpg', 'photos/b.jpg', 'photos/d.jpg']);
    setCoverPhoto(db, recipeId, c ?? '');
    expect(photoPaths()?.slice(0, 1)).toEqual(['photos/c.jpg']);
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
    expect(cover()).toBe(c);
  });

  it('ignores unknown and repeated ids when reordering and keeps photos left out', () => {
    const [a, b, c] = addRecipePhotos(db, recipeId, [file('a'), file('b'), file('c')]);
    reorderRecipePhotos(db, recipeId, ['nope', b ?? '', b ?? '']);
    expect(photoPaths()).toEqual(['photos/b.jpg', 'photos/a.jpg', 'photos/c.jpg']);
    expect(cover()).toBe(b);
    expect([a, c]).toHaveLength(2);
  });

  it('returns photo files when the recipe is deleted', () => {
    addRecipePhotos(db, recipeId, [file('a'), file('b')]);
    expect(deleteRecipe(db, recipeId).photoUris.sort()).toEqual(['photos/a.jpg', 'photos/b.jpg']);
  });

  it('stores, clears and lists a non-destructive crop', () => {
    const crop = { x: 0.1, y: 0.2, w: 0.5, h: 0.5 };
    const [a] = addRecipePhotos(db, recipeId, [{ ...file('a'), crop }]);
    const stored = getRecipe(db, recipeId)?.photos[0];
    expect(stored && photoCrop(stored)).toEqual(crop);
    expect(listRecipes(db)[0]).toMatchObject({
      coverUri: 'photos/a.jpg',
      coverWidth: 1600,
      coverHeight: 1200,
      coverCropX: 0.1,
      coverCropW: 0.5,
    });

    setPhotoCrop(db, a ?? '', { x: 0, y: 0, w: 1, h: 0.75 });
    expect(photoCrop(getRecipe(db, recipeId)!.photos[0]!)).toEqual({ x: 0, y: 0, w: 1, h: 0.75 });
    setPhotoCrop(db, a ?? '', null);
    expect(photoCrop(getRecipe(db, recipeId)!.photos[0]!)).toBeNull();
  });

  it('stores attribution for photos that are not the own, and marks own ones', () => {
    const [own, commons] = [
      ...addRecipePhotos(db, recipeId, [file('own')]),
      ...addRecipePhotos(db, recipeId, [
        {
          ...file('commons'),
          attribution: {
            source: 'wikimedia',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
            author: 'Jane Doe',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Seadas.jpg',
          },
        },
      ]),
    ];
    const rows = getRecipe(db, recipeId)?.photos ?? [];
    expect(rows.find((row) => row.id === own)).toMatchObject({
      source: 'own',
      license: null,
      author: null,
      sourceUrl: null,
    });
    expect(rows.find((row) => row.id === commons)).toMatchObject({
      source: 'wikimedia',
      license: 'CC BY-SA 4.0',
      author: 'Jane Doe',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Seadas.jpg',
    });

    // A copy (for a variant) keeps the credit; an own photo has none to carry.
    const copied = rows.find((row) => row.id === commons);
    const ownRow = rows.find((row) => row.id === own);
    expect(copied && photoAttribution(copied)).toEqual({
      source: 'wikimedia',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      author: 'Jane Doe',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Seadas.jpg',
    });
    expect(ownRow && photoAttribution(ownRow)).toBeUndefined();
  });

  it('adds credited photos to a step, in order, and rejects unknown steps', () => {
    const id = createRecipe(db, {
      title: 'With steps',
      steps: [{ text: 'Mix.' }, { text: 'Bake.' }],
    });
    const [first] = getStepsWithPhotos(db, id);
    const credit = {
      source: 'import' as const,
      license: null,
      licenseUrl: null,
      author: 'Site',
      sourceUrl: 'https://example.com/r',
    };
    addStepPhotos(db, first?.id ?? '', [{ ...file('s1'), attribution: credit }]);
    addStepPhotos(db, first?.id ?? '', [file('s2')]);
    const after = getStepsWithPhotos(db, id);
    expect(after[0]?.photos.map((p) => [p.uriLocal, p.source, p.author])).toEqual([
      ['photos/s1.jpg', 'import', 'Site'],
      ['photos/s2.jpg', 'own', null],
    ]);
    expect(after[1]?.photos).toEqual([]);
    expect(addStepPhotos(db, first?.id ?? '', [])).toEqual([]);
    expect(() => addStepPhotos(db, 'nope', [file('x')])).toThrow(/not found/);
  });
});

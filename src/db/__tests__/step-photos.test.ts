/** @jest-environment node */
import { eq } from 'drizzle-orm';

import type { RecipeInputDraft } from '@/features/recipes/schema';
import { setPhotoCrop, setPhotoThumbnail } from '../repositories/photos';
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  toRecipeInput,
  updateRecipe,
} from '../repositories/recipes';
import { createVariant } from '../repositories/variants';
import { photos } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const photo = (path: string) => ({ path, thumbPath: null, width: 800, height: 600 });

const risotto: RecipeInputDraft = {
  title: 'Risotto',
  steps: [
    { text: 'Toast the rice.', photos: [photo('photos/toast.jpg')] },
    { text: 'Add stock ladle by ladle.' },
    {
      text: 'Mantecatura.',
      photos: [photo('photos/butter.jpg'), photo('photos/wave.jpg')],
    },
  ],
};

describe('step photos', () => {
  let db: AppDb;
  let id: string;

  const load = () => {
    const detail = getRecipe(db, id);
    if (!detail) throw new Error('missing');
    return detail;
  };
  const paths = () => load().steps.map((step) => step.photos.map((p) => p.uriLocal));

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    id = createRecipe(db, risotto, { now: () => 1 });
  });

  it('saves step photos with the recipe, in order', () => {
    expect(paths()).toEqual([['photos/toast.jpg'], [], ['photos/butter.jpg', 'photos/wave.jpg']]);
    const butter = load().steps[2]?.photos[0];
    expect(butter).toMatchObject({ ownerType: 'step', width: 800, height: 600, createdAt: 1 });
    // Step photos are not recipe photos.
    expect(load().photos).toEqual([]);
  });

  it('keeps step ids and photos when the recipe is edited and reordered', () => {
    const before = load();
    const input = toRecipeInput(before);
    const [first, second, third] = input.steps;
    if (!first || !second || !third) throw new Error('missing');
    const savedPhoto = third.photos[0];
    if (!savedPhoto?.id) throw new Error('missing');
    setPhotoCrop(db, savedPhoto.id, { x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
    setPhotoThumbnail(db, savedPhoto.id, 'photos/thumbs/butter.jpg');

    const { removedPhotoUris } = updateRecipe(db, id, {
      ...input,
      steps: [{ ...third, text: 'Mantecatura, off the heat.' }, first, second],
    });

    expect(removedPhotoUris).toEqual([]);
    const after = load();
    expect(after.steps.map((step) => step.id)).toEqual([
      before.steps[2]?.id,
      before.steps[0]?.id,
      before.steps[1]?.id,
    ]);
    expect(paths()).toEqual([['photos/butter.jpg', 'photos/wave.jpg'], ['photos/toast.jpg'], []]);
    // A saved photo keeps its row: id, crop and thumbnail.
    expect(after.steps[0]?.photos[0]).toMatchObject({
      id: savedPhoto.id,
      cropX: 0.1,
      thumbUri: 'photos/thumbs/butter.jpg',
    });
  });

  it('adds new photos to an existing step', () => {
    const input = toRecipeInput(load());
    const steps = input.steps.map((step, index) =>
      index === 1 ? { ...step, photos: [photo('photos/ladle.jpg')] } : step,
    );
    const { removedPhotoUris } = updateRecipe(db, id, { ...input, steps }, { now: () => 5 });
    expect(removedPhotoUris).toEqual([]);
    expect(paths()[1]).toEqual(['photos/ladle.jpg']);
    expect(load().steps[1]?.photos[0]?.createdAt).toBe(5);
  });

  it('returns the files of removed photos and removed steps', () => {
    const input = toRecipeInput(load());
    const [first, , third] = input.steps;
    if (!first || !third) throw new Error('missing');
    // Drop the first step entirely and one photo of the third.
    const { removedPhotoUris } = updateRecipe(db, id, {
      ...input,
      steps: [{ ...third, photos: third.photos.slice(1) }],
    });
    expect(removedPhotoUris.sort()).toEqual(['photos/butter.jpg', 'photos/toast.jpg']);
    expect(paths()).toEqual([['photos/wave.jpg']]);
    expect(db.select().from(photos).all()).toHaveLength(1);
  });

  it('does not reuse step or photo ids from another recipe', () => {
    const other = createRecipe(db, { title: 'Other', steps: [{ text: 'x' }] });
    const otherInput = toRecipeInput(getRecipe(db, other) ?? load());
    const input = toRecipeInput(load());
    updateRecipe(db, id, { ...input, steps: [...input.steps, ...otherInput.steps] });
    const ids = load().steps.map((step) => step.id);
    expect(ids).not.toContain(otherInput.steps[0]?.id);
    expect(new Set(ids).size).toBe(4);
    expect(getRecipe(db, other)?.steps).toHaveLength(1);
  });

  it('deletes step photos with the recipe and returns their files', () => {
    const { photoUris } = deleteRecipe(db, id);
    expect(photoUris.sort()).toEqual(['photos/butter.jpg', 'photos/toast.jpg', 'photos/wave.jpg']);
    expect(db.select().from(photos).all()).toEqual([]);
  });

  it('a variant gets its own copies of the step photos', () => {
    const variantId = createVariant(db, id, {
      variantType: 'personal',
      title: 'Mine',
      variantSummary: null,
      stepPhotos: [
        [{ path: 'photos/toast2.jpg', width: 800, height: 600 }],
        [],
        [
          { path: 'photos/butter2.jpg', width: 800, height: 600 },
          { path: 'photos/wave2.jpg', width: 800, height: 600 },
        ],
      ],
    });
    const variant = getRecipe(db, variantId);
    expect(variant?.steps.map((step) => step.photos.map((p) => p.uriLocal))).toEqual([
      ['photos/toast2.jpg'],
      [],
      ['photos/butter2.jpg', 'photos/wave2.jpg'],
    ]);
    // New step ids; the parent is unchanged.
    expect(variant?.steps.map((s) => s.id)).not.toContain(load().steps[0]?.id);
    expect(paths()).toEqual([['photos/toast.jpg'], [], ['photos/butter.jpg', 'photos/wave.jpg']]);
    expect(deleteRecipe(db, variantId).photoUris.sort()).toEqual([
      'photos/butter2.jpg',
      'photos/toast2.jpg',
      'photos/wave2.jpg',
    ]);
  });

  it('a variant without copies does not share the parent files', () => {
    const variantId = createVariant(db, id, {
      variantType: 'personal',
      title: 'Mine',
      variantSummary: null,
    });
    expect(getRecipe(db, variantId)?.steps.every((step) => step.photos.length === 0)).toBe(true);
    expect(db.select().from(photos).where(eq(photos.ownerType, 'step')).all().length).toBe(3);
  });
});

/** @jest-environment node */
import { addRecipePhotos, setCoverPhoto } from '../repositories/photos';
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  listRecipes,
  toRecipeInput,
  updateRecipe,
} from '../repositories/recipes';
import { createVariant, getVariantGroup, makeMainRecipe } from '../repositories/variants';
import { runSeed } from '../seed';
import { withoutStepIds } from '../testing/recipeInput';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

describe('recipe variants', () => {
  let db: AppDb;
  let parentId: string;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    parentId = createRecipe(
      db,
      {
        title: 'Culurgiones',
        cuisine: 'cuisine.italian',
        tags: ['tag.homemade_pasta'],
        ingredients: [
          {
            rawText: 'Potatoes',
            quantity: 1,
            unit: 'kg',
            groupLabel: 'Filling',
            alternatives: [{ ingredientId: 'sweet_potato', rawText: 'Sweet potatoes' }],
          },
          { rawText: 'Pecorino sardo', quantity: 150, unit: 'g', groupLabel: 'Filling' },
        ],
        steps: [{ text: 'Make the filling.' }, { text: 'Close them like ears of wheat.' }],
        origins: [{ placeId: 'it.sardegna.ogliastra' }],
        themeIds: ['cucina_povera'],
      },
      { now: () => 1, languageOriginal: 'it' },
    );
  });

  it('copies everything, links to the parent and leaves the parent unchanged', () => {
    const before = getRecipe(db, parentId);
    const variantId = createVariant(
      db,
      parentId,
      { variantType: 'regional', title: 'Culurgiones di Barbagia', variantSummary: ' with mint ' },
      () => 2,
    );

    const variant = getRecipe(db, variantId);
    const after = getRecipe(db, parentId);
    expect(after?.recipe).toEqual(before?.recipe);
    expect(after && toRecipeInput(after)).toEqual(before && toRecipeInput(before));

    expect(variant?.recipe).toMatchObject({
      title: 'Culurgiones di Barbagia',
      parentRecipeId: parentId,
      variantType: 'regional',
      variantSummary: 'with mint',
      languageOriginal: 'it',
      createdAt: 2,
    });
    const copy = variant && toRecipeInput(variant);
    expect(withoutStepIds(copy)).toEqual({
      ...withoutStepIds(before && toRecipeInput(before)),
      title: 'Culurgiones di Barbagia',
    });
    expect(variant?.parent).toEqual({ id: parentId, title: 'Culurgiones' });
    expect(after?.variants).toEqual([{ id: variantId, title: 'Culurgiones di Barbagia' }]);
  });

  it('editing the variant does not touch the parent', () => {
    const variantId = createVariant(db, parentId, {
      variantType: 'personal',
      title: 'Mine',
      variantSummary: null,
    });
    const variant = getRecipe(db, variantId);
    if (!variant) throw new Error('missing');
    updateRecipe(db, variantId, { ...toRecipeInput(variant), ingredients: [], steps: [] });
    expect(getRecipe(db, parentId)?.ingredients).toHaveLength(2);
    expect(getRecipe(db, parentId)?.steps).toHaveLength(2);
  });

  it('uses the photo copies and keeps the cover choice', () => {
    const [, second] = addRecipePhotos(db, parentId, [
      { path: 'photos/a.jpg', width: 10, height: 10 },
      { path: 'photos/b.jpg', width: 10, height: 10 },
    ]);
    setCoverPhoto(db, parentId, second ?? '');
    const variantId = createVariant(db, parentId, {
      variantType: 'personal',
      title: 'Copy',
      variantSummary: null,
      // In the parent's order: the cover comes first.
      photos: [
        { path: 'photos/b2.jpg', width: 10, height: 10 },
        { path: 'photos/a2.jpg', width: 10, height: 10 },
      ],
    });
    const variant = getRecipe(db, variantId);
    expect(variant?.photos.map((p) => p.uriLocal)).toEqual(['photos/b2.jpg', 'photos/a2.jpg']);
    const cover = variant?.photos.find((p) => p.id === variant.recipe.coverPhotoId);
    expect(cover?.uriLocal).toBe('photos/b2.jpg');
    // Deleting the variant only frees the variant's own files.
    expect(deleteRecipe(db, variantId).photoUris.sort()).toEqual([
      'photos/a2.jpg',
      'photos/b2.jpg',
    ]);
    expect(getRecipe(db, parentId)?.photos).toHaveLength(2);
  });

  it('is listed and marked as a variant', () => {
    createVariant(db, parentId, { variantType: 'personal', title: 'Mine', variantSummary: null });
    const rows = listRecipes(db, { placeId: 'it.sardegna' });
    expect(rows.map((r) => [r.title, r.parentRecipeId === parentId])).toEqual([
      ['Culurgiones', false],
      ['Mine', true],
    ]);
  });

  it('rejects an unknown parent', () => {
    expect(() =>
      createVariant(db, 'nope', { variantType: 'personal', title: 'x', variantSummary: null }),
    ).toThrow(/not found/);
  });

  it('lists the original and all variants, the same from every member', () => {
    const make = (parent: string, title: string) =>
      createVariant(db, parent, { variantType: 'personal', title, variantSummary: null });
    const second = make(parentId, 'With spinach');
    const first = make(parentId, 'With mint');
    const nested = make(first, 'With mint and saffron');
    const other = createRecipe(db, { title: 'Pane frattau' });
    const choice = { language: 'en', first: 'translated' } as const;
    const ids = (id: string) => getVariantGroup(db, id, choice).map((member) => member.id);
    // A variant of a variant follows the one it was made from.
    expect(ids(parentId)).toEqual([parentId, first, nested, second]);
    expect(ids(nested)).toEqual(ids(parentId));
    expect(ids(second)).toEqual(ids(parentId));
    expect(ids(other)).toEqual([other]);
    expect(ids('gone')).toEqual([]);
    expect(getVariantGroup(db, nested, choice)[0]).toMatchObject({ variantType: null });
  });

  it('keeps an AI image of a step labelled in the copy', () => {
    const attribution = {
      source: 'ai_illustration' as const,
      author: 'model',
      license: null,
      licenseUrl: null,
      sourceUrl: null,
    };
    const photo = { path: 'photos/copy.jpg', width: 10, height: 10, attribution };
    const id = createVariant(db, parentId, {
      variantType: 'personal',
      title: 'Copy',
      variantSummary: null,
      stepPhotos: [[photo]],
    });
    expect(getRecipe(db, id)?.steps[0]?.photos[0]).toMatchObject({
      source: 'ai_illustration',
      author: 'model',
    });
  });
});

it('keeps alternative ingredients in the recipe and its variants', async () => {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, {
    title: 'Pilaf',
    ingredients: [
      {
        rawText: 'Basmati rice',
        ingredientId: 'rice_basmati',
        quantity: 300,
        unit: 'g',
        alternatives: [
          { ingredientId: 'rice_long', rawText: 'Long grain rice' },
          { rawText: 'Jasmine rice' },
        ],
      },
    ],
  });
  const expected = [
    { ingredientId: 'rice_long', rawText: 'Long grain rice' },
    { ingredientId: null, rawText: 'Jasmine rice' },
  ];
  expect(getRecipe(db, id)?.ingredients[0]?.alternatives).toEqual(expected);
  const variant = createVariant(db, id, {
    variantType: 'personal',
    title: 'Copy',
    variantSummary: null,
  });
  expect(getRecipe(db, variant)?.ingredients[0]?.alternatives).toEqual(expected);
});

it('keeps equipment and the nutrition flag in the recipe and its variants', async () => {
  const db = await createTestDb();
  runSeed(db);
  const appliances = [
    { termId: 'appliance.stand_mixer', optional: false, alternatives: ['appliance.hand_mixer'] },
    { termId: 'appliance.springform', optional: true, alternatives: [] },
  ];
  const id = createRecipe(db, {
    title: 'Cheesecake',
    appliances,
    ingredients: [
      { rawText: 'Quark', ingredientId: 'quark', quantity: 500, unit: 'g' },
      {
        rawText: 'Berries',
        ingredientId: 'raspberry',
        quantity: 100,
        unit: 'g',
        optional: true,
        includeInNutrition: true,
      },
    ],
  });
  const detail = getRecipe(db, id);
  expect(detail?.recipe.appliances).toEqual(appliances);
  expect(detail?.ingredients[1]?.includeInNutrition).toBe(true);
  const variant = createVariant(db, id, {
    variantType: 'personal',
    title: 'Copy',
    variantSummary: null,
  });
  expect(getRecipe(db, variant)?.recipe.appliances).toEqual(appliances);
  expect(getRecipe(db, variant)?.ingredients[1]?.includeInNutrition).toBe(true);
});

describe('main recipe of a group', () => {
  const choice = { language: 'en', first: 'translated' } as const;
  const setUp = async () => {
    const db = await createTestDb();
    runSeed(db);
    const main = createRecipe(db, { title: 'Lasagna A', steps: [{ text: 'Bake.' }] });
    const variant = (parent: string, title: string, variantType: 'dietary' | 'regional') =>
      createVariant(db, parent, { variantType, title, variantSummary: `${title} differs` });
    const vegan = variant(main, 'Lasagna B', 'dietary');
    const south = variant(main, 'Lasagna C', 'regional');
    const deep = variant(vegan, 'Lasagna D', 'regional');
    return { db, main, vegan, south, deep };
  };

  it('puts a variant first, turns the old main recipe into its variant and loses nobody', async () => {
    const { db, main, vegan, south, deep } = await setUp();
    expect(makeMainRecipe(db, vegan)).toBe(main);
    const group = getVariantGroup(db, south, choice);
    expect(group[0]).toMatchObject({ id: vegan, variantType: null, variantSummary: null });
    expect(group.find((row) => row.id === main)).toMatchObject({
      parentRecipeId: vegan,
      variantType: 'dietary',
    });
    expect(group.map((row) => row.id).sort()).toEqual([main, vegan, south, deep].sort());
  });

  it.each(['vegan', 'deep'] as const)('is undone exactly by switching back (%s)', async (key) => {
    const ids = await setUp();
    const before = getVariantGroup(ids.db, ids.main, choice);
    const old = makeMainRecipe(ids.db, ids[key]);
    expect(getVariantGroup(ids.db, ids.main, choice)[0]?.id).toBe(ids[key]);
    makeMainRecipe(ids.db, old);
    expect(getVariantGroup(ids.db, ids.main, choice)).toEqual(before);
  });

  it('changes nothing for the main recipe and refuses an unknown one', async () => {
    const { db, main } = await setUp();
    const before = getVariantGroup(db, main, choice);
    expect(makeMainRecipe(db, main)).toBe(main);
    expect(getVariantGroup(db, main, choice)).toEqual(before);
    expect(() => makeMainRecipe(db, 'nope')).toThrow('Recipe not found');
  });
});

/** @jest-environment node */
import { eq } from 'drizzle-orm';

import type { RecipeInputDraft } from '@/features/recipes/schema';
import {
  countRecipes,
  createRecipe,
  deleteRecipe,
  getRecipe,
  listRecipeFacets,
  listRecipes,
  pickRandomRecipeId,
  setFavorite,
  toRecipeInput,
  updateRecipe,
} from '../repositories/recipes';
import { photos, places, recipeIngredients, recipes, recipeSteps, themes } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const carbonara: RecipeInputDraft = {
  title: 'Spaghetti alla carbonara',
  servingsBase: 4,
  cuisine: 'Italian',
  course: 'Primo',
  tags: ['quick', 'classic', 'quick'],
  difficulty: 'medium',
  prepMin: 10,
  cookMin: 15,
  ingredients: [
    { ingredientId: 'spaghetti', rawText: 'Spaghetti', quantity: 400, unit: 'g' },
    { ingredientId: 'guanciale', rawText: 'Guanciale', quantity: 150, unit: 'g' },
    { ingredientId: 'egg_yolk', rawText: 'Egg yolks', quantity: 4, unit: 'pc' },
    { ingredientId: 'pecorino_romano', rawText: 'Pecorino Romano', quantity: 60, unit: 'g' },
    { rawText: 'Black pepper', unit: 'to_taste' },
  ],
  steps: [
    { text: 'Boil the pasta in salted water.', durationSec: 600, timer: true },
    { text: 'Crisp the guanciale.', temperatureC: 180 },
    { text: 'Toss off the heat with yolks and cheese.' },
  ],
};

function seedAtlas(db: AppDb) {
  db.insert(places)
    .values([
      { id: 'it', level: 'country', names: { en: 'Italy' } },
      { id: 'it-sar', parentId: 'it', level: 'region', names: { en: 'Sardinia' } },
      {
        id: 'it-sar-gallura',
        parentId: 'it-sar',
        level: 'province_area',
        names: { en: 'Gallura' },
      },
      { id: 'it-laz', parentId: 'it', level: 'region', names: { en: 'Lazio' } },
    ])
    .run();
  db.insert(themes)
    .values([
      { id: 'christmas', type: 'seasonal', names: { en: 'Christmas' } },
      { id: 'cucina_povera', type: 'historical', names: { en: 'Cucina povera' } },
    ])
    .run();
}

describe('recipes repository', () => {
  let db: AppDb;
  let tick: number;
  const now = () => tick;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    seedAtlas(db);
    tick = 1_000;
  });

  it('creates and reads back a full recipe in order', () => {
    const id = createRecipe(
      db,
      { ...carbonara, origins: [{ placeId: 'it-laz' }], themeIds: ['cucina_povera'] },
      { now },
    );
    const detail = getRecipe(db, id);
    expect(detail).not.toBeNull();
    expect(detail?.recipe).toMatchObject({
      title: 'Spaghetti alla carbonara',
      tags: ['quick', 'classic'],
      sourceType: 'manual',
      version: 1,
      createdAt: 1_000,
      updatedAt: 1_000,
      parentRecipeId: null,
    });
    expect(detail?.ingredients.map((row) => row.rawText)).toEqual([
      'Spaghetti',
      'Guanciale',
      'Egg yolks',
      'Pecorino Romano',
      'Black pepper',
    ]);
    expect(detail?.ingredients[4]).toMatchObject({ quantity: null, unit: 'to_taste' });
    expect(detail?.steps.map((row) => row.orderIndex)).toEqual([0, 1, 2]);
    expect(detail?.steps[0]).toMatchObject({ durationSec: 600, timer: true });
    expect(detail?.origins).toEqual([
      expect.objectContaining({ placeId: 'it-laz', role: 'primary', confirmed: true }),
    ]);
    expect(detail?.themeIds).toEqual(['cucina_povera']);
  });

  it('round-trips through toRecipeInput', () => {
    const id = createRecipe(db, carbonara, { now });
    const detail = getRecipe(db, id);
    if (!detail) throw new Error('missing');
    const copyId = createRecipe(db, toRecipeInput(detail), { now });
    const copy = getRecipe(db, copyId);
    expect(copy && toRecipeInput(copy)).toEqual(toRecipeInput(detail));
  });

  it('rejects invalid input', () => {
    expect(() => createRecipe(db, { ...carbonara, title: '   ' })).toThrow();
    expect(() =>
      createRecipe(db, {
        ...carbonara,
        origins: [
          { placeId: 'it', role: 'primary' },
          { placeId: 'it-laz', role: 'primary' },
        ],
      }),
    ).toThrow(/onePrimaryOrigin/);
    expect(() =>
      createRecipe(db, { ...carbonara, ingredients: [{ rawText: 'x', quantity: -1 }] }),
    ).toThrow();
  });

  it('updates fields, replaces children and bumps the version', () => {
    const id = createRecipe(db, carbonara, { now });
    tick = 2_000;
    updateRecipe(
      db,
      id,
      {
        ...carbonara,
        title: 'Carbonara',
        ingredients: [{ rawText: 'Spaghetti', quantity: 500, unit: 'g' }],
        steps: [{ text: 'Cook.' }],
        themeIds: ['christmas'],
      },
      { now },
    );
    const detail = getRecipe(db, id);
    expect(detail?.recipe).toMatchObject({
      title: 'Carbonara',
      version: 2,
      createdAt: 1_000,
      updatedAt: 2_000,
    });
    expect(detail?.ingredients).toHaveLength(1);
    expect(detail?.steps).toHaveLength(1);
    expect(detail?.themeIds).toEqual(['christmas']);
    expect(db.select().from(recipeIngredients).all()).toHaveLength(1);
  });

  it('throws when updating a recipe that does not exist', () => {
    expect(() => updateRecipe(db, 'nope', carbonara)).toThrow(/not found/);
  });

  it('deletes a recipe with its children and returns its photo files', () => {
    const id = createRecipe(db, carbonara, { now });
    const stepId = db.select().from(recipeSteps).where(eq(recipeSteps.recipeId, id)).all()[0]?.id;
    db.insert(photos)
      .values([
        { id: 'p1', ownerType: 'recipe', ownerId: id, uriLocal: 'file:///a.jpg', createdAt: 1 },
        {
          id: 'p2',
          ownerType: 'step',
          ownerId: stepId ?? '',
          uriLocal: 'file:///b.jpg',
          createdAt: 1,
        },
        {
          id: 'p3',
          ownerType: 'recipe',
          ownerId: 'other',
          uriLocal: 'file:///c.jpg',
          createdAt: 1,
        },
      ])
      .run();

    const { photoUris } = deleteRecipe(db, id);

    expect(photoUris.sort()).toEqual(['file:///a.jpg', 'file:///b.jpg']);
    expect(getRecipe(db, id)).toBeNull();
    expect(db.select().from(recipeIngredients).all()).toHaveLength(0);
    expect(db.select().from(recipeSteps).all()).toHaveLength(0);
    expect(
      db
        .select()
        .from(photos)
        .all()
        .map((row) => row.id),
    ).toEqual(['p3']);
  });

  it('keeps variants when the parent is deleted', () => {
    const parentId = createRecipe(db, carbonara, { now });
    const variantId = createRecipe(
      db,
      { ...carbonara, title: 'Carbonara with pancetta' },
      { now, parentRecipeId: parentId, variantType: 'personal', variantSummary: 'pancetta' },
    );
    expect(getRecipe(db, parentId)?.variants).toEqual([
      { id: variantId, title: 'Carbonara with pancetta' },
    ]);
    expect(getRecipe(db, variantId)?.parent).toEqual({
      id: parentId,
      title: 'Spaghetti alla carbonara',
    });
    expect(countRecipes(db)).toEqual({ originals: 1, variants: 1 });

    deleteRecipe(db, parentId);

    const variant = getRecipe(db, variantId);
    expect(variant?.recipe.parentRecipeId).toBeNull();
    expect(variant?.parent).toBeNull();
  });

  describe('listing and filters', () => {
    let carbonaraId: string;
    let culurgionesId: string;
    let stollenId: string;

    beforeEach(() => {
      carbonaraId = createRecipe(
        db,
        { ...carbonara, origins: [{ placeId: 'it-laz' }], themeIds: ['cucina_povera'] },
        { now },
      );
      culurgionesId = createRecipe(
        db,
        {
          title: 'Culurgiones',
          dishLocalName: 'Culurgionis',
          cuisine: 'Sardinian',
          course: 'Primo',
          tags: ['handmade'],
          ingredients: [{ rawText: 'Pecorino sardo' }, { rawText: 'Potatoes 50% mashed' }],
          origins: [{ placeId: 'it-sar-gallura' }],
          themeIds: ['christmas', 'cucina_povera'],
        },
        { now },
      );
      stollenId = createRecipe(
        db,
        {
          title: 'Stollen',
          cuisine: 'German',
          course: 'Dessert',
          tags: ['baking'],
          themeIds: ['christmas'],
        },
        { now },
      );
    });

    const ids = (filter: Parameters<typeof listRecipes>[1]) =>
      listRecipes(db, filter).map((row) => row.id);

    it('lists everything sorted by title, favorites first', () => {
      expect(ids({})).toEqual([culurgionesId, carbonaraId, stollenId]);
      setFavorite(db, stollenId, true);
      expect(ids({})).toEqual([stollenId, culurgionesId, carbonaraId]);
    });

    it('searches titles, local names and ingredients case-insensitively', () => {
      expect(ids({ search: 'CARBO' })).toEqual([carbonaraId]);
      expect(ids({ search: 'culurgionis' })).toEqual([culurgionesId]);
      expect(ids({ search: 'pecorino' }).sort()).toEqual([carbonaraId, culurgionesId].sort());
    });

    it('treats LIKE wildcards in the search literally', () => {
      expect(ids({ search: '50%' })).toEqual([culurgionesId]);
      expect(ids({ search: '%' })).toEqual([culurgionesId]);
      expect(ids({ search: '_' })).toEqual([]);
    });

    it('filters by tag, cuisine and course', () => {
      expect(ids({ tag: 'handmade' })).toEqual([culurgionesId]);
      expect(ids({ cuisine: 'German' })).toEqual([stollenId]);
      expect(ids({ course: 'Primo' })).toEqual([culurgionesId, carbonaraId]);
      expect(ids({ course: 'Primo', search: 'carbo' })).toEqual([carbonaraId]);
    });

    it('filters by place including everything below it', () => {
      expect(ids({ placeId: 'it-sar-gallura' })).toEqual([culurgionesId]);
      expect(ids({ placeId: 'it-sar' })).toEqual([culurgionesId]);
      expect(ids({ placeId: 'it' })).toEqual([culurgionesId, carbonaraId]);
      expect(ids({ placeId: 'it-laz' })).toEqual([carbonaraId]);
    });

    it('filters by theme and combines with place', () => {
      expect(ids({ themeId: 'christmas' })).toEqual([culurgionesId, stollenId]);
      expect(ids({ themeId: 'christmas', placeId: 'it-sar' })).toEqual([culurgionesId]);
    });

    it('shows the cover photo', () => {
      db.insert(photos)
        .values({
          id: 'cover',
          ownerType: 'recipe',
          ownerId: stollenId,
          uriLocal: 'file:///s.jpg',
          createdAt: 1,
        })
        .run();
      db.update(recipes).set({ coverPhotoId: 'cover' }).where(eq(recipes.id, stollenId)).run();
      expect(listRecipes(db, { search: 'stollen' })[0]?.coverUri).toBe('file:///s.jpg');
    });

    it('collects facets', () => {
      expect(listRecipeFacets(db)).toEqual({
        tags: ['baking', 'classic', 'handmade', 'quick'],
        cuisines: ['German', 'Italian', 'Sardinian'],
        courses: ['Dessert', 'Primo'],
      });
    });

    it('picks a random recipe within the filter', () => {
      expect(pickRandomRecipeId(db, {}, () => 0)).toBeTruthy();
      const picks = new Set(
        [0, 0.5, 0.99].map((r) => pickRandomRecipeId(db, { themeId: 'christmas' }, () => r)),
      );
      expect([...picks].sort()).toEqual([culurgionesId, stollenId].sort());
      expect(pickRandomRecipeId(db, { cuisine: 'Japanese' })).toBeNull();
    });
  });
});

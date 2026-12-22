import { eq } from 'drizzle-orm';

import {
  createBackupZip,
  openBackupZip,
  photoFilesToBackup,
  restoreSnapshot,
  snapshot,
} from '../backup/backup';
import { listIngredients } from '../repositories/ingredients';
import {
  addInventoryItem,
  addToShopping,
  listInventory,
  listShopping,
} from '../repositories/pantry';
import { addRecipePhotos, addStepPhotos } from '../repositories/photos';
import { addStore, recordPrice } from '../repositories/prices';
import { createRecipe, getRecipe, listRecipes } from '../repositories/recipes';
import { listRecipeTexts } from '../repositories/search';
import { saveTranslation } from '../repositories/translations';
import {
  daysLeft,
  listTrash,
  moveToTrash,
  purgeExpired,
  purgeTrash,
  restoreFromTrash,
} from '../repositories/trash';
import { ingredients, photos } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const DAY = 24 * 60 * 60 * 1000;
const photo = (name: string) => ({ path: `photos/${name}.jpg`, width: 10, height: 10 });
/** Every table of the user's archive but the bin itself, in a stable order. */
const archive = (db: AppDb) => {
  const { trash_items: _bin, ...tables } = snapshot(db).tables;
  return Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      rows.map((row) => JSON.stringify(row, Object.keys(row).sort())).sort(),
    ]),
  );
};

describe('recycle bin', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  const fullRecipe = () => {
    const id = createRecipe(
      db,
      {
        title: 'Sugo',
        servingsBase: 4,
        ingredients: [{ rawText: 'Tomaten', ingredientId: 'tomato', quantity: 400, unit: 'g' }],
        steps: [{ text: 'Kochen' }, { text: 'Rühren' }],
        origins: [{ placeId: 'it', role: 'primary' }],
        themeIds: [],
      },
      { languageOriginal: 'de' },
    );
    addRecipePhotos(db, id, [photo('cover'), photo('second')]);
    addStepPhotos(db, getRecipe(db, id)?.steps[0]?.id ?? '', [photo('step')]);
    saveTranslation(db, id, 'en', { texts: { Sugo: 'Sauce' }, fromAi: true });
    return id;
  };

  it('takes a recipe out of every list and brings it back exactly as it was', () => {
    const id = fullRecipe();
    const variant = createRecipe(db, { title: 'Sugo vegan' }, { parentRecipeId: id });
    const before = archive(db);

    const bin = moveToTrash(db, 'recipe', [id], { now: () => 5 });
    expect(listRecipes(db).map((recipe) => recipe.id)).toEqual([variant]);
    expect(listRecipeTexts(db).map((text) => text.id)).toEqual([variant]);
    expect(getRecipe(db, variant)?.parent).toBeNull();
    expect(db.select().from(photos).all()).toEqual([]);
    expect(listTrash(db)).toEqual([{ id: bin[0], kind: 'recipe', title: 'Sugo', deletedAt: 5 }]);

    expect(restoreFromTrash(db, bin)).toEqual({ restored: 1, kept: 0 });
    expect(archive(db)).toEqual(before);
    expect(getRecipe(db, variant)?.parent?.id).toBe(id);
    expect(listTrash(db)).toEqual([]);
  });

  it('keeps the link between a recipe and its variant deleted together, in any order', () => {
    const id = fullRecipe();
    const variant = createRecipe(db, { title: 'Sugo vegan' }, { parentRecipeId: id });
    const before = archive(db);
    const bin = moveToTrash(db, 'recipe', [id, variant]);
    restoreFromTrash(db, [bin[1] ?? '']);
    expect(getRecipe(db, variant)?.parent).toBeNull();
    restoreFromTrash(db, [bin[0] ?? '']);
    expect(archive(db)).toEqual(before);
  });

  it('restores an own ingredient with every line that used it, and never bins a seeded one', () => {
    db.insert(ingredients)
      .values({ id: 'own.1', names: { de: 'Omas Würze' }, category: 'other', isSeeded: false })
      .run();
    addInventoryItem(db, { name: 'Omas Würze', ingredientId: 'own.1' });
    createRecipe(db, {
      title: 'Suppe',
      ingredients: [{ rawText: 'Omas Würze', ingredientId: 'own.1' }],
    });
    const before = archive(db);
    const bin = moveToTrash(db, 'food', ['own.1', 'tomato']);
    expect(bin).toHaveLength(1);
    expect(listIngredients(db).some((food) => food.id === 'own.1')).toBe(false);
    expect(listInventory(db)[0]?.ingredientId).toBeNull();
    expect(listTrash(db)[0]?.title).toBe('Omas Würze');
    restoreFromTrash(db, bin);
    expect(archive(db)).toEqual(before);
  });

  it('covers stock, shopping lines, shops and prices', () => {
    const store = addStore(db, 'Wochenmarkt');
    const stock = addInventoryItem(db, { name: 'Milch', storeId: store, expiresOn: '2027-01-01' });
    addToShopping(db, [{ ingredientId: null, name: 'Brot', quantity: 1, unit: 'pc' }]);
    const line = listShopping(db)[0]?.id ?? '';
    const price = recordPrice(db, {
      ingredientId: 'tomato',
      name: 'Tomaten',
      storeId: store,
      priceCents: 199,
      packQuantity: 1,
      packUnit: 'kg',
    });
    const before = archive(db);
    const bin = [
      ...moveToTrash(db, 'store', [store]),
      ...moveToTrash(db, 'stock', [stock]),
      ...moveToTrash(db, 'shopping', [line]),
      ...moveToTrash(db, 'price', [price]),
    ];
    expect(listInventory(db)).toEqual([]);
    expect(listShopping(db)).toEqual([]);
    // Prices and stock come back first: the shop finds them again.
    restoreFromTrash(db, bin.slice(1));
    restoreFromTrash(db, bin.slice(0, 1));
    expect(listInventory(db)).toHaveLength(1);
    expect(listShopping(db)).toHaveLength(1);
    expect(Object.keys(archive(db))).toEqual(Object.keys(before));
    expect(archive(db).stores).toEqual(before.stores);
  });

  it('gives a restored photo its place as cover; without its recipe it stays in the bin', () => {
    const id = fullRecipe();
    const before = archive(db);
    const cover = getRecipe(db, id)?.recipe.coverPhotoId ?? '';
    const bin = moveToTrash(db, 'photo', [cover]);
    expect(getRecipe(db, id)?.recipe.coverPhotoId).not.toBe(cover);
    expect(listTrash(db)[0]?.title).toBe('Sugo');
    restoreFromTrash(db, bin);
    expect(archive(db)).toEqual(before);

    const again = moveToTrash(db, 'photo', [cover]);
    moveToTrash(db, 'recipe', [id]);
    expect(restoreFromTrash(db, again)).toEqual({ restored: 0, kept: 1 });
    expect(listTrash(db)).toHaveLength(2);
  });

  it('drops links to what is gone by now instead of failing', () => {
    const store = addStore(db, 'Wochenmarkt');
    const stock = addInventoryItem(db, { name: 'Milch', storeId: store });
    const bin = moveToTrash(db, 'stock', [stock]);
    moveToTrash(db, 'store', [store]);
    expect(restoreFromTrash(db, bin)).toEqual({ restored: 1, kept: 0 });
    expect(listInventory(db)[0]?.storeId).toBeNull();
  });

  it('is emptied after 30 days, and only then names the photo files to delete', () => {
    const id = fullRecipe();
    const stock = addInventoryItem(db, { name: 'Milch' });
    moveToTrash(db, 'recipe', [id], { now: () => 0 });
    moveToTrash(db, 'stock', [stock], { now: () => 10 * DAY });
    expect(purgeExpired(db, 30 * DAY)).toEqual({ photoUris: [] });
    expect(purgeExpired(db, 30 * DAY + 1).photoUris.sort()).toEqual([
      'photos/cover.jpg',
      'photos/second.jpg',
      'photos/step.jpg',
    ]);
    expect(listTrash(db).map((entry) => entry.title)).toEqual(['Milch']);
    purgeTrash(db, [listTrash(db)[0]?.id ?? '']);
    expect(listTrash(db)).toEqual([]);
    expect(daysLeft(0, 29.5 * DAY)).toBe(1);
    expect(daysLeft(0, 0)).toBe(30);
  });

  it('travels in a backup with its photos', async () => {
    const id = fullRecipe();
    const before = archive(db);
    moveToTrash(db, 'recipe', [id]);
    const files = photoFilesToBackup(db).map((file) => file.name);
    expect(files.sort()).toEqual(['cover.jpg', 'second.jpg', 'step.jpg']);
    const zip = await createBackupZip(
      snapshot(db),
      new Map(files.map((name) => [name, new Uint8Array([1])])),
      { appVersion: '1' },
    );
    const other = await createTestDb();
    runSeed(other);
    restoreSnapshot(other, (await openBackupZip(zip)).data);
    restoreFromTrash(other, [listTrash(other)[0]?.id ?? '']);
    expect(archive(other)).toEqual(before);
    expect(other.select().from(photos).where(eq(photos.ownerId, id)).all()).toHaveLength(2);
  });
});

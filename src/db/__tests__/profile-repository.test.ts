/** @jest-environment node */
import {
  createBackupZip,
  openBackupZip,
  photoFilesToBackup,
  restoreSnapshot,
  snapshot,
} from '../backup/backup';
import {
  addTopRecipe,
  EMPTY_PROFILE,
  getProfile,
  listTopRecipeIds,
  removeTopRecipe,
  replaceTopRecipe,
  saveProfile,
  setProfilePhoto,
  setTopRecipes,
  TOP_LIMIT,
  type ProfileInput,
} from '../repositories/profile';
import { createRecipe } from '../repositories/recipes';
import { listTrash, moveToTrash, restoreFromTrash } from '../repositories/trash';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const FULL: ProfileInput = {
  name: 'Ada',
  about: 'Soup every day',
  homeCountry: 'DE',
  originCountry: 'IT',
  originPlaceId: 'it.sardegna',
  languages: ['de', 'it'],
  cuisines: ['cuisine.italian'],
  level: 'regular',
  nameOnPdf: true,
};

describe('profile', () => {
  let db: AppDb;
  const recipes = (n: number) =>
    Array.from({ length: n }, (_, i) => createRecipe(db, { title: `Recipe ${i}` }));
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('is empty at first and keeps every field, trimmed', () => {
    expect(getProfile(db)).toEqual({ ...EMPTY_PROFILE, photo: null });
    saveProfile(db, { ...FULL, name: ' Ada ' });
    expect(getProfile(db)).toEqual({ ...FULL, photo: null });
    saveProfile(db, { ...FULL, originCountry: null });
    expect(getProfile(db).originPlaceId).toBeNull();
  });

  it('has one photo and names the replaced file', () => {
    const photo = (path: string) => ({ path, width: 10, height: 10 });
    expect(setProfilePhoto(db, photo('photos/a.jpg'))).toBeNull();
    expect(setProfilePhoto(db, photo('photos/b.jpg'))).toBe('photos/a.jpg');
    expect(getProfile(db).photo?.uriLocal).toBe('photos/b.jpg');
    expect(setProfilePhoto(db, null)).toBe('photos/b.jpg');
    expect(getProfile(db).photo).toBeNull();
  });

  it('never takes an eleventh recipe silently', () => {
    const ids = recipes(TOP_LIMIT + 1);
    const last = ids[TOP_LIMIT] ?? '';
    expect(ids.map((id) => addTopRecipe(db, id))).toEqual([...Array(TOP_LIMIT).fill(true), false]);
    expect(listTopRecipeIds(db)).toEqual(ids.slice(0, TOP_LIMIT));
    replaceTopRecipe(db, ids[3] ?? '', last);
    expect(listTopRecipeIds(db)[3]).toBe(last);
    expect(listTopRecipeIds(db)).toHaveLength(TOP_LIMIT);
  });

  it('can be reordered and shortened', () => {
    const [a = '', b = '', c = ''] = recipes(3);
    setTopRecipes(db, [a, b, c]);
    setTopRecipes(db, [c, a, b, c]);
    expect(listTopRecipeIds(db)).toEqual([c, a, b]);
    removeTopRecipe(db, a);
    expect(listTopRecipeIds(db)).toEqual([c, b]);
  });

  it('a deleted recipe leaves the ten and comes back to its place', () => {
    const [a = '', b = '', c = ''] = recipes(3);
    setTopRecipes(db, [a, b, c]);
    const bin = moveToTrash(db, 'recipe', [b]);
    expect(listTopRecipeIds(db)).toEqual([a, c]);
    restoreFromTrash(db, bin);
    expect(listTopRecipeIds(db)).toEqual([a, b, c]);
  });

  it('a recipe that comes back to a full list stays out of it', () => {
    const ids = recipes(TOP_LIMIT + 1);
    const [first = ''] = ids;
    setTopRecipes(db, ids.slice(0, TOP_LIMIT));
    const bin = moveToTrash(db, 'recipe', [first]);
    addTopRecipe(db, ids[TOP_LIMIT] ?? '');
    restoreFromTrash(db, bin);
    expect(listTrash(db)).toEqual([]);
    expect(listTopRecipeIds(db)).toEqual(ids.slice(1));
  });

  it('travels to another phone in a backup, with its photo', async () => {
    saveProfile(db, FULL);
    setProfilePhoto(db, { path: 'photos/me.jpg', width: 10, height: 10 });
    const ids = recipes(2).reverse();
    setTopRecipes(db, ids);
    const files = photoFilesToBackup(db).map((file) => file.name);
    expect(files).toEqual(['me.jpg']);
    const settings = { avoidAllergens: 'nuts' };
    const zip = await createBackupZip(
      { ...snapshot(db), settings },
      new Map([['me.jpg', new Uint8Array([1])]]),
      { appVersion: '1' },
    );
    const other = await createTestDb();
    runSeed(other);
    const { data } = await openBackupZip(zip);
    restoreSnapshot(other, data);
    expect(data.settings).toEqual(settings);
    expect(getProfile(other)).toMatchObject({ ...FULL, photo: { uriLocal: 'photos/me.jpg' } });
    expect(listTopRecipeIds(other)).toEqual(ids);
  });
});

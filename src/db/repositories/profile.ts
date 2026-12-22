// The user's profile and their ten best recipes (Phase 12). Stays on the phone.
import { and, asc, count, eq } from 'drizzle-orm';

import { newId } from '@/lib/id';

import { photos, topRecipes, userProfile } from '../schema/tables';
import type { AppDb } from '../types';
import type { NewPhoto } from './photos';

const ME = 'me';
const OWNER = 'profile' as const;
export const TOP_LIMIT = 10;

type ProfileRow = typeof userProfile.$inferSelect;
export type ProfileInput = Omit<ProfileRow, 'id' | 'updatedAt'>;
export type ProfilePhoto = typeof photos.$inferSelect;
export type Profile = ProfileInput & { photo: ProfilePhoto | null };

export const EMPTY_PROFILE: ProfileInput = {
  name: '',
  about: '',
  homeCountry: null,
  originCountry: null,
  originPlaceId: null,
  languages: [],
  cuisines: [],
  level: null,
  nameOnPdf: false,
};

const ownPhoto = and(eq(photos.ownerType, OWNER), eq(photos.ownerId, ME));

/** The profile; every field is empty until the user fills it in. */
export function getProfile(db: AppDb): Profile {
  const row = db.select().from(userProfile).where(eq(userProfile.id, ME)).get();
  const photo = db.select().from(photos).where(ownPhoto).get() ?? null;
  if (!row) return { ...EMPTY_PROFILE, photo };
  const { id: _id, updatedAt: _updatedAt, ...input } = row;
  return { ...input, photo };
}

/** The name for shared PDFs; null unless the user switched it on. */
export function pdfAuthor(db: AppDb): string | null {
  const { name, nameOnPdf } = getProfile(db);
  return nameOnPdf && name ? name : null;
}

export function saveProfile(db: AppDb, input: ProfileInput, now: number = Date.now()): void {
  const values = {
    ...input,
    name: input.name.trim(),
    about: input.about.trim(),
    // A region belongs to its country.
    originPlaceId: input.originCountry ? input.originPlaceId : null,
    updatedAt: now,
  };
  db.insert(userProfile)
    .values({ id: ME, ...values })
    .onConflictDoUpdate({ target: userProfile.id, set: values })
    .run();
}

/** Sets or removes (null) the profile photo. Returns the old file, for the caller to delete. */
export function setProfilePhoto(
  db: AppDb,
  file: NewPhoto | null,
  now: number = Date.now(),
): string | null {
  return db.transaction((tx) => {
    const old = tx.select({ uri: photos.uriLocal }).from(photos).where(ownPhoto).get();
    tx.delete(photos).where(ownPhoto).run();
    if (file) {
      tx.insert(photos)
        .values({
          id: newId(),
          ownerType: OWNER,
          ownerId: ME,
          uriLocal: file.path,
          thumbUri: file.thumbPath ?? null,
          width: file.width,
          height: file.height,
          createdAt: now,
        })
        .run();
    }
    return old?.uri ?? null;
  });
}

/** Ids of the ten best recipes, best first. */
export const listTopRecipeIds = (db: Pick<AppDb, 'select'>): string[] =>
  db
    .select({ id: topRecipes.recipeId })
    .from(topRecipes)
    .orderBy(asc(topRecipes.sortOrder), asc(topRecipes.addedAt))
    .all()
    .map((row) => row.id);

/** Adds a recipe at the end. False when the list is full: the user then picks one to replace. */
export function addTopRecipe(db: AppDb, recipeId: string, now: number = Date.now()): boolean {
  const ids = listTopRecipeIds(db);
  if (ids.includes(recipeId)) return true;
  if (ids.length >= TOP_LIMIT) return false;
  setTopRecipes(db, [...ids, recipeId], now);
  return true;
}

export function removeTopRecipe(db: AppDb, recipeId: string): void {
  db.delete(topRecipes).where(eq(topRecipes.recipeId, recipeId)).run();
}

/** The new recipe takes the place of the old one. */
export function replaceTopRecipe(
  db: AppDb,
  oldId: string,
  newRecipeId: string,
  now: number = Date.now(),
): void {
  const ids = listTopRecipeIds(db);
  if (ids.includes(newRecipeId)) return;
  setTopRecipes(
    db,
    ids.map((id) => (id === oldId ? newRecipeId : id)),
    now,
  );
}

/** The whole list in its new order. */
export function setTopRecipes(db: AppDb, ids: readonly string[], now: number = Date.now()): void {
  const unique = [...new Set(ids)].slice(0, TOP_LIMIT);
  db.transaction((tx) => {
    tx.delete(topRecipes).run();
    if (unique.length === 0) return;
    tx.insert(topRecipes)
      .values(unique.map((recipeId, sortOrder) => ({ recipeId, sortOrder, addedAt: now })))
      .run();
  });
}

/** After a restore from the bin: with more than ten, the one that came back is left out. */
export function keepTopTen(db: AppDb, restoredId: string): void {
  const total = db.select({ n: count() }).from(topRecipes).get()?.n ?? 0;
  if (total > TOP_LIMIT) removeTopRecipe(db, restoredId);
}

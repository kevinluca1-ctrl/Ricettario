import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { newId } from '@/lib/id';
import { photos, recipes, recipeSteps } from '../schema/tables';
import type { PhotoSource } from '../schema/types';
import type { AppDb } from '../types';

export type PhotoCrop = { x: number; y: number; w: number; h: number };

export type NewPhoto = {
  path: string;
  /** List thumbnail, when one was made already. */
  thumbPath?: string | null;
  width: number | null;
  height: number | null;
  crop?: PhotoCrop | null;
  /** Leave out for the user's own photos. */
  attribution?: PhotoAttribution;
};

/** Credit for a photo that is not the user's own (docs/SOURCES.md). */
export type PhotoAttribution = {
  source: Exclude<PhotoSource, 'own'>;
  license: string | null;
  licenseUrl: string | null;
  author: string | null;
  sourceUrl: string | null;
};

/** The credit of a saved photo, to carry along when it is copied (e.g. to a variant). */
export function photoAttribution(row: {
  source: PhotoSource;
  license: string | null;
  licenseUrl: string | null;
  author: string | null;
  sourceUrl: string | null;
}): PhotoAttribution | undefined {
  if (row.source === 'own') return undefined;
  const { source, license, licenseUrl, author, sourceUrl } = row;
  return { source, license, licenseUrl, author, sourceUrl };
}

function cropColumns(crop: PhotoCrop | null | undefined) {
  return {
    cropX: crop?.x ?? null,
    cropY: crop?.y ?? null,
    cropW: crop?.w ?? null,
    cropH: crop?.h ?? null,
  };
}

/** Saves (or clears with null) the display crop of a photo. The file is not changed. */
export function setPhotoCrop(db: AppDb, photoId: string, crop: PhotoCrop | null): void {
  db.update(photos).set(cropColumns(crop)).where(eq(photos.id, photoId)).run();
}

/** The stored crop of a photo row, or null for the centred default. */
export function photoCrop(row: {
  cropX: number | null;
  cropY: number | null;
  cropW: number | null;
  cropH: number | null;
}): PhotoCrop | null {
  const { cropX: x, cropY: y, cropW: w, cropH: h } = row;
  return x === null || y === null || w === null || h === null ? null : { x, y, w, h };
}

function recipePhotos(db: AppDb, recipeId: string) {
  return db
    .select()
    .from(photos)
    .where(and(eq(photos.ownerType, 'recipe'), eq(photos.ownerId, recipeId)))
    .orderBy(asc(photos.orderIndex), asc(photos.createdAt))
    .all();
}

/** Adds photos at the end. The first photo of a recipe becomes its cover. */
export function addRecipePhotos(
  db: AppDb,
  recipeId: string,
  files: readonly NewPhoto[],
  now: () => number = Date.now,
): string[] {
  if (files.length === 0) return [];
  return db.transaction((tx) => {
    const recipe = tx
      .select({ coverPhotoId: recipes.coverPhotoId })
      .from(recipes)
      .where(eq(recipes.id, recipeId))
      .get();
    if (!recipe) throw new Error(`Recipe not found: ${recipeId}`);

    const last = tx
      .select({ max: sql<number | null>`max(${photos.orderIndex})` })
      .from(photos)
      .where(and(eq(photos.ownerType, 'recipe'), eq(photos.ownerId, recipeId)))
      .get();
    const start = (last?.max ?? -1) + 1;
    const createdAt = now();
    const ids = files.map(() => newId());
    tx.insert(photos)
      .values(
        files.map((file, index) => ({
          id: ids[index] ?? newId(),
          ownerType: 'recipe' as const,
          ownerId: recipeId,
          uriLocal: file.path,
          thumbUri: file.thumbPath ?? null,
          width: file.width,
          height: file.height,
          ...cropColumns(file.crop),
          ...(file.attribution ?? { source: 'own' as const }),
          orderIndex: start + index,
          createdAt,
        })),
      )
      .run();
    if (!recipe.coverPhotoId && ids[0]) {
      tx.update(recipes).set({ coverPhotoId: ids[0] }).where(eq(recipes.id, recipeId)).run();
    }
    return ids;
  });
}

/** Adds photos at the end of one preparation step, each with its credit. */
export function addStepPhotos(
  db: AppDb,
  stepId: string,
  files: readonly NewPhoto[],
  now: () => number = Date.now,
): string[] {
  if (files.length === 0) return [];
  return db.transaction((tx) => {
    const step = tx
      .select({ id: recipeSteps.id })
      .from(recipeSteps)
      .where(eq(recipeSteps.id, stepId))
      .get();
    if (!step) throw new Error(`Step not found: ${stepId}`);
    const last = tx
      .select({ max: sql<number | null>`max(${photos.orderIndex})` })
      .from(photos)
      .where(and(eq(photos.ownerType, 'step'), eq(photos.ownerId, stepId)))
      .get();
    const start = (last?.max ?? -1) + 1;
    const createdAt = now();
    const ids = files.map(() => newId());
    tx.insert(photos)
      .values(
        files.map((file, index) => ({
          id: ids[index] ?? newId(),
          ownerType: 'step' as const,
          ownerId: stepId,
          uriLocal: file.path,
          thumbUri: file.thumbPath ?? null,
          width: file.width,
          height: file.height,
          ...cropColumns(file.crop),
          ...(file.attribution ?? { source: 'own' as const }),
          orderIndex: start + index,
          createdAt,
        })),
      )
      .run();
    return ids;
  });
}

/**
 * Makes a photo the cover and moves it to the front, so the cover is always the first photo
 * (found on the phone: the chosen cover stayed at its old place in the strip). The others keep
 * their order.
 */
export function setCoverPhoto(db: AppDb, recipeId: string, photoId: string): void {
  db.transaction((tx) => {
    const all = recipePhotos(tx, recipeId);
    if (!all.some((photo) => photo.id === photoId)) {
      throw new Error(`Photo ${photoId} does not belong to recipe ${recipeId}`);
    }
    const ordered = [photoId, ...all.map((photo) => photo.id).filter((id) => id !== photoId)];
    reorderRecipePhotos(tx, recipeId, ordered);
  });
}

/**
 * Removes a recipe photo. If it was the cover, the next photo takes over.
 * Returns the stored file path so the caller can delete the file.
 */
export function deleteRecipePhoto(db: AppDb, photoId: string): string | null {
  return db.transaction((tx) => {
    const photo = tx.select().from(photos).where(eq(photos.id, photoId)).get();
    if (!photo) return null;
    tx.delete(photos).where(eq(photos.id, photoId)).run();
    if (photo.ownerType === 'recipe') {
      const recipe = tx
        .select({ coverPhotoId: recipes.coverPhotoId })
        .from(recipes)
        .where(eq(recipes.id, photo.ownerId))
        .get();
      if (recipe?.coverPhotoId === photoId) {
        const next = recipePhotos(tx, photo.ownerId)[0]?.id ?? null;
        tx.update(recipes).set({ coverPhotoId: next }).where(eq(recipes.id, photo.ownerId)).run();
      }
    }
    return photo.uriLocal;
  });
}

/**
 * New order for a recipe's photos, given as the full list of ids. The first one becomes the
 * cover: the cover is always the first photo. Photos missing from the list keep their relative
 * order after the listed ones.
 */
export function reorderRecipePhotos(
  db: AppDb,
  recipeId: string,
  orderedIds: readonly string[],
): void {
  db.transaction((tx) => {
    const known = recipePhotos(tx, recipeId).map((photo) => photo.id);
    const listed = orderedIds.filter(
      (id, index) => known.includes(id) && orderedIds.indexOf(id) === index,
    );
    const ids = [...listed, ...known.filter((id) => !listed.includes(id))];
    ids.forEach((id, index) => {
      tx.update(photos)
        .set({ orderIndex: index })
        .where(and(eq(photos.id, id), eq(photos.ownerType, 'recipe'), eq(photos.ownerId, recipeId)))
        .run();
    });
    const first = ids[0];
    if (first)
      tx.update(recipes).set({ coverPhotoId: first }).where(eq(recipes.id, recipeId)).run();
  });
}

/** Photos that still need a list thumbnail, oldest first. */
export function listPhotosWithoutThumbnail(
  db: AppDb,
  limit = 20,
): { id: string; uriLocal: string; width: number | null; height: number | null }[] {
  return db
    .select({
      id: photos.id,
      uriLocal: photos.uriLocal,
      width: photos.width,
      height: photos.height,
    })
    .from(photos)
    .where(isNull(photos.thumbUri))
    .orderBy(asc(photos.createdAt))
    .limit(limit)
    .all();
}

export function setPhotoThumbnail(db: AppDb, photoId: string, thumbPath: string): void {
  db.update(photos).set({ thumbUri: thumbPath }).where(eq(photos.id, photoId)).run();
}

/** Every photo with its file paths, to check the files on disk. */
export function listPhotoFiles(
  db: AppDb,
): { id: string; uriLocal: string; thumbUri: string | null }[] {
  return db
    .select({ id: photos.id, uriLocal: photos.uriLocal, thumbUri: photos.thumbUri })
    .from(photos)
    .all();
}

/** Forgets thumbnails, so the background job makes them again. */
export function clearPhotoThumbnails(db: AppDb, photoIds: readonly string[]): void {
  for (const id of photoIds) {
    db.update(photos).set({ thumbUri: null }).where(eq(photos.id, id)).run();
  }
}

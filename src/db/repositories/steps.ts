// Preparation steps and their photos (photos.owner_type = 'step'). Step ids stay
// stable across edits, so the photos linked to a step stay attached to it.
import { and, asc, eq, inArray } from 'drizzle-orm';

import type { RecipeStepInput, StepPhotoInput } from '@/features/recipes/schema';
import { newId } from '@/lib/id';
import { photos, recipeSteps } from '../schema/tables';
import type { AppDb } from '../types';
import { photoAttribution } from './photos';

type PhotoRow = typeof photos.$inferSelect;
type NewPhotoRow = typeof photos.$inferInsert;

export type RecipeStepWithPhotos = typeof recipeSteps.$inferSelect & { photos: PhotoRow[] };

/** Rows per insert, well below SQLite's limit of bound parameters. */
const PHOTO_BATCH = 30;

function stepIdsOf(db: AppDb, recipeId: string): string[] {
  return db
    .select({ id: recipeSteps.id })
    .from(recipeSteps)
    .where(eq(recipeSteps.recipeId, recipeId))
    .all()
    .map((row) => row.id);
}

function photosOfSteps(db: AppDb, stepIds: readonly string[]): PhotoRow[] {
  if (stepIds.length === 0) return [];
  return db
    .select()
    .from(photos)
    .where(and(eq(photos.ownerType, 'step'), inArray(photos.ownerId, [...stepIds])))
    .orderBy(asc(photos.orderIndex), asc(photos.createdAt))
    .all();
}

/** The steps of a recipe in order, each with its photos in order. */
export function getStepsWithPhotos(db: AppDb, recipeId: string): RecipeStepWithPhotos[] {
  const steps = db
    .select()
    .from(recipeSteps)
    .where(eq(recipeSteps.recipeId, recipeId))
    .orderBy(asc(recipeSteps.orderIndex))
    .all();
  const byStep = new Map<string, PhotoRow[]>();
  for (const photo of photosOfSteps(
    db,
    steps.map((step) => step.id),
  )) {
    const list = byStep.get(photo.ownerId) ?? [];
    list.push(photo);
    byStep.set(photo.ownerId, list);
  }
  return steps.map((step) => ({ ...step, photos: byStep.get(step.id) ?? [] }));
}

/** A saved step photo as form input (used to edit a recipe). */
export function toStepPhotoInput(row: PhotoRow): StepPhotoInput {
  const attribution = photoAttribution(row);
  return {
    id: row.id,
    path: row.uriLocal,
    thumbPath: row.thumbUri,
    width: row.width,
    height: row.height,
    ...(attribution ? { attribution } : {}),
  };
}

/**
 * Replaces the steps of a recipe and their photos. A step keeps its id when the input
 * carries one of this recipe's step ids; saved photos keep their row (id, crop,
 * thumbnail). Returns the files of photos that are no longer used, for the caller to
 * delete after the transaction. Run inside a transaction.
 */
export function replaceSteps(
  db: AppDb,
  recipeId: string,
  steps: readonly RecipeStepInput[],
  now: number,
): string[] {
  const oldStepIds = stepIdsOf(db, recipeId);
  const oldPhotos = new Map(photosOfSteps(db, oldStepIds).map((row) => [row.id, row]));
  if (oldStepIds.length > 0) {
    db.delete(photos)
      .where(and(eq(photos.ownerType, 'step'), inArray(photos.ownerId, oldStepIds)))
      .run();
    db.delete(recipeSteps).where(eq(recipeSteps.recipeId, recipeId)).run();
  }

  const reusableSteps = new Set(oldStepIds);
  const usedPhotoIds = new Set<string>();
  const photoRows: NewPhotoRow[] = [];
  const stepRows = steps.map(({ id, photos: stepPhotos, ...columns }, index) => {
    const stepId = id && reusableSteps.delete(id) ? id : newId();
    stepPhotos.forEach((photo, order) => {
      const saved = photo.id && !usedPhotoIds.has(photo.id) ? oldPhotos.get(photo.id) : undefined;
      if (saved) {
        usedPhotoIds.add(saved.id);
        photoRows.push({ ...saved, ownerId: stepId, orderIndex: order });
      } else {
        photoRows.push({
          id: newId(),
          ownerType: 'step',
          ownerId: stepId,
          uriLocal: photo.path,
          thumbUri: photo.thumbPath,
          width: photo.width,
          height: photo.height,
          orderIndex: order,
          createdAt: now,
          ...(photo.attribution ?? { source: 'own' as const }),
        });
      }
    });
    return { id: stepId, recipeId, ...columns, orderIndex: index };
  });

  if (stepRows.length > 0) db.insert(recipeSteps).values(stepRows).run();
  for (let start = 0; start < photoRows.length; start += PHOTO_BATCH) {
    db.insert(photos)
      .values(photoRows.slice(start, start + PHOTO_BATCH))
      .run();
  }

  const inUse = new Set(photoRows.map((row) => row.uriLocal));
  return [...oldPhotos.values()]
    .filter((row) => !usedPhotoIds.has(row.id) && !inUse.has(row.uriLocal))
    .map((row) => row.uriLocal);
}

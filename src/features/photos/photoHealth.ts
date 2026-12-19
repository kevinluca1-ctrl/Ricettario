import { clearPhotoThumbnails, listPhotoFiles } from '@/db/repositories/photos';
import type { AppDb } from '@/db/types';

/** Says whether a stored photo path has a file (injected so tests need no file system). */
export type PhotoFileExists = (stored: string) => boolean;

export type PhotoHealth = {
  total: number;
  /** Photo rows whose full photo file is gone (nothing can show them). */
  photoMissing: number;
  /** Photos that have no list thumbnail yet; the background job makes them. */
  thumbnailPending: number;
  /** Photos whose thumbnail is recorded but its file is gone; they show blank in lists. */
  thumbnailFileMissing: number;
};

export function photoHealth(db: AppDb, exists: PhotoFileExists): PhotoHealth {
  const rows = listPhotoFiles(db);
  return {
    total: rows.length,
    photoMissing: rows.filter((row) => !exists(row.uriLocal)).length,
    thumbnailPending: rows.filter((row) => row.thumbUri === null).length,
    thumbnailFileMissing: rows.filter((row) => row.thumbUri !== null && !exists(row.thumbUri))
      .length,
  };
}

/**
 * Forgets thumbnails whose file is gone (a restore, a cleared cache, an interrupted write),
 * so the background job makes them again. Returns how many were forgotten.
 */
export function repairThumbnails(db: AppDb, exists: PhotoFileExists): number {
  const broken = listPhotoFiles(db).filter((row) => row.thumbUri !== null && !exists(row.thumbUri));
  clearPhotoThumbnails(
    db,
    broken.map((row) => row.id),
  );
  return broken.length;
}

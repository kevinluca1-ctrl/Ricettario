import { useEffect, useRef } from 'react';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { listPhotosWithoutThumbnail, setPhotoThumbnail } from '@/db/repositories/photos';
import type { AppDb } from '@/db/types';
import { createThumbnail, photoFileExists } from '@/lib/photoFiles';
import { repairThumbnails, type PhotoFileExists } from './photoHealth';
import { usePhotoFilesRevision } from './photoFilesRevision';

type MakeThumbnail = (
  stored: string,
  size: { width: number | null; height: number | null },
) => Promise<string>;

const BATCH = 20;
// Read further than one batch, so photos that failed do not block the rest.
const LOOKAHEAD = 200;

function pendingPhotos(db: AppDb) {
  return listPhotosWithoutThumbnail(db, LOOKAHEAD);
}

/**
 * Makes list thumbnails for photos that have none: photos from before thumbnails
 * existed, variant copies and restored backups. Works in small batches in the
 * background and writes each batch in one go, so the list refreshes once per batch.
 * A photo that cannot be read is skipped until the photo files change (a restore).
 */
export function useThumbnailBackfill(
  make: MakeThumbnail = createThumbnail,
  exists: PhotoFileExists = photoFileExists,
): void {
  const pending = useDbQuery(pendingPhotos);
  const mutate = useDbMutation();
  const filesRevision = usePhotoFilesRevision();
  // Keyed by files revision: after a restore every photo gets another try.
  const failed = useRef(new Set<string>());

  // At every start and after every restore: a thumbnail whose file is gone is forgotten, so
  // it is made again instead of showing blank in the list for good.
  useEffect(() => {
    mutate((db) => repairThumbnails(db, exists));
  }, [filesRevision, exists, mutate]);

  useEffect(() => {
    const key = (id: string) => `${filesRevision}:${id}`;
    const todo = pending.filter((photo) => !failed.current.has(key(photo.id))).slice(0, BATCH);
    if (todo.length === 0) return;
    let cancelled = false;
    (async () => {
      const made: { id: string; path: string }[] = [];
      for (const photo of todo) {
        if (cancelled) return;
        try {
          made.push({ id: photo.id, path: await make(photo.uriLocal, photo) });
        } catch {
          failed.current.add(key(photo.id));
        }
      }
      if (cancelled || made.length === 0) return;
      mutate((db) =>
        db.transaction((tx) => {
          for (const { id, path } of made) setPhotoThumbnail(tx, id, path);
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [pending, mutate, make, filesRevision]);
}

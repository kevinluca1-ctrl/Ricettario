import { File, Paths } from 'expo-file-system';

import type { PhotoAttribution } from '@/db/repositories/photos';
import { newId } from '@/lib/id';
import { deletePhotoFiles, importPhoto, importPhotoRow, type StoredPhoto } from '@/lib/photoFiles';
import { userAgent } from '@/features/suggestions/online/wikidataClient';

import type { StepPhotoPlanItem } from './coverPhoto';

type CreditedPhoto = StoredPhoto & { attribution: PhotoAttribution };

/** Loads a website image to a temporary file for `read`, and removes the file again. */
async function withDownload<T>(url: string, read: (uri: string) => Promise<T>): Promise<T> {
  const target = new File(Paths.cache, `import-${newId()}`);
  const downloaded = await File.downloadFileAsync(url, target, {
    headers: { 'User-Agent': userAgent() },
  });
  try {
    return await read(downloaded.uri);
  } finally {
    if (downloaded.exists) downloaded.delete();
  }
}

/** Downloads the website photo into app storage (shrunk, JPEG, thumbnail), with its credit. */
export async function downloadCoverPhoto(
  url: string,
  attribution: PhotoAttribution,
): Promise<CreditedPhoto> {
  const stored = await withDownload(url, (uri) => importPhoto(uri));
  return { ...stored, attribution };
}

/** Steps loaded at the same time: quick, and still polite to the website. */
const PARALLEL = 3;

/**
 * Loads the photos of an import and hands them over step by step, each step in its order. A
 * photo that cannot be loaded is counted and left out. Once `stopped` says so nothing more is
 * loaded or handed over.
 */
export async function loadStepPhotos(
  plan: readonly StepPhotoPlanItem[],
  save: (stepId: string, photos: CreditedPhoto[]) => void,
  options: { onLoaded?: (photos: number) => void; stopped?: () => boolean } = {},
): Promise<{ failed: number }> {
  const waiting = [...plan];
  let failed = 0;
  const work = async () => {
    for (let item = waiting.shift(); item; item = waiting.shift()) {
      const stored: StoredPhoto[] = [];
      for (const picture of item.pictures) {
        if (options.stopped?.()) break;
        try {
          stored.push(
            ...(await withDownload(picture.url, (uri) => importPhotoRow(uri, picture.photos))),
          );
        } catch {
          failed += picture.photos;
        }
        options.onLoaded?.(picture.photos);
      }
      const { attribution, stepId } = item;
      try {
        if (options.stopped?.()) throw new Error('stopped');
        if (stored.length > 0)
          save(
            stepId,
            stored.map((photo) => ({ ...photo, attribution })),
          );
      } catch {
        // Stopped, or the step is gone: no file may stay behind without its row.
        deletePhotoFiles(stored.map((photo) => photo.path));
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return { failed };
}

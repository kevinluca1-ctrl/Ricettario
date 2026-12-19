import { File, Paths } from 'expo-file-system';

import type { PhotoAttribution } from '@/db/repositories/photos';
import { newId } from '@/lib/id';
import { importPhoto, type StoredPhoto } from '@/lib/photoFiles';
import { userAgent } from '@/features/suggestions/online/wikidataClient';

/** Downloads the website photo into app storage (shrunk, JPEG, thumbnail), with its credit. */
export async function downloadCoverPhoto(
  url: string,
  attribution: PhotoAttribution,
): Promise<StoredPhoto & { attribution: PhotoAttribution }> {
  const target = new File(Paths.cache, `import-${newId()}`);
  const downloaded = await File.downloadFileAsync(url, target, {
    headers: { 'User-Agent': userAgent() },
  });
  try {
    const stored = await importPhoto(downloaded.uri);
    return { ...stored, attribution };
  } finally {
    if (downloaded.exists) downloaded.delete();
  }
}

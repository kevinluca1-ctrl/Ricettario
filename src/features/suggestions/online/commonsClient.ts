// Network side of Commons photo suggestions: find the item's image, read its license,
// keep the answer, download the chosen photo into the app.
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

import type { PhotoAttribution } from '@/db/repositories/photos';
import { readLookup, writeLookup } from '@/db/repositories/onlineLookups';
import type { AppDb } from '@/db/types';
import { importPhoto, type StoredPhoto } from '@/lib/photoFiles';
import { newId } from '@/lib/id';

import {
  imageInfoUrl,
  itemImageUrl,
  parseImageInfo,
  parseItemImage,
  type CommonsPhoto,
} from './commons';
import { fetchJson, TIMEOUT_MS, userAgent, type FetchJson } from './wikidataClient';

/**
 * The photo Commons offers for a Wikidata item, or null when there is none that may be
 * reused. Throws on network errors and time-outs.
 */
export async function findCommonsPhoto(
  itemId: string,
  options: { fetch?: FetchJson; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<CommonsPhoto | null> {
  const get = options.fetch ?? fetchJson;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort);
  try {
    const file = parseItemImage(await get(itemImageUrl(itemId), controller.signal));
    if (!file) return null;
    return parseImageInfo(await get(imageInfoUrl(file), controller.signal));
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

const key = (itemId: string) => `commons:${itemId}`;

const savedSchema = z.object({
  photo: z
    .object({
      downloadUrl: z.string(),
      width: z.number(),
      height: z.number(),
      attribution: z.object({
        source: z.literal('wikimedia'),
        license: z.string().nullable(),
        licenseUrl: z.string().nullable(),
        author: z.string().nullable(),
        sourceUrl: z.string().nullable(),
      }),
    })
    .nullable(),
});

/**
 * The saved answer: a photo, null for "Commons has none", undefined when the item was
 * not looked up (recently).
 */
export function savedCommonsPhoto(db: AppDb, itemId: string): CommonsPhoto | null | undefined {
  const payload = readLookup(db, key(itemId));
  if (payload === null) return undefined;
  try {
    const result = savedSchema.safeParse(JSON.parse(payload));
    return result.success ? result.data.photo : undefined;
  } catch {
    return undefined;
  }
}

export function saveCommonsPhoto(db: AppDb, itemId: string, photo: CommonsPhoto | null): void {
  writeLookup(db, key(itemId), JSON.stringify({ photo }));
}

/** Headers for loading Commons images, also for the preview (Wikimedia asks for a contact). */
export function imageHeaders(): Record<string, string> {
  return { 'User-Agent': userAgent(), 'Api-User-Agent': userAgent() };
}

/**
 * Downloads the photo, then stores it like a gallery photo (shrunk, JPEG, thumbnail).
 * Returns it with its credit, ready for `addRecipePhotos`.
 */
export async function downloadCommonsPhoto(
  photo: CommonsPhoto,
): Promise<StoredPhoto & { attribution: PhotoAttribution }> {
  const target = new File(Paths.cache, `commons-${newId()}`);
  const downloaded = await File.downloadFileAsync(photo.downloadUrl, target, {
    headers: imageHeaders(),
  });
  try {
    const stored = await importPhoto(downloaded.uri, { width: photo.width, height: photo.height });
    return { ...stored, attribution: photo.attribution };
  } finally {
    if (downloaded.exists) downloaded.delete();
  }
}

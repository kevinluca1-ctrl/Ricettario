// Network side of "Browse web". Wikimedia Commons is asked first; Openverse allows only 10
// searches a day without an account, so it is asked once, and only when Commons has few.
import { z } from 'zod';

import { readLookup, writeLookup } from '@/db/repositories/onlineLookups';
import type { AppDb } from '@/db/types';
import {
  commonsByNameUrl,
  commonsSearchUrl,
  parseCommonsSearch,
} from '@/features/suggestions/online/commons';
import { userAgent } from '@/features/suggestions/online/wikidataClient';

import {
  mergeWebPhotos,
  parseWebPhotos,
  WEB_PHOTO_PAGE_SIZE,
  webPhotoQueries,
  webPhotoSearchUrl,
  type WebPhoto,
} from './webPhotos';

const TIMEOUT_MS = 8_000;
/** Pause before Commons is asked again after "too busy". */
const BUSY_PAUSE_MS = 2_000;
/** With this many photos no further search is made. */
const ENOUGH = 12;

type Options = { wait?: (ms: number) => Promise<void> };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function getJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const agent = userAgent();
    const response = await fetcher(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': agent, 'Api-User-Agent': agent },
    });
    if (!response.ok) throw new Error(`Photo search answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function askCommons(url: string, fetcher: typeof fetch): Promise<WebPhoto[]> {
  const found = parseCommonsSearch(await getJson(url, fetcher));
  if (!found) throw new Error('Commons is busy');
  return found.map(({ fileName, ...photo }) => ({ id: `commons:${fileName}`, ...photo }));
}

/**
 * Free-licensed photos for a recipe title. The searches (the plain dish, its local name, a
 * shorter version) run one after the other and stop at enough photos, because both services
 * refuse bursts. Throws only when no search answered at all.
 */
export async function searchWebPhotos(
  title: string,
  fetcher: typeof fetch = fetch,
  { wait = pause }: Options = {},
): Promise<WebPhoto[]> {
  const queries = webPhotoQueries(title);
  const first = queries[0];
  if (!first) throw new Error('Search text too short');
  const lists: WebPhoto[][] = [];
  const enough = () => mergeWebPhotos(lists).length >= ENOUGH;
  let failure: unknown = null;
  /** Adds what one request finds; false when it was refused or broke. */
  const add = async (find: () => Promise<WebPhoto[]>): Promise<boolean> => {
    try {
      lists.push(await find());
      return true;
    } catch (error) {
      failure = error;
      return false;
    }
  };
  const search = (q: string) => askCommons(commonsSearchUrl(q, WEB_PHOTO_PAGE_SIZE), fetcher);

  let searchable = true;
  for (const { q } of queries) {
    searchable = await add(() => search(q));
    if (!searchable || enough()) break;
  }
  if (!searchable) {
    const plain = (queries.find((query) => !query.category) ?? first).q;
    await add(async () => {
      const named = await askCommons(commonsByNameUrl(plain, WEB_PHOTO_PAGE_SIZE), fetcher);
      // No file with this name does not mean that there is no photo of the dish.
      if (named.length === 0) throw failure;
      return named;
    });
    if (!enough()) {
      await wait(BUSY_PAUSE_MS);
      await add(() => search(plain));
    }
  }
  if (!enough()) {
    const url = webPhotoSearchUrl(first.q, { category: first.category });
    await add(async () => parseWebPhotos(await getJson(url, fetcher)));
  }
  if (lists.length === 0) throw failure;
  return mergeWebPhotos(lists);
}

const lookupKey = (title: string) =>
  `web-photos:${title.trim().replace(/\s+/g, ' ').toLowerCase()}`;

const savedSchema = z.array(
  z.object({
    id: z.string(),
    thumbUrl: z.string(),
    downloadUrl: z.string(),
    attribution: z.object({
      source: z.enum(['wikimedia', 'import']),
      license: z.string().nullable(),
      licenseUrl: z.string().nullable(),
      author: z.string().nullable(),
      sourceUrl: z.string().nullable(),
    }),
  }),
);

/** The photos found for this title before, or null: opening the dialog again asks nobody. */
export function savedWebPhotos(db: AppDb, title: string): WebPhoto[] | null {
  const payload = readLookup(db, lookupKey(title));
  if (payload === null) return null;
  try {
    const result = savedSchema.safeParse(JSON.parse(payload));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Keeps a full result. A short or empty one is not kept: a service may have been busy. */
export function saveWebPhotos(db: AppDb, title: string, photos: readonly WebPhoto[]): void {
  if (photos.length >= ENOUGH) writeLookup(db, lookupKey(title), JSON.stringify(photos));
}

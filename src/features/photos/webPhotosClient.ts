import { userAgent } from '@/features/suggestions/online/wikidataClient';

import {
  mergeWebPhotos,
  parseWebPhotos,
  webPhotoQueries,
  webPhotoSearchUrl,
  type WebPhoto,
} from './webPhotos';

const TIMEOUT_MS = 10_000;

/**
 * Free-licensed photos for a recipe title. Several searches run side by side (the plain dish,
 * its local name, a shorter version) and are merged, so a long or odd title still finds
 * photos. Throws on network errors and time-outs only when no search answered at all.
 */
export async function searchWebPhotos(
  title: string,
  fetcher: typeof fetch = fetch,
): Promise<WebPhoto[]> {
  const queries = webPhotoQueries(title);
  if (queries.length === 0) throw new Error('Search text too short');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const answers = await Promise.allSettled(
      queries.map(async ({ q, category }) => {
        const response = await fetcher(webPhotoSearchUrl(q, { category }), {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': userAgent() },
        });
        if (!response.ok) throw new Error(`Photo search answered ${response.status}`);
        return parseWebPhotos(await response.json());
      }),
    );
    const lists = answers.flatMap((answer) =>
      answer.status === 'fulfilled' ? [answer.value] : [],
    );
    if (lists.length === 0) {
      const failure = answers.find((answer) => answer.status === 'rejected');
      throw failure?.status === 'rejected' ? failure.reason : new Error('Photo search failed');
    }
    return mergeWebPhotos(lists);
  } finally {
    clearTimeout(timer);
  }
}

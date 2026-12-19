import { userAgent } from '@/features/suggestions/online/wikidataClient';

import { parseWebPhotos, webPhotoSearchUrl, type WebPhoto } from './webPhotos';

const TIMEOUT_MS = 10_000;

/** Free-licensed photos for a recipe title. Throws on network errors and time-outs. */
export async function searchWebPhotos(
  title: string,
  fetcher: typeof fetch = fetch,
): Promise<WebPhoto[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(webPhotoSearchUrl(title), {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': userAgent() },
    });
    if (!response.ok) throw new Error(`Photo search answered ${response.status}`);
    return parseWebPhotos(await response.json());
  } finally {
    clearTimeout(timer);
  }
}

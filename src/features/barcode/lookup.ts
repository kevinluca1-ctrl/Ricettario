// Network side of the barcode lookup: one request, a time limit, no account, no key.
import { parseProduct, productUrl, type ProductDraft } from './product';
import type { LookupRegion } from './regions';
import type { Language } from '@/i18n/languages';

export const LOOKUP_TIMEOUT_MS = 6000;

export type LookupResult =
  { status: 'found'; product: ProductDraft } | { status: 'unknown' } | { status: 'offline' };

export type Fetcher = (
  url: string,
  signal: AbortSignal,
) => Promise<{ status: number; json: () => Promise<unknown> }>;

const defaultFetch: Fetcher = (url, signal) =>
  fetch(url, {
    signal,
    // A generic client name: nothing about the user or the project goes out.
    headers: { Accept: 'application/json', 'User-Agent': 'RecipeApp/1.0 (barcode lookup)' },
  });

/**
 * Asks Open Food Facts about a barcode. A 404 or an empty answer is "unknown" (the user then
 * types the product once and the app remembers it); a timeout or no network is "offline".
 */
export async function lookupBarcode(
  code: string,
  region: LookupRegion,
  language: Language,
  fetcher: Fetcher = defaultFetch,
): Promise<LookupResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const response = await fetcher(productUrl(code, region, language), controller.signal);
    if (response.status === 404) return { status: 'unknown' };
    if (response.status !== 200) return { status: 'offline' };
    const product = parseProduct(await response.json(), language);
    return product ? { status: 'found', product } : { status: 'unknown' };
  } catch {
    return { status: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

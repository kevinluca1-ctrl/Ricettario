// Network side of the Wikidata lookup: two requests, a time limit and the saved answers.
import Constants from 'expo-constants';
import { z } from 'zod';

import { readLookup, writeLookup } from '@/db/repositories/onlineLookups';
import type { AppDb } from '@/db/types';
import type { Language } from '@/i18n/languages';

import { normalizeName } from '../match';
import { detailsUrl, parseDetails, parseSearch, searchUrl, type WikidataDish } from './wikidata';

/** Wikimedia refuses clients without a way to reach whoever runs them (docs/SOURCES.md, Q1). */
export const CONTACT = 'https://github.com/kevinluca1-ctrl/Ricettario';
export const TIMEOUT_MS = 5000;

export function userAgent(): string {
  return `Ricettario/${Constants.expoConfig?.version ?? '0'} (${CONTACT})`;
}

export type FetchJson = (url: string, signal: AbortSignal) => Promise<unknown>;

/** Plain fetch with the contact header. Fails on any status but 200. */
export const fetchJson: FetchJson = async (url, signal) => {
  const agent = userAgent();
  const response = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json, application/sparql-results+json',
      'User-Agent': agent,
      // Read by Wikimedia where a client cannot set User-Agent itself.
      'Api-User-Agent': agent,
    },
  });
  if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
  return response.json();
};

export function lookupKey(name: string, language: Language): string {
  return `wikidata:${language}:${normalizeName(name)}`;
}

/**
 * Searches Wikidata for a dish name. Throws on network errors and time-outs; an
 * answer with no food in it is an empty list.
 */
export async function searchWikidata(
  name: string,
  language: Language,
  options: { fetch?: FetchJson; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<WikidataDish[]> {
  const get = options.fetch ?? fetchJson;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort);
  try {
    const ids = parseSearch(await get(searchUrl(name, language), controller.signal));
    if (ids.length === 0) return [];
    return parseDetails(await get(detailsUrl(ids), controller.signal), ids);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

const savedSchema = z.array(
  z.object({
    id: z.string(),
    names: z.object({ de: z.string(), en: z.string(), it: z.string() }).partial(),
    aliases: z.array(z.string()),
    countryIsos: z.array(z.string()),
    image: z.string().nullable(),
  }),
);

/** The saved answer for this name, or null when it was not looked up (recently). */
export function savedWikidata(db: AppDb, name: string, language: Language): WikidataDish[] | null {
  const payload = readLookup(db, lookupKey(name, language));
  if (payload === null) return null;
  try {
    const result = savedSchema.safeParse(JSON.parse(payload));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveWikidata(
  db: AppDb,
  name: string,
  language: Language,
  dishes: readonly WikidataDish[],
): void {
  writeLookup(db, lookupKey(name, language), JSON.stringify(dishes));
}

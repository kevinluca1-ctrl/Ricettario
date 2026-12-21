// "Browse web": free-licensed photos for a recipe, found by its title in Openverse (an open
// search of Creative Commons and public domain images, no account or key). Pure: builds the
// request and reads the answer. Only the recipe title is sent. Docs: docs/SOURCES.md.
import { z } from 'zod';

import type { PhotoAttribution } from '@/db/repositories/photos';

const API = 'https://api.openverse.org/v1/images/';
/** Public domain, CC0, CC BY and CC BY-SA: reuse with credit, as for Commons photos. */
const LICENSES = 'cc0,pdm,by,by-sa';
/** Per search; several searches are merged, so the dialog shows up to `WEB_PHOTO_MAX`. */
export const WEB_PHOTO_PAGE_SIZE = 20;
export const WEB_PHOTO_MAX = 40;

/** Words that mark a copy of a recipe, not the dish: left out of what is searched. */
const COPY_MARKS = new Set([
  'optimized',
  'optimised',
  'optimiert',
  'ottimizzato',
  'variant',
  'variante',
  'copy',
  'kopie',
  'copia',
  'recipe',
  'rezept',
  'ricetta',
]);

/** Letters of the Latin script only: a search engine for photos does not need "红烧肉". */
function latinOnly(text: string): string {
  return text
    .replace(/[^\p{Script=Latin}\p{N}\s'’-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !COPY_MARKS.has(word.toLowerCase()))
    .join(' ');
}

/**
 * What to search for, best first. A title such as `Braised Pork Belly (Hong Shao Rou/红烧肉)
 * (optimized)` becomes the plain dish, its local name and a shorter version, so one odd title
 * does not leave the dialog empty. Pure; the same words are never searched twice.
 */
export function webPhotoQueries(title: string): { q: string; category: boolean }[] {
  const brackets = [...title.matchAll(/[(\[]([^)\]]*)[)\]]/g)].map((match) => match[1] ?? '');
  const main = latinOnly(title.replace(/[(\[][^)\]]*[)\]]/g, ' '));
  const words = main.split(' ').filter(Boolean);
  const queries: { q: string; category: boolean }[] = [];
  const add = (q: string, category: boolean) => {
    const text = q.trim().replace(/\s+/g, ' ').slice(0, 100);
    if (
      text.length >= 2 &&
      !queries.some((query) => query.q.toLowerCase() === text.toLowerCase())
    ) {
      queries.push({ q: text, category });
    }
  };
  if (main.length >= 2) {
    add(`${main} food`, true);
    add(main, false);
  }
  for (const inside of brackets) {
    const local = latinOnly(inside.split('/')[0] ?? '');
    if (local.split(' ').filter(Boolean).length >= 1) add(`${local} food`, false);
  }
  // The last words name the food ("Pork Belly"); the first ones often only describe it.
  if (words.length > 2) add(`${words.slice(-2).join(' ')} food`, false);
  return queries.slice(0, 5);
}

/** The address of one search. `category` limits it to photographs (fewer, better results). */
export function webPhotoSearchUrl(query: string, options: { category?: boolean } = {}): string {
  const text = query.trim().replace(/\s+/g, ' ').slice(0, 100);
  if (text.length < 2) throw new Error('Search text too short');
  const params = new URLSearchParams({
    q: text,
    license: LICENSES,
    mature: 'false',
    page_size: String(WEB_PHOTO_PAGE_SIZE),
  });
  if (options.category ?? true) params.set('category', 'photograph');
  return `${API}?${params.toString()}`;
}

const resultSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  thumbnail: z.string().url().nullish(),
  title: z.string().nullish(),
  creator: z.string().nullish(),
  license: z.string(),
  license_version: z.string().nullish(),
  license_url: z.string().url().nullish(),
  foreign_landing_url: z.string().url().nullish(),
  width: z.number().nullish(),
  height: z.number().nullish(),
});
const answerSchema = z.object({ results: z.array(z.unknown()) });

export type WebPhoto = {
  id: string;
  /** Small preview. */
  thumbUrl: string;
  /** Copy to download. */
  downloadUrl: string;
  attribution: PhotoAttribution;
};

/** "CC BY-SA 4.0", "CC0 1.0", "Public domain". */
export function licenseLabel(license: string, version?: string | null): string {
  const key = license.toLowerCase();
  if (key === 'pdm') return 'Public domain';
  const name = key === 'cc0' ? 'CC0' : `CC ${key.toUpperCase()}`;
  return version ? `${name} ${version}` : name;
}

/** The usable results: https photos with a license that allows reuse; the rest is dropped. */
export function parseWebPhotos(json: unknown): WebPhoto[] {
  const answer = answerSchema.safeParse(json);
  if (!answer.success) return [];
  const photos: WebPhoto[] = [];
  for (const raw of answer.data.results) {
    const item = resultSchema.safeParse(raw);
    if (!item.success) continue;
    const r = item.data;
    if (!r.url.startsWith('https://') || !LICENSES.split(',').includes(r.license.toLowerCase())) {
      continue;
    }
    photos.push({
      id: r.id,
      thumbUrl: r.thumbnail ?? r.url,
      downloadUrl: r.url,
      attribution: {
        source: 'import',
        license: licenseLabel(r.license, r.license_version),
        licenseUrl: r.license_url ?? null,
        author: r.creator ?? null,
        sourceUrl: r.foreign_landing_url ?? null,
      },
    });
  }
  return photos;
}

/** Several answers in one list: the best query first, a photo never twice. */
export function mergeWebPhotos(lists: readonly (readonly WebPhoto[])[]): WebPhoto[] {
  const seen = new Set<string>();
  const merged: WebPhoto[] = [];
  for (const list of lists) {
    for (const photo of list) {
      if (seen.has(photo.id) || seen.has(photo.downloadUrl)) continue;
      seen.add(photo.id);
      seen.add(photo.downloadUrl);
      merged.push(photo);
    }
  }
  return merged.slice(0, WEB_PHOTO_MAX);
}

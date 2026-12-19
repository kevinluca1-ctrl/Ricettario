// "Browse web": free-licensed photos for a recipe, found by its title in Openverse (an open
// search of Creative Commons and public domain images, no account or key). Pure: builds the
// request and reads the answer. Only the recipe title is sent. Docs: docs/SOURCES.md.
import { z } from 'zod';

import type { PhotoAttribution } from '@/db/repositories/photos';

const API = 'https://api.openverse.org/v1/images/';
/** Public domain, CC0, CC BY and CC BY-SA: reuse with credit, as for Commons photos. */
const LICENSES = 'cc0,pdm,by,by-sa';
export const WEB_PHOTO_LIMIT = 12;

export function webPhotoSearchUrl(title: string): string {
  const query = title.trim().replace(/\s+/g, ' ').slice(0, 100);
  if (query.length < 2) throw new Error('Search text too short');
  const params = new URLSearchParams({
    q: `${query} food`,
    license: LICENSES,
    category: 'photograph',
    mature: 'false',
    page_size: String(WEB_PHOTO_LIMIT),
  });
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

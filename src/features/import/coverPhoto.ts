import type { PhotoAttribution } from '@/db/repositories/photos';

import type { DraftRecipe } from './draft';

export type CoverCandidate = {
  url: string;
  attribution: PhotoAttribution;
};

/**
 * The website's main photo, offered as the cover with the site as credit. Only web pages
 * and TheMealDB meals (whose photo is already limited to Creative Commons ones) qualify: the page is the photo's source, and the user decides whether to keep it.
 */
export function coverCandidate(draft: DraftRecipe): CoverCandidate | null {
  if ((draft.source.kind !== 'url' && draft.source.kind !== 'themealdb') || !draft.imageUrl) {
    return null;
  }
  if (!/^https?:\/\//i.test(draft.imageUrl)) return null;
  return {
    url: draft.imageUrl,
    attribution: {
      source: 'import',
      license: null,
      licenseUrl: null,
      author: draft.source.author ?? draft.source.name,
      sourceUrl: draft.source.url,
    },
  };
}

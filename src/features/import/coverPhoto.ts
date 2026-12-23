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

/** Most step photos taken from one page, so a long gallery cannot fill the phone. */
export const MAX_STEP_PHOTOS = 60;

/** One image of the page; `photos` says how many photos stand side by side in it. */
export type StepPicture = { url: string; photos: number };
export type StepPhotoPlanItem = {
  stepId: string;
  pictures: StepPicture[];
  attribution: PhotoAttribution;
};

/**
 * GialloZafferano often joins the photos of a step to one very wide image and names it after
 * their numbers: "..._strip_4-6.jpg" holds the photos 4, 5 and 6 (docs/adr/0026).
 */
export function photosInImage(url: string): number {
  const match = /[_-]strip[_-](\d+)-(\d+)\.\w+(?:$|[?#])/i.exec(url);
  const count = match ? Number(match[2]) - Number(match[1]) + 1 : 1;
  return count >= 2 && count <= 4 ? count : 1;
}

/** The images of every step of the draft, up to the limit in all. */
function picturesOfSteps(draft: DraftRecipe): StepPicture[][] {
  if (draft.source.kind !== 'url') return draft.steps.map(() => []);
  let room = MAX_STEP_PHOTOS;
  return draft.steps.map((step) =>
    step.imageUrls.flatMap((url) => {
      const photos = photosInImage(url);
      if (!/^https?:\/\//i.test(url) || photos > room) return [];
      room -= photos;
      return [{ url, photos }];
    }),
  );
}

/**
 * Which saved step gets which page photos. A step is found again by its text, as the form
 * first showed it (`shown`: translated, when the user translated the recipe), wherever the user
 * moved it. A step whose text was edited is found by its place, as long as no step was added or
 * removed. Without a sure match the photos are left out rather than put on the wrong step.
 */
export function stepPhotoPlan(
  draft: DraftRecipe,
  saved: readonly { id: string; text: string }[],
  shown: readonly string[] = draft.steps.map((step) => step.text),
): StepPhotoPlanItem[] {
  const unused = new Map<string, string[]>();
  for (const step of saved) {
    const list = unused.get(step.text.trim()) ?? [];
    list.push(step.id);
    unused.set(step.text.trim(), list);
  }
  const ids = draft.steps.map((_, index) => unused.get(shown[index]?.trim() ?? '')?.shift());
  const taken = new Set(ids);
  const attribution: PhotoAttribution = {
    source: 'import',
    license: null,
    licenseUrl: null,
    author: draft.source.author ?? draft.source.name,
    sourceUrl: draft.source.url,
  };
  return picturesOfSteps(draft).flatMap((pictures, index) => {
    const sameSpot = saved.length === draft.steps.length ? saved[index]?.id : undefined;
    const stepId = ids[index] ?? (sameSpot && !taken.has(sameSpot) ? sameSpot : undefined);
    return stepId && pictures.length > 0 ? [{ stepId, pictures, attribution }] : [];
  });
}

/** The step images the page offers, in order (shown next to the switch). */
export function stepPictures(draft: DraftRecipe): StepPicture[] {
  return picturesOfSteps(draft).flat();
}

export function photoCount(pictures: readonly StepPicture[]): number {
  return pictures.reduce((sum, picture) => sum + picture.photos, 0);
}

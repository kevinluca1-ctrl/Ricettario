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
export const MAX_STEP_PHOTOS = 12;

export type StepPhotoPlanItem = { stepId: string; url: string; attribution: PhotoAttribution };

/**
 * Which saved step gets which page photo. A photo is only given to a step whose saved text
 * is still the page's text: if the user reordered, edited or translated the steps, the
 * match is no longer certain and that photo is left out rather than put on the wrong step.
 */
export function stepPhotoPlan(
  draft: DraftRecipe,
  saved: readonly { id: string; text: string }[],
): StepPhotoPlanItem[] {
  if (draft.source.kind !== 'url') return [];
  const unused = new Map<string, string[]>();
  for (const step of saved) {
    const list = unused.get(step.text.trim()) ?? [];
    list.push(step.id);
    unused.set(step.text.trim(), list);
  }
  const plan: StepPhotoPlanItem[] = [];
  for (const step of draft.steps) {
    if (plan.length >= MAX_STEP_PHOTOS) break;
    const stepId = unused.get(step.text.trim())?.shift();
    if (!stepId || !step.imageUrl || !/^https?:\/\//i.test(step.imageUrl)) continue;
    plan.push({
      stepId,
      url: step.imageUrl,
      attribution: {
        source: 'import',
        license: null,
        licenseUrl: null,
        author: draft.source.author ?? draft.source.name,
        sourceUrl: draft.source.url,
      },
    });
  }
  return plan;
}

/** How many step photos the page offers (shown next to the switch). */
export function stepPhotoCount(draft: DraftRecipe): number {
  if (draft.source.kind !== 'url') return 0;
  return Math.min(
    MAX_STEP_PHOTOS,
    draft.steps.filter((step) => step.imageUrl && /^https?:\/\//i.test(step.imageUrl)).length,
  );
}

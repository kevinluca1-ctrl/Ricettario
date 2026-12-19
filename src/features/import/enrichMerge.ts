import type { DraftRecipe } from './draft';
import type { Enrichment } from './ai/enrich';

function union(first: readonly string[], second: readonly string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...first, ...second]) {
    const key = item.trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(item.trim());
    }
  }
  return out.slice(0, max);
}

/**
 * Adds the AI's suggestions to a draft without replacing anything the source said: empty
 * fields are filled, lists are joined. The review screen marks the result as an AI draft;
 * mapDraft later places names in the library or leaves them as hints.
 */
export function mergeEnrichment(draft: DraftRecipe, enrichment: Enrichment): DraftRecipe {
  return {
    ...draft,
    cuisine: draft.cuisine ?? enrichment.cuisine,
    course: draft.course ?? enrichment.course,
    tags: union(draft.tags, enrichment.tags, 20),
    themes: union(draft.themes, enrichment.themes, 10),
    difficulty: draft.difficulty ?? enrichment.difficulty,
    prepMin: draft.prepMin ?? enrichment.prepMin,
    cookMin: draft.cookMin ?? enrichment.cookMin,
    restMin: draft.restMin ?? enrichment.restMin,
    localDishName: draft.localDishName ?? enrichment.localDishName,
    origin:
      draft.origin ??
      (enrichment.origin
        ? {
            placeName: enrichment.origin.placeName,
            countryCode: enrichment.origin.countryCode,
            confidence: 'medium',
          }
        : null),
    // A suggested serving count is a guess: it stays a question for the user (not "high").
    servings:
      draft.servings.value === null && enrichment.servings !== null
        ? { value: enrichment.servings, confidence: 'medium' }
        : draft.servings,
  };
}

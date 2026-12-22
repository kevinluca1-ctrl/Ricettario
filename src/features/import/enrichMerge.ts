import type { DraftRecipe } from './draft';
import type { RecipeFormValues } from '@/features/recipes/form';
import type { SuggestibleField } from '@/features/suggestions/candidates';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';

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
    goodToKnow: draft.goodToKnow ?? enrichment.goodToKnow,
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

/** The form fields the AI filled in: empty in the source, set after the merge. */
export function aiFilledFields(before: DraftRecipe, after: DraftRecipe): SuggestibleField[] {
  const fields: SuggestibleField[] = [];
  if (!before.cuisine && after.cuisine) fields.push('cuisine');
  if (!before.course && after.course) fields.push('course');
  if (before.difficulty === null && after.difficulty !== null) fields.push('difficulty');
  if (before.prepMin === null && after.prepMin !== null) fields.push('prepMin');
  if (before.cookMin === null && after.cookMin !== null) fields.push('cookMin');
  if (before.restMin === null && after.restMin !== null) fields.push('restMin');
  if (before.servings.value === null && after.servings.value !== null) fields.push('servings');
  if (after.tags.length > before.tags.length) fields.push('tags');
  if (!before.localDishName && after.localDishName) fields.push('dishLocalName');
  if (!before.origin && after.origin) fields.push('origins');
  if (!before.goodToKnow && after.goodToKnow) fields.push('goodToKnow');
  if (after.themes.length > before.themes.length) fields.push('themeIds');
  return fields;
}

const isFilled = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '';

/**
 * Marks the AI's fields as suggestions in the review form, but only those that really hold a
 * value there: a word the app could not place stays a hint and is not marked.
 */
export function aiSuggestions(
  values: RecipeFormValues,
  fields: readonly SuggestibleField[],
): SuggestedBy {
  const marked: SuggestedBy = {};
  for (const field of fields) if (isFilled(values[field])) marked[field] = 'ai';
  return marked;
}

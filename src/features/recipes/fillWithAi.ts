// "Fill in details with AI" on a saved recipe (Phase 4b, ADR-0009). The enrich mode sees what
// the recipe has; its answer is placed in the app's library with the import's own mapping and
// then used only for fields that are still empty. Pure, so the rules are easy to test.
import type { EnrichInput } from '@/features/import/ai/aiClient';
import type { Enrichment } from '@/features/import/ai/enrich';
import { applyAnswers, emptyAnswers } from '@/features/import/applyAnswers';
import { parseDraft } from '@/features/import/draft';
import { mergeEnrichment } from '@/features/import/enrichMerge';
import { mapDraft, type Catalog } from '@/features/import/mapDraft';
import { SUGGESTIBLE_FIELDS, type SuggestibleField } from '@/features/suggestions/candidates';
import { isEmptyValue } from '@/features/suggestions/merge';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';
import type { Language } from '@/i18n/languages';

import { toFormValues, type RecipeFormValues } from './form';

/** Fields the AI may fill: everything suggestible except the title. */
const FILLABLE = SUGGESTIBLE_FIELDS.filter((field) => field !== 'title');

/** The fillable fields that are empty in the recipe. */
export function emptyFields(values: RecipeFormValues): SuggestibleField[] {
  return FILLABLE.filter((field) => isEmptyValue(values[field]));
}

/** What the model is told about the saved recipe; the catalog names come from the library. */
export function enrichInputFor(
  values: RecipeFormValues,
  uiLanguage: Language,
  catalog: EnrichInput['catalog'],
  ingredientNames: readonly string[],
): EnrichInput {
  return {
    title: values.title.trim(),
    area: null,
    category: null,
    tags: [],
    ingredients: ingredientNames.slice(0, 80),
    instructions: values.steps
      .map((step) => step.text)
      .join(' ')
      .slice(0, 3000),
    uiLanguage,
    catalog,
  };
}

/**
 * The recipe's form values with the AI's suggestions in the empty fields, and which fields
 * they are. Nothing that already has a value is touched. A word the library does not know
 * leaves its field empty (it is not invented as a new term).
 */
export function fillGaps(
  values: RecipeFormValues,
  enrichment: Enrichment,
  language: Language,
  catalog: Catalog,
): { values: RecipeFormValues; suggested: SuggestedBy } {
  const empty = emptyFields(values);
  const parsed = parseDraft({
    title: { value: values.title || 'Recipe', confidence: 'high' },
    language,
    steps: [{ text: '-' }],
    source: { kind: 'text', name: 'AI' },
  });
  if (!parsed.ok || empty.length === 0) return { values, suggested: {} };
  const mapped = mapDraft(mergeEnrichment(parsed.draft, enrichment), catalog);
  const filled = toFormValues(applyAnswers(mapped, emptyAnswers(mapped.questions)), language);
  const next: RecipeFormValues = { ...values };
  const suggested: SuggestedBy = {};
  for (const field of empty) {
    if (isEmptyValue(filled[field])) continue;
    Object.assign(next, { [field]: filled[field] });
    suggested[field] = 'ai';
  }
  return { values: next, suggested };
}

// "Fill the empty fields with AI" (ADR-0009, ADR-0015). A recipe that has ingredients and steps
// only gets its details (enrich mode); otherwise the AI writes the missing parts too (compose
// mode). Either answer becomes a draft, is placed in the app's library with the import's own
// mapping and is then used only for fields that are still empty. Pure.
import type { EnrichInput } from '@/features/import/ai/aiClient';
import type { Enrichment } from '@/features/import/ai/enrich';
import { applyAnswers, emptyAnswers } from '@/features/import/applyAnswers';
import { draftRecipeSchema, type DraftRecipe } from '@/features/import/draft';
import { mergeEnrichment } from '@/features/import/enrichMerge';
import { mapDraft, type Catalog } from '@/features/import/mapDraft';
import {
  SUGGESTIBLE_FIELDS,
  type SuggestibleField,
  type SuggestibleValues,
} from '@/features/suggestions/candidates';
import { isEmptyValue } from '@/features/suggestions/merge';
import type { Language } from '@/i18n/languages';

import { toFormValues, type RecipeFormValues } from './form';

/**
 * Often rightly empty: their absence alone is no gap, but an answer may still fill them. The
 * description is never part of an enrich answer, so counting it asked for it forever.
 */
const NEVER_MISSING = [
  'title',
  'description',
  'yieldNote',
  'servingSize',
  'restMin',
  'dishLocalName',
  'appliances',
  'notes',
  'goodToKnow',
] as const satisfies readonly SuggestibleField[];

export type GapField = Exclude<SuggestibleField, (typeof NEVER_MISSING)[number]>;

/** The fields that are empty in the recipe and that the AI may fill. */
export function emptyFields(values: RecipeFormValues): GapField[] {
  const optional: readonly SuggestibleField[] = NEVER_MISSING;
  return SUGGESTIBLE_FIELDS.filter(
    (field): field is GapField =>
      !optional.includes(field) &&
      isEmptyValue(values[field]) &&
      // A dish that is not cooked (tiramisu) has a preparation time only.
      !(field === 'cookMin' && !isEmptyValue(values.prepMin)),
  );
}

export const ingredientNames = (values: RecipeFormValues): string[] =>
  values.ingredients.flatMap((row) => (row.kind === 'ingredient' ? [row.rawText] : []));

/** The method or the ingredients are missing: the AI has to write, not only to describe. */
export const needsWriting = (values: RecipeFormValues): boolean =>
  ingredientNames(values).length === 0 || values.steps.length === 0;

/** What the model is told about the recipe; the catalog names come from the library. */
export function enrichInputFor(
  values: RecipeFormValues,
  uiLanguage: Language,
  catalog: EnrichInput['catalog'],
): EnrichInput {
  return {
    title: values.title.trim().slice(0, 200),
    area: null,
    category: null,
    tags: [],
    ingredients: ingredientNames(values).slice(0, 80),
    instructions: values.steps
      .map((step) => step.text)
      .join(' ')
      .slice(0, 3000),
    uiLanguage,
    catalog,
  };
}

/** The enrich answer as a draft without ingredients or method of its own. */
export function enrichmentDraft(enrichment: Enrichment, language: Language): DraftRecipe {
  const empty = draftRecipeSchema.parse({
    title: { value: '-', confidence: 'high' },
    language,
    steps: [{ text: '-' }],
    source: { kind: 'ai', name: null },
  });
  return { ...mergeEnrichment(empty, enrichment), steps: [] };
}

/**
 * The draft as values for the suggestible fields, without the title. A word the library does
 * not know leaves its field out (it is not invented as a new term).
 */
export function draftValues(
  draft: DraftRecipe,
  language: Language,
  catalog: Catalog,
): Partial<SuggestibleValues> {
  const mapped = mapDraft(draft, catalog);
  const filled = toFormValues(applyAnswers(mapped, emptyAnswers(mapped.questions)), language);
  const values: Partial<SuggestibleValues> = {};
  for (const field of SUGGESTIBLE_FIELDS) {
    if (field !== 'title' && !isEmptyValue(filled[field])) {
      Object.assign(values, { [field]: filled[field] });
    }
  }
  // Without a number of its own the draft carries the form's default: not a suggestion.
  if (draft.servings.value === null) delete values.servings;
  return values;
}

import type { FormDraft } from '@/features/recipes/components/RecipeForm';

/** For tests of the form that are not about drafts. */
export const noDraft: FormDraft = {
  keptAt: null,
  keep: () => undefined,
  addFiles: () => undefined,
  discard: () => undefined,
};

import { useMemo } from 'react';

import type { FormDraft } from '@/features/recipes/components/RecipeForm';
import type { RecipeFormValues } from '@/features/recipes/form';
import type { TargetParams } from '@/features/import/target';

import { formChanged } from './draftPayload';
import type { useDraft } from './useDraft';

/** The draft of a screen that is nothing but the recipe form. `base` and `target` must be stable. */
export function useFormDraft(
  draft: ReturnType<typeof useDraft>,
  base: RecipeFormValues,
  target?: TargetParams,
): FormDraft {
  return useMemo(
    () => ({
      keptAt: draft.start?.at ?? null,
      keep: (values, suggested) =>
        draft.keep(
          formChanged(base, values)
            ? {
                title: values.title,
                payload: { form: { values, base, suggested }, ...(target ? { target } : {}) },
              }
            : null,
        ),
      addFiles: draft.addFiles,
      discard: draft.discard,
    }),
    [base, draft, target],
  );
}

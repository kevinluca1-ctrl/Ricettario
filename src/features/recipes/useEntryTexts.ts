import { useTranslation } from 'react-i18next';

import type { OverviewEntry } from './groupVariants';
import { useRecipeFormat } from './useRecipeFormat';
import { useTerms } from './useTerms';

/** What the overview says about a recipe, on a card with a photo and in a row of the list. */
export function useEntryTexts({ recipe, variantCount, variantOf, isLoneVariant }: OverviewEntry) {
  const { t } = useTranslation('recipes');
  const { formatMinutes } = useRecipeFormat();
  const { shortLabel } = useTerms();
  const minutes = (recipe.prepMin ?? 0) + (recipe.cookMin ?? 0) + (recipe.restMin ?? 0);
  return {
    time: minutes > 0 ? formatMinutes(minutes) : null,
    /** Cuisine and course. */
    kind: [recipe.cuisine, recipe.course].map((id) => id && shortLabel(id)).filter(Boolean),
    /** The number of variants, or what this one is a variant of. */
    variants:
      variantCount > 0
        ? t('list.variantCount', { count: variantCount })
        : variantOf
          ? t('list.variantOf', { title: variantOf })
          : isLoneVariant
            ? t('list.variant')
            : null,
  };
}

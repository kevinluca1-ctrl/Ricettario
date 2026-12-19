import { useTranslation } from 'react-i18next';

import { formatNumber } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';

import type { DietReason } from './classifyDiets';

/** Words for why a diet does not fit (shared by the badges and the diet variant screen). */
export function useReasonText(): (reason: DietReason) => string {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  return (reason) => {
    switch (reason.kind) {
      case 'contains':
        return t('diets.reasons.contains', { ingredient: reason.ingredient });
      case 'unknownIngredients':
        return t('diets.reasons.unknownIngredients', {
          ingredients: reason.ingredients.join(', '),
        });
      case 'incompleteData':
        return t('diets.reasons.incompleteData');
      case 'metric':
        return t(`diets.reasons.${reason.metric}_${reason.bound}` as 'diets.reasons.carbsG_max', {
          value: formatNumber(Math.round(reason.value * 10) / 10, language),
          limit: formatNumber(reason.limit, language),
        });
    }
  };
}

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';

import { displayUnitPrice, formatMoney, type UnitPrice } from './prices';

/** A unit price in words: per kg, per l, per piece, or per bunch, can and so on. */
export function useUnitPrice(): (price: UnitPrice) => string {
  const { t } = useTranslation('pantry');
  const { language, unitLabel } = useRecipeFormat();
  return useCallback(
    (price) => {
      const shown = displayUnitPrice(price);
      const value = formatMoney(shown.value, language);
      if (shown.per === 'kg') return t('price.perKg', { value });
      if (shown.per === 'l') return t('price.perL', { value });
      if (shown.per === 'pc') return t('price.perUnit', { value });
      return `${value} / ${unitLabel(shown.per, 1)}`;
    },
    [language, t, unitLabel],
  );
}

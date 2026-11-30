import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { splitMinutes } from './format';
import { isUnitCode } from './units';

/** Translated units and durations for the current UI language. */
export function useRecipeFormat() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();

  const unitLabel = useCallback(
    (unit: string, count: number) =>
      isUnitCode(unit) ? t(`units.${unit}`, { count: count === 1 ? 1 : 2 }) : unit,
    [t],
  );

  const formatMinutes = useCallback(
    (total: number) => {
      const { hours, minutes } = splitMinutes(total);
      if (hours === 0) return t('time.minutes', { minutes });
      if (minutes === 0) return t('time.hours', { hours });
      return t('time.hoursMinutes', { hours, minutes });
    },
    [t],
  );

  return { language, unitLabel, formatMinutes };
}

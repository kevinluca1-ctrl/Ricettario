import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { splitMinutes } from './format';
import { isUnitCode } from './units';

const IMPERIAL_UNITS = ['oz', 'lb', 'fl_oz', 'us_cup'] as const;
function isImperialUnit(unit: string): unit is (typeof IMPERIAL_UNITS)[number] {
  return (IMPERIAL_UNITS as readonly string[]).includes(unit);
}

/** Translated units and durations for the current UI language. */
export function useRecipeFormat() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();

  const unitLabel = useCallback(
    (unit: string, count: number) =>
      isUnitCode(unit) || isImperialUnit(unit)
        ? t(`units.${unit}`, { count: count === 1 ? 1 : 2 })
        : unit,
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

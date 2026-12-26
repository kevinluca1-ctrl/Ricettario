import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';
import { isMany } from './counted';
import { splitMinutes } from './format';
import { isUnitCode } from './units';

/**
 * Translated units and durations: in the language of the app, or in `shown` for a recipe that is
 * being read in another language.
 */
export function useRecipeFormat(shown?: Language) {
  const { t: appT, i18n } = useTranslation('recipes');
  const { language: appLanguage } = useLanguage();
  const language = shown ?? appLanguage;
  const t = useMemo(
    () => (language === appLanguage ? appT : i18n.getFixedT(language, 'recipes')),
    [appLanguage, appT, i18n, language],
  );

  // Half a clove is "½ clove", in every language.
  const unitLabel = useCallback(
    (unit: string, count: number) =>
      isUnitCode(unit) ? t(`units.${unit}`, { count: isMany(count) ? 2 : 1 }) : unit,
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

  return { language, unitLabel, formatMinutes, words: t };
}

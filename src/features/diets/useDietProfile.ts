import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';

/** The diet profile from Settings: as words for the AI and as flags for our own check. */
export function useDietProfile() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const { dietProfile, avoidAllergens } = usePreferences();
  const rules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  return useMemo(() => {
    const chosen = rules.filter((rule) => dietProfile.includes(rule.id));
    return {
      diets: chosen.map((rule) => localizedName(rule.names, language)),
      without: avoidAllergens.map((allergen) => t(`diets.allergens.${allergen}`)),
      excludedFlags: chosen.flatMap((rule) => rule.excludedFlags),
      avoid: avoidAllergens,
    };
  }, [rules, dietProfile, avoidAllergens, language, t]);
}

import { useMemo } from 'react';

import type { RecipeRow } from '@/db/repositories/recipes';
import type { TranslationRow } from '@/db/repositories/translations';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Language } from '@/i18n/languages';

import { recipeTitles, type RecipeTitles, type TitleChoice } from './titles';

/** Which title goes first, in the language of the app or in the one a recipe is read in. */
export function useTitleChoice(readIn?: Language | null): TitleChoice {
  const { language } = useLanguage();
  const { titleFirst } = usePreferences();
  const wanted = readIn ?? language;
  return useMemo(() => ({ language: wanted, first: titleFirst }), [titleFirst, wanted]);
}

type View = {
  detail: { recipe: RecipeRow } | null;
  original: Language | null;
  language: Language | null;
  translations: readonly TranslationRow[];
};

/** Both titles of a recipe that is open. Reading the original still shows the app's language. */
export function useViewTitles(view: View): RecipeTitles {
  const choice = useTitleChoice(view.language === view.original ? null : view.language);
  if (!view.detail) return { title: '', otherTitle: null };
  const saved = view.translations.find((row) => row.language === choice.language)?.title;
  return recipeTitles(view.detail.recipe, saved, choice);
}

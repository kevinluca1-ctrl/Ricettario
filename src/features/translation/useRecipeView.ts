import { useCallback, useState } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getRecipe, type RecipeDetail } from '@/db/repositories/recipes';
import { listTranslations, type TranslationRow } from '@/db/repositories/translations';
import { isLanguage, type Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';

import { missingTexts, translateDetail } from './recipeTexts';

export type RecipeLanguage = {
  language: Language;
  /** Texts of the original that have no translation (yet). */
  missing: number;
  fromAi: boolean;
};

/** The translations worth showing: not into the language the recipe is written in. */
export function availableLanguages(
  detail: RecipeDetail,
  translations: readonly TranslationRow[],
): RecipeLanguage[] {
  return translations.flatMap((row) =>
    isLanguage(row.language) && row.language !== detail.recipe.languageOriginal
      ? [
          {
            language: row.language,
            missing: missingTexts(detail, row.texts).length,
            fromAi: row.fromAi,
          },
        ]
      : [],
  );
}

/**
 * A recipe in the language it is read in: the one asked for, else the language of the app when
 * the recipe has it, else the original. `detail` stays the original, for everything that edits
 * or computes.
 */
export function useRecipeView(id: string, wanted?: string) {
  const { language: appLanguage } = useLanguage();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const translations = useDbQuery(useCallback((db) => listTranslations(db, id), [id]));
  const asked = isLanguage(wanted) ? wanted : null;
  const [picked, setPicked] = useState<{ asked: Language | null; language: Language } | null>(null);
  const written = detail?.recipe.languageOriginal;
  const original = isLanguage(written) ? written : null;
  const languages = detail ? availableLanguages(detail, translations) : [];

  // A tap counts until the screen is opened again for another language.
  const choice = picked && picked.asked === asked ? picked.language : (asked ?? appLanguage);
  const current = languages.find((row) => row.language === choice) ?? null;
  const texts = current
    ? translations.find((row) => row.language === current.language)?.texts
    : undefined;
  return {
    detail,
    shown: detail && texts ? translateDetail(detail, texts) : detail,
    /** Language of the words on screen; null when nobody knows what the original is written in. */
    language: current?.language ?? original,
    current,
    original,
    languages,
    translations,
    choose: (language: Language) => setPicked({ asked, language }),
  };
}

export type RecipeView = ReturnType<typeof useRecipeView>;

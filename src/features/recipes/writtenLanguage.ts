import { isLanguage, type Language } from '@/i18n/languages';

/**
 * The language to write into a recipe: its own. The app's language only counts for a recipe
 * nobody knows the language of. An Italian recipe stays Italian in an English app.
 */
export function writtenLanguage(
  recipe: { languageOriginal: string | null },
  appLanguage: Language,
): Language {
  return isLanguage(recipe.languageOriginal) ? recipe.languageOriginal : appLanguage;
}

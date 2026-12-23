// Several recipes in one share: one text, or one file with each recipe on a page of its own.
// The amounts and nutrition come from the same pure functions as for a single recipe.
import type { RecipeDetail } from '@/db/repositories/recipes';
import { getRecipe, titlesOf } from '@/db/repositories/recipes';
import { getRecipeNutritionInputs } from '@/db/repositories/nutrition';
import { listTranslations } from '@/db/repositories/translations';
import { pdfAuthor } from '@/db/repositories/profile';
import type { AppDb } from '@/db/types';
import { translateDetail } from '@/features/translation/recipeTexts';
import type { TitleFirst } from '@/features/titles/titles';
import type { UnitSystem } from '@/features/scaling/units';
import type { Language } from '@/i18n/languages';

import { buildRecipeExport } from './buildExport';
import { exportLabels, exportRecipeWords } from './labels';
import { recipeToText, type ExportLabels, type RecipeExport } from './recipeText';

/** Android hands a shared text over in one piece and refuses a very long one (about 1 MB in all). */
export const MAX_MESSAGE = 150_000;
/** Every photo of a PDF or Word file is in memory at once. */
export const MAX_WITH_PHOTOS = 60;

export type CollectionEntry = {
  recipe: RecipeExport;
  labels: ExportLabels;
  /** For the cover photo. */
  detail: RecipeDetail;
};

/** The recipes as written, in the language of the app where they have a translation. */
export function collectRecipes(
  db: AppDb,
  ids: readonly string[],
  options: { language: Language; unitSystem: UnitSystem; titleFirst?: TitleFirst },
): CollectionEntry[] {
  const author = pdfAuthor(db);
  const titles = titlesOf(db, ids, {
    language: options.language,
    first: options.titleFirst ?? 'translated',
  });
  return ids.flatMap((id) => {
    const original = getRecipe(db, id);
    if (!original) return [];
    const texts =
      original.recipe.languageOriginal === options.language
        ? undefined
        : listTranslations(db, id).find((row) => row.language === options.language)?.texts;
    const detail = texts ? translateDetail(original, texts) : original;
    const recipe = buildRecipeExport(detail, {
      ...options,
      ...exportRecipeWords(options.language),
      titles: titles.get(id),
      servings: detail.recipe.servingsBase,
      macros: true,
      origin: false,
      alsoKnownAs: false,
      nutritionInputs: getRecipeNutritionInputs(db, id),
      originName: null,
      author,
      alsoKnownAsNames: [],
      diets: [],
    });
    return [{ recipe, detail, labels: exportLabels(options.language, detail.recipe) }];
  });
}

/** One text; "Made with Ricettario" stands once, at the end. */
export function collectionToText(entries: readonly CollectionEntry[]): string {
  return entries
    .map(({ recipe, labels }, index) => {
      const text = recipeToText(recipe, labels);
      const footer = `\n\n_${labels.createdWith}_`;
      return index < entries.length - 1 && text.endsWith(footer)
        ? text.slice(0, -footer.length)
        : text;
    })
    .join('\n\n\n');
}

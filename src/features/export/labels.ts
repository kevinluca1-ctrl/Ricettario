import { i18next } from '@/i18n';
import type { Difficulty, SpiceLevel } from '@/db/schema/types';
import type { Language } from '@/i18n/languages';
import { isMany } from '@/features/recipes/counted';
import { splitMinutes } from '@/features/recipes/format';

import type { ExportLabels } from './recipeText';

/** The words of an export in `language`, whatever the app is shown in. */
export function exportLabels(
  language: Language,
  /** Null for a text that is not about one recipe, such as a shopping list. */
  recipe: { difficulty: Difficulty | null; spiceLevel: SpiceLevel | null } | null,
): ExportLabels {
  const t = i18next.getFixedT(language, 'export');
  const r = i18next.getFixedT(language, 'recipes');
  const minutes = (total: number) => {
    const { hours, minutes: rest } = splitMinutes(total);
    if (hours === 0) return r('time.minutes', { minutes: rest });
    if (rest === 0) return r('time.hours', { hours });
    return r('time.hoursMinutes', { hours, minutes: rest });
  };
  return {
    servings: (count) => t('labels.servings', { count }),
    servingSize: (size) => r('detail.servingSize', { size }),
    minutes,
    difficulty: recipe?.difficulty ? r(`difficulty.${recipe.difficulty}`) : null,
    spice: recipe?.spiceLevel
      ? t('labels.spice', { level: recipe.spiceLevel, name: r(`spice.names.${recipe.spiceLevel}`) })
      : null,
    ingredients: t('labels.ingredients'),
    method: t('labels.method'),
    tip: t('labels.tip'),
    goodToKnow: t('labels.goodToKnow'),
    createdWith: t('labels.createdWith'),
    sharedBy: (name) => t('labels.sharedBy', { name }),
    perPortion: t('labels.perPortion'),
    kcal: t('labels.kcal'),
    protein: t('labels.protein'),
    carbs: t('labels.carbs'),
    fat: t('labels.fat'),
    source: t('labels.source'),
    alsoKnownAs: t('labels.alsoKnownAs'),
    optional: t('labels.optional'),
    shoppingTitle: t('labels.shoppingTitle'),
  };
}

/** Unit names and "or ..." in the export language. */
export function exportRecipeWords(language: Language) {
  const r = i18next.getFixedT(language, 'recipes');
  return {
    unitLabel: (unit: string, count: number) =>
      r(`units.${unit as 'g'}`, { count: isMany(count) ? 2 : 1 }),
    optionalLabel: r('detail.optional'),
    alternativesLabel: (list: string) => r('detail.alternatives', { list }),
  };
}

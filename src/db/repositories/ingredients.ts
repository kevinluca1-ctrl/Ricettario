import { asc, eq } from 'drizzle-orm';

import type { UsageLine } from '@/features/suggestions/ingredientUsage';
import type { Language } from '@/i18n/languages';
import { ingredients, recipeIngredients, recipes } from '../schema/tables';
import type { I18nText } from '../schema/types';
import type { AppDb } from '../types';

export type IngredientRow = typeof ingredients.$inferSelect;

export function listIngredients(db: AppDb): IngredientRow[] {
  return db.select().from(ingredients).orderBy(asc(ingredients.id)).all();
}

/**
 * Every line of the user's recipes that uses this canonical ingredient, with the
 * servings of its recipe: the input for typical amounts and preparations (F57).
 */
export function listIngredientUsage(db: AppDb, ingredientId: string): UsageLine[] {
  return db
    .select({
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      preparation: recipeIngredients.preparation,
      servings: recipes.servingsBase,
    })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(eq(recipeIngredients.ingredientId, ingredientId))
    .orderBy(asc(recipes.createdAt), asc(recipeIngredients.orderIndex))
    .all();
}

/** Name in the wanted language, falling back to English, then any name we have. */
export function localizedName(names: I18nText, language: Language): string {
  return names[language] ?? names.en ?? names.it ?? names.de ?? names.local ?? '';
}

/** Lower case, accents removed, so "Kase" finds "Käse" and "cafe" finds "caffè". */
export function normalizeForSearch(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

type Scored = { ingredient: IngredientRow; score: number };

/**
 * Ingredient suggestions for what the user typed. Names in the UI language rank
 * first, then the other languages and synonyms; prefix matches beat substring matches.
 */
export function matchIngredients(
  all: readonly IngredientRow[],
  query: string,
  language: Language,
  limit = 8,
): IngredientRow[] {
  const needle = normalizeForSearch(query);
  if (needle.length < 2) return [];

  const scored: Scored[] = [];
  for (const ingredient of all) {
    let best = Infinity;
    const consider = (text: string | undefined, penalty: number) => {
      if (!text) return;
      const hay = normalizeForSearch(text);
      if (hay === needle) best = Math.min(best, penalty);
      else if (hay.startsWith(needle)) best = Math.min(best, penalty + 1);
      else if (hay.split(/[\s'-]+/).some((word) => word.startsWith(needle)))
        best = Math.min(best, penalty + 2);
      else if (hay.includes(needle)) best = Math.min(best, penalty + 3);
    };
    consider(ingredient.names[language], 0);
    for (const [lang, name] of Object.entries(ingredient.names)) {
      if (lang !== language) consider(name, 10);
    }
    for (const list of Object.values(ingredient.synonyms)) {
      for (const synonym of list ?? []) consider(synonym, 10);
    }
    if (best < Infinity) scored.push({ ingredient, score: best });
  }

  return scored
    .sort((a, b) => {
      const nameA = localizedName(a.ingredient.names, language);
      const nameB = localizedName(b.ingredient.names, language);
      // Equal score: the shorter name is the closer match ("pomodoro" before "pomodorino").
      return a.score - b.score || nameA.length - nameB.length || nameA.localeCompare(nameB);
    })
    .slice(0, limit)
    .map((entry) => entry.ingredient);
}

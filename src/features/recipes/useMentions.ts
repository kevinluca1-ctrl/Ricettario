import { useMemo } from 'react';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { ownFoodName } from '@/features/ingredients/ownFoods';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';

import { prepareMentions, type MentionFood, type Mentions } from './mentions';

type Line = { rawText: string; ingredientId: string | null };

/**
 * The foods of a recipe to mark in its steps; null when the user switched that off. Without a
 * known language of the text the names of all languages are looked for.
 */
export function useMentions(lines: readonly Line[], language: Language | null): Mentions | null {
  const { ingredientPills } = usePreferences();
  const library = useCatalogQuery('ingredients', listIngredients);
  return useMemo(() => {
    if (!ingredientPills || lines.length === 0) return null;
    const byId = new Map(library.map((food) => [food.id, food]));
    const foods = new Map<string, MentionFood>();
    for (const line of lines) {
      const food = line.ingredientId ? byId.get(line.ingredientId) : undefined;
      const written = ownFoodName(line.rawText);
      const names = [
        ...(language ? [language] : SUPPORTED_LANGUAGES).flatMap((code) => [
          ...(food?.names[code] ? [food.names[code]] : []),
          ...(food?.synonyms[code] ?? []),
        ]),
        ...(written ? [written] : []),
      ];
      const id = food?.id ?? line.rawText;
      const known = foods.get(id);
      foods.set(id, {
        id,
        category: food?.category ?? null,
        names: [...new Set([...(known?.names ?? []), ...names])],
      });
    }
    return prepareMentions([...foods.values()]);
  }, [ingredientPills, language, library, lines]);
}

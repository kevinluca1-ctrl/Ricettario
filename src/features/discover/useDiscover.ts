import { useCallback, useMemo } from 'react';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { placePath } from '@/db/repositories/atlas';
import { listRecipeAllergens, listRecipeTraits } from '@/db/repositories/discover';
import { listDishes, type DishRow } from '@/db/repositories/dishes';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { listStock } from '@/db/repositories/pantry';
import { listRecipes, type RecipeSummary } from '@/db/repositories/recipes';
import { tagOfTheme } from '@/db/seed/oldTags';
import { useAtlas } from '@/features/atlas/useAtlas';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { fold } from '@/features/search/text';

import { useTitleChoice } from '@/features/titles/useTitles';

import type { Matchable } from './collections';

export type RecipeItem = { recipe: RecipeSummary; match: Matchable };
export type DishItem = { dish: DishRow; match: Matchable };

/** Both names of a recipe, the way names are compared. */
export const titleKeys = ({ title, otherTitle }: RecipeSummary): string[] =>
  [title, otherTitle].flatMap((name) => (name ? fold(name) : []));

/**
 * The user's recipes and the dish library, both already narrowed to the diets the user follows
 * and the allergens they avoid, with what the collections and the atlas match on.
 */
export function useDiscover() {
  const { language, places } = useAtlas();
  const choice = useTitleChoice();
  const { dietProfile, avoidAllergens } = usePreferences();
  const foods = useCatalogQuery('ingredients', listIngredients);
  const allDishes = useCatalogQuery('dishes', listDishes);
  const rules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const recipes = useDbQuery(
    useCallback((db) => listRecipes(db, { dietIds: dietProfile }, choice), [dietProfile, choice]),
  );
  const traits = useDbQuery(listRecipeTraits);
  const allergens = useDbQuery(listRecipeAllergens);
  const inventory = useDbQuery(listStock);
  const foodById = useMemo(() => new Map(foods.map((food) => [food.id, food])), [foods]);

  const withParents = useCallback(
    (ids: readonly string[]) =>
      ids.flatMap((id) => {
        const path = placePath(places, id).map((place) => place.id);
        return path.length > 0 ? path : [id];
      }),
    [places],
  );

  const recipeItems = useMemo<RecipeItem[]>(
    () =>
      recipes.flatMap((recipe) => {
        const match = traits.get(recipe.id);
        if (!match) return [];
        if (avoidAllergens.some((allergen) => allergens.get(recipe.id)?.has(allergen))) return [];
        return [{ recipe, match: { ...match, placeIds: withParents(match.placeIds) } }];
      }),
    [recipes, traits, allergens, avoidAllergens, withParents],
  );

  const dishItems = useMemo<DishItem[]>(() => {
    const excluded = new Set<string>(
      rules.filter((rule) => dietProfile.includes(rule.id)).flatMap((rule) => rule.excludedFlags),
    );
    // A dish of the library has no full recipe: it is left out when a key food rules it out.
    const ruledOut = (id: string) => {
      const food = foodById.get(id);
      return (
        !!food &&
        (food.dietFlags.some((flag) => excluded.has(flag)) ||
          food.allergens.some((allergen) => avoidAllergens.includes(allergen)))
      );
    };
    // Limits on carbohydrates and the like need a full recipe: such a diet is never claimed.
    const fits = (dish: DishRow, rule: (typeof rules)[number]) =>
      Object.keys(rule.thresholds).length === 0 &&
      dish.keyIngredientIds.length > 0 &&
      !dish.keyIngredientIds.some((id) =>
        foodById.get(id)?.dietFlags.some((flag) => rule.excludedFlags.includes(flag)),
      );
    return allDishes
      .filter((dish) => !dish.keyIngredientIds.some(ruledOut))
      .map((dish) => ({
        dish,
        match: {
          cuisine: dish.cuisine,
          course: dish.course,
          placeIds: dish.placeId ? withParents([dish.placeId]) : [],
          ingredientIds: dish.keyIngredientIds,
          tagIds: dish.themeIds.map(tagOfTheme),
          minutes: (dish.prepMin ?? 0) + (dish.cookMin ?? 0) || null,
          dietIds: rules.filter((rule) => fits(dish, rule)).map((rule) => rule.id),
        },
      }));
  }, [allDishes, rules, dietProfile, avoidAllergens, foodById, withParents]);

  const atHome = useMemo(
    () => new Set(inventory.flatMap((item) => item.ingredientId ?? [])),
    [inventory],
  );
  const foodName = useCallback(
    (id: string) => {
      const food = foodById.get(id);
      return food ? localizedName(food.names, language) : id;
    },
    [foodById, language],
  );
  /** Titles the user already has, to offer only new dishes. */
  const ownNames = useMemo(() => new Set(recipes.flatMap(titleKeys)), [recipes]);
  const isOwn = useCallback(
    (dish: DishRow) =>
      [...Object.values(dish.names), ...dish.aliases].some(
        (name) => name && ownNames.has(fold(name)),
      ),
    [ownNames],
  );

  return {
    language,
    recipeItems,
    dishItems,
    inventory,
    atHome,
    foodById,
    foodName,
    isOwn,
    rules,
    hasProfile: dietProfile.length > 0 || avoidAllergens.length > 0,
  };
}

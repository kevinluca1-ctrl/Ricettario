// "What can I cook tonight?" from the user's own stock (Phase 9). Pure: recipes come with how
// much of them is at home (features/pantry/stock), dishes of the library with their key foods.
import { childrenOf } from '@/db/seed/parents';
import type { Cookability } from '@/features/pantry/stock';

export type TonightRecipe<T> = { recipe: T; missing: number; total: number };

/** Own recipes that are nearly at home: at most `maxMissing` lines to buy, fewest first. Among equals the
 * ones the user likes (favourite cuisines) come first. */
export function recipesTonight<T extends { id: string }>(
  recipes: readonly T[],
  cook: ReadonlyMap<string, Cookability>,
  {
    maxMissing = 3,
    liked = () => false,
  }: { maxMissing?: number; liked?: (recipe: T) => boolean } = {},
): TonightRecipe<T>[] {
  return recipes
    .flatMap((recipe) => {
      const state = cook.get(recipe.id);
      // Something of it has to be at home: a recipe of two missing lines is not an idea.
      if (!state || state.total === 0 || state.missing > maxMissing) return [];
      if (state.missing >= state.total) return [];
      return [{ recipe, missing: state.missing, total: state.total }];
    })
    .sort(
      (a, b) =>
        a.missing - b.missing ||
        Number(liked(b.recipe)) - Number(liked(a.recipe)) ||
        b.total - a.total,
    );
}

/** A food counts as at home when it, or one of its kinds, is there. */
export function hasFood(id: string, atHome: ReadonlySet<string>): boolean {
  return atHome.has(id) || childrenOf(id).some((child) => atHome.has(child));
}

export type DishIdea<T> = { dish: T; have: string[]; missing: string[] };

/** Library dishes with at least half of their key foods at home, best covered first. */
export function dishesTonight<T extends { id: string; keyIngredientIds: readonly string[] }>(
  dishes: readonly T[],
  atHome: ReadonlySet<string>,
  liked: (dish: T) => boolean = () => false,
): DishIdea<T>[] {
  return dishes
    .map((dish) => ({
      dish,
      have: dish.keyIngredientIds.filter((id) => hasFood(id, atHome)),
      missing: dish.keyIngredientIds.filter((id) => !hasFood(id, atHome)),
    }))
    .filter((idea) => idea.have.length >= 2 && idea.have.length >= idea.missing.length)
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        Number(liked(b.dish)) - Number(liked(a.dish)) ||
        b.have.length - a.have.length,
    );
}

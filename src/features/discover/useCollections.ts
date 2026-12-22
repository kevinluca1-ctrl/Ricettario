import { useMemo } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listMyCollections, type MyCollection } from '@/db/repositories/discover';
import { useTerms } from '@/features/recipes/useTerms';

import {
  COLLECTIONS,
  CUISINE_MIN,
  cuisineCollection,
  inCollection,
  type CollectionRule,
} from './collections';
import type { TileEntry } from './tiles';
import type { DishItem, RecipeItem } from './useDiscover';

const MINE_ICON = 'bookmark-outline';
const some = <T>(list: readonly T[]) => (list.length > 0 ? list : undefined);

/** A collection of the user, as the rule everything else works with. */
export function ruleOf(mine: MyCollection): CollectionRule {
  const base = {
    id: mine.id,
    group: 'mine',
    icon: MINE_ICON,
    names: { de: mine.name, en: mine.name, it: mine.name },
  } as const;
  if (mine.kind === 'picked') return { ...base, recipeIds: mine.recipeIds };
  return {
    ...base,
    cuisines: some(mine.cuisines),
    courses: some(mine.courses),
    ingredientIds: some(mine.ingredientIds),
    maxMinutes: mine.maxMinutes ?? undefined,
    dietIds: some(mine.dietIds),
  };
}

/** Every collection with what is in it: the user's, the built-in ones and one per cuisine. */
export function useCollections(
  recipeItems: readonly RecipeItem[],
  dishItems: readonly DishItem[],
  favourites: readonly string[],
): TileEntry[] {
  const { terms } = useTerms();
  const mine = useDbQuery(listMyCollections);
  return useMemo(() => {
    const fill = (rule: CollectionRule): TileEntry => ({
      rule,
      items: new Set([
        ...recipeItems
          .filter((item) => inCollection(rule, item.match, item.recipe.id))
          .map((item) => item.recipe.id),
        ...dishItems.filter((item) => inCollection(rule, item.match)).map((item) => item.dish.id),
      ]),
    });
    const cuisines = terms
      .filter((term) => term.kind === 'cuisine')
      .map((term) => fill(cuisineCollection(term)))
      .filter(
        ({ rule, items }) =>
          items.size >= CUISINE_MIN || (items.size > 0 && favourites.includes(rule.id)),
      );
    const builtIn = COLLECTIONS.map(fill).filter(({ items }) => items.size > 0);
    // An own collection stays in the list while it is empty: it can be changed there.
    return [...mine.map(ruleOf).map(fill), ...builtIn, ...cuisines];
  }, [terms, mine, recipeItems, dishItems, favourites]);
}

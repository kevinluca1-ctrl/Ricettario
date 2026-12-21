// Sorting and the quick filters of the overview. Pure; the screen passes what it has.
import type { RecipeSummary } from '@/db/repositories/recipes';

export const SORT_KEYS = [
  'favorites',
  'title',
  'recent',
  'edited',
  'quickest',
  'relevance',
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type QuickFilter = {
  favorite: boolean;
  photo: boolean;
  /** Longest total time in minutes; recipes without a time never pass it. */
  maxMinutes: number | null;
};

export const NO_QUICK_FILTER: QuickFilter = { favorite: false, photo: false, maxMinutes: null };

export const hasQuickFilter = (quick: QuickFilter) =>
  quick.favorite || quick.photo || quick.maxMinutes !== null;

/** Preparation, cooking and resting time together; null when none is known. */
export function totalMinutes(
  recipe: Pick<RecipeSummary, 'prepMin' | 'cookMin' | 'restMin'>,
): number | null {
  const parts = [recipe.prepMin, recipe.cookMin, recipe.restMin];
  if (parts.every((part) => part === null)) return null;
  return parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
}

export function applyQuickFilter(
  list: readonly RecipeSummary[],
  quick: QuickFilter,
): RecipeSummary[] {
  return list.filter((recipe) => {
    if (quick.favorite && !recipe.isFavorite) return false;
    if (quick.photo && !recipe.coverUri) return false;
    if (quick.maxMinutes !== null) {
      const total = totalMinutes(recipe);
      if (total === null || total > quick.maxMinutes) return false;
    }
    return true;
  });
}

const byTitle = (a: RecipeSummary, b: RecipeSummary) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });

/**
 * The list in the chosen order. `rank` is the ids in relevance order (set while a text is
 * searched); "relevance" without one falls back to favourites first.
 */
export function sortRecipes(
  list: readonly RecipeSummary[],
  key: SortKey,
  rank: readonly string[] | null = null,
): RecipeSummary[] {
  const items = [...list];
  switch (key) {
    case 'relevance': {
      if (!rank) return sortRecipes(list, 'favorites');
      const position = new Map(rank.map((id, index) => [id, index]));
      return items.sort(
        (a, b) => (position.get(a.id) ?? rank.length) - (position.get(b.id) ?? rank.length),
      );
    }
    case 'title':
      return items.sort(byTitle);
    case 'recent':
      return items.sort((a, b) => b.createdAt - a.createdAt || byTitle(a, b));
    case 'edited':
      return items.sort((a, b) => b.updatedAt - a.updatedAt || byTitle(a, b));
    case 'quickest':
      return items.sort((a, b) => {
        const x = totalMinutes(a);
        const y = totalMinutes(b);
        if (x === null && y === null) return byTitle(a, b);
        if (x === null) return 1;
        if (y === null) return -1;
        return x - y || byTitle(a, b);
      });
    default:
      return items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || byTitle(a, b));
  }
}

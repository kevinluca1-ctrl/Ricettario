// Sorting and the quick filters of the overview. Pure; the screen passes what it has.
import type { RecipeSummary } from '@/db/repositories/recipes';

export const SORT_KEYS = [
  'favorites',
  'title',
  'recent',
  'edited',
  'quickest',
  'athome',
  'relevance',
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type QuickFilter = {
  favorite: boolean;
  photo: boolean;
  /** Longest total time in minutes; recipes without a time never pass it. */
  maxMinutes: number | null;
  /** Only recipes with everything at home (needs the pantry). */
  atHome: boolean;
};

/** How much of each recipe is at home: lines that count, and how many are missing. */
export type CookMap = ReadonlyMap<string, { total: number; missing: number }>;

export const NO_QUICK_FILTER: QuickFilter = {
  favorite: false,
  photo: false,
  maxMinutes: null,
  atHome: false,
};

export const hasQuickFilter = (quick: QuickFilter) =>
  quick.favorite || quick.photo || quick.atHome || quick.maxMinutes !== null;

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
  cook: CookMap = new Map(),
): RecipeSummary[] {
  return list.filter((recipe) => {
    if (quick.favorite && !recipe.isFavorite) return false;
    if (quick.photo && !recipe.coverUri) return false;
    if (quick.atHome) {
      const known = cook.get(recipe.id);
      if (!known || known.total === 0 || known.missing > 0) return false;
    }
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
  cook: CookMap = new Map(),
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
    case 'athome':
      return items.sort((a, b) => {
        const x = cook.get(a.id);
        const y = cook.get(b.id);
        // Recipes with no lines (nothing to check) go last; then fewest missing, then most lines at home.
        const rank = (c: typeof x) => (!c || c.total === 0 ? Infinity : c.missing / c.total);
        return rank(x) - rank(y) || (x?.missing ?? 0) - (y?.missing ?? 0) || byTitle(a, b);
      });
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

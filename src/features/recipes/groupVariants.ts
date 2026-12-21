// The overview shows one card per dish: a variant is folded into the recipe it came from and
// only shows as a count on that card. A variant whose original is not in the list (a filter
// or a search hides it, or it was deleted) still shows, as a card of its own that says what
// it is a variant of. Pure, so it is easy to test.
import type { RecipeSummary } from '@/db/repositories/recipes';

export type OverviewEntry = {
  recipe: RecipeSummary;
  /** All variants folded into this card, including variants of variants. */
  variantCount: number;
  /** Title of the original when this card is a variant shown on its own. */
  variantOf: string | null;
  /** A variant shown on its own whose original is gone. */
  isLoneVariant: boolean;
};

export function groupVariants(list: readonly RecipeSummary[]): OverviewEntry[] {
  const byId = new Map(list.map((recipe) => [recipe.id, recipe]));
  // The nearest ancestor that is in the list, or null when the recipe stands alone.
  const shownRoot = (recipe: RecipeSummary): string | null => {
    const seen = new Set<string>([recipe.id]);
    let current: RecipeSummary | undefined = recipe;
    let root: string | null = null;
    while (current?.parentRecipeId) {
      // A loop in the data must not hide recipes: they all stand alone.
      if (seen.has(current.parentRecipeId)) return null;
      const parent: RecipeSummary | undefined = byId.get(current.parentRecipeId);
      if (!parent) break;
      seen.add(parent.id);
      root = parent.id;
      current = parent;
    }
    return root;
  };

  const counts = new Map<string, number>();
  const folded = new Set<string>();
  for (const recipe of list) {
    const root = shownRoot(recipe);
    if (root === null) continue;
    folded.add(recipe.id);
    counts.set(root, (counts.get(root) ?? 0) + 1);
  }

  return list
    .filter((recipe) => !folded.has(recipe.id))
    .map((recipe) => {
      const isVariant = recipe.parentRecipeId !== null || recipe.variantType !== null;
      return {
        recipe,
        variantCount: counts.get(recipe.id) ?? 0,
        variantOf: isVariant ? recipe.parentTitle : null,
        isLoneVariant: isVariant && recipe.parentTitle === null,
      };
    });
}

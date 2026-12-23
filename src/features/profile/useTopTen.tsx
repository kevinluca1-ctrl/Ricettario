// Putting a recipe among the ten best, from the profile or from the recipe itself. With ten in
// the list the user says which one makes room: nothing is replaced silently.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { addTopRecipe, listTopRecipeIds, replaceTopRecipe } from '@/db/repositories/profile';
import { listRecipes, type RecipeSummary } from '@/db/repositories/recipes';
import { useTitleChoice } from '@/features/titles/useTitles';

import { PickDialog, type PickOption } from './PickDialog';

/** A recipe to pick from a list, found by either name. */
export const recipeOption = ({ id, title, otherTitle }: RecipeSummary): PickOption => ({
  id,
  label: title,
  overline: otherTitle,
});

/** All recipes in the app language, and the ten best of them, best first. */
export function useTopRecipes(): { recipes: RecipeSummary[]; top: RecipeSummary[] } {
  const choice = useTitleChoice();
  const recipes = useDbQuery(useCallback((db) => listRecipes(db, {}, choice), [choice]));
  const ids = useDbQuery(listTopRecipeIds);
  const top = useMemo(
    () => ids.flatMap((id) => recipes.find((recipe) => recipe.id === id) ?? []),
    [ids, recipes],
  );
  return { recipes, top };
}

export function useAddToTopTen(onAdded?: () => void): {
  add: (recipeId: string) => void;
  /** The question which recipe makes room; render it on the screen. */
  question: ReactNode;
} {
  const mutate = useDbMutation();
  const [waiting, setWaiting] = useState<string | null>(null);
  const add = (recipeId: string) => {
    if (mutate((db) => addTopRecipe(db, recipeId))) onAdded?.();
    else setWaiting(recipeId);
  };
  const question = waiting ? (
    <MakeRoom recipeId={waiting} onReplaced={onAdded} onDismiss={() => setWaiting(null)} />
  ) : null;
  return { add, question };
}

function MakeRoom({
  recipeId,
  onReplaced,
  onDismiss,
}: {
  recipeId: string;
  onReplaced?: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const mutate = useDbMutation();
  const { recipes, top } = useTopRecipes();
  const title = recipes.find((recipe) => recipe.id === recipeId)?.title ?? '';
  return (
    <PickDialog
      title={t('profile.top.fullTitle')}
      body={t('profile.top.fullBody', { title })}
      options={top.map(recipeOption)}
      value={null}
      onPick={(id) => {
        if (!id) return;
        mutate((db) => replaceTopRecipe(db, id, recipeId));
        onReplaced?.();
      }}
      onDismiss={onDismiss}
    />
  );
}

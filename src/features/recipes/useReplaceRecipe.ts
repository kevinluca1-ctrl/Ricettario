import { useCallback, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { deleteRecipe, getRecipe, toRecipeInput, updateRecipe } from '@/db/repositories/recipes';
import { deletePhotoFiles } from '@/lib/photoFiles';
import type { RecipeInput } from '@/features/recipes/schema';

import { useCreateVariant } from './useCreateVariant';

type Options = Parameters<ReturnType<typeof useCreateVariant>['create']>[1];

/**
 * Changes a saved recipe itself. With `keepOld` the recipe as it was is first copied into a
 * linked variant; when the change then fails, that copy is removed again.
 */
export function useReplaceRecipe() {
  const db = useDb();
  const mutate = useDbMutation();
  const { create } = useCreateVariant();
  const [busy, setBusy] = useState(false);
  const replace = useCallback(
    async (
      id: string,
      change: (input: RecipeInput) => RecipeInput,
      keepOld?: Options,
    ): Promise<void> => {
      setBusy(true);
      let copyId: string | null = null;
      try {
        if (keepOld) copyId = await create(id, keepOld);
        const saved = getRecipe(db, id);
        if (!saved) throw new Error(`Recipe not found: ${id}`);
        const { removedPhotoUris } = mutate((tx) =>
          updateRecipe(tx, id, change(toRecipeInput(saved))),
        );
        deletePhotoFiles(removedPhotoUris);
      } catch (error) {
        const failed = copyId;
        if (failed) deletePhotoFiles(mutate((tx) => deleteRecipe(tx, failed)).photoUris);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [create, db, mutate],
  );
  return { replace, busy };
}

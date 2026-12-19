import { useCallback } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import {
  deleteRecipe,
  getRecipe,
  toRecipeInput,
  updateRecipe,
  type RecipeDetail,
} from '@/db/repositories/recipes';
import { deletePhotoFiles } from '@/lib/photoFiles';
import type { RecipeInput } from '@/features/recipes/schema';

import { useCreateVariant } from './useCreateVariant';

type Options = Parameters<ReturnType<typeof useCreateVariant>['create']>[1];

/**
 * Creates a linked variant (a full copy, the original untouched) and then changes the copy:
 * `change` gets the copy as form input and returns the new input. Returns the new recipe id.
 */
export function useModifiedVariant() {
  const db = useDb();
  const mutate = useDbMutation();
  const { create, busy } = useCreateVariant();
  const createModified = useCallback(
    async (
      parentId: string,
      options: Options,
      change: (input: RecipeInput, copy: RecipeDetail) => RecipeInput,
    ): Promise<string> => {
      const id = await create(parentId, options);
      const copy = getRecipe(db, id);
      if (!copy) throw new Error(`Variant not found: ${id}`);
      try {
        const removed = mutate((tx) => updateRecipe(tx, id, change(toRecipeInput(copy), copy)));
        deletePhotoFiles(removed.removedPhotoUris);
      } catch (error) {
        // Do not leave a half-made copy in the archive when the change did not go through.
        const { photoUris } = mutate((tx) => deleteRecipe(tx, id));
        deletePhotoFiles(photoUris);
        throw error;
      }
      return id;
    },
    [create, db, mutate],
  );
  return { createModified, busy };
}

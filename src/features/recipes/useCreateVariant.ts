import { useCallback, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { photoCrop, type NewPhoto } from '@/db/repositories/photos';
import { getRecipe } from '@/db/repositories/recipes';
import { createVariant, type VariantOptions } from '@/db/repositories/variants';
import { copyPhotoFile, deletePhotoFiles } from '@/lib/photoFiles';

/** Copies the parent's photo files, then creates the variant in one transaction. */
export function useCreateVariant() {
  const db = useDb();
  const mutate = useDbMutation();
  const [busy, setBusy] = useState(false);

  const create = useCallback(
    async (parentId: string, options: Omit<VariantOptions, 'photos'>): Promise<string> => {
      setBusy(true);
      const copied: string[] = [];
      try {
        const parent = getRecipe(db, parentId);
        if (!parent) throw new Error(`Recipe not found: ${parentId}`);
        const photos: NewPhoto[] = [];
        for (const photo of parent.photos) {
          const path = await copyPhotoFile(photo.uriLocal);
          copied.push(path);
          photos.push({ path, width: photo.width, height: photo.height, crop: photoCrop(photo) });
        }
        return mutate((tx) => createVariant(tx, parentId, { ...options, photos }));
      } catch (error) {
        deletePhotoFiles(copied);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [db, mutate],
  );

  return { create, busy };
}

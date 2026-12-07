import { useCallback, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { photoAttribution, photoCrop, type NewPhoto } from '@/db/repositories/photos';
import { getRecipe, type PhotoRow } from '@/db/repositories/recipes';
import { createVariant, type VariantOptions } from '@/db/repositories/variants';
import { copyPhotoFile, deletePhotoFiles } from '@/lib/photoFiles';

/** Copies the parent's photo and step photo files, then creates the variant in one transaction. */
export function useCreateVariant() {
  const db = useDb();
  const mutate = useDbMutation();
  const [busy, setBusy] = useState(false);

  const create = useCallback(
    async (
      parentId: string,
      options: Omit<VariantOptions, 'photos' | 'stepPhotos'>,
    ): Promise<string> => {
      setBusy(true);
      const copied: string[] = [];
      try {
        const parent = getRecipe(db, parentId);
        if (!parent) throw new Error(`Recipe not found: ${parentId}`);
        const copy = async (photo: PhotoRow): Promise<NewPhoto> => {
          const path = await copyPhotoFile(photo.uriLocal);
          copied.push(path);
          return {
            path,
            width: photo.width,
            height: photo.height,
            crop: photoCrop(photo),
            attribution: photoAttribution(photo),
          };
        };
        const photos: NewPhoto[] = [];
        for (const photo of parent.photos) photos.push(await copy(photo));
        const stepPhotos: NewPhoto[][] = [];
        for (const step of parent.steps) {
          const copies: NewPhoto[] = [];
          for (const photo of step.photos) copies.push(await copy(photo));
          stepPhotos.push(copies);
        }
        return mutate((tx) => createVariant(tx, parentId, { ...options, photos, stepPhotos }));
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

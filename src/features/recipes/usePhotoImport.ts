import { useCallback } from 'react';

import { useDbMutation } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import type { StoredPhoto } from '@/lib/photoFiles';

export type { PhotoImportError } from '@/features/photos/usePhotoPicker';

/**
 * Picks photos from the camera or gallery, stores them in the app and links them
 * to a recipe. `onAdded` receives the new photo ids, e.g. to open the crop editor.
 */
export function usePhotoImport(recipeId: string, onAdded?: (photoIds: string[]) => void) {
  const mutate = useDbMutation();
  const link = useCallback(
    (stored: StoredPhoto[]) => {
      const ids = mutate((db) => addRecipePhotos(db, recipeId, stored));
      onAdded?.(ids);
    },
    [mutate, recipeId, onAdded],
  );
  return usePhotoPicker(link);
}

import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';

import { useDbMutation } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { deletePhotoFiles, importPhoto, type StoredPhoto } from '@/lib/photoFiles';

export type PhotoImportError = 'cameraDenied' | 'importFailed';

/** Picks photos from the camera or gallery, stores them in the app and links them to a recipe. */
export function usePhotoImport(recipeId: string) {
  const mutate = useDbMutation();
  const [importing, setImporting] = useState(0);
  const [error, setError] = useState<PhotoImportError | null>(null);

  const store = useCallback(
    async (assets: ImagePicker.ImagePickerAsset[]) => {
      if (assets.length === 0) return;
      setImporting(assets.length);
      const stored: StoredPhoto[] = [];
      try {
        for (const asset of assets) {
          stored.push(await importPhoto(asset.uri, { width: asset.width, height: asset.height }));
        }
        mutate((db) => addRecipePhotos(db, recipeId, stored));
      } catch {
        // Do not leave orphan files behind when something failed halfway.
        deletePhotoFiles(stored.map((photo) => photo.path));
        setError('importFailed');
      } finally {
        setImporting(0);
      }
    },
    [mutate, recipeId],
  );

  const fromCamera = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('cameraDenied');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled) await store(result.assets);
  }, [store]);

  const fromGallery = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 1,
    });
    if (!result.canceled) await store(result.assets);
  }, [store]);

  return { fromCamera, fromGallery, importing, error, clearError: () => setError(null) };
}

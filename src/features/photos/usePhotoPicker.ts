import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';

import { deletePhotoFiles, importPhoto, type StoredPhoto } from '@/lib/photoFiles';

export type PhotoImportError = 'cameraDenied' | 'importFailed';

/**
 * Takes photos with the camera or picks them from the gallery and stores them in the
 * app (shrunk JPEG plus list thumbnail). `onStored` decides where they belong; if it
 * throws, the stored files are deleted again.
 */
export function usePhotoPicker(onStored: (photos: StoredPhoto[]) => void) {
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
        onStored(stored);
      } catch {
        // Do not leave orphan files behind when something failed halfway.
        deletePhotoFiles(stored.map((photo) => photo.path));
        setError('importFailed');
      } finally {
        setImporting(0);
      }
    },
    [onStored],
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

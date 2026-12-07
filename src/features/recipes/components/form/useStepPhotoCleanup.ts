import { useEffect, useRef } from 'react';

import { deletePhotoFiles } from '@/lib/photoFiles';
import { unsavedPhotoFiles } from '../../form';
import type { RecipeInput } from '../../schema';

/**
 * Step photos are stored as soon as they are picked. When the form closes, files that
 * did not make it into the saved recipe (dialog cancelled, photo removed, form
 * discarded) are deleted again.
 */
export function useStepPhotoCleanup(saved: RecipeInput | null) {
  const stored = useRef<string[]>([]);
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  useEffect(
    () => () => {
      deletePhotoFiles(unsavedPhotoFiles(stored.current, savedRef.current));
    },
    [],
  );
  return (paths: string[]) => {
    stored.current.push(...paths);
  };
}

// Keeps one AI drawing as a step photo (docs/adr/0011). The drawing is stored like any
// photo but credited as an AI illustration, so every screen and export can label it.
import type { AppDb } from '@/db/types';
import { addStepPhotos, type PhotoAttribution } from '@/db/repositories/photos';
import type { Illustration } from '@/features/import/ai/illustrate';
import { deletePhotoFiles, importPhotoFromBase64 } from '@/lib/photoFiles';

/** Marks a photo as an AI image, with the model that made it. */
export function aiAttribution(illustration: Illustration): PhotoAttribution {
  return {
    source: 'ai_illustration',
    author: illustration.model,
    license: null,
    licenseUrl: null,
    sourceUrl: null,
  };
}

/** Adds the drawing to the end of the step's photos; returns the new photo id. */
export async function saveIllustration(
  mutate: <T>(mutation: (db: AppDb) => T) => T,
  stepId: string,
  illustration: Illustration,
): Promise<string> {
  const stored = await importPhotoFromBase64(illustration.image.data);
  try {
    const [id] = mutate((db) =>
      addStepPhotos(db, stepId, [
        {
          path: stored.path,
          thumbPath: stored.thumbPath,
          width: stored.width,
          height: stored.height,
          attribution: aiAttribution(illustration),
        },
      ]),
    );
    if (!id) throw new Error('Drawing was not saved');
    return id;
  } catch (error) {
    // No file may be left behind without a row that owns it.
    deletePhotoFiles([stored.path, ...(stored.thumbPath ? [stored.thumbPath] : [])]);
    throw error;
  }
}

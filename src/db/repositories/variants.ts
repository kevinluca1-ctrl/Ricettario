import { eq } from 'drizzle-orm';

import { recipes } from '../schema/tables';
import type { VariantType } from '../schema/types';
import type { AppDb } from '../types';
import { addRecipePhotos, type NewPhoto } from './photos';
import { createRecipe, getRecipe, toRecipeInput } from './recipes';
import { copyTranslations } from './translations';

export type VariantOptions = {
  variantType: VariantType;
  title: string;
  variantSummary: string | null;
  /** Copies of the parent's photo files, in the parent's photo order. */
  photos?: readonly NewPhoto[];
  /**
   * Copies of the parent's step photo files, per step in the parent's step order.
   * Steps without copies get no photos: a variant never shares files with its parent.
   */
  stepPhotos?: readonly (readonly NewPhoto[])[];
};

/**
 * Creates a new recipe linked to its parent, copying everything the parent has
 * (ingredients, steps, origins, themes, photos and step photos). The parent is never modified.
 */
export function createVariant(
  db: AppDb,
  parentId: string,
  options: VariantOptions,
  now: () => number = Date.now,
): string {
  return db.transaction((tx) => {
    const parent = getRecipe(tx, parentId);
    if (!parent) throw new Error(`Recipe not found: ${parentId}`);

    const input = toRecipeInput(parent);
    const steps = input.steps.map((step, index) => ({
      ...step,
      photos: (options.stepPhotos?.[index] ?? []).map((photo) => ({
        path: photo.path,
        thumbPath: photo.thumbPath ?? null,
        width: photo.width,
        height: photo.height,
      })),
    }));
    const id = createRecipe(
      tx,
      { ...input, title: options.title, steps },
      {
        now,
        parentRecipeId: parentId,
        variantType: options.variantType,
        variantSummary: options.variantSummary?.trim() || null,
        languageOriginal: parent.recipe.languageOriginal,
      },
    );
    // Fields that are not part of the editable input travel along too.
    tx.update(recipes)
      .set({
        sourceType: parent.recipe.sourceType,
        sourceRef: parent.recipe.sourceRef,
        rating: null,
        isFavorite: false,
      })
      .where(eq(recipes.id, id))
      .run();

    copyTranslations(tx, parentId, { id, title: options.title });

    const copies = options.photos ?? [];
    if (copies.length > 0) {
      const newIds = addRecipePhotos(tx, id, copies, now);
      // Keep the parent's cover choice.
      const coverIndex = parent.photos.findIndex(
        (photo) => photo.id === parent.recipe.coverPhotoId,
      );
      const coverId = newIds[coverIndex] ?? newIds[0] ?? null;
      tx.update(recipes).set({ coverPhotoId: coverId }).where(eq(recipes.id, id)).run();
    }
    return id;
  });
}

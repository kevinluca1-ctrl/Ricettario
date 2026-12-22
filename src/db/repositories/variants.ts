import { and, eq, getTableColumns, inArray } from 'drizzle-orm';

import { recipeTitles, type RecipeTitles, type TitleChoice } from '@/features/titles/titles';
import { photos, recipes, recipeTranslations } from '../schema/tables';
import type { VariantType } from '../schema/types';
import type { AppDb } from '../types';
import { addRecipePhotos, type NewPhoto } from './photos';
import { createRecipe, getRecipe, toRecipeInput, type PhotoRow } from './recipes';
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

export type VariantGroupMember = RecipeTitles & {
  id: string;
  parentRecipeId: string | null;
  /** Null for the original. */
  variantType: VariantType | null;
  variantSummary: string | null;
  cover: PhotoRow | null;
};

/**
 * A recipe with everything it is related to by variants: the original first, then each variant
 * followed by the variants made from it. The same list whichever member asks. Just the recipe
 * itself when it has no variants.
 */
export function getVariantGroup(db: AppDb, id: string, choice: TitleChoice): VariantGroupMember[] {
  // Up to the original. A loop in the data must not hang the app.
  const seen = new Set<string>();
  let root = id;
  for (let next: string | null = id; next && !seen.has(next);) {
    const row = db
      .select({ id: recipes.id, parentId: recipes.parentRecipeId })
      .from(recipes)
      .where(eq(recipes.id, next))
      .get();
    if (!row) break;
    seen.add(row.id);
    root = row.id;
    next = row.parentId;
  }

  const members = new Map<string, VariantGroupMember>();
  const children = new Map<string, string[]>();
  let level = [root];
  let by: 'id' | 'parentRecipeId' = 'id';
  while (level.length > 0) {
    const rows = db
      .select({
        recipe: getTableColumns(recipes),
        saved: recipeTranslations.title,
        cover: getTableColumns(photos),
      })
      .from(recipes)
      .leftJoin(
        recipeTranslations,
        and(
          eq(recipeTranslations.recipeId, recipes.id),
          eq(recipeTranslations.language, choice.language),
        ),
      )
      .leftJoin(photos, eq(photos.id, recipes.coverPhotoId))
      .where(inArray(recipes[by], level))
      .all()
      .filter(({ recipe }) => !members.has(recipe.id));
    const found = rows
      .map(({ recipe, saved, cover }) => ({
        id: recipe.id,
        parentRecipeId: recipe.parentRecipeId,
        variantType: recipe.variantType,
        variantSummary: recipe.variantSummary,
        cover,
        ...recipeTitles(recipe, saved, choice),
      }))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    for (const member of found) {
      members.set(member.id, member);
      if (by === 'parentRecipeId' && member.parentRecipeId) {
        const siblings = children.get(member.parentRecipeId) ?? [];
        children.set(member.parentRecipeId, [...siblings, member.id]);
      }
    }
    level = found.map((member) => member.id);
    by = 'parentRecipeId';
  }

  const ordered: VariantGroupMember[] = [];
  const add = (memberId: string) => {
    const member = members.get(memberId);
    if (member) ordered.push(member);
    children.get(memberId)?.forEach(add);
  };
  add(root);
  return ordered;
}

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
        // An AI image stays labelled and a credit stays named in the copy.
        attribution: photo.attribution,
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

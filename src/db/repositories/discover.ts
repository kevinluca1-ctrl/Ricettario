// Reads behind the Discover tab and the learning cards.
import { eq, isNotNull } from 'drizzle-orm';

import type { Matchable } from '@/features/discover/collections';

import {
  ingredients,
  learnCards,
  recipeIngredients,
  recipeOrigins,
  recipes,
  recipeThemes,
} from '../schema/tables';
import type { Allergen } from '../schema/types';
import type { AppDb } from '../types';

/** What the collections and the atlas look at, for every own recipe. */
export function listRecipeTraits(db: AppDb): Map<string, Matchable> {
  const traits = new Map(
    db
      .select({
        id: recipes.id,
        course: recipes.course,
        prep: recipes.prepMin,
        cook: recipes.cookMin,
        rest: recipes.restMin,
      })
      .from(recipes)
      .all()
      .map((row) => [
        row.id,
        {
          course: row.course,
          minutes: (row.prep ?? 0) + (row.cook ?? 0) + (row.rest ?? 0) || null,
          placeIds: [] as string[],
          themeIds: [] as string[],
          ingredientIds: [] as string[],
        },
      ]),
  );
  for (const row of db.select().from(recipeOrigins).all()) {
    traits.get(row.recipeId)?.placeIds.push(row.placeId);
  }
  for (const row of db.select().from(recipeThemes).all()) {
    traits.get(row.recipeId)?.themeIds.push(row.themeId);
  }
  const lines = db
    .select({ recipeId: recipeIngredients.recipeId, foodId: recipeIngredients.ingredientId })
    .from(recipeIngredients)
    .where(isNotNull(recipeIngredients.ingredientId))
    .all();
  for (const line of lines) {
    if (line.foodId) traits.get(line.recipeId)?.ingredientIds.push(line.foodId);
  }
  return traits;
}

/** Allergens of the linked foods of every recipe. Lines without a link are not counted. */
export function listRecipeAllergens(db: AppDb): Map<string, ReadonlySet<Allergen>> {
  const result = new Map<string, Set<Allergen>>();
  const rows = db
    .select({ recipeId: recipeIngredients.recipeId, allergens: ingredients.allergens })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .all();
  for (const row of rows) {
    const known = result.get(row.recipeId) ?? new Set<Allergen>();
    row.allergens.forEach((allergen) => known.add(allergen));
    result.set(row.recipeId, known);
  }
  return result;
}

export type LearnCardRow = typeof learnCards.$inferSelect;

export const learnCardId = (subject: string, ref: string, language: string) =>
  `${subject}:${ref}:${language}`;

export function getLearnCard(db: AppDb, id: string): LearnCardRow | null {
  return db.select().from(learnCards).where(eq(learnCards.id, id)).get() ?? null;
}

export function saveLearnCard(
  db: AppDb,
  card: Omit<LearnCardRow, 'updatedAt'>,
  now: number = Date.now(),
): void {
  const row = { ...card, text: card.text.trim(), sources: card.sources.trim(), updatedAt: now };
  db.insert(learnCards).values(row).onConflictDoUpdate({ target: learnCards.id, set: row }).run();
}

export function deleteLearnCard(db: AppDb, id: string): void {
  db.delete(learnCards).where(eq(learnCards.id, id)).run();
}

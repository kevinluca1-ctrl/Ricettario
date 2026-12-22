// Reads behind the Discover tab and the learning cards.
import { asc, eq, isNotNull, sql } from 'drizzle-orm';

import type { Matchable } from '@/features/discover/collections';

import { newId } from '@/lib/id';
import { normalizeName } from '@/features/suggestions/match';

import {
  dishes,
  ingredients,
  learnCards,
  myCollections,
  recipeDiets,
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
        cuisine: recipes.cuisine,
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
          cuisine: row.cuisine,
          course: row.course,
          minutes: (row.prep ?? 0) + (row.cook ?? 0) + (row.rest ?? 0) || null,
          placeIds: [] as string[],
          themeIds: [] as string[],
          ingredientIds: [] as string[],
          dietIds: [] as string[],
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
  const fitting = db
    .select({ recipeId: recipeDiets.recipeId, dietId: recipeDiets.dietId })
    .from(recipeDiets)
    .where(eq(recipeDiets.status, 'compliant'))
    .all();
  for (const row of fitting) traits.get(row.recipeId)?.dietIds.push(row.dietId);
  return traits;
}

/** Allergens of the linked foods of every recipe. Lines without a link are not counted. */
export function listRecipeAllergens(db: AppDb): Map<string, ReadonlySet<Allergen>> {
  const result = new Map<string, Set<Allergen>>();
  const withAllergens = sql`json_array_length(${ingredients.allergens}) > 0`;
  const allergensOf = new Map(
    db
      .select({ id: ingredients.id, allergens: ingredients.allergens })
      .from(ingredients)
      .where(withAllergens)
      .all()
      .map((food) => [food.id, food.allergens]),
  );
  const rows = db
    .selectDistinct({ recipeId: recipeIngredients.recipeId, foodId: ingredients.id })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(withAllergens)
    .all();
  for (const row of rows) {
    const known = result.get(row.recipeId) ?? new Set<Allergen>();
    allergensOf.get(row.foodId)?.forEach((allergen) => known.add(allergen));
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

/** What the user saved about a dish of the library, with its source, or an empty text. */
export function dishText(db: AppDb, dish: { id: string }, language: string): string {
  const card = getLearnCard(db, learnCardId('dish', dish.id, language));
  if (!card) return '';
  return [card.text, card.sources].filter(Boolean).join('\n\n');
}

/** The same for a recipe, found by its names, so a text saved in Discover shows in recipes too. */
export function dishTextFor(
  db: AppDb,
  names: readonly (string | null)[],
  language: string,
): string {
  const wanted = new Set(names.flatMap((name) => (name ? [normalizeName(name)] : [])));
  if (wanted.size === 0) return '';
  const known = new Set(
    db
      .select({ id: learnCards.id })
      .from(learnCards)
      .all()
      .map((row) => row.id),
  );
  const dish = db
    .select()
    .from(dishes)
    .all()
    .find(
      (row) =>
        known.has(learnCardId('dish', row.id, language)) &&
        [...Object.values(row.names), ...row.aliases].some(
          (name) => name && wanted.has(normalizeName(name)),
        ),
    );
  return dish ? dishText(db, dish, language) : '';
}

export type MyCollection = typeof myCollections.$inferSelect;
export type MyCollectionInput = Omit<MyCollection, 'id' | 'createdAt' | 'updatedAt'>;

export const listMyCollections = (db: AppDb): MyCollection[] =>
  db.select().from(myCollections).orderBy(asc(myCollections.createdAt)).all();

/** Creates (`id` null) or changes a collection. Returns its id. */
export function saveMyCollection(
  db: AppDb,
  id: string | null,
  input: MyCollectionInput,
  now: number = Date.now(),
): string {
  const values = { ...input, name: input.name.trim(), updatedAt: now };
  if (id) {
    db.update(myCollections).set(values).where(eq(myCollections.id, id)).run();
    return id;
  }
  const created = newId();
  db.insert(myCollections)
    .values({ id: created, createdAt: now, ...values })
    .run();
  return created;
}

export function deleteMyCollection(db: AppDb, id: string): void {
  db.delete(myCollections).where(eq(myCollections.id, id)).run();
}

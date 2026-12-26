// A name the ingredient list did not know became an ingredient of the user's own, without
// nutrition or allergens. When a newer list knows the name ("Mehl", from 1.0.1), everything that
// pointed to the own one points to the list's. What was written in a recipe stays as it is.
import { eq, sql } from 'drizzle-orm';

import { normalizeName } from '@/features/suggestions/match';

import { rebuildAllRecipeFacts } from '../repositories/derived';
import { listIngredients } from '../repositories/ingredients';
import {
  barcodeProducts,
  foodAisles,
  ingredientNutrition,
  ingredients,
  ingredientSpellings,
  inventoryItems,
  myCollections,
  priceRecords,
  recipeIngredients,
  shoppingItems,
} from '../schema/tables';
import type { AppDb } from '../types';

/**
 * Own food -> food of the list, when all names it has mean that one. An own food with nutrition
 * values stays: they are the user's.
 */
function knownByNow(db: AppDb): Map<string, string> {
  const all = listIngredients(db);
  const byName = new Map<string, Set<string>>();
  for (const food of all) {
    if (!food.isSeeded) continue;
    for (const name of [...Object.values(food.names), ...Object.values(food.synonyms).flat()]) {
      const key = name ? normalizeName(name) : '';
      if (key) byName.set(key, (byName.get(key) ?? new Set()).add(food.id));
    }
  }
  const valued = new Set(
    db
      .select({ id: ingredientNutrition.ingredientId })
      .from(ingredientNutrition)
      .all()
      .map(({ id }) => id),
  );
  const known = new Map<string, string>();
  for (const food of all) {
    if (food.isSeeded || valued.has(food.id)) continue;
    const names = Object.values(food.names).filter((name) => name?.trim());
    const meant = new Set(names.flatMap((name) => [...(byName.get(normalizeName(name)) ?? [])]));
    const agreed = names.some((name) => byName.get(normalizeName(name))?.size === 1);
    const [id] = meant;
    if (agreed && meant.size === 1 && id) known.set(food.id, id);
  }
  return known;
}

function moveLinks(db: AppDb, from: string, to: string): void {
  for (const table of [
    recipeIngredients,
    inventoryItems,
    shoppingItems,
    barcodeProducts,
    priceRecords,
    ingredientSpellings,
  ]) {
    db.update(table).set({ ingredientId: to }).where(eq(table.ingredientId, from)).run();
  }
  // One aisle per food and shop: what the list has stays.
  for (const row of db.select().from(foodAisles).where(eq(foodAisles.ingredientId, from)).all()) {
    db.insert(foodAisles)
      .values({ ...row, id: row.id.replace(from, to), ingredientId: to })
      .onConflictDoNothing()
      .run();
  }
  db.delete(foodAisles).where(eq(foodAisles.ingredientId, from)).run();
}

export function adoptKnownFoods(db: AppDb): void {
  const known = knownByNow(db);
  if (known.size === 0) return;
  const now = (id: string) => known.get(id) ?? id;
  for (const [from, to] of known) moveLinks(db, from, to);

  const lines = db
    .select({ id: recipeIngredients.id, alternatives: recipeIngredients.alternatives })
    .from(recipeIngredients)
    .where(sql`${recipeIngredients.alternatives} <> '[]'`)
    .all();
  for (const { id, alternatives } of lines) {
    if (!alternatives.some((item) => item.ingredientId && known.has(item.ingredientId))) continue;
    const next = alternatives.map((item) =>
      item.ingredientId ? { ...item, ingredientId: now(item.ingredientId) } : item,
    );
    db.update(recipeIngredients)
      .set({ alternatives: next })
      .where(eq(recipeIngredients.id, id))
      .run();
  }
  for (const { id, ingredientIds } of db.select().from(myCollections).all()) {
    if (!ingredientIds.some((food) => known.has(food))) continue;
    db.update(myCollections)
      .set({ ingredientIds: [...new Set(ingredientIds.map(now))] })
      .where(eq(myCollections.id, id))
      .run();
  }
  for (const id of known.keys()) db.delete(ingredients).where(eq(ingredients.id, id)).run();
  rebuildAllRecipeFacts(db);
}

// Saving the foods the user confirmed from a photo of a shelf.
import { eq } from 'drizzle-orm';

import type { WhereToPut } from '@/features/pantry/homes';
import { newPlaceKey, type NewPlace, type ShelfRow } from '@/features/shelf/shelf';

import { ingredients, inventoryItems } from '../schema/tables';
import type { AppDb } from '../types';
import { addPlace, resolvePlace, targetHomeId } from './homes';
import { putInStock } from './pantry';
import { learnSpelling } from './spellings';

/**
 * New foods arrive at home; a food that was already noted gets the amount and place seen now
 * (never both amounts added up). A row without an amount leaves the noted amount alone.
 */
export function saveShelf(
  db: AppDb,
  rows: readonly ShelfRow[],
  now: number = Date.now(),
  /** Dictated storage places the user agreed to add. */
  addNewPlaces: (place: NewPlace) => boolean = () => false,
): { added: number; updated: number } {
  const result = { added: 0, updated: 0 };
  db.transaction((tx) => {
    const created = new Map<string, string>();
    /** The row's place; a named one the home did not have is added once. */
    const placeOf = (row: ShelfRow): WhereToPut => {
      const home = targetHomeId(tx);
      if (!row.newPlace || home === null || !addNewPlaces(row.newPlace)) return row;
      const key = newPlaceKey(row.newPlace);
      const placeId = created.get(key) ?? addPlace(tx, home, { ...row.newPlace, name: null }, now);
      created.set(key, placeId);
      return { location: row.newPlace.kind, placeId };
    };
    for (const row of rows.filter((item) => item.include)) {
      const where = placeOf(row);
      if (row.taught && row.ingredientId) learnSpelling(tx, row.name, row.ingredientId, now);
      const existing = row.existingId
        ? tx.select().from(inventoryItems).where(eq(inventoryItems.id, row.existingId)).get()
        : undefined;
      if (existing) {
        tx.update(inventoryItems)
          .set({
            ...(row.quantity === null ? {} : { quantity: row.quantity, unit: row.unit }),
            ...(row.expiresOn ? { expiresOn: row.expiresOn } : {}),
            ...resolvePlace(tx, where),
            updatedAt: now,
          })
          .where(eq(inventoryItems.id, existing.id))
          .run();
        result.updated += 1;
        continue;
      }
      const category = row.ingredientId
        ? (tx
            .select({ category: ingredients.category })
            .from(ingredients)
            .where(eq(ingredients.id, row.ingredientId))
            .get()?.category ?? null)
        : null;
      putInStock(
        tx,
        {
          ingredientId: row.ingredientId,
          name: row.name,
          quantity: row.quantity,
          unit: row.unit,
          kind: row.household ? 'household' : 'food',
          category,
          location: where.location,
          placeId: where.placeId,
          expiresOn: row.expiresOn,
          priceCents: null,
          storeId: null,
          barcode: null,
        },
        now,
      );
      result.added += 1;
    }
  });
  return result;
}

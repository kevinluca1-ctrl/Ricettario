// Saving the foods the user confirmed from a photo of a shelf.
import { eq } from 'drizzle-orm';

import type { ShelfRow } from '@/features/shelf/shelf';

import { ingredients, inventoryItems } from '../schema/tables';
import type { AppDb } from '../types';
import { resolvePlace } from './homes';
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
): { added: number; updated: number } {
  const result = { added: 0, updated: 0 };
  db.transaction((tx) => {
    for (const row of rows.filter((item) => item.include)) {
      if (row.taught && row.ingredientId) learnSpelling(tx, row.name, row.ingredientId, now);
      const existing = row.existingId
        ? tx.select().from(inventoryItems).where(eq(inventoryItems.id, row.existingId)).get()
        : undefined;
      if (existing) {
        tx.update(inventoryItems)
          .set({
            ...(row.quantity === null ? {} : { quantity: row.quantity, unit: row.unit }),
            ...resolvePlace(tx, row),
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
          kind: 'food',
          category,
          location: row.location,
          placeId: row.placeId,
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

// Saving a confirmed receipt: every row the user kept arrives at home, the prices go to the
// price history, and a line on the shopping list for the same food is taken off (it was bought).
import { and, eq } from 'drizzle-orm';

import { amountOf, packPriceCents, type ReceiptRow } from '@/features/receipt/receipt';
import { fold } from '@/features/search/text';

import { ingredients, shoppingItems } from '../schema/tables';
import type { AppDb } from '../types';
import { currentHomeId } from './homes';
import { putInStock } from './pantry';
import { recordPrice } from './prices';
import { learnSpelling } from './spellings';

export type ReceiptImport = { stocked: number; household: number; ticked: number };

export function importReceipt(
  db: AppDb,
  rows: readonly ReceiptRow[],
  options: {
    storeId: string | null;
    /** Prices are euro cents; a receipt in another currency is imported without prices. */
    withPrices: boolean;
    now?: number;
  },
): ReceiptImport {
  const now = options.now ?? Date.now();
  const kept = rows.filter((row) => row.include && row.kind !== 'ignore');
  const result: ReceiptImport = { stocked: 0, household: 0, ticked: 0 };
  db.transaction((tx) => {
    for (const row of kept) {
      const { quantity, unit } = amountOf(row);
      const kind = row.kind === 'household' ? 'household' : 'food';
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
          ingredientId: kind === 'food' ? row.ingredientId : null,
          name: row.name.trim() === '' ? row.text : row.name.trim(),
          quantity,
          unit,
          kind,
          category,
          location: row.location,
          placeId: row.placeId,
          priceCents: options.withPrices ? row.lineCents : null,
          storeId: options.storeId,
          barcode: null,
        },
        now,
      );
      if (kind === 'household') {
        result.household += 1;
        continue;
      }
      result.stocked += 1;
      if (row.taught && row.ingredientId) {
        for (const name of new Set([row.text, row.name])) {
          learnSpelling(tx, name, row.ingredientId, now);
        }
      }
      const pack = packPriceCents(row);
      if (options.withPrices && pack !== null) {
        recordPrice(
          tx as unknown as AppDb,
          {
            ingredientId: row.ingredientId,
            name: row.name,
            storeId: options.storeId,
            priceCents: pack,
            packQuantity: row.packQuantity ?? 1,
            packUnit: row.packQuantity !== null && row.unit ? row.unit : 'pc',
          },
          { now: () => now },
        );
      }
      // The list line for the same food is done.
      const homeId = currentHomeId(tx);
      const open = tx
        .select()
        .from(shoppingItems)
        .where(and(eq(shoppingItems.checked, false), eq(shoppingItems.kind, 'food')))
        .all()
        .find(
          (line) =>
            (homeId === null || line.homeId === homeId) &&
            ((row.ingredientId !== null && line.ingredientId === row.ingredientId) ||
              fold(line.name) === fold(row.name)),
        );
      if (open) {
        tx.delete(shoppingItems).where(eq(shoppingItems.id, open.id)).run();
        result.ticked += 1;
      }
    }
  });
  return result;
}

// Products the user scanned, kept for offline use and so that a code is answered the same way
// next time (with the food the user chose, not a fresh guess).
import { eq } from 'drizzle-orm';

import { barcodeProducts } from '../schema/tables';
import type { AppDb } from '../types';

export type BarcodeProduct = typeof barcodeProducts.$inferSelect;

export function findBarcodeProduct(db: AppDb, gtin: string): BarcodeProduct | undefined {
  return db.select().from(barcodeProducts).where(eq(barcodeProducts.gtin, gtin)).get();
}

export type RememberInput = {
  gtin: string;
  name: string;
  brand?: string | null;
  ingredientId?: string | null;
  packQuantity?: number | null;
  packUnit?: string | null;
  source?: 'off' | 'user';
};

/** Saves or updates a product. What the user typed is never overwritten by the database. */
export function rememberBarcodeProduct(
  db: AppDb,
  input: RememberInput,
  now: () => number = Date.now,
): void {
  const existing = findBarcodeProduct(db, input.gtin);
  const source = input.source ?? 'user';
  if (existing?.source === 'user' && source === 'off') {
    // The database may fill an empty food or pack, but never replace the user's words.
    db.update(barcodeProducts)
      .set({
        ingredientId: existing.ingredientId ?? input.ingredientId ?? null,
        packQuantity: existing.packQuantity ?? input.packQuantity ?? null,
        packUnit: existing.packUnit ?? input.packUnit ?? null,
        updatedAt: now(),
      })
      .where(eq(barcodeProducts.gtin, input.gtin))
      .run();
    return;
  }
  db.insert(barcodeProducts)
    .values({
      gtin: input.gtin,
      name: input.name.trim(),
      brand: input.brand ?? null,
      ingredientId: input.ingredientId ?? null,
      packQuantity: input.packQuantity ?? null,
      packUnit: input.packUnit ?? null,
      source,
      updatedAt: now(),
    })
    .onConflictDoUpdate({
      target: barcodeProducts.gtin,
      set: {
        name: input.name.trim(),
        brand: input.brand ?? null,
        ingredientId: input.ingredientId ?? null,
        packQuantity: input.packQuantity ?? null,
        packUnit: input.packUnit ?? null,
        source,
        updatedAt: now(),
      },
    })
    .run();
}

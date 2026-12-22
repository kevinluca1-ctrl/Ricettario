// What the first steps count (features/guide).
import { count, eq } from 'drizzle-orm';

import { inventoryItems, recipes, shoppingItems } from '../schema/tables';
import type { AppDb } from '../types';

export function countForGuide(db: AppDb) {
  const total = (rows: { n: number }[]) => rows[0]?.n ?? 0;
  return {
    recipes: total(db.select({ n: count() }).from(recipes).all()),
    stock: total(db.select({ n: count() }).from(inventoryItems).all()),
    shopping: total(db.select({ n: count() }).from(shoppingItems).all()),
    ticked: total(
      db.select({ n: count() }).from(shoppingItems).where(eq(shoppingItems.checked, true)).all(),
    ),
  };
}

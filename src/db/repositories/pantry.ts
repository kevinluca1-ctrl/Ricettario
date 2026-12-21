// Inventory and shopping list (Phase 5 and 6). The merging and comparing is pure
// (features/pantry/stock.ts); this file reads and writes the rows.
import { and, asc, eq, getTableColumns, inArray, isNull } from 'drizzle-orm';

import {
  mergeNeeds,
  type IngredientFacts,
  type NeedLine,
  type StockChange,
  type StockItem,
} from '@/features/pantry/stock';
import { newId } from '@/lib/id';
import { defaultLocation } from '@/features/pantry/aisles';

import { ingredients, inventoryItems, recipeIngredients, shoppingItems } from '../schema/tables';
import type { StorageLocation } from '../schema/types';
import { recordPrice } from './prices';
import type { AppDb } from '../types';

export type InventoryRow = typeof inventoryItems.$inferSelect;
export type ShoppingRow = typeof shoppingItems.$inferSelect & { category: string | null };

export type InventoryInput = {
  ingredientId?: string | null;
  name: string;
  quantity?: number | null;
  unit?: string | null;
  location?: StorageLocation;
  expiresOn?: string | null;
  note?: string | null;
  priceCents?: number | null;
  storeId?: string | null;
  barcode?: string | null;
};

export type Clock = { now?: () => number };

export function listInventory(db: AppDb): InventoryRow[] {
  return db
    .select()
    .from(inventoryItems)
    .orderBy(asc(inventoryItems.location), asc(inventoryItems.name))
    .all();
}

export function addInventoryItem(db: AppDb, input: InventoryInput, clock: Clock = {}): string {
  const id = newId();
  const now = (clock.now ?? Date.now)();
  db.insert(inventoryItems)
    .values({
      id,
      ingredientId: input.ingredientId ?? null,
      name: input.name.trim(),
      quantity: input.quantity ?? null,
      unit: input.unit ?? null,
      location: input.location ?? 'pantry',
      expiresOn: input.expiresOn ?? null,
      note: input.note ?? null,
      priceCents: input.priceCents ?? null,
      storeId: input.storeId ?? null,
      barcode: input.barcode ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return id;
}

export function updateInventoryItem(
  db: AppDb,
  id: string,
  input: Partial<InventoryInput>,
  clock: Clock = {},
): void {
  const changes: Partial<typeof inventoryItems.$inferInsert> = {
    updatedAt: (clock.now ?? Date.now)(),
  };
  if (input.ingredientId !== undefined) changes.ingredientId = input.ingredientId;
  if (input.name !== undefined) changes.name = input.name.trim();
  if (input.quantity !== undefined) changes.quantity = input.quantity;
  if (input.unit !== undefined) changes.unit = input.unit;
  if (input.location !== undefined) changes.location = input.location;
  if (input.expiresOn !== undefined) changes.expiresOn = input.expiresOn;
  if (input.note !== undefined) changes.note = input.note;
  if (input.priceCents !== undefined) changes.priceCents = input.priceCents;
  if (input.storeId !== undefined) changes.storeId = input.storeId;
  if (input.barcode !== undefined) changes.barcode = input.barcode;
  db.update(inventoryItems).set(changes).where(eq(inventoryItems.id, id)).run();
}

export function deleteInventoryItem(db: AppDb, id: string): void {
  db.delete(inventoryItems).where(eq(inventoryItems.id, id)).run();
}

export const toStockItem = (row: InventoryRow): StockItem => ({
  id: row.id,
  ingredientId: row.ingredientId,
  name: row.name,
  quantity: row.quantity,
  unit: row.unit,
  expiresOn: row.expiresOn,
});

/** Density and piece weight of the library foods, for converting amounts. */
export function ingredientFacts(db: AppDb): Map<string, IngredientFacts> {
  return new Map(
    db
      .select({
        id: ingredients.id,
        densityGPerMl: ingredients.densityGPerMl,
        avgUnitWeightG: ingredients.avgUnitWeightG,
      })
      .from(ingredients)
      .all()
      .map((row) => [row.id, row]),
  );
}

/** The lines of a recipe, with amounts multiplied by `factor` (servings wanted over servings written). */
export function recipeNeedLines(db: AppDb, recipeId: string, factor = 1): NeedLine[] {
  return db
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, recipeId))
    .orderBy(asc(recipeIngredients.orderIndex))
    .all()
    .map((row) => ({
      ingredientId: row.ingredientId,
      name: row.rawText,
      quantity:
        row.quantity === null || row.scalingRule === 'to_taste'
          ? null
          : row.quantity * (row.scalingRule === 'fixed' ? 1 : factor),
      unit: row.unit,
      optional: row.optional,
      sources: [recipeId],
      alternatives: row.alternatives.map((alt) => ({
        ingredientId: alt.ingredientId,
        name: alt.rawText,
      })),
    }));
}

/** The lines of every recipe at once, for "what can I cook now". */
export function allRecipeNeedLines(db: AppDb): Map<string, NeedLine[]> {
  const byRecipe = new Map<string, NeedLine[]>();
  for (const row of db.select().from(recipeIngredients).all()) {
    const list = byRecipe.get(row.recipeId) ?? [];
    list.push({
      ingredientId: row.ingredientId,
      name: row.rawText,
      quantity: row.scalingRule === 'to_taste' ? null : row.quantity,
      unit: row.unit,
      optional: row.optional,
    });
    byRecipe.set(row.recipeId, list);
  }
  return byRecipe;
}

// ---------- Cooking takes from the stock ----------

/** Applies the planned changes; returns what is needed to undo them. */
export function applyDeduction(
  db: AppDb,
  changes: readonly StockChange[],
  clock: Clock = {},
): InventoryRow[] {
  if (changes.length === 0) return [];
  const before = db
    .select()
    .from(inventoryItems)
    .where(
      inArray(
        inventoryItems.id,
        changes.map((change) => change.id),
      ),
    )
    .all();
  const now = (clock.now ?? Date.now)();
  db.transaction((tx) => {
    for (const change of changes) {
      if (change.after <= 0)
        tx.delete(inventoryItems).where(eq(inventoryItems.id, change.id)).run();
      else
        tx.update(inventoryItems)
          .set({ quantity: change.after, updatedAt: now })
          .where(eq(inventoryItems.id, change.id))
          .run();
    }
  });
  return before;
}

/** Puts back the rows `applyDeduction` returned, also those that were used up. */
export function undoDeduction(db: AppDb, before: readonly InventoryRow[]): void {
  db.transaction((tx) => {
    for (const row of before) {
      tx.insert(inventoryItems)
        .values(row)
        .onConflictDoUpdate({ target: inventoryItems.id, set: row })
        .run();
    }
  });
}

// ---------- Shopping list ----------

export function listShopping(db: AppDb): ShoppingRow[] {
  return db
    .select({ ...getTableColumns(shoppingItems), category: ingredients.category })
    .from(shoppingItems)
    .leftJoin(ingredients, eq(ingredients.id, shoppingItems.ingredientId))
    .orderBy(asc(shoppingItems.checked), asc(shoppingItems.name))
    .all();
}

/**
 * Adds lines to the list, adding to a line of the same food that is not checked off yet
 * (200 g more flour makes 500 g, not a second flour line).
 */
export function addToShopping(db: AppDb, lines: readonly NeedLine[], clock: Clock = {}): void {
  const facts = ingredientFacts(db);
  const factsOf = (id: string) => facts.get(id) ?? {};
  const open = db.select().from(shoppingItems).where(eq(shoppingItems.checked, false)).all();
  const asLines: NeedLine[] = [
    ...open.map((row) => ({
      ingredientId: row.ingredientId,
      name: row.name,
      quantity: row.quantity,
      unit: row.unit,
      sources: row.recipeIds,
    })),
    ...lines,
  ];
  const merged = mergeNeeds(asLines, factsOf);
  const now = (clock.now ?? Date.now)();
  db.transaction((tx) => {
    tx.delete(shoppingItems).where(eq(shoppingItems.checked, false)).run();
    for (const need of merged) {
      tx.insert(shoppingItems)
        .values({
          id: newId(),
          ingredientId: need.ingredientId,
          name: need.name,
          quantity: need.quantity,
          unit: need.unit,
          checked: false,
          recipeIds: [...need.sources],
          createdAt: now,
        })
        .run();
    }
  });
}

/** Ticking a line on. Unticking forgets what was noted as bought: the line is a need again. */
export function setShoppingChecked(db: AppDb, id: string, checked: boolean): void {
  db.update(shoppingItems)
    .set(
      checked
        ? { checked }
        : {
            checked,
            boughtQuantity: null,
            boughtUnit: null,
            priceCents: null,
            storeId: null,
            barcode: null,
          },
    )
    .where(eq(shoppingItems.id, id))
    .run();
}

export type BoughtInput = {
  /** The pack as bought. Without it the amount on the line counts, and one piece without that. */
  quantity?: number | null;
  unit?: string | null;
  /** What was paid for the pack, euro cents. Optional, never required. */
  priceCents?: number | null;
  storeId?: string | null;
  barcode?: string | null;
};

/**
 * Checks a line off as bought and keeps what was noted: the pack (quantity and unit), the
 * price and the store. A price also goes to the price history, so every recipe with this food
 * gets a cost estimate. The planned amount stays on the line; the bought one goes to the stock.
 */
export function markBought(db: AppDb, id: string, input: BoughtInput = {}): void {
  const row = db.select().from(shoppingItems).where(eq(shoppingItems.id, id)).get();
  if (!row) return;
  const quantity = input.quantity ?? row.boughtQuantity ?? row.quantity;
  const unit = quantity === null ? null : (input.unit ?? row.boughtUnit ?? row.unit);
  db.update(shoppingItems)
    .set({
      checked: true,
      boughtQuantity: input.quantity === undefined ? row.boughtQuantity : input.quantity,
      boughtUnit: input.unit === undefined ? row.boughtUnit : input.unit,
      priceCents: input.priceCents === undefined ? row.priceCents : input.priceCents,
      storeId: input.storeId === undefined ? row.storeId : input.storeId,
      barcode: input.barcode === undefined ? row.barcode : input.barcode,
    })
    .where(eq(shoppingItems.id, id))
    .run();
  if (input.priceCents !== undefined && input.priceCents !== null) {
    recordPrice(db, {
      ingredientId: row.ingredientId,
      name: row.name,
      storeId: input.storeId ?? null,
      priceCents: input.priceCents,
      // A price without a pack is the price of one piece.
      packQuantity: quantity ?? 1,
      packUnit: unit ?? 'pc',
    });
  }
}

export function deleteShoppingItem(db: AppDb, id: string): void {
  db.delete(shoppingItems).where(eq(shoppingItems.id, id)).run();
}

export function clearCheckedShopping(db: AppDb): void {
  db.delete(shoppingItems).where(eq(shoppingItems.checked, true)).run();
}

/**
 * Checked items go to the stock and leave the list. What was bought is what arrives: the pack
 * from the barcode or the price sheet, else the amount on the line. Price, store and barcode
 * come along. Food already in the stock in the same place and unit, without a date, is topped
 * up instead of listed twice. Returns how many lines moved.
 */
export function moveCheckedToInventory(
  db: AppDb,
  location?: StorageLocation,
  clock: Clock = {},
): number {
  const done = db
    .select({ ...getTableColumns(shoppingItems), category: ingredients.category })
    .from(shoppingItems)
    .leftJoin(ingredients, eq(ingredients.id, shoppingItems.ingredientId))
    .where(eq(shoppingItems.checked, true))
    .all();
  db.transaction((tx) => {
    const now = (clock.now ?? Date.now)();
    for (const row of done) {
      const quantity = row.boughtQuantity ?? row.quantity;
      const unit = quantity === null ? null : (row.boughtUnit ?? row.unit);
      const place = location ?? defaultLocation(row.category);
      const same =
        row.ingredientId && quantity !== null
          ? tx
              .select()
              .from(inventoryItems)
              .where(
                and(
                  eq(inventoryItems.ingredientId, row.ingredientId),
                  eq(inventoryItems.location, place),
                  isNull(inventoryItems.expiresOn),
                  unit === null ? isNull(inventoryItems.unit) : eq(inventoryItems.unit, unit),
                ),
              )
              .all()
              .find((item) => item.quantity !== null)
          : undefined;
      if (same && same.quantity !== null && quantity !== null) {
        tx.update(inventoryItems)
          .set({
            quantity: same.quantity + quantity,
            priceCents: row.priceCents ?? same.priceCents,
            storeId: row.storeId ?? same.storeId,
            barcode: row.barcode ?? same.barcode,
            updatedAt: now,
          })
          .where(eq(inventoryItems.id, same.id))
          .run();
        continue;
      }
      tx.insert(inventoryItems)
        .values({
          id: newId(),
          ingredientId: row.ingredientId,
          name: row.name,
          quantity,
          unit,
          location: place,
          expiresOn: null,
          note: null,
          priceCents: row.priceCents,
          storeId: row.storeId,
          barcode: row.barcode,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
    tx.delete(shoppingItems).where(eq(shoppingItems.checked, true)).run();
  });
  return done.length;
}

// Stores and the prices the user entered (Phase 8). Unit prices and estimates are pure
// (features/prices); this file reads and writes the rows.
import { and, asc, desc, eq } from 'drizzle-orm';

import type { Aisle, AisleFact } from '@/features/pantry/aisles';
import { priceStats, type PriceRecord, type PriceStats } from '@/features/prices/prices';
import { fold } from '@/features/search/text';
import { newId } from '@/lib/id';

import { foodAisles, priceRecords, stores } from '../schema/tables';
import type { StoreKind } from '../schema/types';
import type { AppDb } from '../types';

export type StoreRow = typeof stores.$inferSelect;
type Clock = { now?: () => number };

/** Stores for the pick list: favourites first, then the order set, then by name. Hidden ones left out. */
export function listStores(db: AppDb, options: { includeHidden?: boolean } = {}): StoreRow[] {
  return db
    .select()
    .from(stores)
    .orderBy(desc(stores.isFavorite), asc(stores.sortOrder), asc(stores.name))
    .all()
    .filter((store) => options.includeHidden || !store.isHidden);
}

/**
 * "Other...": a store the user typed. A name that already exists (any case, accents ignored)
 * is reused, and unhidden if it was hidden, so the pick list never gets a second "Rewe".
 */
export function addStore(db: AppDb, name: string, kind: StoreKind = 'other'): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  const existing = db
    .select()
    .from(stores)
    .all()
    .find((store) => fold(store.name) === fold(clean));
  if (existing) {
    if (existing.isHidden)
      db.update(stores).set({ isHidden: false }).where(eq(stores.id, existing.id)).run();
    return existing.id;
  }
  const id = newId();
  const last = db
    .select({ sortOrder: stores.sortOrder })
    .from(stores)
    .orderBy(desc(stores.sortOrder))
    .get();
  db.insert(stores)
    .values({
      id,
      name: clean,
      kind,
      country: null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      isSeeded: false,
    })
    .run();
  return id;
}

export function updateStore(
  db: AppDb,
  id: string,
  changes: Partial<Pick<StoreRow, 'name' | 'kind' | 'isHidden' | 'isFavorite' | 'sortOrder'>>,
): void {
  const next = { ...changes, ...(changes.name !== undefined ? { name: changes.name.trim() } : {}) };
  db.update(stores).set(next).where(eq(stores.id, id)).run();
}

export type PriceInput = {
  ingredientId: string | null;
  name: string;
  storeId: string | null;
  priceCents: number;
  packQuantity: number;
  packUnit: string;
};

/** Notes a price. With a known `id` (a purchase that is corrected) it replaces the earlier one. */
export function recordPrice(
  db: AppDb,
  input: PriceInput,
  clock: Clock = {},
  id: string = newId(),
): string {
  const row = { id, ...input, recordedAt: (clock.now ?? Date.now)() };
  db.insert(priceRecords)
    .values(row)
    .onConflictDoUpdate({ target: priceRecords.id, set: row })
    .run();
  return id;
}

export function deletePriceRecord(db: AppDb, id: string): void {
  db.delete(priceRecords).where(eq(priceRecords.id, id)).run();
}

/** All prices of one ingredient, newest first. */
export function listPriceRecords(db: AppDb, ingredientId: string): PriceRecord[] {
  return db
    .select()
    .from(priceRecords)
    .where(eq(priceRecords.ingredientId, ingredientId))
    .orderBy(desc(priceRecords.recordedAt))
    .all()
    .flatMap((row) => (row.ingredientId ? [{ ...row, ingredientId: row.ingredientId }] : []));
}

/** Statistics per ingredient, for the cost estimate of every recipe. */
export function priceStatsByIngredient(db: AppDb): Map<string, PriceStats> {
  const byIngredient = new Map<string, PriceRecord[]>();
  for (const row of db.select().from(priceRecords).all()) {
    if (!row.ingredientId) continue;
    const list = byIngredient.get(row.ingredientId) ?? [];
    list.push({ ...row, ingredientId: row.ingredientId });
    byIngredient.set(row.ingredientId, list);
  }
  const result = new Map<string, PriceStats>();
  for (const [id, records] of byIngredient) {
    const stats = priceStats(records);
    if (stats) result.set(id, stats);
  }
  return result;
}

/** The store of the newest price, to offer it again. */
export function lastUsedStoreId(db: AppDb): string | null {
  const row = db
    .select({ storeId: priceRecords.storeId })
    .from(priceRecords)
    .orderBy(desc(priceRecords.recordedAt))
    .get();
  return row?.storeId ?? null;
}

/** Swaps a store with its neighbour in the list (favourites stay on top of the others). */
export function moveStore(db: AppDb, id: string, by: -1 | 1): void {
  const all = listStores(db, { includeHidden: true });
  const index = all.findIndex((store) => store.id === id);
  const other = all[index + by];
  const store = all[index];
  if (!store || !other || store.isFavorite !== other.isFavorite) return;
  const next = [...all];
  next[index] = other;
  next[index + by] = store;
  db.transaction((tx) => {
    next.forEach((row, sortOrder) => {
      tx.update(stores).set({ sortOrder }).where(eq(stores.id, row.id)).run();
    });
  });
}

/** Deletes a store the user typed. Prices noted there stay, without a store. */
export function deleteStore(db: AppDb, id: string): void {
  db.delete(stores)
    .where(and(eq(stores.id, id), eq(stores.isSeeded, false)))
    .run();
}

/** True when another store already has this name. */
export function storeNameTaken(all: readonly StoreRow[], id: string, name: string): boolean {
  return all.some((store) => store.id !== id && fold(store.name) === fold(name.trim()));
}

export function listAisles(db: AppDb): AisleFact[] {
  return db.select().from(foodAisles).all();
}

/** Notes where a food stands in one shop, or in any shop when none is chosen. */
export function setAisle(
  db: AppDb,
  storeId: string | null,
  ingredientId: string,
  aisle: Aisle,
): void {
  db.insert(foodAisles)
    .values({ id: `${storeId ?? 'any'}:${ingredientId}`, storeId, ingredientId, aisle })
    .onConflictDoUpdate({ target: foodAisles.id, set: { aisle } })
    .run();
}

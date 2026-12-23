// Inventory and shopping list (Phase 5 and 6). The merging and comparing is pure
// (features/pantry/stock.ts); this file reads and writes the rows.
import { and, asc, eq, getTableColumns, inArray, isNull } from 'drizzle-orm';

import {
  checkNeeds,
  mergeNeeds,
  toBuy,
  type IngredientFacts,
  type NeedLine,
  type StockChange,
  type StockItem,
} from '@/features/pantry/stock';
import { newId } from '@/lib/id';
import type { SwapRules } from '@/features/pantry/substitutes';
import { guessPlace } from '@/features/ingredients/guessPlace';
import { defaultLocation } from '@/features/pantry/aisles';
import { fold } from '@/features/search/text';

import {
  dietDefinitions,
  ingredients,
  inventoryItems,
  recipeDiets,
  recipeIngredients,
  shoppingItems,
  storagePlaces,
} from '../schema/tables';
import type { ItemKind, StorageLocation } from '../schema/types';
import { currentHomeId, placesOfHome, resolvePlace, targetHomeId } from './homes';
import { deletePriceRecord, recordPrice } from './prices';
import type { AppDb } from '../types';

export type InventoryRow = typeof inventoryItems.$inferSelect;
export type ShoppingRow = typeof shoppingItems.$inferSelect & { category: string | null };

export type InventoryInput = {
  ingredientId?: string | null;
  name: string;
  quantity?: number | null;
  unit?: string | null;
  location?: StorageLocation;
  /** The storage place; without it the first of that kind in the home on screen. */
  placeId?: string | null;
  expiresOn?: string | null;
  note?: string | null;
  priceCents?: number | null;
  storeId?: string | null;
  barcode?: string | null;
  kind?: ItemKind;
};

export type Clock = { now?: () => number };

export function listInventory(db: AppDb): InventoryRow[] {
  return db
    .select()
    .from(inventoryItems)
    .orderBy(asc(inventoryItems.location), asc(inventoryItems.name))
    .all();
}

/** What is in the home on screen, or in all of them. Recipes are checked against this. */
export function listStock(db: AppDb): InventoryRow[] {
  const homeId = currentHomeId(db);
  const rows = listInventory(db);
  if (homeId === null) return rows;
  const here = new Set(placesOfHome(db, homeId).map((place) => place.id));
  return rows.filter((row) => row.placeId === null || here.has(row.placeId));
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
      ...resolvePlace(db, { location: input.location ?? 'pantry', placeId: input.placeId }),
      expiresOn: input.expiresOn ?? null,
      note: input.note ?? null,
      priceCents: input.priceCents ?? null,
      storeId: input.storeId ?? null,
      barcode: input.barcode ?? null,
      kind: input.kind ?? 'food',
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
  if (input.location !== undefined || input.placeId) {
    const item = db.select().from(inventoryItems).where(eq(inventoryItems.id, id)).get();
    Object.assign(
      changes,
      resolvePlace(
        db,
        { location: input.location ?? item?.location ?? 'pantry', placeId: input.placeId },
        homeOfPlace(db, item?.placeId ?? null),
      ),
    );
  }
  if (input.expiresOn !== undefined) changes.expiresOn = input.expiresOn;
  if (input.note !== undefined) changes.note = input.note;
  if (input.priceCents !== undefined) changes.priceCents = input.priceCents;
  if (input.storeId !== undefined) changes.storeId = input.storeId;
  if (input.barcode !== undefined) changes.barcode = input.barcode;
  if (input.kind !== undefined) changes.kind = input.kind;
  db.update(inventoryItems).set(changes).where(eq(inventoryItems.id, id)).run();
}

const homeOfPlace = (db: Pick<AppDb, 'select'>, placeId: string | null): string | null =>
  placeId === null
    ? null
    : (db.select().from(storagePlaces).where(eq(storagePlaces.id, placeId)).get()?.homeId ?? null);

/** Puts several things into another place at once. */
export function moveInventory(
  db: AppDb,
  ids: readonly string[],
  placeId: string,
  clock: Clock = {},
): void {
  db.update(inventoryItems)
    .set({
      ...resolvePlace(db, { location: 'pantry', placeId }),
      updatedAt: (clock.now ?? Date.now)(),
    })
    .where(inArray(inventoryItems.id, [...ids]))
    .run();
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
  const rows = db
    .select({
      recipeId: recipeIngredients.recipeId,
      ingredientId: recipeIngredients.ingredientId,
      rawText: recipeIngredients.rawText,
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      scalingRule: recipeIngredients.scalingRule,
      optional: recipeIngredients.optional,
    })
    .from(recipeIngredients)
    .all();
  for (const row of rows) {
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

/** What several recipes need and is not at home, as written in the recipes, in one list. */
export function missingForRecipes(
  db: AppDb,
  recipeIds: readonly string[],
  stock: readonly InventoryRow[],
): NeedLine[] {
  const facts = ingredientFacts(db);
  const factsOf = (id: string) => facts.get(id) ?? {};
  const needs = mergeNeeds(
    recipeIds.flatMap((id) => recipeNeedLines(db, id)),
    factsOf,
  );
  return toBuy(checkNeeds(needs, stock.map(toStockItem), factsOf));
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

/** The list of the home on screen, or of all of them. */
export function listShoppingNow(db: AppDb): ShoppingRow[] {
  const homeId = currentHomeId(db);
  return listShopping(db).filter(
    (row) => homeId === null || row.homeId === null || row.homeId === homeId,
  );
}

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
  const homeId = targetHomeId(db);
  const foodOpen = and(
    eq(shoppingItems.checked, false),
    eq(shoppingItems.kind, 'food'),
    homeId === null ? isNull(shoppingItems.homeId) : eq(shoppingItems.homeId, homeId),
  );
  const open = db.select().from(shoppingItems).where(foodOpen).all();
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
    tx.delete(shoppingItems).where(foodOpen).run();
    for (const need of merged) {
      tx.insert(shoppingItems)
        .values({
          id: newId(),
          homeId,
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

/** A household item (not food) on the list. The same name on the open list is not added twice. */
export function addHouseholdToShopping(db: AppDb, name: string, clock: Clock = {}): void {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean === '') return;
  const homeId = targetHomeId(db);
  const same = db
    .select()
    .from(shoppingItems)
    .where(and(eq(shoppingItems.kind, 'household'), eq(shoppingItems.checked, false)))
    .all()
    .some((row) => row.homeId === homeId && row.name.toLowerCase() === clean.toLowerCase());
  if (same) return;
  db.insert(shoppingItems)
    .values({
      id: newId(),
      homeId,
      ingredientId: null,
      name: clean,
      quantity: null,
      unit: null,
      checked: false,
      kind: 'household',
      recipeIds: [],
      createdAt: (clock.now ?? Date.now)(),
    })
    .run();
}

/** The price noted for one line of the list: correcting it must not leave the typo behind. */
const priceIdOf = (shoppingId: string) => `shopping:${shoppingId}`;

/** Ticking a line on. Unticking forgets what was noted as bought: the line is a need again. */
export function setShoppingChecked(db: AppDb, id: string, checked: boolean): void {
  if (!checked) deletePriceRecord(db, priceIdOf(id));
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
  if (input.priceCents === undefined) return;
  if (input.priceCents === null) {
    deletePriceRecord(db, priceIdOf(id));
    return;
  }
  recordPrice(
    db,
    {
      ingredientId: row.ingredientId,
      name: row.name,
      storeId: input.storeId ?? null,
      priceCents: input.priceCents,
      // A price without a pack is the price of one piece.
      packQuantity: quantity ?? 1,
      packUnit: unit ?? 'pc',
    },
    {},
    priceIdOf(id),
  );
}

export type StockArrival = {
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  kind: ItemKind;
  /** Category of the food, for the place it usually lives in. */
  category: string | null;
  /** Fixed place; otherwise the usual one for the food. */
  location?: StorageLocation;
  placeId?: string | null;
  /** The home it arrives in; without it the one on screen. */
  homeId?: string | null;
  priceCents: number | null;
  storeId: string | null;
  barcode: string | null;
  /** Something with a date is always its own row. */
  expiresOn?: string | null;
};

/** The usual place of a food; a food the library does not know is placed by its name. */
export function usualPlace(category: string | null, name: string): StorageLocation {
  return category === null ? (guessPlace(name) ?? 'pantry') : defaultLocation(category);
}

type Writer = Pick<AppDb, 'select' | 'insert' | 'update'>;

/**
 * Something bought arrives at home. Food already in the stock in the same place and unit,
 * without a date, is topped up instead of listed twice. Food the library does not know is
 * recognized by its name. Household items are always their own row. The unit comes along only
 * with an amount.
 */
export function putInStock(tx: Writer, arrival: StockArrival, now: number): void {
  const quantity = arrival.quantity;
  const unit = quantity === null ? null : arrival.unit;
  const { placeId, location } = resolvePlace(
    tx,
    {
      placeId: arrival.placeId,
      location:
        arrival.location ??
        (arrival.kind === 'household' ? 'pantry' : usualPlace(arrival.category, arrival.name)),
    },
    arrival.homeId,
  );
  const expiresOn = arrival.expiresOn ?? null;
  const same =
    arrival.kind === 'food' && expiresOn === null
      ? tx
          .select()
          .from(inventoryItems)
          .where(
            and(
              eq(inventoryItems.kind, 'food'),
              arrival.ingredientId === null
                ? isNull(inventoryItems.ingredientId)
                : eq(inventoryItems.ingredientId, arrival.ingredientId),
              placeId === null
                ? eq(inventoryItems.location, location)
                : eq(inventoryItems.placeId, placeId),
              isNull(inventoryItems.expiresOn),
              unit === null ? isNull(inventoryItems.unit) : eq(inventoryItems.unit, unit),
            ),
          )
          .all()
          .find(
            (item) =>
              (item.quantity === null) === (quantity === null) &&
              (arrival.ingredientId !== null || fold(item.name) === fold(arrival.name)),
          )
      : undefined;
  if (same) {
    tx.update(inventoryItems)
      .set({
        quantity:
          same.quantity !== null && quantity !== null ? same.quantity + quantity : same.quantity,
        priceCents: arrival.priceCents ?? same.priceCents,
        storeId: arrival.storeId ?? same.storeId,
        barcode: arrival.barcode ?? same.barcode,
        updatedAt: now,
      })
      .where(eq(inventoryItems.id, same.id))
      .run();
    return;
  }
  tx.insert(inventoryItems)
    .values({
      id: newId(),
      ingredientId: arrival.ingredientId,
      name: arrival.name,
      quantity,
      unit,
      location,
      placeId,
      expiresOn,
      note: null,
      priceCents: arrival.priceCents,
      storeId: arrival.storeId,
      barcode: arrival.barcode,
      kind: arrival.kind,
      createdAt: now,
      updatedAt: now,
    })
    .run();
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
  const done = listShoppingNow(db).filter((row) => row.checked);
  db.transaction((tx) => {
    const now = (clock.now ?? Date.now)();
    for (const row of done) {
      putInStock(
        tx,
        {
          ingredientId: row.ingredientId,
          name: row.name,
          quantity: row.boughtQuantity ?? row.quantity,
          unit: row.boughtUnit ?? row.unit,
          kind: row.kind,
          category: row.category,
          location,
          homeId: row.homeId,
          priceCents: row.priceCents,
          storeId: row.storeId,
          barcode: row.barcode,
        },
        now,
      );
    }
    tx.delete(shoppingItems)
      .where(
        inArray(
          shoppingItems.id,
          done.map((row) => row.id),
        ),
      )
      .run();
  });
  return done.length;
}

/**
 * Items and lines saved before the library knew their name ("Eggs", "Tomatoes") are linked to
 * their food. Runs after the library was updated; names it cannot place stay as they are.
 */
export function linkKnownFoods(db: AppDb, resolve: (name: string) => string | null): number {
  let linked = 0;
  db.transaction((tx) => {
    for (const table of [inventoryItems, shoppingItems] as const) {
      const rows = tx
        .select({ id: table.id, name: table.name })
        .from(table)
        .where(and(isNull(table.ingredientId), eq(table.kind, 'food')))
        .all();
      for (const row of rows) {
        const ingredientId = resolve(row.name);
        if (!ingredientId) continue;
        tx.update(table).set({ ingredientId }).where(eq(table.id, row.id)).run();
        linked += 1;
      }
    }
  });
  return linked;
}

/**
 * What a swap must respect in this recipe: the diets it fits (or might fit, while lines are
 * unknown) and the allergens it has anyway.
 */
export function swapRules(db: AppDb, recipeId: string): SwapRules {
  const traits = new Map(
    db
      .select({
        id: ingredients.id,
        flags: ingredients.dietFlags,
        allergens: ingredients.allergens,
      })
      .from(ingredients)
      // What is in an ingredient of the user's own is not known, so it is never a safe swap.
      .where(eq(ingredients.isSeeded, true))
      .all()
      .map((row) => [row.id, row]),
  );
  const broken = new Set(
    db
      .select({ dietId: recipeDiets.dietId })
      .from(recipeDiets)
      .where(and(eq(recipeDiets.recipeId, recipeId), eq(recipeDiets.status, 'not_compliant')))
      .all()
      .map((row) => row.dietId),
  );
  const excludedFlags = new Set<string>(
    db
      .select({ id: dietDefinitions.id, flags: dietDefinitions.excludedFlags })
      .from(dietDefinitions)
      .all()
      .filter((diet) => !broken.has(diet.id))
      .flatMap((diet) => diet.flags),
  );
  const allergens = new Set<string>(
    recipeNeedLines(db, recipeId).flatMap(
      (line) => traits.get(line.ingredientId ?? '')?.allergens ?? [],
    ),
  );
  return { excludedFlags, allergens, traitsOf: (id) => traits.get(id) ?? null };
}

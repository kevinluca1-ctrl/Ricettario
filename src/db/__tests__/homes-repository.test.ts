/** @jest-environment node */
import { eq, sql } from 'drizzle-orm';

import { restoreSnapshot, snapshot } from '../backup/backup';
import {
  addHome,
  addPlace,
  currentHomeId,
  ensureHomes,
  FIRST_HOME,
  listHomes,
  placesOfHome,
  setCurrentHome,
  updatePlace,
} from '../repositories/homes';
import {
  addInventoryItem,
  addToShopping,
  listInventory,
  listShopping,
  listShoppingNow,
  listStock,
  markBought,
  moveCheckedToInventory,
  moveInventory,
  updateInventoryItem,
} from '../repositories/pantry';
import { moveToTrash, purgeTrash, restoreFromTrash } from '../repositories/trash';
import { homes, inventoryItems, shoppingItems } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const line = (name: string) => ({ ingredientId: null, name, quantity: null, unit: null });

describe('homes and storage places', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });
  const freezerOf = (home: string) =>
    placesOfHome(db, home).find((place) => place.kind === 'freezer')!;

  it('starts with one home and the four usual places, once', () => {
    runSeed(db);
    ensureHomes(db);
    expect(listHomes(db)).toHaveLength(1);
    expect(placesOfHome(db, FIRST_HOME).map((place) => place.kind)).toEqual([
      'fridge',
      'freezer',
      'pantry',
      'spices',
    ]);
  });

  it('stock and lists from before homes keep everything and move to the first home', async () => {
    const old = await createTestDb();
    const now = 1;
    for (const [id, location] of [
      ['a', 'freezer'],
      ['b', 'spices'],
    ] as const) {
      old
        .insert(inventoryItems)
        .values({ id, name: id, location, createdAt: now, updatedAt: now })
        .run();
    }
    old.insert(shoppingItems).values({ id: 's', name: 'Milk', createdAt: now }).run();
    runSeed(old);
    expect(listInventory(old).map((item) => [item.id, item.location, item.placeId])).toEqual([
      ['a', 'freezer', 'home-1-freezer'],
      ['b', 'spices', 'home-1-spices'],
    ]);
    expect(listShopping(old)[0]?.homeId).toBe(FIRST_HOME);
  });

  it('new things go to the home on screen, and only its stock counts', () => {
    const cabin = addHome(db, 'Cabin');
    addInventoryItem(db, { name: 'Peas', location: 'freezer' });
    setCurrentHome(db, cabin);
    addInventoryItem(db, { name: 'Ice', location: 'freezer' });
    addToShopping(db, [line('Bread')]);
    expect(listStock(db).map((item) => [item.name, item.placeId])).toEqual([
      ['Ice', freezerOf(cabin).id],
    ]);
    setCurrentHome(db, FIRST_HOME);
    addToShopping(db, [line('Bread')]);
    expect(listStock(db).map((item) => item.name)).toEqual(['Peas']);
    expect(listShoppingNow(db)).toHaveLength(1);
    setCurrentHome(db, null);
    expect(listStock(db)).toHaveLength(2);
    expect(listShoppingNow(db)).toHaveLength(2);
  });

  it('what was bought arrives in the home whose list it was on', () => {
    const cabin = addHome(db, 'Cabin');
    addToShopping(db, [line('Bread')]);
    setCurrentHome(db, cabin);
    addToShopping(db, [line('Salt')]);
    for (const row of listShopping(db)) markBought(db, row.id);
    expect(moveCheckedToInventory(db)).toBe(1);
    expect(listShopping(db).map((row) => row.name)).toEqual(['Bread']);
    setCurrentHome(db, null);
    expect(moveCheckedToInventory(db)).toBe(1);
    const homeOf = (name: string) => {
      const item = listInventory(db).find((row) => row.name === name);
      return listHomes(db).find((home) => home.places.some((p) => p.id === item?.placeId))?.id;
    };
    expect(homeOf('Bread')).toBe(FIRST_HOME);
    expect(homeOf('Salt')).toBe(cabin);
  });

  it('two freezers are two places; the kind follows a move and a changed place', () => {
    const cellar = addPlace(db, FIRST_HOME, { kind: 'freezer', name: ' ', spot: 'Basement' });
    const id = addInventoryItem(db, { name: 'Peas', placeId: cellar });
    expect(listInventory(db)[0]).toMatchObject({ placeId: cellar, location: 'freezer' });
    updateInventoryItem(db, id, { name: 'Green peas' });
    expect(listInventory(db)[0]?.placeId).toBe(cellar);
    updatePlace(db, cellar, { kind: 'fridge', name: null, spot: 'Basement' });
    expect(listInventory(db)[0]?.location).toBe('fridge');
    moveInventory(db, [id], 'home-1-pantry');
    expect(listInventory(db)[0]).toMatchObject({ placeId: 'home-1-pantry', location: 'pantry' });
  });

  it('a home without a spice rack puts spices in the pantry', () => {
    moveToTrash(db, 'place', ['home-1-spices']);
    addInventoryItem(db, { name: 'Pepper', location: 'spices' });
    expect(listInventory(db)[0]).toMatchObject({ location: 'pantry', placeId: 'home-1-pantry' });
  });

  it('a deleted home takes its stock and list along and brings them back', () => {
    const cabin = addHome(db, 'Cabin');
    setCurrentHome(db, cabin);
    addInventoryItem(db, { name: 'Ice', location: 'freezer' });
    addToShopping(db, [line('Salt')]);
    const bin = moveToTrash(db, 'home', [cabin]);
    expect(currentHomeId(db)).toBe(FIRST_HOME);
    expect(listInventory(db)).toEqual([]);
    expect(listShopping(db)).toEqual([]);
    restoreFromTrash(db, bin);
    expect(listHomes(db)).toHaveLength(2);
    expect(listInventory(db)[0]?.placeId).toBe(freezerOf(cabin).id);
    expect(listShopping(db)[0]?.homeId).toBe(cabin);
  });

  it('an item whose place is gone for good comes back in the usual place', () => {
    const cellar = addPlace(db, FIRST_HOME, { kind: 'freezer', name: null, spot: 'Basement' });
    const id = addInventoryItem(db, { name: 'Peas', placeId: cellar });
    const item = moveToTrash(db, 'stock', [id]);
    purgeTrash(db, moveToTrash(db, 'place', [cellar]));
    expect(restoreFromTrash(db, item)).toEqual({ restored: 1, kept: 0 });
    expect(listInventory(db)[0]?.placeId).toBe('home-1-freezer');
  });

  it('homes are in the backup; a backup from before homes still restores', async () => {
    const cabin = addHome(db, 'Cabin');
    setCurrentHome(db, cabin);
    addInventoryItem(db, { name: 'Ice', location: 'freezer' });
    const data = snapshot(db);
    const other = await createTestDb();
    runSeed(other);
    restoreSnapshot(other, data);
    expect(listHomes(other)).toEqual(listHomes(db));
    expect(listInventory(other)).toEqual(listInventory(db));

    const { homes: _homes, storage_places: _places, ...tables } = data.tables;
    const without = (rows: Record<string, unknown>[] = []) =>
      rows.map(({ placeId: _place, ...row }) => row);
    restoreSnapshot(other, {
      tables: { ...tables, inventory_items: without(tables.inventory_items) },
    });
    expect(listInventory(other)[0]?.placeId).toBe('home-1-freezer');
    expect(other.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    expect(other.select().from(homes).where(eq(homes.id, cabin)).all()).toEqual([]);
  });
});

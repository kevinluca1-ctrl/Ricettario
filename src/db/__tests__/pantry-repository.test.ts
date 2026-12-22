import { restoreSnapshot, snapshot } from '../backup/backup';
import {
  addInventoryItem,
  addToShopping,
  applyDeduction,
  ingredientFacts,
  listInventory,
  listShopping,
  moveCheckedToInventory,
  markBought,
  recipeNeedLines,
  setShoppingChecked,
  toStockItem,
  undoDeduction,
  updateInventoryItem,
} from '../repositories/pantry';
import { listPriceRecords } from '../repositories/prices';
import { createRecipe } from '../repositories/recipes';
import { runSeed } from '../seed';
import { moveToTrash } from '../repositories/trash';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';
import { checkNeeds, mergeNeeds, planDeduction, toBuy } from '@/features/pantry/stock';

describe('pantry repository', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('adds, updates and deletes stock, keeping the text as written', () => {
    const id = addInventoryItem(db, {
      name: ' Mehl ',
      ingredientId: 'flour_00',
      quantity: 1,
      unit: 'kg',
    });
    expect(listInventory(db)[0]).toMatchObject({ name: 'Mehl', location: 'pantry', quantity: 1 });
    updateInventoryItem(db, id, { quantity: 0.5, location: 'fridge', expiresOn: '2027-02-01' });
    expect(listInventory(db)[0]).toMatchObject({
      quantity: 0.5,
      location: 'fridge',
      expiresOn: '2027-02-01',
    });
    moveToTrash(db, 'stock', [id]);
    expect(listInventory(db)).toEqual([]);
  });

  it('turns a recipe into need lines, scaled, with fixed and to-taste lines left alone', () => {
    const id = createRecipe(db, {
      title: 'Cake',
      servingsBase: 4,
      ingredients: [
        { rawText: 'Mehl', ingredientId: 'flour_00', quantity: 200, unit: 'g' },
        { rawText: 'Salz', quantity: 1, unit: 'pinch', scalingRule: 'to_taste' },
        { rawText: 'Backpulver', quantity: 1, unit: 'tsp', scalingRule: 'fixed' },
      ],
    });
    const lines = recipeNeedLines(db, id, 2);
    expect(lines.map((l) => [l.name, l.quantity])).toEqual([
      ['Mehl', 400],
      ['Salz', null],
      ['Backpulver', 1],
    ]);
  });

  it('diffs a recipe against the stock and shops for the rest: 500 g needed, 0.3 kg at home', () => {
    const id = createRecipe(db, {
      title: 'Bread',
      ingredients: [{ rawText: 'Mehl', ingredientId: 'flour_00', quantity: 500, unit: 'g' }],
    });
    addInventoryItem(db, { name: 'Mehl', ingredientId: 'flour_00', quantity: 0.3, unit: 'kg' });
    const facts = ingredientFacts(db);
    const factsOf = (key: string) => facts.get(key) ?? {};
    const checks = checkNeeds(
      mergeNeeds(recipeNeedLines(db, id), factsOf),
      listInventory(db).map(toStockItem),
      factsOf,
    );
    addToShopping(db, toBuy(checks));
    expect(listShopping(db)).toEqual([
      expect.objectContaining({
        ingredientId: 'flour_00',
        quantity: 200,
        unit: 'g',
        recipeIds: [id],
      }),
    ]);
  });

  it('adds to an open shopping line of the same food instead of a second line', () => {
    addToShopping(db, [{ ingredientId: 'flour_00', name: 'Mehl', quantity: 200, unit: 'g' }]);
    addToShopping(db, [{ ingredientId: 'flour_00', name: 'Mehl', quantity: 0.1, unit: 'kg' }]);
    expect(listShopping(db)).toHaveLength(1);
    expect(listShopping(db)[0]).toMatchObject({ quantity: 300, unit: 'g' });
  });

  it('checks off, moves bought items to the stock and clears the rest', () => {
    addToShopping(db, [
      { ingredientId: null, name: 'Milch', quantity: 1, unit: 'l' },
      { ingredientId: null, name: 'Eier', quantity: 6, unit: 'pc' },
    ]);
    const eggs = listShopping(db).find((r) => r.name === 'Eier');
    const milk = listShopping(db).find((r) => r.name === 'Milch');
    setShoppingChecked(db, milk!.id, true);
    expect(moveCheckedToInventory(db, 'fridge')).toBe(1);
    expect(listInventory(db)).toEqual([
      expect.objectContaining({ name: 'Milch', location: 'fridge' }),
    ]);
    expect(listShopping(db).map((r) => r.id)).toEqual([eggs!.id]);
    setShoppingChecked(db, eggs!.id, true);
    moveToTrash(db, 'shopping', [eggs!.id]);
    expect(listShopping(db)).toEqual([]);
  });

  it('what was bought lands in the stock: pack, price and store, also for lines without an amount', () => {
    addToShopping(db, [
      { ingredientId: 'spaghetti', name: 'Pasta', quantity: null, unit: null },
      { ingredientId: 'milk', name: 'Milch', quantity: 2, unit: 'pc' },
      { ingredientId: null, name: 'Brot', quantity: null, unit: null },
    ]);
    const byName = (n: string) => listShopping(db).find((r) => r.name === n)!;
    markBought(db, byName('Pasta').id, {
      quantity: 500,
      unit: 'g',
      priceCents: 129,
      storeId: 'aldi',
    });
    markBought(db, byName('Milch').id, { quantity: 1, unit: 'l', priceCents: 109 });
    markBought(db, byName('Brot').id, { priceCents: 249 });
    moveCheckedToInventory(db);
    const stock = listInventory(db);
    expect(stock.find((r) => r.name === 'Pasta')).toMatchObject({
      quantity: 500,
      unit: 'g',
      priceCents: 129,
      storeId: 'aldi',
      location: 'pantry',
    });
    expect(stock.find((r) => r.name === 'Milch')).toMatchObject({
      quantity: 1,
      unit: 'l',
      priceCents: 109,
      location: 'fridge',
    });
    expect(stock.find((r) => r.name === 'Brot')).toMatchObject({ quantity: null, priceCents: 249 });
    expect(listShopping(db)).toEqual([]);
  });

  it('a price goes to the price history: 1.29 for 500 g is 2.58 per kg, a bare price is per piece', () => {
    addToShopping(db, [
      { ingredientId: 'spaghetti', name: 'Pasta', quantity: 250, unit: 'g' },
      { ingredientId: 'milk', name: 'Milch', quantity: null, unit: null },
    ]);
    const byName = (n: string) => listShopping(db).find((r) => r.name === n)!;
    markBought(db, byName('Pasta').id, { quantity: 500, unit: 'g', priceCents: 129 });
    markBought(db, byName('Milch').id, { priceCents: 119 });
    expect(listPriceRecords(db, 'spaghetti')[0]).toMatchObject({
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
    });
    expect(listPriceRecords(db, 'milk')[0]).toMatchObject({
      priceCents: 119,
      packQuantity: 1,
      packUnit: 'pc',
    });
  });

  it('no price is fine, and unticking forgets what was noted', () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Pasta', quantity: 250, unit: 'g' }]);
    const id = listShopping(db)[0]!.id;
    markBought(db, id, { quantity: 500, unit: 'g', priceCents: 129, storeId: 'aldi' });
    expect(listShopping(db)[0]).toMatchObject({
      checked: true,
      boughtQuantity: 500,
      priceCents: 129,
    });
    setShoppingChecked(db, id, false);
    expect(listShopping(db)[0]).toMatchObject({
      checked: false,
      quantity: 250,
      boughtQuantity: null,
      priceCents: null,
      storeId: null,
    });
    markBought(db, id);
    moveCheckedToInventory(db);
    expect(listInventory(db)[0]).toMatchObject({ quantity: 250, unit: 'g', priceCents: null });
  });

  it('a corrected price replaces the typo, and unticking takes the price back', () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Pasta', quantity: 500, unit: 'g' }]);
    const id = listShopping(db)[0]!.id;
    const pack = { quantity: 500, unit: 'g' };
    markBought(db, id, { ...pack, priceCents: 1290 });
    markBought(db, id, { ...pack, priceCents: 129 });
    expect(listPriceRecords(db, 'spaghetti').map((row) => row.priceCents)).toEqual([129]);
    markBought(db, id, { ...pack, priceCents: null });
    expect(listPriceRecords(db, 'spaghetti')).toEqual([]);
    markBought(db, id, { ...pack, priceCents: 129 });
    setShoppingChecked(db, id, false);
    expect(listPriceRecords(db, 'spaghetti')).toEqual([]);
  });

  it('keeps the price when the bought line leaves the list', () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Pasta', quantity: 500, unit: 'g' }]);
    markBought(db, listShopping(db)[0]!.id, { quantity: 500, unit: 'g', priceCents: 129 });
    moveCheckedToInventory(db);
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
  });

  it('tops up stock of the same food, place and unit instead of listing it twice', () => {
    addInventoryItem(db, {
      name: 'Pasta',
      ingredientId: 'spaghetti',
      quantity: 200,
      unit: 'g',
      location: 'pantry',
    });
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Pasta', quantity: 250, unit: 'g' }]);
    markBought(db, listShopping(db)[0]!.id, {
      quantity: 500,
      unit: 'g',
      priceCents: 129,
      barcode: '8076809513722',
    });
    moveCheckedToInventory(db);
    expect(listInventory(db)).toHaveLength(1);
    expect(listInventory(db)[0]).toMatchObject({
      quantity: 700,
      priceCents: 129,
      barcode: '8076809513722',
    });
  });

  it('cooking takes from the stock and undo puts everything back, also used-up items', () => {
    addInventoryItem(db, {
      name: 'Mehl',
      ingredientId: 'flour_00',
      quantity: 300,
      unit: 'g',
      expiresOn: '2027-01-01',
    });
    addInventoryItem(db, {
      name: 'Mehl 2',
      ingredientId: 'flour_00',
      quantity: 500,
      unit: 'g',
      expiresOn: '2027-06-01',
    });
    const need = mergeNeeds([{ ingredientId: 'flour_00', name: 'Mehl', quantity: 400, unit: 'g' }]);
    const stock = listInventory(db).map(toStockItem);
    const before = listInventory(db);
    const undo = applyDeduction(db, planDeduction(need, stock));
    expect(listInventory(db).map((r) => r.quantity)).toEqual([400]);
    undoDeduction(db, undo);
    expect(listInventory(db)).toEqual(before);
  });

  it('is part of the backup', () => {
    addInventoryItem(db, { name: 'Mehl', quantity: 1, unit: 'kg' });
    addToShopping(db, [{ ingredientId: null, name: 'Milch', quantity: 1, unit: 'l' }]);
    const data = snapshot(db);
    expect(data.tables.inventory_items).toHaveLength(1);
    expect(data.tables.shopping_items).toHaveLength(1);
    moveToTrash(db, 'stock', [listInventory(db)[0]!.id]);
    restoreSnapshot(db, data);
    expect(listInventory(db)).toHaveLength(1);
    expect(listShopping(db)).toHaveLength(1);
  });
});

import { restoreSnapshot, snapshot } from '../backup/backup';
import {
  addInventoryItem,
  addToShopping,
  applyDeduction,
  clearCheckedShopping,
  deleteInventoryItem,
  ingredientFacts,
  listInventory,
  listShopping,
  moveCheckedToInventory,
  setShoppingBought,
  recipeNeedLines,
  setShoppingChecked,
  toStockItem,
  undoDeduction,
  updateInventoryItem,
} from '../repositories/pantry';
import { createRecipe } from '../repositories/recipes';
import { runSeed } from '../seed';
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
    deleteInventoryItem(db, id);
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
    clearCheckedShopping(db);
    expect(listShopping(db)).toEqual([]);
  });

  it('what was bought (the pack size) is what lands in the stock, also for lines without an amount', () => {
    addToShopping(db, [
      { ingredientId: 'spaghetti', name: 'Pasta', quantity: null, unit: null },
      { ingredientId: 'milk', name: 'Milch', quantity: 2, unit: 'pc' },
    ]);
    for (const row of listShopping(db)) {
      setShoppingChecked(db, row.id, true);
      if (row.name === 'Pasta') setShoppingBought(db, row.id, 500, 'g');
      if (row.name === 'Milch') setShoppingBought(db, row.id, 1, 'l');
    }
    moveCheckedToInventory(db);
    const stock = listInventory(db);
    expect(stock.find((r) => r.name === 'Pasta')).toMatchObject({ quantity: 500, unit: 'g' });
    expect(stock.find((r) => r.name === 'Milch')).toMatchObject({ quantity: 1, unit: 'l' });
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
    deleteInventoryItem(db, listInventory(db)[0]!.id);
    restoreSnapshot(db, data);
    expect(listInventory(db)).toHaveLength(1);
    expect(listShopping(db)).toHaveLength(1);
  });
});

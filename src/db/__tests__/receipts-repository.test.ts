import { importReceipt } from '../repositories/receipts';
import {
  addToShopping,
  linkKnownFoods,
  listInventory,
  listShopping,
  putInStock,
} from '../repositories/pantry';
import { foodResolver } from '../repositories/spellings';
import { listPriceRecords } from '../repositories/prices';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';
import type { ReceiptRow } from '@/features/receipt/receipt';

const row = (extra: Partial<ReceiptRow> & { name: string }): ReceiptRow => ({
  key: extra.name,
  text: extra.name.toUpperCase(),
  sourceKind: 'food',
  kind: 'food',
  include: true,
  ingredientId: null,
  taught: false,
  location: 'pantry',
  count: 1,
  packQuantity: null,
  unit: null,
  lineCents: null,
  ...extra,
});

describe('importing a receipt', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('puts food, prices and the shop in place, and takes the bought line off the list', () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 250, unit: 'g' }]);
    const result = importReceipt(
      db,
      [
        row({
          name: 'Spaghetti',
          ingredientId: 'spaghetti',
          packQuantity: 500,
          unit: 'g',
          lineCents: 129,
        }),
        row({ name: 'Eier', count: 2, lineCents: 358 }),
        row({
          name: 'Bohrmaschine',
          kind: 'ignore',
          include: false,
          sourceKind: 'durable',
          lineCents: 499,
        }),
      ],
      { storeId: 'rewe', withPrices: true },
    );
    expect(result).toEqual({ stocked: 2, household: 0, ticked: 1 });
    expect(listShopping(db)).toEqual([]);
    const stock = listInventory(db);
    expect(stock).toHaveLength(2);
    expect(stock.find((i) => i.name === 'Spaghetti')).toMatchObject({
      quantity: 500,
      unit: 'g',
      priceCents: 129,
      storeId: 'rewe',
      location: 'pantry',
      kind: 'food',
    });
    expect(stock.find((i) => i.name === 'Eier')).toMatchObject({
      quantity: 2,
      unit: 'pc',
      priceCents: 358,
    });
    expect(listPriceRecords(db, 'spaghetti')[0]).toMatchObject({
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
      storeId: 'rewe',
    });
  });

  it('keeps household items apart from food and gives them no food price history', () => {
    const result = importReceipt(
      db,
      [
        row({
          name: 'Toilettenpapier',
          kind: 'household',
          sourceKind: 'household',
          lineCents: 299,
        }),
      ],
      { storeId: null, withPrices: true },
    );
    expect(result).toEqual({ stocked: 0, household: 1, ticked: 0 });
    expect(listInventory(db)[0]).toMatchObject({
      name: 'Toilettenpapier',
      kind: 'household',
      priceCents: 299,
    });
  });

  it('tops up what is at home and leaves the prices out for another currency', () => {
    importReceipt(
      db,
      [
        row({
          name: 'Spaghetti',
          ingredientId: 'spaghetti',
          packQuantity: 500,
          unit: 'g',
          lineCents: 129,
        }),
      ],
      { storeId: null, withPrices: true },
    );
    importReceipt(
      db,
      [
        row({
          name: 'Spaghetti',
          ingredientId: 'spaghetti',
          packQuantity: 500,
          unit: 'g',
          lineCents: 99,
        }),
      ],
      { storeId: null, withPrices: false },
    );
    expect(listInventory(db)).toHaveLength(1);
    expect(listInventory(db)[0]).toMatchObject({ quantity: 1000, priceCents: 129 });
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
  });

  it('leaves out rows the user switched off', () => {
    const result = importReceipt(db, [row({ name: 'Milch', include: false })], {
      storeId: null,
      withPrices: true,
    });
    expect(result.stocked).toBe(0);
    expect(listInventory(db)).toEqual([]);
  });

  it('remembers a food linked by hand, for the printed text and the name', () => {
    importReceipt(
      db,
      [row({ name: 'Rispi', ingredientId: 'tomato', taught: true, location: 'fridge' })],
      { storeId: null, withPrices: true },
    );
    expect(foodResolver(db)('RISPI')).toBe('tomato');
    expect(listInventory(db)[0]).toMatchObject({ location: 'fridge' });
  });

  it('tops up an unknown food by its name instead of listing it twice', () => {
    for (let i = 0; i < 2; i++) {
      const arrival = {
        kind: 'food' as const,
        name: i ? 'zzyzx' : 'Zzyzx',
        ingredientId: null,
        category: null,
        quantity: 2,
        unit: 'pc',
        priceCents: null,
        storeId: null,
        barcode: null,
      };
      putInStock(db, arrival, i);
    }
    expect(listInventory(db)).toEqual([expect.objectContaining({ quantity: 4 })]);
  });

  it('links what was saved before the library knew the name', () => {
    addToShopping(db, [{ ingredientId: null, name: 'Eggs', quantity: 6, unit: 'pc' }]);
    expect(linkKnownFoods(db, foodResolver(db))).toBe(1);
    expect(listShopping(db)[0]?.ingredientId).toBe('egg');
  });
});

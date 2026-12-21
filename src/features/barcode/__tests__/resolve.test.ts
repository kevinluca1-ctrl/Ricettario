import { createTestDb } from '@/db/testing/testDb';
import { runSeed } from '@/db/seed';
import { foodResolver } from '@/db/repositories/spellings';
import { rememberBarcodeProduct } from '@/db/repositories/barcodes';
import type { AppDb } from '@/db/types';

import { parseGtin } from '../gtin';
import { guessProductFood, rememberScan, resolveBarcode } from '../resolve';

const gtin = parseGtin('8076809513722')!;
const answer =
  (body: unknown, status = 200) =>
  async () => ({ status, json: async () => body });

describe('barcode to draft', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('guesses the food from the name and categories, and leaves brands alone', () => {
    const resolve = foodResolver(db);
    expect(
      guessProductFood(resolve, { name: 'Spaghetti n.5', categories: ['pasta', 'spaghetti'] }),
    ).toBe('spaghetti');
    expect(
      guessProductFood(resolve, { name: 'Bio Vollmilch 3,5%', categories: ['dairies', 'milks'] }),
    ).toBe('milk');
    expect(guessProductFood(resolve, { name: 'Zzyzx Brand Thing', categories: [] })).toBeNull();
  });

  it('uses the product database and suggests a food', async () => {
    const draft = await resolveBarcode(
      db,
      gtin,
      'de',
      'de',
      answer({
        status: 1,
        product: {
          product_name: 'Spaghetti n.5',
          brands: 'Barilla',
          quantity: '500 g',
          categories_tags: ['en:pasta'],
        },
      }),
    );
    expect(draft).toMatchObject({
      name: 'Spaghetti n.5',
      brand: 'Barilla',
      quantity: 500,
      unit: 'g',
      ingredientId: 'spaghetti',
      source: 'database',
      offline: false,
    });
  });

  it('answers a scanned code from this phone without asking the network again', async () => {
    rememberScan(db, {
      code: gtin.code,
      name: 'Meine Pasta',
      brand: null,
      ingredientId: 'spaghetti',
      quantity: 500,
      unit: 'g',
    });
    const fetcher = jest.fn();
    const draft = await resolveBarcode(db, gtin, 'de', 'de', fetcher);
    expect(fetcher).not.toHaveBeenCalled();
    expect(draft).toMatchObject({
      name: 'Meine Pasta',
      ingredientId: 'spaghetti',
      source: 'local',
    });
  });

  it('is empty with an offline flag when the network is down and the code is new', async () => {
    const draft = await resolveBarcode(db, gtin, 'de', 'de', async () => {
      throw new Error('offline');
    });
    expect(draft).toMatchObject({ name: '', source: 'none', offline: true });
    const unknown = await resolveBarcode(db, gtin, 'de', 'de', answer({ status: 0 }));
    expect(unknown).toMatchObject({ source: 'none', offline: false });
  });

  it('falls back to a cached database answer when offline', async () => {
    rememberBarcodeProduct(db, { gtin: gtin.code, name: 'Cached', source: 'off' });
    const draft = await resolveBarcode(db, gtin, 'de', 'de', async () => {
      throw new Error('offline');
    });
    expect(draft).toMatchObject({ name: 'Cached', source: 'local', offline: true });
  });
});

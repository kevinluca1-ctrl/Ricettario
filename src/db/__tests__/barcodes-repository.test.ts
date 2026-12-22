import { findBarcodeProduct, rememberBarcodeProduct } from '../repositories/barcodes';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import { restoreSnapshot, snapshot } from '../backup/backup';
import type { AppDb } from '../types';

describe('barcode products', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('remembers a product and answers it the next time, offline', () => {
    rememberBarcodeProduct(db, {
      gtin: '8076809513722',
      name: 'Spaghetti n.5',
      brand: 'Barilla',
      ingredientId: 'spaghetti',
      packQuantity: 500,
      packUnit: 'g',
      source: 'off',
    });
    expect(findBarcodeProduct(db, '8076809513722')).toMatchObject({
      name: 'Spaghetti n.5',
      ingredientId: 'spaghetti',
      packQuantity: 500,
    });
    expect(findBarcodeProduct(db, '0000000000000')).toBeUndefined();
  });

  it('keeps what the user typed when the database answers later', () => {
    rememberBarcodeProduct(db, { gtin: '4006381333931', name: 'Mein Stift', source: 'user' });
    rememberBarcodeProduct(db, {
      gtin: '4006381333931',
      name: 'Stabilo Boss',
      ingredientId: 'salt',
      source: 'off',
    });
    expect(findBarcodeProduct(db, '4006381333931')).toMatchObject({
      name: 'Mein Stift',
      source: 'user',
      ingredientId: 'salt',
    });
  });

  it('lets the user correct the food chosen for a code', () => {
    rememberBarcodeProduct(db, { gtin: '1', name: 'A', ingredientId: 'salt', source: 'off' });
    rememberBarcodeProduct(db, { gtin: '1', name: 'A', ingredientId: 'sugar', source: 'user' });
    expect(findBarcodeProduct(db, '1')?.ingredientId).toBe('sugar');
  });

  it('is part of the backup', () => {
    rememberBarcodeProduct(db, { gtin: '8076809513722', name: 'Spaghetti' });
    const data = snapshot(db);
    expect(data.tables.barcode_products).toHaveLength(1);
    restoreSnapshot(db, data);
    expect(findBarcodeProduct(db, '8076809513722')?.name).toBe('Spaghetti');
  });
});

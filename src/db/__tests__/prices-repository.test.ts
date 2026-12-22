import { restoreSnapshot, snapshot } from '../backup/backup';
import {
  addStore,
  lastUsedStoreId,
  listPriceRecords,
  listStores,
  priceStatsByIngredient,
  recordPrice,
  updateStore,
} from '../repositories/prices';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';
import { displayUnitPrice } from '@/features/prices/prices';

describe('stores and prices', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('has the German and Italian chains from the start', () => {
    const names = listStores(db).map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['Aldi', 'REWE', 'dm', 'Conad', 'Esselunga']));
  });

  it('saves a typed store for next time and does not add a duplicate', () => {
    const id = addStore(db, '  Wochenmarkt   Heidelberg ');
    expect(listStores(db).find((s) => s.id === id)?.name).toBe('Wochenmarkt Heidelberg');
    expect(addStore(db, 'wochenmarkt heidelberg')).toBe(id);
    expect(addStore(db, 'rewe')).toBe('rewe');
    expect(listStores(db).filter((s) => s.name.toLowerCase() === 'rewe')).toHaveLength(1);
  });

  it('renames, hides, favourites; a hidden store comes back when typed again', () => {
    updateStore(db, 'aldi', { isFavorite: true });
    expect(listStores(db)[0]?.id).toBe('aldi');
    updateStore(db, 'lidl', { isHidden: true });
    expect(listStores(db).some((s) => s.id === 'lidl')).toBe(false);
    expect(listStores(db, { includeHidden: true }).some((s) => s.id === 'lidl')).toBe(true);
    addStore(db, 'Lidl');
    expect(listStores(db).some((s) => s.id === 'lidl')).toBe(true);
  });

  it('keeps the user choices when the seed runs again', () => {
    updateStore(db, 'aldi', { isHidden: true, isFavorite: true });
    db.run('DELETE FROM app_meta' as never);
    runSeed(db);
    const aldi = listStores(db, { includeHidden: true }).find((s) => s.id === 'aldi');
    expect(aldi).toMatchObject({ isHidden: true, isFavorite: true });
  });

  it('stores 1.29 EUR for 500 g pasta as 2.58 EUR per kg and remembers the store', () => {
    recordPrice(db, {
      ingredientId: 'spaghetti',
      name: 'Pasta',
      storeId: 'aldi',
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
    });
    const stats = priceStatsByIngredient(db).get('spaghetti')!;
    expect(displayUnitPrice(stats.last)).toEqual({ value: expect.closeTo(2.58, 5), per: 'kg' });
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
    expect(lastUsedStoreId(db)).toBe('aldi');
  });

  it('is part of the backup, typed stores and what was chosen for the seeded ones', () => {
    const id = addStore(db, 'Mercato di Olbia');
    recordPrice(db, {
      ingredientId: 'spaghetti',
      name: 'Pasta',
      storeId: id,
      priceCents: 99,
      packQuantity: 1,
      packUnit: 'kg',
    });
    const data = snapshot(db);
    expect(data.tables.stores?.some((s) => s.name === 'Mercato di Olbia')).toBe(true);
    expect(data.tables.stores?.some((s) => s.id === 'aldi')).toBe(true);
    expect(data.tables.price_records).toHaveLength(1);
    restoreSnapshot(db, data);
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
    expect(listStores(db).some((s) => s.name === 'Mercato di Olbia')).toBe(true);
    expect(listStores(db).some((s) => s.id === 'aldi')).toBe(true);
  });
});

/** @jest-environment node */
import { restoreSnapshot, snapshot } from '@/db/backup/backup';
import { listAisles, listStores, moveStore, setAisle, updateStore } from '@/db/repositories/prices';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';

import { aisleFinder } from '../aisles';

const parentOf = (id: string) => (id === 'red_onion' ? 'onion' : undefined);
const red = { ingredientId: 'red_onion', category: 'vegetable' };

describe('where a food stands', () => {
  it('goes from this shop to any shop, own food before its general one', () => {
    const facts = [
      { storeId: null, ingredientId: 'red_onion', aisle: 'other' },
      { storeId: 'rewe', ingredientId: 'onion', aisle: 'pantry' },
    ];
    expect(aisleFinder(facts, 'rewe', parentOf)(red)).toBe('pantry');
    expect(aisleFinder(facts, 'lidl', parentOf)(red)).toBe('other');
    expect(aisleFinder([], 'lidl', parentOf)(red)).toBe('produce');
    const broken = [{ storeId: null, ingredientId: 'red_onion', aisle: 'gone' }];
    expect(aisleFinder(broken, null)(red)).toBe('produce');
  });

  it('keeps aisles and store choices over a seed update and through a backup', async () => {
    const db = await createTestDb();
    runSeed(db);
    const [first, second] = listStores(db);
    updateStore(db, first!.id, { name: 'My shop', isFavorite: true });
    updateStore(db, second!.id, { isHidden: true });
    setAisle(db, first!.id, 'onion', 'pantry');
    setAisle(db, first!.id, 'onion', 'drinks');
    const saved = snapshot(db);

    const other = await createTestDb();
    runSeed(other);
    const count = listStores(other, { includeHidden: true }).length;
    restoreSnapshot(other, saved);
    expect(listStores(other)[0]).toMatchObject({ name: 'My shop', isSeeded: true });
    expect(listStores(other).some((store) => store.id === second!.id)).toBe(false);
    expect(listStores(other, { includeHidden: true })).toHaveLength(count);
    expect(listAisles(other)).toMatchObject([{ ingredientId: 'onion', aisle: 'drinks' }]);
  });

  it('moves a shop one place', async () => {
    const db = await createTestDb();
    runSeed(db);
    const before = listStores(db).map((store) => store.id);
    moveStore(db, before[1]!, -1);
    const after = listStores(db).map((store) => store.id);
    expect(after.slice(0, 3)).toEqual([before[1], before[0], before[2]]);
  });
});

/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { listDishes } from '../repositories/dishes';
import { runSeed } from '../seed';
import { DISH_SEED } from '../seed/dishes';
import { DISH_WIKIDATA } from '../seed/dishWikidata';
import { appMeta, dishes } from '../schema/tables';
import { createTestDb } from '../testing/testDb';

describe('dish dictionary Wikidata items', () => {
  it('names only existing dishes, with valid and distinct item ids', () => {
    const ids = new Set(DISH_SEED.map((dish) => dish.id));
    for (const [dishId, itemId] of Object.entries(DISH_WIKIDATA)) {
      expect(ids).toContain(dishId);
      expect(itemId).toMatch(/^Q\d+$/);
    }
    const items = Object.values(DISH_WIKIDATA);
    expect(new Set(items).size).toBe(items.length);
  });

  it('reaches installs seeded before the items existed', async () => {
    const db = await createTestDb();
    runSeed(db);
    // An older install: no items yet and an older seed version.
    db.update(dishes).set({ wikidataId: null }).run();
    db.update(appMeta).set({ value: '11' }).where(eq(appMeta.key, 'seed_version')).run();

    runSeed(db);
    const byId = new Map(listDishes(db).map((dish) => [dish.id, dish.wikidataId]));
    expect(byId.get('creme_brulee')).toBe('Q312839');
    expect(byId.get('culurgiones')).toBe('Q3699362');
    expect(byId.get('pistoccu')).toBeNull();
  });
});

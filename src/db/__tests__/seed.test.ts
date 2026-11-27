/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { ingredients } from '../schema/tables';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { readSeedVersion, runSeed, SEED_VERSION } from '../seed';
import { createTestDb } from '../testing/testDb';

describe('seed', () => {
  it('has unique ids and names in all three languages', () => {
    const ids = INGREDIENT_SEED.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(INGREDIENT_SEED.length).toBeGreaterThanOrEqual(300);
    for (const row of INGREDIENT_SEED) {
      expect(row.id).toMatch(/^[a-z0-9_]+$/);
      expect(row.names.de && row.names.en && row.names.it).toBeTruthy();
    }
  });

  it('loads once and is idempotent', async () => {
    const db = await createTestDb();
    expect(readSeedVersion(db)).toBe(0);
    expect(runSeed(db)).toBe(true);
    expect(readSeedVersion(db)).toBe(SEED_VERSION);
    expect(runSeed(db)).toBe(false);
    expect(db.select().from(ingredients).all()).toHaveLength(INGREDIENT_SEED.length);
  });

  it('updates seeded rows but keeps user-created ingredients', async () => {
    const db = await createTestDb();
    db.insert(ingredients)
      .values({ id: 'my-own', names: { de: 'Mein Gewürz' }, category: 'spice' })
      .run();
    db.insert(ingredients)
      .values({ id: 'tomato', names: { en: 'old name' }, category: 'old', isSeeded: true })
      .run();
    runSeed(db);
    expect(db.select().from(ingredients).where(eq(ingredients.id, 'my-own')).get()?.names).toEqual({
      de: 'Mein Gewürz',
    });
    const tomato = db.select().from(ingredients).where(eq(ingredients.id, 'tomato')).get();
    expect(tomato?.names.it).toBe('pomodoro');
    expect(tomato?.category).toBe('vegetable');
  });
});

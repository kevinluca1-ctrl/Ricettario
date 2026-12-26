/** @jest-environment node */
import { listIngredients, matchIngredients } from '../repositories/ingredients';
import { runSeed } from '../seed';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { INGREDIENT_SYNONYMS } from '../seed/ingredientSynonyms';
import { createTestDb } from '../testing/testDb';

describe('ingredient synonyms', () => {
  it('belong to seeded ingredients and never repeat another ingredient’s name', () => {
    const ids = new Set(INGREDIENT_SEED.map((row) => row.id));
    const owner = new Map<string, string>();
    for (const row of INGREDIENT_SEED) {
      for (const name of Object.values(row.names)) owner.set(name.toLowerCase(), row.id);
    }
    expect(Object.keys(INGREDIENT_SYNONYMS).filter((id) => !ids.has(id))).toEqual([]);
    for (const { id, synonyms } of INGREDIENT_SEED) {
      for (const name of Object.values(synonyms).flat()) {
        expect([id, undefined]).toContain(owner.get(name.toLowerCase()));
      }
    }
  });

  it('are stored by the seed and found by the ingredient search', async () => {
    const db = await createTestDb();
    runSeed(db);
    const all = listIngredients(db);
    expect(all.find((row) => row.id === 'parmigiano')?.synonyms.de).toEqual(['Parmesan']);
    expect(matchIngredients(all, 'Parmesan', 'de')[0]?.id).toBe('parmigiano');
    expect(matchIngredients(all, 'Schlagsahne', 'de')[0]?.id).toBe('cream');
  });
});

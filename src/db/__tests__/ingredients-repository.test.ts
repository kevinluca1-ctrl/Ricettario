/** @jest-environment node */
import {
  listIngredients,
  localizedName,
  matchIngredients,
  normalizeForSearch,
} from '../repositories/ingredients';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';

describe('ingredient matching', () => {
  let all: ReturnType<typeof listIngredients>;

  beforeAll(async () => {
    const db = await createTestDb();
    runSeed(db);
    all = listIngredients(db);
  });

  it('normalizes accents and case', () => {
    expect(normalizeForSearch('  Crème Fraîche ')).toBe('creme fraiche');
  });

  it('ranks names in the UI language first', () => {
    const [first] = matchIngredients(all, 'pomod', 'it');
    expect(first?.id).toBe('tomato');
  });

  it('finds names in other languages and ignores accents', () => {
    expect(matchIngredients(all, 'kase', 'de').map((row) => row.id)).toEqual(
      expect.arrayContaining(['bergkaese', 'cream_cheese']),
    );
    expect(matchIngredients(all, 'tomato', 'de')[0]?.id).toBe('tomato');
  });

  it('prefers prefix matches and respects the limit', () => {
    const results = matchIngredients(all, 'zwiebel', 'de', 3);
    expect(results).toHaveLength(3);
    expect(results[0]?.id).toBe('onion');
  });

  it('needs at least two characters', () => {
    expect(matchIngredients(all, 't', 'en')).toEqual([]);
  });

  it('falls back to English for a missing translation', () => {
    expect(localizedName({ en: 'egg' }, 'it')).toBe('egg');
  });
});

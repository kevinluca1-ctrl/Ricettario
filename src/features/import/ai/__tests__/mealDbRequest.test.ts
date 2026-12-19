/** @jest-environment node */
import { checkMealRequest, mealDbUrl } from '../mealDbRequest';

describe('TheMealDB request', () => {
  it('accepts a search word or a numeric id, nothing else', () => {
    expect(checkMealRequest({ query: '  spaghetti   carbonara ' })).toEqual({
      ok: true,
      request: { query: 'spaghetti carbonara' },
    });
    expect(checkMealRequest({ id: '52772' })).toEqual({ ok: true, request: { id: '52772' } });
    expect(checkMealRequest({ query: 'a' }).ok).toBe(false);
    expect(checkMealRequest({ query: 'x'.repeat(61) }).ok).toBe(false);
    expect(checkMealRequest({ id: '12/../x' }).ok).toBe(false);
    expect(checkMealRequest({}).ok).toBe(false);
    expect(checkMealRequest({ query: 5 }).ok).toBe(false);
  });

  it('builds the address, encoding the search word and never putting it in the path', () => {
    expect(mealDbUrl('abc', { query: 'crème & brûlée' })).toBe(
      'https://www.themealdb.com/api/json/v2/abc/search.php?s=cr%C3%A8me%20%26%20br%C3%BBl%C3%A9e',
    );
    expect(mealDbUrl('abc', { id: '52772' })).toBe(
      'https://www.themealdb.com/api/json/v2/abc/lookup.php?i=52772',
    );
    expect(mealDbUrl('1', { query: 'pie' })).toBe(
      'https://www.themealdb.com/api/json/v1/1/search.php?s=pie',
    );
  });
});

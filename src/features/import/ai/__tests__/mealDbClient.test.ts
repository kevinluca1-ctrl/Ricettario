import type { SupabaseClient } from '@supabase/supabase-js';

import { searchMeals } from '../mealDbClient';

function client(result: { data?: unknown; error?: unknown } | Error) {
  const invoke = jest.fn(async () => {
    if (result instanceof Error) throw result;
    return { data: result.data ?? null, error: result.error ?? null };
  });
  return { invoke, client: { functions: { invoke } } as unknown as SupabaseClient };
}

describe('TheMealDB search client', () => {
  it('sends only the search word and returns the meals', async () => {
    const { invoke, client: c } = client({
      data: { meals: [{ idMeal: '1', strMeal: 'Pie' }] },
    });
    const result = await searchMeals('pie', c);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'themealdb', query: 'pie' },
    });
    expect(result.ok && result.meals[0]?.strMeal).toBe('Pie');
  });

  it('treats "no meals" as an empty list', async () => {
    expect(await searchMeals('zzz', client({ data: { meals: null } }).client)).toEqual({
      ok: true,
      meals: [],
    });
  });

  it('maps a bad answer, sign-in, no project and no network', async () => {
    expect(await searchMeals('pie', client({ data: { meals: 'x' } }).client)).toEqual({
      ok: false,
      error: 'ai_invalid',
    });
    const signedOut = client({ error: { context: { status: 401 } } });
    expect(await searchMeals('pie', signedOut.client)).toEqual({ ok: false, error: 'ai_sign_in' });
    expect(await searchMeals('pie', null)).toEqual({ ok: false, error: 'ai_unavailable' });
    expect(await searchMeals('pie', client(new Error('x')).client)).toEqual({
      ok: false,
      error: 'ai_offline',
    });
  });
});

// The phone's side of "start from a known recipe": asks the Edge Function to search
// TheMealDB. Only the search word is sent. Needs a signed-in user like the AI reader.
import type { SupabaseClient } from '@supabase/supabase-js';

import { getSupabase } from '@/features/account/supabaseClient';

import { mealResponseSchema, type Meal } from '../mealDb';
import { AI_FUNCTION, aiErrorFrom, type AiError } from './aiClient';

export type MealSearchResult = { ok: true; meals: Meal[] } | { ok: false; error: AiError };

type FunctionError = Parameters<typeof aiErrorFrom>[0];

/** Searches TheMealDB by dish name. Never throws; no result is an empty list. */
export async function searchMeals(
  query: string,
  client: SupabaseClient | null = getSupabase(),
): Promise<MealSearchResult> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, {
      body: { mode: 'themealdb', query },
    });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = mealResponseSchema.safeParse(data);
    if (!parsed.success) return { ok: false, error: 'ai_invalid' };
    return { ok: true, meals: parsed.data.meals ?? [] };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}

// GENERATED from src/features/import/ai/mealDbRequest.ts by scripts/sync-functions.mjs. Do not edit here.
// The request the Edge Function makes to TheMealDB for the app (F56). Shared with the
// function like extract.ts: only a search word or a meal id leaves the phone, and the
// supporter key stays in the function's secrets (docs/SOURCES.md section 5).

export type MealRequest = { query: string } | { id: string };

/** Checks what the app sent: a search word of 2 to 60 characters, or a numeric meal id. */
export function checkMealRequest(body: {
  query?: unknown;
  id?: unknown;
}): { ok: true; request: MealRequest } | { ok: false } {
  if (typeof body.id === 'string' && /^\d{1,12}$/.test(body.id)) {
    return { ok: true, request: { id: body.id } };
  }
  if (typeof body.query === 'string') {
    const query = body.query.trim().replace(/\s+/g, ' ');
    if (query.length >= 2 && query.length <= 60) return { ok: true, request: { query } };
  }
  return { ok: false };
}

/**
 * Address of the search or lookup. The free test key "1" is development only and uses the
 * v1 path; a supporter key uses v2 (docs/SOURCES.md section 5).
 */
export function mealDbUrl(key: string, request: MealRequest): string {
  const base = `https://www.themealdb.com/api/json/${key === '1' ? 'v1' : 'v2'}/${encodeURIComponent(key)}`;
  return 'id' in request
    ? `${base}/lookup.php?i=${encodeURIComponent(request.id)}`
    : `${base}/search.php?s=${encodeURIComponent(request.query)}`;
}

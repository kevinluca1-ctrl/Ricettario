// GENERATED from src/features/import/ai/quota.ts by scripts/sync-functions.mjs. Do not edit here.
// Spending limit per signed-in user. Anyone may register, and every AI call spends the
// owner's Anthropic key, so the Edge Function counts each user's calls (table `ai_usage`,
// supabase/migrations) and refuses calls over the limit. Shared with the function like
// extract.ts: pure, no network.

export type UsageMode =
  | 'read'
  | 'read_files'
  | 'translate'
  | 'dish'
  | 'themealdb'
  | 'enrich'
  | 'recognize'
  | 'optimize'
  | 'variant'
  | 'family'
  | 'illustrate';

/** Relative cost of one call: a scan or PDF read costs the most, a dish lookup the least. */
export const CALL_COST: Readonly<Record<UsageMode, number>> = {
  read: 5,
  read_files: 8,
  translate: 3,
  dish: 1,
  themealdb: 1,
  enrich: 3,
  recognize: 6,
  optimize: 6,
  variant: 8,
  family: 4,
  illustrate: 2,
};

const NAMED_MODES = [
  'translate',
  'dish',
  'themealdb',
  'enrich',
  'recognize',
  'optimize',
  'variant',
  'family',
  'illustrate',
] as const;

/** Which kind of call a request body is (the function counts it against the user's limit). */
export function usageModeOf(body: { mode?: unknown; files?: unknown }): UsageMode {
  const named = NAMED_MODES.find((mode) => mode === body.mode);
  if (named) return named;
  return body.files !== undefined ? 'read_files' : 'read';
}

/** Cost units per rolling hour and day: about 8 recipe reads an hour and 30 a day. */
export const QUOTA_LIMITS = { hour: 40, day: 150 } as const;

/**
 * Drawings run on a free daily allowance that every free mode shares (docs/adr/0010), so
 * they have a day cap of their own: they cannot use up the allowance the text modes need.
 */
export const MODE_DAY_LIMITS: Readonly<Partial<Record<UsageMode, number>>> = { illustrate: 120 };

export type UsageRow = { cost: number; createdAt: string; mode?: string };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function spent(rows: readonly UsageRow[], now: number, windowMs: number, mode?: UsageMode): number {
  return rows.reduce((sum, row) => {
    const at = Date.parse(row.createdAt);
    const counts = mode === undefined || row.mode === mode;
    return counts && Number.isFinite(at) && now - at < windowMs ? sum + row.cost : sum;
  }, 0);
}

/** Whether the call may go ahead, given the user's earlier calls in the last 24 hours. */
export function checkQuota(
  rows: readonly UsageRow[],
  mode: UsageMode,
  now: number = Date.now(),
): { ok: true; cost: number } | { ok: false; window: 'hour' | 'day' } {
  const cost = CALL_COST[mode];
  if (spent(rows, now, HOUR_MS) + cost > QUOTA_LIMITS.hour) return { ok: false, window: 'hour' };
  if (spent(rows, now, DAY_MS) + cost > QUOTA_LIMITS.day) return { ok: false, window: 'day' };
  const modeLimit = MODE_DAY_LIMITS[mode];
  if (modeLimit !== undefined && spent(rows, now, DAY_MS, mode) + cost > modeLimit) {
    return { ok: false, window: 'day' };
  }
  return { ok: true, cost };
}

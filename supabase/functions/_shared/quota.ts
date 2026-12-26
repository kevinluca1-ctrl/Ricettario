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
  | 'illustrate'
  | 'ingredients'
  | 'receipt'
  | 'inventory'
  | 'ideas'
  | 'learn'
  | 'compose'
  | 'dictate_stock'
  | 'dictate_recipe'
  | 'feedback'
  | 'feedback_send';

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
  illustrate: 3,
  ingredients: 3,
  receipt: 6,
  inventory: 6,
  ideas: 3,
  learn: 2,
  compose: 8,
  dictate_stock: 5,
  dictate_recipe: 8,
  feedback: 3,
  feedback_send: 1,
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
  'ingredients',
  'receipt',
  'inventory',
  'ideas',
  'learn',
  'compose',
  'dictate_stock',
  'dictate_recipe',
  'feedback',
  'feedback_send',
] as const;

/**
 * TheMealDB is a plain database, open to everybody who signs in. Everything else is the AI and
 * needs a row in the table `ai_access` (docs/adr/0033).
 */
export function needsAiAccess(mode: UsageMode): boolean {
  return mode !== 'themealdb';
}

/** `plan` is the kind of access in that table. The family's calls are counted, never refused. */
export function hasNoLimit(plan: string | null): boolean {
  return plan === 'family';
}

/** Feedback ends in a public place: only family and friends, and not without a limit (ADR-0042). */
export function isFeedback(mode: UsageMode): boolean {
  return mode === 'feedback' || mode === 'feedback_send';
}

/** Which kind of call a request body is (the function counts it against the user's limit). */
export function usageModeOf(body: { mode?: unknown; files?: unknown }): UsageMode {
  const named = NAMED_MODES.find((mode) => mode === body.mode);
  if (named) return named;
  return body.files !== undefined ? 'read_files' : 'read';
}

/**
 * Three budgets (docs/adr/0010). Reading scans and PDFs spends the owner's Anthropic key, so
 * it keeps the tight limit: about 8 reads an hour and 30 a day. Every other AI call runs on the
 * free provider, so those share a larger pool. TheMealDB searches use no AI at all and only
 * have a day cap that protects the supporter key.
 */
export const QUOTA_LIMITS = { hour: 40, day: 150 } as const;
export const FREE_QUOTA_LIMITS = { hour: 120, day: 400 } as const;
export const SEARCH_DAY_LIMIT = 150;
/** About 20 a day, each read once before it is sent. */
export const FEEDBACK_DAY_LIMIT = 80;

type Pool = 'paid' | 'free' | 'search' | 'feedback';

function poolOf(mode: string | undefined): Pool {
  if (mode === 'themealdb') return 'search';
  if (mode === 'feedback' || mode === 'feedback_send') return 'feedback';
  // A row without a kind is an old row from before the kinds were counted: the tight pool.
  return mode === undefined || mode === 'read' || mode === 'read_files' ? 'paid' : 'free';
}

/**
 * Drawings run on a free daily allowance that every free mode shares (docs/adr/0010), so
 * they have a day cap of their own: they cannot use up the allowance the text modes need.
 */
export const MODE_DAY_LIMITS: Readonly<Partial<Record<UsageMode, number>>> = { illustrate: 120 };

export type UsageRow = { cost: number; createdAt: string; mode?: string };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function spent(
  rows: readonly UsageRow[],
  now: number,
  windowMs: number,
  counts: (row: UsageRow) => boolean,
): number {
  return rows.reduce((sum, row) => {
    const at = Date.parse(row.createdAt);
    return counts(row) && Number.isFinite(at) && now - at < windowMs ? sum + row.cost : sum;
  }, 0);
}

/** Whether the call may go ahead, given the user's earlier calls in the last 24 hours. */
export function checkQuota(
  rows: readonly UsageRow[],
  mode: UsageMode,
  now: number = Date.now(),
): { ok: true; cost: number } | { ok: false; window: 'hour' | 'day' } {
  const cost = CALL_COST[mode];
  const pool = poolOf(mode);
  const inPool = (row: UsageRow) => poolOf(row.mode) === pool;
  if (pool === 'search' || pool === 'feedback') {
    const limit = pool === 'search' ? SEARCH_DAY_LIMIT : FEEDBACK_DAY_LIMIT;
    return spent(rows, now, DAY_MS, inPool) + cost > limit
      ? { ok: false, window: 'day' }
      : { ok: true, cost };
  }
  const limits = pool === 'paid' ? QUOTA_LIMITS : FREE_QUOTA_LIMITS;
  if (spent(rows, now, HOUR_MS, inPool) + cost > limits.hour) return { ok: false, window: 'hour' };
  if (spent(rows, now, DAY_MS, inPool) + cost > limits.day) return { ok: false, window: 'day' };
  const modeLimit = MODE_DAY_LIMITS[mode];
  const sameMode = (row: UsageRow) => row.mode === mode;
  if (modeLimit !== undefined && spent(rows, now, DAY_MS, sameMode) + cost > modeLimit) {
    return { ok: false, window: 'day' };
  }
  return { ok: true, cost };
}

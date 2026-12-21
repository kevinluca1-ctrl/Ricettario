/** @jest-environment node */
import {
  CALL_COST,
  checkQuota,
  FREE_QUOTA_LIMITS,
  QUOTA_LIMITS,
  SEARCH_DAY_LIMIT,
  type UsageRow,
} from '../quota';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const ago = (minutes: number, cost: number, mode = 'read'): UsageRow => ({
  cost,
  mode,
  createdAt: new Date(NOW - minutes * 60_000).toISOString(),
});

describe('AI spending limit per user', () => {
  it('lets a new user through and reports the cost of the call', () => {
    expect(checkQuota([], 'read_files', NOW)).toEqual({ ok: true, cost: CALL_COST.read_files });
  });

  it('stops at the hourly limit and counts only the last hour for it', () => {
    const busy = [ago(10, QUOTA_LIMITS.hour - 4)];
    expect(checkQuota(busy, 'read', NOW)).toEqual({ ok: false, window: 'hour' });
    expect(checkQuota(busy, 'dish', NOW).ok).toBe(true);
    const earlier = [ago(90, QUOTA_LIMITS.hour)];
    expect(checkQuota(earlier, 'read', NOW).ok).toBe(true);
  });

  it('stops at the daily limit and forgets calls older than a day', () => {
    const rows = [ago(120, 50), ago(300, 50), ago(600, 46)];
    expect(checkQuota(rows, 'read', NOW)).toEqual({ ok: false, window: 'day' });
    const old = [ago(24 * 60 + 5, QUOTA_LIMITS.day)];
    expect(checkQuota(old, 'read', NOW).ok).toBe(true);
  });

  it('ignores rows with an unreadable time and never lets a call exceed the limit exactly', () => {
    expect(checkQuota([{ cost: 999, createdAt: 'x' }], 'read', NOW).ok).toBe(true);
    const full = [ago(5, QUOTA_LIMITS.hour - CALL_COST.read)];
    expect(checkQuota(full, 'read', NOW).ok).toBe(true);
    expect(checkQuota(full, 'read_files', NOW).ok).toBe(false);
  });
});

describe('the free pool and the search cap (found on the phone, 2026-12-21)', () => {
  it('does not let TheMealDB searches or free modes use up the reading limit', () => {
    // 12 searches and 21 units of enrichment, as in the phone check, left reading untouched.
    const rows = [ago(5, 12, 'themealdb'), ago(8, 21, 'enrich')];
    expect(checkQuota(rows, 'read', NOW)).toEqual({ ok: true, cost: CALL_COST.read });
    expect(checkQuota(rows, 'themealdb', NOW).ok).toBe(true);
  });

  it('does not let reading use up the free pool', () => {
    const rows = [ago(5, QUOTA_LIMITS.hour, 'read')];
    expect(checkQuota(rows, 'enrich', NOW).ok).toBe(true);
    expect(checkQuota(rows, 'themealdb', NOW).ok).toBe(true);
  });

  it('has its own hour and day limits for the free pool', () => {
    const hour = [ago(5, FREE_QUOTA_LIMITS.hour - 2, 'enrich')];
    expect(checkQuota(hour, 'enrich', NOW)).toEqual({ ok: false, window: 'hour' });
    const day = [ago(300, FREE_QUOTA_LIMITS.day - 2, 'optimize')];
    expect(checkQuota(day, 'enrich', NOW)).toEqual({ ok: false, window: 'day' });
  });

  it('caps searches per day only, with no hourly limit', () => {
    const burst = [ago(1, SEARCH_DAY_LIMIT - 1, 'themealdb')];
    expect(checkQuota(burst, 'themealdb', NOW).ok).toBe(true);
    const full = [ago(300, SEARCH_DAY_LIMIT, 'themealdb')];
    expect(checkQuota(full, 'themealdb', NOW)).toEqual({ ok: false, window: 'day' });
  });
});

/** @jest-environment node */
import { CALL_COST, checkQuota, QUOTA_LIMITS, type UsageRow } from '../quota';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const ago = (minutes: number, cost: number): UsageRow => ({
  cost,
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
    const full = [ago(5, QUOTA_LIMITS.hour - CALL_COST.dish)];
    expect(checkQuota(full, 'dish', NOW).ok).toBe(true);
    expect(checkQuota(full, 'translate', NOW).ok).toBe(false);
  });
});

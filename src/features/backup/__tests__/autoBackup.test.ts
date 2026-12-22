/** @jest-environment node */
import { isDue, looksShrunk, parseAutoBackup, type AutoBackupState } from '../autoBackup';

const HOUR = 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const state: AutoBackupState = {
  uri: 'content://drive/document/1',
  every: 'week',
  savedAt: NOW,
  checkedAt: NOW,
  fingerprint: 'a',
  recipes: 10,
  problem: null,
};

it('is due after the interval, and at once when it never ran', () => {
  expect(isDue(null, NOW)).toBe(false);
  expect(isDue({ ...state, checkedAt: null }, NOW)).toBe(true);
  expect(isDue(state, NOW + 6 * 24 * HOUR)).toBe(false);
  expect(isDue(state, NOW + 7 * 24 * HOUR)).toBe(true);
  expect(isDue({ ...state, every: 'day' }, NOW + 24 * HOUR)).toBe(true);
});

it('tries again after a few hours when it failed', () => {
  const failed: AutoBackupState = { ...state, problem: 'unreachable' };
  expect(isDue(failed, NOW + HOUR)).toBe(false);
  expect(isDue(failed, NOW + 6 * HOUR)).toBe(true);
});

it('is not blocked by a clock that was set back', () => {
  expect(isDue({ ...state, checkedAt: NOW + 365 * 24 * HOUR }, NOW)).toBe(true);
});

it('notices when the app holds far less than the file', () => {
  expect(looksShrunk(40, 0)).toBe(true);
  expect(looksShrunk(40, 19)).toBe(true);
  expect(looksShrunk(40, 20)).toBe(false);
  expect(looksShrunk(1, 0)).toBe(true);
  expect(looksShrunk(0, 0)).toBe(false);
});

it('treats a missing or damaged setting as switched off', () => {
  expect(parseAutoBackup(JSON.stringify(state))).toEqual(state);
  expect(parseAutoBackup(null)).toBeNull();
  expect(parseAutoBackup('{')).toBeNull();
  expect(parseAutoBackup('{"uri":""}')).toBeNull();
});

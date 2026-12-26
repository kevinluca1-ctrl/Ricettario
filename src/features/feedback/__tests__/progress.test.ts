import { progressOf } from '../progress';

const release = (tag: string, at: string, more: object = {}) => ({
  tag_name: tag,
  published_at: at,
  ...more,
});
const RELEASES = [
  release('v1.0.3', '2027-02-01T00:00:00Z'),
  release('v1.0.2', '2027-01-10T00:00:00Z'),
  release('v1.0.1', '2026-12-28T00:00:00Z'),
];
const closed = (at: string, reason = 'completed') => ({
  state: 'closed',
  state_reason: reason,
  closed_at: at,
});

it('is open as long as the issue is', () => {
  expect(progressOf({ state: 'open', state_reason: null, closed_at: null }, RELEASES)).toEqual({
    status: 'sent',
    version: null,
  });
});

it('is done in the first version that came out afterwards', () => {
  expect(progressOf(closed('2027-01-02T10:00:00Z'), RELEASES)).toEqual({
    status: 'done',
    version: '1.0.2',
  });
});

it('is done, without a version, until one comes out', () => {
  expect(progressOf(closed('2027-03-01T10:00:00Z'), RELEASES)).toEqual({
    status: 'done',
    version: null,
  });
});

it('does not count drafts, tries and other tags', () => {
  const others = [
    release('v1.1.0', '2027-01-03T00:00:00Z', { draft: true }),
    release('v1.1.1', '2027-01-04T00:00:00Z', { prerelease: true }),
    release('phase-4', '2027-01-05T00:00:00Z'),
    ...RELEASES,
  ];
  expect(progressOf(closed('2027-01-02T10:00:00Z'), others)).toMatchObject({ version: '1.0.2' });
});

it('is not planned when it was closed as that or as a duplicate', () => {
  for (const reason of ['not_planned', 'duplicate']) {
    expect(progressOf(closed('2027-01-02T10:00:00Z', reason), RELEASES)).toEqual({
      status: 'declined',
      version: null,
    });
  }
});

it('says nothing about an answer it does not understand', () => {
  expect(progressOf({ message: 'Not Found' }, RELEASES)).toBeNull();
  expect(progressOf(null, null)).toBeNull();
});

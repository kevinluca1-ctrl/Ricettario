import { REPOSITORY_URL } from '@/lib/project';

import { isCheckDue, isNewer, megabytes, parseVersion, readRelease } from '../release';

const answer = (more: object = {}) => ({
  tag_name: 'v1.2.0',
  html_url: `${REPOSITORY_URL}/releases/tag/v1.2.0`,
  draft: false,
  prerelease: false,
  assets: [
    {
      name: 'ricettario-1.2.0.apk.sha256',
      size: 90,
      browser_download_url: `${REPOSITORY_URL}/releases/download/v1.2.0/ricettario-1.2.0.apk.sha256`,
    },
    {
      name: 'ricettario-1.2.0.apk',
      size: 62_400_000,
      browser_download_url: `${REPOSITORY_URL}/releases/download/v1.2.0/ricettario-1.2.0.apk`,
    },
  ],
  ...more,
});

it('compares versions by number, not by letter', () => {
  expect(isNewer('1.0.1', '1.0.0')).toBe(true);
  expect(isNewer('v1.10.0', '1.9.9')).toBe(true);
  expect(isNewer('2.0.0', '1.99.99')).toBe(true);
  expect(isNewer('1.0.0', '1.0.0')).toBe(false);
  expect(isNewer('1.0.0', '1.0.1')).toBe(false);
  expect(isNewer('nonsense', '1.0.0')).toBe(false);
  expect(isNewer('1.0.1', '')).toBe(false);
});

it('knows a version from the older tags of the project', () => {
  expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]);
  for (const tag of ['v0.3-phase2', '1.2', 'v1.2.3-beta', '', '1.2.3.4']) {
    expect(parseVersion(tag)).toBeNull();
  }
});

it('finds the file to install in the answer of GitHub', () => {
  expect(readRelease(answer())).toEqual({
    version: '1.2.0',
    page: `${REPOSITORY_URL}/releases/tag/v1.2.0`,
    apk: {
      url: `${REPOSITORY_URL}/releases/download/v1.2.0/ricettario-1.2.0.apk`,
      size: 62_400_000,
    },
  });
  expect(readRelease(answer({ assets: [] }))?.apk).toBeNull();
});

it('never offers a file from anywhere else', () => {
  const foreign = 'https://github.com/someone/else/releases/download/v9.9.9/ricettario.apk';
  const release = readRelease(
    answer({ assets: [{ name: 'ricettario.apk', size: 1, browser_download_url: foreign }] }),
  );
  expect(release?.apk).toBeNull();
  expect(readRelease(answer({ html_url: 'https://example.com/releases/tag/v1.2.0' }))).toBeNull();
});

it('leaves out drafts, previews and answers it does not understand', () => {
  expect(readRelease(answer({ draft: true }))).toBeNull();
  expect(readRelease(answer({ prerelease: true }))).toBeNull();
  expect(readRelease(answer({ tag_name: 'v0.3-phase2' }))).toBeNull();
  for (const odd of [null, 'text', [], {}, { message: 'API rate limit exceeded' }]) {
    expect(readRelease(odd)).toBeNull();
  }
});

it('checks once a day, also after the clock was set back', () => {
  const now = 1_800_000_000_000;
  expect(isCheckDue(now - 60_000, now)).toBe(false);
  expect(isCheckDue(now - 25 * 3_600_000, now)).toBe(true);
  expect(isCheckDue(now + 60_000, now)).toBe(true);
});

it('writes the size of the download', () => {
  expect(megabytes(62_400_000)).toBe(62);
  expect(megabytes(1000)).toBe(1);
});

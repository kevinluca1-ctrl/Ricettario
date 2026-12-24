import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const { expo } = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
  expo: { version: string; android: { package: string } };
};
const check = (tag: string, legalPage = 'https://example.com/') =>
  spawnSync(process.execPath, ['scripts/release-check.mjs', tag], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, EXPO_PUBLIC_LEGAL_URL: legalPage },
  });

it('has one version everywhere, and says what is new in it', () => {
  const result = check(`v${expo.version}`);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(result.stdout.trim().length).toBeGreaterThan(20);
  expect(result.stdout).not.toMatch(/^## /m);
});

it('stops a tag that does not fit', () => {
  const other = check('v99.0.0');
  expect(other.status).toBe(1);
  expect(other.stderr).toContain(`app.json says ${expo.version}, the tag says 99.0.0.`);
  expect(other.stderr).toContain('CHANGELOG.md has no text under "## 99.0.0".');
  expect(check('v1.0-beta').stderr).toContain('not of the form');
});

it.each(['', 'http://example.com/', 'example.com', 'https://example.com/#de'])(
  'builds no release without a page that says who is responsible (%p)',
  (page) => {
    const result = check(`v${expo.version}`, page);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('EXPO_PUBLIC_LEGAL_URL');
  },
);

it('keeps the name that updates depend on', () => {
  expect(expo.android.package).toBe('app.ricettario');
});

/**
 * @jest-environment node
 *
 * Maestro flows find views by testID. They run only on a device, so this checks here
 * that every id they use still exists in the app code.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(__dirname, '../..');

function files(dir: string, pattern: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(full, pattern);
    return pattern.test(entry.name) ? [full] : [];
  });
}

const source = [
  ...files(path.join(ROOT, 'app'), /\.tsx?$/),
  ...files(path.join(ROOT, 'src'), /\.tsx?$/),
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');

/** Literal ids (testID="x", confirmTestID="x") and template prefixes (testID={`x-${...}`}). */
const literalIds = new Set(
  // testID="x" on a view, testID: 'x' in the entries of an action sheet.
  [...source.matchAll(/[tT]estID(?:="|: ')([^"']+)["']/g)].map((m) => m[1]),
);
const templatePrefixes = [...source.matchAll(/[tT]estID=\{`([^`$]*)\$\{/g)].map((m) => m[1] ?? '');

const flowIds = files(path.join(ROOT, '.maestro'), /\.yaml$/).flatMap((file) =>
  [...fs.readFileSync(file, 'utf8').matchAll(/^\s*id: ([\w-]+)\s*$/gm)].map((m) => ({
    file: path.relative(ROOT, file),
    id: m[1] ?? '',
  })),
);

it('finds the flows', () => {
  expect(flowIds.length).toBeGreaterThan(10);
});

it('uses only test ids that exist in the app', () => {
  const missing = flowIds.filter(
    ({ id }) =>
      !literalIds.has(id) && !templatePrefixes.some((prefix) => prefix && id.startsWith(prefix)),
  );
  expect(missing).toEqual([]);
});

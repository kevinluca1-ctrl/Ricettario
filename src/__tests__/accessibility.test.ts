/**
 * @jest-environment node
 *
 * Guards for screen readers and low vision that lint cannot check: every icon button has a
 * spoken name, everything that can be pressed says that it can, and text colours keep the
 * WCAG AA contrast on the surfaces they are used on, in light and dark.
 */
import fs from 'node:fs';
import path from 'node:path';

import { darkTheme, lightTheme } from '@/theme';

const ROOT = path.join(__dirname, '../..');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

/** The opening tags of a component, with braces respected (`=>` inside props is no end). */
function openingTags(source: string, name: string): { line: number; tag: string }[] {
  return [...source.matchAll(new RegExp(`<${name}\\b`, 'g'))].map((match) => {
    let depth = 0;
    let end = match.index;
    for (; end < source.length; end++) {
      const char = source[end];
      if (char === '{') depth++;
      else if (char === '}') depth--;
      else if (char === '>' && depth === 0) break;
    }
    return {
      line: source.slice(0, match.index).split('\n').length,
      tag: source.slice(match.index, end + 1),
    };
  });
}

const sources = [...files(path.join(ROOT, 'app')), ...files(path.join(ROOT, 'src'))].map(
  (file) => ({ file: path.relative(ROOT, file), source: fs.readFileSync(file, 'utf8') }),
);
const without = (component: string, prop: string) =>
  sources.flatMap(({ file, source }) =>
    openingTags(source, component)
      .filter(({ tag }) => !tag.includes(prop))
      .map(({ line }) => `${file}:${line}`),
  );

it('gives every icon button a spoken name', () => {
  expect(without('IconButton', 'accessibilityLabel')).toEqual([]);
});

it('uses the labelled tick box, never a bare one', () => {
  const bare = sources.filter(
    ({ file, source }) => !file.endsWith('ui/Check.tsx') && /<Checkbox(\.Android)?\s/.test(source),
  );
  expect(bare.map(({ file }) => file)).toEqual([]);
});

it('gives everything that can be pressed a role', () => {
  expect(without('Pressable', 'accessibilityRole')).toEqual([]);
});

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe.each([
  ['light', lightTheme],
  ['dark', darkTheme],
])('%s colours', (_name, { colors }) => {
  const card = colors.elevation.level1;
  it.each([
    ['text on the page', colors.onSurface, colors.background],
    ['quiet text on the page', colors.onSurfaceVariant, colors.background],
    ['quiet text on a card', colors.onSurfaceVariant, card],
    ['quiet text on a filled field', colors.onSurfaceVariant, colors.surfaceVariant],
    ['headings and links on the page', colors.primary, colors.background],
    ['links on a card', colors.primary, card],
    ['main button', colors.onPrimary, colors.primary],
    ['chosen chip', colors.onPrimaryContainer, colors.primaryContainer],
    ['facts on the page', colors.secondary, colors.background],
    ['warnings on a card', colors.tertiary, card],
    ['errors on a card', colors.error, card],
    ['additions of the AI', colors.onTertiaryContainer, colors.tertiaryContainer],
    ['undo in the bar', colors.inversePrimary, colors.inverseSurface],
  ])('%s has at least 4.5 to 1', (_pair, text, surface) => {
    const hex = (value: string) => {
      const rgb = value.match(/\d+/g);
      return value.startsWith('#') || !rgb
        ? value
        : `#${rgb
            .slice(0, 3)
            .map((n) => Number(n).toString(16).padStart(2, '0'))
            .join('')}`;
    };
    expect(contrast(hex(text), hex(surface))).toBeGreaterThanOrEqual(4.5);
  });
});

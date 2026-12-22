/** @jest-environment node */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

// A first tap on a menu item while the keyboard is open must select the item, not only close
// the keyboard. A ScrollView without keyboardShouldPersistTaps swallows that tap, so every
// ScrollView in a file that uses a Menu has to set it.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

describe('menus with the keyboard open', () => {
  const root = join(__dirname, '..', '..');
  const files = [...sourceFiles(join(root, 'src')), ...sourceFiles(join(root, 'app'))];

  it('every ScrollView next to a Menu lets taps through while the keyboard is open', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      if (!/<Menu[\s>]/.test(text)) continue;
      for (const tag of text.match(/<ScrollView\b[^>]*>/g) ?? []) {
        if (!tag.includes('keyboardShouldPersistTaps')) offenders.push(`${file}: ${tag}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

/** The app has one of each in src/ui; a second look for the same thing is what this keeps out. */
const OWN: Record<string, string> = {
  Switch: 'SwitchRow',
  Checkbox: 'Check, or ListRow with choice="many"',
  RadioButton: 'ListRow with choice="one"',
  List: 'ListRow and GroupTitle',
  Snackbar: 'Message',
  Searchbar: 'SearchField',
  SegmentedButtons: 'Segmented',
};

it('screens use the switches, tick boxes, rows and messages of src/ui', () => {
  const found = [join(ROOT, 'app'), join(ROOT, 'src')].flatMap(sources).flatMap((path) => {
    const file = relative(ROOT, path);
    if (file.startsWith(join('src', 'ui'))) return [];
    const imported = /import \{([^}]*)\} from 'react-native-paper'/.exec(
      readFileSync(path, 'utf8'),
    );
    return (imported?.[1] ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name in OWN)
      .map((name) => `${file}: ${name}, use ${OWN[name]}`);
  });
  expect(found).toEqual([]);
});

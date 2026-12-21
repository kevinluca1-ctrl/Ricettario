/** @jest-environment node */
import { APP_ENTRIES, searchApp, searchLibrary, type LibraryItem } from '../appSearch';

const labels: Record<string, string> = {
  language: 'Language',
  units: 'Units',
  backup: 'Backup and restore',
  newRecipe: 'New recipe',
  random: 'Random recipe',
  account: 'Account and sign in',
  aiOnImport: 'AI details on import',
};
const labelOf = (id: string) => labels[id] ?? id;
const ids = (query: string) => searchApp(query, labelOf).map((result) => result.id);

describe('settings and actions', () => {
  it('finds a setting by its name or by words in any language', () => {
    expect(ids('language')[0]).toBe('language');
    expect(ids('sprache')[0]).toBe('language');
    expect(ids('backup')[0]).toBe('backup');
    expect(ids('sicherung')[0]).toBe('backup');
    expect(ids('ripristina')).toContain('backup');
    expect(ids('fahrenheit')).toContain('units');
    expect(ids('anmelden')).toContain('account');
  });

  it('finds actions and the random pick', () => {
    expect(ids('neu')).toContain('newRecipe');
    expect(ids('zufall')[0]).toBe('random');
    expect(ids('what to cook')).toContain('random');
    expect(ids('importa')).toContain('importWeb');
  });

  it('forgives a typo and says nothing for a short or unknown text', () => {
    expect(ids('backap')).toContain('backup');
    expect(ids('x')).toEqual([]);
    expect(ids('zzzzqq')).toEqual([]);
    expect(ids('')).toEqual([]);
  });

  it('every entry has words and leads somewhere', () => {
    for (const entry of APP_ENTRIES) {
      expect(entry.keywords.length).toBeGreaterThan(2);
      expect(entry.target.type).toBeTruthy();
    }
    expect(new Set(APP_ENTRIES.map((entry) => entry.id)).size).toBe(APP_ENTRIES.length);
  });
});

describe('library entries', () => {
  const items: LibraryItem[] = [
    { id: 'egg', kind: 'ingredient', label: 'Egg', names: ['Egg', 'Ei', 'Uovo'] },
    {
      id: 'egg_noodles',
      kind: 'ingredient',
      label: 'Egg noodles',
      names: ['Egg noodles', 'Eiernudeln'],
    },
    {
      id: 'it.sardegna',
      kind: 'place',
      label: 'Sardinia',
      names: ['Sardinia', 'Sardinien', 'Sardegna'],
    },
    {
      id: 'christmas',
      kind: 'theme',
      label: 'Christmas',
      names: ['Christmas', 'Weihnachten', 'Natale'],
    },
  ];

  it('finds ingredients, places and themes in any language, shortest name first', () => {
    expect(searchLibrary('egg', items).map((r) => r.id)).toEqual([
      'ingredient:egg',
      'ingredient:egg_noodles',
    ]);
    expect(searchLibrary('sardinien', items)[0]).toMatchObject({
      kind: 'place',
      target: { type: 'place', id: 'it.sardegna' },
    });
    expect(searchLibrary('weihnacht', items)[0]).toMatchObject({ kind: 'theme' });
    expect(searchLibrary('uovo', items)[0]?.target).toEqual({ type: 'ingredient', name: 'Egg' });
  });

  it('limits each kind and ignores short texts', () => {
    const many: LibraryItem[] = Array.from({ length: 9 }, (_, i) => ({
      id: `m${i}`,
      kind: 'ingredient',
      label: `Milk ${i}`,
      names: [`Milk ${i}`],
    }));
    expect(searchLibrary('milk', many)).toHaveLength(4);
    expect(searchLibrary('m', many)).toEqual([]);
  });
});

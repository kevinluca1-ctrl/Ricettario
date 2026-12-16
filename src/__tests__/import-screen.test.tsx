import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { countRecipes, getRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
let mockGuardEnabled = false;

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (enabled: boolean) => {
    mockGuardEnabled = enabled;
  },
}));

function page(name: string): string {
  return readFileSync(join(__dirname, '../features/import/__tests__/fixtures', name), 'utf8');
}

function serve(body: string, status = 200) {
  global.fetch = jest.fn(
    async () => new Response(body, { status, headers: { 'content-type': 'text/html' } }),
  ) as unknown as typeof fetch;
}

async function open(db: AppDb) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <ImportRecipeScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

async function paste(text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId('import-url'), text));
  await press('import-read');
}

describe('website import screen', () => {
  let db: AppDb;
  const original = global.fetch;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockReplace.mockClear();
    mockGuardEnabled = false;
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('goes straight to the review when nothing is unclear, and saves only on Save', async () => {
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');

    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    expect(screen.getByTestId('field-title').props.value).toBe('Spaghetti alla Carbonara');
    expect(countRecipes(db).originals).toBe(0);
    // Nothing was typed, but leaving would lose the import, so the guard is on.
    expect(mockGuardEnabled).toBe(true);

    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const [saved] = listRecipes(db, {});
    const detail = getRecipe(db, saved?.id ?? '');
    expect(detail?.recipe.languageOriginal).toBe('it');
    expect(detail?.recipe.sourceAttribution).toContain('GialloZafferano');
    expect(detail?.ingredients.map((row) => row.ingredientId)).toEqual([
      'spaghetti',
      'guanciale',
      'egg_yolk',
      'pecorino_romano',
      'black_pepper',
    ]);
  });

  it('asks about an unclear ingredient and puts the answer into the recipe', async () => {
    serve(page('eatsmarter-carbonara.html'));
    await open(db);
    await paste('https://eatsmarter.de/rezepte/spaghetti-carbonara');

    await waitFor(() => expect(screen.getByTestId('import-continue')).toBeTruthy());
    expect(screen.getByText('Which ingredient is "durchwachsener Speck"?')).toBeTruthy();
    await press('answer-ingredient-1-bacon');
    await press('import-continue');

    expect(screen.getByTestId('import-unplaced-course')).toBeTruthy();
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const [saved] = listRecipes(db, {});
    expect(getRecipe(db, saved?.id ?? '')?.ingredients[1]?.ingredientId).toBe('bacon');
  });

  it('shows the original lines on demand', async () => {
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());

    expect(screen.queryByTestId('import-original')).toBeNull();
    await press('import-toggle-original');
    expect(screen.getByText('Spaghetti 320 g')).toBeTruthy();
  });

  it('says why a page could not be read and offers typing the recipe in', async () => {
    serve('', 403);
    await open(db);
    await paste('https://www.example.com/recipe');

    await waitFor(() =>
      expect(screen.getByText('This website does not let apps read its pages.')).toBeTruthy(),
    );
    await press('import-type-instead');
    expect(mockReplace).toHaveBeenCalledWith('/recipe/new');
  });
});

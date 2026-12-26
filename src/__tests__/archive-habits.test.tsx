import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import NewRecipeScreen from '../../app/recipe/new';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

async function openNewRecipe(db: AppDb) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <NewRecipeScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

describe('suggestions learn from the own archive', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });
  afterEach(() => {
    mockParams = {};
  });

  // Found in the last check before 1.0: "Linsensuppe" was saved as "Linseneintopf".
  it('keeps the typed name when the library knows the dish', async () => {
    mockParams = { dish: 'linsensuppe', title: 'Omas Linsensuppe' };
    await openNewRecipe(db);
    expect(screen.getByTestId('field-title').props.value).toBe('Omas Linsensuppe');
  });

  it('writes a dish of the library like the library does', async () => {
    mockParams = { dish: 'linsensuppe', title: 'lentil stew' };
    await openNewRecipe(db);
    expect(screen.getByTestId('field-title').props.value).toBe('Lentil stew');
  });

  it('starts a new recipe with the usual servings', async () => {
    for (const servings of [2, 2, 6]) createRecipe(db, { title: 'R', servingsBase: servings });
    await openNewRecipe(db);
    expect(screen.getByTestId('field-servings').props.value).toBe('2');
  });

  it('keeps the default servings in an empty archive', async () => {
    await openNewRecipe(db);
    expect(screen.getByTestId('field-servings').props.value).toBe('4');
  });

  it('lists the usual cuisines and tags first, but not while searching', async () => {
    createRecipe(db, { title: 'A', cuisine: 'cuisine.french', tags: ['tag.under_30_min'] });
    createRecipe(db, { title: 'B', cuisine: 'cuisine.french', tags: ['tag.under_30_min'] });
    createRecipe(db, { title: 'C', cuisine: 'cuisine.italian' });
    await openNewRecipe(db);

    await press('form-more');
    await press('pick-cuisine');
    expect(screen.getByText('Your usual')).toBeTruthy();
    expect(screen.getByTestId('term-usual-cuisine.french')).toBeTruthy();
    // Used once is not a habit yet.
    expect(screen.queryByTestId('term-usual-cuisine.italian')).toBeNull();

    await act(async () =>
      fireEvent.changeText(screen.getByTestId('picker-search-cuisine'), 'fren'),
    );
    expect(screen.queryByText('Your usual')).toBeNull();
    expect(screen.getByTestId('term-cuisine.french')).toBeTruthy();
  });

  it('shows the usual tags above the tag groups', async () => {
    createRecipe(db, { title: 'A', tags: ['tag.under_30_min'] });
    createRecipe(db, { title: 'B', tags: ['tag.under_30_min'] });
    await openNewRecipe(db);
    await press('form-more');
    await press('pick-tags');
    expect(screen.getByTestId('term-usual-tag.under_30_min')).toBeTruthy();
    // The groups below stay closed until one is wanted.
    expect(screen.queryByTestId('term-tag.under_30_min')).toBeNull();
    await press('tag-group-effort');
    expect(screen.getByTestId('term-tag.under_30_min')).toBeTruthy();
  });
});

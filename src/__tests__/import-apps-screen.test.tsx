import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { mealieToDraft, paprikaToDraft } from '@/features/import/otherApps';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockPickExport = jest.fn();

jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: null, ready: true }),
}));
jest.mock('@/features/import/filePrep', () => ({
  pickDocument: jest.fn(),
  scanToFile: jest.fn(),
  pickRecipeExport: () => mockPickExport(),
}));
jest.mock('@/features/photos/usePhotoPicker', () => ({
  usePhotoPicker: () => ({
    fromCamera: jest.fn(),
    fromGallery: jest.fn(),
    importing: 0,
    error: null,
    clearError: () => undefined,
  }),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  router: { replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

const PAPRIKA = paprikaToDraft({
  name: 'Lemon Cake',
  ingredients: '200 g flour\n3 eggs',
  directions: 'Mix.\nBake.',
})!;
const MEALIE = mealieToDraft({
  name: 'Tomato Soup',
  recipeIngredient: ['800 g tomatoes'],
  recipeInstructions: [{ text: 'Simmer.' }],
})!;

async function open(db: AppDb) {
  await initI18n('en');
  const view = await render(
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
  await press('start-apps');
  return view;
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));

describe('import from another recipe app', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockPickExport.mockReset();
  });

  it('lists the recipes of a file, and reviews the one tapped without saving', async () => {
    mockPickExport.mockResolvedValue({ drafts: [PAPRIKA, MEALIE], skipped: 1 });
    await open(db);
    await press('import-apps-pick');
    expect(screen.getByText('Lemon Cake')).toBeTruthy();
    expect(screen.getByText(/2 recipes found/)).toBeTruthy();
    expect(screen.getByText(/1 entry could not be read/)).toBeTruthy();
    await press('import-apps-item-1');
    await waitFor(() => expect(screen.queryByTestId('import-apps')).toBeNull());
    expect(screen.getByText('Tomato Soup')).toBeTruthy();
    expect(listRecipes(db)).toHaveLength(0);
  });

  it('goes straight to the review for a file with one recipe', async () => {
    mockPickExport.mockResolvedValue({ drafts: [MEALIE], skipped: 0 });
    await open(db);
    await press('import-apps-pick');
    await waitFor(() => expect(screen.queryByTestId('import-apps')).toBeNull());
    expect(screen.getByText('Tomato Soup')).toBeTruthy();
  });

  it('says so when a file has no recipes or cannot be read', async () => {
    mockPickExport.mockResolvedValue({ drafts: [], skipped: 2 });
    await open(db);
    await press('import-apps-pick');
    expect(screen.getByTestId('import-apps-none')).toBeTruthy();
    mockPickExport.mockResolvedValue({ error: 'unreadable' });
    await press('import-apps-pick');
    expect(screen.getByTestId('import-apps-error')).toBeTruthy();
  });
});

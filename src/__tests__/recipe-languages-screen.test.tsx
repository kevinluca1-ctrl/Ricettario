import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RecipeDetailScreen from '../../app/recipe/[id]/index';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { saveLearnCard } from '@/db/repositories/discover';
import { createRecipe } from '@/db/repositories/recipes';
import { saveTranslation } from '@/db/repositories/translations';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: (...args: unknown[]) => mockPush(...args),
    setParams: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
  Stack: { Screen: () => null },
}));

let db: AppDb;
const metrics = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
async function show() {
  await initI18n('en');
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PreferencesProvider>
          <PaperProvider theme={lightTheme}>
            <StaticDatabaseProvider db={db}>
              <RecipeDetailScreen />
            </StaticDatabaseProvider>
          </PaperProvider>
        </PreferencesProvider>
      </LanguageProvider>
    </SafeAreaProvider>,
  );
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  mockPush.mockReset();
});

it('opens in the language of the app and switches to the original by a tap', async () => {
  const id = createRecipe(
    db,
    {
      title: 'Zwiebelkuchen',
      goodToKnow: 'Ein Herbstgericht.',
      ingredients: [{ rawText: 'Hefeteigling', quantity: 2, unit: 'pc' }],
      steps: [{ text: 'Lange backen.' }],
    },
    { languageOriginal: 'de' },
  );
  saveTranslation(db, id, 'en', {
    texts: {
      Zwiebelkuchen: 'Onion tart',
      'Ein Herbstgericht.': 'An autumn dish.',
      Hefeteigling: 'Yeast dough',
    },
    fromAi: true,
  });
  mockParams = { id };
  await show();
  expect(screen.getAllByText('Onion tart').length).toBeGreaterThan(0);
  // The step has no translation: shown as written, and said so.
  expect(screen.getByText('Lange backen.')).toBeTruthy();
  expect(screen.getByTestId('translation-incomplete')).toBeTruthy();
  await press('good-to-know');
  expect(screen.getByTestId('good-to-know-text')).toHaveTextContent('An autumn dish.');

  await press('recipe-language-de');
  expect(screen.getAllByText('Zwiebelkuchen').length).toBeGreaterThan(0);
  expect(screen.getByTestId('good-to-know-text')).toHaveTextContent('Ein Herbstgericht.');
  expect(screen.queryByTestId('translation-incomplete')).toBeNull();
});

it('opens the share dialog again after translating for it', async () => {
  const id = createRecipe(db, { title: 'Soup' }, { languageOriginal: 'en' });
  saveTranslation(db, id, 'it', { texts: { Soup: 'Zuppa' }, fromAi: false });
  mockParams = { id, lang: 'it', share: '1' };
  await show();
  expect(screen.getByTestId('share-text-send')).toBeTruthy();
  expect(screen.queryByTestId('share-not-translated')).toBeNull();
});

it('shows the text saved about the dish in Discover', async () => {
  const id = createRecipe(db, { title: 'Carbonara' }, { languageOriginal: 'en' });
  saveLearnCard(db, {
    id: 'dish:carbonara:en',
    text: 'A dish from Rome.',
    sources: '',
    reviewed: true,
    fromAi: false,
  });
  mockParams = { id };
  await show();
  await press('good-to-know');
  expect(screen.getByTestId('good-to-know-text')).toHaveTextContent('A dish from Rome.');
});

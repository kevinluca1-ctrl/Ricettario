import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import DiscoverScreen from '../../app/(tabs)/discover';
import DishScreen from '../../app/discover/dish/[id]';
import DiscoverListScreen from '../../app/discover/[kind]/[id]';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getLearnCard } from '@/db/repositories/discover';
import { addInventoryItem } from '@/db/repositories/pantry';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { recipeInputSchema } from '@/features/recipes/schema';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

import { createTestDb } from '@/db/testing/testDb';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'cook@example.test', ready: true }),
}));
const mockLearn = jest.fn();
jest.mock('@/features/import/ai/aiClient', () => ({
  suggestIdeasWithAi: jest.fn(),
  writeLearnCardWithAi: (...args: unknown[]) => mockLearn(...args),
}));

let db: AppDb;
const show = async (node: ReactNode) => {
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PreferencesProvider>{node}</PreferencesProvider>
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await act(async () => undefined);
};
const recipe = (title: string, foods: string[]) =>
  createRecipe(
    db,
    recipeInputSchema.parse({
      title,
      ingredients: foods.map((id) => ({ rawText: id, ingredientId: id })),
      origins: [{ placeId: 'it.sardegna.gallura', role: 'primary' }],
    }),
    { languageOriginal: 'en' },
  );

beforeEach(async () => {
  await initI18n('en');
  mockPush.mockClear();
  mockLearn.mockReset();
  await AsyncStorage.clear();
  db = await createTestDb();
  runSeed(db);
});

it('shows recipes that are nearly at home and opens a country of the atlas', async () => {
  saveStock('potato');
  recipe('Potato dish', ['potato', 'onion']);
  await show(<DiscoverScreen />);
  expect(screen.getByTestId('tonight-recipes')).toBeTruthy();
  expect(screen.getByText('1 item missing')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('atlas-it'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/discover/[kind]/[id]',
    params: { kind: 'place', id: 'it' },
  });
});

it('leaves out recipes with an allergen the user avoids', async () => {
  await AsyncStorage.setItem(SETTING_KEYS.avoidAllergens, 'milk');
  recipe('Butter dish', ['butter']);
  recipe('Potato dish', ['potato']);
  mockParams = { kind: 'place', id: 'it.sardegna' };
  await show(<DiscoverListScreen />);
  expect(screen.getByText('Potato dish')).toBeTruthy();
  expect(screen.queryByText('Butter dish')).toBeNull();
});

it('opens a recipe form filled from a library dish', async () => {
  mockParams = { id: 'carbonara' };
  await show(<DishScreen />);
  await fireEvent.press(screen.getByTestId('dish-write'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/recipe/new',
    params: { dish: 'carbonara' },
  });
});

it('saves an AI text only after the user has read it', async () => {
  mockLearn.mockResolvedValue({
    ok: true,
    data: { text: 'A pasta dish from Rome.', confidence: 'high' },
  });
  mockParams = { id: 'carbonara' };
  await show(<DishScreen />);
  await fireEvent.press(screen.getByTestId('learn-write'));
  await screen.findByTestId('learn-text');
  expect(getLearnCard(db, 'dish:carbonara:en')).toBeNull();
  await fireEvent.press(screen.getByTestId('learn-save'));
  expect(getLearnCard(db, 'dish:carbonara:en')).toMatchObject({ fromAi: true, reviewed: false });
  expect(screen.getByText('Not checked yet')).toBeTruthy();
});

function saveStock(ingredientId: string) {
  addInventoryItem(db, { ingredientId, name: ingredientId, location: 'pantry' });
}

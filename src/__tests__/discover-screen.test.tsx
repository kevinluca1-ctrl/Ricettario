import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import DiscoverScreen from '../../app/(tabs)/discover';
import ArrangeDiscoverScreen from '../../app/discover/arrange';
import CollectionsScreen from '../../app/discover/collections';
import MyCollectionScreen from '../../app/discover/mine';
import DishScreen from '../../app/discover/dish/[id]';
import DiscoverListScreen from '../../app/discover/[kind]/[id]';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getLearnCard, listMyCollections, saveMyCollection } from '@/db/repositories/discover';
import { getProfile, saveProfile } from '@/db/repositories/profile';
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
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => mockParams,
  Tabs: { Screen: () => null },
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

it('starts a new recipe from a library dish', async () => {
  mockParams = { id: 'carbonara' };
  await show(<DishScreen />);
  await fireEvent.press(screen.getByTestId('dish-create'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/recipe/import',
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

it('shows the season of the country the user lives in, and another one on request', async () => {
  saveProfile(db, { ...getProfile(db), homeCountry: 'ES' });
  await show(<DiscoverScreen />);
  expect(screen.getByTestId('season-es')).toBeTruthy();
  expect(screen.queryByTestId('season-de')).toBeNull();
  await fireEvent.press(screen.getByTestId('season-more'));
  await fireEvent.press(screen.getByTestId('pick-gr'));
  expect(screen.getByTestId('season-gr')).toBeTruthy();
  expect(await AsyncStorage.getItem(SETTING_KEYS.seasonCountry)).toBe('gr');
});

it('says so when a country has no calendar of its own', async () => {
  saveProfile(db, { ...getProfile(db), homeCountry: 'PL' });
  await show(<DiscoverScreen />);
  expect(screen.getByTestId('season-missing')).toHaveTextContent(/Poland.*Germany/);
});

it('leaves out a section that was switched off, also after a restart', async () => {
  await show(<ArrangeDiscoverScreen />);
  await fireEvent(screen.getByTestId('arrange-atlas'), 'valueChange', false);
  expect(await AsyncStorage.getItem(SETTING_KEYS.discoverHidden)).toBe('atlas');
  await screen.unmount();
  await show(<DiscoverScreen />);
  expect(screen.getByTestId('discover-collections')).toBeTruthy();
  expect(screen.queryByTestId('atlas-it')).toBeNull();
});

it('pins a collection to Discover and takes it away again', async () => {
  await show(<CollectionsScreen />);
  await fireEvent.press(screen.getByTestId('pin-cuisine.thai'));
  expect(await AsyncStorage.getItem(SETTING_KEYS.pinnedCollections)).toBe('cuisine.thai');
  await fireEvent.press(screen.getByTestId('hide-cuisine.thai'));
  expect(await AsyncStorage.getItem(SETTING_KEYS.pinnedCollections)).toBeFalsy();
  expect(await AsyncStorage.getItem(SETTING_KEYS.hiddenCollections)).toBe('cuisine.thai');
});

it('makes a collection of picked recipes that stands on Discover', async () => {
  const id = recipe('Potato dish', ['potato']);
  mockParams = {};
  await show(<MyCollectionScreen />);
  await fireEvent.changeText(screen.getByTestId('mine-name'), 'Sundays');
  await fireEvent.press(screen.getByTestId('mine-picked'));
  await fireEvent.press(screen.getByTestId('mine-add-recipe'));
  await fireEvent.press(screen.getByTestId(`pick-${id}`));
  expect(screen.getByTestId('mine-count')).toHaveTextContent('1 dish');
  await fireEvent.press(screen.getByTestId('mine-save'));
  const [mine] = listMyCollections(db);
  expect(mine).toMatchObject({ name: 'Sundays', kind: 'picked', recipeIds: [id] });
  await screen.unmount();
  await show(<DiscoverScreen />);
  expect(screen.getByTestId(`collection-${mine?.id}`)).toHaveTextContent(/Sundays/);
});

it('opens an own collection by rule with what fits', async () => {
  const id = saveMyCollection(db, null, {
    name: 'Thai soups',
    kind: 'rule',
    cuisines: ['cuisine.thai'],
    courses: ['course.soup'],
    ingredientIds: [],
    maxMinutes: null,
    dietIds: [],
    recipeIds: [],
  });
  mockParams = { kind: 'collection', id };
  await show(<DiscoverListScreen />);
  expect(screen.getByText('Tom yum with prawns')).toBeTruthy();
  expect(screen.queryByText('Pad thai')).toBeNull();
  await fireEvent.press(screen.getByTestId('collection-delete'));
  await fireEvent.press(screen.getByTestId('collection-delete-yes'));
  expect(listMyCollections(db)).toEqual([]);
});

function saveStock(ingredientId: string) {
  addInventoryItem(db, { ingredientId, name: ingredientId, location: 'pantry' });
}

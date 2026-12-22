import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import DiscoverScreen from '../../app/(tabs)/discover';
import ProfileScreen from '../../app/profile';
import EditProfileScreen from '../../app/profile/edit';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import {
  EMPTY_PROFILE,
  getProfile,
  listTopRecipeIds,
  saveProfile,
  setTopRecipes,
} from '@/db/repositories/profile';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { collectRecipes } from '@/features/export/collection';
import { recipeToHtml } from '@/features/export/recipeHtml';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { recipeInputSchema } from '@/features/recipes/schema';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Tabs: { Screen: () => null },
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));
jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: null, ready: true }),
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
const press = async (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
const type = async (testID: string, text: string) =>
  act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), text);
  });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await initI18n('en');
  db = await createTestDb();
  runSeed(db);
});

describe('profile', () => {
  it('is filled in, suggests the barcode region, and saves', async () => {
    await show(<EditProfileScreen />);
    await type('profile-name', 'Ada');
    expect(screen.queryByTestId('profile-region-suggestion')).toBeNull();
    await press('profile-home');
    await type('pick-search', 'ital');
    await press('pick-IT');
    await press('profile-region-use');
    expect(screen.queryByTestId('profile-region-suggestion')).toBeNull();
    expect(await AsyncStorage.getItem(SETTING_KEYS.scanRegion)).toBe('eu');
    expect(screen.queryByTestId('profile-origin-region')).toBeNull();
    await press('profile-origin');
    await type('pick-search', 'italy');
    await press('pick-IT');
    await press('profile-origin-region');
    await type('pick-search', 'sard');
    await press('pick-it.sardegna');
    await press('profile-language-it');
    await press('profile-level-expert');
    await press('profile-save');
    expect(getProfile(db)).toMatchObject({
      name: 'Ada',
      homeCountry: 'IT',
      originCountry: 'IT',
      originPlaceId: 'it.sardegna',
      languages: ['it'],
      level: 'expert',
    });
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('another country of origin forgets the region', async () => {
    saveProfile(db, { ...EMPTY_PROFILE, originCountry: 'IT', originPlaceId: 'it.sardegna' });
    await show(<EditProfileScreen />);
    await press('profile-origin');
    await type('pick-search', 'greece');
    await press('pick-GR');
    await press('profile-save');
    expect(getProfile(db)).toMatchObject({ originCountry: 'GR', originPlaceId: null });
  });

  it('asks which recipe makes room when the ten are full', async () => {
    const ids = Array.from({ length: 11 }, (_, i) => createRecipe(db, { title: `Dish ${i}` }));
    setTopRecipes(db, ids.slice(0, 10));
    await show(<ProfileScreen />);
    expect(screen.getByText('10 of 10 recipes')).toBeTruthy();
    await press('top-add');
    await press(`pick-${ids[10]}`);
    expect(listTopRecipeIds(db)).toEqual(ids.slice(0, 10));
    expect(screen.getByText(/“Dish 10” takes the place/)).toBeTruthy();
    await press(`pick-${ids[4]}`);
    expect(listTopRecipeIds(db)[4]).toBe(ids[10]);
    await press('top-remove-0');
    expect(listTopRecipeIds(db)).toHaveLength(9);
  });

  it('Discover shows dishes from home only when an origin is set', async () => {
    await show(<DiscoverScreen />);
    expect(screen.queryByTestId('discover-home')).toBeNull();
    await act(async () => {
      saveProfile(db, { ...EMPTY_PROFILE, originCountry: 'IT', originPlaceId: 'it.sardegna' });
    });
    expect(screen.getByText('From home: Sardinia')).toBeTruthy();
    expect(screen.getByTestId('home-dishes')).toBeTruthy();
  });

  it('puts the name on a PDF only when switched on', () => {
    const id = createRecipe(db, recipeInputSchema.parse({ title: 'Soup' }));
    const html = () => {
      const [entry] = collectRecipes(db, [id], { language: 'en', unitSystem: 'metric' });
      return entry ? recipeToHtml(entry.recipe, entry.labels) : '';
    };
    saveProfile(db, { ...EMPTY_PROFILE, name: 'Ada <3' });
    expect(html()).not.toContain('Ada');
    saveProfile(db, { ...EMPTY_PROFILE, name: 'Ada <3', nameOnPdf: true });
    expect(html()).toContain('Shared by Ada &lt;3');
  });
});

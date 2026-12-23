import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import PantryScreen from '../../app/(tabs)/pantry';
import HomesScreen from '../../app/pantry/homes';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addHome, listHomes, placesOfHome } from '@/db/repositories/homes';
import { addInventoryItem, listInventory } from '@/db/repositories/pantry';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { TrashHost } from '@/features/trash/TrashHost';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  Tabs: { Screen: () => null },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn(),
}));

const press = async (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
const type = async (testID: string, text: string) =>
  act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), text);
  });

describe('homes', () => {
  let db: AppDb;
  const show = async (ui: ReactNode) =>
    render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PreferencesProvider>
          <PaperProvider theme={lightTheme}>
            <StaticDatabaseProvider db={db}>
              {ui}
              <TrashHost />
            </StaticDatabaseProvider>
          </PaperProvider>
        </PreferencesProvider>
      </LanguageProvider>,
    );
  beforeEach(async () => {
    await AsyncStorage.clear();
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
  });

  it('adds a freezer in the basement and a second home, and deletes the home again', async () => {
    await show(<HomesScreen />);
    await press('place-add-0');
    await press('place-spot-basement');
    await press('place-save');
    expect(screen.getByText('Freezer, Basement')).toBeTruthy();
    await press('home-edit-0');
    expect(screen.queryByTestId('home-delete')).toBeNull();
    await press('home-add');
    await type('home-name', 'Cabin');
    await press('home-save');
    expect(listHomes(db).map((home) => home.name)).toEqual(['', 'Cabin']);
    await press('home-edit-1');
    await press('home-delete');
    await press('trash-confirm');
    expect(listHomes(db)).toHaveLength(1);
  });

  it('the pantry shows one home at a time, or all', async () => {
    const cabin = addHome(db, 'Cabin');
    addInventoryItem(db, { name: 'Peas', location: 'freezer' });
    addInventoryItem(db, { name: 'Ice', placeId: placesOfHome(db, cabin)[1]?.id });
    await show(<PantryScreen />);
    expect(screen.getByText('Peas')).toBeTruthy();
    expect(screen.queryByText('Ice')).toBeNull();
    await press('home-switcher');
    await press(`home-${cabin}`);
    expect(screen.queryByText('Peas')).toBeNull();
    expect(screen.getByText('Ice')).toBeTruthy();
    await press('home-switcher');
    await press('home-all');
    expect(screen.getAllByText('Cabin: Freezer').length).toBeGreaterThan(0);
    const peas = listInventory(db).find((item) => item.name === 'Peas');
    await act(async () => {
      fireEvent(screen.getByTestId(`stock-${peas?.id}`), 'longPress');
    });
    await press('selection-move');
    await press(`move-${placesOfHome(db, cabin)[0]?.id}`);
    expect(listInventory(db).every((item) => item.placeId !== 'home-1-freezer')).toBe(true);
  });
});

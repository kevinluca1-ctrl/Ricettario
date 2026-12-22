import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ShelfScreen from '../../app/pantry/shelf';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addInventoryItem, listInventory } from '@/db/repositories/pantry';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockRead = jest.fn();
const mockGuard = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (active: boolean) => mockGuard(active),
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'a@b.c', ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  readInventoryWithAi: (...args: unknown[]) => mockRead(...args),
}));
jest.mock('@/features/import/filePrep', () => ({
  scanToFile: async () => ({ kind: 'image', mediaType: 'image/jpeg', data: 'AAAA' }),
}));
jest.mock('@/lib/photoFiles', () => ({ deletePhotoFiles: jest.fn() }));
jest.mock('@/features/photos/usePhotoPicker', () => ({
  usePhotoPicker: (onStored: (photos: { path: string }[]) => void) => {
    return {
      fromCamera: async () => onStored([{ path: 'p.jpg' }]),
      fromGallery: async () => undefined,
      importing: 0,
      error: null,
      clearError: () => undefined,
    };
  },
}));

let db: AppDb;
beforeEach(async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  mockRead.mockReset();
  db = await createTestDb();
  runSeed(db);
});

const show = () =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <ShelfScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
const shoot = async () => {
  await act(async () => {
    fireEvent.press(screen.getByTestId('shelf-camera'));
  });
};

it('saves only confirmed foods and corrects an amount already noted instead of adding', async () => {
  addInventoryItem(db, {
    ingredientId: 'milk',
    name: 'Milk',
    quantity: 2,
    unit: 'l',
    location: 'fridge',
  });
  mockRead.mockResolvedValue({
    ok: true,
    data: {
      items: [
        { name: 'Milk', quantity: 1, unit: 'l', confidence: 'high' },
        { name: 'Butter', quantity: null, unit: null, confidence: 'medium' },
        { name: 'Tofu', quantity: null, unit: null, confidence: 'low' },
      ],
    },
  });
  await show();
  await shoot();
  expect(mockRead).toHaveBeenCalledWith(expect.objectContaining({ place: 'fridge' }));
  expect(listInventory(db)).toHaveLength(1);
  await act(async () => fireEvent.press(screen.getByTestId('shelf-include-seen-0')));
  expect(mockGuard).toHaveBeenLastCalledWith(true);
  await act(async () => fireEvent.press(screen.getByTestId('shelf-save')));
  // The question about unsaved lines is off before the screen closes.
  expect(mockGuard).toHaveBeenLastCalledWith(false);
  expect(
    listInventory(db)
      .map((item) => [item.name, item.quantity, item.location])
      .sort(),
  ).toEqual([
    ['Butter', null, 'fridge'],
    ['Milk', 1, 'fridge'],
  ]);
});

it('shows a message when no food is seen', async () => {
  mockRead.mockResolvedValue({ ok: false, error: 'ai_nothing_seen' });
  await show();
  await shoot();
  expect(screen.getByTestId('shelf-error')).toBeTruthy();
  expect(screen.getByTestId('shelf-camera')).toBeTruthy();
});

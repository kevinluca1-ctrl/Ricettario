import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ReceiptScreen from '../../app/pantry/receipt';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listInventory } from '@/db/repositories/pantry';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import type { Receipt } from '@/features/import/ai/receipt';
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
  readReceiptWithAi: (...args: unknown[]) => mockRead(...args),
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

const receipt: Receipt = {
  store: 'REWE Markt',
  date: '2026-12-20',
  currency: 'EUR',
  total: 8.27,
  lines: [
    {
      text: 'BARILLA SPAGHETTI 500G',
      name: 'Spaghetti',
      count: 1,
      packQuantity: 500,
      unit: 'g',
      lineTotal: 1.29,
      kind: 'food',
    },
    {
      text: 'TOILETTENPAPIER',
      name: 'Toilettenpapier',
      count: 1,
      packQuantity: null,
      unit: null,
      lineTotal: 2.99,
      kind: 'household',
    },
    {
      text: 'BOHRMASCHINE',
      name: 'Bohrmaschine',
      count: 1,
      packQuantity: null,
      unit: null,
      lineTotal: 3.99,
      kind: 'durable',
    },
  ],
};

async function open(db: AppDb) {
  mockRead.mockResolvedValue({ ok: true, data: receipt });
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PreferencesProvider>
            <ReceiptScreen />
          </PreferencesProvider>
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await act(async () => {
    fireEvent.press(screen.getByTestId('receipt-camera'));
  });
}

describe('receipt screen', () => {
  let db: AppDb;
  beforeEach(async () => {
    await AsyncStorage.clear();
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
    mockRead.mockReset();
  });

  it('shows the lines for checking, asks about household items once, and saves what is kept', async () => {
    await open(db);
    expect(await screen.findByTestId('receipt-review')).toBeTruthy();
    expect(screen.getByTestId('receipt-row-line-0')).toBeTruthy();
    expect(screen.getByTestId('household-prompt')).toBeTruthy();
    // The drill is left out, and one tap away.
    expect(screen.queryByTestId('receipt-row-line-2')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId('receipt-left-out'));
    });
    expect(screen.getByTestId('receipt-row-line-2')).toBeTruthy();
    expect(screen.getByText('The lines add up to the total.')).toBeTruthy();
  });

  it('track household: the household line comes along, the drill stays out', async () => {
    await open(db);
    await act(async () => {
      fireEvent.press(await screen.findByTestId('household-yes'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('receipt-save'));
    });
    const stock = listInventory(db);
    expect(stock.map((i) => [i.name, i.kind]).sort()).toEqual([
      ['Spaghetti', 'food'],
      ['Toilettenpapier', 'household'],
    ]);
    expect(screen.getByTestId('receipt-saved')).toBeTruthy();
  });

  it('not now with do not show again leaves household items out for good', async () => {
    await open(db);
    await act(async () => {
      fireEvent.press(await screen.findByTestId('household-remember'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('household-no'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('receipt-save'));
    });
    expect(listInventory(db).map((i) => i.name)).toEqual(['Spaghetti']);
  });

  it('asks before a read receipt is thrown away, not before or after', async () => {
    mockGuard.mockClear();
    await open(db);
    await screen.findByTestId('receipt-review');
    expect(mockGuard.mock.calls[0]).toEqual([false]);
    expect(mockGuard).toHaveBeenLastCalledWith(true);
  });

  it('a line can be corrected before saving: count, price and place', async () => {
    await open(db);
    const press = async (id: string) =>
      act(async () => {
        fireEvent.press(await screen.findByTestId(id));
      });
    const type = async (id: string, text: string) =>
      act(async () => {
        fireEvent.changeText(screen.getByTestId(id), text);
      });
    await press('household-no');
    await press('receipt-row-line-0');
    await type('receipt-line-count', '0');
    await press('receipt-line-apply');
    expect(screen.getByText(/greater than 0/)).toBeTruthy();
    await type('receipt-line-count', '2');
    await type('receipt-line-price', '2,58');
    await press('receipt-line-place-fridge');
    await press('receipt-line-apply');
    expect(screen.getByTestId('receipt-price-line-0').props.children).toBe('€2.58');
    // The corrected price no longer adds up to the printed total, and the screen says so.
    expect(screen.queryByText('The lines add up to the total.')).toBeNull();
    await press('receipt-save');
    expect(listInventory(db)[0]).toMatchObject({
      ingredientId: 'spaghetti',
      quantity: 1000,
      unit: 'g',
      location: 'fridge',
    });
  });

  it('shows the reason when the photo is no receipt', async () => {
    mockRead.mockResolvedValue({ ok: false, error: 'ai_not_a_receipt' });
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <PreferencesProvider>
              <ReceiptScreen />
            </PreferencesProvider>
          </StaticDatabaseProvider>
        </PaperProvider>
      </LanguageProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('receipt-camera'));
    });
    expect(await screen.findByText('That does not look like a receipt.')).toBeTruthy();
  });
});

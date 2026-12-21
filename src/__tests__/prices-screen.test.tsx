import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import PricesScreen from '../../app/pantry/prices';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listPriceRecords, listStores, recordPrice } from '@/db/repositories/prices';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));

async function open(db: AppDb) {
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PricesScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('prices screen', () => {
  let db: AppDb;
  beforeEach(async () => {
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
  });

  it('says so when nothing was noted yet', async () => {
    await open(db);
    expect(screen.getByTestId('prices-empty')).toBeTruthy();
  });

  it('lists a food with its history and deletes a wrong price', async () => {
    const id = recordPrice(db, {
      ingredientId: 'spaghetti',
      name: 'Spaghetti',
      storeId: null,
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
    });
    await open(db);
    await act(async () => {
      fireEvent.press(screen.getByTestId('prices-toggle-spaghetti'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId(`prices-delete-${id}`));
    });
    expect(listPriceRecords(db, 'spaghetti')).toEqual([]);
  });

  it('hides a store so it is no longer offered', async () => {
    await open(db);
    const first = listStores(db)[0]!;
    await act(async () => {
      fireEvent(screen.getByTestId(`prices-store-${first.id}`), 'valueChange', false);
    });
    expect(listStores(db).some((store) => store.id === first.id)).toBe(false);
  });
});

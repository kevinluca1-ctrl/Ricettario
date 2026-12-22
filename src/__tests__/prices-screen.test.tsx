import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import PricesScreen from '../../app/pantry/prices';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addStore, listPriceRecords, listStores, recordPrice } from '@/db/repositories/prices';
import { addInventoryItem, listInventory } from '@/db/repositories/pantry';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { TrashHost } from '@/features/trash/TrashHost';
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
          <TrashHost />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

const press = async (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });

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
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
    await press('trash-confirm');
    expect(listPriceRecords(db, 'spaghetti')).toEqual([]);
    await press('trash-undo');
    expect(listPriceRecords(db, 'spaghetti')).toHaveLength(1);
  });

  it('deletes a shop something was bought in, which used to fail', async () => {
    const id = addStore(db, 'Wochenmarkt');
    addInventoryItem(db, { name: 'Milch', storeId: id });
    await open(db);
    await act(async () => {
      fireEvent(screen.getByTestId(`prices-store-${id}`), 'longPress');
    });
    await press('selection-delete');
    await press('trash-confirm');
    expect(listStores(db).some((store) => store.id === id)).toBe(false);
    expect(listInventory(db)[0]?.storeId).toBeNull();
  });

  it('adds a shop of the user from the list, and refuses a name twice', async () => {
    await open(db);
    await press('store-add');
    expect(screen.queryByTestId('store-delete')).toBeNull();
    const [known] = listStores(db);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('store-name'), known!.name.toLowerCase());
    });
    await press('store-save');
    expect(screen.getByTestId('store-dialog')).toBeTruthy();
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('store-name'), 'Hofladen Weber');
    });
    await press('store-kind-market');
    await act(async () => {
      fireEvent(screen.getByTestId('store-favorite'), 'valueChange', true);
    });
    await press('store-save');
    expect(screen.queryByTestId('store-dialog')).toBeNull();
    expect(listStores(db).find((store) => store.name === 'Hofladen Weber')).toMatchObject({
      kind: 'market',
      isFavorite: true,
      isHidden: false,
      isSeeded: false,
    });
  });

  it('hides a store so it is no longer offered', async () => {
    await open(db);
    const first = listStores(db)[0]!;
    await act(async () => {
      fireEvent.press(screen.getByTestId(`prices-store-${first.id}`));
    });
    await act(async () => {
      fireEvent(screen.getByTestId('store-shown'), 'valueChange', false);
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('store-save'));
    });
    expect(listStores(db).some((store) => store.id === first.id)).toBe(false);
  });

  it('shows the trend and the cheapest shop when a food has prices from two shops', async () => {
    const [a, b] = listStores(db);
    [
      { storeId: a!.id, priceCents: 129, at: 1 },
      { storeId: b!.id, priceCents: 99, at: 2 },
    ].forEach(({ storeId, priceCents, at }) =>
      recordPrice(
        db,
        {
          ingredientId: 'spaghetti',
          name: 'Spaghetti',
          storeId,
          priceCents,
          packQuantity: 500,
          packUnit: 'g',
        },
        { now: () => at },
      ),
    );
    await open(db);
    await act(async () => {
      fireEvent.press(screen.getByTestId('prices-toggle-spaghetti'));
    });
    expect(screen.getByTestId('prices-trend-spaghetti')).toBeTruthy();
    expect(screen.getByTestId('prices-shops-spaghetti').props.children).toMatch(
      new RegExp(`${b!.name}.*1.98.*${a!.name}.*2.58`),
    );
  });
});

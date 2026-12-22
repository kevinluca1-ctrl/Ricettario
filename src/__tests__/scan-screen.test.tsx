import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ScanScreen from '../../app/pantry/scan';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { findBarcodeProduct } from '@/db/repositories/barcodes';
import { addToShopping, listInventory, listShopping } from '@/db/repositories/pantry';
import { listPriceRecords } from '@/db/repositories/prices';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));
const mockParams: { mode?: string } = { mode: 'stock' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

const BARILLA = '8076809513722';
const answer = (body: unknown, status = 200) =>
  jest.fn().mockResolvedValue({ status, json: async () => body });

async function open(db: AppDb) {
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PreferencesProvider>
            <ScanScreen />
          </PreferencesProvider>
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}
const press = async (id: string) => {
  await waitFor(() => expect(screen.getByTestId(id)).toBeTruthy());
  await act(async () => {
    fireEvent.press(screen.getByTestId(id));
  });
};
const type = async (id: string, text: string) => {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(id), text);
  });
};
const scanCode = async (code: string) => {
  await type('scan-manual', code);
  await press('scan-manual-go');
  await waitFor(() => expect(screen.getByTestId('scan-save')).toBeTruthy());
};

describe('barcode scanning', () => {
  let db: AppDb;
  const realFetch = global.fetch;
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockParams.mode = 'stock';
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('puts a scanned pack in the pantry with food, pack, price and store, and remembers the code', async () => {
    global.fetch = answer({
      status: 1,
      product: {
        product_name: 'Spaghetti n.5',
        brands: 'Barilla',
        quantity: '500 g',
        categories_tags: ['en:pasta'],
      },
    }) as unknown as typeof fetch;
    await open(db);
    await scanCode(BARILLA);
    expect(screen.getByTestId('scan-name').props.value).toBe('Spaghetti n.5');
    expect(screen.getByTestId('scan-quantity').props.value).toBe('500');
    expect(screen.getByTestId('scan-food').props.value).toBe('Spaghetti');
    expect(screen.getByTestId('scan-code').props.children.join('')).toContain('Italy');
    await type('scan-price', '1,29');
    expect(screen.getByTestId('scan-unit-price').props.children).toContain('2.58');
    await press('scan-expires-keeps-30');
    await press('scan-save');
    expect(listInventory(db)[0]).toMatchObject({
      name: 'Spaghetti n.5',
      ingredientId: 'spaghetti',
      quantity: 500,
      unit: 'g',
      priceCents: 129,
      barcode: BARILLA,
      location: 'pantry',
    });
    expect(listInventory(db)[0]?.expiresOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(listPriceRecords(db, 'spaghetti')[0]).toMatchObject({
      priceCents: 129,
      packQuantity: 500,
    });
    expect(findBarcodeProduct(db, BARILLA)).toMatchObject({ ingredientId: 'spaghetti' });
    // Ready for the next pack.
    expect(screen.queryByTestId('scan-save')).toBeNull();
  });

  it('ticks off the matching line of the shopping list with what was scanned', async () => {
    mockParams.mode = 'shopping';
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 250, unit: 'g' }]);
    global.fetch = answer({
      status: 1,
      product: { product_name: 'Spaghetti n.5', quantity: '500 g', categories_tags: ['en:pasta'] },
    }) as unknown as typeof fetch;
    await open(db);
    await scanCode(BARILLA);
    await type('scan-price', '1,29');
    await press('scan-save');
    expect(listShopping(db)[0]).toMatchObject({
      checked: true,
      boughtQuantity: 500,
      boughtUnit: 'g',
      priceCents: 129,
      barcode: BARILLA,
    });
  });

  it('asks once for a code nobody knows and answers it from the phone afterwards', async () => {
    const fetcher = answer({ status: 0 });
    global.fetch = fetcher as unknown as typeof fetch;
    await open(db);
    await scanCode('4006381333931');
    expect(screen.getByTestId('scan-name').props.value).toBe('');
    await type('scan-name', 'Fancy tea');
    await type('scan-quantity', '20');
    await press('scan-save');
    expect(listInventory(db)[0]).toMatchObject({ name: 'Fancy tea', quantity: 20, unit: 'pc' });
    fetcher.mockClear();
    await scanCode('4006381333931');
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getByTestId('scan-name').props.value).toBe('Fancy tea');
  });

  it('works offline: the code is shown and the name is typed', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    await open(db);
    await scanCode(BARILLA);
    expect(screen.getByTestId('scan-offline')).toBeTruthy();
  });

  it('scans UPC-A codes from North America as the same 13 digit key', async () => {
    global.fetch = answer({
      status: 1,
      product: { product_name: 'Tissues' },
    }) as unknown as typeof fetch;
    await open(db);
    await scanCode('036000291452');
    await press('scan-save');
    expect(listInventory(db)[0]?.barcode).toBe('0036000291452');
  });

  it('refuses a number that is no barcode', async () => {
    await open(db);
    await type('scan-manual', '4006381333932');
    await press('scan-manual-go');
    expect(screen.getByText(/not a valid barcode/)).toBeTruthy();
    expect(screen.queryByTestId('scan-save')).toBeNull();
  });

  it('lets the user choose the region, with Germany preselected', async () => {
    await open(db);
    expect(screen.getByText(/Region: Germany/)).toBeTruthy();
    await press('scan-region');
    await press('scan-region-eu');
    expect(screen.getByText(/Region: European Union/)).toBeTruthy();
  });
});

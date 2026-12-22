import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import type { ReactNode } from 'react';

import PantryScreen from '../../app/(tabs)/pantry';
import RecipePantryScreen from '../../app/recipe/[id]/pantry';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listPriceRecords, listStores, recordPrice } from '@/db/repositories/prices';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import {
  addHouseholdToShopping,
  addInventoryItem,
  addToShopping,
  listInventory,
  listShopping,
} from '@/db/repositories/pantry';
import { createRecipe } from '@/db/repositories/recipes';
import { listOwnFoods } from '@/db/repositories/ownFoods';
import { foodResolver } from '@/db/repositories/spellings';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn(),
}));
const mockParams: { id: string; servings?: string } = { id: '' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Tabs: { Screen: () => null },
  Stack: { Screen: () => null },
}));

async function wrap(db: AppDb, ui: ReactNode) {
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PreferencesProvider>{ui}</PreferencesProvider>
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('pantry screens', () => {
  let db: AppDb;
  beforeEach(async () => {
    await AsyncStorage.clear();
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
  });

  it('adds an item at home, matched to a known food, and lists it under its place', async () => {
    await wrap(db, <PantryScreen />);
    expect(screen.getByTestId('stock-empty')).toBeTruthy();
    await press('stock-add-menu');
    await press('stock-add');
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-name'), 'Spaghetti');
    });
    await act(async () => {
      fireEvent.press(await screen.findByTestId('pantry-suggestion-spaghetti'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-quantity'), '500');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pantry-unit'));
    });
    await act(async () => {
      fireEvent.press(await screen.findByTestId('pantry-unit-g'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pantry-save'));
    });
    expect(listInventory(db)).toEqual([
      expect.objectContaining({
        ingredientId: 'spaghetti',
        quantity: 500,
        unit: 'g',
        location: 'pantry',
      }),
    ]);
    expect(screen.getByTestId('stock-section-pantry')).toBeTruthy();
  });

  it('notes the shop of something typed in, also a new one, and shows it when editing', async () => {
    await wrap(db, <PantryScreen />);
    await press('stock-add-menu');
    await press('stock-add');
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-name'), 'Honey');
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-store-text'), 'Hofladen Weber');
    });
    await press('pantry-save');
    const shop = listStores(db).find((store) => store.name === 'Hofladen Weber');
    const [item] = listInventory(db);
    expect(shop).toBeTruthy();
    expect(item?.storeId).toBe(shop!.id);

    await press(`stock-${item!.id}`);
    expect(screen.getByTestId('pantry-store-text').props.value).toBe('Hofladen Weber');
    await press(`pantry-store-chip-${shop!.id}`);
    await press('pantry-save');
    expect(listInventory(db)[0]?.storeId).toBeNull();
  });

  it('takes a date as it stands on the pack, and refuses what is none', async () => {
    await wrap(db, <PantryScreen />);
    await press('stock-add-menu');
    await press('stock-add');
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-name'), 'Milk');
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-expires'), '31.02.2027');
    });
    await press('pantry-save');
    expect(listInventory(db)).toEqual([]);
    expect(screen.getByTestId('pantry-expires-error')).toBeTruthy();

    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-expires'), '03.2027');
    });
    expect(screen.queryByTestId('pantry-expires-error')).toBeNull();
    expect(screen.getByTestId('pantry-expires-day').props.children).toContain('31 Mar 2027');
    await press('pantry-save');
    expect(listInventory(db)[0]?.expiresOn).toBe('2027-03-31');

    // Opened again it shows the day, not how it is stored.
    await press(`stock-${listInventory(db)[0]!.id}`);
    expect(screen.getByTestId('pantry-expires').props.value).toBe('31/03/2027');
  });

  it('puts what expires soon on top', async () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 2);
    const iso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
    addInventoryItem(db, {
      name: 'Yoghurt',
      quantity: 1,
      unit: 'pack',
      location: 'fridge',
      expiresOn: iso,
    });
    addInventoryItem(db, { name: 'Rice', quantity: 1, unit: 'kg' });
    await wrap(db, <PantryScreen />);
    expect(screen.getByTestId('stock-soon')).toBeTruthy();
    expect(screen.getByText('Expires in 2 days', { exact: false })).toBeTruthy();
    // Listed once: under "Use soon", not again under its place.
    expect(screen.queryByTestId('stock-section-fridge')).toBeNull();
    expect(screen.getByTestId('stock-section-pantry')).toBeTruthy();
  });

  it('checks off a shopping item and moves it to the pantry', async () => {
    addToShopping(db, [{ ingredientId: null, name: 'Milk', quantity: 1, unit: 'l' }]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    const row = listShopping(db)[0]!;
    await act(async () => {
      fireEvent.press(screen.getByTestId(`shopping-check-${row.id}`));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('shopping-move'));
    });
    expect(listShopping(db)).toEqual([]);
    expect(listInventory(db)).toEqual([expect.objectContaining({ name: 'Milk' })]);
  });

  it('checks a recipe against the pantry, shops for the rest, and cooked-it undoes cleanly', async () => {
    const id = createRecipe(db, {
      title: 'Bread',
      servingsBase: 2,
      ingredients: [{ rawText: 'Flour', ingredientId: 'flour_00', quantity: 500, unit: 'g' }],
    });
    addInventoryItem(db, { name: 'Flour', ingredientId: 'flour_00', quantity: 0.3, unit: 'kg' });
    mockParams.id = id;
    mockParams.servings = undefined;
    await wrap(db, <RecipePantryScreen />);
    expect(screen.getByTestId('pantry-summary').props.children).toContain('1 item');
    await act(async () => {
      fireEvent.press(screen.getByTestId('pantry-add-missing'));
    });
    expect(listShopping(db)).toEqual([expect.objectContaining({ quantity: 200, unit: 'g' })]);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pantry-cooked'));
    });
    expect(listInventory(db)).toEqual([]);
    await act(async () => {
      fireEvent.press(screen.getByText('Undo'));
    });
    expect(listInventory(db)).toEqual([expect.objectContaining({ quantity: 0.3, unit: 'kg' })]);
  });

  it('scales the check to the servings wanted', async () => {
    const id = createRecipe(db, {
      title: 'Bread',
      servingsBase: 2,
      ingredients: [{ rawText: 'Flour', ingredientId: 'flour_00', quantity: 200, unit: 'g' }],
    });
    addInventoryItem(db, { name: 'Flour', ingredientId: 'flour_00', quantity: 300, unit: 'g' });
    mockParams.id = id;
    mockParams.servings = '4';
    await wrap(db, <RecipePantryScreen />);
    expect(screen.getByText(/100 g still missing/)).toBeTruthy();
  });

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
  const openShopping = async () => {
    await wrap(db, <PantryScreen />);
    await press('segment-shopping');
  };

  it('saves what was bought: 1.29 for 500 g, a typed store, and it all lands in the pantry', async () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 250, unit: 'g' }]);
    await openShopping();
    await press(`shopping-check-${listShopping(db)[0]!.id}`);
    // The tick is saved at once; the sheet asks for pack and price.
    expect(listShopping(db)[0]?.checked).toBe(true);
    await type('bought-quantity', '500');
    await type('bought-price', '1,29');
    expect(screen.getByTestId('bought-unit-price').props.children).toContain('2.58');
    await type('bought-store-text', 'Wochenmarkt Heidelberg');
    await press('bought-save');
    expect(listShopping(db)[0]).toMatchObject({
      checked: true,
      boughtQuantity: 500,
      boughtUnit: 'g',
      priceCents: 129,
    });
    expect(listPriceRecords(db, 'spaghetti')[0]).toMatchObject({
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
    });
    expect(listStores(db).some((s) => s.name === 'Wochenmarkt Heidelberg')).toBe(true);
    // The list shows what was noted, and the total.
    expect(screen.getByTestId(`shopping-bought-${listShopping(db)[0]!.id}`)).toBeTruthy();
    expect(screen.getByTestId('shopping-spent')).toBeTruthy();
    await press('shopping-move');
    expect(listInventory(db)[0]).toMatchObject({
      name: 'Spaghetti',
      quantity: 500,
      unit: 'g',
      priceCents: 129,
    });
    expect(listShopping(db)).toEqual([]);
  });

  it('a wrong price is shown next to the field and nothing is lost silently', async () => {
    addToShopping(db, [{ ingredientId: null, name: 'Milk', quantity: 1, unit: 'l' }]);
    await openShopping();
    await press(`shopping-${listShopping(db)[0]!.id}`);
    await type('bought-price', 'abc');
    await press('bought-save');
    expect(screen.getByTestId('bought-unit-price')).toBeTruthy();
    expect(screen.getByText(/Enter the price as a number/)).toBeTruthy();
    expect(listShopping(db)[0]?.priceCents).toBeNull();
    await type('bought-price', '1,09');
    await press('bought-save');
    expect(listShopping(db)[0]).toMatchObject({
      checked: true,
      priceCents: 109,
      boughtQuantity: 1,
      boughtUnit: 'l',
    });
  });

  it('a price alone is saved without a pack, and skipping never blocks the tick', async () => {
    addToShopping(db, [{ ingredientId: null, name: 'Bread', quantity: null, unit: null }]);
    await openShopping();
    await press(`shopping-check-${listShopping(db)[0]!.id}`);
    await type('bought-price', '2,49');
    await press('bought-save');
    expect(listShopping(db)[0]).toMatchObject({ checked: true, priceCents: 249 });
    await press(`shopping-check-${listShopping(db)[0]!.id}`);
    expect(listShopping(db)[0]).toMatchObject({ checked: false, priceCents: null });
    await press(`shopping-check-${listShopping(db)[0]!.id}`);
    await press('bought-cancel');
    expect(listShopping(db)[0]?.checked).toBe(true);
    expect(screen.queryByTestId('bought-price')).toBeNull();
  });

  it('shows the cost of a recipe from the prices, and what has none yet', async () => {
    const id = createRecipe(db, {
      title: 'Pasta',
      servingsBase: 2,
      ingredients: [
        { rawText: 'Spaghetti', ingredientId: 'spaghetti', quantity: 250, unit: 'g' },
        { rawText: 'Salt', ingredientId: 'salt', quantity: 5, unit: 'g' },
      ],
    });
    recordPrice(db, {
      ingredientId: 'spaghetti',
      name: 'Spaghetti',
      storeId: null,
      priceCents: 129,
      packQuantity: 500,
      packUnit: 'g',
    });
    mockParams.id = id;
    mockParams.servings = undefined;
    await wrap(db, <RecipePantryScreen />);
    expect(screen.getByTestId('cost-total').props.children.join('')).toContain('€0.65');
    expect(screen.getByTestId('cost-missing')).toBeTruthy();
  });

  it('groups the shopping list by aisle and keeps checked items at the bottom', async () => {
    addToShopping(db, [
      { ingredientId: 'milk', name: 'Milk', quantity: 1, unit: 'l' },
      { ingredientId: 'tomato', name: 'Tomatoes', quantity: 500, unit: 'g' },
    ]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    expect(screen.getByTestId('shopping-aisle-produce')).toBeTruthy();
    expect(screen.getByTestId('shopping-aisle-dairy')).toBeTruthy();
    expect(screen.queryByTestId('shopping-aisle-done')).toBeNull();
  });

  it('keeps the price typed for an item at home', async () => {
    await wrap(db, <PantryScreen />);
    await press('stock-add-menu');
    await press('stock-add');
    await type('pantry-name', 'Olive oil');
    await type('pantry-quantity', '750');
    await type('pantry-price', '7,99');
    await press('pantry-save');
    expect(listInventory(db)[0]).toMatchObject({
      name: 'Olive oil',
      quantity: 750,
      priceCents: 799,
    });
    await press(`stock-${listInventory(db)[0]!.id}`);
    expect(screen.getByTestId('pantry-price').props.value).toBe('7.99');
  });

  it('searches and filters what is at home', async () => {
    addInventoryItem(db, { name: 'Milk', quantity: 1, unit: 'l', location: 'fridge' });
    addInventoryItem(db, { name: 'Rice', quantity: 500, unit: 'g', location: 'pantry' });
    await wrap(db, <PantryScreen />);
    await type('stock-search', 'ric');
    expect(screen.queryByText('Milk')).toBeNull();
    expect(screen.getByText('Rice')).toBeTruthy();
    await type('stock-search', 'zzz');
    expect(screen.getByTestId('stock-no-match')).toBeTruthy();
    await type('stock-search', '');
    await press('stock-place-fridge');
    expect(screen.getByText('Milk')).toBeTruthy();
    expect(screen.queryByText('Rice')).toBeNull();
  });

  it('suggests known foods while typing in the shopping field and links the one tapped', async () => {
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('shopping-add'), 'spagh');
    });
    await act(async () => {
      fireEvent.press(await screen.findByTestId('shopping-suggest-spaghetti'));
    });
    expect(listShopping(db)).toEqual([
      expect.objectContaining({ ingredientId: 'spaghetti', kind: 'food' }),
    ]);
    expect(screen.getByTestId('shopping-add').props.value).toBe('');
    expect(screen.queryByTestId('shopping-suggestions')).toBeNull();
  });

  it('still adds free text as typed, also from the suggestion list', async () => {
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('shopping-add'), 'Zzyzx sauce');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('shopping-add-button'));
    });
    expect(listShopping(db)).toEqual([
      expect.objectContaining({ name: 'Zzyzx sauce', ingredientId: null }),
    ]);
  });

  it('keeps household items out of sight until they are tracked, then in their own folding section', async () => {
    addHouseholdToShopping(db, 'Toilet paper');
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 500, unit: 'g' }]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    expect(screen.queryByTestId('shopping-household')).toBeNull();
    expect(screen.queryByText('Toilet paper')).toBeNull();
    expect(screen.getByText('Spaghetti')).toBeTruthy();
  });

  it('shows tracked household items apart from the food and folds the section away', async () => {
    await AsyncStorage.setItem('settings.householdItems', 'on');
    addHouseholdToShopping(db, 'Toilet paper');
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 500, unit: 'g' }]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    expect(await screen.findByText('Toilet paper')).toBeTruthy();
    expect(screen.getByTestId('shopping-household')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('shopping-household-toggle'));
    });
    expect(screen.queryByText('Toilet paper')).toBeNull();
    expect(screen.getByText('Spaghetti')).toBeTruthy();
    await AsyncStorage.clear();
  });

  it('lists tracked household items at home too, and counts them only while tracked', async () => {
    addInventoryItem(db, { name: 'Dish soap', kind: 'household', quantity: 1, unit: 'pc' });
    addInventoryItem(db, { name: 'Rice', quantity: 500, unit: 'g' });
    await wrap(db, <PantryScreen />);
    expect(screen.queryByText('Dish soap')).toBeNull();
    expect(screen.getByText('At home (1)')).toBeTruthy();
    await screen.unmount();
    await AsyncStorage.setItem('settings.householdItems', 'on');
    await wrap(db, <PantryScreen />);
    expect(await screen.findByText('Dish soap')).toBeTruthy();
    expect(screen.getByTestId('stock-household')).toBeTruthy();
    expect(screen.getByText('At home (2)')).toBeTruthy();
  });

  it('keeps an unknown food at home as an own ingredient, but not a household item', async () => {
    const id = addInventoryItem(db, { name: 'Zzyzx', quantity: 1, unit: 'pc' });
    const soap = addInventoryItem(db, { name: 'Qwxsoap', kind: 'household' });
    await wrap(db, <PantryScreen />);
    await press(`stock-${id}`);
    await press('pantry-save');
    expect(listOwnFoods(db)).toMatchObject([{ names: { en: 'Zzyzx' }, isSeeded: false }]);
    const rows = listInventory(db);
    expect(rows.find((row) => row.id === id)?.ingredientId).toBe(listOwnFoods(db)[0]?.id);
    expect(rows.find((row) => row.id === soap)?.ingredientId).toBeNull();
  });

  it('links a typed name to the food it means, and learns a name the user links', async () => {
    await wrap(db, <PantryScreen />);
    await press('segment-shopping');
    await type('shopping-add', 'Eggs');
    await press('shopping-add-button');
    expect(listShopping(db)[0]).toMatchObject({ name: 'Eggs', ingredientId: 'egg' });

    const id = addInventoryItem(db, { name: 'Zzyzx', quantity: 1, unit: 'pc' });
    await press('segment-stock');
    await press(`stock-${id}`);
    await type('pantry-name', 'Spaghetti');
    await press('pantry-suggestion-spaghetti');
    await press('pantry-save');
    expect(foodResolver(db)('zzyzx')).toBe('spaghetti');
  });
});

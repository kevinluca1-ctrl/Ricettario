import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import type { ReactNode } from 'react';

import PantryScreen from '../../app/(tabs)/pantry';
import RecipePantryScreen from '../../app/recipe/[id]/pantry';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listPriceRecords, listStores, recordPrice } from '@/db/repositories/prices';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import {
  addInventoryItem,
  addToShopping,
  listInventory,
  listShopping,
} from '@/db/repositories/pantry';
import { createRecipe } from '@/db/repositories/recipes';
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
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
  });

  it('adds an item at home, matched to a known food, and lists it under its place', async () => {
    await wrap(db, <PantryScreen />);
    expect(screen.getByTestId('stock-empty')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('stock-add'));
    });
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

  it('refuses a date that is not yyyy-mm-dd', async () => {
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('stock-add'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-name'), 'Milk');
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('pantry-expires'), '31.03.2027');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pantry-save'));
    });
    expect(listInventory(db)).toEqual([]);
    expect(screen.getByText(/Use the form yyyy-mm-dd/)).toBeTruthy();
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

  it('notes a price when checking off: 1.29 for 500 g gives 2.58 per kg, and a typed store is kept', async () => {
    addToShopping(db, [{ ingredientId: 'spaghetti', name: 'Spaghetti', quantity: 500, unit: 'g' }]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId(`shopping-check-${listShopping(db)[0]!.id}`));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('price-amount'), '1,29');
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('price-store'), 'Wochenmarkt Heidelberg');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('price-store-new'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('price-save'));
    });
    const record = listPriceRecords(db, 'spaghetti')[0]!;
    expect(record).toMatchObject({ priceCents: 129, packQuantity: 500, packUnit: 'g' });
    expect(listStores(db).some((s) => s.name === 'Wochenmarkt Heidelberg')).toBe(true);
    expect(listShopping(db)[0]?.checked).toBe(true);
    expect(listShopping(db)[0]).toMatchObject({ quantity: 500, unit: 'g' });
  });

  it('skipping the price never blocks checking off', async () => {
    addToShopping(db, [{ ingredientId: null, name: 'Milk', quantity: 1, unit: 'l' }]);
    await wrap(db, <PantryScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('segment-shopping'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId(`shopping-check-${listShopping(db)[0]!.id}`));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('price-skip'));
    });
    expect(listShopping(db)[0]?.checked).toBe(true);
    expect(screen.queryByTestId('price-amount')).toBeNull();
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
    expect(screen.getByTestId('cost-total').props.children.join('')).toContain('0.65 EUR');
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
});

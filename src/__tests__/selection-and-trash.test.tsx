import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { BackHandler, Share } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import RecipeListScreen from '../../app/(tabs)/index';
import PantryScreen from '../../app/(tabs)/pantry';
import TrashScreen from '../../app/trash';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addInventoryItem, listInventory, listShopping } from '@/db/repositories/pantry';
import { createRecipe, listRecipes } from '@/db/repositories/recipes';
import { listTrash, moveToTrash } from '@/db/repositories/trash';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { TrashHost } from '@/features/trash/TrashHost';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  Tabs: { Screen: () => null },
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn(),
}));

const press = async (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
const hold = async (testID: string) =>
  act(async () => {
    fireEvent(screen.getByTestId(testID), 'longPress');
  });

describe('selecting several things', () => {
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
    mockPush.mockClear();
    await AsyncStorage.clear();
    await initI18n('en');
    db = await createTestDb();
    runSeed(db);
  });

  it('recipes: hold, tap more, delete after a question, undo', async () => {
    const a = createRecipe(db, { title: 'Carbonara' });
    const b = createRecipe(db, { title: 'Stollen' });
    createRecipe(db, { title: 'Pesto' });
    await show(<RecipeListScreen />);
    await hold(`recipe-${a}`);
    await press(`recipe-${b}`);
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText('2 selected')).toBeTruthy();
    expect(screen.queryByTestId('add-menu')).toBeNull();

    await press('selection-delete');
    expect(screen.getByText('Delete 2 items?')).toBeTruthy();
    expect(listRecipes(db)).toHaveLength(3);
    await press('trash-confirm');
    expect(listRecipes(db).map((recipe) => recipe.title)).toEqual(['Pesto']);
    expect(screen.queryByTestId('selection-bar')).toBeNull();
    await press('trash-undo');
    expect(listRecipes(db)).toHaveLength(3);
    expect(listTrash(db)).toEqual([]);
  });

  it('recipes: favourites, the missing ingredients, and one shared text', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const line = (quantity: number) => ({
      rawText: 'Spaghetti',
      ingredientId: 'spaghetti',
      quantity,
      unit: 'g' as const,
    });
    createRecipe(db, { title: 'Carbonara', ingredients: [line(400)] });
    createRecipe(db, { title: 'Aglio e olio', ingredients: [line(300)] });
    addInventoryItem(db, {
      name: 'Spaghetti',
      ingredientId: 'spaghetti',
      quantity: 500,
      unit: 'g',
    });
    await show(<RecipeListScreen />);
    const [first] = listRecipes(db);
    await hold(`recipe-${first?.id}`);
    await press('selection-all');
    await press('selection-list');
    expect(listShopping(db).map((row) => [row.name, row.quantity])).toEqual([['Spaghetti', 200]]);

    await hold(`recipe-${first?.id}`);
    await press('selection-all');
    await press('selection-favorite');
    expect(listRecipes(db).every((recipe) => recipe.isFavorite)).toBe(true);

    await hold(`recipe-${first?.id}`);
    await press('selection-all');
    await press('selection-share');
    await press('collection-share');
    const { message } = share.mock.calls[0]?.[0] as { message: string };
    expect(message).toContain('Carbonara');
    expect(message).toContain('Aglio e olio');
    expect(message.match(/Made with Ricettario/g)).toHaveLength(1);
  });

  it('Back ends the selection instead of leaving the screen', async () => {
    const listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    const spy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_name, listener) => {
        listeners.push(listener);
        return { remove: () => undefined };
      });
    const id = createRecipe(db, { title: 'Carbonara' });
    await show(<RecipeListScreen />);
    await hold(`recipe-${id}`);
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = listeners.at(-1)?.({} as Parameters<(typeof listeners)[number]>[0]);
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId('selection-bar')).toBeNull();
    spy.mockRestore();
  });

  it('pantry: moves and deletes several items', async () => {
    const milk = addInventoryItem(db, { name: 'Milk', location: 'pantry' });
    const peas = addInventoryItem(db, { name: 'Peas', location: 'pantry' });
    await show(<PantryScreen />);
    await hold(`stock-${milk}`);
    await press('selection-move');
    await press('move-fridge');
    expect(listInventory(db).find((item) => item.id === milk)?.location).toBe('fridge');
    await hold(`stock-${peas}`);
    await press(`stock-${milk}`);
    await press('selection-delete');
    await press('trash-confirm');
    expect(listInventory(db)).toEqual([]);
  });

  it('the bin restores one thing, and deletes for good only after a question', async () => {
    const ids = ['Milk', 'Peas'].map((name) => addInventoryItem(db, { name }));
    moveToTrash(db, 'stock', ids);
    await show(<TrashScreen />);
    await press('trash-restore-0');
    expect(listInventory(db)).toHaveLength(1);
    await press('trash-empty-all');
    expect(listTrash(db)).toHaveLength(1);
    await press('trash-purge-confirm');
    expect(listTrash(db)).toEqual([]);
    expect(screen.getByTestId('trash-empty')).toBeTruthy();
  });
});

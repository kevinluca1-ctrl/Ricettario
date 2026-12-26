import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import RecipeListScreen from '../../app/(tabs)/index';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { createVariant } from '@/db/repositories/variants';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Tabs: {
    Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) =>
      options?.headerRight ? options.headerRight() : null,
  },
}));
jest.mock('expo-image', () => ({ Image: () => null }));

async function open() {
  const db = await createTestDb();
  runSeed(db);
  const lasagne = createRecipe(db, {
    title: 'Lasagne',
    cuisine: 'cuisine.italian',
    course: 'course.main_course',
    cookMin: 45,
  });
  const variant = createVariant(db, lasagne, {
    variantType: 'dietary',
    title: 'Lasagne (vegan)',
    variantSummary: null,
  });
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>
            <RecipeListScreen />
          </StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await act(async () => {});
  return { lasagne, variant };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('the recipes as a list', () => {
  it('is one tap away, says what it switches to, and is remembered', async () => {
    const { lasagne } = await open();
    expect(screen.queryByTestId('recipe-row')).toBeNull();
    await fireEvent.press(screen.getByText('As a list'));
    expect(screen.getByTestId('recipe-row')).toBeTruthy();
    expect(screen.getByText('45 min · Italian · Main course')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`recipe-${lasagne}`));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recipe/[id]', params: { id: lasagne } });
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(SETTING_KEYS.recipeView)).toBe('list'),
    );
    await fireEvent.press(screen.getByText('Large photos'));
    expect(screen.queryByTestId('recipe-row')).toBeNull();
  });

  it('comes back as a list the next time', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.recipeView, 'list');
    await open();
    expect(await screen.findByTestId('recipe-row')).toBeTruthy();
  });

  it('opens the variants and lets several recipes be chosen, like the photos do', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.recipeView, 'list');
    const { lasagne, variant } = await open();
    await screen.findByTestId('recipe-row');
    await fireEvent.press(screen.getByLabelText('Lasagne, 1 variant'));
    expect(screen.getByText('Lasagne (vegan)')).toBeTruthy();
    expect(screen.queryByTestId(`recipe-${variant}`)).toBeNull();
    await fireEvent(screen.getByTestId(`recipe-${lasagne}`), 'longPress');
    expect(screen.getByTestId(`recipe-${lasagne}`).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });
});

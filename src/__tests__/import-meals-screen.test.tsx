import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockEmail: string | null = null;
const mockSearch = jest.fn();

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/mealDbClient', () => ({
  searchMeals: (...args: unknown[]) => mockSearch(...args),
}));
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

const MEAL = {
  idMeal: '52000',
  strMeal: 'Sample Carbonara',
  strCategory: 'Pasta',
  strArea: 'Italian',
  strInstructions: 'Boil the spaghetti for 10 minutes.\nMix with the eggs.',
  strMealThumb: 'https://www.themealdb.com/images/media/meals/sample.jpg',
  strIngredient1: 'Spaghetti',
  strMeasure1: '400g',
  strIngredient2: 'Eggs',
  strMeasure2: '3',
};

async function open(db: AppDb) {
  await initI18n('en');
  return render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <ImportRecipeScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

async function search(text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId('import-meal-query'), text));
  await press('import-meal-search');
}

describe('start from a known recipe (TheMealDB)', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockReplace.mockReset();
    mockSearch.mockReset();
    mockEmail = 'me@example.com';
    mockSearch.mockResolvedValue({ ok: true, meals: [MEAL] });
  });

  it('lists the results, reviews the picked meal as a draft and saves it only on Save', async () => {
    await open(db);
    await search('carbonara');
    expect(mockSearch).toHaveBeenCalledWith('carbonara');
    await waitFor(() => expect(screen.getByTestId('import-meal-52000')).toBeTruthy());
    expect(screen.getByText('Sample Carbonara')).toBeTruthy();
    await press('import-meal-52000');
    await waitFor(() => expect(screen.getByTestId('import-continue')).toBeTruthy());
    await press('import-continue');
    expect(screen.getByTestId('import-source')).toBeTruthy();
    expect(listRecipes(db)).toHaveLength(0);
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const saved = listRecipes(db)[0];
    const detail = getRecipe(db, saved?.id ?? '');
    expect(detail?.recipe.title).toBe('Sample Carbonara');
    expect(detail?.recipe.languageOriginal).toBe('en');
    expect(detail?.recipe.sourceAttribution).toBe(
      'TheMealDB: https://www.themealdb.com/meal/52000',
    );
  });

  it('says when nothing was found and shows reader errors', async () => {
    mockSearch.mockResolvedValueOnce({ ok: true, meals: [] });
    await open(db);
    await search('zzzz');
    await waitFor(() => expect(screen.getByTestId('import-meal-empty')).toBeTruthy());
    mockSearch.mockResolvedValueOnce({ ok: false, error: 'ai_offline' });
    await search('pie');
    await waitFor(() => expect(screen.getByTestId('import-meal-error')).toBeTruthy());
  });

  it('needs an account to search', async () => {
    mockEmail = null;
    await open(db);
    expect(screen.getByTestId('import-meals-sign-in-hint')).toBeTruthy();
    expect(screen.queryByTestId('import-meal-search')).toBeNull();
  });
});

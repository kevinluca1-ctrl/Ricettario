// What is written into a recipe is written in the recipe's language, not in the app's
// (GitHub issues 10 and 11): an Italian recipe edited in an English app stays Italian.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import DietVariantScreen from '../../app/recipe/[id]/diet';
import EditRecipeScreen from '../../app/recipe/[id]/edit';
import RecipeDetailScreen from '../../app/recipe/[id]/index';
import OptimizeScreen from '../../app/recipe/[id]/optimize';
import TranslateScreen from '../../app/recipe/[id]/translate';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { saveTranslation } from '@/db/repositories/translations';
import { ingredients } from '@/db/schema/tables';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockAi = {
  enrich: jest.fn(),
  learn: jest.fn(),
  suggest: jest.fn(),
  propose: jest.fn(),
  optimize: jest.fn(),
};
jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
  Stack: {
    Screen: ({ options }: { options?: { headerRight?: () => unknown } }) =>
      options?.headerRight?.() ?? null,
  },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'me@example.com', ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  enrichWithAi: (...args: unknown[]) => mockAi.enrich(...args),
  writeLearnCardWithAi: (...args: unknown[]) => mockAi.learn(...args),
  suggestIngredientsWithAi: (...args: unknown[]) => mockAi.suggest(...args),
  proposeVariantWithAi: (...args: unknown[]) => mockAi.propose(...args),
  optimizeWithAi: (...args: unknown[]) => mockAi.optimize(...args),
  translateWithAi: jest.fn(async () => ({ ok: false, error: 'ai_offline' })),
}));

let db: AppDb;
let id: string;
const metrics = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function show(node: React.JSX.Element) {
  await initI18n('en');
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PreferencesProvider>
          <PaperProvider theme={lightTheme}>
            <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
          </PaperProvider>
        </PreferencesProvider>
      </LanguageProvider>
    </SafeAreaProvider>,
  );
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  // A food of the user whose Italian name contains the words of the recipe line.
  db.insert(ingredients)
    .values({
      id: 'own.tea',
      category: 'beverage',
      names: { en: 'Anise seed fennel tea', it: 'Tisana ai semi di anice e finocchio' },
    })
    .run();
  id = createRecipe(
    db,
    {
      title: 'Cantucci',
      ingredients: [
        { rawText: 'Mandorle', quantity: 200, unit: 'g' },
        { rawText: 'Burro', ingredientId: 'butter', quantity: 100, unit: 'g' },
      ],
      steps: [{ text: 'Impastare e infornare.' }],
    },
    { languageOriginal: 'it' },
  );
  mockParams = { id };
  mockPush.mockReset();
  mockReplace.mockReset();
  for (const mock of Object.values(mockAi)) {
    mock.mockReset();
    mock.mockResolvedValue({ ok: false, error: 'ai_busy' });
  }
});

describe('an Italian recipe in an English app', () => {
  it('offers foods by their Italian names and writes the picked one in Italian', async () => {
    await show(<EditRecipeScreen />);
    await press('add-ingredient');
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('ingredient-name'), 'semi di anice'),
    );
    expect(screen.queryByText('Anise seed fennel tea')).toBeNull();
    expect(screen.queryByText('Aniseed')).toBeNull();
    expect(screen.getByText('Tisana ai semi di anice e finocchio')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Semi di anice')));
    expect(screen.getByTestId('ingredient-name').props.value).toBe('Semi di anice');
  });

  it('asks the AI for Italian words wherever they go into the recipe', async () => {
    mockParams = { id, ai: '1' };
    await show(<EditRecipeScreen />);
    await waitFor(() => expect(mockAi.enrich).toHaveBeenCalled());
    expect(mockAi.enrich.mock.calls[0][0]).toMatchObject({ uiLanguage: 'it' });
    await press('suggest-ingredients');
    await press('suggest-run');
    expect(mockAi.suggest.mock.calls[0][0]).toMatchObject({ uiLanguage: 'it' });
    await press('form-more');
    await press('write-good-to-know');
    expect(mockAi.learn.mock.calls[0][0]).toMatchObject({ uiLanguage: 'it' });
  });

  it('gets the replaced ingredients of a diet variant in Italian, the reasons in English', async () => {
    await show(<DietVariantScreen />);
    await press('diet-choice-vegan');
    await press('diet-run');
    await waitFor(() => expect(mockAi.propose).toHaveBeenCalled());
    const request = mockAi.propose.mock.calls[0][0];
    expect(request).toMatchObject({ uiLanguage: 'it', reasonLanguage: 'en' });
    expect(request.catalog).toContain('Burro');
    expect(request.catalog).not.toContain('Butter');
  });

  it('gets optimized steps in Italian, the reasons in English', async () => {
    await show(<OptimizeScreen />);
    await press('optimize-run');
    expect(mockAi.optimize.mock.calls[0][0]).toMatchObject({
      uiLanguage: 'it',
      reasonLanguage: 'en',
    });
  });
});

describe('Edit while a translation is shown', () => {
  beforeEach(() => {
    saveTranslation(db, id, 'en', {
      texts: { Cantucci: 'Almond biscuits', Mandorle: 'Almonds', Burro: 'Butter' },
      fromAi: true,
    });
  });

  it('edits the words of that translation', async () => {
    await show(<RecipeDetailScreen />);
    expect(screen.getAllByText('Almond biscuits').length).toBeGreaterThan(0);
    await press('recipe-menu');
    await press('menu-edit');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/recipe/[id]/translate',
      params: { id, to: 'en' },
    });
  });

  it('edits the recipe itself while the original is shown', async () => {
    await show(<RecipeDetailScreen />);
    await press('recipe-language-it');
    await press('recipe-menu');
    await press('menu-edit');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/recipe/[id]/edit', params: { id } });
  });

  it('leads from there to amounts, times and photos', async () => {
    mockParams = { id, to: 'en' };
    await show(<TranslateScreen />);
    await press('translate-edit-original');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/recipe/[id]/edit', params: { id } });
  });
});

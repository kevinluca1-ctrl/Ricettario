import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getRecipe, listRecipes } from '@/db/repositories/recipes';
import { listDrafts } from '@/db/repositories/drafts';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { dictatedRecipeSchema } from '@/features/import/ai/dictateRecipe';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockDictate = jest.fn();
const mockSearch = jest.fn();
let mockEmail: string | null = 'me@example.com';
let mockParams: Record<string, string> = {};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  dictateRecipeWithAi: (...args: unknown[]) => mockDictate(...args),
}));
jest.mock('@/features/import/ai/mealDbClient', () => ({
  searchMeals: (...args: unknown[]) => mockSearch(...args),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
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

const SPEECH =
  "Grandma's potato soup for four people. You take one kilo of potatoes and onions. " +
  'Fry the onions, then boil the potatoes for twenty minutes.';
const RECIPE = dictatedRecipeSchema.parse({
  title: "Grandma's potato soup",
  description: 'A creamy soup.',
  servings: 4,
  prepMin: 15,
  heard: { title: "Grandma's potato soup", servings: 'for four people' },
  ingredientGroups: [
    {
      label: null,
      items: [
        {
          name: 'Potatoes',
          quantity: 1000,
          unit: 'g',
          heard: 'potatoes',
          heardAmount: 'one kilo of potatoes',
        },
        { name: 'Onions', quantity: 2, unit: 'pc', heard: 'onions' },
        { name: 'Vegetable stock', quantity: 1, unit: 'l' },
      ],
    },
  ],
  steps: [
    { text: 'Fry the onions.', heard: 'Fry the onions' },
    { text: 'Pour in the stock.' },
    {
      text: 'Boil the potatoes for 20 minutes.',
      durationMin: 20,
      heard: 'boil the potatoes for twenty minutes',
    },
  ],
});

let db: AppDb;
async function open(Screen: () => React.JSX.Element = ImportRecipeScreen) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <Screen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));
const type = async (testID: string, text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId(testID), text));

beforeEach(async () => {
  await AsyncStorage.clear();
  db = await createTestDb();
  runSeed(db);
  mockEmail = 'me@example.com';
  mockParams = {};
  for (const mock of [mockReplace, mockPush, mockDictate, mockSearch]) mock.mockReset();
  mockDictate.mockResolvedValue({ ok: true, data: RECIPE });
  mockSearch.mockResolvedValue({ ok: true, meals: [] });
});

const tell = async () => {
  mockParams = { start: 'dictate' };
  await open();
  await type('dictate-text', SPEECH);
  await press('dictate-read');
  await waitFor(() => expect(screen.getByTestId('dictated-review')).toBeTruthy());
};
const save = async () => {
  await waitFor(() => expect(screen.getByTestId('save-recipe')).toBeTruthy());
  await press('save-recipe');
  await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  return getRecipe(db, listRecipes(db)[0]?.id ?? '');
};

describe('telling a recipe', () => {
  it('shows additions apart from what was said, all of them off', async () => {
    await tell();
    expect(mockDictate).toHaveBeenCalledWith(
      expect.objectContaining({ transcript: SPEECH, uiLanguage: 'en' }),
    );
    expect(screen.getByTestId('said-title')).toHaveTextContent(/You said/);
    expect(screen.getByTestId('said-item:0:0')).toHaveTextContent(
      /1000 g PotatoesYou said: "one kilo of potatoes"/,
    );
    // The amount nobody said is not in the said line but an addition of its own.
    expect(screen.getByTestId('said-item:0:1')).not.toHaveTextContent(/2/);
    for (const key of ['description', 'prepMin', 'item:0:1:amount', 'item:0:2', 'step:1']) {
      expect(screen.getByTestId(`added-${key}`).props.accessibilityState).toMatchObject({
        checked: false,
      });
    }
    expect(listRecipes(db)).toHaveLength(0);
  });

  it('keeps what was said when the app is closed in between', async () => {
    mockParams = { start: 'dictate' };
    await open();
    await type('dictate-text', SPEECH);
    await act(async () => screen.unmount());
    mockParams = { draft: listDrafts(db)[0]?.id ?? '' };
    await open();
    expect(screen.getByTestId('dictate-text').props.value).toBe(SPEECH);
  });

  it('saves only what was said when nothing is ticked', async () => {
    await tell();
    await press('dictated-next');
    const saved = await save();
    expect(saved?.recipe).toMatchObject({
      title: "Grandma's potato soup",
      servingsBase: 4,
      description: null,
      prepMin: null,
      sourceAttribution: 'Dictated',
    });
    expect(saved?.ingredients.map((row) => row.quantity)).toEqual([1000, null]);
    expect(saved?.steps).toHaveLength(2);
  });

  it('takes additions one by one and by area', async () => {
    await tell();
    await press('added-prepMin');
    await press('dictated-all-ingredients');
    await press('dictated-next');
    const saved = await save();
    expect(saved?.recipe).toMatchObject({ description: null, prepMin: 15 });
    expect(saved?.ingredients.map((row) => row.quantity)).toEqual([1000, 2, 1]);
    expect(saved?.steps).toHaveLength(2);
  });

  it('takes everything with one tap, and drops it again', async () => {
    await tell();
    await press('dictated-all');
    expect(screen.getByTestId('added-step:1').props.accessibilityState).toMatchObject({
      checked: true,
    });
    await press('dictated-all');
    expect(screen.getByTestId('added-step:1').props.accessibilityState).toMatchObject({
      checked: false,
    });
  });

  it('a title the AI made up stays empty until it is taken', async () => {
    mockDictate.mockResolvedValue({
      ok: true,
      data: { ...RECIPE, title: 'Rustic bowl', heard: {} },
    });
    await tell();
    expect(screen.getByTestId('added-title')).toBeTruthy();
    await press('dictated-next');
    // The number of people was not said either, so it is asked.
    await press('import-continue');
    expect(screen.getByTestId('field-title').props.value).toBe('');
    await press('save-recipe');
    expect(listRecipes(db)).toHaveLength(0);
  });

  it('goes back to the words, which are still there, and says what went wrong', async () => {
    await tell();
    await press('dictated-back');
    expect(screen.getByTestId('dictate-text').props.value).toBe(SPEECH);
    mockDictate.mockResolvedValue({ ok: false, error: 'ai_not_a_recipe' });
    await press('dictate-read');
    await waitFor(() => expect(screen.getByTestId('dictate-error')).toBeTruthy());
  });
});

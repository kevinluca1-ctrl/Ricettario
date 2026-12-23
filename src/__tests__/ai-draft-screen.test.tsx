import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import NewRecipeScreen from '../../app/recipe/new';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { composedSchema } from '@/features/import/ai/compose';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockCompose = jest.fn();
const mockSearch = jest.fn();
let mockEmail: string | null = 'me@example.com';
let mockParams: Record<string, string> = {};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  composeWithAi: (...args: unknown[]) => mockCompose(...args),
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

const RECIPE = composedSchema.parse({
  description: 'Creamy pasta.',
  prepMin: 10,
  cookMin: 15,
  difficulty: 'easy',
  cuisine: 'Italian',
  course: 'First course',
  origin: { placeName: 'Rome', countryCode: 'IT' },
  ingredientGroups: [
    { label: 'For the pasta', items: [{ name: 'Spaghetti', quantity: 400, unit: 'g' }] },
    {
      label: 'For the sauce',
      items: [
        { name: 'Guanciale', quantity: 150, unit: 'g' },
        { name: 'Pecorino Romano', quantity: 80, unit: 'g' },
      ],
    },
  ],
  steps: [{ text: 'Boil the pasta.', durationMin: 10 }, { text: 'Mix.' }],
  notes: 'Serve at once.',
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
  for (const mock of [mockReplace, mockPush, mockCompose, mockSearch]) mock.mockReset();
  mockCompose.mockResolvedValue({ ok: true, data: RECIPE });
  mockSearch.mockResolvedValue({ ok: true, meals: [] });
});

describe('starting a new recipe', () => {
  it('lets the AI write a complete draft with groups, reviewed before it is saved', async () => {
    mockParams = { title: 'Pasta della casa' };
    await open();
    await press('start-draft');
    await press('draft-servings-2');
    await press('draft-time-30');
    await type('draft-wish', 'no cream');
    await press('draft-write');
    expect(mockCompose).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Pasta della casa',
        servings: 2,
        maxMinutes: 30,
        wish: 'no cream',
        uiLanguage: 'en',
      }),
    );
    await waitFor(() => expect(screen.getByTestId('ai-draft')).toBeTruthy());
    expect(screen.getByText('3 ingredients, 2 groups')).toBeTruthy();
    expect(screen.getByText('Group: For the sauce')).toBeTruthy();
    for (const field of ['description', 'ingredients', 'steps', 'notes', 'servings', 'origins']) {
      expect(screen.getByTestId(`suggested-${field}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('suggested-title')).toBeNull();
    expect(listRecipes(db)).toHaveLength(0);

    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const saved = getRecipe(db, listRecipes(db)[0]?.id ?? '');
    expect(saved?.recipe).toMatchObject({ servingsBase: 2, sourceAttribution: 'AI draft' });
    expect(saved?.ingredients.map((row) => row.groupLabel)).toEqual([
      'For the pasta',
      'For the sauce',
      'For the sauce',
    ]);
  });

  it('removes one area of the draft and keeps the rest', async () => {
    mockParams = { title: 'Pasta' };
    await open();
    await press('start-draft');
    await press('draft-write');
    await waitFor(() => expect(screen.getByTestId('ai-draft')).toBeTruthy());
    await press('suggested-area-notes-remove');
    expect(screen.getByTestId('field-notes').props.value).toBe('');
    expect(screen.queryByTestId('suggested-area-notes')).toBeNull();
    expect(screen.getByTestId('suggested-area-ingredients')).toBeTruthy();
  });

  it('ignores the answer after Cancel and shows an error with the wishes kept', async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockCompose.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    mockParams = { title: 'Pasta' };
    await open();
    await press('start-draft');
    await type('draft-wish', 'spicy');
    await press('draft-write');
    expect(screen.getByTestId('draft-busy')).toBeTruthy();
    await press('draft-cancel');
    await act(async () => answer({ ok: true, data: RECIPE }));
    expect(screen.queryByTestId('ai-draft')).toBeNull();
    expect(screen.getByTestId('draft-wish').props.value).toBe('spicy');

    mockCompose.mockResolvedValueOnce({ ok: false, error: 'ai_not_a_dish' });
    await press('draft-write');
    await waitFor(() => expect(screen.getByTestId('draft-error')).toBeTruthy());
  });

  it('needs a name and an account for the AI', async () => {
    await open();
    await press('start-draft');
    expect(screen.getByTestId('draft-write').props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByText('Enter the name of the dish above first.')).toBeTruthy();
  });

  it('asks to sign in instead of writing without an account', async () => {
    mockEmail = null;
    await open();
    await press('start-draft');
    expect(screen.getByTestId('draft-sign-in')).toBeTruthy();
  });

  it('searches at once with the English name of a known dish, and offers the AI when nothing is found', async () => {
    mockParams = { dish: 'creme_brulee' };
    await open();
    await press('start-find');
    expect(mockSearch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('import-meal-draft')).toBeTruthy());
    await press('import-meal-draft');
    expect(screen.getByTestId('draft-write')).toBeTruthy();
  });

  it('hands a library dish or the typed name to the empty form', async () => {
    mockParams = { dish: 'carbonara' };
    await open();
    await press('add-recipe');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/recipe/new',
      params: { dish: 'carbonara', title: expect.stringMatching(/carbonara/i) },
    });
  });

  it('shows a recipe the user has already', async () => {
    const id = createRecipe(db, { title: 'Omas Pasta' });
    await open();
    await type('start-name', 'omas pasta');
    await press('start-own');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/recipe/[id]', params: { id } });
  });
});

describe('filling the gaps of a form', () => {
  it('writes the missing ingredients and steps and keeps what is there', async () => {
    mockParams = { title: 'Pasta' };
    await open(NewRecipeScreen);
    await press('form-more');
    await type('field-prepMin', '5');
    await press('fill-gaps');
    await waitFor(() => expect(screen.getByTestId('suggestion-bar')).toBeTruthy());
    expect(mockCompose).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Pasta',
        servings: 4,
        given: { ingredients: [], steps: [] },
      }),
    );
    expect(screen.getByTestId('field-prepMin').props.value).toBe('5');
    expect(screen.queryByTestId('suggested-prepMin')).toBeNull();
    expect(screen.getByTestId('suggested-ingredients')).toBeTruthy();
    await press('suggestions-remove');
    expect(screen.queryByTestId('suggested-steps')).toBeNull();
    expect(screen.getByTestId('field-prepMin').props.value).toBe('5');
  });

  it('is not offered without an account or before there is a title', async () => {
    await open(NewRecipeScreen);
    expect(screen.queryByTestId('fill-gaps')).toBeNull();
  });
});

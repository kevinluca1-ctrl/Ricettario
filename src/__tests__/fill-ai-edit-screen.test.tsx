import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import EditRecipeScreen from '../../app/recipe/[id]/edit';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams: { id: string; ai?: string } = { id: '' };
const mockEnrich = jest.fn();
const mockLearn = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
  Stack: {
    Screen: ({ options }: { options?: { headerRight?: () => unknown } }) =>
      options?.headerRight?.() ?? null,
  },
  usePreventRemove: () => undefined,
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  enrichWithAi: (...args: unknown[]) => mockEnrich(...args),
  writeLearnCardWithAi: (...args: unknown[]) => mockLearn(...args),
}));

const ENRICHMENT = {
  localDishName: null,
  cuisine: 'Italian',
  course: 'First course',
  tags: [],
  themes: [],
  difficulty: 'easy',
  servings: null,
  prepMin: 10,
  cookMin: 15,
  restMin: null,
  origin: null,
  confidence: 'high',
};

async function open(ai: string | undefined) {
  const db = await createTestDb();
  runSeed(db);
  mockParams.id = createRecipe(db, {
    title: 'Carbonara',
    cookMin: 40,
    ingredients: [{ rawText: 'Spaghetti', quantity: 200, unit: 'g' }],
    steps: [{ text: 'Fry the guanciale.' }],
  });
  mockParams.ai = ai;
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <EditRecipeScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return db;
}

describe('edit screen with "Fill in details with AI"', () => {
  beforeEach(() => {
    mockEnrich.mockReset();
    mockEmail = 'me@example.com';
    mockEnrich.mockResolvedValue({ ok: true, data: ENRICHMENT });
  });

  it('fills only the empty fields as marked suggestions and saves nothing by itself', async () => {
    const db = await open('1');
    await waitFor(() => expect(screen.getByTestId('suggestion-legend')).toBeTruthy());
    expect(mockEnrich).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Carbonara',
        ingredients: ['Spaghetti'],
        instructions: 'Fry the guanciale.',
      }),
    );
    expect(screen.getByTestId('suggested-cuisine')).toBeTruthy();
    expect(screen.getByTestId('suggested-course')).toBeTruthy();
    expect(screen.getByTestId('suggested-prepMin')).toBeTruthy();
    // The cook time was already there: not suggested, not changed.
    expect(screen.queryByTestId('suggested-cookMin')).toBeNull();
    expect(getRecipe(db, mockParams.id)?.recipe.cuisine).toBeNull();
  });

  // Asked for: no box to confirm on top; a green frame that goes with the first change.
  it('takes what the AI filled in as part of the recipe, with a frame until it is changed', async () => {
    await open('1');
    await waitFor(() => expect(screen.getByTestId('suggested-prepMin')).toBeTruthy());
    expect(screen.queryByTestId('suggestions-keep-all')).toBeNull();
    expect(screen.queryByTestId('suggested-area-basics')).toBeNull();
    const field = screen.getByTestId('field-prepMin');
    await act(async () => fireEvent.changeText(field, '12'));
    expect(screen.queryByTestId('suggested-prepMin')).toBeNull();
    expect(screen.getByTestId('suggested-cuisine')).toBeTruthy();
    // The same field, not a new one: the keyboard stays open.
    expect(screen.getByTestId('field-prepMin')).toBe(field);
  });

  it('takes back with one tap what the AI filled in, but not what was changed since', async () => {
    const db = await open('1');
    await waitFor(() => expect(screen.getByTestId('suggestions-undo')).toBeTruthy());
    await act(async () => fireEvent.changeText(screen.getByTestId('field-prepMin'), '12'));
    await act(async () => fireEvent.press(screen.getByTestId('suggestions-undo')));
    expect(screen.queryByTestId('suggested-cuisine')).toBeNull();
    expect(screen.queryByTestId('suggestion-legend')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('save-recipe')));
    await waitFor(() => expect(getRecipe(db, mockParams.id)?.recipe.prepMin).toBe(12));
    expect(getRecipe(db, mockParams.id)?.recipe.cuisine).toBeNull();
    expect(getRecipe(db, mockParams.id)?.recipe.cookMin).toBe(40);
  });

  it('writes Good to know with AI and saves it with the recipe', async () => {
    mockLearn.mockResolvedValue({ ok: true, data: { text: 'A dish from Rome.' } });
    const db = await open(undefined);
    await act(async () => fireEvent.press(screen.getByTestId('write-good-to-know')));
    expect(mockLearn).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'dish', name: 'Carbonara' }),
    );
    expect(getRecipe(db, mockParams.id)?.recipe.goodToKnow).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('save-recipe')));
    await waitFor(() =>
      expect(getRecipe(db, mockParams.id)?.recipe.goodToKnow).toBe('A dish from Rome.'),
    );
  });

  it('keeps a suggestion only when the user saves', async () => {
    const db = await open('1');
    await waitFor(() => expect(screen.getByTestId('suggested-cuisine')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('save-recipe')));
    await waitFor(() =>
      expect(getRecipe(db, mockParams.id)?.recipe.cuisine).toBe('cuisine.italian'),
    );
    expect(getRecipe(db, mockParams.id)?.recipe.cookMin).toBe(40);
  });

  it('shows the error with a retry, and needs a signed-in user', async () => {
    mockEnrich.mockResolvedValueOnce({ ok: false, error: 'ai_limit' });
    await open('1');
    await waitFor(() => expect(screen.getByTestId('fill-error')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('fill-gaps')));
    await waitFor(() => expect(screen.getByTestId('suggestion-legend')).toBeTruthy());
    expect(mockEnrich).toHaveBeenCalledTimes(2);
  });

  it('asks nothing for a plain edit and nothing without an account', async () => {
    await open(undefined);
    expect(mockEnrich).not.toHaveBeenCalled();
    expect(screen.queryByTestId('suggestion-legend')).toBeNull();
  });

  it('says the user must sign in, without calling the AI', async () => {
    mockEmail = null;
    await open('1');
    expect(screen.getByTestId('fill-error')).toBeTruthy();
    expect(mockEnrich).not.toHaveBeenCalled();
  });
});

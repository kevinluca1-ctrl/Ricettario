import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import DietVariantScreen from '../../app/recipe/[id]/diet';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { createRecipe, getRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams = { id: '' };
const mockReplace = jest.fn();
const mockPropose = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  proposeVariantWithAi: (...args: unknown[]) => mockPropose(...args),
}));

async function open() {
  const db = await createTestDb();
  runSeed(db);
  const all = listIngredients(db);
  const id = (name: string) => all.find((i) => i.names.en === name)?.id ?? null;
  mockParams.id = createRecipe(db, {
    title: 'Pasta bowl',
    servingsBase: 2,
    ingredients: [
      { ingredientId: id('Spaghetti'), rawText: '300 g Spaghetti', quantity: 300, unit: 'g' },
      { ingredientId: id('Olive oil'), rawText: '2 tbsp Olive oil', quantity: 2, unit: 'tbsp' },
    ],
    steps: [{ text: 'Cook.' }],
  });
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <DietVariantScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return db;
}

async function run() {
  await act(async () => fireEvent.press(screen.getByTestId('diet-choice-keto')));
  await act(async () => fireEvent.press(screen.getByTestId('diet-run')));
}

describe('diet variant screen', () => {
  beforeEach(() => {
    mockPropose.mockReset();
    mockReplace.mockReset();
    mockEmail = 'me@example.com';
  });

  it('recalculates itself, shows before and after, and saves a linked dietary variant', async () => {
    mockPropose.mockResolvedValue({
      ok: true,
      data: {
        substitutions: [{ index: 0, action: 'remove', reason: 'Pasta is high in carbs.' }],
        summary: 'No pasta',
      },
    });
    const db = await open();
    await run();
    await waitFor(() => expect(screen.getByTestId('diet-result')).toBeTruthy());
    expect(screen.getByText(/fits Keto/)).toBeTruthy();
    expect(screen.getByTestId('diet-macro-carbsG')).toBeTruthy();
    expect(screen.getByTestId('diet-change-0')).toBeTruthy();
    expect(mockPropose).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.press(screen.getByTestId('diet-save')));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const variant = listRecipes(db).find((r) => r.title === 'Pasta bowl (Keto)');
    const detail = getRecipe(db, variant?.id ?? '');
    expect(detail?.recipe.variantType).toBe('dietary');
    expect(detail?.ingredients.map((i) => i.rawText)).toEqual(['2 tbsp Olive oil']);
    const original = listRecipes(db).find((r) => r.title === 'Pasta bowl');
    expect(getRecipe(db, original?.id ?? '')?.ingredients).toHaveLength(2);
  });

  it('retries once and then says why the diet is still not met', async () => {
    mockPropose.mockResolvedValue({ ok: true, data: { substitutions: [], summary: '' } });
    await open();
    await run();
    await waitFor(() => expect(screen.getByTestId('diet-result')).toBeTruthy());
    expect(mockPropose).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/does not fully fit/)).toBeTruthy();
    expect(screen.getAllByTestId('diet-why-not').length).toBeGreaterThan(0);
  });

  it('shows the AI error', async () => {
    mockPropose.mockResolvedValue({ ok: false, error: 'ai_busy' });
    await open();
    await run();
    await waitFor(() => expect(screen.getByTestId('diet-error')).toBeTruthy());
  });
});

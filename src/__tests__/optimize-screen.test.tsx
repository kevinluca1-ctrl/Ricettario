import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import OptimizeScreen from '../../app/recipe/[id]/optimize';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams = { id: '' };
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockOptimize = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    canGoBack: () => true,
    back: () => mockBack(),
  },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  optimizeWithAi: (...args: unknown[]) => mockOptimize(...args),
}));

const METHOD = {
  summary: 'Roast to a core temperature.',
  steps: [
    {
      from: 1,
      text: 'Roast until the core reaches 75 C.',
      temperatureC: 200,
      durationMin: 55,
      reason: 'Core temperature is reliable.',
    },
    { from: 0, text: 'Heat the oven.', temperatureC: 200, durationMin: 15, reason: '' },
  ],
};

async function open() {
  const db = await createTestDb();
  runSeed(db);
  mockParams.id = createRecipe(db, {
    title: 'Roast chicken',
    steps: [
      { text: 'Heat the oven.', temperatureC: 200, durationSec: 900 },
      { text: 'Roast the chicken.', temperatureC: 200, durationSec: 3600 },
    ],
  });
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <OptimizeScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return db;
}

describe('optimize method screen', () => {
  beforeEach(() => {
    mockOptimize.mockReset();
    mockReplace.mockReset();
    mockBack.mockReset();
    mockEmail = 'me@example.com';
    mockOptimize.mockResolvedValue({ ok: true, data: METHOD });
  });

  it('shows the suggestion step by step and saves only accepted steps as a variant', async () => {
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('optimize-run')));
    await waitFor(() => expect(screen.getByTestId('optimize-result')).toBeTruthy());
    expect(mockOptimize).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Roast chicken', uiLanguage: 'en' }),
    );
    // Step 0 is a change and starts accepted; the unchanged step has no switch.
    expect(screen.getByTestId('optimize-accept-0')).toBeTruthy();
    expect(screen.queryByTestId('optimize-accept-1')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('optimize-save')));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const all = listRecipes(db);
    expect(all).toHaveLength(2);
    const variant = all.find((r) => r.title === 'Roast chicken (optimized)');
    const detail = getRecipe(db, variant?.id ?? '');
    expect(detail?.recipe.variantType).toBe('personal');
    expect(detail?.steps.map((s) => s.text)).toEqual([
      'Roast until the core reaches 75 C.',
      'Heat the oven.',
    ]);
    // The original is untouched.
    const original = all.find((r) => r.title === 'Roast chicken');
    expect(getRecipe(db, original?.id ?? '')?.steps.map((s) => s.text)).toEqual([
      'Heat the oven.',
      'Roast the chicken.',
    ]);
  });

  const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
  const suggestAndPick = async (as: string) => {
    const db = await open();
    await press('optimize-run');
    await waitFor(() => expect(screen.getByTestId('optimize-result')).toBeTruthy());
    expect(screen.getByTestId('optimize-as-variant')).toBeChecked();
    await press(`optimize-as-${as}`);
    await press('optimize-save');
    return db;
  };
  const textsOf = (db: Awaited<ReturnType<typeof open>>, id: string) =>
    getRecipe(db, id)?.steps.map((step) => step.text);
  const OLD = ['Heat the oven.', 'Roast the chicken.'];
  const NEW = ['Roast until the core reaches 75 C.', 'Heat the oven.'];

  it('overwrites the recipe itself, but only after asking', async () => {
    const db = await suggestAndPick('replace');
    expect(textsOf(db, mockParams.id)).toEqual(OLD);
    const stepIds = getRecipe(db, mockParams.id)?.steps.map((step) => step.id);
    await press('optimize-replace-confirm');
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(textsOf(db, mockParams.id)).toEqual(NEW);
    // The steps keep their identity, so their photos stay with them.
    expect(getRecipe(db, mockParams.id)?.steps.map((step) => step.id)).toEqual(
      [...(stepIds ?? [])].reverse(),
    );
    expect(listRecipes(db).map((row) => row.title)).toEqual(['Roast chicken']);
  });

  it('changes the recipe and keeps the old one as a variant', async () => {
    const db = await suggestAndPick('keepOld');
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(textsOf(db, mockParams.id)).toEqual(NEW);
    const old = listRecipes(db).find((row) => row.title === 'Roast chicken (before)');
    expect(old?.parentRecipeId).toBe(mockParams.id);
    expect(textsOf(db, old?.id ?? '')).toEqual(OLD);
  });

  it('keeps the original text of a step the user does not accept', async () => {
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('optimize-run')));
    await waitFor(() => expect(screen.getByTestId('optimize-accept-0')).toBeTruthy());
    await act(async () => fireEvent(screen.getByTestId('optimize-accept-0'), 'valueChange', false));
    await act(async () => fireEvent.press(screen.getByTestId('optimize-save')));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const variant = listRecipes(db).find((r) => r.title.endsWith('(optimized)'));
    expect(getRecipe(db, variant?.id ?? '')?.steps[0]?.text).toBe('Roast the chicken.');
  });

  it('shows the reason when the AI fails and needs an account', async () => {
    mockOptimize.mockResolvedValue({ ok: false, error: 'ai_limit' });
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('optimize-run')));
    await waitFor(() => expect(screen.getByTestId('optimize-error')).toBeTruthy());
  });

  it('asks to sign in without an account', async () => {
    mockEmail = null;
    await open();
    expect(screen.getByTestId('optimize-sign-in')).toBeTruthy();
  });
});

describe('optimize screen: failed save', () => {
  it.each(['variant', 'keepOld'])('leaves no half-made copy behind (%s)', async (as) => {
    mockEmail = 'me@example.com';
    mockOptimize.mockResolvedValue({
      ok: true,
      data: {
        summary: 's',
        steps: [
          { from: 0, text: '', durationMin: 1 },
          { from: 1, text: 'x' },
        ],
      },
    });
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('optimize-run')));
    await waitFor(() => expect(screen.getByTestId('optimize-result')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId(`optimize-as-${as}`)));
    await act(async () => fireEvent.press(screen.getByTestId('optimize-save')));
    await waitFor(() => expect(screen.getByTestId('optimize-save-failed')).toBeTruthy());
    expect(listRecipes(db)).toHaveLength(1);
    expect(getRecipe(db, mockParams.id)?.steps[1]?.text).toBe('Roast the chicken.');
  });
});

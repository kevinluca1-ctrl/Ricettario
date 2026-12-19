import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { dishSuggestionSchema } from '@/features/import/ai/dish';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockEmail: string | null = null;
const mockAsk = jest.fn();

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  suggestDishWithAi: (...args: unknown[]) => mockAsk(...args),
}));
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

const SEADAS = dishSuggestionSchema.parse({
  names: { en: 'Seadas', local: 'Seadas' },
  cuisine: 'Italian',
  course: 'Dessert',
  difficulty: 'medium',
  prepMin: 40,
  cookMin: 10,
  origin: { placeName: 'Sardinia', countryCode: 'IT' },
  confidence: 'medium',
});

async function openForm(db: AppDb) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeForm initialValues={toFormValues(null, 'en')} onSubmit={jest.fn()} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

async function type(testID: string, text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
}

describe('AI fallback for an unknown dish', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockAsk.mockReset();
    mockEmail = 'me@example.com';
    mockAsk.mockResolvedValue({ ok: true, dish: SEADAS });
  });

  it('offers the AI for a name nothing else knows, and fills the answer as marked suggestions', async () => {
    await openForm(db);
    await type('field-title', 'Seadas di nonna Pina');
    await act(async () => fireEvent.press(screen.getByTestId('title-suggestion-ai')));
    await waitFor(() => expect(mockAsk).toHaveBeenCalled());
    expect(mockAsk).toHaveBeenCalledWith({ name: 'Seadas di nonna Pina', uiLanguage: 'en' });
    await waitFor(() => expect(screen.getByTestId('suggested-course')).toBeTruthy());
    expect(screen.getByTestId('field-title').props.value).toBe('Seadas');
    expect(screen.getByTestId('field-prepMin').props.value).toBe('40');
    for (const field of ['cuisine', 'course', 'difficulty', 'prepMin', 'cookMin']) {
      expect(screen.getByTestId(`suggested-${field}`)).toBeTruthy();
    }
    expect(screen.getAllByText(/Suggested from: AI draft/).length).toBeGreaterThan(0);
  });

  it('shows why it failed and keeps what was typed', async () => {
    mockAsk.mockResolvedValue({ ok: false, error: 'ai_not_a_dish' });
    await openForm(db);
    await type('field-title', 'asdf qwer');
    await act(async () => fireEvent.press(screen.getByTestId('title-suggestion-ai')));
    await waitFor(() => expect(screen.getByTestId('title-suggestion-ai-error')).toBeTruthy());
    expect(screen.getByTestId('field-title').props.value).toBe('asdf qwer');
  });

  it('is not offered without an account, or when the dictionary knows the dish', async () => {
    mockEmail = null;
    await openForm(db);
    await type('field-title', 'Seadas di nonna Pina');
    expect(screen.queryByTestId('title-suggestion-ai')).toBeNull();
  });

  it('is not offered for a dish the dictionary knows well', async () => {
    await openForm(db);
    await type('field-title', 'creme brulee');
    expect(screen.getByTestId('title-suggestion-creme_brulee')).toBeTruthy();
    expect(screen.queryByTestId('title-suggestion-ai')).toBeNull();
  });
});

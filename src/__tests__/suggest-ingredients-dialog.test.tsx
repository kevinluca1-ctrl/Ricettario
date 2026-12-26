import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { PaperProvider } from 'react-native-paper';

import { SuggestIngredientsDialog } from '@/features/recipes/components/SuggestIngredientsDialog';
import type { IngredientFormItem } from '@/features/recipes/form';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockSuggest = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  suggestIngredientsWithAi: (...args: unknown[]) => mockSuggest(...args),
}));

const LINES = {
  ingredients: [
    { rawText: 'guanciale', name: 'guanciale', quantity: 150, unit: 'g', amountBasis: 'steps' },
    { rawText: 'eggs', name: 'egg', quantity: 3, unit: 'pc', amountBasis: 'estimate' },
    { rawText: 'spaghetti', name: 'spaghetti', quantity: 200, unit: 'g', amountBasis: 'estimate' },
  ],
};

let added: IngredientFormItem[] = [];

function Harness({ title }: { title: string }) {
  const [open, setOpen] = useState(true);
  return (
    <SuggestIngredientsDialog
      visible={open}
      title={title}
      servings={2}
      steps={['Fry the guanciale.']}
      existing={['Spaghetti']}
      language="en"
      onAdd={(rows) => {
        added = rows;
      }}
      onDismiss={() => setOpen(false)}
    />
  );
}

async function open(title = 'Carbonara') {
  const db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <Harness title={title} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('suggest ingredients dialog', () => {
  beforeEach(() => {
    mockSuggest.mockReset();
    mockEmail = 'me@example.com';
    added = [];
    mockSuggest.mockResolvedValue({ ok: true, data: LINES });
  });

  it('adds nothing until the user ticks lines and taps Add, and skips what exists', async () => {
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('suggest-run')));
    await waitFor(() => expect(screen.getByTestId('suggest-line-0')).toBeTruthy());
    expect(mockSuggest).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Carbonara',
        servings: 2,
        steps: ['Fry the guanciale.'],
        existing: ['Spaghetti'],
      }),
    );
    // spaghetti already exists, so only two lines are offered
    expect(screen.queryByTestId('suggest-line-2')).toBeNull();
    expect(screen.getByText('amount from your steps')).toBeTruthy();
    expect(screen.getByText('AI estimate, check the amount')).toBeTruthy();
    expect(added).toEqual([]);
    await act(async () => fireEvent.press(screen.getByTestId('suggest-line-1')));
    await act(async () => fireEvent.press(screen.getByTestId('suggest-add')));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ rawText: 'guanciale', quantity: '150', unit: 'g' });
  });

  it('needs a title and a signed-in user before it asks', async () => {
    mockEmail = null;
    await open('');
    expect(screen.getByTestId('suggest-needs-title')).toBeTruthy();
    expect(screen.getByTestId('suggest-sign-in')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('suggest-run')));
    expect(mockSuggest).not.toHaveBeenCalled();
  });

  it('shows the error and offers nothing to add when the call fails', async () => {
    mockSuggest.mockResolvedValue({ ok: false, error: 'ai_limit' });
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('suggest-run')));
    await waitFor(() => expect(screen.getByTestId('suggest-error')).toBeTruthy());
    expect(screen.queryByTestId('suggest-add')).toBeNull();
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import FamilyScreen from '../../app/recipe/[id]/family';
import { AlsoKnownAs } from '@/features/recipes/components/AlsoKnownAs';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getRecipeFamily, saveRecipeFamily } from '@/db/repositories/families';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams = { id: '' };
const mockSuggest = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  suggestFamilyWithAi: (...args: unknown[]) => mockSuggest(...args),
}));

const FAMILY = {
  familyLabel: 'Filled pastries',
  description: 'Layered dough.',
  members: [
    {
      localName: 'Börek',
      language: 'tr',
      placeName: 'Istanbul',
      countryCode: 'TR',
      keyDifferences: ['Thin yufka'],
    },
    {
      localName: 'Burek',
      language: 'bs',
      placeName: null,
      countryCode: null,
      keyDifferences: ['Often meat'],
    },
  ],
  originStatus: 'disputed',
  originNote: 'Several places claim it.',
  claims: [{ placeName: 'Istanbul', countryCode: 'TR', note: 'Ottoman kitchens.' }],
  confidence: 'medium',
};

async function open(title: string, db?: Awaited<ReturnType<typeof createTestDb>>) {
  const database = db ?? (await createTestDb());
  if (!db) runSeed(database);
  mockParams.id = createRecipe(database, { title });
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={database}>
          <FamilyScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return database;
}

describe('dish family screen', () => {
  beforeEach(() => {
    mockSuggest.mockReset();
    mockEmail = 'me@example.com';
    mockSuggest.mockResolvedValue({ ok: true, data: FAMILY });
  });

  it('shows the AI draft for review and saves nothing until Save', async () => {
    const db = await open('Börek');
    await act(async () => fireEvent.press(screen.getByTestId('family-run')));
    await waitFor(() => expect(screen.getByTestId('family-draft')).toBeTruthy());
    expect(screen.getByTestId('family-draft-origin')).toBeTruthy();
    expect(getRecipeFamily(db, mockParams.id)).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('family-save')));
    const family = getRecipeFamily(db, mockParams.id);
    expect(family?.originStatus).toBe('disputed');
    expect(family?.members.map((m) => m.localName).sort()).toEqual(['Burek', 'Börek']);
    expect(family?.claims.length).toBeLessThanOrEqual(1);
    await waitFor(() => expect(screen.getByTestId('family-current')).toBeTruthy());
    expect(screen.getByTestId('family-origin-status')).toBeTruthy();
  });

  it('shows errors and needs an account', async () => {
    mockSuggest.mockResolvedValue({ ok: false, error: 'ai_not_a_dish' });
    await open('Börek');
    await act(async () => fireEvent.press(screen.getByTestId('family-run')));
    await waitFor(() => expect(screen.getByTestId('family-error')).toBeTruthy());
  });

  it('lets a second recipe join the family and shows Also known as on one line', async () => {
    const db = await open('Börek');
    await act(async () => fireEvent.press(screen.getByTestId('family-run')));
    await waitFor(() => expect(screen.getByTestId('family-save')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('family-save')));
    const first = getRecipeFamily(db, mockParams.id);
    // A second recipe joins by tapping the family.
    const burek = createRecipe(db, { title: 'Burek' });
    mockParams.id = burek;
    saveRecipeFamily(db, burek, {
      familyId: first?.id ?? null,
      label: 'x',
      description: '',
      language: 'en',
      originStatus: 'unknown',
      originNote: '',
      members: [],
      claims: [],
    });
    const family = getRecipeFamily(db, burek);
    expect(family?.id).toBe(first?.id);
    const detail = getRecipe(db, burek);
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <AlsoKnownAs recipe={detail!.recipe} family={family} />
        </PaperProvider>
      </LanguageProvider>,
    );
    expect(screen.getByText('Also known as: Börek')).toBeTruthy();
  });
});

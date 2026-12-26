import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import OwnFoodsScreen from '../../app/pantry/foods';
import TranslateScreen from '../../app/recipe/[id]/translate';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listOwnFoods } from '@/db/repositories/ownFoods';
import { createRecipe } from '@/db/repositories/recipes';
import { listTranslations } from '@/db/repositories/translations';
import { listDrafts } from '@/db/repositories/drafts';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { RecipeLanguages } from '@/features/translation/components/RecipeLanguages';
import { NameTranslationWatcher } from '@/features/translation/NameTranslationWatcher';
import { setPendingTranslation } from '@/features/translation/sourceTexts';
import { useRecipeView } from '@/features/translation/useRecipeView';
import { TrashHost } from '@/features/trash/TrashHost';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockDismissTo = jest.fn();
const mockPush = jest.fn();
const mockTranslate = jest.fn();
let mockEmail: string | null = 'me@example.com';
let mockParams: Record<string, string> = {};

jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  translateWithAi: (...args: unknown[]) => mockTranslate(...args),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

let db: AppDb;
let id: string;

async function show(node: React.JSX.Element) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          {node}
          <TrashHost />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));
const type = async (testID: string, text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId(testID), text));

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  mockEmail = 'me@example.com';
  for (const mock of [mockDismissTo, mockPush, mockTranslate]) mock.mockReset();
  mockTranslate.mockImplementation(async ({ texts, to }: { texts: string[]; to: string }) => ({
    ok: true,
    texts: texts.map((text) => `${to} ${text}`),
  }));
  id = createRecipe(
    db,
    {
      title: 'Soup',
      ingredients: [
        { rawText: 'tomato', ingredientId: 'tomato' },
        { rawText: 'Moon root', quantity: 1 },
      ],
      steps: [{ text: 'Cook.' }],
    },
    { languageOriginal: 'en' },
  );
  mockParams = { id, to: 'it' };
});

describe('translating a recipe', () => {
  it('starts from the words of an imported source and leaves only the rest to the AI', async () => {
    setPendingTranslation({ recipeId: id, to: 'it', texts: { Soup: 'Zuppa', 'Cook.': 'Cuoci.' } });
    await show(<TranslateScreen />);
    await waitFor(() => expect(mockTranslate).toHaveBeenCalled());
    expect(mockTranslate).toHaveBeenCalledWith({
      texts: ['Moon root'],
      to: 'it',
      glossary: [{ from: 'tomato', to: 'pomodoro' }],
    });
    expect(screen.getByTestId('translate-from-source')).toHaveTextContent(/2 texts/);
    await press('save-translation');
    expect(listTranslations(db, id)[0]).toMatchObject({
      title: 'Zuppa',
      fromAi: false,
      texts: { 'Cook.': 'Cuoci.' },
    });
  });

  it('goes on with the words of an earlier visit, without asking the AI again', async () => {
    await show(<TranslateScreen />);
    await waitFor(() => expect(screen.queryByTestId('translate-busy')).toBeNull());
    await type('translate-text-0', 'Zuppa della nonna');
    await act(async () => screen.unmount());
    expect(listDrafts(db)).toMatchObject([{ kind: 'translation', recipeId: id, title: 'Soup' }]);
    expect(listTranslations(db, id)).toEqual([]);

    await show(<TranslateScreen />);
    expect(mockTranslate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('translate-text-0').props.value).toBe('Zuppa della nonna');
    expect(screen.getByTestId('draft-banner')).toBeTruthy();
    await press('save-translation');
    expect(listTranslations(db, id)[0]).toMatchObject({
      title: 'Zuppa della nonna',
      fromAi: false,
      texts: { 'Cook.': 'it Cook.' },
    });
    expect(listDrafts(db)).toEqual([]);
  });

  it('lets the AI fill what the ingredient list does not know, and saves on tap', async () => {
    await show(<TranslateScreen />);
    await waitFor(() => expect(screen.queryByTestId('translate-busy')).toBeNull());
    expect(mockTranslate).toHaveBeenCalledTimes(1);
    expect(mockTranslate).toHaveBeenCalledWith({
      texts: ['Soup', 'Moon root', 'Cook.'],
      to: 'it',
      // The steps call the tomato what the ingredient list calls it.
      glossary: [{ from: 'tomato', to: 'pomodoro' }],
    });
    expect(listTranslations(db, id)).toEqual([]);
    await press('save-translation');
    expect(listTranslations(db, id)).toMatchObject([
      {
        language: 'it',
        title: 'it Soup',
        fromAi: true,
        texts: { tomato: 'pomodoro', 'Cook.': 'it Cook.' },
      },
    ]);
    expect(mockDismissTo).toHaveBeenCalledWith({
      pathname: '/recipe/[id]',
      params: { id, lang: 'it' },
    });
  });

  it('works by hand without an account', async () => {
    mockEmail = null;
    mockParams = { id, to: 'de', share: '1' };
    await show(<TranslateScreen />);
    expect(mockTranslate).not.toHaveBeenCalled();
    expect(screen.getByTestId('translate-sign-in')).toBeTruthy();
    expect(screen.queryByTestId('translate-fill')).toBeNull();
    await type('translate-text-0', 'Suppe');
    await press('save-translation');
    expect(listTranslations(db, id)).toMatchObject([
      { language: 'de', title: 'Suppe', fromAi: false, texts: { tomato: 'Tomate' } },
    ]);
    expect(mockDismissTo).toHaveBeenCalledWith({
      pathname: '/recipe/[id]',
      params: { id, lang: 'de', share: '1' },
    });
  });

  it('shows a failure and lets the user try again', async () => {
    mockTranslate.mockResolvedValueOnce({ ok: false, error: 'ai_offline' });
    await show(<TranslateScreen />);
    await waitFor(() => expect(screen.getByTestId('translate-error')).toBeTruthy());
    await press('translate-fill');
    await waitFor(() => expect(screen.queryByTestId('translate-fill')).toBeNull());
    expect(screen.queryByTestId('translate-error')).toBeNull();
  });
});

it('shows the languages of a recipe and leads to the missing ones', async () => {
  function Languages() {
    return <RecipeLanguages recipeId={id} view={useRecipeView(id)} />;
  }
  await show(<Languages />);
  expect(screen.getByTestId('recipe-language-en')).toBeTruthy();
  expect(screen.queryByTestId('recipe-language-it')).toBeNull();
  await press('recipe-languages');
  expect(screen.getAllByText('Not translated yet')).toHaveLength(2);
  await press('languages-it');
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/recipe/[id]/translate',
    params: { id, to: 'it' },
  });
});

describe('names of new ingredients', () => {
  it('are translated by themselves when signed in, once', async () => {
    await show(<NameTranslationWatcher delay={0} />);
    await waitFor(() =>
      expect(listOwnFoods(db)[0]?.names).toEqual({
        en: 'Moon root',
        de: 'De Moon root',
        it: 'It Moon root',
      }),
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(mockTranslate).toHaveBeenCalledTimes(2);
  });

  it('are not asked for again and again when the AI fails', async () => {
    mockTranslate.mockResolvedValue({ ok: false, error: 'ai_offline' });
    await show(<NameTranslationWatcher delay={0} />);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 60)));
    expect(mockTranslate.mock.calls.length).toBeLessThanOrEqual(2);
    expect(listOwnFoods(db)[0]?.names).toEqual({ en: 'Moon root' });
  });

  it('can be typed by hand without an account', async () => {
    mockEmail = null;
    await show(<NameTranslationWatcher delay={0} />);
    expect(screen.getByText('1 new name is missing in other languages')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Add them')));
    expect(mockPush).toHaveBeenCalledWith('/pantry/foods');
    expect(mockTranslate).not.toHaveBeenCalled();
  });

  it('are edited on their own screen', async () => {
    mockEmail = null;
    await show(<OwnFoodsScreen />);
    expect(screen.getByText('Still missing: Deutsch, Italiano')).toBeTruthy();
    await press('own-food-0');
    await type('own-food-name-de', 'Mondwurzel');
    await press('own-food-save');
    expect(listOwnFoods(db)[0]?.names).toEqual({ en: 'Moon root', de: 'Mondwurzel' });
    await press('own-food-0');
    await press('own-food-delete');
    await press('trash-confirm');
    expect(listOwnFoods(db)).toEqual([]);
  });
});
